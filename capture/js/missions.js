// --- КАМПАНИЯ: МИРЫ, КАРТЫ И МИССИИ ---
// Здесь только данные. Как они оживают (волны, цели, звёзды) — в campaign.js.
//
// Волна (waves) появляется, когда выполнено её условие:
//   at: 12          — на 12-й секунде миссии;
//   afterClear: true — все прошлые волны вышли и врагов не осталось;
//   on: "route:3"   — по событию миссии (грузовик доехал до 3-й точки, взяли флаг…);
//   zone: {x,y,r}   — игрок въехал в круг.
// delay — подождать ещё столько секунд, every — повторять волну, limit — сколько раз.
// Враг: type (см. ENEMY_TYPES в campaign.js), x, y, order — что делает:
//   hunt — ищет и атакует; guard — сторожит место (radius), просыпается, если подъехать или выстрелить;
//   siege — атакует объект миссии (склад, грузовик); points — отбивает точки.
//
// Сюжет: story — абзацы для окна миссии (всего до ~400 знаков, чтобы читалось на телефоне),
// storyAfter — пара строк на экране итогов после победы, связка со следующей миссией.
// У сообщений и волн может быть from — кто говорит по рации (см. CAST): «Бор: …».

// --- Сюжет ---
// Долина Семи Рек против корпорации «Кронверк», чьи машины без экипажей валят лес, вычерпывают реки
// и забирают топливо. Мы — остатки армии Долины. Путь: лес → пустыня → зима → завод.
// Полная история с боссами следующих миров — в ROADMAP.md, раздел 4а.
export const CAST = {
  bor: "Бор",      // капитан Ольха Бор, командир отряда, на связи; в «Лесопилке» воюет рядом
  gaika: "Гайка",  // механик отряда, чинит и разгадывает машины «Кронверка»
  ezh: "Ёж",       // союзный экипаж, появляется в «Трёх полянах»
  strizh: "Стриж"  // союзный экипаж, появляется в «Трёх полянах»
};

// --- Генератор лесной карты ---
function makeRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToSegment(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length));
  return Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
}

function distanceToPath(x, y, path) {
  let best = Infinity;
  for (let index = 1; index < path.length; index += 1) best = Math.min(best, distanceToSegment(x, y, path[index - 1], path[index]));
  return best;
}

const FOREST_THEME = {
  ground: "#2f5a35",
  tileLight: "rgba(214,240,160,.035)",
  tileDark: "rgba(0,0,0,.04)",
  border: "rgba(214,240,180,.16)",
  road: "#8a7650",
  roadEdge: "#6c5b3c",
  bush: ["#3f7a3c", "#4b8a43", "#36693a"],
  flowers: ["#f4d35e", "#f2f5ea", "#ee8fb5"]
};

// Плавная линия через опорные точки (центростремительный сплайн Катмулла — Рома): повороты дорог и рек
// скруглены, а сама линия проходит через каждую точку — мосты и развилки остаются на месте.
function smoothPath(points, step = 22) {
  if (points.length < 3) return points;
  // Виртуальные точки на концах продолжают крайние отрезки — линия не загибается у края карты.
  const first = points[0];
  const last = points[points.length - 1];
  const list = [
    { x: 2 * first.x - points[1].x, y: 2 * first.y - points[1].y },
    ...points,
    { x: 2 * last.x - points[points.length - 2].x, y: 2 * last.y - points[points.length - 2].y }
  ];
  const knot = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
  const mix = (a, b, ta, tb, t) => ({
    x: ((tb - t) * a.x + (t - ta) * b.x) / (tb - ta),
    y: ((tb - t) * a.y + (t - ta) * b.y) / (tb - ta)
  });
  const result = [{ x: first.x, y: first.y }];
  for (let index = 1; index < list.length - 2; index += 1) {
    const [p0, p1, p2, p3] = [list[index - 1], list[index], list[index + 1], list[index + 2]];
    const t1 = knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const count = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
    for (let k = 1; k <= count; k += 1) {
      const t = t1 + (t2 - t1) * k / count;
      const a1 = mix(p0, p1, 0, t1, t);
      const a2 = mix(p1, p2, t1, t2, t);
      const a3 = mix(p2, p3, t2, t3, t);
      const c = mix(mix(a1, a2, 0, t2, t), mix(a2, a3, t1, t3, t), t1, t2, t);
      result.push({ x: Math.round(c.x * 10) / 10, y: Math.round(c.y * 10) / 10 });
    }
  }
  return result;
}

// Река: широкая лента воды. Танки её не переезжают, снаряды перелетают. Переправа — только по мостам.
// Вода собирается из квадратов вдоль русла; у мостов квадраты пропускаются.
const BRIDGE_SPAN = 150;

function riverParts(river) {
  const water = [];
  const bridges = [];
  const side = river.width * 0.8;
  const span = river.span || BRIDGE_SPAN;
  for (const bridge of river.bridges || []) {
    // Направление русла у моста — чтобы положить настил поперёк.
    let best = Infinity;
    let angle = 0;
    for (let index = 1; index < river.path.length; index += 1) {
      const a = river.path[index - 1];
      const b = river.path[index];
      const distance = distanceToSegment(bridge.x, bridge.y, a, b);
      if (distance < best) {
        best = distance;
        angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      }
    }
    bridges.push({ x: bridge.x, y: bridge.y, angle, span, length: river.width + 56 });
  }
  for (let index = 1; index < river.path.length; index += 1) {
    const a = river.path[index - 1];
    const b = river.path[index];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14);
    for (let step = 0; step < steps; step += 1) {
      const x = a.x + (b.x - a.x) * step / steps;
      const y = a.y + (b.y - a.y) * step / steps;
      if (bridges.some((bridge) => Math.hypot(x - bridge.x, y - bridge.y) < span / 2 + side / 2)) continue;
      water.push({ x: x - side / 2, y: y - side / 2, w: side, h: side, kind: "water", low: true });
    }
  }
  return { water, bridges };
}

