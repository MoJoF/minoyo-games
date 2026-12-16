// --- КАРТЫ СВОБОДНОГО БОЯ: выбор карты, времени года и суток ---
// Большие карты (Посёлок, Карьер, Старый форт) собраны вручную: компактные, симметричные, без случайного леса —
// понятные линии, дома и камни как укрытия. Лето — лесная тема (js/missions.js), зима — зимняя (пруды замёрзли).
// На каждой: парные порталы (въехал — вылетел из парного, любой танк), холмы (js/terrain.js), рощи, изгороди
// с потайными ходами (кроны есть, стволов нет: под ними проезжают и прячутся).
// Входы в подземелье (map.caves, js/caves.js) ведут на второй слой карты (map.under, js/layers.js): ходы и залы
// в скале, темнота, свои бонусы. Порталы стоят далеко от входов.
// Зима — ёлка в центре любой карты; ночь — темнота, свет фар у всех танков, фонари вдоль дорог;
// зима + ночь — ещё и разноцветные гирлянды.
// У каждой большой карты 4 базы (запад, восток, север, юг), 8 мест появления, 3 точки захвата — годится любой режим.
// Ещё: два лагеря наёмников (js/skirmish.js, команда на команду), логово ассасинов (den), два осадных орудия
// (sieges) и зал Хозяина глубин в подземелье (under.bossHall) — js/minibosses.js.
// Всё строится из настроек детерминированно: гость собирает ту же карту, что и хост.

import { game } from "./state.js";
import { MAPS } from "./maps.js";
import { forestMap, winterMap } from "./missions.js";
import { PAD_RADIUS } from "./teleports.js";
import { pulseRing, sparks } from "./effects.js";
import { playSound } from "./sound.js";
import { isBlocked } from "./world.js";
import { TEXT } from "./texts.js";

export const SEASONS = ["summer", "winter"];
export const DAYTIMES = ["day", "night"];

const p = (x, y) => ({ x, y });

