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

// Лес: деревья растут везде, кроме полян (clear), дорог (roads) и места вокруг построек.
function forestMap(spec) {
  const {
    id, label, width, height, seed = 1, clear = [], roads = [], walls = [], covers = [], rocks = [], logs = [],
    pickups = [], points = [], density = 0.62, spacing = 92
  } = spec;
  const random = makeRandom(seed);
  const solids = [...walls, ...covers, ...rocks, ...logs];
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
      ...rocks.map((rock) => ({ kind: "rock", ...rock })),
      ...logs.map((log) => ({ kind: "log", ...log })),
      ...trees
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads,
    decor
  };
}

const p = (x, y) => ({ x, y });

// --- Мир 1: Лес ---
const edgeOfForest = {
  id: "forest-1",
  title: "Опушка",
  brief: "Враги заняли лесную дорогу. Проедь по ней на восток и очисти опушку.",
  lives: 3,
  star3: { type: "time", value: 150 },
  map: forestMap({
    id: "forest-1", label: "Опушка", width: 2200, height: 1400, seed: 11,
    clear: [{ x: 200, y: 700, r: 240 }, { x: 1100, y: 700, r: 300 }, { x: 1900, y: 700, r: 300 }, { x: 700, y: 300, r: 150 }, { x: 1500, y: 1100, r: 160 }],
    roads: [{ width: 140, path: [p(0, 720), p(500, 660), p(1000, 760), p(1500, 640), p(2200, 700)] }],
    covers: [
      { x: 1030, y: 560, w: 64, h: 24 }, { x: 1170, y: 800, w: 24, h: 64 }, { x: 960, y: 790, w: 64, h: 24 },
      { x: 1850, y: 540, w: 80, h: 24 }, { x: 1830, y: 820, w: 24, h: 70 }, { x: 1700, y: 680, w: 24, h: 60 }
    ],
    rocks: [{ x: 600, y: 980, w: 90, h: 70 }, { x: 1300, y: 300, w: 80, h: 90 }],
    pickups: [p(700, 300), p(1500, 1100)]
  }),
  start: p(200, 700),
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: очисти опушку от врагов" },
    { at: 5, text: "Езжай по дороге на восток. Укрывайся за ящиками" }
  ],
  waves: [
    { at: 0, enemies: [
      { type: "scout", x: 1100, y: 620, order: "guard", radius: 520 },
      { type: "scout", x: 1170, y: 700, order: "guard", radius: 520 },
      { type: "scout", x: 1100, y: 780, order: "guard", radius: 520 }
    ] },
    { afterClear: true, delay: 1.5, text: "С востока идут ещё!", checkpoint: p(1100, 700), enemies: [
      { type: "trooper", x: 2120, y: 640, order: "hunt" },
      { type: "trooper", x: 2120, y: 760, order: "hunt" },
      { type: "scout", x: 2150, y: 700, order: "hunt" }
    ] },
    { afterClear: true, delay: 2, text: "Впереди застава. Её охраняет громила", enemies: [
      { type: "heavy", x: 1960, y: 700, order: "guard", radius: 600 },
      { type: "trooper", x: 1900, y: 600, order: "guard", radius: 600 },
      { type: "trooper", x: 1900, y: 800, order: "guard", radius: 600 }
    ] }
  ]
};

