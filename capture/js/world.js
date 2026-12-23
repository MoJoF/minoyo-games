// --- МИР: столкновения, линия огня, движение, поиск пути ---
import { NAV_STEP } from "./config.js";
import { game } from "./state.js";
import { cliffHit, sameTier, settleTier, shotReaches, shotTier, tierAt, tierBlocks, tierOf, tierSwitchAt, upperOf } from "./heights.js";

// Сетка-индекс препятствий: на больших лесных картах их сотни, а проверок — тысячи за кадр.
// У карты с подземельем (js/layers.js) препятствия свои на каждом слое — и индекс у каждого слоя свой.
const BUCKET = 100;
const bucketsByLayer = new Map();
let bucketVersion = -1;
let bucketColumns = 0;
let buckets = [];

function obstacleBuckets() {
  const layer = game.activeLayer || 0;
  const saved = bucketsByLayer.get(layer);
  if (saved && saved.version === game.obstacleVersion && saved.obstacles === game.obstacles) {
    buckets = saved.buckets;
    bucketColumns = saved.columns;
    return buckets;
  }
  bucketVersion = game.obstacleVersion;
  bucketColumns = Math.ceil(game.map.width / BUCKET) + 1;
  const rows = Math.ceil(game.map.height / BUCKET) + 1;
  buckets = Array.from({ length: bucketColumns * rows }, () => []);
  for (const obstacle of game.obstacles) {
    const left = Math.max(0, Math.floor(obstacle.x / BUCKET));
    const right = Math.min(bucketColumns - 1, Math.floor((obstacle.x + obstacle.w) / BUCKET));
    const top = Math.max(0, Math.floor(obstacle.y / BUCKET));
    const bottom = Math.min(rows - 1, Math.floor((obstacle.y + obstacle.h) / BUCKET));
    for (let row = top; row <= bottom; row += 1) {
      for (let column = left; column <= right; column += 1) buckets[row * bucketColumns + column].push(obstacle);
    }
  }
  bucketsByLayer.set(layer, { version: bucketVersion, obstacles: game.obstacles, buckets, columns: bucketColumns });
  return buckets;
}

// Карусель (UPDATE.md, Y3; помост — missions.js, carouselCovers): seats лошадок на кольце ring кружатся со скоростью
// spin (рад/с), в середине столб. Лошадки и столб ловят снаряды, между лошадками — просвет. Крутится по часам хоста
// (у гостя — game.netClock), поэтому у всех лошадки на одних местах.
export const CAROUSEL = { ring: 44, seat: 12, pole: 10, seats: 3, spin: 0.8 };
const worldClock = () => (game.netClock != null ? game.netClock : game.elapsed);

export function carouselSeats(carousel, time = worldClock()) {
  const turn = time * CAROUSEL.spin;
  return Array.from({ length: CAROUSEL.seats }, (_, index) => {
    const angle = turn + index * Math.PI * 2 / CAROUSEL.seats;
    return { x: carousel.cx + Math.cos(angle) * CAROUSEL.ring, y: carousel.cy + Math.sin(angle) * CAROUSEL.ring, angle };
  });
}

// Во что из карусели попал снаряд: квадратик лошадки или столба (не в game.obstacles — снаряд не отскакивает, гаснет)
function carouselHit(carousel, x, y, radius) {
  if (Math.hypot(x - carousel.cx, y - carousel.cy) < CAROUSEL.pole + radius) {
    return { kind: "carouselSeat", x: carousel.cx - CAROUSEL.pole, y: carousel.cy - CAROUSEL.pole, w: CAROUSEL.pole * 2, h: CAROUSEL.pole * 2 };
  }
  for (const seat of carouselSeats(carousel)) {
    if (Math.hypot(x - seat.x, y - seat.y) < CAROUSEL.seat + radius) {
      return { kind: "carouselSeat", x: seat.x - CAROUSEL.seat, y: seat.y - CAROUSEL.seat, w: CAROUSEL.seat * 2, h: CAROUSEL.seat * 2 };
    }
  }
  return null;
}