// Лес: деревья растут везде, кроме полян (clear), дорог (roads), рек и места вокруг построек.
function forestMap(spec) {
  const {
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers = [],
    rocks = [], logs = [], pickups = [], points = [], density = 0.62, spacing = 92
  } = spec;
  // Дороги и реки — плавные; kind дороги — покрытие (см. ROAD_KINDS в render.js), по умолчанию грунтовка.
  const roads = (spec.roads || []).map((road, index) => ({ kind: "dirt", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, seed: seed * 17 + index * 5, path: smoothPath(river.path) }));
  const random = makeRandom(seed);
  const solids = [...walls, ...houses, ...covers, ...rocks, ...logs];
  const parts = rivers.map(riverParts);
  const trees = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.55;
      const centerY = y + (random() - 0.5) * spacing * 0.55;
      const size = 30 + Math.floor(random() * 9);
      if (centerX < 24 || centerY < 24 || centerX > width - 24 || centerY > height - 24) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => distanceToPath(centerX, centerY, road.path) < road.width / 2 + 26)) continue;
      if (rivers.some((river) => distanceToPath(centerX, centerY, river.path) < river.width / 2 + 30)) continue;
      if (solids.some((rect) => centerX > rect.x - 48 && centerX < rect.x + rect.w + 48 &&
        centerY > rect.y - 48 && centerY < rect.y + rect.h + 48)) continue;
      trees.push({ x: centerX - size / 2, y: centerY - size / 2, w: size, h: size, kind: "tree", tone: random() });
    }
  }
  const decor = [];
  for (let index = 0; index < width * height / 26000; index += 1) {
    const x = random() * width;
    const y = random() * height;
    if (roads.some((road) => distanceToPath(x, y, road.path) < road.width / 2)) continue;
    if (rivers.some((river) => distanceToPath(x, y, river.path) < river.width / 2 + 14)) continue;
    decor.push({ x, y, size: 8 + random() * 14, kind: random() < 0.78 ? "bush" : "flowers", tone: random() });
  }
  return {
    id, label, width, height,
    viewHeight: 780,
    theme: FOREST_THEME,
    guardian: null,
    bases: [],
    freeSpawns: [],
    walls: [
      ...walls.map((wall) => ({ kind: "wall", ...wall })),
      ...houses.map((house, index) => ({ kind: "house", tone: (index * 0.37 + seed * 0.11) % 1, ...house })),
      ...parts.flatMap((part) => part.water),
      ...rocks.map((rock) => ({ kind: "rock", ...rock })),
      ...logs.map((log) => ({ kind: "log", ...log })),
      ...trees
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads,
    rivers,
    bridges: parts.flatMap((part) => part.bridges),
    decor
  };
}

const p = (x, y) => ({ x, y });
// Короткие записи врагов: e("trooper", 100, 200, "guard", 400).
const e = (type, x, y, order, radius) => ({ type, x, y, ...(order ? { order } : {}), ...(radius ? { radius } : {}) });

// --- Мир 1: Лес ---
// Каждая миссия — несколько участков подряд: поляна, мост, деревня, застава… Волны по зонам
// просыпаются, когда отряд доходит до участка, поэтому на поле одновременно не больше десятка врагов.

