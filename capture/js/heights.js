// --- ВЕРХНИЙ ЯРУС КАРТЫ: плато, съезды и мосты (карта «Карьер», js/arenas.js) ---
// map.upper = { plateaus: [{ x, y, r }], ramps: [{ x, y, angle, width, length }], bridges: [{ a, b, width }] }.
// Плато — скала с плоской вершиной: снизу на неё не въехать, наверх ведут только съезды (ramps: x, y — точка у края
// плато, angle — куда съезд спускается). Мосты соединяют плато: по мосту едут верхние, под ним — нижние.
// Ярус — свойство тела (body.high): на плато танк всегда наверху, на земле — внизу, на съезде — смотря выше он
// середины или ниже; только на мосту ярус надо помнить: одно и то же место есть и сверху, и снизу.
// Снаряд сверху, перелетев край, летит к земле; снизу на плато залетает, если до скалы было не меньше CLIFF_BLIND, —
// вплотную под обрывом стрелок верх не достаёт (а сверху его видно).
// Подземелье (js/layers.js) — другой слой: там ярусов нет.
import { game } from "./state.js";

export const CLIFF_BLIND = 120;
const RAMP_WALL = 0.85;   // бортики съезда: доля длины от плато
const EDGE_ROOM = 0.6;    // танк на краю плато чуть свешивается — доля радиуса до края
const DECK_ROOM = 0.7;    // то же у перил моста
const OVERLAP = 90;       // съезд и мост заходят на плато: переезд без порога

export function upperOf(map = game.map) {
  return map && map.upper && !game.activeLayer ? map.upper : null;
}

function plateauAt(upper, x, y, room = 0) {
  for (const plateau of upper.plateaus) {
    if (Math.hypot(x - plateau.x, y - plateau.y) < plateau.r - room) return plateau;
  }
  return null;
}

// Место на съезде: along — сколько от края плато вниз, across — в сторону от оси
function onRamp(ramp, x, y) {
  const dx = x - ramp.x;
  const dy = y - ramp.y;
  const cos = Math.cos(ramp.angle);
  const sin = Math.sin(ramp.angle);
  return { along: dx * cos + dy * sin, across: -dx * sin + dy * cos };
}

function rampAt(upper, x, y, room = 0) {
  for (const ramp of upper.ramps) {
    const { along, across } = onRamp(ramp, x, y);
    if (along > -OVERLAP && along < ramp.length && Math.abs(across) < ramp.width / 2 - room) return { ramp, along };
  }
  return null;
}

function bridgeAt(upper, x, y, room = 0) {
  for (const bridge of upper.bridges) {
    const length = Math.hypot(bridge.b.x - bridge.a.x, bridge.b.y - bridge.a.y);
    const ux = (bridge.b.x - bridge.a.x) / length;
    const uy = (bridge.b.y - bridge.a.y) / length;
    const along = (x - bridge.a.x) * ux + (y - bridge.a.y) * uy;
    const across = -(x - bridge.a.x) * uy + (y - bridge.a.y) * ux;
    if (along > -OVERLAP && along < length + OVERLAP && Math.abs(across) < bridge.width / 2 - room) return bridge;
  }
  return null;
}

// Наверху ли точка; before — где тело было (решает только на мосту)
export function tierAt(x, y, before = false) {
  const upper = upperOf();
  if (!upper) return false;
  if (plateauAt(upper, x, y)) return true;
  const slope = rampAt(upper, x, y);
  if (slope) return slope.along < slope.ramp.length / 2;
  return Boolean(before && bridgeAt(upper, x, y));
}

export const tierOf = (body) => tierAt(body.x, body.y, body.high);

// Танк на мосту: снизу его видно и можно достать (мост узкий), а он нижних под мостом — нет
export function onBridge(body) {
  const upper = upperOf();
  return Boolean(upper && body.high && !plateauAt(upper, body.x, body.y) && !rampAt(upper, body.x, body.y) && bridgeAt(upper, body.x, body.y));
}