// shots: true — проверка для снаряда или линии огня; низкие препятствия (вода) снаряды перелетают.
// high — на каком ярусе (js/heights.js); не сказано — по месту: на плато — верхний.
export function getObstacleCollision(x, y, radius, shots = false, high = undefined) {
  if (!game.map) return null;
  if (high === undefined) high = tierAt(x, y);
  const grid = obstacleBuckets();
  const rows = grid.length / bucketColumns;
  const left = Math.max(0, Math.floor((x - radius) / BUCKET));
  const right = Math.min(bucketColumns - 1, Math.floor((x + radius) / BUCKET));
  const top = Math.max(0, Math.floor((y - radius) / BUCKET));
  const bottom = Math.min(rows - 1, Math.floor((y + radius) / BUCKET));
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const hit = collideList(grid[row * bucketColumns + column], x, y, radius, shots, high);
      if (hit) return hit;
    }
  }
  return null;
}

function collideList(list, x, y, radius, shots, high) {
  for (const obstacle of list) {
    if (shots && obstacle.low) {
      // Помост карусели снаряды перелетают, а лошадки — ловят
      if (obstacle.kind === "carousel") {
        const seat = carouselHit(obstacle, x, y, radius);
        if (seat) return seat;
      }
      continue;
    }
    const nearestX = Math.max(obstacle.x, Math.min(x, obstacle.x + obstacle.w));
    const nearestY = Math.max(obstacle.y, Math.min(y, obstacle.y + obstacle.h));
    const dx = x - nearestX;
    const dy = y - nearestY;
    if (dx * dx + dy * dy < radius * radius && sameTier(obstacle, high)) return obstacle;
  }
  return null;
}

export function isBlocked(x, y, radius, high = undefined) {
  const map = game.map;
  if (x - radius < 0 || x + radius > map.width || y - radius < 0 || y + radius > map.height) return true;
  if (high === undefined) high = tierAt(x, y);
  return tierBlocks(x, y, radius, high) !== null || getObstacleCollision(x, y, radius, false, high) !== null;
}

// То же для снаряда: вода не мешает.
export function isShotBlocked(x, y, radius) {
  const map = game.map;
  if (x - radius < 0 || x + radius > map.width || y - radius < 0 || y + radius > map.height) return true;
  return getObstacleCollision(x, y, radius, true) !== null;
}

export function removeObstacle(obstacle) {
  game.obstacles = game.obstacles.filter((candidate) => candidate !== obstacle);
  game.obstacleVersion += 1;
}

export function hasLineOfFire(shooter, target) {
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const distance = Math.hypot(dx, dy);
  const start = (shooter.radius || 0) + 6;
  const end = distance - (target.radius || 0);
  const upper = upperOf();
  let high = tierOf(shooter);
  for (let travelled = start; travelled < end; travelled += 5) {
    const progress = travelled / distance;
    const x = shooter.x + dx * progress;
    const y = shooter.y + dy * progress;
    if (x < 2 || y < 2 || x > game.map.width - 2 || y > game.map.height - 2) return false;
    if (upper) {
      high = shotTier(high, x, y, travelled);
      if (high === "cliff") return false;
    }
    // Стена самого здания-цели не загораживает его (иначе по диагонали в угол не попасть)
    const hit = getObstacleCollision(x, y, 2, true, high);
    if (hit && hit.owner !== target) return false;
  }
  return shotReaches(high, target);
}

// Сколько пролетит луч из точки в направлении (до стены или края карты), но не дальше maxDistance.
// high — ярус стрелка (js/heights.js).
export function castRay(originX, originY, directionX, directionY, maxDistance, high = tierAt(originX, originY)) {
  const upper = upperOf();
  for (let distance = 2; distance <= maxDistance; distance += 3) {
    const x = originX + directionX * distance;
    const y = originY + directionY * distance;
    const map = game.map;
    if (x < 0 || y < 0 || x > map.width || y > map.height) return { distance, obstacle: null };
    if (upper) {
      high = shotTier(high, x, y, distance);
      if (high === "cliff") return { distance, obstacle: cliffHit(x, y) };
    }
    const obstacle = getObstacleCollision(x, y, 2, true, high);
    if (obstacle) return { distance, obstacle };
  }
  return { distance: maxDistance, obstacle: null };
}