const sawmill = {
  id: "forest-2",
  title: "Лесопилка",
  brief: "Склад с припасами нужно удержать 2,5 минуты. Враги пойдут с трёх сторон.",
  lives: 3,
  star3: { type: "health", value: 0.5, label: "Склад цел больше чем наполовину" },
  map: forestMap({
    id: "forest-2", label: "Лесопилка", width: 2000, height: 1600, seed: 23,
    clear: [{ x: 1000, y: 800, r: 390 }, { x: 600, y: 400, r: 120 }, { x: 1400, y: 1250, r: 130 }, { x: 1500, y: 350, r: 120 }],
    roads: [
      { width: 140, path: [p(1000, 0), p(1000, 800)] },
      { width: 140, path: [p(0, 820), p(1000, 800)] },
      { width: 140, path: [p(2000, 700), p(1000, 800)] }
    ],
    logs: [{ x: 740, y: 600, w: 120, h: 30 }, { x: 1140, y: 1000, w: 120, h: 30 }, { x: 770, y: 980, w: 30, h: 120 }, { x: 1200, y: 580, w: 30, h: 120 }],
    covers: [
      { x: 880, y: 560, w: 56, h: 24 }, { x: 1080, y: 1040, w: 56, h: 24 }, { x: 700, y: 840, w: 24, h: 56 },
      { x: 1290, y: 760, w: 24, h: 56 }, { x: 930, y: 420, w: 24, h: 56 }, { x: 600, y: 700, w: 56, h: 24 }
    ],
    pickups: [p(600, 400), p(1400, 1250), p(1500, 350)]
  }),
  start: p(1000, 990),
  allies: [{ x: 1120, y: 980, hull: "medium", weapon: "smoke" }],
  objective: { type: "defend", duration: 150, depot: { x: 1000, y: 800, w: 120, h: 90, health: 40, label: "Склад" } },
  messages: [
    { at: 0.6, text: "Миссия: удержи склад 2:30" },
    { at: 4, text: "Враги придут по дорогам. Встречай их на подходе" }
  ],
  waves: [
    { at: 6, text: "Враги на севере!", enemies: [
      { type: "scout", x: 960, y: 60, order: "siege" }, { type: "scout", x: 1040, y: 60, order: "siege" }, { type: "scout", x: 1000, y: 130, order: "siege" }
    ] },
    { at: 28, text: "Враги на западе!", enemies: [
      { type: "trooper", x: 60, y: 780, order: "siege" }, { type: "trooper", x: 60, y: 860, order: "siege" }, { type: "scout", x: 130, y: 820, order: "hunt" }
    ] },
    { at: 50, text: "С востока едет громила!", enemies: [
      { type: "heavy", x: 1940, y: 700, order: "siege" }, { type: "scout", x: 1900, y: 630, order: "hunt" }, { type: "scout", x: 1900, y: 770, order: "hunt" }
    ] },
    { at: 75, text: "Атака с севера и запада!", enemies: [
      { type: "trooper", x: 1000, y: 60, order: "siege" }, { type: "scout", x: 1060, y: 90, order: "hunt" },
      { type: "trooper", x: 60, y: 820, order: "siege" }, { type: "scout", x: 100, y: 760, order: "hunt" }
    ] },
    { at: 100, text: "Снайпер на востоке! Не стой на открытом месте", enemies: [
      { type: "heavy", x: 1940, y: 700, order: "siege" }, { type: "sniper", x: 1880, y: 640, order: "hunt" },
      { type: "trooper", x: 1000, y: 60, order: "siege" }
    ] },
    { at: 125, text: "Последний натиск со всех сторон!", enemies: [
      { type: "trooper", x: 960, y: 60, order: "siege" }, { type: "scout", x: 1040, y: 60, order: "siege" },
      { type: "trooper", x: 60, y: 820, order: "siege" }, { type: "scout", x: 100, y: 880, order: "siege" },
      { type: "heavy", x: 1940, y: 700, order: "siege" }, { type: "scout", x: 1900, y: 770, order: "siege" }
    ] }
  ]
};

const convoyRoute = [p(160, 1300), p(600, 1250), p(900, 1000), p(1300, 950), p(1600, 620), p(2000, 460), p(2400, 400), p(2680, 250)];
const convoy = {
  id: "forest-3",
  title: "Обоз",
  brief: "Грузовик с топливом едет к своим. Он движется, только когда ты рядом, и прячется, пока поблизости враги. Защити его от засад.",
  lives: 3,
  star3: { type: "health", value: 0.5, label: "Грузовик цел больше чем наполовину" },
  map: forestMap({
    id: "forest-3", label: "Обоз", width: 2800, height: 1500, seed: 37,
    clear: [{ x: 200, y: 1260, r: 230 }, { x: 2650, y: 280, r: 240 }, { x: 1250, y: 640, r: 150 }, { x: 2480, y: 140, r: 110 }, { x: 1150, y: 1300, r: 160 }],
    roads: [{ width: 150, path: convoyRoute }],
    covers: [
      { x: 820, y: 1120, w: 60, h: 24 }, { x: 1180, y: 1060, w: 24, h: 60 }, { x: 1700, y: 720, w: 60, h: 24 },
      { x: 2150, y: 540, w: 60, h: 24 }, { x: 1250, y: 700, w: 60, h: 24 }
    ],
    rocks: [{ x: 1450, y: 1150, w: 90, h: 80 }, { x: 2200, y: 900, w: 100, h: 80 }],
    pickups: [p(1150, 1300), p(1900, 300), p(600, 1000)]
  }),
  start: p(280, 1200),
  objective: { type: "escort", route: convoyRoute, truck: { health: 30, speed: 72, label: "Грузовик" }, nearDistance: 330 },
  messages: [
    { at: 0.6, text: "Миссия: доведи грузовик до своих" },
    { at: 4.5, text: "Грузовик едет, только когда ты рядом" }
  ],
  waves: [
    { on: "route:2", text: "Засада справа!", enemies: [
      { type: "scout", x: 1100, y: 1350, order: "siege" }, { type: "scout", x: 1250, y: 1300, order: "siege" }, { type: "scout", x: 760, y: 760, order: "hunt" }
    ] },
    { on: "route:3", text: "Снайпер на поляне впереди!", enemies: [
      { type: "trooper", x: 1500, y: 1300, order: "siege" }, { type: "trooper", x: 1560, y: 1230, order: "siege" },
      { type: "sniper", x: 1250, y: 640, order: "guard", radius: 700 }
    ] },
    { on: "route:4", text: "Громила перекрывает дорогу!", enemies: [
      { type: "heavy", x: 1950, y: 880, order: "siege" }, { type: "scout", x: 2100, y: 800, order: "siege" }, { type: "scout", x: 2050, y: 950, order: "hunt" }
    ] },
    { on: "route:6", text: "Последняя засада у самой цели!", enemies: [
      { type: "trooper", x: 2600, y: 700, order: "siege" }, { type: "trooper", x: 2700, y: 620, order: "siege" },
      { type: "sniper", x: 2480, y: 140, order: "guard", radius: 650 }
    ] }
  ]
};