// 1. Опушка: дорога на восток → мост через реку → деревня Берёзовка → застава.
const edgeOfForest = {
  id: "forest-1",
  title: "Опушка",
  brief: "Враги заняли лесную дорогу. Пройди по ней на восток: опушка, мост, деревня Берёзовка и застава в конце.",
  story: [
    "Долина Семи Рек жила тихо, пока на востоке не задымил завод «Кронверка». Его танки без экипажей валят лес, вычерпывают реки и забирают топливо.",
    "От армии Долины остался наш отряд. Ты — «Искра», водитель последнего исправного танка. Капитан Бор приказала начать с малого: отбить лесную дорогу к деревне Берёзовка."
  ],
  storyAfter: "Дорога свободна. В Берёзовке говорят: машины «Кронверка» уже идут к старой лесопилке, где спрятаны наши припасы.",
  lives: 4,
  star3: { type: "time", value: 420 },
  map: forestMap({
    id: "forest-1", label: "Опушка", width: 4200, height: 2400, seed: 11,
    clear: [
      { x: 250, y: 1200, r: 260 }, { x: 1050, y: 1150, r: 300 }, { x: 2000, y: 1150, r: 180 }, { x: 1450, y: 500, r: 150 },
      { x: 2600, y: 1200, r: 400 }, { x: 2550, y: 150, r: 150 }, { x: 3700, y: 1200, r: 340 }, { x: 4080, y: 1200, r: 160 },
      { x: 1100, y: 600, r: 120 }, { x: 2600, y: 1900, r: 160 }, { x: 3300, y: 1800, r: 150 }
    ],
    roads: [
      { width: 140, path: [p(0, 1200), p(600, 1150), p(1000, 1180), p(1400, 1140), p(1700, 1150), p(2000, 1170), p(2600, 1200), p(3200, 1180), p(3700, 1200), p(4200, 1200)] },
      { width: 120, kind: "track", path: [p(2600, 1200), p(2650, 700), p(2550, 0)] }
    ],
    rivers: [{ width: 130, path: [p(1600, 0), p(1720, 600), p(1700, 1150), p(1780, 1750), p(1700, 2400)], bridges: [p(1700, 1150)] }],
    houses: [
      { x: 2380, y: 1000, w: 110, h: 70 }, { x: 2760, y: 980, w: 90, h: 90 }, { x: 2900, y: 1010, w: 70, h: 80 },
      { x: 2440, y: 1320, w: 80, h: 100 }, { x: 2720, y: 1320, w: 120, h: 70 }
    ],
    walls: [
      { x: 3560, y: 1040, w: 24, h: 90 }, { x: 3560, y: 1270, w: 24, h: 90 },
      { x: 3820, y: 1060, w: 90, h: 24 }, { x: 3820, y: 1320, w: 90, h: 24 }
    ],
    covers: [
      { x: 1030, y: 1010, w: 64, h: 24 }, { x: 1170, y: 1250, w: 24, h: 64 }, { x: 900, y: 1260, w: 64, h: 24 },
      { x: 1880, y: 1010, w: 24, h: 60 }, { x: 1880, y: 1260, w: 24, h: 60 },
      { x: 2560, y: 1080, w: 60, h: 24 }, { x: 2600, y: 1300, w: 60, h: 24 }, { x: 2330, y: 1180, w: 24, h: 60 },
      { x: 3300, y: 1080, w: 60, h: 24 }, { x: 3300, y: 1300, w: 60, h: 24 }, { x: 3450, y: 1190, w: 24, h: 60 }
    ],
    rocks: [{ x: 700, y: 800, w: 90, h: 70 }, { x: 1250, y: 1600, w: 80, h: 90 }, { x: 3300, y: 700, w: 100, h: 80 }],
    pickups: [p(1100, 600), p(2600, 1900), p(3300, 1800), p(2000, 1150)]
  }),
  start: p(250, 1200),
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: очисти дорогу до самой заставы" },
    { at: 5, from: CAST.bor, text: "Езжай по дороге на восток. Укрывайся за ящиками" },
    { at: 12, from: CAST.gaika, text: "Пушку меняй перед миссией: дробовик, миномёт, тесла — на любой вкус" },
    { at: 24, from: CAST.gaika, text: "Пробел — модуль: рывок, щит, мина или ремонт. Его тоже выбирают перед миссией" }
  ],
  waves: [
    // Опушка
    { at: 0, enemies: [
      e("scout", 1000, 1080, "guard", 500), e("scout", 1100, 1230, "guard", 500),
      e("scout", 1150, 1100, "guard", 500), e("trooper", 1200, 1180, "guard", 500)
    ] },
    // Пост за мостом
    { at: 0, enemies: [e("trooper", 1980, 1060, "guard", 520), e("trooper", 1980, 1250, "guard", 520), e("sniper", 2080, 1150, "guard", 680)] },
    { zone: { x: 1400, y: 1150, r: 220 }, from: CAST.bor, text: "Засада с севера, вдоль реки!", enemies: [
      e("scout", 1450, 500, "hunt"), e("scout", 1500, 560, "hunt")
    ] },
    // Деревня
    { at: 0, enemies: [
      e("trooper", 2500, 1120, "guard", 450), e("trooper", 2700, 1260, "guard", 450), e("scout", 2600, 1050, "guard", 450),
      e("shotgun", 2560, 1260, "guard", 300), e("heavy", 2650, 1200, "guard", 450)
    ] },
    { zone: { x: 2250, y: 1190, r: 200 }, checkpoint: p(2000, 1150), text: "Берёзовка. За домами дробовик — не подпускай его вплотную", enemies: [] },
    { zone: { x: 2600, y: 1200, r: 220 }, delay: 5, from: CAST.bor, text: "С севера идёт подмога врагу!", enemies: [
      e("trooper", 2520, 120, "hunt"), e("trooper", 2600, 180, "hunt"), e("scout", 2560, 240, "hunt"), e("scout", 2480, 200, "hunt")
    ] },
    // Застава
    { at: 0, enemies: [
      e("turret", 3600, 990), e("turret", 3600, 1410),
      e("heavy", 3750, 1200, "guard", 500), e("trooper", 3700, 1080, "guard", 500),
      e("trooper", 3700, 1320, "guard", 500), e("sniper", 3950, 1200, "guard", 560), e("mortar", 4020, 1090, "guard", 420)
    ] },
    { zone: { x: 3200, y: 1190, r: 220 }, checkpoint: p(2700, 1200), from: CAST.bor, text: "Застава! Турели бьют далеко — подходи от укрытия к укрытию", enemies: [] },
    { zone: { x: 3350, y: 1190, r: 260 }, delay: 3, from: CAST.gaika, text: "За стенами мортирщик! Красный круг — туда упадёт мина, уезжай из него", enemies: [] },
    { afterClear: true, delay: 2, text: "Последние — с востока! Поджигатель, держи дистанцию", enemies: [
      e("heavy", 4100, 1150, "hunt"), e("trooper", 4100, 1260, "hunt"), e("torcher", 4050, 1100, "hunt"), e("scout", 4050, 1300, "hunt")
    ] }
  ]
};