export function moveBody(body, dx, dy, distance) {
  const length = Math.hypot(dx, dy);
  if (!length || distance <= 0) return;
  const nextX = body.x + dx / length * distance;
  const nextY = body.y + dy / length * distance;
  settleTier(body);
  if (!isBlocked(nextX, body.y, body.radius, body.high)) body.x = nextX;
  if (!isBlocked(body.x, nextY, body.radius, body.high)) body.y = nextY;
  settleTier(body);
}

// --- Поиск пути: сетка свободных клеток кэшируется. Сломали укрытие, дом или дерево — пересчитываем только
// клетки вокруг него, а не всю карту (на больших картах в боях 5 на 5 препятствия ломаются постоянно) ---
const navCaches = new Map(); // слой → { version, map, obstacles, shapes, cache }
const MAX_DIRTY = 40; // изменилось больше препятствий — проще пересобрать сетки заново

const shapeOf = (obstacle) => obstacle.x + "," + obstacle.y + "," + obstacle.w + "," + obstacle.h;

function obstacleShapes() {
  const shapes = new Map();
  for (const obstacle of game.obstacles) shapes.set(obstacle, shapeOf(obstacle));
  return shapes;
}

// Какие места карты поменялись с прошлой версии препятствий: прямоугольники убранных, новых и сдвинутых
function changedRects(entry) {
  const rects = [];
  const seen = new Set();
  for (const obstacle of game.obstacles) {
    seen.add(obstacle);
    const before = entry.shapes.get(obstacle);
    const now = shapeOf(obstacle);
    if (before === now) continue;
    if (before) {
      const [x, y, w, h] = before.split(",").map(Number);
      rects.push({ x, y, w, h });
    }
    rects.push({ x: obstacle.x, y: obstacle.y, w: obstacle.w, h: obstacle.h });
    if (rects.length > MAX_DIRTY) return null;
  }
  for (const [obstacle, shape] of entry.shapes) {
    if (seen.has(obstacle)) continue;
    const [x, y, w, h] = shape.split(",").map(Number);
    rects.push({ x, y, w, h });
    if (rects.length > MAX_DIRTY) return null;
  }
  return rects;
}

function fillGrid(grid, left, top, right, bottom) {
  for (let row = top; row <= bottom; row += 1) {
    for (let column = left; column <= right; column += 1) {
      const x = column * NAV_STEP + NAV_STEP / 2;
      const y = row * NAV_STEP + NAV_STEP / 2;
      grid.open[row * grid.columns + column] = isBlocked(x, y, grid.radius, grid.high) ? 0 : 1;
    }
  }
}

// high — сетка верхнего яруса (js/heights.js); у карт без ярусов — одна сетка
function navGrid(radius, high = false) {
  const layer = game.activeLayer || 0;
  let entry = navCaches.get(layer);
  if (entry && entry.map === game.map && entry.version !== game.obstacleVersion) {
    const rects = changedRects(entry);
    if (rects) {
      for (const grid of entry.cache.values()) {
        for (const rect of rects) {
          const reach = grid.radius + NAV_STEP;
          fillGrid(grid,
            Math.max(0, Math.floor((rect.x - reach) / NAV_STEP)), Math.max(0, Math.floor((rect.y - reach) / NAV_STEP)),
            Math.min(grid.columns - 1, Math.floor((rect.x + rect.w + reach) / NAV_STEP)), Math.min(grid.rows - 1, Math.floor((rect.y + rect.h + reach) / NAV_STEP)));
        }
      }
      entry.version = game.obstacleVersion;
      entry.shapes = obstacleShapes();
    } else entry = null;
  }
  if (!entry || entry.version !== game.obstacleVersion || entry.map !== game.map) {
    entry = { version: game.obstacleVersion, map: game.map, shapes: obstacleShapes(), cache: new Map() };
    navCaches.set(layer, entry);
  }
  const navCache = entry.cache;
  const size = Math.round(radius);
  const key = high ? -size : size;
  let grid = navCache.get(key);
  if (!grid) {
    const columns = Math.ceil(game.map.width / NAV_STEP);
    const rows = Math.ceil(game.map.height / NAV_STEP);
    grid = { columns, rows, radius: size, high: upperOf() ? high : undefined, open: new Uint8Array(columns * rows) };
    fillGrid(grid, 0, 0, columns - 1, rows - 1);
    navCache.set(key, grid);
  }
  return grid;
}