const glades = {
  id: "forest-4",
  title: "Три поляны",
  brief: "Отбей у врага три поляны: A, B и C. Победа — когда все три твои одновременно. С тобой два союзника.",
  lives: 3,
  star3: { type: "time", value: 300 },
  map: forestMap({
    id: "forest-4", label: "Три поляны", width: 2400, height: 1700, seed: 53,
    clear: [{ x: 650, y: 450, r: 250 }, { x: 1250, y: 1150, r: 250 }, { x: 1950, y: 550, r: 250 }, { x: 220, y: 1480, r: 230 }],
    roads: [
      { width: 130, path: [p(220, 1480), p(650, 450)] },
      { width: 130, path: [p(220, 1480), p(1250, 1150)] },
      { width: 130, path: [p(650, 450), p(1950, 550)] },
      { width: 130, path: [p(1250, 1150), p(1950, 550)] },
      { width: 130, path: [p(1950, 550), p(2400, 120)] },
      { width: 130, path: [p(1250, 1150), p(2400, 1550)] }
    ],
    covers: [
      { x: 560, y: 380, w: 60, h: 24 }, { x: 720, y: 500, w: 24, h: 60 },
      { x: 1180, y: 1060, w: 60, h: 24 }, { x: 1330, y: 1170, w: 24, h: 60 }, { x: 1150, y: 1240, w: 60, h: 24 },
      { x: 1880, y: 470, w: 60, h: 24 }, { x: 2030, y: 560, w: 24, h: 60 }
    ],
    rocks: [{ x: 1000, y: 700, w: 100, h: 90 }, { x: 1600, y: 950, w: 90, h: 90 }],
    pickups: [p(1000, 600), p(1650, 820), p(400, 1000)],
    points: [{ id: "A", x: 650, y: 450 }, { id: "B", x: 1250, y: 1150 }, { id: "C", x: 1950, y: 550 }]
  }),
  start: p(220, 1480),
  respawn: [p(220, 1480), p(330, 1520), p(200, 1370)],
  allies: [{ x: 330, y: 1520, hull: "medium", weapon: "smoke" }, { x: 200, y: 1370, hull: "light", weapon: "tweens" }],
  objective: { type: "points", owner: 1 },
  messages: [
    { at: 0.6, text: "Миссия: захвати все три поляны" },
    { at: 4.5, text: "Стой в круге, чтобы захватить. Союзники помогут" }
  ],
  waves: [
    { at: 0, enemies: [
      { type: "scout", x: 620, y: 420, order: "guard", radius: 380 }, { type: "trooper", x: 700, y: 480, order: "guard", radius: 380 },
      { type: "trooper", x: 1220, y: 1120, order: "guard", radius: 380 }, { type: "heavy", x: 1290, y: 1180, order: "guard", radius: 380 },
      { type: "trooper", x: 1920, y: 520, order: "guard", radius: 380 }, { type: "sniper", x: 2000, y: 600, order: "guard", radius: 520 }
    ] },
    { at: 40, every: 35, text: "Подкрепление врага!", enemies: [
      { type: "trooper", x: 2330, y: 160, order: "points" }, { type: "scout", x: 2330, y: 1520, order: "points" }
    ] }
  ]
};

