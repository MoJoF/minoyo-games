// --- ПОВЕРХНОСТЬ ЗЕМЛИ: лёд и глубокий снег (мир «Зима»), склоны холмов (свободный бой) ---
// Лёд — замёрзшие реки и озёра: по ним можно ехать, но танк несёт и он плохо тормозит.
// Сугробы — глубокий снег вне дорог: танк вязнет и едет медленнее.
// Один и тот же код ведёт танк у хоста (applyControls) и у гостя (предсказание своего танка),
// поэтому свой танк у гостя не дёргается.
import { game } from "./state.js";
import { moveBody } from "./world.js";

const CELL = 32;
export const SNOW_SLOW = 0.6;   // скорость в сугробе
const ICE_GRIP = 1.8;           // как быстро на льду набирается и гасится скорость (1/с)
const SURFACE = { none: 0, ice: 1, snow: 2 };
const BELT_BASE = 10; // в сетке: 10 + номер конвейера
// Куда везёт лента: e — на восток, w — на запад, n — на север, s — на юг.
export const BELT_DIRECTIONS = { e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] };
export const BELT_SPEED = 95;

let cacheMap = null;
let cacheGrid = null;
let cacheColumns = 0;

function distanceToSegment(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length));
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}

function nearPath(x, y, path, distance) {
  for (let index = 1; index < path.length; index += 1) {
    if (distanceToSegment(x, y, path[index - 1], path[index]) < distance) return true;
  }
  return false;
}

function inEllipse(x, y, shape) {
  const dx = (x - shape.x) / shape.rx;
  const dy = (y - shape.y) / shape.ry;
  return dx * dx + dy * dy <= 1;
}

// Сетка поверхности строится один раз на карту: проверка в бою — одно чтение из массива.
function surfaceGrid(map) {
  if (cacheMap === map) return cacheGrid;
  cacheMap = map;
  cacheColumns = Math.ceil(map.width / CELL);
  const rows = Math.ceil(map.height / CELL);
  cacheGrid = new Uint8Array(cacheColumns * rows);
  const ice = map.ice || [];
  const frozen = (map.rivers || []).filter((river) => river.frozen);
  const drifts = map.drifts || [];
  const belts = map.conveyors || [];
  if (!ice.length && !frozen.length && !drifts.length && !belts.length) return cacheGrid;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < cacheColumns; column += 1) {
      const x = (column + 0.5) * CELL;
      const y = (row + 0.5) * CELL;
      let surface = SURFACE.none;
      const belt = belts.findIndex((rect) => x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h);
      if (belt >= 0) {
        surface = BELT_BASE + belt;
      } else if (ice.some((shape) => inEllipse(x, y, shape)) ||
          frozen.some((river) => nearPath(x, y, river.path, river.width / 2))) {
        surface = SURFACE.ice;
      } else if (drifts.some((shape) => inEllipse(x, y, shape)) &&
          !(map.roads || []).some((road) => nearPath(x, y, road.path, road.width / 2))) {
        surface = SURFACE.snow;
      }
      cacheGrid[row * cacheColumns + column] = surface;
    }
  }
  return cacheGrid;
}

// Оазис (O2, «Оазис»): у воды пыль прибита — в буре вокруг насоса видно как в ясную погоду.
// game.oasis { x, y, r, stage, at }: внутри r − OASIS_EDGE буря не мешает, к краю r — снова в силе
export const OASIS_EDGE = 120;
export function stormHere(x, y) {
  const storm = game.storm || 0;
  const oasis = game.oasis;
  if (!storm || !oasis) return storm;
  const calm = Math.max(0, Math.min(1, (oasis.r - Math.hypot(x - oasis.x, y - oasis.y)) / OASIS_EDGE));
  return storm * (1 - calm);
}

// Сугроб после лавины (V1, game.avalanches): ложится к концу схода, лежит до конца боя — и на дороге тоже
export const AVALANCHE_SETTLE = 0.9;
function inAvalanchePile(x, y) {
  for (const avalanche of game.avalanches) {
    if (game.elapsed - avalanche.at >= AVALANCHE_SETTLE && inEllipse(x, y, avalanche.pile)) return true;
  }
  return false;
}

function surfaceValue(x, y) {
  const map = game.map;
  if (!map || (!map.ice && !map.drifts && !map.conveyors)) return SURFACE.none;
  const grid = surfaceGrid(map);
  const column = Math.floor(x / CELL);
  const row = Math.floor(y / CELL);
  if (column < 0 || row < 0 || column >= cacheColumns) return SURFACE.none;
  const value = grid[row * cacheColumns + column] || SURFACE.none;
  if (value === SURFACE.none && game.avalanches.length && inAvalanchePile(x, y)) return SURFACE.snow;
  return value;
}

// Мелкий ручей (B3, «Обоз»: Старый брод) — проезжий, только брызги; map.streams: [{ width, path }]
export function streamAt(x, y) {
  return (game.map.streams || []).some((stream) => nearPath(x, y, stream.path, stream.width / 2));
}