// 2. Лесопилка: удержать склад 3 минуты, враги идут по четырём дорогам; западная — через мост.
const sawmill = {
  id: "forest-2",
  title: "Лесопилка",
  brief: "Удержи склад с припасами 3 минуты. Враги пойдут по четырём дорогам, с запада — через мост.",
  story: [
    "На старой лесопилке спрятан склад: снаряды, запчасти и бочки с топливом. Без них отряду не протянуть и недели.",
    "Механик Гайка грузит всё в машины, но ему нужно время. Колонны «Кронверка» идут сразу по четырём дорогам. Бор и ты держите склад, пока Гайка не закончит."
  ],
  storyAfter: "Припасы спасены. Гайка залил топливо в грузовик — теперь его надо провести через лес в лагерь у Старого брода.",
  lives: 3,
  star3: { type: "health", value: 0.5, label: "Склад цел больше чем наполовину" },
  map: forestMap({
    id: "forest-2", label: "Лесопилка", width: 3200, height: 2800, seed: 23,
    clear: [
      { x: 1600, y: 1400, r: 450 }, { x: 1600, y: 120, r: 150 }, { x: 150, y: 1450, r: 150 }, { x: 3050, y: 1250, r: 160 },
      { x: 1900, y: 2650, r: 160 }, { x: 1100, y: 800, r: 130 }, { x: 2300, y: 2000, r: 140 }, { x: 2400, y: 700, r: 130 },
      { x: 450, y: 2300, r: 130 }
    ],
    roads: [
      { width: 140, kind: "gravel", path: [p(1600, 0), p(1600, 1400)] },
      { width: 140, path: [p(0, 1450), p(820, 1440), p(1600, 1400)] },
      { width: 140, kind: "gravel", path: [p(3200, 1250), p(2400, 1350), p(1600, 1400)] },
      { width: 140, kind: "track", path: [p(1900, 2800), p(1700, 2000), p(1600, 1400)] }
    ],
    rivers: [{ width: 120, path: [p(350, 0), p(600, 700), p(820, 1440), p(700, 2100), p(900, 2800)], bridges: [p(820, 1440)] }],
    houses: [{ x: 1250, y: 1150, w: 140, h: 80 }, { x: 1800, y: 1130, w: 110, h: 80 }, { x: 1820, y: 1560, w: 120, h: 90 }],
    logs: [{ x: 1300, y: 1620, w: 130, h: 30 }, { x: 1420, y: 980, w: 30, h: 110 }, { x: 1950, y: 1000, w: 130, h: 30 }, { x: 1180, y: 1500, w: 30, h: 120 }],
    covers: [
      { x: 1480, y: 1220, w: 56, h: 24 }, { x: 1700, y: 1560, w: 56, h: 24 }, { x: 1440, y: 1520, w: 24, h: 56 },
      { x: 1760, y: 1250, w: 24, h: 56 }, { x: 1100, y: 1380, w: 24, h: 56 }, { x: 2100, y: 1300, w: 24, h: 56 },
      { x: 1580, y: 900, w: 56, h: 24 }, { x: 1680, y: 1900, w: 56, h: 24 }, { x: 1000, y: 1370, w: 24, h: 56 }
    ],
    pickups: [p(1100, 800), p(2300, 2000), p(2400, 700), p(450, 2300)]
  }),
  start: p(1500, 1600),
  allies: [{ x: 1700, y: 1660, hull: "medium", weapon: "tesla", module: "repair", name: CAST.bor }],
  objective: { type: "defend", duration: 180, depot: { x: 1600, y: 1400, w: 120, h: 90, health: 60, label: "Склад" } },
  messages: [
    { at: 0.6, text: "Миссия: удержи склад 3:00" },
    { at: 4, from: CAST.bor, text: "Враги придут по дорогам. Встречай их на подходе, у склада их встречу теслой" },
    { at: 90, from: CAST.gaika, text: "Половину погрузил! Держитесь ещё немного" }
  ],
  waves: [
    { at: 6, text: "Враги на севере!", enemies: [e("scout", 1560, 80, "siege"), e("scout", 1640, 80, "siege"), e("scout", 1600, 170, "siege")] },
    { at: 22, text: "Враги на западе, у моста!", enemies: [e("trooper", 80, 1410, "siege"), e("trooper", 80, 1490, "siege"), e("scout", 170, 1450, "hunt")] },
    { at: 40, from: CAST.bor, text: "С востока едет громила!", enemies: [e("heavy", 3120, 1250, "siege"), e("scout", 3040, 1200, "hunt"), e("scout", 3040, 1300, "hunt")] },
    { at: 58, text: "С юга! Там снайпер", enemies: [e("trooper", 1880, 2720, "siege"), e("trooper", 1960, 2700, "siege"), e("sniper", 1900, 2620, "hunt")] },
    { at: 76, from: CAST.gaika, text: "Поджигатели! Не пускай их к складу — там бочки с топливом", enemies: [
      e("trooper", 1600, 80, "siege"), e("torcher", 1650, 150, "siege"), e("trooper", 80, 1450, "siege"), e("torcher", 160, 1400, "siege")
    ] },
    { at: 96, text: "Восток и юг!", enemies: [
      e("heavy", 3120, 1250, "siege"), e("trooper", 3040, 1300, "siege"), e("scout", 1880, 2720, "siege"), e("scout", 1960, 2680, "hunt")
    ] },
    { at: 116, text: "Снайпер на севере, мортирщик на юге! Мины летят через крыши", enemies: [
      e("sniper", 1600, 100, "hunt"), e("trooper", 1560, 160, "siege"), e("trooper", 1640, 160, "siege"), e("heavy", 120, 1450, "siege"),
      e("mortar", 1900, 2660, "siege")
    ] },
    { at: 136, from: CAST.bor, text: "Два громилы и разрядник! Не жмитесь друг к другу — молния перескакивает", enemies: [
      e("heavy", 100, 1450, "siege"), e("heavy", 3120, 1250, "siege"), e("tesla", 1880, 2720, "siege"), e("scout", 1960, 2700, "siege")
    ] },
    { at: 156, from: CAST.gaika, text: "Последние бочки! Не пускай их к складу!", enemies: [
      e("trooper", 1600, 90, "siege"), e("torcher", 1640, 160, "siege"), e("trooper", 80, 1450, "siege"), e("scout", 160, 1410, "siege"),
      e("heavy", 3120, 1250, "siege"), e("mortar", 3040, 1300, "siege"), e("trooper", 1900, 2700, "siege")
    ] }
  ]
};

