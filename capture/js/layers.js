// --- СЛОИ КАРТЫ: поверхность (0) и подземелье (1) ---
// Карта с подземельем (map.under, js/arenas.js) — это два мира в одних координатах: под каждой точкой поверхности —
// своя точка подземелья. У подземелья свои стены (скала с ходами), темнота и свои бонусы.
// Танк, снаряд, мина, бонус, эффект знают свой слой (item.layer, по умолчанию 0).
// inLayer(слой, fn) на время fn оставляет в game только этот слой: game.actors, bullets, mines, gadgets, pickups,
// effects — только его, game.obstacles — его стены. Так стрельба, столкновения, прицел ботов, поиск пути и взрывы
// сами собой не видят соседний слой. Всё, что появилось за время fn, получает этот слой.

import { game } from "./state.js";

export const SURFACE = 0;
export const UNDER = 1;
const LAYERED = ["actors", "bullets", "mines", "gadgets", "pickups", "effects"];

export function hasUnder() {
  return Boolean(game.map && game.map.under);
}

export const layerOf = (item) => (item && item.layer) || 0;

// Слои, где сейчас кто-то есть (поверхность — всегда)
export function activeLayers() {
  if (!hasUnder()) return [SURFACE];
  return game.actors.some((actor) => actor.layer === UNDER) ? [SURFACE, UNDER] : [SURFACE];
}

// Внутри inLayer — полные списки обоих слоёв (например, бот наверху ищет бонус в подземелье)
const outer = [];
export function allOf(key) {
  return outer.length ? outer[0][key] : game[key];
}

export function inLayer(layer, fn) {
  if (!hasUnder()) return fn();
  const saved = {};
  outer.push(saved);
  const mine = {};
  for (const key of LAYERED) {
    saved[key] = game[key] || [];
    game[key] = saved[key].filter((item) => layerOf(item) === layer);
    mine[key] = new Set(game[key]);
  }
  const obstacles = game.obstacles;
  const version = game.obstacleVersion;
  const previous = game.activeLayer || 0;
  if (layer === UNDER) {
    game.obstacles = game.map.under.obstacles;
    // Стены подземелья меняются редко: опоры «Наковальни» (js/anvil.js) — under.version
    game.obstacleVersion = -1 - (game.map.under.version || 0);
  }
  game.activeLayer = layer;
  try {
    return fn();
  } finally {
    outer.pop();
    for (const key of LAYERED) {
      const inside = game[key];
      const insideSet = new Set(inside);
      for (const item of inside) if (item && item.layer === undefined && layer !== SURFACE) item.layer = layer;
      // Порядок прежний: чужой слой — как был, свои — кто остался; новые — в конце
      const kept = saved[key].filter((item) => !mine[key].has(item) || insideSet.has(item));
      for (const item of inside) if (!mine[key].has(item)) kept.push(item);
      game[key] = kept;
    }
    if (layer === UNDER) {
      game.obstacles = obstacles;
      game.obstacleVersion = version;
    }
    game.activeLayer = previous;
  }
}