// Брод через реку (T2, «Крепость на холме»): точка в мелкой воде брода (map.fords)
export function fordAt(x, y) {
  return (game.map.fords || []).some((ford) => {
    const dx = x - ford.x;
    const dy = y - ford.y;
    const along = dx * Math.cos(ford.angle) + dy * Math.sin(ford.angle);
    const across = -dx * Math.sin(ford.angle) + dy * Math.cos(ford.angle);
    return Math.abs(along) < ford.length / 2 - 20 && Math.abs(across) < ford.span / 2;
  });
}

export function surfaceAt(x, y) {
  const value = surfaceValue(x, y);
  return value >= BELT_BASE ? "belt" : value === SURFACE.ice ? "ice" : value === SURFACE.snow ? "snow" : "none";
}

// Конвейер под точкой (или null).
export function beltAt(x, y) {
  const value = surfaceValue(x, y);
  return value >= BELT_BASE ? game.map.conveyors[value - BELT_BASE] || null : null;
}

// Ехать танком: на льду — с заносом (скорость меняется плавно), в сугробе — медленнее, на конвейере — лента везёт.
// Холмы (карты свободного боя, js/arenas.js): map.hills [{ x, y, r }]. Ровная вершина — до r × HILL_TOP,
// дальше склон: в гору танк едет медленнее (до 60 % скорости), с горы — быстрее (до 130 %).
export const HILL_TOP = 0.42;
const UPHILL = 0.4;
const DOWNHILL = 0.3;

function hillFactor(x, y, moveX, moveY) {
  const hills = game.map && game.map.hills;
  if (!hills) return 1;
  for (const hill of hills) {
    const dx = x - hill.x;
    const dy = y - hill.y;
    const distance = Math.hypot(dx, dy);
    if (distance >= hill.r || distance < hill.r * HILL_TOP) continue;
    const length = Math.hypot(moveX, moveY) || 1;
    const outward = (dx * moveX + dy * moveY) / (distance * length); // +1 — вниз по склону, −1 — вверх
    return outward < 0 ? 1 + outward * UPHILL : 1 + outward * DOWNHILL;
  }
  return 1;
}

// Детская горка (L4, «Украденные подарки»): полоса от from (верх) к to (низ) шириной width. Вниз по ней — до
// SLIDE_BOOST быстрее (смотря насколько точно вдоль склона), вверх — как по ровному
const SLIDE_BOOST = 0.7;
function slideFactor(x, y, moveX, moveY) {
  for (const slide of game.map.slides || []) {
    const dx = slide.to.x - slide.from.x;
    const dy = slide.to.y - slide.from.y;
    const length = Math.hypot(dx, dy);
    const along = ((x - slide.from.x) * dx + (y - slide.from.y) * dy) / length;
    const across = Math.abs((x - slide.from.x) * dy - (y - slide.from.y) * dx) / length;
    if (along < 0 || along > length || across > slide.width / 2) continue;
    const down = (moveX * dx + moveY * dy) / (length * (Math.hypot(moveX, moveY) || 1));
    return down > 0 ? 1 + SLIDE_BOOST * down : 1;
  }
  return 1;
}

export function driveTank(actor, moveX, moveY, speed, dt) {
  const length = Math.hypot(moveX, moveY);
  if (!actor.flying && length > 0.05) speed *= hillFactor(actor.x, actor.y, moveX, moveY);
  if (!actor.flying && length > 0.05 && game.map && game.map.slides) speed *= slideFactor(actor.x, actor.y, moveX, moveY);
  const surface = actor.flying ? "none" : surfaceAt(actor.x, actor.y);
  actor.surface = surface;
  if (surface !== "ice") {
    if (surface === "snow") speed *= SNOW_SLOW;
    if (length > 0.05) moveBody(actor, moveX, moveY, speed * Math.min(1, length) * dt);
    if (surface === "belt" && !actor.immovable) {
      const belt = beltAt(actor.x, actor.y);
      const [dx, dy] = BELT_DIRECTIONS[belt && belt.dir] || [0, 0];
      if (dx || dy) moveBody(actor, dx, dy, (belt.speed || BELT_SPEED) * dt);
    }
    return;
  }
  // Лёд: хотим ехать туда, куда жмут, но скорость догоняет желание медленно — танк несёт.
  const want = length > 0.05 ? speed * Math.min(1, length) / length : 0;
  const grip = Math.min(1, ICE_GRIP * dt);
  let slideX = actor.slideX || 0;
  let slideY = actor.slideY || 0;
  slideX += (moveX * want - slideX) * grip;
  slideY += (moveY * want - slideY) * grip;
  const slide = Math.hypot(slideX, slideY);
  if (slide > 2) {
    const beforeX = actor.x;
    const beforeY = actor.y;
    moveBody(actor, slideX, slideY, slide * dt);
    // В стену — скорость гасится (иначе танк «прилипает» и снова срывается)
    slideX = (actor.x - beforeX) / Math.max(dt, 0.001);
    slideY = (actor.y - beforeY) / Math.max(dt, 0.001);
  }
  actor.slideX = slideX;
  actor.slideY = slideY;
}

// Вне льда запоминаем настоящую скорость: въехав на лёд, танк продолжит катиться с ней.
export function rememberSlide(actor, velX, velY) {
  if (actor.surface === "ice") return;
  actor.slideX = velX;
  actor.slideY = velY;
}