const fortressWalls = [
  { x: 1700, y: 150, w: 600, h: 24 },
  { x: 1700, y: 150, w: 24, h: 180 },
  { x: 1700, y: 470, w: 24, h: 180 },
  { x: 1700, y: 626, w: 250, h: 24 },
  { x: 2090, y: 626, w: 210, h: 24 },
  { x: 2276, y: 150, w: 24, h: 500 }
];
const fortress = {
  id: "forest-5",
  title: "Крепость на холме",
  brief: "В крепости хранится знамя врага. Укради его и привези на свою базу. Ворота стерегут турели.",
  lives: 3,
  star3: { type: "time", value: 300 },
  map: forestMap({
    id: "forest-5", label: "Крепость на холме", width: 2400, height: 1800, seed: 71,
    clear: [{ x: 2000, y: 400, r: 420 }, { x: 300, y: 1550, r: 240 }, { x: 1200, y: 900, r: 200 }, { x: 1560, y: 400, r: 140 }, { x: 2020, y: 790, r: 170 }],
    roads: [
      { width: 140, path: [p(300, 1550), p(800, 1300), p(1200, 900), p(1560, 400), p(1700, 400)] },
      { width: 140, path: [p(1200, 900), p(2020, 790), p(2020, 650)] }
    ],
    walls: fortressWalls,
    covers: [
      { x: 1150, y: 820, w: 60, h: 24 }, { x: 1250, y: 940, w: 24, h: 60 }, { x: 1500, y: 300, w: 24, h: 60 },
      { x: 1930, y: 760, w: 60, h: 24 }, { x: 1880, y: 330, w: 24, h: 60 }, { x: 2140, y: 470, w: 24, h: 60 },
      { x: 800, y: 1240, w: 60, h: 24 }
    ],
    rocks: [{ x: 600, y: 900, w: 90, h: 80 }, { x: 1500, y: 1300, w: 100, h: 90 }],
    pickups: [p(1200, 900), p(700, 1550), p(1560, 560)]
  }),
  start: p(300, 1550),
  respawn: [p(300, 1550), p(400, 1600), p(240, 1450)],
  allies: [{ x: 400, y: 1600, hull: "heavy", weapon: "smoke" }],
  objective: { type: "steal", flag: p(2060, 330), deliver: { x: 300, y: 1550, r: 110 } },
  messages: [
    { at: 0.6, text: "Миссия: укради знамя из крепости" },
    { at: 4.5, text: "Турели не двигаются — расстреляй их из-за укрытия" }
  ],
  waves: [
    { at: 0, enemies: [
      { type: "turret", x: 1640, y: 280 }, { type: "turret", x: 1640, y: 520 },
      { type: "turret", x: 1900, y: 700 }, { type: "turret", x: 2150, y: 700 },
      { type: "trooper", x: 2000, y: 400, order: "guard", radius: 360 }, { type: "heavy", x: 2120, y: 500, order: "guard", radius: 360 },
      { type: "sniper", x: 2200, y: 250, order: "guard", radius: 420 },
      { type: "scout", x: 1200, y: 880, order: "guard", radius: 480 }, { type: "scout", x: 1260, y: 940, order: "guard", radius: 480 }
    ] },
    { on: "flagTaken", text: "Тревога! За тобой погоня!", enemies: [
      { type: "scout", x: 2350, y: 1000, order: "hunt" }, { type: "trooper", x: 1450, y: 100, order: "hunt" },
      { type: "trooper", x: 2350, y: 1700, order: "hunt" }
    ] },
    { on: "flagTaken", delay: 25, text: "Ещё погоня!", enemies: [
      { type: "scout", x: 1400, y: 1750, order: "hunt" }, { type: "scout", x: 60, y: 900, order: "hunt" }
    ] }
  ]
};

const dreadnought = {
  id: "forest-6",
  title: "Лесной Дредноут",
  brief: "Босс мира: огромный танк с веерным залпом и тараном. Когда он целится для рывка — уходи с красной линии.",
  lives: 3,
  boss: true,
  star3: { type: "time", value: 210 },
  map: forestMap({
    id: "forest-6", label: "Логово Дредноута", width: 1800, height: 1400, seed: 97, density: 0.8,
    clear: [{ x: 900, y: 700, r: 620 }, { x: 300, y: 1150, r: 200 }],
    rocks: [
      { x: 500, y: 400, w: 70, h: 70 }, { x: 1230, y: 400, w: 70, h: 70 },
      { x: 500, y: 930, w: 70, h: 70 }, { x: 1230, y: 930, w: 70, h: 70 }
    ],
    covers: [
      { x: 870, y: 300, w: 60, h: 24 }, { x: 870, y: 1080, w: 60, h: 24 }, { x: 640, y: 670, w: 24, h: 60 },
      { x: 1140, y: 670, w: 24, h: 60 }, { x: 360, y: 700, w: 60, h: 24 }, { x: 1380, y: 700, w: 60, h: 24 }
    ],
    pickups: [p(300, 300), p(1500, 1100), p(900, 700)]
  }),
  start: p(300, 1150),
  objective: { type: "boss" },
  messages: [
    { at: 0.6, text: "Босс: Лесной Дредноут" },
    { at: 4, text: "Прячься за камнями от залпа. После тарана он оглушён — бей!" }
  ],
  waves: [
    { at: 0, enemies: [{ type: "boss", x: 1400, y: 420 }] }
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