// Внизу под мостом (или у самого его края): рисуем под настилом
export function underDeck(body, room = 0) {
  const upper = upperOf();
  return Boolean(upper && !tierOf(body) && bridgeAt(upper, body.x, body.y, -room));
}

// Для сборки карты (js/arenas.js): точка на плато, съезде или мосту, room — запас вокруг
export function raisedAt(upper, x, y, room = 0) {
  return Boolean(plateauAt(upper, x, y, -room) || rampAt(upper, x, y, -room) || bridgeAt(upper, x, y, -room));
}

export function settleTier(body) {
  if (game.map && game.map.upper) body.high = tierOf(body);
}

// Препятствие карты стоит на плато — оно мешает только верхним, остальные — только нижним
export function sameTier(obstacle, high) {
  if (!upperOf()) return true;
  if (obstacle.top === undefined || obstacle.topMap !== game.map) {
    obstacle.topMap = game.map;
    obstacle.top = tierAt(obstacle.x + obstacle.w / 2, obstacle.y + obstacle.h / 2);
  }
  return obstacle.top === high;
}

function segmentDistance(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

// «Препятствие»-скала для столкновений: не ломается, снаряд об неё высекает искры
const CLIFF = { x: 0, y: 0, w: 0, h: 0, kind: "cliff" };
function cliffAt(x, y, plateau = null) {
  return Object.assign(CLIFF, { x, y, plateau });
}

// Скала, бортики и край яруса на пути тела (танка). null — свободно
export function tierBlocks(x, y, radius, high) {
  const upper = upperOf();
  if (!upper) return null;
  for (const ramp of upper.ramps) {
    const { along, across } = onRamp(ramp, x, y);
    if (along < -radius || along > ramp.length * RAMP_WALL + radius || Math.abs(across) > ramp.width / 2 + radius) continue;
    // Наверху у самого края бортик не мешает плато: он начинается сразу за ним
    if (along < 0 && high) continue;
    for (const side of [-1, 1]) {
      if (segmentDistance(along, across, 0, side * ramp.width / 2, ramp.length * RAMP_WALL, side * ramp.width / 2) < radius) return cliffAt(x, y);
    }
  }
  if (high) {
    if (plateauAt(upper, x, y, radius * EDGE_ROOM) || rampAt(upper, x, y, radius) || bridgeAt(upper, x, y, radius * DECK_ROOM)) return null;
    return cliffAt(x, y);
  }
  // Внизу: в скалу не въехать
  return plateauAt(upper, x, y, -radius * 0.9) ? cliffAt(x, y) : null;
}

// Снаряд в точке: на каком он теперь ярусе. "cliff" — врезался в скалу (стреляли снизу вплотную к обрыву).
// flown — сколько уже пролетел
export function shotTier(high, x, y, flown) {
  const upper = upperOf();
  if (!upper) return Boolean(high);
  if (high && plateauAt(upper, x, y)) return true;
  const plateau = high ? null : plateauAt(upper, x, y);
  if (plateau) {
    // По съезду снаряд идёт вверх вместе с дорогой
    if (rampAt(upper, x, y)) return true;
    return flown >= CLIFF_BLIND ? true : "cliff";
  }
  const slope = rampAt(upper, x, y);
  if (slope) return slope.along < slope.ramp.length / 2;
  return Boolean(high && bridgeAt(upper, x, y));
}

// Скала под точкой — для искр и рикошета (нормаль — от середины плато)
export function cliffHit(x, y) {
  const upper = upperOf();
  return cliffAt(x, y, upper && plateauAt(upper, x, y));
}

// Достаёт ли снаряд яруса high цель: на мосту — и снизу тоже
export function shotReaches(high, target) {
  if (!upperOf()) return true;
  return tierOf(target) === Boolean(high) || (!high && onBridge(target));
}

// Клетка поиска пути, где один ярус переходит в другой (середина съезда)
export function tierSwitchAt(x, y) {
  const upper = upperOf();
  if (!upper || plateauAt(upper, x, y)) return false;
  const slope = rampAt(upper, x, y);
  return Boolean(slope && slope.along > slope.ramp.length * 0.25 && slope.along < slope.ramp.length * 0.75);
}