function nearestOpenCell(grid, x, y) {
  const column = Math.max(0, Math.min(grid.columns - 1, Math.floor(x / NAV_STEP)));
  const row = Math.max(0, Math.min(grid.rows - 1, Math.floor(y / NAV_STEP)));
  for (let ring = 0; ring < 8; ring += 1) {
    let best = -1;
    let bestDistance = Infinity;
    for (let r = row - ring; r <= row + ring; r += 1) {
      for (let c = column - ring; c <= column + ring; c += 1) {
        if (r < 0 || c < 0 || r >= grid.rows || c >= grid.columns) continue;
        if (Math.max(Math.abs(r - row), Math.abs(c - column)) !== ring) continue;
        const index = r * grid.columns + c;
        if (!grid.open[index]) continue;
        const distance = Math.hypot(c * NAV_STEP + NAV_STEP / 2 - x, r * NAV_STEP + NAV_STEP / 2 - y);
        if (distance < bestDistance) {
          best = index;
          bestDistance = distance;
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

let searchPrevious = null;
let searchQueue = null;

// Путь по двум ярусам: клетки нижнего, потом верхнего; из одного в другой — на съездах
function findTierPath(startX, startY, targetX, targetY, radius, startHigh, targetHigh) {
  const low = navGrid(radius, false);
  const high = navGrid(radius, true);
  const { columns, rows } = low;
  const size = columns * rows;
  if (!low.switches || low.switchMap !== game.map) {
    low.switchMap = game.map;
    low.switches = new Uint8Array(size);
    for (let cell = 0; cell < size; cell += 1) {
      low.switches[cell] = tierSwitchAt((cell % columns + 0.5) * NAV_STEP, (Math.floor(cell / columns) + 0.5) * NAV_STEP) ? 1 : 0;
    }
  }
  const startCell = nearestOpenCell(startHigh ? high : low, startX, startY);
  const goalCell = nearestOpenCell(targetHigh ? high : low, targetX, targetY);
  if (startCell < 0 || goalCell < 0) return [];
  const start = startCell + (startHigh ? size : 0);
  const goal = goalCell + (targetHigh ? size : 0);
  if (start === goal) return [];
  if (!searchPrevious || searchPrevious.length < size * 2) {
    searchPrevious = new Int32Array(size * 2);
    searchQueue = new Int32Array(size * 2);
  }
  const previous = searchPrevious;
  previous.fill(-2, 0, size * 2);
  previous[start] = -1;
  const queue = searchQueue;
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  while (head < tail && previous[goal] === -2) {
    const current = queue[head++];
    const above = current >= size;
    const open = above ? high.open : low.open;
    const base = above ? size : 0;
    const cell = current - base;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    if (low.switches[cell]) {
      const other = cell + (above ? 0 : size);
      if (previous[other] === -2 && (above ? low.open : high.open)[cell]) {
        previous[other] = current;
        queue[tail++] = other;
      }
    }
    for (const [stepX, stepY] of DIRECTIONS) {
      const nextColumn = column + stepX;
      const nextRow = row + stepY;
      if (nextColumn < 0 || nextRow < 0 || nextColumn >= columns || nextRow >= rows) continue;
      const nextCell = nextRow * columns + nextColumn;
      if (!open[nextCell] || previous[nextCell + base] !== -2) continue;
      if (stepX && stepY && (!open[row * columns + nextColumn] || !open[nextRow * columns + column])) continue;
      previous[nextCell + base] = current;
      queue[tail++] = nextCell + base;
    }
  }
  if (previous[goal] === -2) return [];
  const path = [];
  for (let node = goal; node !== start; node = previous[node]) {
    const cell = node % size;
    path.push({ x: (cell % columns) * NAV_STEP + NAV_STEP / 2, y: Math.floor(cell / columns) * NAV_STEP + NAV_STEP / 2 });
  }
  path.reverse();
  return path;
}

export function findPath(startX, startY, targetX, targetY, radius, startHigh = undefined, targetHigh = undefined) {
  if (upperOf()) return findTierPath(startX, startY, targetX, targetY, radius, startHigh ?? tierAt(startX, startY), targetHigh ?? tierAt(targetX, targetY));
  const grid = navGrid(radius);
  const { columns, rows, open } = grid;
  const start = nearestOpenCell(grid, startX, startY);
  const goal = nearestOpenCell(grid, targetX, targetY);
  if (start < 0 || goal < 0 || start === goal) return [];
  const isOpen = (c, r) => c >= 0 && r >= 0 && c < columns && r < rows && open[r * columns + c] === 1;

  // Рабочие массивы поиска — общие на все вызовы (ботов много, путь ищут часто — без лишнего мусора в памяти)
  if (!searchPrevious || searchPrevious.length < columns * rows) {
    searchPrevious = new Int32Array(columns * rows);
    searchQueue = new Int32Array(columns * rows);
  }
  const previous = searchPrevious;
  previous.fill(-2, 0, columns * rows);
  previous[start] = -1;
  const queue = searchQueue;
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  while (head < tail && previous[goal] === -2) {
    const current = queue[head++];
    const column = current % columns;
    const row = Math.floor(current / columns);
    for (const [stepX, stepY] of DIRECTIONS) {
      const nextColumn = column + stepX;
      const nextRow = row + stepY;
      if (!isOpen(nextColumn, nextRow)) continue;
      if (stepX && stepY && (!isOpen(column + stepX, row) || !isOpen(column, row + stepY))) continue;
      const next = nextRow * columns + nextColumn;
      if (previous[next] !== -2) continue;
      previous[next] = current;
      queue[tail++] = next;
    }
  }
  if (previous[goal] === -2) return [];
  const path = [];
  for (let cell = goal; cell !== start; cell = previous[cell]) {
    path.push({ x: (cell % columns) * NAV_STEP + NAV_STEP / 2, y: Math.floor(cell / columns) * NAV_STEP + NAV_STEP / 2 });
  }
  path.reverse();
  return path;
}

// Следующая точка пути к цели; путь пересчитывается раз в interval секунд или если цель сместилась.
export function pathWaypoint(body, target, dt, interval = 0.45) {
  body.pathTimer = (body.pathTimer || 0) - dt;
  const moved = !body.pathTarget || Math.hypot(body.pathTarget.x - target.x, body.pathTarget.y - target.y) > 30;
  if (body.pathTimer <= 0 || moved) {
    body.path = findPath(body.x, body.y, target.x, target.y, body.radius, tierOf(body), tierOf(target));
    body.pathTarget = { x: target.x, y: target.y };
    body.pathTimer = interval;
  }
  while (body.path && body.path.length && Math.hypot(body.path[0].x - body.x, body.path[0].y - body.y) < 15) {
    body.path.shift();
  }
  return body.path && body.path.length ? body.path[0] : target;
}

export function followPath(body, target, dt, speed, interval = 0.45) {
  const waypoint = pathWaypoint(body, target, dt, interval);
  const distance = Math.hypot(waypoint.x - body.x, waypoint.y - body.y);
  if (distance > 6) moveBody(body, waypoint.x - body.x, waypoint.y - body.y, speed * dt);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