function seeded(seed) {
  let value = seed % 2147483647 || 1;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

// --- Базы на четырёх сторонах: стены с проходом к центру ---
function fourBases(width, height) {
  const cx = width / 2;
  const cy = height / 2;
  const west = {
    rect: { x: 70, y: cy - 160, w: 300, h: 320 },
    home: { x: 170, y: cy },
    spawns: [p(140, cy - 90), p(140, cy + 90), p(280, cy - 90), p(280, cy + 90)],
    walls: [
      { x: 70, y: cy - 160, w: 300, h: 18 }, { x: 70, y: cy + 142, w: 300, h: 18 },
      { x: 352, y: cy - 160, w: 18, h: 105 }, { x: 352, y: cy + 55, w: 18, h: 105 }
    ]
  };
  const mirrorX = (rect) => ({ ...rect, x: width - rect.x - (rect.w || 0) });
  const north = {
    rect: { x: cx - 160, y: 70, w: 320, h: 300 },
    home: { x: cx, y: 170 },
    spawns: [p(cx - 90, 140), p(cx + 90, 140), p(cx - 90, 280), p(cx + 90, 280)],
    walls: [
      { x: cx - 160, y: 70, w: 18, h: 300 }, { x: cx + 142, y: 70, w: 18, h: 300 },
      { x: cx - 160, y: 352, w: 105, h: 18 }, { x: cx + 55, y: 352, w: 105, h: 18 }
    ]
  };
  const mirrorY = (rect) => ({ ...rect, y: height - rect.y - (rect.h || 0) });
  return [
    west,
    { rect: mirrorX(west.rect), home: mirrorX(west.home), spawns: west.spawns.map(mirrorX), walls: west.walls.map(mirrorX) },
    north,
    { rect: mirrorY(north.rect), home: mirrorY(north.home), spawns: north.spawns.map(mirrorY), walls: north.walls.map(mirrorY) }
  ];
}

// --- Три карты: небольшие, собраны вручную, симметричные ---
// Размер у всех один. Каждый объект задан для верхней левой четверти и отражается в остальные (quad) или
// поворачивается к другой команде (pair). Случайного леса нет: деревья — только рощи (groves) и изгороди.
const W = 2800;
const H = 2000;
const CX = W / 2;
const CY = H / 2;

// Отражение объекта карты (sx — по горизонтали, sy — по вертикали): точка, прямоугольник, круг, изгородь, путь
function mirror(item, sx, sy) {
  if (Array.isArray(item)) return item.map((point) => mirror(point, sx, sy));
  if (item.path) return { ...item, path: mirror(item.path, sx, sy), ...(item.bridges ? { bridges: mirror(item.bridges, sx, sy) } : {}) };
  if (item.a) return { ...item, a: mirror(item.a, sx, sy), b: mirror(item.b, sx, sy) };
  return { ...item, x: sx ? W - item.x - (item.w || 0) : item.x, y: sy ? H - item.y - (item.h || 0) : item.y };
}

// Без повторов: объект на оси симметрии отражается сам в себя
function unique(list) {
  const seen = new Set();
  return list.filter((item) => {
    const key = JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const quad = (list) => unique([...list, ...list.map((item) => mirror(item, 1, 0)), ...list.map((item) => mirror(item, 0, 1)), ...list.map((item) => mirror(item, 1, 1))]);
const pair = (list) => unique([...list, ...list.map((item) => mirror(item, 1, 1))]);

// Порталы: из угла — в противоположный угол
const CORNER_PORTALS = [[p(160, 420), p(W - 160, H - 420)], [p(W - 160, 420), p(160, H - 420)]];

const LAYOUTS = {
  // Посёлок: улицы крест-накрест и кольцом, дома кварталами, площадь в центре; под улицами — коллекторы
  town: () => ({
    seed: 401,
    roads: [
      { width: 92, kind: "cobble", path: [p(0, CY), p(W, CY)] },
      { width: 80, kind: "cobble", path: [p(CX, 0), p(CX, H)] },
      ...quad([{ width: 76, path: [p(780, 600), p(CX, 600)] }, { width: 76, path: [p(780, 600), p(780, CY)] }])
    ],
    rivers: [],
    houses: quad([
      { x: 880, y: 680, w: 150, h: 100 }, { x: 1100, y: 700, w: 110, h: 90 },
      { x: 380, y: 380, w: 140, h: 100 }, { x: 820, y: 180, w: 150, h: 110 }, { x: 500, y: 660, w: 130, h: 100 }
    ]),
    covers: quad([
      { x: 900, y: 860, w: 72, h: 19 }, { x: 1190, y: 870, w: 19, h: 72 }, { x: 300, y: 700, w: 72, h: 19 }
    ]),
    rocks: [],
    hills: [],
    groves: quad([{ x: 170, y: 660, r: 60 }]),
    hedges: quad([{ a: p(690, 800), b: p(690, 920), secret: [0.35, 0.65] }]),
    portals: CORNER_PORTALS,
    pickups: quad([p(1020, 930), p(440, 580)]),
    guardian: p(CX, 1250),
    points: [{ id: "A", x: CX, y: 560 }, { id: "B", x: CX, y: CY, radius: 140, ring: 105 }, { id: "C", x: CX, y: H - 560 }],
    camps: pair([p(1080, 440)]),
    den: p(CX, 760),
    sieges: pair([p(1720, 440)]),
    mouths: quad([p(640, 460)]),
    under: {
      bossHall: { x: CX, y: CY, r: 190 },
      halls: [...quad([{ x: 640, y: 460, r: 95 }, { x: 640, y: CY, r: 120 }]), { x: CX, y: CY, r: 190 }],
      tunnels: quad([
        { width: 84, path: [p(640, 460), p(640, CY)] },
        { width: 84, path: [p(640, 460), p(CX, 460)] },
        { width: 84, path: [p(640, CY), p(CX, CY)] }
      ]),
      pickups: [p(640, CY), p(W - 640, CY), p(CX, CY)]
    }
  }),
  // Карьер: гора посреди карты и дорога кольцом вокруг неё, по углам холмы, валуны и пруды; под горой — штольни
  quarry: () => ({
    seed: 503,
    roads: [
      { width: 80, kind: "track", path: [p(800, CY), p(900, 640), p(CX, 520), p(W - 900, 640), p(W - 800, CY), p(W - 900, H - 640), p(CX, H - 520), p(900, H - 640), p(800, CY)] },
      ...quad([{ width: 84, path: [p(0, CY), p(800, CY)] }, { width: 70, kind: "track", path: [p(CX, 370), p(CX, 520)] }])
    ],
    rivers: quad([{ width: 140, path: [p(880, 180), p(1020, 230), p(1150, 180)], bridges: [] }]),
    houses: [],
    covers: quad([{ x: 940, y: 900, w: 19, h: 72 }, { x: 420, y: 780, w: 72, h: 19 }]),
    rocks: quad([{ x: 660, y: 860, w: 60, h: 54 }, { x: 1180, y: 680, w: 64, h: 56 }, { x: 300, y: 620, w: 64, h: 56 }]),
    hills: [{ x: CX, y: CY, r: 320 }, ...quad([{ x: 600, y: 520, r: 210 }])],
    groves: [],
    hedges: [],
    portals: CORNER_PORTALS,
    pickups: quad([p(600, 520), p(1250, 860)]),
    guardian: p(CX, 1250),
    points: [{ id: "A", x: CX, y: 560 }, { id: "B", x: CX, y: CY, radius: 140, ring: 105 }, { id: "C", x: CX, y: H - 560 }],
    camps: pair([p(1060, 420)]),
    den: p(CX, 760),
    sieges: pair([p(1740, 420)]),
    mouths: quad([p(1040, 820)]),
    under: {
      bossHall: { x: CX, y: CY, r: 170 },
      halls: [...quad([{ x: 1040, y: 820, r: 90 }, { x: 460, y: 480, r: 130 }, { x: CX, y: 700, r: 100 }]), { x: CX, y: CY, r: 170 }],
      tunnels: quad([
        { width: 80, path: [p(CX, 700), p(CX, CY)] },
        { width: 80, path: [p(1040, 820), p(760, 700), p(460, 480)] },
        { width: 80, path: [p(1040, 820), p(CX, 700)] },
        { width: 80, path: [p(1040, 820), p(900, CY)] }
      ]),
      pickups: quad([p(460, 480), p(CX, 700)])
    }
  }),
  // Старый форт: развалины крепости в центре (ворота с четырёх сторон, проломы), порталы из углов во двор;
  // под фортом — склеп
  fort: () => {
    const fx = CX - 460;
    const fy = CY - 340;
    const T = 34; // толщина стены
    return {
      seed: 607,
      // Сверху и снизу: ворота посередине и два пролома; слева и справа — ворота
      walls: quad([
        { x: fx, y: fy, w: 220, h: T }, { x: fx + 300, y: fy, w: 80, h: T },
        { x: fx, y: fy, w: T, h: 260 }
      ]),
      roads: [
        { width: 88, kind: "cobble", path: [p(0, CY), p(W, CY)] },
        { width: 76, kind: "cobble", path: [p(CX, 0), p(CX, H)] }
      ],
      rivers: [],
      houses: quad([{ x: 420, y: 200, w: 140, h: 100 }, { x: 640, y: 170, w: 120, h: 100 }, { x: 300, y: 620, w: 120, h: 100 }]),
      covers: quad([{ x: 1100, y: 900, w: 72, h: 19 }, { x: 1250, y: 760, w: 19, h: 72 }, { x: 700, y: 700, w: 72, h: 19 }]),
      // Башни по углам форта — камни
      rocks: quad([{ x: fx - 30, y: fy - 30, w: 90, h: 90, tower: true }]),
      hills: [],
      groves: [],
      hedges: quad([{ a: p(560, 820), b: p(800, 820), secret: [0.4, 0.62] }]),
      portals: [
        [p(160, 420), p(fx + 770, fy + 530)], [p(W - 160, H - 420), p(fx + 150, fy + 150)],
        [p(W - 160, 420), p(fx + 150, fy + 530)], [p(160, H - 420), p(fx + 770, fy + 150)]
      ],
      pickups: quad([p(1180, 1000), p(560, 420)]),
      guardian: p(CX, 1220),
      points: [{ id: "A", x: CX, y: 480 }, { id: "B", x: CX, y: CY, radius: 140, ring: 105 }, { id: "C", x: CX, y: H - 480 }],
      camps: pair([p(1100, 420)]),
      den: p(CX, 790),
      sieges: pair([p(1700, 420)]),
      mouths: quad([p(680, 520)]),
      under: {
        bossHall: { x: CX, y: CY, r: 200 },
        halls: [...quad([{ x: 680, y: 520, r: 90 }, { x: 680, y: CY, r: 100 }]), { x: CX, y: CY, r: 200 }],
        tunnels: quad([
          { width: 84, path: [p(680, 520), p(1000, 700), p(1250, 880)] },
          { width: 84, path: [p(680, 520), p(680, CY)] },
          { width: 84, path: [p(680, 520), p(CX, 460)] }
        ]),
        pickups: [p(680, CY), p(W - 680, CY), p(CX, CY)]
      }
    };
  }
};

export const ARENA_IDS = Object.keys(LAYOUTS);
// Для меню: «Своя для режима» (прежние карты), затем большие
export const MAP_CHOICES = ["auto", ...ARENA_IDS];

// Живая изгородь: деревья вплотную по линии; на участке secret (доли длины) — кроны без стволов (потайной ход)
function hedgeTrees(hedge, random) {
  const { a, b } = hedge;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const count = Math.max(2, Math.round(length / 30));
  const solid = [];
  const secret = [];
  for (let index = 0; index <= count; index += 1) {
    const t = index / count;
    const size = 34 + Math.floor(random() * 6);
    const tree = { x: a.x + (b.x - a.x) * t - size / 2, y: a.y + (b.y - a.y) * t - size / 2, w: size, h: size, kind: "tree", tone: random() };
    if (hedge.secret && t >= hedge.secret[0] && t <= hedge.secret[1]) secret.push({ ...tree, secret: true });
    else solid.push(tree);
  }
  return { solid, secret };
}

// Фонари вдоль дорог (через одного по сторонам); зимой ночью — гирлянды между ними
function roadLamps(map, garlands, random) {
  const lamps = [];
  const lines = [];
  const solid = map.walls.filter((wall) => wall.kind !== "tree");
  const blocked = (x, y) => solid.some((wall) => x > wall.x - 24 && x < wall.x + wall.w + 24 && y > wall.y - 24 && y < wall.y + wall.h + 24) ||
    isNearRiver(map, x, y);
  map.roads.forEach((road, index) => {
    let previous = null;
    let side = index % 2 ? 1 : -1;
    let travelled = 120;
    for (let k = 1; k < road.path.length; k += 1) {
      const a = road.path[k - 1];
      const b = road.path[k];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      travelled += length;
      if (travelled < 240) continue;
      travelled = 0;
      const nx = -(b.y - a.y) / length;
      const ny = (b.x - a.x) / length;
      const offset = road.width / 2 + 16;
      const lamp = { x: b.x + nx * offset * side, y: b.y + ny * offset * side, tone: random() };
      side = -side;
      if (lamp.x < 20 || lamp.y < 20 || lamp.x > map.width - 20 || lamp.y > map.height - 20 || blocked(lamp.x, lamp.y)) {
        previous = null;
        continue;
      }
      lamps.push(lamp);
      if (garlands && previous) lines.push({ a: previous, b: lamp, seed: random() });
      previous = lamp;
    }
  });
  map.lamps = lamps;
  map.garlands = lines;
}

function isNearRiver(map, x, y) {
  return map.walls.some((wall) => wall.kind === "water" && x > wall.x - 14 && x < wall.x + wall.w + 14 && y > wall.y - 14 && y < wall.y + wall.h + 14);
}

const TREE_SIZE = 96; // ёлка в центре
// Роща: деревья плотно, рядами со сдвигом, внутри круга
function groveTrees(grove, random) {
  const trees = [];
  const step = 38;
  for (let row = -Math.floor(grove.r / step); row <= Math.floor(grove.r / step); row += 1) {
    for (let col = -Math.floor(grove.r / step) - 1; col <= Math.floor(grove.r / step) + 1; col += 1) {
      const x = grove.x + col * step + (row % 2 ? step / 2 : 0);
      const y = grove.y + row * step * 0.87;
      if (Math.hypot(x - grove.x, y - grove.y) > grove.r) continue;
      const size = 32 + Math.floor(random() * 6);
      trees.push({ x: x - size / 2, y: y - size / 2, w: size, h: size, kind: "tree", tone: random() });
    }
  }
  return trees;
}

// --- Подземелье (js/layers.js): скала, в ней ходы (tunnels — ширина и путь) и залы (halls — круги) ---
// Стены — клетки скалы, где нет ни одной открытой точки (центр и углы); подряд идущие клетки слиты в полосы.
const UNDER_CELL = 32;

function distanceToPolyline(x, y, path) {
  let best = Infinity;
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1];
    const b = path[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}

export function underOpenAt(under, x, y, pad = 0) {
  return under.halls.some((hall) => Math.hypot(x - hall.x, y - hall.y) < hall.r - pad) ||
    under.tunnels.some((tunnel) => distanceToPolyline(x, y, tunnel.path) < tunnel.width / 2 - pad);
}

function buildUnder(plan) {
  const under = { halls: plan.halls, tunnels: plan.tunnels, pickups: plan.pickups, bossHall: plan.bossHall, obstacles: [] };
  const columns = Math.ceil(W / UNDER_CELL);
  const rows = Math.ceil(H / UNDER_CELL);
  const corners = [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]];
  const runs = [];
  let open = [];
  for (let row = 0; row < rows; row += 1) {
    let start = -1;
    const line = [];
    for (let col = 0; col <= columns; col += 1) {
      const rock = col < columns && !corners.some(([u, v]) => underOpenAt(under, (col + u) * UNDER_CELL, (row + v) * UNDER_CELL));
      if (rock && start < 0) start = col;
      if (!rock && start >= 0) {
        line.push({ start, end: col });
        start = -1;
      }
    }
    // Полосы, что совпадают с полосой строкой выше, удлиняют её вниз
    const next = [];
    for (const run of line) {
      const above = open.find((item) => item.start === run.start && item.end === run.end);
      if (above) {
        above.rect.h += UNDER_CELL;
        next.push(above);
      } else {
        const rect = { x: run.start * UNDER_CELL, y: row * UNDER_CELL, w: (run.end - run.start) * UNDER_CELL, h: UNDER_CELL, kind: "caveRock" };
        runs.push(rect);
        next.push({ ...run, rect });
      }
    }
    open = next;
  }
  under.obstacles = runs;
  return under;
}

function buildArena(id, season, daytime) {
  const winter = season === "winter";
  const layout = LAYOUTS[id]();
  const random = seeded(layout.seed * 13 + (winter ? 7 : 0));
  const bases = fourBases(W, H);
  const freeSpawns = [
    p(470, CY), p(W - 470, CY), p(CX, 470), p(CX, H - 470),
    p(260, 260), p(W - 260, 260), p(260, H - 260), p(W - 260, H - 260)
  ];
  const hedges = layout.hedges.map((hedge) => hedgeTrees(hedge, random));
  const spec = {
    id: id + ":" + season + ":" + daytime,
    label: TEXT.maps[id + ".label"],
    width: W, height: H, seed: layout.seed, density: 0,
    // Зимой все дороги — снежные (у колеи и брусчатки летние цвета)
    roads: winter ? layout.roads.map(({ kind, ...road }) => road) : layout.roads, rivers: layout.rivers, houses: layout.houses, covers: layout.covers,
    rocks: layout.rocks, walls: layout.walls || [], pickups: layout.pickups,
    points: layout.points
  };
  const map = winter ? winterMap(spec) : forestMap(spec);
  // Рощи и изгороди: стволы — препятствия; потайной участок изгороди — только кроны (поверх танков, js/render.js)
  for (const grove of layout.groves) map.walls.push(...groveTrees(grove, random));
  for (const hedge of hedges) map.walls.push(...hedge.solid);
  map.secretTrees = hedges.flatMap((hedge) => hedge.secret);
  map.hills = layout.hills;
  map.bases = bases;
  map.freeSpawns = freeSpawns;
  map.guardian = layout.guardian;
  map.camps = layout.camps;
  map.den = layout.den;
  map.sieges = layout.sieges;
  map.caves = layout.mouths.map((mouth, index) => ({ id: "c" + index, x: mouth.x, y: mouth.y }));
  map.under = buildUnder(layout.under);
  map.teleports = layout.portals.flatMap(([a, b], index) => [
    { id: "p" + index + "a", x: a.x, y: a.y, to: "p" + index + "b", portal: true },
    { id: "p" + index + "b", x: b.x, y: b.y, to: "p" + index + "a", portal: true }
  ]);
  decorateSeason(map, season, daytime, random);
  return map;
}

// Зима — ёлка в центре; ночь — темнота и фонари; зима + ночь — гирлянды
function decorateSeason(map, season, daytime, random) {
  const winter = season === "winter";
  const night = daytime === "night";
  if (winter) {
    const tree = { x: map.width / 2 - TREE_SIZE / 2, y: map.height / 2 - TREE_SIZE / 2, w: TREE_SIZE, h: TREE_SIZE, kind: "xmasTree" };
    // На старых картах в центре бывают ящики — убираем мешающие
    map.covers = map.covers.filter((cover) => !overlaps(cover, tree, 40));
    map.walls = map.walls.filter((wall) => !overlaps(wall, tree, 40));
    map.walls.push(tree);
  }
  if (night || winter) map.theme = { ...map.theme, ...(night ? { night: true } : {}), ...(winter && night ? { festive: true } : {}) };
  if (night && map.roads) roadLamps(map, winter, random);
}

// Свободное место рядом (по спирали): не в стене, ящике и не на базе
function freeSpotNear(map, x, y, radius) {
  const solids = [...map.walls, ...map.covers, ...map.bases.flatMap((base) => [...base.walls, base.rect])];
  for (let step = 0; step < 60; step += 1) {
    const angle = step * 2.4;
    const distance = step * 12;
    const spot = { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance };
    const body = { x: spot.x - radius, y: spot.y - radius, w: radius * 2, h: radius * 2 };
    if (!solids.some((rect) => overlaps(rect, body, 8))) return spot;
  }
  return { x, y };
}

function overlaps(a, b, pad) {
  return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
}

// Зимняя тема для старых маленьких карт: снег вместо травы
const OLD_WINTER = { style: "winter", ground: "#d9e3ec", tileLight: "rgba(255,255,255,.08)", tileDark: "rgba(40,70,110,.05)", border: "rgba(120,150,190,.35)" };

// Карта боя по настройкам меню: map — id из MAP_CHOICES («auto» — своя для режима), season, daytime
const cache = new Map();
export function versusMap(modeDef, settings) {
  let choice = MAP_CHOICES.includes(settings.map) ? settings.map : "auto";
  // Режиму нужна большая карта («Защита крепости») — «своя для режима» берётся из больших
  if (choice === "auto" && modeDef.arena) choice = modeDef.arena;
  const season = SEASONS.includes(settings.season) ? settings.season : "summer";
  const daytime = DAYTIMES.includes(settings.daytime) ? settings.daytime : "day";
  const key = (choice === "auto" ? modeDef.mapId : choice) + ":" + season + ":" + daytime;
  if (cache.has(key)) return cache.get(key);
  let map;
  if (choice === "auto") {
    const base = MAPS[modeDef.mapId];
    if (season === "summer" && daytime === "day") return base;
    map = { ...base, id: key, walls: base.walls.slice(), covers: base.covers.slice(),
      points: base.points.map((point) => ({ ...point })),
      theme: season === "winter" ? { ...base.theme, ...OLD_WINTER } : base.theme };
    if (season === "winter") {
      // Ёлка в центре: точка захвата вокруг неё шире, страж отходит в сторону
      for (const point of map.points) {
        if (Math.hypot(point.x - map.width / 2, point.y - map.height / 2) < 10) Object.assign(point, { radius: 140, ring: 80 });
      }
    }
    decorateSeason(map, season, daytime, seeded(map.width + map.height));
    if (season === "winter" && map.guardian) map.guardian = freeSpotNear(map, map.width / 2, map.height / 2 + 140, 30);
  } else {
    map = buildArena(choice, season, daytime);
  }
  cache.set(key, map);
  return map;
}

// Название для меню и подсказок
export function mapLabel(choice) {
  return choice === "auto" ? TEXT.maps.auto : TEXT.maps[choice + ".label"];
}

// --- Порталы свободного боя: въехал в площадку — через миг вылетел из парной. Любой танк, любая команда. ---
const PORTAL_CHARGE = 0.35;
export function updatePortals(dt) {
  if (!game.teleports || !game.teleports.length || !game.teleports[0].portal) return;
  for (const actor of game.actors) {
    if (!actor.alive || actor.kind !== "tank" || actor.immovable) continue;
    const pad = game.teleports.find((candidate) => Math.hypot(actor.x - candidate.x, actor.y - candidate.y) < PAD_RADIUS);
    if (actor.padLock) {
      if (!pad || pad.id !== actor.padLock) actor.padLock = null;
      continue;
    }
    if (!pad) {
      actor.padCharge = 0;
      continue;
    }
    actor.padCharge = (actor.padCharge || 0) + dt;
    if (actor.padCharge < PORTAL_CHARGE) continue;
    const target = game.teleports.find((candidate) => candidate.id === pad.to);
    if (!target) continue;
    sparks(actor.x, actor.y, "#7dffcf", 14, 220);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const angle = attempt * 0.9;
      const distance = attempt ? 40 + attempt * 8 : 0;
      const x = target.x + Math.cos(angle) * distance;
      const y = target.y + Math.sin(angle) * distance;
      if (!isBlocked(x, y, actor.radius + 2)) {
        Object.assign(actor, { x, y, renderX: x, renderY: y, velX: 0, velY: 0 });
        break;
      }
    }
    actor.padLock = target.id;
    actor.padCharge = 0;
    actor.path = [];
    sparks(actor.x, actor.y, "#c8fff0", 14, 220);
    pulseRing(target.x, target.y, PAD_RADIUS * 2, "#7dffcf");
    playSound("teleport", actor);
  }
}