// 3. Обоз: долгая дорога с засадами, мост через реку, деревня Сосновка, подъём к броду.
const convoyRoute = [
  p(200, 2500), p(700, 2400), p(1100, 2100), p(1500, 2050), p(1900, 1700), p(2250, 1500),
  p(2600, 1350), p(3000, 1250), p(3400, 950), p(3700, 700), p(4000, 520), p(4250, 300)
];
const convoy = {
  id: "forest-3",
  title: "Обоз",
  brief: "Грузовик с топливом едет к своим через мост и деревню. Он движется, только когда рядом кто-то из отряда, и стоит, пока поблизости враги.",
  story: [
    "Грузовик Гайки везёт топливо в лагерь у Старого брода. Там ждут два экипажа, которым не на чем ехать в бой.",
    "Дорога петляет по чаще, и машины «Кронверка» стерегут её в засадах. У грузовика нет брони: он едет, только если ты рядом, и прячется, когда впереди враг."
  ],
  storyAfter: "Топливо в лагере. Два танка снова на ходу — отряд стал сильнее.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Грузовик цел больше чем наполовину" },
  map: forestMap({
    id: "forest-3", label: "Обоз", width: 4400, height: 2800, seed: 37,
    clear: [
      { x: 250, y: 2450, r: 240 }, { x: 1300, y: 2550, r: 130 }, { x: 900, y: 1700, r: 130 }, { x: 1500, y: 1600, r: 150 },
      { x: 1400, y: 2700, r: 130 }, { x: 2500, y: 1450, r: 170 }, { x: 3000, y: 1250, r: 360 }, { x: 3550, y: 450, r: 150 },
      { x: 3050, y: 150, r: 140 }, { x: 4250, y: 1100, r: 140 }, { x: 3800, y: 1600, r: 150 }, { x: 4200, y: 320, r: 240 },
      { x: 2700, y: 2200, r: 150 }, { x: 600, y: 1300, r: 130 }
    ],
    roads: [
      { width: 150, kind: "gravel", path: convoyRoute },
      { width: 120, kind: "track", path: [p(3000, 1250), p(2900, 600), p(3050, 0)] },
      { width: 120, path: [p(1500, 2050), p(1400, 2800)] }
    ],
    rivers: [{ width: 130, path: [p(1800, 0), p(2100, 800), p(2250, 1500), p(2150, 2200), p(2400, 2800)], bridges: [p(2250, 1500)] }],
    houses: [
      { x: 2750, y: 1080, w: 100, h: 80 }, { x: 3120, y: 920, w: 90, h: 80 }, { x: 2800, y: 1400, w: 90, h: 100 },
      { x: 3150, y: 1330, w: 110, h: 80 }, { x: 3300, y: 1250, w: 80, h: 90 }
    ],
    covers: [
      { x: 820, y: 2280, w: 60, h: 24 }, { x: 1180, y: 1980, w: 24, h: 60 }, { x: 1700, y: 1760, w: 60, h: 24 },
      { x: 2420, y: 1530, w: 60, h: 24 }, { x: 2930, y: 1150, w: 60, h: 24 }, { x: 3050, y: 1340, w: 24, h: 60 },
      { x: 3560, y: 860, w: 60, h: 24 }, { x: 4050, y: 640, w: 24, h: 60 }
    ],
    rocks: [{ x: 1450, y: 2250, w: 90, h: 80 }, { x: 2600, y: 1900, w: 100, h: 80 }, { x: 3600, y: 1100, w: 90, h: 80 }],
    pickups: [p(600, 1300), p(2700, 2200), p(3800, 1600), p(3000, 1250)]
  }),
  start: p(280, 2380),
  objective: { type: "escort", route: convoyRoute, truck: { health: 60, speed: 72, label: "Грузовик" }, nearDistance: 330 },
  messages: [
    { at: 0.6, text: "Миссия: доведи грузовик до Старого брода" },
    { at: 4.5, from: CAST.gaika, text: "Не отставай, без тебя я не поеду!" }
  ],
  waves: [
    { on: "route:2", text: "Засада справа! Дробовик бьёт вплотную", enemies: [e("shotgun", 1300, 2550, "siege"), e("scout", 1360, 2480, "siege"), e("scout", 900, 1700, "hunt")] },
    { on: "route:3", text: "Снайпер на поляне впереди!", enemies: [
      e("trooper", 1380, 2720, "siege"), e("trooper", 1440, 2680, "siege"), e("sniper", 1500, 1600, "guard", 700)
    ] },
    { at: 0, enemies: [e("trooper", 2480, 1400, "guard", 480), e("trooper", 2520, 1520, "guard", 480)] },
    { on: "route:4", from: CAST.bor, text: "Враги за мостом!", enemies: [e("heavy", 2550, 1450, "siege"), e("scout", 2450, 1380, "siege")] },
    { on: "route:5", text: "Погоня сзади!", enemies: [e("scout", 1500, 1600, "hunt"), e("scout", 900, 1700, "hunt")] },
    { at: 0, enemies: [
      e("trooper", 2900, 1200, "guard", 420), e("trooper", 3100, 1260, "guard", 420),
      e("scout", 3000, 1150, "guard", 420), e("turret", 3050, 1460), e("torcher", 3230, 1200, "guard", 380),
      e("shotgun", 2850, 1300, "guard", 300)
    ] },
    { on: "route:6", text: "Сосновка. Между домами поджигатель и дробовик!", enemies: [] },
    { on: "route:7", from: CAST.gaika, text: "С севера по дороге ещё машины!", enemies: [
      e("trooper", 3000, 120, "hunt"), e("trooper", 3100, 180, "hunt"), e("scout", 3050, 240, "hunt")
    ] },
    { on: "route:8", from: CAST.gaika, text: "На холме снайпер и мортирщик! Мины бьют по грузовику — убери мортирщика", enemies: [
      e("sniper", 3550, 450, "guard", 700), e("mortar", 3620, 380, "guard", 360), e("trooper", 4250, 1080, "siege"), e("trooper", 4200, 1150, "siege")
    ] },
    { on: "route:9", text: "Два громилы из чащи!", enemies: [e("heavy", 3800, 1600, "siege"), e("heavy", 4250, 1100, "siege")] },
    { on: "route:10", from: CAST.bor, text: "Последняя засада у самого брода!", enemies: [
      e("trooper", 4150, 250, "siege"), e("trooper", 4300, 380, "siege"), e("torcher", 4100, 400, "hunt"), e("scout", 4300, 250, "hunt")
    ] }
  ]
};

