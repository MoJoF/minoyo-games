// --- РАЗРУШАЕМЫЕ ДОМА, ДЕРЕВЬЯ И ЯЩИКИ ---
// Стены карты этих видов при старте боя (campaign.js, match.js) получают прочность и id «b-N» и ломаются, как
// кирпичные укрытия (combat.js, damageCover): снаряды, взрывы, огонь. Разрушенный — убирается из препятствий,
// на земле остаются обломки (game.debris): у дома — груда кирпича и доски, у дерева — пень и листва, у ящика —
// щепки. Обломки не мешают ездить и не закрывают обзор.
// Не ломаются: виртуальный мир «Сбоя» (style "sim"), уровни с видом сбоку, большая ёлка (цель миссий), стены
// зданий с владельцем (склады, генераторы — у них своя прочность).
// Сеть: гость строит ту же карту сам (id одинаковые), хост шлёт только побитые (br) и разрушенные (bx) —
// деревьев на карте сотни, весь список каждые 0.1 с не нужен (netplay.js).
import { game } from "./state.js";

const BREAKABLE = {
  house: { health: (obstacle) => Math.round(Math.max(8, Math.min(24, obstacle.w * obstacle.h / 900))), tall: true },
  tree: { health: () => 4, tall: true },
  palm: { health: () => 4, tall: true },
  crate: { health: () => 2, tall: false }
};

// Пометить разрушаемые среди препятствий, только что собранных из карты. Порядок стен одинаков у хоста и гостя.
export function markBreakables(obstacles, map) {
  if (!map || map.side || map.flippable || (map.theme && map.theme.style === "sim")) return;
  let index = 0;
  for (const obstacle of obstacles) {
    const kind = BREAKABLE[obstacle.kind];
    if (!kind || obstacle.owner || obstacle.destructible || obstacle.gateId) continue;
    const health = kind.health(obstacle);
    Object.assign(obstacle, { id: "b-" + index, breakable: true, destructible: true, tall: kind.tall, health, maxHealth: health });
    index += 1;
  }
}

// Разрушен: обломки на земле (не препятствие) и запомнить id для гостя.
export function leaveDebris(obstacle) {
  if (!obstacle.breakable) return;
  game.brokenIds = game.brokenIds || [];
  if (!game.brokenIds.includes(obstacle.id)) game.brokenIds.push(obstacle.id);
  game.debris = game.debris || [];
  game.debris.push({ kind: obstacle.kind, x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h, seed: hashId(obstacle.id), tone: obstacle.tone || 0 });
}

function hashId(id) {
  let hash = 7;
  for (const char of String(id)) hash = (hash * 31 + char.charCodeAt(0)) % 100003;
  return hash;
}

// --- Сеть ---
// Хост: побитые [[id, прочность]] и разрушенные [id].
export function breakableSnapshot() {
  const damaged = [];
  for (const obstacle of game.obstacles) {
    if (obstacle.breakable && obstacle.health < obstacle.maxHealth) damaged.push([obstacle.id, Math.round(obstacle.health * 100) / 100]);
  }
  return { br: damaged, bx: game.brokenIds || [] };
}

// Гость: убрать разрушенные (с обломками), выставить прочность побитым. true — что-то сломалось.
export function applyBreakables(damaged, broken) {
  if (!Array.isArray(broken)) return false;
  const gone = new Set(broken);
  const hurt = new Map(damaged || []);
  let removed = false;
  const kept = [];
  for (const obstacle of game.obstacles) {
    if (!obstacle.breakable) {
      kept.push(obstacle);
      continue;
    }
    if (gone.has(obstacle.id)) {
      leaveDebris(obstacle);
      removed = true;
      continue;
    }
    const health = hurt.has(obstacle.id) ? hurt.get(obstacle.id) : obstacle.maxHealth;
    if (health < obstacle.health) obstacle.hitAt = game.elapsed;
    obstacle.health = health;
    kept.push(obstacle);
  }
  if (removed) game.obstacles = kept;
  return removed;
}