// 4. Три поляны: река делит лес пополам, через неё два моста; подкрепления врага идут с востока.
const glades = {
  id: "forest-4",
  title: "Три поляны",
  brief: "Отбей у врага три поляны: A, B и C. Победа — когда все три твои одновременно. Поляна C за рекой, к ней ведут два моста.",
  story: [
    "Топливо оживило ещё два танка: «Ёж» и «Стриж». Теперь вас трое.",
    "Бор хочет поставить на трёх полянах вышки связи, чтобы видеть весь лес. Но машины «Кронверка» заняли поляны первыми. Отбейте их и удержите все три разом."
  ],
  storyAfter: "Вышки работают и сразу поймали сигнал: все машины в лесу идут на знамя-маяк из крепости на холме.",
  lives: 4,
  star3: { type: "time", value: 420 },
  map: forestMap({
    id: "forest-4", label: "Три поляны", width: 3600, height: 3000, seed: 53,
    clear: [
      { x: 900, y: 700, r: 260 }, { x: 1700, y: 2300, r: 260 }, { x: 2900, y: 900, r: 280 }, { x: 300, y: 2700, r: 240 },
      { x: 3450, y: 200, r: 180 }, { x: 3450, y: 2800, r: 180 }, { x: 1900, y: 850, r: 140 }, { x: 2500, y: 1450, r: 140 },
      { x: 2200, y: 2650, r: 140 }, { x: 3200, y: 1800, r: 140 }, { x: 600, y: 1600, r: 130 }
    ],
    roads: [
      { width: 130, kind: "track", path: [p(300, 2700), p(500, 1700), p(900, 700)] },
      { width: 130, path: [p(300, 2700), p(1000, 2500), p(1700, 2300)] },
      { width: 130, kind: "track", path: [p(900, 700), p(1200, 1500), p(1700, 2300)] },
      { width: 130, kind: "gravel", path: [p(900, 700), p(1700, 900), p(2900, 900)] },
      { width: 130, kind: "gravel", path: [p(1700, 2300), p(2300, 1500), p(2900, 900)] },
      { width: 130, path: [p(3600, 100), p(2900, 900)] },
      { width: 130, path: [p(3600, 2900), p(3100, 1900), p(2900, 900)] }
    ],
    rivers: [{ width: 130, path: [p(1500, 0), p(1700, 900), p(2300, 1500), p(2600, 2300), p(2650, 3000)], bridges: [p(1700, 900), p(2300, 1500)] }],
    covers: [
      { x: 800, y: 620, w: 60, h: 24 }, { x: 980, y: 740, w: 24, h: 60 }, { x: 840, y: 820, w: 60, h: 24 },
      { x: 1620, y: 2220, w: 60, h: 24 }, { x: 1800, y: 2300, w: 24, h: 60 }, { x: 1600, y: 2400, w: 60, h: 24 },
      { x: 2820, y: 800, w: 60, h: 24 }, { x: 3000, y: 900, w: 24, h: 60 }, { x: 2780, y: 1000, w: 60, h: 24 },
      { x: 1880, y: 760, w: 24, h: 60 }, { x: 2480, y: 1360, w: 60, h: 24 }
    ],
    rocks: [{ x: 1150, y: 1200, w: 100, h: 90 }, { x: 2050, y: 1900, w: 90, h: 90 }, { x: 3150, y: 1400, w: 90, h: 80 }],
    pickups: [p(600, 1600), p(2200, 2650), p(3200, 1800), p(1900, 850)],
    points: [{ id: "A", x: 900, y: 700 }, { id: "B", x: 1700, y: 2300 }, { id: "C", x: 2900, y: 900 }]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700), p(420, 2760), p(260, 2580)],
  allies: [
    { x: 420, y: 2760, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh },
    { x: 260, y: 2580, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: { type: "points", owner: 1 },
  messages: [
    { at: 0.6, text: "Миссия: захвати все три поляны" },
    { at: 4.5, text: "Стой в круге, чтобы захватить. Союзники помогут" },
    { at: 9, from: CAST.strizh, text: "Беру ближнюю поляну, прикрой!" },
    { at: 20, from: CAST.ezh, text: "Накрою поляны миномётом, а ты зачищай!" },
    { at: 40, from: CAST.bor, text: "Мосты — узкие места. Не давай врагу переправиться" }
  ],
  waves: [
    { at: 0, enemies: [e("scout", 860, 650, "guard", 400), e("trooper", 950, 760, "guard", 400), e("trooper", 820, 780, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 600, 1600, "guard", 450), e("scout", 650, 1650, "guard", 450)] },
    { at: 0, enemies: [e("trooper", 1650, 2250, "guard", 400), e("heavy", 1750, 2350, "guard", 400), e("tesla", 1700, 2200, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1900, 800, "guard", 450), e("trooper", 1900, 960, "guard", 450), e("sniper", 2500, 1450, "guard", 600)] },
    { at: 0, enemies: [
      e("turret", 2760, 760), e("rocketTurret", 3040, 1040), e("trooper", 2900, 860, "guard", 450),
      e("sniper", 3000, 800, "guard", 500), e("heavy", 2850, 980, "guard", 450)
    ] },
    { at: 45, every: 30, text: "Подкрепление врага!", enemies: [
      e("trooper", 3450, 200, "points"), e("scout", 3400, 260, "points"), e("trooper", 3450, 2800, "points")
    ] },
    { at: 90, every: 60, from: CAST.bor, text: "С востока мортирщик и поджигатель — бьют по полянам!", enemies: [
      e("mortar", 3450, 2800, "points"), e("torcher", 3400, 200, "points")
    ] }
  ]
};

// 5. Крепость на холме: мост под турелями → лагерь в чаще → крепость с двумя воротами → погоня до базы.
const fortressWalls = [
  { x: 2600, y: 250, w: 900, h: 24 },
  { x: 2600, y: 250, w: 24, h: 350 },
  { x: 2600, y: 800, w: 24, h: 350 },
  { x: 3476, y: 250, w: 24, h: 900 },
  { x: 2600, y: 1126, w: 350, h: 24 },
  { x: 3150, y: 1126, w: 350, h: 24 },
  // Цитадель со знаменем, вход снизу.
  { x: 3060, y: 460, w: 300, h: 22 },
  { x: 3060, y: 460, w: 22, h: 260 },
  { x: 3338, y: 460, w: 22, h: 260 },
  { x: 3060, y: 698, w: 100, h: 22 },
  { x: 3260, y: 698, w: 100, h: 22 }
];
const fortress = {
  id: "forest-5",
  title: "Крепость на холме",
  brief: "Знамя врага — в цитадели крепости. Прорвись через мост и лагерь, войди в южные или западные ворота, укради знамя и привези на базу.",
  story: [
    "Машинами «Кронверка» никто не правит по рации: они идут на знамя-маяк, что стоит в крепости на холме.",
    "Укради знамя — Гайка разберёт его и узнает, откуда берутся приказы. Ворота стерегут ракетные турели. «Ёж» закидает двор минами через стену."
  ],
  storyAfter: "Гайка вскрыл маяк: все приказы в лесу шли от одной машины — Лесного Дредноута. Его логово в самой чаще.",
  lives: 4,
  star3: { type: "time", value: 480 },
  map: forestMap({
    id: "forest-5", label: "Крепость на холме", width: 3800, height: 3200, seed: 71,
    clear: [
      { x: 3050, y: 700, r: 560 }, { x: 300, y: 2900, r: 260 }, { x: 2000, y: 1600, r: 230 }, { x: 2300, y: 900, r: 140 },
      { x: 3050, y: 1350, r: 180 }, { x: 3600, y: 1600, r: 150 }, { x: 2300, y: 150, r: 150 }, { x: 2400, y: 2400, r: 150 },
      { x: 1100, y: 700, r: 130 }, { x: 800, y: 1500, r: 140 }, { x: 1150, y: 1700, r: 130 }, { x: 1150, y: 2150, r: 130 },
      { x: 1650, y: 1900, r: 150 }
    ],
    roads: [
      { width: 140, kind: "cobble", path: [p(300, 2900), p(900, 2500), p(1400, 1900), p(2000, 1600), p(2400, 1400), p(3050, 1300), p(3050, 1150)] },
      { width: 120, kind: "track", path: [p(2000, 1600), p(2300, 900), p(2600, 700)] }
    ],
    rivers: [{ width: 130, path: [p(1200, 0), p(1500, 1000), p(1400, 1900), p(1700, 3200)], bridges: [p(1400, 1900)] }],
    walls: fortressWalls,
    houses: [{ x: 1880, y: 1760, w: 100, h: 70 }, { x: 1820, y: 1380, w: 90, h: 80 }],
    covers: [
      { x: 1560, y: 1800, w: 24, h: 60 }, { x: 1560, y: 1980, w: 24, h: 60 }, { x: 2060, y: 1500, w: 60, h: 24 },
      { x: 2150, y: 1660, w: 24, h: 60 }, { x: 2950, y: 1280, w: 60, h: 24 }, { x: 3130, y: 1280, w: 60, h: 24 },
      { x: 2800, y: 900, w: 60, h: 24 }, { x: 3200, y: 950, w: 60, h: 24 }, { x: 2760, y: 560, w: 24, h: 60 },
      { x: 2950, y: 400, w: 60, h: 24 }, { x: 800, y: 2440, w: 60, h: 24 }
    ],
    rocks: [{ x: 600, y: 1900, w: 90, h: 80 }, { x: 2500, y: 2000, w: 100, h: 90 }, { x: 2400, y: 1100, w: 80, h: 80 }],
    pickups: [p(800, 1500), p(2400, 2400), p(1100, 700), p(2300, 900)]
  }),
  start: p(300, 2900),
  respawn: [p(300, 2900), p(420, 2950), p(250, 2780)],
  allies: [{ x: 420, y: 2950, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh }],
  objective: { type: "steal", flag: p(3210, 590), deliver: { x: 300, y: 2900, r: 130 } },
  messages: [
    { at: 0.6, text: "Миссия: укради знамя из крепости" },
    { at: 4.5, from: CAST.bor, text: "Турели не двигаются — бей их из-за укрытия" }
  ],
  waves: [
    // Мост
    { at: 0, enemies: [e("turret", 1620, 1780), e("turret", 1620, 2030), e("trooper", 1650, 1900, "guard", 450)] },
    // Лагерь в чаще
    { at: 0, enemies: [
      e("scout", 1950, 1580, "guard", 450), e("torcher", 2050, 1650, "guard", 450),
      e("heavy", 2100, 1560, "guard", 450), e("trooper", 2300, 900, "guard", 420)
    ] },
    { zone: { x: 1650, y: 1850, r: 220 }, checkpoint: p(1650, 1900), from: CAST.ezh, text: "Мост наш! Дальше лагерь", enemies: [] },
    // Крепость
    { at: 0, enemies: [
      e("rocketTurret", 2880, 1070), e("turret", 3220, 1070), e("rocketTurret", 2680, 560), e("turret", 2680, 840),
      e("trooper", 3000, 900, "guard", 380), e("tesla", 2800, 700, "guard", 380), e("heavy", 3100, 850, "guard", 380),
      e("heavy", 3250, 800, "guard", 380), e("sniper", 3400, 400, "guard", 450), e("ricochet", 2900, 400, "guard", 380),
      e("trooper", 3300, 1000, "guard", 380), e("shotgun", 2750, 1000, "guard", 380), e("mortar", 3210, 560, "guard", 260)
    ] },
    { zone: { x: 2700, y: 1350, r: 250 }, checkpoint: p(2300, 1450), from: CAST.bor, text: "Ворота! Ракетные турели: резко сверни — ракета потеряет захват", enemies: [] },
    { zone: { x: 2900, y: 1000, r: 260 }, from: CAST.gaika, text: "В цитадели мортирщик, а рикошетчик бьёт из-за угла — не стой у стен", enemies: [] },
    { on: "flagTaken", from: CAST.ezh, text: "Знамя у тебя! За тобой погоня!", enemies: [
      e("torcher", 3600, 1600, "hunt"), e("trooper", 3600, 1680, "hunt"), e("trooper", 2300, 150, "hunt"), e("scout", 2380, 180, "hunt")
    ] },
    { on: "flagTaken", delay: 20, text: "Ещё погоня!", enemies: [e("scout", 2400, 2400, "hunt"), e("scout", 1100, 700, "hunt"), e("trooper", 2450, 2450, "hunt")] },
    { on: "flagTaken", delay: 40, from: CAST.bor, text: "Они перекрывают мост!", enemies: [e("heavy", 1150, 1700, "hunt"), e("trooper", 1150, 2150, "hunt")] }
  ]
};

// 6. Лесной Дредноут: лагерь лесорубов → мост через ручей → логово, где просыпается босс.
const dreadnought = {
  id: "forest-6",
  title: "Лесной Дредноут",
  brief: "Пробейся через лагерь лесорубов и ручей к логову. Там проснётся босс: веерный залп, мины навесом и таран. Красная линия — путь тарана, красный круг — место падения мины.",
  story: [
    "Лесной Дредноут — громадная машина-лесоруб. Это он валит наш лес и раздаёт приказы всем машинам вокруг.",
    "В логове его не обойти, будет бой один на один. Бор просит беречься: залп Дредноута разносит ящики в щепки, мины его достают за камнями, а таран сминает всё на пути."
  ],
  storyAfter: "Дредноут повержен, лес свободен! В его кабине Гайка нашёл карту: «Кронверк» возит руду из пустынных каньонов. Наш путь — на юг.",
  lives: 3,
  boss: true,
  star3: { type: "time", value: 360 },
  map: forestMap({
    id: "forest-6", label: "Логово Дредноута", width: 3000, height: 2600, seed: 97, density: 0.8,
    clear: [
      { x: 2150, y: 950, r: 650 }, { x: 300, y: 2300, r: 240 }, { x: 900, y: 1950, r: 280 }, { x: 1600, y: 1650, r: 140 },
      { x: 600, y: 1500, r: 130 }, { x: 2500, y: 2100, r: 150 }
    ],
    roads: [{ width: 140, kind: "track", path: [p(300, 2300), p(1000, 1900), p(1350, 1800), p(1700, 1500), p(2000, 1200)] }],
    rivers: [{ width: 110, path: [p(1500, 2600), p(1350, 1800), p(1450, 1300), p(1150, 0)], bridges: [p(1350, 1800)] }],
    houses: [{ x: 780, y: 1760, w: 100, h: 70 }, { x: 1000, y: 2020, w: 90, h: 80 }],
    logs: [{ x: 680, y: 2080, w: 130, h: 30 }, { x: 1100, y: 1760, w: 30, h: 110 }],
    rocks: [
      { x: 1750, y: 600, w: 80, h: 80 }, { x: 2450, y: 600, w: 80, h: 80 },
      { x: 1750, y: 1200, w: 80, h: 80 }, { x: 2450, y: 1250, w: 80, h: 80 }
    ],
    covers: [
      { x: 2110, y: 450, w: 60, h: 24 }, { x: 2110, y: 1450, w: 60, h: 24 }, { x: 1850, y: 920, w: 24, h: 60 },
      { x: 2400, y: 920, w: 24, h: 60 }, { x: 1600, y: 950, w: 60, h: 24 }, { x: 2650, y: 950, w: 60, h: 24 },
      { x: 880, y: 1880, w: 60, h: 24 }, { x: 1560, y: 1700, w: 24, h: 60 }
    ],
    pickups: [p(600, 1500), p(2500, 2100), p(2150, 950), p(1600, 1650)]
  }),
  start: p(300, 2300),
  respawn: [p(300, 2300)],
  objective: { type: "boss" },
  messages: [
    { at: 0.6, text: "Миссия: доберись до логова Дредноута" },
    { at: 5, from: CAST.bor, text: "Сначала лагерь лесорубов. Береги снаряды для Дредноута" }
  ],
  waves: [
    { at: 0, enemies: [
      e("torcher", 850, 1900, "guard", 450), e("scout", 950, 2000, "guard", 450), e("trooper", 1000, 1850, "guard", 450),
      e("trooper", 800, 2050, "guard", 450), e("heavy", 900, 1950, "guard", 450)
    ] },
    { at: 0, enemies: [e("trooper", 1600, 1620, "guard", 500), e("sniper", 1650, 1700, "guard", 600), e("shotgun", 1530, 1560, "guard", 300)] },
    { zone: { x: 900, y: 1950, r: 260 }, delay: 6, text: "Из чащи — подмога лагерю!", enemies: [
      e("torcher", 600, 1500, "hunt"), e("scout", 660, 1540, "hunt"), e("trooper", 2500, 2100, "hunt")
    ] },
    { zone: { x: 1600, y: 1650, r: 200 }, checkpoint: p(1600, 1650), from: CAST.bor, text: "Дальше логово. Будь готов!", enemies: [] },
    { zone: { x: 1850, y: 1300, r: 260 }, text: "Дредноут проснулся!", enemies: [{ type: "boss", x: 2300, y: 700 }] },
    { zone: { x: 1850, y: 1300, r: 260 }, delay: 4, from: CAST.bor, text: "От веера прячься за камни, из красных кругов уезжай. После тарана он оглушён — бей!", enemies: [] }
  ]
};

export const WORLDS = [
  {
    id: "forest",
    title: "Лес",
    missions: [edgeOfForest, sawmill, convoy, glades, fortress, dreadnought]
  }
];

// Следующие миры — пока только названия для меню.
export const UPCOMING_WORLDS = ["Пустыня", "Зима", "Завод"];

export const MISSIONS = WORLDS.flatMap((world) => world.missions.map((mission) => ({ ...mission, world: world.id })));
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((mission) => [mission.id, mission]));
