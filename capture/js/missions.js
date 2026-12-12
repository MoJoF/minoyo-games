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
import { DIALOGS } from "./dialogs.js";

export const CAST = {
  iskra: "Искра", // героиня — водитель последнего исправного танка (это игрок); говорит в сценах (js/dialogs.js)
  bor: "Бор",      // капитан Ольха Бор, командир отряда, на связи; в «Лесопилке» воюет рядом
  gaika: "Гайка",  // механик отряда, чинит и разгадывает машины «Кронверка»
  ezh: "Ёж",       // союзный экипаж, появляется в «Трёх полянах»
  strizh: "Стриж", // союзный экипаж, появляется в «Трёх полянах»
  soyka: "Сойка",  // проводница из каньонов, мир «Пустыня»
  buryi: "Бурый",  // старый полярник на тягаче, знает перевал; мир «Зима»
  tikhon: "Тихон",  // фонарщик городка Звонец, зажигает огни; мир «Рождество»
  kronverk: "Кронверк", // Аркадий Кронверк, хозяин завода, заперт машинами снаружи; мир «Завод»
  gorn: "Горн",     // ядро завода, босс мира «Завод»: говорит сам
  sboy: "Сбой",     // копия «Горна» в «Тренажёре», босс DLC «Сбой»
  pavel: "Павел Гайдуков" // отец Гайки, построил «Тренажёр»; в DLC — старые записи
};

// Как выглядит реплика по рации (js/ui.js, всплывающее сообщение): кто это, значок и цвет рамки.
// Сообщение «Имя: текст» с именем из этой таблицы показывается карточкой говорящего, без имени — подсказкой.
// avatar — круглая аватарка (images/persons/avatars/, 256×256, вырезана из портрета images/persons/*.jpeg);
// icon — запасной значок, если картинка не загрузилась.
const avatar = (file) => "images/persons/avatars/" + file + ".jpg";
export const SPEAKERS = {
  [CAST.iskra]: { role: "водитель", icon: "✦", color: "#ff8a5c", avatar: avatar("iskra") },
  [CAST.bor]: { role: "капитан", icon: "★", color: "#6fb7ff", avatar: avatar("bor") },
  [CAST.gaika]: { role: "механик", icon: "🔧", color: "#ffb347", avatar: avatar("gaika") },
  [CAST.ezh]: { role: "экипаж «Ёж»", icon: "◆", color: "#9be16b", avatar: avatar("ezh") },
  [CAST.strizh]: { role: "экипаж «Стриж»", icon: "➶", color: "#6fe3dc", avatar: avatar("strizh") },
  [CAST.soyka]: { role: "проводница", icon: "☼", color: "#f2c86b", avatar: avatar("soyka") },
  [CAST.buryi]: { role: "полярник", icon: "❄", color: "#cfe3f5", avatar: avatar("buryi") },
  [CAST.tikhon]: { role: "фонарщик", icon: "✦", color: "#ffd84a", avatar: avatar("tikhon") },
  [CAST.kronverk]: { role: "хозяин завода", icon: "⚙", color: "#c49bff", avatar: avatar("kronverk") },
  [CAST.gorn]: { role: "ядро завода", icon: "◉", color: "#ff7a2e", avatar: avatar("gorn") },
  [CAST.sboy]: { role: "копия «Горна»", icon: "⚠", color: "#ff6ad5", avatar: avatar("sboy") },
  [CAST.pavel]: { role: "запись", icon: "📼", color: "#e8d3a0", avatar: avatar("pavel-gaydukov") }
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

// --- Генератор пустынной карты ---
// Песок вместо травы, скалы каньонов вместо рек: скала — широкая гряда вдоль пути, через неё не проехать
// и не прострелить (миномёт перекидывает). Вместо деревьев — редкие кактусы, у воды — пальмы.
const DESERT_THEME = {
  style: "desert",
  ground: "#c69a5c",
  tileLight: "rgba(255,232,176,.05)",
  tileDark: "rgba(0,0,0,.04)",
  border: "rgba(255,236,190,.2)",
  road: "#a98552",
  roadEdge: "#8a6a3e",
  rock: "#b0764c",
  edge: ["rgba(150,112,64,.9)", "rgba(214,182,124,.9)"],
  bush: ["#8f7a45", "#a08a50", "#7d6a3c"],
  flowers: ["#e6d7a8", "#f3eee0", "#c9b48a"]
};

// Скала: квадраты вдоль гряды для столкновений; рисуется лентой в render.js (drawCliffs).
function cliffParts(cliff) {
  const blocks = [];
  const side = cliff.width * 0.8;
  for (let index = 1; index < cliff.path.length; index += 1) {
    const a = cliff.path[index - 1];
    const b = cliff.path[index];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14);
    for (let step = 0; step <= steps; step += 1) {
      const x = a.x + (b.x - a.x) * step / steps;
      const y = a.y + (b.y - a.y) * step / steps;
      blocks.push({ x: x - side / 2, y: y - side / 2, w: side, h: side, kind: "cliff" });
    }
  }
  return blocks;
}

function desertMap(spec) {
  const {
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers = [],
    rocks = [], palms = [], pickups = [], points = [], density = 0.16, spacing = 120
  } = spec;
  const roads = (spec.roads || []).map((road, index) => ({ kind: "sand", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, oasis: true, seed: seed * 17 + index * 5, path: smoothPath(river.path, 16) }));
  const cliffs = (spec.cliffs || []).map((cliff, index) => ({ ...cliff, seed: seed * 13 + index * 3, path: smoothPath(cliff.path, 18) }));
  const random = makeRandom(seed);
  const solids = [...walls, ...houses, ...covers, ...rocks];
  const parts = rivers.map(riverParts);
  const palmTrees = palms.map((palm, index) => {
    const size = 30 + ((index * 7 + seed) % 6);
    return { x: palm.x - size / 2, y: palm.y - size / 2, w: size, h: size, kind: "palm", tone: ((index * 0.37 + seed * 0.13) % 1) };
  });
  const nearCliff = (x, y, pad) => cliffs.some((cliff) => distanceToPath(x, y, cliff.path) < cliff.width / 2 + pad);
  const cacti = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.6;
      const centerY = y + (random() - 0.5) * spacing * 0.6;
      const size = 20 + Math.floor(random() * 8);
      if (centerX < 30 || centerY < 30 || centerX > width - 30 || centerY > height - 30) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => distanceToPath(centerX, centerY, road.path) < road.width / 2 + 40)) continue;
      if (rivers.some((river) => distanceToPath(centerX, centerY, river.path) < river.width / 2 + 40)) continue;
      if (nearCliff(centerX, centerY, 50)) continue;
      if (solids.some((rect) => centerX > rect.x - 60 && centerX < rect.x + rect.w + 60 &&
        centerY > rect.y - 60 && centerY < rect.y + rect.h + 60)) continue;
      cacti.push({ x: centerX - size / 2, y: centerY - size / 2, w: size, h: size, kind: "cactus", tone: random() });
    }
  }
  const decor = [];
  for (let index = 0; index < width * height / 30000; index += 1) {
    const x = random() * width;
    const y = random() * height;
    if (roads.some((road) => distanceToPath(x, y, road.path) < road.width / 2)) continue;
    if (rivers.some((river) => distanceToPath(x, y, river.path) < river.width / 2 + 14)) continue;
    if (nearCliff(x, y, 0)) continue;
    const roll = random();
    decor.push({ x, y, size: 7 + random() * 10, kind: roll < 0.45 ? "dryBush" : roll < 0.85 ? "stones" : "bones", tone: random() });
  }
  return {
    id, label, width, height,
    viewHeight: 780,
    theme: DESERT_THEME,
    guardian: null,
    bases: [],
    freeSpawns: [],
    walls: [
      ...walls.map((wall) => ({ kind: "wall", ...wall })),
      ...houses.map((house, index) => ({ kind: "house", tone: (index * 0.37 + seed * 0.11) % 1, ...house })),
      ...parts.flatMap((part) => part.water),
      ...cliffs.flatMap(cliffParts),
      ...rocks.map((rock) => ({ kind: "rock", ...rock })),
      ...palmTrees,
      ...cacti
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads,
    rivers,
    cliffs,
    bridges: parts.flatMap((part) => part.bridges),
    decor
  };
}

// --- Генератор зимней карты ---
// Снег вместо травы, ели в снегу вместо лиственных деревьев. Реки замёрзли: по льду можно ехать, но танк несёт
// (frozen у реки, ice — озёра-эллипсы). Сугробы (drifts) — глубокий снег вне дорог, в нём танк вязнет.
// Скалы перевала — те же гряды, что в пустыне, только серые и в снегу. Физика льда и снега — js/terrain.js.
const WINTER_THEME = {
  style: "winter",
  ground: "#dfe8f0",
  tileLight: "rgba(255,255,255,.08)",
  tileDark: "rgba(40,70,110,.05)",
  border: "rgba(120,150,190,.35)",
  road: "#b9c6d4",
  roadEdge: "#9fb0c3",
  rock: "#7d8794",
  edge: ["rgba(240,246,252,.95)", "rgba(214,226,240,.9)"],
  bush: ["#4f6b58", "#5d7a63", "#44604e"],
  flowers: ["#ffffff", "#eaf2fb", "#d6e4f2"],
  cliff: {
    shadow: "rgba(40,60,90,.28)", outline: "#28313d", face: "#5b6676", top: "#e9f0f7", top2: "#ffffff",
    strata: ["rgba(150,170,195,.35)", "rgba(255,255,255,.5)"], rim: "rgba(255,255,255,.8)",
    boulder: ["#8b96a3", "#b3bdc8"], boulderShadow: "rgba(40,60,90,.25)", scree: "rgba(120,135,155,.8)"
  }
};

// themeExtra — добавки к теме, например { night: true } («Зимовье»).
function winterMap(spec, themeExtra = null) {
  const {
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers = [],
    rocks = [], pickups = [], points = [], ice = [], drifts = [], density = 0.42, spacing = 100
  } = spec;
  const roads = (spec.roads || []).map((road, index) => ({ kind: "snow", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, frozen: true, seed: seed * 17 + index * 5, path: smoothPath(river.path) }));
  const cliffs = (spec.cliffs || []).map((cliff, index) => ({ ...cliff, seed: seed * 13 + index * 3, path: smoothPath(cliff.path, 18) }));
  const random = makeRandom(seed);
  const solids = [...walls, ...houses, ...covers, ...rocks];
  const inEllipse = (x, y, shape, pad) => ((x - shape.x) / (shape.rx + pad)) ** 2 + ((y - shape.y) / (shape.ry + pad)) ** 2 <= 1;
  const nearCliff = (x, y, pad) => cliffs.some((cliff) => distanceToPath(x, y, cliff.path) < cliff.width / 2 + pad);
  const firs = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.55;
      const centerY = y + (random() - 0.5) * spacing * 0.55;
      const size = 28 + Math.floor(random() * 10);
      if (centerX < 24 || centerY < 24 || centerX > width - 24 || centerY > height - 24) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => distanceToPath(centerX, centerY, road.path) < road.width / 2 + 26)) continue;
      if (rivers.some((river) => distanceToPath(centerX, centerY, river.path) < river.width / 2 + 30)) continue;
      if (ice.some((shape) => inEllipse(centerX, centerY, shape, 30))) continue;
      if (nearCliff(centerX, centerY, 40)) continue;
      if (solids.some((rect) => centerX > rect.x - 48 && centerX < rect.x + rect.w + 48 &&
        centerY > rect.y - 48 && centerY < rect.y + rect.h + 48)) continue;
      firs.push({ x: centerX - size / 2, y: centerY - size / 2, w: size, h: size, kind: "tree", tone: random() });
    }
  }
  const decor = [];
  for (let index = 0; index < width * height / 30000; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const roll = random();
    if (roads.some((road) => distanceToPath(x, y, road.path) < road.width / 2)) continue;
    if (rivers.some((river) => distanceToPath(x, y, river.path) < river.width / 2 + 14)) continue;
    if (ice.some((shape) => inEllipse(x, y, shape, 10))) continue;
    decor.push({ x, y, size: 7 + random() * 11, kind: roll < 0.55 ? "snowBush" : roll < 0.85 ? "twigs" : "snowStones", tone: random() });
  }
  return {
    id, label, width, height,
    viewHeight: 780,
    theme: themeExtra ? { ...WINTER_THEME, ...themeExtra } : WINTER_THEME,
    guardian: null,
    bases: [],
    freeSpawns: [],
    walls: [
      ...walls.map((wall) => ({ kind: "wall", ...wall })),
      ...houses.map((house, index) => ({ kind: "house", tone: (index * 0.37 + seed * 0.11) % 1, ...house })),
      ...cliffs.flatMap(cliffParts),
      ...rocks.map((rock) => ({ kind: "rock", ...rock })),
      ...firs
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads,
    rivers,
    cliffs,
    ice,
    drifts,
    bridges: [],
    decor
  };
}

// --- Генератор заводской карты (мир 5) ---
// Бетонный пол, цеха (houses — корпуса с крышей и фонарями), трубы (pipes — длинные низкие укрытия: танк не
// проедет, снаряд перелетит), заводские проезды (roads, асфальт с разметкой). Шлаковые каналы (slag) — те же реки:
// танку не переехать, только по мостам, снаряды перелетают. Конвейеры (conveyors: прямоугольники с dir и speed) —
// лента везёт танк (js/terrain.js). Прессы (presses: прямоугольники с period и offset) — бьют по полу (js/factory.js).
// Ворота (gates: { id, x, y, w, h, on, text }) — стальная стена, открывается по событию миссии (js/factory.js).
const FACTORY_THEME = {
  style: "factory",
  ground: "#7d7a72",
  tileLight: "rgba(255,248,230,.05)",
  tileDark: "rgba(0,0,0,.06)",
  border: "rgba(255,210,80,.35)",
  road: "#4b4d50",
  roadEdge: "#3c3e41",
  rock: "#6f6a62",
  edge: ["rgba(90,88,82,.9)", "rgba(120,116,108,.9)"],
  bush: ["#6b6a5e", "#5c5b52", "#77756a"],
  flowers: ["#d8b84a", "#c9c2b0", "#a29d90"]
};

function factoryMap(spec) {
  const {
    id, label, width, height, seed = 1, walls = [], houses = [], covers = [], pipes = [], rocks = [],
    pickups = [], points = [], conveyors = [], presses = [], gates = []
  } = spec;
  const roads = (spec.roads || []).map((road, index) => ({ kind: "asphalt", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.slag || []).map((river, index) => ({ ...river, slag: true, seed: seed * 17 + index * 5, path: smoothPath(river.path, 16) }));
  const random = makeRandom(seed);
  const parts = rivers.map(riverParts);
  const inRect = (x, y, rect, pad) => x > rect.x - pad && x < rect.x + rect.w + pad && y > rect.y - pad && y < rect.y + rect.h + pad;
  const solids = [...walls, ...houses, ...covers, ...pipes, ...rocks];
  const decor = [];
  for (let index = 0; index < width * height / 26000; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const roll = random();
    if (rivers.some((river) => distanceToPath(x, y, river.path) < river.width / 2 + 20)) continue;
    if ([...conveyors, ...presses].some((rect) => inRect(x, y, rect, 16))) continue;
    if (solids.some((rect) => inRect(x, y, rect, 6))) continue;
    const onRoad = roads.some((road) => distanceToPath(x, y, road.path) < road.width / 2);
    if (onRoad && roll > 0.3) continue;
    decor.push({ x, y, size: 8 + random() * 14, kind: roll < 0.4 ? "oil" : roll < 0.62 ? "grate" : roll < 0.84 ? "bolts" : "scrap", tone: random() });
  }
  return {
    id, label, width, height,
    viewHeight: 780,
    theme: FACTORY_THEME,
    guardian: null,
    bases: [],
    freeSpawns: [],
    walls: [
      ...walls.map((wall) => ({ kind: "wall", ...wall })),
      ...houses.map((house, index) => ({ kind: "house", tone: (index * 0.37 + seed * 0.11) % 1, ...house })),
      ...pipes.map((pipe) => ({ kind: "pipe", low: true, ...pipe })),
      ...gates.map((gate) => ({ kind: "gate", gateId: gate.id, x: gate.x, y: gate.y, w: gate.w, h: gate.h })),
      ...parts.flatMap((part) => part.water),
      ...rocks.map((rock) => ({ kind: "rock", ...rock }))
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads,
    rivers,
    conveyors: conveyors.map((belt) => ({ dir: "e", ...belt })),
    presses: presses.map((press, index) => ({ period: 5, offset: index * 1.3, ...press })),
    gates,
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
    "От армии Долины остался наш отряд. Ты — «Искра», водитель последнего исправного танка; в отряд тебя привёл старый друг — Стриж. Капитан Бор приказала начать с малого: отбить лесную дорогу к деревне Берёзовка."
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
    "Механик Гайка грузит всё в машины, но ей нужно время. Колонны «Кронверка» идут сразу по четырём дорогам. Бор и ты держите склад, пока Гайка не закончит."
  ],
  storyAfter: "Припасы спасены. Гайка залила топливо в грузовик — теперь его надо провести через лес в лагерь у Старого брода.",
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
    { at: 90, from: CAST.gaika, text: "Половину погрузили! Продержитесь ещё немного" }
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
    "Грузовик Гайки везёт топливо в лагерь у Старого брода. Там ждут два экипажа, которым не на чем ехать в бой, — и среди них Стриж, твой старый друг.",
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
    "Топливо оживило ещё два танка: «Ёж» и «Стриж». Стриж встречает тебя так, будто вы не виделись год. Теперь вас трое.",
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
  storyAfter: "Гайка вскрыла маяк: все приказы в лесу шли от одной машины — Лесного Дредноута. Его логово в самой чаще.",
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
  storyAfter: "Дредноут повержен, лес свободен! В его кабине Гайка нашла карту: «Кронверк» возит руду из пустынных каньонов. Наш путь — на юг.",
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
    { zone: { x: 1600, y: 1650, r: 200 }, checkpoint: p(1600, 1650), from: CAST.bor, text: "Дальше логово. Будь готова!", enemies: [] },
    { zone: { x: 1850, y: 1300, r: 260 }, text: "Дредноут проснулся!", enemies: [{ type: "boss", x: 2300, y: 700 }] },
    { zone: { x: 1850, y: 1300, r: 260 }, delay: 4, from: CAST.bor, text: "От веера прячься за камни, из красных кругов уезжай. После тарана он оглушён — бей!", enemies: [] }
  ]
};

// --- Мир 2: Пустыня ---
// Рыжие каньоны: песок, скальные гряды, кактусы. Новое: песчаная буря (storm — видно только рядом, враги не
// бьют издалека), гаубицы за скалами, перехват колонны, подрыв буровых и босс-форт под куполом.
// storm: { first, every, duration } — буря начинается на first-й секунде и повторяется каждые every секунд.

// 1. Пыльный тракт: дюны → ворота каньона → станция Сухой Ключ → блокпост.
const dustyRoad = {
  id: "desert-1",
  title: "Пыльный тракт",
  brief: "Пройди тракт на восток: дюны, ворота каньона под турелями, станция Сухой Ключ и блокпост в конце. На станции гаубица — она бьёт навесом через скалы.",
  story: [
    "Карта из кабины Дредноута привела отряд на юг, к Рыжим каньонам. Здесь «Кронверк» добывает руду и возит её колоннами на завод.",
    "На краю песков нас встретила Сойка — проводница, которая знает каждую тропу каньонов. Начнём с тракта до станции Сухой Ключ."
  ],
  storyAfter: "Сухой Ключ наш. С вышки станции видно: по рельсам к туннелю тянется колонна рудовозов.",
  lives: 4,
  star3: { type: "time", value: 420 },
  map: desertMap({
    id: "desert-1", label: "Пыльный тракт", width: 4200, height: 2400, seed: 113,
    clear: [
      { x: 250, y: 1200, r: 260 }, { x: 1050, y: 1180, r: 260 }, { x: 2600, y: 1180, r: 420 }, { x: 3750, y: 1200, r: 340 },
      { x: 1000, y: 600, r: 120 }, { x: 2650, y: 1900, r: 140 }, { x: 3300, y: 1650, r: 130 }, { x: 1300, y: 520, r: 140 }
    ],
    roads: [
      { width: 150, path: [p(0, 1200), p(700, 1150), p(1300, 1240), p(1950, 1200), p(2600, 1160), p(3300, 1240), p(4200, 1200)] },
      { width: 120, kind: "sand", path: [p(2600, 1160), p(2680, 600), p(2600, 0)] }
    ],
    cliffs: [
      { width: 240, path: [p(1450, 0), p(1700, 450), p(1950, 880)] },
      { width: 240, path: [p(1950, 1520), p(1750, 1950), p(1550, 2400)] },
      { width: 200, path: [p(500, 450), p(950, 330)] },
      { width: 220, path: [p(2950, 1950), p(3400, 1850)] },
      { width: 200, path: [p(3450, 250), p(3700, 650)] },
      { width: 180, path: [p(900, 1900), p(1100, 2100)] }
    ],
    houses: [
      { x: 2330, y: 960, w: 110, h: 80 }, { x: 2760, y: 980, w: 100, h: 80 },
      { x: 2400, y: 1320, w: 100, h: 90 }, { x: 2700, y: 1330, w: 120, h: 80 }
    ],
    walls: [
      { x: 3560, y: 1040, w: 24, h: 90 }, { x: 3560, y: 1300, w: 24, h: 90 },
      { x: 3820, y: 1060, w: 90, h: 24 }, { x: 3820, y: 1340, w: 90, h: 24 }
    ],
    covers: [
      { x: 1030, y: 1060, w: 64, h: 24 }, { x: 1170, y: 1300, w: 24, h: 64 }, { x: 880, y: 1290, w: 64, h: 24 },
      { x: 1880, y: 1080, w: 24, h: 60 }, { x: 1880, y: 1290, w: 24, h: 60 },
      { x: 2520, y: 1060, w: 60, h: 24 }, { x: 2560, y: 1290, w: 60, h: 24 }, { x: 2280, y: 1180, w: 24, h: 60 },
      { x: 3300, y: 1100, w: 60, h: 24 }, { x: 3300, y: 1320, w: 60, h: 24 }, { x: 3450, y: 1210, w: 24, h: 60 }
    ],
    rocks: [{ x: 700, y: 800, w: 90, h: 70 }, { x: 1300, y: 1650, w: 80, h: 90 }, { x: 3150, y: 700, w: 100, h: 80 }],
    pickups: [p(1000, 600), p(2650, 1900), p(3300, 1650), p(2000, 1200)]
  }),
  start: p(250, 1200),
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: очисти тракт до блокпоста" },
    { at: 5, from: CAST.soyka, text: "Скалы не прострелить и не объехать сверху. Держись тракта" },
    { at: 14, from: CAST.gaika, text: "Песок мягкий, но гусеницы держат. Кактусы — как деревья, за ними можно прятаться" }
  ],
  waves: [
    { at: 0, enemies: [
      e("scout", 1000, 1130, "guard", 500), e("scout", 1100, 1260, "guard", 500),
      e("scout", 1150, 1150, "guard", 500), e("trooper", 1200, 1200, "guard", 500)
    ] },
    // Ворота каньона
    { at: 0, enemies: [e("turret", 2090, 1060), e("turret", 2090, 1340), e("trooper", 2000, 1200, "guard", 450)] },
    { zone: { x: 1550, y: 1200, r: 220 }, from: CAST.soyka, text: "Ворота каньона! Турели держат проход — подходи от ящика к ящику", enemies: [
      e("scout", 1250, 500, "hunt"), e("scout", 1320, 560, "hunt")
    ] },
    // Станция
    { at: 0, enemies: [
      e("trooper", 2450, 1120, "guard", 450), e("trooper", 2700, 1260, "guard", 450), e("scout", 2600, 1080, "guard", 450),
      e("shotgun", 2560, 1250, "guard", 300), e("howitzer", 2640, 820)
    ] },
    { zone: { x: 2200, y: 1200, r: 200 }, checkpoint: p(2000, 1200), from: CAST.gaika,
      text: "Сухой Ключ. На путях гаубица: её снаряды летят через крыши — уезжай из красных кругов", enemies: [] },
    { zone: { x: 2600, y: 1180, r: 220 }, delay: 5, from: CAST.bor, text: "С севера идёт подмога врагу!", enemies: [
      e("trooper", 2560, 120, "hunt"), e("trooper", 2640, 180, "hunt"), e("scout", 2600, 240, "hunt"), e("torcher", 2520, 200, "hunt")
    ] },
    // Блокпост
    { at: 0, enemies: [
      e("turret", 3620, 990), e("turret", 3620, 1440),
      e("heavy", 3750, 1200, "guard", 500), e("trooper", 3700, 1080, "guard", 500),
      e("trooper", 3700, 1330, "guard", 500), e("sniper", 3950, 1200, "guard", 560), e("howitzer", 4060, 1060)
    ] },
    { zone: { x: 3200, y: 1220, r: 220 }, checkpoint: p(2800, 1200), from: CAST.bor, text: "Блокпост! За стенами вторая гаубица", enemies: [] },
    { afterClear: true, delay: 2, text: "Последние — с востока!", enemies: [
      e("heavy", 4100, 1150, "hunt"), e("trooper", 4100, 1270, "hunt"), e("torcher", 4050, 1100, "hunt"), e("ricochet", 4050, 1300, "hunt")
    ] }
  ]
};

// 2. Рудная колонна: рудовозы идут по рельсам к туннелю; хребет отделяет отряд от путей.
const oreRoute = [p(120, 450), p(700, 520), p(1300, 800), p(1900, 900), p(2500, 1200), p(3100, 1300), p(3700, 1650), p(4280, 2050)];
const oreConvoy = {
  id: "desert-2",
  title: "Рудная колонна",
  brief: "По рельсам к туннелю идут четыре рудовоза с охраной. Уничтожь хотя бы три, пока они не скрылись в туннеле. Хребет у старта объезжай с востока.",
  story: [
    "Рудовозы «Кронверка» везут руду на завод. Из каждой вагонетки там соберут новые танки.",
    "Сойка знает, где рельсы ближе всего к дороге. Перехвати колонну до туннеля. И будь осторожна: Сойка говорит, к полудню поднимется буря."
  ],
  storyAfter: "Колонна разбита. Но «Кронверк» ответил быстро: его машины идут к оазису Три Пальмы — единственной воде в каньонах.",
  lives: 4,
  star3: { type: "objective", label: "Ни один рудовоз не ушёл" },
  storm: { first: 52, every: 999, duration: 22 },
  map: desertMap({
    id: "desert-2", label: "Рудная колонна", width: 4400, height: 2600, seed: 127,
    clear: [
      { x: 500, y: 2200, r: 260 }, { x: 1900, y: 900, r: 260 }, { x: 2500, y: 1250, r: 300 }, { x: 4200, y: 2050, r: 220 },
      { x: 1200, y: 1600, r: 140 }, { x: 3300, y: 2000, r: 140 }, { x: 2900, y: 700, r: 130 }, { x: 800, y: 900, r: 130 }
    ],
    roads: [
      { width: 110, kind: "rail", path: oreRoute },
      { width: 140, path: [p(0, 2200), p(900, 2100), p(1600, 1700), p(1900, 900)] },
      { width: 120, kind: "sand", path: [p(2800, 2600), p(3100, 1300)] }
    ],
    cliffs: [
      { width: 220, path: [p(0, 1300), p(500, 1350), p(1000, 1250)] },
      { width: 240, path: [p(2050, 1650), p(2400, 1850), p(2650, 2150)] },
      { width: 220, path: [p(1500, 200), p(2000, 350)] },
      { width: 200, path: [p(3300, 500), p(3700, 700)] },
      { width: 180, path: [p(3600, 2400), p(4000, 2500)] }
    ],
    houses: [{ x: 2380, y: 980, w: 100, h: 80 }, { x: 2620, y: 1330, w: 100, h: 80 }],
    covers: [
      { x: 1500, y: 1000, w: 60, h: 24 }, { x: 1750, y: 1080, w: 24, h: 60 }, { x: 2200, y: 1240, w: 60, h: 24 },
      { x: 2850, y: 1400, w: 24, h: 60 }, { x: 3400, y: 1350, w: 60, h: 24 }, { x: 3900, y: 1750, w: 24, h: 60 },
      { x: 1100, y: 2000, w: 60, h: 24 }, { x: 1000, y: 700, w: 24, h: 60 }
    ],
    rocks: [{ x: 1150, y: 1550, w: 90, h: 80 }, { x: 3300, y: 1950, w: 90, h: 80 }, { x: 600, y: 750, w: 80, h: 80 }],
    pickups: [p(1200, 1600), p(3300, 2100), p(2900, 700), p(800, 900)]
  }),
  start: p(500, 2200),
  objective: {
    type: "intercept", route: oreRoute, first: 6, interval: 16, need: 3,
    truck: { health: 12, speed: 70, label: "Рудовоз" },
    escorts: [["scout", "trooper"], ["trooper", "shotgun"], ["heavy", "scout"], ["tesla", "torcher"]]
  },
  messages: [
    { at: 0.6, text: "Миссия: не дай рудовозам уйти в туннель" },
    { at: 4, from: CAST.soyka, text: "Хребет перед тобой — объезжай по дороге на восток, к развилке" },
    { at: 40, from: CAST.soyka, text: "Ветер крепчает. Скоро буря — в ней видно только ближних" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1850, 1000, "guard", 420), e("scout", 1980, 820, "guard", 420), e("sniper", 2200, 650, "guard", 600)] },
    { at: 0, enemies: [e("howitzer", 2150, 560), e("rocketTurret", 3350, 1080), e("trooper", 3150, 1180, "guard", 400)] },
    { at: 30, text: "Сзади погоня!", enemies: [e("scout", 300, 2400, "hunt"), e("torcher", 200, 2300, "hunt")] },
    { at: 70, from: CAST.bor, text: "У туннеля враги перекрывают путь!", enemies: [
      e("heavy", 4100, 1900, "guard", 450), e("trooper", 4000, 1800, "guard", 450), e("howitzer", 4250, 1600)
    ] }
  ]
};

// 3. Оазис: удержать насос у пруда 3 минуты; бури налетают одна за другой.
const oasis = {
  id: "desert-3",
  title: "Оазис",
  brief: "Удержи насос у пруда 3 минуты. Враги идут с четырёх сторон, а бури налетают одна за другой: в буре видно только тех, кто рядом.",
  story: [
    "В оазисе Три Пальмы живут люди каньонов. Насос качает воду на всю округу, а «Кронверку» вода нужна, чтобы остужать буры.",
    "Удержи насос, пока Гайка ставит на него защиту. Буря будет налетать снова и снова: враг тебя в ней не видит — но и ты его тоже."
  ],
  storyAfter: "Оазис отбит. Жители рассказали, откуда идут буры: из рудника Глубокий в самом сердце каньонов.",
  lives: 3,
  star3: { type: "health", value: 0.5, label: "Насос цел больше чем наполовину" },
  storm: { first: 38, every: 62, duration: 22 },
  map: desertMap({
    id: "desert-3", label: "Оазис", width: 3400, height: 2800, seed: 139,
    clear: [
      { x: 1700, y: 1450, r: 520 }, { x: 1700, y: 120, r: 150 }, { x: 150, y: 1700, r: 150 }, { x: 3250, y: 1500, r: 160 },
      { x: 1500, y: 2650, r: 160 }, { x: 900, y: 1100, r: 130 }, { x: 2600, y: 1100, r: 130 }, { x: 2400, y: 2100, r: 130 },
      { x: 900, y: 2100, r: 130 }
    ],
    roads: [
      { width: 140, path: [p(1700, 0), p(1680, 600), p(1700, 1120)] },
      { width: 140, path: [p(0, 1700), p(900, 1650), p(1640, 1600)] },
      { width: 140, path: [p(3400, 1500), p(2500, 1600), p(1760, 1600)] },
      { width: 140, path: [p(1500, 2800), p(1650, 2100), p(1700, 1650)] }
    ],
    rivers: [{ width: 180, path: [p(1450, 1250), p(1700, 1330), p(1950, 1250)] }],
    palms: [
      p(1380, 1150), p(1600, 1170), p(1820, 1180), p(1990, 1150), p(2030, 1370), p(1380, 1360), p(1560, 1450), p(1850, 1440)
    ],
    cliffs: [
      { width: 240, path: [p(400, 500), p(800, 800)] },
      { width: 220, path: [p(2600, 500), p(3000, 350)] },
      { width: 200, path: [p(500, 2300), p(900, 2500)] },
      { width: 220, path: [p(2500, 2250), p(2900, 2450)] }
    ],
    houses: [{ x: 1220, y: 1400, w: 100, h: 80 }, { x: 2060, y: 1440, w: 90, h: 80 }, { x: 1480, y: 1760, w: 100, h: 80 }, { x: 1830, y: 1740, w: 90, h: 80 }],
    covers: [
      { x: 1560, y: 1680, w: 24, h: 56 }, { x: 1820, y: 1560, w: 24, h: 56 }, { x: 1380, y: 1580, w: 56, h: 24 },
      { x: 2000, y: 1620, w: 56, h: 24 }, { x: 1680, y: 1900, w: 56, h: 24 }, { x: 1720, y: 1020, w: 24, h: 56 },
      { x: 1100, y: 1620, w: 24, h: 56 }, { x: 2300, y: 1560, w: 24, h: 56 }
    ],
    rocks: [{ x: 1000, y: 1900, w: 80, h: 80 }, { x: 2400, y: 1850, w: 90, h: 80 }],
    pickups: [p(900, 1100), p(2600, 1100), p(2400, 2100), p(900, 2100)]
  }),
  start: p(1550, 1950),
  allies: [{ x: 1850, y: 1950, hull: "light", weapon: "scatter", module: "dash", name: CAST.soyka }],
  objective: { type: "defend", duration: 180, depot: { x: 1700, y: 1600, w: 120, h: 90, health: 60, label: "Насос", style: "pump" } },
  messages: [
    { at: 0.6, text: "Миссия: удержи насос 3:00" },
    { at: 4, from: CAST.soyka, text: "Я с дробовиком — встречу тех, кто прорвётся к насосу" },
    { at: 30, from: CAST.soyka, text: "Небо рыжеет. Буря близко — держись ближе к насосу" },
    { at: 100, from: CAST.gaika, text: "Защита почти готова! Ещё немного" }
  ],
  waves: [
    { at: 6, text: "Враги на севере!", enemies: [e("scout", 1660, 80, "siege"), e("scout", 1740, 80, "siege"), e("trooper", 1700, 170, "siege")] },
    { at: 22, text: "С запада!", enemies: [e("trooper", 80, 1660, "siege"), e("trooper", 80, 1740, "siege"), e("scout", 170, 1700, "hunt")] },
    { at: 40, from: CAST.soyka, text: "Под прикрытием бури идут с востока!", enemies: [
      e("heavy", 3320, 1500, "siege"), e("torcher", 3240, 1450, "siege"), e("scout", 3240, 1550, "siege")
    ] },
    { at: 60, text: "С юга! Там снайпер", enemies: [e("trooper", 1480, 2720, "siege"), e("trooper", 1560, 2700, "siege"), e("sniper", 1500, 2620, "hunt")] },
    { at: 78, from: CAST.bor, text: "Гаубица встала на северной дороге!", enemies: [
      e("howitzer", 1700, 300), e("trooper", 1650, 150, "siege"), e("shotgun", 1750, 150, "siege")
    ] },
    { at: 100, text: "Буря — и враги с двух сторон!", enemies: [
      e("torcher", 80, 1700, "siege"), e("scout", 160, 1660, "siege"), e("heavy", 3320, 1500, "siege"), e("trooper", 3240, 1550, "siege")
    ] },
    { at: 122, text: "Юг и запад!", enemies: [
      e("tesla", 1500, 2700, "siege"), e("trooper", 1560, 2650, "siege"), e("ricochet", 80, 1700, "siege"), e("trooper", 160, 1740, "siege")
    ] },
    { at: 145, from: CAST.gaika, text: "Последний натиск! Не пускай их к насосу!", enemies: [
      e("heavy", 1700, 90, "siege"), e("torcher", 1640, 160, "siege"), e("trooper", 80, 1700, "siege"), e("scout", 3320, 1500, "siege"),
      e("heavy", 3240, 1550, "siege"), e("mortar", 1500, 2700, "siege"), e("trooper", 1560, 2700, "siege")
    ] }
  ]
};

// 4. Рудник Глубокий: ущелья между скалами, четыре буровые, гаубицы и подмога из шахты.
const deepMine = {
  id: "desert-4",
  title: "Рудник Глубокий",
  brief: "Взорви четыре буровые вышки в ущельях рудника. Из шахты на северо-востоке всё время идёт подмога — не затягивай.",
  story: [
    "Рудник Глубокий — сеть ущелий, где день и ночь работают буровые вышки «Кронверка».",
    "Взорви все четыре — и руда перестанет идти на завод. «Ёж» и «Стриж» идут с тобой. Вход сторожат гаубицы: их снаряды летят через скалы."
  ],
  storyAfter: "Буровые горят. В конторе рудника Гайка нашла план: всю руду увозят через Каньон Ветров, мимо форта «Наковальня».",
  lives: 4,
  star3: { type: "time", value: 480 },
  map: desertMap({
    id: "desert-4", label: "Рудник Глубокий", width: 3800, height: 3000, seed: 151, density: 0.12,
    clear: [
      { x: 300, y: 2700, r: 260 }, { x: 450, y: 1650, r: 200 }, { x: 1950, y: 450, r: 220 }, { x: 3300, y: 900, r: 240 },
      { x: 2450, y: 2550, r: 220 }, { x: 1600, y: 1600, r: 200 }, { x: 3600, y: 300, r: 200 }, { x: 1000, y: 2300, r: 130 },
      { x: 2900, y: 2000, r: 130 }, { x: 1300, y: 500, r: 130 }, { x: 3400, y: 2200, r: 130 }
    ],
    roads: [
      { width: 110, kind: "rail", path: [p(450, 1650), p(1000, 1650), p(1500, 1550), p(2000, 1450), p(2600, 1300), p(3300, 900), p(3600, 300)] },
      { width: 140, path: [p(300, 2700), p(1100, 2500), p(1550, 2100), p(1550, 1750)] },
      { width: 120, kind: "sand", path: [p(2000, 1450), p(1950, 450)] },
      { width: 120, kind: "sand", path: [p(2600, 1300), p(2420, 1900), p(2450, 2550)] }
    ],
    cliffs: [
      { width: 240, path: [p(0, 2000), p(700, 2050), p(1300, 1800)] },
      { width: 240, path: [p(1900, 3000), p(2000, 2300), p(1800, 1750)] },
      { width: 240, path: [p(700, 1300), p(1200, 1100), p(1600, 700)] },
      { width: 240, path: [p(2400, 0), p(2500, 600), p(2300, 1150)] },
      { width: 220, path: [p(2750, 1700), p(3300, 1520), p(3800, 1700)] },
      { width: 200, path: [p(2900, 2400), p(3300, 2600)] }
    ],
    covers: [
      { x: 600, y: 1560, w: 60, h: 24 }, { x: 330, y: 1740, w: 60, h: 24 }, { x: 1880, y: 560, w: 24, h: 60 },
      { x: 2060, y: 380, w: 24, h: 60 }, { x: 3150, y: 980, w: 60, h: 24 }, { x: 3420, y: 760, w: 24, h: 60 },
      { x: 2330, y: 2450, w: 24, h: 60 }, { x: 2560, y: 2640, w: 60, h: 24 }, { x: 1500, y: 2000, w: 24, h: 60 },
      { x: 1700, y: 1500, w: 60, h: 24 }
    ],
    rocks: [{ x: 900, y: 2600, w: 90, h: 80 }, { x: 2900, y: 1100, w: 80, h: 80 }, { x: 1250, y: 1500, w: 80, h: 80 }],
    pickups: [p(1000, 2300), p(2900, 2000), p(1300, 500), p(3400, 2200)]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700), p(420, 2760), p(260, 2580)],
  allies: [
    { x: 420, y: 2760, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh },
    { x: 260, y: 2580, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: {
    type: "destroy", label: "Буровая", style: "drill", health: 16, w: 70, h: 70,
    targets: [p(450, 1650), p(1950, 450), p(3300, 900), p(2450, 2550)]
  },
  messages: [
    { at: 0.6, text: "Миссия: взорви четыре буровые" },
    { at: 5, from: CAST.ezh, text: "Гаубицы за скалами — накрою их миномётом, а ты держись подальше от красных кругов" },
    { at: 12, from: CAST.strizh, text: "Буровые крепкие. Бей с разных сторон, пока охрана занята нами" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 600, 1700, "guard", 420), e("scout", 350, 1560, "guard", 420), e("shotgun", 550, 1780, "guard", 300)] },
    { at: 0, enemies: [e("howitzer", 1350, 1600), e("trooper", 1600, 1650, "guard", 400), e("heavy", 1700, 1400, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1850, 520, "guard", 420), e("sniper", 2050, 300, "guard", 560), e("tesla", 1950, 650, "guard", 420), e("howitzer", 1300, 500)] },
    { at: 0, enemies: [
      e("heavy", 3250, 1000, "guard", 420), e("trooper", 3400, 850, "guard", 420), e("rocketTurret", 3100, 760),
      e("ricochet", 3300, 1150, "guard", 400), e("howitzer", 3600, 1100)
    ] },
    { at: 0, enemies: [e("trooper", 2350, 2450, "guard", 420), e("torcher", 2550, 2600, "guard", 400), e("turret", 2600, 2350), e("mortar", 2400, 2700, "guard", 380)] },
    { zone: { x: 1550, y: 1900, r: 220 }, checkpoint: p(1550, 2000), from: CAST.bor, text: "Ты в ущельях. Рельсы ведут ко всем буровым", enemies: [] },
    { at: 40, every: 45, from: CAST.gaika, text: "Из шахты выехала подмога!", enemies: [
      e("trooper", 3600, 300, "hunt"), e("scout", 3650, 380, "hunt"), e("torcher", 3550, 380, "hunt")
    ] }
  ]
};

// 5. Каньон Ветров: грузовик Гайки с глушилкой идёт по извилистому каньону, бури почти без перерыва.
const windRoute = [
  p(200, 1900), p(700, 1800), p(1100, 1400), p(1600, 1250), p(2100, 1500), p(2600, 1300), p(3000, 900),
  p(3500, 700), p(4000, 800), p(4250, 600)
];
const windCanyon = {
  id: "desert-5",
  title: "Каньон Ветров",
  brief: "Проведи грузовик Гайки с глушилкой через Каньон Ветров. Он едет, только когда рядом кто-то из отряда, и стоит, если рядом враги. Бури тут почти не стихают.",
  story: [
    "Каньон Ветров — единственная дорога к форту «Наковальня». Бури тут дуют почти без перерыва.",
    "Гайка везёт к форту глушилку связи: без неё «Наковальня» увидит нас за километр. Проведи грузовик через каньон, пока ветер прячет вас от гаубиц."
  ],
  storyAfter: "Глушилка на месте. Гайка прослушала форт: «Наковальню» держит купол, а питают его генераторы.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Грузовик цел больше чем наполовину" },
  storm: { first: 30, every: 55, duration: 24 },
  map: desertMap({
    id: "desert-5", label: "Каньон Ветров", width: 4400, height: 2400, seed: 163, density: 0.1,
    clear: [
      { x: 250, y: 1900, r: 240 }, { x: 1850, y: 450, r: 200 }, { x: 2000, y: 2200, r: 200 }, { x: 4200, y: 600, r: 240 },
      { x: 1350, y: 1350, r: 140 }, { x: 2400, y: 1450, r: 140 }, { x: 3300, y: 900, r: 140 }, { x: 600, y: 600, r: 150 }
    ],
    roads: [
      { width: 140, path: windRoute },
      { width: 120, kind: "sand", path: [p(1850, 1350), p(1850, 0)] },
      { width: 120, kind: "sand", path: [p(2000, 1450), p(2000, 2400)] }
    ],
    cliffs: [
      { width: 220, path: [p(300, 1450), p(800, 1350), p(1100, 1000), p(1550, 860)] },
      { width: 220, path: [p(2150, 1100), p(2550, 900), p(2850, 500), p(3400, 300)] },
      { width: 220, path: [p(700, 2300), p(1300, 1800), p(1700, 1720)] },
      { width: 220, path: [p(2300, 1950), p(2700, 1750), p(3200, 1350), p(3700, 1150), p(4300, 1250)] },
      { width: 200, path: [p(3600, 2000), p(4000, 2200)] }
    ],
    walls: [{ x: 3950, y: 500, w: 24, h: 70 }, { x: 4100, y: 760, w: 80, h: 24 }],
    covers: [
      { x: 760, y: 1700, w: 60, h: 24 }, { x: 1250, y: 1250, w: 24, h: 60 }, { x: 1700, y: 1400, w: 60, h: 24 },
      { x: 2350, y: 1300, w: 24, h: 60 }, { x: 2900, y: 1050, w: 60, h: 24 }, { x: 3400, y: 820, w: 24, h: 60 },
      { x: 3850, y: 900, w: 60, h: 24 }
    ],
    rocks: [{ x: 1500, y: 1550, w: 80, h: 80 }, { x: 2700, y: 1150, w: 90, h: 80 }, { x: 3700, y: 900, w: 80, h: 80 }],
    pickups: [p(1350, 1350), p(2400, 1450), p(3300, 900), p(600, 600)]
  }),
  start: p(280, 1780),
  respawn: [p(280, 1780)],
  allies: [{ x: 380, y: 2000, hull: "light", weapon: "scatter", module: "dash", name: CAST.soyka }],
  objective: { type: "escort", route: windRoute, truck: { health: 60, speed: 70, label: "Глушилка" }, nearDistance: 330 },
  messages: [
    { at: 0.6, text: "Миссия: доведи грузовик с глушилкой до конца каньона" },
    { at: 4.5, from: CAST.gaika, text: "Поехали! Без тебя не тронусь" },
    { at: 22, from: CAST.soyka, text: "Ветер поднимается. В буре держись у грузовика" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1150, 1500, "guard", 420), e("scout", 1300, 1350, "guard", 420)] },
    { on: "route:2", text: "Засада у поворота!", enemies: [e("shotgun", 1450, 1300, "siege"), e("scout", 1500, 1200, "siege")] },
    { on: "route:3", from: CAST.soyka, text: "Из северного ущелья!", enemies: [
      e("trooper", 1850, 250, "siege"), e("torcher", 1800, 350, "siege"), e("howitzer", 1850, 520)
    ] },
    { on: "route:4", from: CAST.soyka, text: "И из южного!", enemies: [e("heavy", 2000, 2250, "siege"), e("trooper", 2050, 2150, "siege")] },
    { on: "route:5", text: "Ракетная турель на скале!", enemies: [e("rocketTurret", 2800, 1100), e("trooper", 2900, 1000, "siege"), e("ricochet", 3000, 1100, "siege")] },
    { on: "route:6", text: "Погоня сзади!", enemies: [e("scout", 2100, 1400, "hunt"), e("scout", 1850, 1300, "hunt"), e("torcher", 1900, 1400, "hunt")] },
    { on: "route:7", from: CAST.bor, text: "Впереди заслон и гаубица!", enemies: [
      e("heavy", 3600, 750, "siege"), e("tesla", 3550, 650, "siege"), e("howitzer", 4100, 1000), e("trooper", 3700, 800, "siege")
    ] },
    { on: "route:8", from: CAST.gaika, text: "Последний рывок! Они идут со всех сторон!", enemies: [
      e("trooper", 4250, 450, "siege"), e("shotgun", 4300, 700, "siege"), e("torcher", 3900, 650, "hunt"), e("scout", 4150, 900, "hunt")
    ] }
  ]
};

// 6. Наковальня: подход по ущелью под гаубицами → арена у выхода из каньона, форт под куполом.
const anvil = {
  id: "desert-6",
  title: "Наковальня",
  brief: "Форт «Наковальня» закрывает выход из каньона. Пока работают генераторы, он под куполом — сначала взорви их. Форт бьёт навесом (красные круги), залпом и кольцом снарядов.",
  story: [
    "«Наковальня» — артиллерийский форт у выхода из каньонов. Её пушки бьют навесом на полкилометра.",
    "Пока работают генераторы, форт под куполом и снаряды его не берут. Взорви генераторы, потом бей по форту. Бор предупреждает: на половине прочности форт может поднять купол снова."
  ],
  storyAfter: "«Наковальня» пала, каньоны свободны! В её архиве — приказы с севера, из-за перевала, где лежит вечный снег. Наш путь — туда.",
  lives: 3,
  boss: true,
  star3: { type: "time", value: 420 },
  map: desertMap({
    id: "desert-6", label: "Наковальня", width: 3400, height: 2800, seed: 179, density: 0.1,
    clear: [
      { x: 1700, y: 900, r: 900 }, { x: 1700, y: 2650, r: 220 }, { x: 600, y: 1600, r: 160 }, { x: 2800, y: 1600, r: 160 }
    ],
    roads: [{ width: 140, path: [p(1700, 2800), p(1680, 2200), p(1700, 1550)] }],
    cliffs: [
      { width: 260, path: [p(1300, 2800), p(1250, 2200), p(1000, 1800)] },
      { width: 260, path: [p(2100, 2800), p(2150, 2200), p(2400, 1800)] },
      { width: 260, path: [p(0, 300), p(900, 350), p(1450, 250)] },
      { width: 260, path: [p(1950, 250), p(2500, 350), p(3400, 300)] },
      { width: 200, path: [p(700, 1100), p(1000, 1200)] },
      { width: 200, path: [p(2400, 1200), p(2700, 1100)] },
      { width: 160, path: [p(1500, 1350), p(1900, 1350)] }
    ],
    covers: [
      { x: 1500, y: 1900, w: 60, h: 24 }, { x: 1840, y: 1700, w: 60, h: 24 }, { x: 1200, y: 900, w: 24, h: 60 },
      { x: 2180, y: 900, w: 24, h: 60 }, { x: 1600, y: 1100, w: 60, h: 24 }, { x: 900, y: 1500, w: 60, h: 24 },
      { x: 2450, y: 1500, w: 60, h: 24 }
    ],
    rocks: [{ x: 500, y: 800, w: 90, h: 80 }, { x: 2800, y: 800, w: 90, h: 80 }, { x: 1250, y: 650, w: 80, h: 80 }, { x: 2070, y: 650, w: 80, h: 80 }],
    pickups: [p(600, 1600), p(2800, 1600), p(1700, 1600), p(1700, 2400)]
  }),
  start: p(1700, 2650),
  respawn: [p(1700, 2650)],
  objective: { type: "boss", victory: "«Наковальня» пала!" },
  messages: [
    { at: 0.6, text: "Миссия: пройди ущелье и разрушь «Наковальню»" },
    { at: 5, from: CAST.bor, text: "В ущелье гаубицы. Не стой на месте" }
  ],
  waves: [
    { at: 0, enemies: [
      e("howitzer", 1450, 2050), e("howitzer", 1950, 2050), e("trooper", 1650, 2100, "guard", 420),
      e("scout", 1750, 2000, "guard", 420), e("shotgun", 1700, 1900, "guard", 300)
    ] },
    { zone: { x: 1700, y: 2000, r: 220 }, checkpoint: p(1700, 2100), from: CAST.soyka, text: "Выход из ущелья близко. Дальше — форт", enemies: [] },
    { zone: { x: 1700, y: 1650, r: 300 }, text: "«Наковальня» проснулась!", enemies: [{ type: "fort", x: 1700, y: 520 }] },
    { zone: { x: 1700, y: 1650, r: 300 }, delay: 4, from: CAST.gaika, text: "Купол держат генераторы — видишь лучи? Взорви их, и форт откроется!", enemies: [] }
  ]
};

// --- Мир 3: Зима ---
// Перевал и станция связи «Полюс». Новое: лёд (замёрзшие реки и озёра — едешь, но несёт), сугробы (вязнешь,
// дороги расчищены), метель (видно только рядом), дроны (летят над всем и таранят). Цели: зачистка, проводка
// тягача по льду, выживание без базы, охота на командира, подрыв антенн; босс — рой «Метель».

// 1. Перевал: дорога вверх между гряд, сугробы по сторонам, застава в седловине.
const pass = {
  id: "winter-1",
  title: "Перевал",
  brief: "Поднимись по дороге на перевал и выбей заставу «Кронверка» в седловине. Сойдёшь с дороги — завязнешь в сугробах. Берегись дронов: они летят над деревьями прямо на тебя.",
  story: [
    "Приказы для «Наковальни» шли с севера, через Белый перевал. За ним — станция связи «Полюс».",
    "На подъезде к перевалу отряд встретил старого полярника Бурого. Он знает здесь каждый камень и предупреждает: «Кронверк» пустил в горы дронов — маленьких, злых и летучих."
  ],
  storyAfter: "Застава взята, перевал наш. Внизу — Ледяное озеро. Бурый готов вести по льду тягач с горючим для отряда.",
  lives: 4,
  star3: { type: "time", value: 450 },
  map: winterMap({
    id: "winter-1", label: "Перевал", width: 4400, height: 2400, seed: 211,
    clear: [
      { x: 250, y: 1900, r: 260 }, { x: 1300, y: 1600, r: 220 }, { x: 2600, y: 1170, r: 300 }, { x: 3700, y: 1080, r: 320 },
      { x: 4200, y: 1050, r: 180 }, { x: 600, y: 700, r: 340 }
    ],
    roads: [
      { width: 150, path: [p(0, 1900), p(700, 1850), p(1300, 1600), p(1900, 1280), p(2400, 1160), p(2900, 1190), p(3500, 1100), p(4400, 1050)] },
      { width: 120, path: [p(1300, 1600), p(900, 1000), p(600, 700)] }
    ],
    cliffs: [
      { width: 240, path: [p(1500, 0), p(1800, 450), p(2300, 780), p(2750, 820)] },
      { width: 240, path: [p(1900, 2400), p(2150, 1850), p(2600, 1600), p(3050, 1560)] },
      { width: 220, path: [p(3650, 0), p(3850, 420)] },
      { width: 220, path: [p(3550, 2400), p(3800, 1800)] }
    ],
    drifts: [
      { x: 800, y: 1350, rx: 320, ry: 180 }, { x: 1000, y: 2200, rx: 360, ry: 150 }, { x: 2900, y: 2000, rx: 300, ry: 200 },
      { x: 3000, y: 450, rx: 320, ry: 220 }, { x: 4100, y: 1700, rx: 260, ry: 260 }, { x: 2200, y: 1500, rx: 200, ry: 90 }
    ],
    ice: [{ x: 600, y: 700, rx: 260, ry: 160 }],
    houses: [{ x: 3800, y: 900, w: 100, h: 70 }, { x: 3820, y: 1230, w: 90, h: 80 }],
    walls: [
      { x: 3420, y: 940, w: 24, h: 90 }, { x: 3420, y: 1170, w: 24, h: 90 }
    ],
    covers: [
      { x: 1250, y: 1480, w: 60, h: 24 }, { x: 1380, y: 1700, w: 24, h: 60 }, { x: 1900, y: 1150, w: 60, h: 24 },
      { x: 2500, y: 1060, w: 60, h: 24 }, { x: 2700, y: 1300, w: 60, h: 24 }, { x: 2580, y: 1180, w: 24, h: 60 },
      { x: 3250, y: 1040, w: 24, h: 60 }, { x: 3250, y: 1220, w: 24, h: 60 }, { x: 3650, y: 1100, w: 24, h: 60 }
    ],
    rocks: [{ x: 1700, y: 1700, w: 80, h: 70 }, { x: 3300, y: 1700, w: 90, h: 80 }, { x: 2200, y: 300, w: 80, h: 80 }],
    pickups: [p(1300, 1600), p(600, 700), p(2600, 1170), p(4200, 1050)]
  }),
  start: p(250, 1900),
  allies: [{ x: 300, y: 2050, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi }],
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: подними отряд на перевал и выбей заставу" },
    { at: 5, from: CAST.buryi, text: "Держись дороги. В сугробе танк ползёт как черепаха" },
    { at: 16, from: CAST.gaika, text: "Дроны летят прямо через лес. Мигает красным — сейчас врежется, сбивай или уходи!" }
  ],
  waves: [
    { at: 0, enemies: [e("scout", 1250, 1550, "guard", 480), e("trooper", 1350, 1680, "guard", 480), e("scout", 1200, 1700, "guard", 480)] },
    { zone: { x: 1100, y: 1700, r: 240 }, from: CAST.buryi, text: "Слышишь жужжание? Дроны!", enemies: [
      e("drone", 1300, 900), e("drone", 1400, 950)
    ] },
    { at: 0, enemies: [
      e("trooper", 2450, 1100, "guard", 450), e("trooper", 2650, 1260, "guard", 450), e("sniperIce", 2900, 1100, "guard", 640),
      e("shotgun", 2550, 1180, "guard", 300), e("tesla", 2750, 1150, "guard", 450)
    ] },
    { zone: { x: 2100, y: 1230, r: 230 }, checkpoint: p(1700, 1380), from: CAST.bor, text: "Седловина. Снайпер на той стороне — прячься за ящиками", enemies: [] },
    { zone: { x: 2500, y: 1160, r: 220 }, delay: 4, text: "Дроны с севера!", enemies: [e("drone", 2400, 300), e("drone", 2550, 250), e("drone", 2700, 300)] },
    { at: 0, enemies: [
      e("turret", 3460, 870), e("turret", 3460, 1330), e("heavy", 3700, 1080, "guard", 480), e("trooper", 3650, 980, "guard", 480),
      e("trooper", 3650, 1200, "guard", 480), e("mortar", 4000, 1000, "guard", 420)
    ] },
    { zone: { x: 3150, y: 1130, r: 240 }, checkpoint: p(2700, 1180), from: CAST.bor, text: "Застава! Турели держат дорогу", enemies: [] },
    { afterClear: true, delay: 2, from: CAST.buryi, text: "Последние спускаются с гор! И дроны с ними", enemies: [
      e("heavy", 4250, 950, "hunt"), e("scout", 4250, 1150, "hunt"), e("drone", 4300, 600), e("drone", 4300, 1500)
    ] }
  ]
};

// 2. Ледяное озеро: тягач Бурого везёт горючее по льду. На льду танк несёт — тормози заранее.
const iceRoute = [p(200, 1450), p(800, 1430), p(1300, 1380), p(1800, 1400), p(2300, 1360), p(2800, 1400), p(3300, 1380), p(3800, 1300), p(4250, 1250)];
const iceLake = {
  id: "winter-2",
  title: "Ледяное озеро",
  brief: "Проведи тягач Бурого с горючим через замёрзшее озеро. Тягач едет, только когда ты рядом, и стоит, если рядом враги. На льду танк несёт — тормози заранее.",
  story: [
    "Без горючего отряд встанет у первого сугроба. У Бурого полный тягач, но дорога одна — напрямик по Ледяному озеру.",
    "Лёд держит танк, но тормозить на нём — целое искусство: машину несёт, как шайбу. «Кронверк» знает, что мы пойдём здесь, и ждёт на островах."
  ],
  storyAfter: "Горючее у нас. Бурый говорит, что дальше, у старого зимовья, на нас точно нападут — и надо будет продержаться до утра.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Тягач цел больше чем наполовину" },
  map: winterMap({
    id: "winter-2", label: "Ледяное озеро", width: 4400, height: 2800, seed: 223, density: 0.46,
    clear: [{ x: 200, y: 1450, r: 260 }, { x: 4250, y: 1250, r: 240 }],
    roads: [
      { width: 140, path: [p(0, 1450), p(800, 1430), p(1150, 1400)] },
      { width: 140, path: [p(3450, 1360), p(3800, 1300), p(4400, 1250)] },
      { width: 110, path: [p(800, 1430), p(700, 600), p(600, 0)] },
      { width: 110, path: [p(3800, 1300), p(3900, 2200), p(4000, 2800)] }
    ],
    ice: [{ x: 2300, y: 1400, rx: 1200, ry: 700 }],
    drifts: [
      { x: 500, y: 2300, rx: 360, ry: 220 }, { x: 1300, y: 400, rx: 400, ry: 200 }, { x: 3300, y: 400, rx: 400, ry: 200 },
      { x: 3300, y: 2500, rx: 380, ry: 180 }, { x: 4100, y: 600, rx: 220, ry: 300 }
    ],
    // Острова на льду: камни и ящики — укрытия посреди катка
    rocks: [
      { x: 1700, y: 1000, w: 110, h: 90 }, { x: 2400, y: 1820, w: 120, h: 90 }, { x: 2900, y: 950, w: 100, h: 90 },
      { x: 2050, y: 1550, w: 70, h: 60 }
    ],
    covers: [
      { x: 1500, y: 1300, w: 60, h: 24 }, { x: 1950, y: 1250, w: 24, h: 60 }, { x: 2600, y: 1500, w: 60, h: 24 },
      { x: 3100, y: 1250, w: 24, h: 60 }, { x: 3600, y: 1450, w: 60, h: 24 }
    ],
    houses: [{ x: 4050, y: 1050, w: 100, h: 70 }, { x: 330, y: 1250, w: 90, h: 70 }],
    pickups: [p(2300, 1150), p(2800, 1650), p(1300, 1650), p(3900, 1500)]
  }),
  start: p(330, 1600),
  respawn: [p(330, 1600)],
  allies: [{ x: 420, y: 1700, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }],
  objective: { type: "escort", route: iceRoute, truck: { health: 60, speed: 66, label: "Тягач" }, nearDistance: 340 },
  messages: [
    { at: 0.6, text: "Миссия: проведи тягач через Ледяное озеро" },
    { at: 4.5, from: CAST.buryi, text: "Трогаю! Держись рядом и не разгоняйся на льду" },
    { at: 14, from: CAST.gaika, text: "На льду отпусти газ заранее — танк ещё проедет пару корпусов" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1250, 1250, "guard", 420), e("scout", 1350, 1550, "guard", 420)] },
    { on: "route:2", text: "С острова бьют!", enemies: [e("sniperIce", 1750, 900, "guard", 700), e("shotgun", 1850, 1150, "siege"), e("scout", 1700, 1650, "siege")] },
    { on: "route:3", from: CAST.strizh, text: "Дроны над озером!", enemies: [e("drone", 2300, 300), e("drone", 2450, 350), e("drone", 2300, 2500)] },
    { on: "route:4", text: "Засада с юга, по льду!", enemies: [e("torcher", 2400, 2300, "siege"), e("trooper", 2600, 2250, "siege"), e("heavy", 2500, 2150, "siege")] },
    { on: "route:5", from: CAST.buryi, text: "Ракетная турель на острове! Не стой на месте", enemies: [
      e("rocketTurret", 2950, 870), e("trooper", 3000, 1100, "siege"), e("ricochet", 3200, 1000, "siege")
    ] },
    { on: "route:6", text: "Ещё дроны!", enemies: [e("drone", 3300, 300), e("drone", 3500, 350), e("drone", 3400, 2500), e("drone", 3550, 2450)] },
    { on: "route:7", from: CAST.bor, text: "У берега заслон! Прорывайтесь!", enemies: [
      e("heavy", 4000, 1200, "siege"), e("tesla", 4100, 1350, "siege"), e("mortar", 4200, 1050, "guard", 400), e("scout", 3950, 2000, "hunt")
    ] }
  ]
};

// 3. Зимовье: продержаться 4 минуты на поляне у охотничьей избы. Базы нет — только отряд, жизни и метель.
const lodge = {
  id: "winter-3",
  title: "Зимовье",
  brief: "Продержись 4 минуты у старого зимовья. Склада и базы нет — враги идут на сам отряд со всех сторон. Ночь — видно только то, что в свете фар, а в метели и того меньше. Береги Бурого и Ежа.",
  story: [
    "Ночь застала отряд у старого охотничьего зимовья. Дальше в темноте не проехать.",
    "Гайка перехватила сигнал: «Кронверк» стягивает к зимовью всё, что есть у перевала. Уходить некуда — держим поляну до рассвета."
  ],
  storyAfter: "Рассвело. Среди подбитых машин — штабная: её командир, «Северянин», удрал на снегоходе. Он знает коды станции «Полюс».",
  lives: 5,
  star3: { type: "objective", label: "Бурый и Ёж ни разу не подбиты" },
  storm: { first: 45, every: 70, duration: 26 },
  map: winterMap({
    id: "winter-3", label: "Зимовье", width: 3400, height: 3000, seed: 233, density: 0.5,
    clear: [{ x: 1700, y: 1500, r: 520 }],
    roads: [
      { width: 120, path: [p(1700, 0), p(1650, 600), p(1700, 1150)] },
      { width: 120, path: [p(0, 1550), p(700, 1500), p(1300, 1520)] },
      { width: 120, path: [p(3400, 1450), p(2700, 1500), p(2100, 1480)] },
      { width: 120, path: [p(1700, 3000), p(1750, 2400), p(1700, 1850)] }
    ],
    rivers: [{ width: 110, path: [p(0, 700), p(800, 850), p(1400, 1000), p(2200, 950), p(3400, 1100)] }],
    drifts: [
      { x: 700, y: 2300, rx: 420, ry: 260 }, { x: 2700, y: 2300, rx: 420, ry: 260 }, { x: 700, y: 400, rx: 380, ry: 220 },
      { x: 2700, y: 400, rx: 380, ry: 220 }, { x: 1150, y: 1950, rx: 200, ry: 120 }, { x: 2250, y: 1100, rx: 200, ry: 100 }
    ],
    houses: [{ x: 1600, y: 1380, w: 110, h: 80 }, { x: 1880, y: 1580, w: 80, h: 70 }],
    covers: [
      { x: 1450, y: 1250, w: 60, h: 24 }, { x: 1950, y: 1300, w: 24, h: 60 }, { x: 1400, y: 1700, w: 24, h: 60 },
      { x: 1980, y: 1760, w: 60, h: 24 }, { x: 1700, y: 1850, w: 60, h: 24 }, { x: 1300, y: 1450, w: 24, h: 60 },
      { x: 2100, y: 1500, w: 24, h: 60 }
    ],
    rocks: [{ x: 1250, y: 1150, w: 70, h: 60 }, { x: 2150, y: 1850, w: 70, h: 60 }],
    pickups: [p(1700, 1250), p(1500, 1650), p(2000, 1450), p(1750, 1750)]
  }, { night: true }),
  // Ночь светлеет к концу: с 190-й секунды небо сереет, к 240-й — рассвет (game.dawn)
  dawn: { from: 190, to: 240 },
  start: p(1700, 1560),
  respawn: [p(1720, 1560)],
  allies: [
    { x: 1550, y: 1620, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi },
    { x: 1850, y: 1450, hull: "medium", weapon: "scatter", module: "repair", name: CAST.ezh }
  ],
  objective: { type: "survive", duration: 240, victory: "Рассвет! Зимовье устояло" },
  messages: [
    { at: 0.6, text: "Миссия: продержись у зимовья 4 минуты" },
    { at: 4, from: CAST.bor, text: "Отсюда ни шагу. Держитесь у избы, прикрывайте друг друга" },
    { at: 30, from: CAST.ezh, text: "Скоро метель. Не отъезжай далеко — потеряешься" },
    { at: 200, from: CAST.buryi, text: "Небо светлеет! Ещё немного!" }
  ],
  waves: [
    { at: 6, every: 34, limit: 7, enemies: [e("scout", 1700, 150, "hunt"), e("trooper", 1640, 250, "hunt")] },
    { at: 16, every: 34, limit: 7, enemies: [e("trooper", 3250, 1450, "hunt"), e("shotgun", 3200, 1550, "hunt")] },
    { at: 26, every: 34, limit: 6, enemies: [e("scout", 1700, 2850, "hunt"), e("torcher", 1760, 2750, "hunt")] },
    { at: 36, every: 34, limit: 6, enemies: [e("trooper", 150, 1550, "hunt"), e("ricochet", 250, 1450, "hunt")] },
    { at: 50, every: 40, limit: 5, text: "Дроны!", enemies: [e("drone", 300, 300), e("drone", 3100, 300), e("drone", 3100, 2700)] },
    { at: 90, every: 50, limit: 3, from: CAST.bor, text: "Тяжёлые с севера и юга!", enemies: [e("heavy", 1700, 100, "hunt"), e("heavy", 1700, 2900, "hunt")] },
    { at: 140, every: 45, limit: 2, text: "Мортирщики на опушке!", enemies: [e("mortar", 900, 900, "guard", 600), e("mortar", 2500, 2100, "guard", 600)] }
  ]
};

// 4. Охота на «Северянина»: командир удирает от укрытия к укрытию, а в конце — к вертолёту.
const northRoad = [p(400, 2600), p(1100, 2400), p(1700, 2000), p(2300, 1700)];
const hunterRoute1 = [p(2300, 1700), p(2600, 1300), p(2700, 900), p(3000, 600)];
const hunterRoute2 = [p(3000, 600), p(3500, 700), p(3800, 1200), p(3800, 1800), p(3600, 2500)];
const northman = {
  id: "winter-4",
  title: "Охота на «Северянина»",
  brief: "Командир «Северянин» знает коды станции. Он сидит в укрытии и удирает, когда ты рядом или когда его ранят. Сбей его, пока он не добрался до вертолёта!",
  story: [
    "«Северянин» — штабная машина «Кронверка», тяжёлая и хитрая. Коды станции «Полюс» есть только у неё.",
    "Он не будет драться до конца: подъедешь — удерёт к следующему укрытию и позовёт своих. Догоняй, отрезай, бей быстро. Если доберётся до вертолёта на юго-востоке — коды улетят вместе с ним."
  ],
  storyAfter: "Коды у нас! Гайка разобралась: станцию «Полюс» питают три антенны. Взорвём их — станция оглохнет.",
  lives: 4,
  star3: { type: "time", value: 360 },
  map: winterMap({
    id: "winter-4", label: "Тракт Северянина", width: 4200, height: 3000, seed: 241,
    clear: [
      { x: 400, y: 2600, r: 260 }, { x: 1100, y: 2400, r: 220 }, { x: 2300, y: 1700, r: 260 }, { x: 3000, y: 600, r: 260 },
      { x: 3600, y: 2500, r: 260 }
    ],
    roads: [
      { width: 140, path: northRoad },
      { width: 130, path: hunterRoute1 },
      { width: 130, path: hunterRoute2 },
      { width: 110, path: [p(1700, 2000), p(1300, 1200), p(800, 600)] }
    ],
    rivers: [{ width: 120, path: [p(2000, 0), p(2200, 700), p(1900, 1300), p(2000, 2200), p(2500, 3000)] }],
    ice: [{ x: 3200, y: 1500, rx: 300, ry: 220 }],
    drifts: [
      { x: 900, y: 1700, rx: 380, ry: 240 }, { x: 2900, y: 2300, rx: 360, ry: 240 }, { x: 3500, y: 300, rx: 300, ry: 160 },
      { x: 1400, y: 500, rx: 300, ry: 200 }
    ],
    houses: [{ x: 2350, y: 1520, w: 90, h: 70 }, { x: 2900, y: 480, w: 100, h: 70 }, { x: 3700, y: 2620, w: 120, h: 80 }],
    covers: [
      { x: 2200, y: 1640, w: 24, h: 60 }, { x: 2400, y: 1780, w: 60, h: 24 }, { x: 3100, y: 700, w: 24, h: 60 },
      { x: 2850, y: 700, w: 60, h: 24 }, { x: 3500, y: 2400, w: 60, h: 24 }, { x: 1600, y: 2150, w: 60, h: 24 }
    ],
    rocks: [{ x: 1250, y: 2200, w: 80, h: 70 }, { x: 2650, y: 1100, w: 80, h: 80 }, { x: 3900, y: 1500, w: 80, h: 80 }],
    pickups: [p(800, 600), p(2300, 1700), p(3000, 600), p(3200, 1500)]
  }),
  start: p(400, 2600),
  respawn: [p(400, 2600)],
  objective: {
    type: "hunt",
    commander: { type: "heavy", name: "«Северянин»", health: 22 },
    // Первое укрытие — у сторожки за рекой, далеко от старта: с края карты его не достать
    routes: [hunterRoute1, hunterRoute2],
    spook: 420,
    escapeLabel: "Вертолёт",
    victory: "«Северянин» сбит! Коды у нас"
  },
  messages: [
    { at: 0.6, text: "Миссия: сбей командира «Северянин», пока он не улетел" },
    { at: 5, from: CAST.bor, text: "Он засел у сторожки за рекой. Подъедешь — удерёт. Бей издалека и быстро" },
    { at: 15, from: CAST.gaika, text: "Звёздочка на краю экрана — это он. Не упускай!" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1000, 2300, "guard", 400), e("scout", 1200, 2500, "guard", 400), e("shotgun", 1150, 2350, "guard", 300)] },
    { at: 0, enemies: [e("trooper", 2150, 1600, "guard", 450), e("sniperIce", 2500, 1500, "guard", 650)] },
    { zone: { x: 1700, y: 2000, r: 320 }, from: CAST.bor, text: "Дроны над трактом! Сторожка уже близко", enemies: [e("drone", 2300, 1100), e("drone", 2400, 1200)] },
    { on: "hideout:1", text: "Он у старой базы! Там турели", enemies: [
      e("turret", 3200, 500), e("tesla", 3000, 750, "guard", 450), e("heavy", 2850, 650, "guard", 450), e("drone", 3300, 900), e("drone", 3400, 800)
    ] },
    { on: "hideout:1", delay: 3, from: CAST.gaika, text: "Следующая остановка — вертолёт! Отрежь ему дорогу на юг", enemies: [
      e("trooper", 3700, 2400, "guard", 400), e("mortar", 3800, 2700, "guard", 450)
    ] }
  ]
};

// 5. Антенны «Полюса»: взорвать три антенны станции. Метели одна за другой.
const poleAntennas = {
  id: "winter-5",
  title: "Антенны «Полюса»",
  brief: "Станцию «Полюс» питают три антенны. Взорви их все. Вокруг станции стены, турели и дроны, а метели идут одна за другой.",
  story: [
    "Станция «Полюс» стоит на плато над перевалом. Через её антенны завод рассылает приказы всем машинам Долины.",
    "Коды «Северянина» открыли ворота наружного периметра. Дальше — сами: три антенны, три взрыва. Бурый прикроет из миномёта."
  ],
  storyAfter: "Антенны пали, «Полюс» замолчал. Но из главного купола станции поднимается рой — «Метель», страж станции, проснулась.",
  lives: 4,
  star3: { type: "time", value: 480 },
  storm: { first: 40, every: 60, duration: 22 },
  map: winterMap({
    id: "winter-5", label: "Плато «Полюс»", width: 4000, height: 3000, seed: 251, density: 0.36,
    clear: [
      { x: 300, y: 2700, r: 260 }, { x: 900, y: 900, r: 260 }, { x: 2000, y: 600, r: 300 }, { x: 3300, y: 1100, r: 280 },
      { x: 2000, y: 1600, r: 360 }
    ],
    roads: [
      { width: 140, path: [p(0, 2750), p(700, 2500), p(1300, 2100), p(2000, 1600)] },
      { width: 120, path: [p(2000, 1600), p(1400, 1200), p(900, 900)] },
      { width: 120, path: [p(2000, 1600), p(2000, 1000), p(2000, 600)] },
      { width: 120, path: [p(2000, 1600), p(2700, 1350), p(3300, 1100)] }
    ],
    cliffs: [
      { width: 220, path: [p(0, 1800), p(500, 1650), p(900, 1700)] },
      { width: 220, path: [p(3000, 2200), p(3500, 2000), p(4000, 2100)] },
      { width: 200, path: [p(2600, 0), p(2700, 400)] }
    ],
    ice: [{ x: 1300, y: 600, rx: 220, ry: 140 }, { x: 2800, y: 1900, rx: 260, ry: 160 }],
    drifts: [
      { x: 600, y: 2200, rx: 300, ry: 200 }, { x: 3400, y: 2600, rx: 420, ry: 240 }, { x: 3600, y: 500, rx: 300, ry: 260 },
      { x: 1500, y: 1700, rx: 200, ry: 120 }, { x: 2600, y: 900, rx: 200, ry: 140 }
    ],
    walls: [
      { x: 1700, y: 1350, w: 24, h: 120 }, { x: 2280, y: 1350, w: 24, h: 120 }, { x: 1700, y: 1750, w: 24, h: 120 },
      { x: 2280, y: 1750, w: 24, h: 120 }, { x: 760, y: 760, w: 90, h: 24 }, { x: 3200, y: 950, w: 24, h: 90 }
    ],
    houses: [{ x: 1930, y: 1520, w: 140, h: 100 }, { x: 2150, y: 450, w: 90, h: 70 }],
    covers: [
      { x: 1500, y: 2000, w: 60, h: 24 }, { x: 1150, y: 1150, w: 24, h: 60 }, { x: 2050, y: 1100, w: 24, h: 60 },
      { x: 2600, y: 1400, w: 60, h: 24 }, { x: 1000, y: 2350, w: 60, h: 24 }, { x: 3000, y: 1150, w: 24, h: 60 }
    ],
    rocks: [{ x: 1700, y: 2350, w: 80, h: 70 }, { x: 2500, y: 2200, w: 90, h: 80 }],
    pickups: [p(1300, 2100), p(2000, 1100), p(2700, 1350), p(1400, 1200)]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700)],
  allies: [{ x: 420, y: 2820, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi }],
  objective: {
    type: "destroy", style: "radio", label: "Антенна", w: 80, h: 80, health: 16,
    targets: [p(900, 900), p(2000, 600), p(3300, 1100)], victory: "Все антенны взорваны! «Полюс» оглох"
  },
  messages: [
    { at: 0.6, text: "Миссия: взорви три антенны станции «Полюс»" },
    { at: 5, from: CAST.gaika, text: "Антенны крепкие. Миномёт и тесла их быстро не возьмут — подъезжай и бей в упор" },
    { at: 30, from: CAST.buryi, text: "С севера тянет метель. В ней турели слепнут — подбирайся тогда" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1300, 2050, "guard", 420), e("scout", 1450, 2150, "guard", 420)] },
    { at: 0, enemies: [
      e("turret", 1820, 1300), e("turret", 2180, 1900), e("heavy", 2000, 1750, "guard", 450), e("tesla", 2100, 1400, "guard", 450)
    ] },
    { at: 0, enemies: [e("trooper", 900, 1050, "guard", 450), e("sniperIce", 750, 650, "guard", 650), e("drone", 1000, 500)] },
    { at: 0, enemies: [e("rocketTurret", 2150, 700), e("shotgun", 1900, 750, "guard", 320), e("ricochet", 2100, 450, "guard", 400)] },
    { at: 0, enemies: [e("howitzer", 3450, 1000), e("heavy", 3200, 1250, "guard", 450), e("trooper", 3400, 1250, "guard", 450)] },
    { zone: { x: 1700, y: 1900, r: 260 }, checkpoint: p(1300, 2100), from: CAST.bor, text: "Внешний периметр! Дроны поднялись", enemies: [
      e("drone", 2000, 300), e("drone", 2200, 350), e("drone", 3000, 600)
    ] },
    { at: 120, every: 45, limit: 5, text: "Со станции летят дроны!", enemies: [e("drone", 2000, 200), e("drone", 2300, 250)] }
  ]
};

// 6. Метель: арена у главного купола станции. Матка роя летает над всем.
const blizzard = {
  id: "winter-6",
  title: "Метель",
  brief: "Страж станции «Метель» — матка роя дронов. Она летает над всем, выпускает дронов (пока они кружат рядом — урон по ней вдвое меньше), стреляет ледяным веером и кольцом и поднимает метель.",
  story: [
    "Из купола станции «Полюс» поднялся страж — «Метель». Это матка: вокруг неё вьётся рой дронов, и он слушается только её.",
    "Гайка: «Пока дроны кружат возле неё — она под их защитой. Сбивай рой, потом бей по матке. И держись ближе к нашим, когда она поднимет бурю»."
  ],
  storyAfter: "«Метель» сбита, рой осыпался в снег. В памяти станции Гайка нашла главное: приказы никто не отдавал. Их пишет сам завод «Кронверк» — его ядро «Горн» давно не слушается людей. Наш путь — на завод.",
  lives: 3,
  boss: true,
  star3: { type: "time", value: 420 },
  map: winterMap({
    id: "winter-6", label: "Купол «Полюса»", width: 3400, height: 2800, seed: 263, density: 0.3,
    clear: [{ x: 1700, y: 1300, r: 900 }, { x: 1700, y: 2600, r: 240 }],
    roads: [{ width: 140, path: [p(1700, 2800), p(1680, 2300), p(1700, 1900)] }],
    ice: [{ x: 1700, y: 1150, rx: 420, ry: 260 }],
    drifts: [{ x: 600, y: 700, rx: 320, ry: 220 }, { x: 2800, y: 700, rx: 320, ry: 220 }, { x: 500, y: 2100, rx: 300, ry: 200 }, { x: 2900, y: 2100, rx: 300, ry: 200 }],
    cliffs: [
      { width: 240, path: [p(0, 250), p(900, 300), p(1400, 200)] },
      { width: 240, path: [p(2000, 200), p(2500, 300), p(3400, 250)] }
    ],
    houses: [{ x: 900, y: 1500, w: 100, h: 70 }, { x: 2400, y: 1500, w: 100, h: 70 }, { x: 1650, y: 520, w: 100, h: 80 }],
    covers: [
      { x: 1300, y: 1700, w: 60, h: 24 }, { x: 2050, y: 1700, w: 60, h: 24 }, { x: 1100, y: 1000, w: 24, h: 60 },
      { x: 2280, y: 1000, w: 24, h: 60 }, { x: 1700, y: 1650, w: 60, h: 24 }, { x: 700, y: 1300, w: 24, h: 60 },
      { x: 2700, y: 1300, w: 24, h: 60 }
    ],
    rocks: [{ x: 1200, y: 600, w: 90, h: 80 }, { x: 2100, y: 600, w: 90, h: 80 }, { x: 800, y: 1900, w: 80, h: 70 }, { x: 2550, y: 1900, w: 80, h: 70 }],
    pickups: [p(700, 1600), p(2700, 1600), p(1700, 1900), p(1700, 2400)]
  }),
  start: p(1700, 2600),
  respawn: [p(1700, 2600)],
  allies: [{ x: 1550, y: 2650, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi }],
  objective: { type: "boss", victory: "«Метель» сбита!" },
  messages: [
    { at: 0.6, text: "Миссия: сбей стража станции — «Метель»" },
    { at: 5, from: CAST.buryi, text: "Купол впереди. Слышишь гул? Это рой" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1600, 2100, "guard", 400), e("scout", 1800, 2050, "guard", 400), e("drone", 1700, 1600)] },
    { zone: { x: 1700, y: 2000, r: 260 }, checkpoint: p(1700, 2200), from: CAST.gaika, text: "Купол открывается!", enemies: [] },
    { zone: { x: 1700, y: 1800, r: 300 }, text: "«Метель» поднялась!", enemies: [{ type: "queen", x: 1700, y: 700 }] },
    { zone: { x: 1700, y: 1800, r: 300 }, delay: 5, from: CAST.gaika, text: "Сначала дроны вокруг неё — пока они кружат, она под защитой!", enemies: [] }
  ]
};

// --- Мир 5: Завод ---
// Сердце «Кронверка»: цеха, трубы, шлаковые каналы, конвейеры и прессы. Ядро «Горн» охлаждают водой Семи Рек.
// Хозяин завода Аркадий Кронверк заперт машинами снаружи и выходит на связь после первой миссии.

// 1. Проходная: подъезд → ворота в заборе → двор с конвейерами → шлаковый канал → коридор прессов → проходная.
const checkpoint = {
  id: "factory-1",
  title: "Проходная",
  brief: "Прорвись в ворота завода и захвати проходную. Конвейер везёт танк по ходу ленты. Шлак не переехать — только по мостам. Пол под прессом краснеет — сейчас ударит, не стой там.",
  story: [
    "За перевалом — завод «Кронверк». Трубы дымят до самого неба, а под цехами шумит вода, которую забирают у Семи Рек.",
    "Бор: «Ворота держат турели, во дворе — конвейеры и прессы. Ломаем проходную и заходим внутрь». Гайка: «Под прессы не лезь. Пол краснеет — значит, сейчас ударит»."
  ],
  storyAfter: "Проходная наша. Вдруг рация зашипела чужим голосом: «Я Аркадий Кронверк, хозяин завода. Машины заперли меня в заводоуправлении. Помогите — и я покажу дорогу к „Горну“». Гайка хмурится: «Это он всё это построил».",
  lives: 4,
  star3: { type: "time", value: 450 },
  map: factoryMap({
    id: "factory-1", label: "Проходная", width: 4400, height: 2600, seed: 307,
    roads: [
      { width: 150, path: [p(0, 1300), p(700, 1300), p(1300, 1300), p(2000, 1300), p(2760, 1300), p(3600, 1300), p(4400, 1300)] },
      { width: 120, path: [p(1500, 1300), p(1700, 800), p(2700, 800), p(3550, 760), p(3560, 1300)] },
      { width: 120, path: [p(1700, 1300), p(1750, 1900), p(2700, 1900)] }
    ],
    slag: [{ width: 120, path: [p(2760, 0), p(2700, 800), p(2760, 1300), p(2700, 1900), p(2750, 2600)], bridges: [p(2700, 800), p(2760, 1300), p(2700, 1900)] }],
    conveyors: [
      { x: 1520, y: 980, w: 960, h: 96, dir: "e" },
      { x: 1520, y: 1530, w: 960, h: 96, dir: "w" },
      { x: 2176, y: 1100, w: 96, h: 400, dir: "s" }
    ],
    presses: [
      { x: 3040, y: 1200, w: 110, h: 220, period: 4.2, offset: 0 },
      { x: 3220, y: 1200, w: 110, h: 220, period: 4.2, offset: 1.4 },
      { x: 3400, y: 1200, w: 110, h: 220, period: 4.2, offset: 2.8 }
    ],
    houses: [
      { x: 2960, y: 930, w: 580, h: 250 }, { x: 2960, y: 1440, w: 580, h: 260 },
      { x: 1560, y: 280, w: 380, h: 200 }, { x: 2100, y: 2050, w: 420, h: 220 },
      { x: 3920, y: 980, w: 170, h: 130 }, { x: 3920, y: 1490, w: 170, h: 130 }
    ],
    walls: [
      // Забор с воротами и стена проходной
      { x: 1290, y: 0, w: 32, h: 1180 }, { x: 1290, y: 1420, w: 32, h: 1180 },
      { x: 3660, y: 0, w: 32, h: 1180 }, { x: 3660, y: 1420, w: 32, h: 1180 }
    ],
    pipes: [
      { x: 1500, y: 600, w: 1000, h: 28 }, { x: 3020, y: 360, w: 28, h: 420 }, { x: 1440, y: 2300, w: 1100, h: 28 },
      { x: 3100, y: 1980, w: 420, h: 28 }
    ],
    covers: [
      { x: 900, y: 1170, w: 64, h: 24 }, { x: 900, y: 1410, w: 64, h: 24 }, { x: 1100, y: 1280, w: 24, h: 64 },
      { x: 1600, y: 1250, w: 24, h: 64 }, { x: 1950, y: 1180, w: 64, h: 24 }, { x: 1950, y: 1400, w: 64, h: 24 },
      { x: 2450, y: 1220, w: 24, h: 64 }, { x: 2550, y: 1400, w: 64, h: 24 },
      { x: 2200, y: 740, w: 64, h: 24 }, { x: 2300, y: 1850, w: 64, h: 24 },
      { x: 3780, y: 1180, w: 24, h: 64 }, { x: 3780, y: 1360, w: 24, h: 64 }, { x: 4150, y: 1260, w: 24, h: 80 }
    ],
    pickups: [p(1100, 1300), p(2000, 800), p(2000, 1900), p(3560, 900), p(4200, 1300)]
  }),
  start: p(250, 1300),
  allies: [{ x: 260, y: 1450, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh }],
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: прорвись в ворота завода и захвати проходную" },
    { at: 5, from: CAST.bor, text: "Ворота впереди. Турели стоят у забора — подходи от укрытия к укрытию" },
    { at: 18, from: CAST.ezh, text: "Накрою турели миномётом, а ты дави!" }
  ],
  waves: [
    { at: 0, enemies: [
      e("turret", 1230, 1080), e("turret", 1230, 1520), e("trooper", 1000, 1220, "guard", 420), e("scout", 1050, 1400, "guard", 420)
    ] },
    { at: 0, enemies: [
      e("trooper", 1850, 1300, "guard", 420), e("shotgun", 2050, 1280, "guard", 320), e("trooper", 2300, 1320, "guard", 420),
      e("mortar", 2400, 800, "guard", 420), e("scout", 2000, 1900, "guard", 420)
    ] },
    { zone: { x: 1450, y: 1300, r: 230 }, checkpoint: p(1100, 1300), from: CAST.gaika, text: "Конвейеры! Лента везёт танк — по ходу едешь быстрее, против — еле ползёшь", enemies: [] },
    { zone: { x: 2000, y: 1300, r: 260 }, delay: 3, from: CAST.bor, text: "Подмога из цеха на севере!", enemies: [
      e("trooper", 1750, 520), e("scout", 1850, 520), e("heavy", 1650, 500)
    ] },
    { at: 0, enemies: [
      e("heavy", 2950, 1300, "guard", 380), e("torcher", 2900, 820, "guard", 380), e("trooper", 2900, 1900, "guard", 420)
    ] },
    { zone: { x: 2550, y: 1300, r: 230 }, checkpoint: p(2400, 1300), from: CAST.gaika, text: "Это шлак — жидкий и горячий. Переезжай только по мостам", enemies: [] },
    { zone: { x: 2950, y: 1300, r: 160 }, from: CAST.gaika, text: "Коридор прессов! Пол краснеет — сейчас ударит. Жди между прессами и проскакивай", enemies: [] },
    { at: 0, enemies: [
      e("turret", 3730, 1090), e("turret", 3730, 1510), e("heavy", 4000, 1300, "guard", 460), e("trooper", 3880, 1240, "guard", 460),
      e("trooper", 3880, 1360, "guard", 460), e("mortar", 4250, 1100, "guard", 420), e("sniper", 4250, 1500, "guard", 640)
    ] },
    { zone: { x: 3600, y: 1300, r: 220 }, checkpoint: p(3560, 900), from: CAST.bor, text: "Проходная! Турели у стены — бей их первыми", enemies: [] },
    { afterClear: true, delay: 2, from: CAST.gaika, text: "Пулемётчик! Стволы раскручиваются — не стой на линии огня, заходи сбоку", enemies: [
      e("gunner", 4300, 1300, "hunt"), e("scout", 4300, 1000, "hunt"), e("scout", 4300, 1600, "hunt")
    ] }
  ]
};

// 2. Заводоуправление: держим здание, пока Кронверк качает планы. Враги идут с севера (через прессы и ленту),
// с востока (через шлаковый канал) и с юго-запада.
const adminBuilding = {
  id: "factory-2",
  title: "Заводоуправление",
  brief: "Кронверк заперт в заводоуправлении и качает планы завода. Удержи здание три минуты. Враги идут с трёх сторон: с севера через прессы, с востока через мосты над шлаком и с юго-запада.",
  story: [
    "Голос по рации назвался хозяином завода. Аркадий Кронверк уже год сидит в заводоуправлении: машины перестали его слушаться и не выпускают наружу.",
    "Кронверк: «Мне нужно три минуты, чтобы скачать планы завода. Без них к „Горну“ не пройти». Гайка ворчит, но Бор решает: держим здание."
  ],
  storyAfter: "Планы у нас. Кронверк читает их вслух и замолкает: «Горн» охлаждают водой Семи Рек — вот куда она уходит. Чтобы пройти к ядру, нужен главный ключ — перфокарта из диспетчерской на сортировочной.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Здание цело больше чем наполовину" },
  map: factoryMap({
    id: "factory-2", label: "Заводоуправление", width: 3600, height: 3000, seed: 311,
    roads: [
      { width: 150, path: [p(1800, 0), p(1800, 700), p(1800, 1400)] },
      { width: 150, path: [p(3600, 1500), p(2800, 1500), p(1900, 1500)] },
      { width: 150, path: [p(0, 2700), p(700, 2500), p(1300, 2000), p(1750, 1600)] },
      { width: 110, path: [p(2800, 1500), p(2900, 2400), p(2400, 2700)] }
    ],
    slag: [{ width: 120, path: [p(2650, 0), p(2600, 800), p(2700, 1500), p(2650, 2400), p(2700, 3000)], bridges: [p(2700, 1500), p(2650, 2400)] }],
    conveyors: [{ x: 1280, y: 640, w: 1060, h: 96, dir: "w" }],
    presses: [
      { x: 1700, y: 900, w: 200, h: 110, period: 4.6, offset: 0 },
      { x: 1700, y: 1110, w: 200, h: 110, period: 4.6, offset: 2.3 }
    ],
    houses: [
      { x: 500, y: 400, w: 420, h: 260 }, { x: 2900, y: 400, w: 380, h: 300 }, { x: 400, y: 1300, w: 300, h: 420 },
      { x: 3000, y: 2500, w: 400, h: 260 }, { x: 1100, y: 2650, w: 400, h: 200 }
    ],
    walls: [
      // Двор заводоуправления: низкая стенка с проездами на север, восток и юго-запад
      { x: 1450, y: 1240, w: 250, h: 24 }, { x: 1900, y: 1240, w: 250, h: 24 },
      { x: 2126, y: 1240, w: 24, h: 170 }, { x: 2126, y: 1600, w: 24, h: 180 },
      { x: 1650, y: 1756, w: 500, h: 24 }, { x: 1450, y: 1240, w: 24, h: 330 }
    ],
    pipes: [{ x: 1000, y: 1000, w: 28, h: 600 }, { x: 2300, y: 2000, w: 500, h: 28 }, { x: 600, y: 2200, w: 500, h: 28 }],
    covers: [
      { x: 1560, y: 1330, w: 24, h: 60 }, { x: 2010, y: 1330, w: 24, h: 60 }, { x: 1560, y: 1640, w: 60, h: 24 },
      { x: 1990, y: 1660, w: 60, h: 24 }, { x: 1750, y: 820, w: 60, h: 24 }, { x: 2400, y: 1420, w: 24, h: 60 },
      { x: 2400, y: 1600, w: 24, h: 60 }, { x: 1250, y: 1900, w: 60, h: 24 }, { x: 1400, y: 2100, w: 24, h: 60 }
    ],
    pickups: [p(1200, 1500), p(2300, 1150), p(2300, 1850), p(1800, 500)]
  }),
  start: p(1650, 1650),
  respawn: [p(1650, 1650), p(1950, 1650)],
  allies: [
    { x: 1950, y: 1650, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh },
    { x: 1600, y: 1350, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: {
    type: "defend", duration: 180, victory: "Планы скачаны!", lost: "Заводоуправление разрушено",
    depot: { x: 1800, y: 1500, w: 180, h: 120, health: 60, label: "Заводоуправление", style: "office" }
  },
  messages: [
    { at: 0.6, text: "Миссия: удержи заводоуправление три минуты" },
    { at: 3, from: CAST.kronverk, text: "Это Кронверк. Я внутри. Три минуты — и планы завода ваши" },
    { at: 14, from: CAST.bor, text: "Север прикрывают прессы — враг будет ждать, пока они ударят. Лови его там" },
    { at: 60, from: CAST.gaika, text: "Три минуты, говорит… Посмотрим, что он попросит потом" },
    { at: 100, from: CAST.kronverk, text: "Половина есть. Тут… «Горн» охлаждают водой из ваших рек. Я не знал!" },
    { at: 165, from: CAST.kronverk, text: "Почти! Держите их ещё немного!" }
  ],
  waves: [
    { at: 6, from: CAST.bor, text: "С севера идут!", enemies: [e("trooper", 1750, 150, "siege"), e("scout", 1850, 200, "siege"), e("trooper", 1800, 300, "siege")] },
    { at: 24, from: CAST.strizh, text: "Восток! Держу мост", enemies: [e("heavy", 3450, 1500, "siege"), e("trooper", 3400, 1420, "siege"), e("trooper", 3400, 1580, "siege")] },
    { at: 44, text: "С юго-запада поджигатель — не пускай его к зданию!", enemies: [
      e("torcher", 150, 2700, "siege"), e("shotgun", 250, 2650, "siege"), e("scout", 200, 2800, "siege")
    ] },
    { at: 62, every: 40, limit: 3, text: "Подмога врага с севера", enemies: [e("trooper", 1750, 120, "siege"), e("scout", 1850, 120, "siege")] },
    { at: 80, from: CAST.gaika, text: "Пулемётчик на востоке! Бьёт по зданию очередями", enemies: [
      e("gunner", 3450, 1500, "siege"), e("mortar", 3400, 2600, "siege"), e("trooper", 3400, 2450, "siege")
    ] },
    { at: 70, from: CAST.gaika, text: "Ремонтник с севера! Оранжевая мигалка — он чинит своих. Бей его первым", enemies: [
      e("repairer", 1800, 120, "siege"), e("heavy", 1750, 180, "siege"), e("trooper", 1850, 180, "siege")
    ] },
    { at: 112, text: "Дроны над цехами!", enemies: [e("drone", 600, 300), e("drone", 3100, 300), e("drone", 3300, 2900)] },
    { at: 135, from: CAST.bor, text: "Таран с востока! Встанет, прицелится — и в разгон. Уйди с полосы, а врежется в стену — бей", enemies: [
      e("rammer", 3450, 1500, "siege"), e("repairer", 3450, 1400, "siege")
    ] },
    { at: 125, enemies: [e("heavy", 1800, 150, "siege"), e("tesla", 1700, 200, "siege"), e("shotgun", 250, 2700, "siege")] },
    { at: 150, from: CAST.bor, text: "Последний натиск! Со всех сторон!", enemies: [
      e("heavy", 3450, 1500, "siege"), e("gunner", 1800, 150, "siege"), e("torcher", 150, 2700, "siege"), e("mortar", 3300, 2700, "siege")
    ] }
  ]
};

// 3. Сортировочная: угнать перфокарту из диспетчерской и привезти к своим. Две ленты-полосы: южная везёт
// на восток (туда), северная — на запад (обратно). Шлак посередине, мосты только на полосах.
const sortingYard = {
  id: "factory-3",
  title: "Сортировочная",
  brief: "Главный ключ к ядру — перфокарта — лежит в диспетчерской на востоке. Угони её и привези к своим. Южная лента везёт на восток, северная — обратно на запад. Шлак переезжай по мостам на полосах.",
  story: [
    "Кронверк: «Ворота к „Горну“ открывает только главная перфокарта. Она в диспетчерской на сортировочной — там, где завод раскладывает руду по вагонам».",
    "Гайка: «Ленты на сортировочной ходят в обе стороны. Поедешь по южной туда, по северной — обратно. Только не урони карту: машины мигом утащат её назад»."
  ],
  storyAfter: "Перфокарта у нас. Кронверк повертел её в руках: «Этого мало. „Горн“ не подпустит, пока он холодный и сильный. Отключим насосные — вода уйдёт обратно в реки, а ядро начнёт перегреваться».",
  lives: 4,
  star3: { type: "time", value: 420 },
  map: factoryMap({
    id: "factory-3", label: "Сортировочная", width: 4600, height: 2600, seed: 317,
    roads: [
      { width: 140, path: [p(0, 1300), p(600, 1300), p(850, 950), p(2400, 950), p(2700, 950), p(3300, 950), p(3700, 1150)] },
      { width: 140, path: [p(600, 1300), p(850, 1750), p(2400, 1750), p(2700, 1750), p(3300, 1750), p(3700, 1450)] },
      { width: 100, kind: "rail", path: [p(3000, 300), p(3900, 320), p(4600, 300)] },
      { width: 100, kind: "rail", path: [p(3000, 2300), p(3900, 2280), p(4600, 2300)] }
    ],
    slag: [{ width: 120, path: [p(2700, 0), p(2650, 600), p(2700, 950), p(2750, 1350), p(2700, 1750), p(2650, 2200), p(2700, 2600)], bridges: [p(2700, 950), p(2700, 1750)] }],
    conveyors: [
      { x: 900, y: 1700, w: 1500, h: 96, dir: "e" },
      { x: 900, y: 900, w: 1500, h: 96, dir: "w" }
    ],
    presses: [
      { x: 3440, y: 880, w: 110, h: 150, period: 4.2, offset: 0 },
      { x: 3440, y: 1670, w: 110, h: 150, period: 4.2, offset: 2.1 }
    ],
    gates: [],
    houses: [
      // Склады-контейнеры между полосами и диспетчерская
      { x: 1100, y: 1180, w: 260, h: 240 }, { x: 1650, y: 1150, w: 300, h: 300 }, { x: 2200, y: 1200, w: 240, h: 200 },
      { x: 3000, y: 1180, w: 300, h: 240 }, { x: 4330, y: 1150, w: 200, h: 300 },
      { x: 1300, y: 300, w: 500, h: 260 }, { x: 1500, y: 2100, w: 500, h: 260 }
    ],
    walls: [
      // Двор диспетчерской: вход с запада (две щели — с северной и южной полосы)
      { x: 3800, y: 1000, w: 24, h: 120 }, { x: 3800, y: 1250, w: 24, h: 100 }, { x: 3800, y: 1480, w: 24, h: 120 },
      { x: 3800, y: 1000, w: 760, h: 24 }, { x: 3800, y: 1576, w: 760, h: 24 }
    ],
    pipes: [{ x: 300, y: 600, w: 28, h: 400 }, { x: 300, y: 1600, w: 28, h: 400 }, { x: 3200, y: 600, w: 400, h: 28 }, { x: 3200, y: 2000, w: 400, h: 28 }],
    covers: [
      { x: 500, y: 1180, w: 24, h: 60 }, { x: 500, y: 1360, w: 24, h: 60 }, { x: 2500, y: 870, w: 24, h: 60 },
      { x: 2500, y: 1680, w: 24, h: 60 }, { x: 3150, y: 880, w: 60, h: 24 }, { x: 3150, y: 1800, w: 60, h: 24 },
      { x: 3950, y: 1180, w: 24, h: 60 }, { x: 3950, y: 1360, w: 24, h: 60 }, { x: 4100, y: 1100, w: 60, h: 24 },
      { x: 4100, y: 1480, w: 60, h: 24 }
    ],
    pickups: [p(800, 1300), p(2550, 1300), p(3600, 300), p(3600, 2300)]
  }),
  start: p(300, 1300),
  respawn: [p(300, 1300), p(420, 1200), p(420, 1400)],
  allies: [{ x: 420, y: 1400, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }],
  objective: {
    type: "steal", flag: p(4200, 1300), deliver: { x: 300, y: 1300, r: 130 }, victory: "Перфокарта у Кронверка!",
    item: { name: "Перфокарта", acc: "перфокарту", where: "в диспетчерской", to: "в диспетчерскую" }
  },
  messages: [
    { at: 0.6, text: "Миссия: угони перфокарту из диспетчерской и привези к своим" },
    { at: 5, from: CAST.gaika, text: "Южная лента везёт на восток — садись на неё" },
    { at: 18, from: CAST.strizh, text: "Я на северную полосу, встречу тебя на обратном пути" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1300, 1750, "guard", 380), e("scout", 1900, 1700, "guard", 380), e("trooper", 2300, 1800, "guard", 380)] },
    { at: 0, enemies: [e("trooper", 1400, 950, "guard", 380), e("shotgun", 2000, 950, "guard", 320), e("mortar", 1800, 700, "guard", 420)] },
    { at: 0, enemies: [
      e("heavy", 3000, 1750, "guard", 400), e("torcher", 3100, 950, "guard", 380), e("sniper", 3200, 1300, "guard", 650),
      e("repairer", 3100, 1650, "guard", 400)
    ] },
    { at: 0, enemies: [
      e("turret", 3860, 920), e("turret", 3860, 1660), e("gunner", 4100, 1300, "guard", 420), e("trooper", 4000, 1180, "guard", 420),
      e("trooper", 4000, 1420, "guard", 420)
    ] },
    { zone: { x: 2550, y: 1750, r: 220 }, from: CAST.gaika, text: "Мост над шлаком, а за ним прессы. Красный пол — жди", enemies: [] },
    { on: "flagTaken", from: CAST.bor, text: "Перфокарта у тебя! Гонятся — на северную ленту и домой!", enemies: [
      e("heavy", 4500, 300, "hunt"), e("scout", 4500, 400, "hunt"), e("scout", 4500, 2200, "hunt"), e("drone", 4400, 2400), e("drone", 4400, 200)
    ] },
    { on: "flagTaken", delay: 12, text: "Засада у мостов!", enemies: [e("trooper", 2900, 300, "hunt"), e("shotgun", 2900, 2300, "hunt"), e("tesla", 2800, 300, "hunt")] },
    { on: "flagTaken", delay: 18, from: CAST.gaika, text: "Таран на ленте! Держись в стороне от его полосы", enemies: [e("rammer", 3300, 2300, "hunt"), e("repairer", 3400, 2300, "hunt")] },
    { on: "flagTaken", delay: 25, from: CAST.strizh, text: "С запада тоже лезут — прорывайся!", enemies: [e("trooper", 1300, 150, "hunt"), e("heavy", 1000, 2500, "hunt")] }
  ]
};

// 4. Шлаковые каналы: отбить три насосные. A — на острове в шлаковом кольце, B — у ленты, C — за каналом
// под прессами. Из труб то и дело валит дым.
const slagChannels = {
  id: "factory-4",
  title: "Шлаковые каналы",
  brief: "Захвати три насосные: A, B и C. Победа — когда все три твои одновременно. A — на острове в кольце шлака, C — за каналом, мосты к ней стерегут прессы. Из труб валит дым — в нём видно только тех, кто рядом.",
  story: [
    "Насосные гонят воду Семи Рек к «Горну». Кронверк знает, как их развернуть: «Захватите все три — и вода пойдёт обратно в реки».",
    "Бор: «Без воды ядро начнёт греться. Горячий „Горн“ слабее». Гайка: «Или злее»."
  ],
  storyAfter: "Все три насосные наши. Вода с рёвом уходит по старым руслам к Долине — реки снова потекут. А в глубине завода загудело: «Горн» перегревается. Кронверк: «Пора. Мой тягач довезёт перфокарту до гермоворот ядра».",
  lives: 4,
  star3: { type: "time", value: 480 },
  storm: { first: 50, every: 75, duration: 22 },
  map: factoryMap({
    id: "factory-4", label: "Шлаковые каналы", width: 4000, height: 3000, seed: 331,
    roads: [
      { width: 140, path: [p(300, 2700), p(900, 2400), p(2000, 2200), p(2600, 2000), p(3200, 1300), p(3200, 900)] },
      { width: 130, path: [p(300, 2700), p(500, 1700), p(900, 1100)] },
      { width: 130, path: [p(1200, 800), p(2000, 900), p(2550, 1000), p(3200, 900)] },
      { width: 110, path: [p(2000, 2200), p(1700, 1500), p(1200, 800)] }
    ],
    slag: [
      { width: 120, path: [p(2600, 0), p(2550, 1000), p(2600, 1500), p(2650, 2000), p(2600, 3000)], bridges: [p(2550, 1000), p(2650, 2000)] },
      // Кольцо вокруг насосной A
      { width: 100, path: [...ringTrack(900, 800, 300, 300, 24), p(1200, 800)], bridges: [p(1200, 800), p(900, 1100)] }
    ],
    conveyors: [
      { x: 1700, y: 2380, w: 640, h: 96, dir: "e" },
      { x: 1440, y: 1500, w: 96, h: 600, dir: "n" }
    ],
    presses: [
      { x: 2780, y: 900, w: 120, h: 200, period: 4.4, offset: 0 },
      { x: 2800, y: 1900, w: 120, h: 200, period: 4.4, offset: 2.2 }
    ],
    houses: [
      { x: 820, y: 640, w: 160, h: 90 }, { x: 1900, y: 2000, w: 140, h: 100 }, { x: 3130, y: 680, w: 160, h: 100 },
      { x: 300, y: 300, w: 300, h: 260 }, { x: 3400, y: 2300, w: 400, h: 400 }, { x: 2000, y: 300, w: 380, h: 260 }
    ],
    pipes: [
      { x: 2000, y: 1150, w: 400, h: 28 }, { x: 3500, y: 1300, w: 28, h: 600 }, { x: 600, y: 1900, w: 28, h: 500 },
      { x: 1000, y: 2700, w: 600, h: 28 }
    ],
    covers: [
      { x: 860, y: 860, w: 60, h: 24 }, { x: 1000, y: 760, w: 24, h: 60 }, { x: 1940, y: 2160, w: 60, h: 24 },
      { x: 2100, y: 2280, w: 24, h: 60 }, { x: 3100, y: 840, w: 24, h: 60 }, { x: 3300, y: 960, w: 24, h: 60 },
      { x: 2350, y: 900, w: 24, h: 60 }, { x: 2350, y: 1950, w: 24, h: 60 }, { x: 1200, y: 1600, w: 60, h: 24 }
    ],
    pickups: [p(500, 1700), p(2200, 1500), p(3600, 600), p(3000, 2600)],
    points: [{ id: "A", x: 900, y: 820 }, { id: "B", x: 2000, y: 2240 }, { id: "C", x: 3200, y: 900 }]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700), p(420, 2760), p(260, 2580)],
  allies: [
    { x: 420, y: 2760, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh },
    { x: 260, y: 2580, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: { type: "points", owner: 1, pointLabel: "Насосная", captured: "Насосная {id} наша — вода уходит в реки!", victory: "Вода возвращается в Долину!" },
  messages: [
    { at: 0.6, text: "Миссия: захвати все три насосные" },
    { at: 5, text: "Стой в круге, чтобы захватить. Союзники помогут" },
    { at: 10, from: CAST.kronverk, text: "A — на острове в шлаке, мосты с востока и с юга. C — за каналом, у прессов" },
    { at: 45, from: CAST.gaika, text: "Трубы сейчас задымят. В дыму держись своих" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 850, 760, "guard", 380), e("shotgun", 960, 860, "guard", 300), e("mortar", 800, 900, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1950, 2200, "guard", 380), e("heavy", 2050, 2280, "guard", 380), e("scout", 1700, 1900, "guard", 420)] },
    { at: 0, enemies: [
      e("turret", 3050, 1050), e("gunner", 3200, 820, "guard", 420), e("trooper", 3300, 1000, "guard", 420), e("sniper", 3400, 700, "guard", 600)
    ] },
    { at: 0, enemies: [e("trooper", 2300, 950, "guard", 400), e("torcher", 2400, 2050, "guard", 380)] },
    { at: 50, every: 35, text: "Подкрепление врага!", enemies: [e("trooper", 3800, 200, "points"), e("scout", 3800, 2800, "points"), e("trooper", 2400, 100, "points")] },
    { on: "point:A", from: CAST.kronverk, text: "Насосная A развёрнута! «Горн» почуял — шлёт машины", enemies: [
      e("heavy", 2400, 150, "points"), e("torcher", 2300, 150, "points"), e("repairer", 2500, 150, "points")
    ] },
    { at: 100, from: CAST.ezh, text: "Тараны идут на насосные! Заманивай их в стену", enemies: [e("rammer", 3800, 1500, "points"), e("rammer", 3800, 2800, "points")] },
    { on: "point:B", from: CAST.ezh, text: "B наша! С востока по мосту идут", enemies: [e("gunner", 3800, 2000, "points"), e("trooper", 3800, 2100, "points")] },
    { on: "point:C", from: CAST.bor, text: "C взята! Держите все три!", enemies: [e("drone", 3900, 300), e("drone", 3900, 2700), e("heavy", 3800, 1500, "points")] }
  ]
};

// 5. Цех прессов: тягач Кронверка везёт перфокарту к гермоворотам ядра. Ворота цехов открываются, когда тягач
// подъезжает; в середине — ряд прессов прямо на дороге (тягач ждёт, пока пресс не ударит) и ленты поперёк пути.
const tractorRoute = [
  p(250, 1200), p(800, 1200), p(1380, 1200), p(1900, 1200), p(2300, 1000), p(2700, 1000), p(3150, 1000), p(3500, 1200),
  p(3880, 1200), p(4350, 1200)
];
const pressHall = {
  id: "factory-5",
  title: "Цех прессов",
  brief: "Проведи тягач Кронверка с перфокартой к гермоворотам ядра. Тягач едет, только когда ты рядом, стоит, если рядом враги, и ждёт, пока пресс на дороге не ударит. Ворота цехов открываются перед тягачом.",
  story: [
    "К ядру ведёт одна дорога — через цех прессов. Гермоворота «Горна» откроет только перфокарта, а вставить её может только Кронверк.",
    "Кронверк: «Мой тягач пройдёт где угодно, но под прессом его расплющит. Я буду ждать удара и проскакивать. А вы держите машины подальше»."
  ],
  storyAfter: "Тягач у гермоворот. Кронверк вставил перфокарту — створки дрогнули, и из щели дохнуло жаром. За ними гудит «Горн». Кронверк вдруг замолчал, а потом сказал тихо: «Подождите… Давайте поговорим, прежде чем вы его погасите».",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Тягач цел больше чем наполовину" },
  map: factoryMap({
    id: "factory-5", label: "Цех прессов", width: 4600, height: 2400, seed: 347,
    roads: [{ width: 150, path: tractorRoute }, { width: 110, path: [p(1900, 1200), p(2100, 1800), p(3300, 1800), p(3500, 1200)] }],
    slag: [{ width: 110, path: [p(1500, 450), p(2500, 520), p(3700, 450)], bridges: [] }],
    conveyors: [
      { x: 2000, y: 1100, w: 96, h: 600, dir: "s" },
      { x: 3300, y: 800, w: 96, h: 500, dir: "n" }
    ],
    presses: [
      { x: 2420, y: 900, w: 110, h: 200, period: 4.4, offset: 0 },
      { x: 2640, y: 900, w: 110, h: 200, period: 4.4, offset: 1.5 },
      { x: 2860, y: 900, w: 110, h: 200, period: 4.4, offset: 3 },
      { x: 2600, y: 1720, w: 160, h: 160, period: 5, offset: 1 }
    ],
    gates: [
      { id: "hall", x: 1480, y: 1080, w: 40, h: 240, on: "route:2", text: "Кронверк открыл ворота цеха!" },
      { id: "core", x: 3980, y: 1080, w: 40, h: 240, on: "route:8", text: "Последние ворота! За ними — гермоворота ядра" }
    ],
    walls: [
      // Стены цеха прессов с воротами на западе и востоке
      { x: 1480, y: 0, w: 40, h: 1080 }, { x: 1480, y: 1320, w: 40, h: 1080 },
      { x: 3980, y: 0, w: 40, h: 1080 }, { x: 3980, y: 1320, w: 40, h: 1080 }
    ],
    houses: [
      { x: 500, y: 300, w: 500, h: 300 }, { x: 500, y: 1600, w: 500, h: 400 }, { x: 1700, y: 1400, w: 220, h: 220 },
      { x: 2300, y: 1250, w: 800, h: 320 }, { x: 3500, y: 1450, w: 300, h: 250 }, { x: 4150, y: 400, w: 300, h: 500 },
      { x: 4150, y: 1500, w: 300, h: 500 }
    ],
    pipes: [{ x: 1700, y: 700, w: 500, h: 28 }, { x: 3200, y: 2100, w: 600, h: 28 }, { x: 1100, y: 900, w: 28, h: 200 }],
    covers: [
      { x: 900, y: 1080, w: 60, h: 24 }, { x: 900, y: 1300, w: 60, h: 24 }, { x: 1700, y: 1060, w: 24, h: 60 },
      { x: 2200, y: 880, w: 24, h: 60 }, { x: 3100, y: 880, w: 24, h: 60 }, { x: 3600, y: 1080, w: 60, h: 24 },
      { x: 3700, y: 1300, w: 60, h: 24 }, { x: 4200, y: 1100, w: 24, h: 60 }, { x: 2500, y: 1800, w: 24, h: 60 }
    ],
    pickups: [p(1100, 1200), p(2100, 1950), p(3400, 1900), p(3700, 900)]
  }),
  start: p(250, 1350),
  respawn: [p(250, 1350), p(400, 1050)],
  allies: [{ x: 400, y: 1050, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh }],
  objective: {
    type: "escort", route: tractorRoute, truck: { health: 60, speed: 66, label: "Тягач" }, nearDistance: 340,
    victory: "Тягач у гермоворот ядра!", lost: "Тягач разбит — перфокарта сгорела"
  },
  messages: [
    { at: 0.6, text: "Миссия: доведи тягач Кронверка до гермоворот ядра" },
    { at: 4, from: CAST.kronverk, text: "Еду, только когда вы рядом. Врагов у тягача — стою" },
    { at: 16, from: CAST.gaika, text: "Ленты поперёк цеха собьют тебя с пути — держи руль" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1100, 1100, "guard", 380), e("scout", 1200, 1350, "guard", 380), e("turret", 1400, 950)] },
    { on: "route:1", text: "Машины у ворот цеха!", enemies: [e("trooper", 1350, 300, "siege"), e("shotgun", 1350, 2100, "siege")] },
    { on: "route:2", enemies: [
      e("heavy", 2200, 1100, "guard", 420), e("torcher", 2100, 1900, "guard", 380), e("trooper", 3200, 1000, "guard", 420),
      e("mortar", 3300, 1950, "guard", 420)
    ] },
    { on: "route:3", from: CAST.kronverk, text: "Прессы на дороге. Жду удара и еду. Не дайте им подойти к тягачу!", enemies: [
      e("trooper", 3700, 300, "siege"), e("scout", 3700, 2100, "siege")
    ] },
    { on: "route:5", from: CAST.gaika, text: "Пулемётчик с востока! Он бьёт по тягачу, а ремонтник его чинит", enemies: [
      e("gunner", 3800, 1000, "siege"), e("repairer", 3900, 1200, "siege")
    ] },
    { on: "route:7", text: "Дроны над цехом!", enemies: [e("drone", 3000, 200), e("drone", 3300, 2200), e("drone", 2600, 200)] },
    { on: "route:8", from: CAST.bor, text: "Охрана ядра! Последний рывок", enemies: [
      e("turret", 4250, 1000), e("turret", 4250, 1400), e("heavy", 4400, 1200, "siege"), e("rammer", 4400, 1000, "siege"),
      e("trooper", 4400, 1400, "siege")
    ] }
  ]
};

// 6. Горн: зал ядра. Неподвижный босс в центре, четыре ленты везут к нему новые машины, прессы по краям.
const gornMouths = [p(380, 530), p(3220, 530), p(380, 1550), p(3220, 1550)];
const gornHall = {
  id: "factory-6",
  title: "Горн",
  brief: "Погаси ядро завода. Пока заслонки закрыты, урон не проходит — бей машины с лент и жди, когда откроются. На 2/3 прочности «Горн» перегреется: кольца шлака с просветом и тяжёлые болванки по меткам. На 1/3 ядро открыто насовсем.",
  story: [
    "Гермоворота открыты. Кронверк вышел на связь: «Не гасите „Горн“. Дайте мне перфокарту — я перезапущу его, и машины снова будут слушаться людей».",
    "Гайка прочла перфокарту и нахмурилась: «После перезапуска все машины будут слушаться одного человека — его самого». Бор ответила коротко: «Гасим». Кронверк отключился."
  ],
  storyAfter: "«Горн» погас. По всему заводу встали ленты, машины замерли посреди цехов, а вода Семи Рек пошла обратно в Долину. Вечером снова вышел на связь Кронверк: «Я помогу разобрать машины. Это меньшее, что я могу сделать». А Гайка долго смотрела на старый пульт в углу зала с надписью «Тренажёр». На нём ещё мигал огонёк.",
  lives: 4,
  boss: true,
  finale: true, // после победы — финальный экран кампании (ui.js, showFinale)
  star3: { type: "time", value: 480 },
  map: factoryMap({
    id: "factory-6", label: "Зал ядра", width: 3600, height: 3000, seed: 353,
    roads: [
      { width: 160, path: [p(1800, 3000), p(1800, 2500), p(1800, 2150)] },
      { width: 120, path: [p(300, 1050), p(1100, 1050)] }, { width: 120, path: [p(2500, 1050), p(3300, 1050)] }
    ],
    slag: [{ width: 110, path: [p(1250, 0), p(1450, 300), p(2150, 300), p(2350, 0)], bridges: [] }],
    conveyors: [
      { x: 300, y: 482, w: 760, h: 96, dir: "e" },
      { x: 2540, y: 482, w: 760, h: 96, dir: "w" },
      { x: 300, y: 1502, w: 760, h: 96, dir: "e" },
      { x: 2540, y: 1502, w: 760, h: 96, dir: "w" }
    ],
    presses: [
      { x: 700, y: 120, w: 150, h: 150, period: 5, offset: 0 },
      { x: 2750, y: 120, w: 150, h: 150, period: 5, offset: 2.5 },
      { x: 620, y: 1850, w: 150, h: 150, period: 5.4, offset: 1.2 },
      { x: 2830, y: 1850, w: 150, h: 150, period: 5.4, offset: 3.9 }
    ],
    walls: [
      // Стена зала с проёмом на юге
      { x: 0, y: 2150, w: 1640, h: 40 }, { x: 1960, y: 2150, w: 1640, h: 40 },
      // Бетонные блоки в зале: шлак и очереди о них разбиваются
      { x: 1290, y: 700, w: 70, h: 70 }, { x: 2240, y: 700, w: 70, h: 70 }, { x: 1150, y: 1300, w: 70, h: 70 },
      { x: 2380, y: 1300, w: 70, h: 70 }, { x: 1520, y: 1700, w: 80, h: 60 }, { x: 2000, y: 1700, w: 80, h: 60 },
      { x: 900, y: 1000, w: 60, h: 90 }, { x: 2640, y: 1000, w: 60, h: 90 }
    ],
    houses: [
      // Сборочные цеха у начала лент
      { x: 40, y: 380, w: 220, h: 300 }, { x: 3340, y: 380, w: 220, h: 300 },
      { x: 40, y: 1400, w: 220, h: 300 }, { x: 3340, y: 1400, w: 220, h: 300 },
      { x: 300, y: 2400, w: 500, h: 380 }, { x: 2800, y: 2400, w: 500, h: 380 }
    ],
    pipes: [{ x: 1100, y: 2050, w: 400, h: 28 }, { x: 2100, y: 2050, w: 400, h: 28 }, { x: 900, y: 2600, w: 28, h: 300 }, { x: 2680, y: 2600, w: 28, h: 300 }],
    covers: [
      { x: 1500, y: 2450, w: 60, h: 24 }, { x: 2050, y: 2450, w: 60, h: 24 }, { x: 1700, y: 2700, w: 24, h: 60 },
      { x: 1600, y: 1950, w: 60, h: 24 }, { x: 1950, y: 1950, w: 60, h: 24 }, { x: 1100, y: 800, w: 24, h: 60 },
      { x: 2480, y: 800, w: 24, h: 60 }, { x: 1300, y: 1600, w: 60, h: 24 }, { x: 2250, y: 1600, w: 60, h: 24 }
    ],
    pickups: [p(1000, 1250), p(2600, 1250), p(1800, 1900), p(1200, 2600), p(2400, 2600)]
  }),
  start: p(1800, 2820),
  respawn: [p(1800, 2820), p(1500, 2700), p(2100, 2700)],
  allies: [
    { x: 1650, y: 2880, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.bor },
    { x: 1950, y: 2880, hull: "medium", weapon: "tesla", module: "repair", name: CAST.ezh }
  ],
  objective: { type: "boss", victory: "«Горн» погашен!" },
  messages: [
    { at: 0.6, text: "Миссия: погаси ядро завода — «Горн»" },
    { at: 5, from: CAST.gaika, text: "Кронверк молчит. Значит, справимся сами" },
    { at: 14, from: CAST.bor, text: "Охрана у входа в зал. Пробиваемся" }
  ],
  waves: [
    { at: 0, enemies: [
      e("trooper", 1600, 2450, "guard", 380), e("shotgun", 2000, 2400, "guard", 340), e("turret", 1560, 2280), e("turret", 2040, 2280),
      e("repairer", 1800, 2300, "guard", 300)
    ] },
    { zone: { x: 1800, y: 2250, r: 260 }, checkpoint: p(1800, 2450), from: CAST.gorn, text: "ПОСТОРОННИЕ В ЗАЛЕ ЯДРА. ЗАПУСК ЛИНИЙ.", enemies: [
      { type: "gorn", x: 1800, y: 1000, mouths: gornMouths }
    ] },
    { zone: { x: 1800, y: 2250, r: 260 }, delay: 5, from: CAST.bor, text: "Заслонки закрыты — это броня. Бей машины с лент и жди, когда откроются", enemies: [] },
    { zone: { x: 1800, y: 2250, r: 260 }, delay: 14, from: CAST.gaika, text: "Ленты везут машины прямо к нему. Не стой на ленте — увезёт под огонь", enemies: [] }
  ]
};

// --- Мир 4: Рождество ---
// Ночь перед Рождеством в горном городке Звонец — на дороге к заводу. «Кронверк» погасил огни и растащил
// подарки. Всё как в «Зиме» (снег, лёд, сугробы), но ночью: видно то, что освещено — фары отряда, фонари
// вдоль дорог, окна домов, гирлянды и ёлки. Враги тоже видят недалеко (NIGHT_SIGHT в ai.js).
// Новое: снеговики-турели, цель «собрать подарки» (gather), босс — бронесани «Бубенец» на кольце.
const FESTIVE_THEME = { ...WINTER_THEME, festive: true, night: true };

// Праздничная карта: зимняя плюс фонари вдоль дорог (с гирляндами между ними), большие ёлки (bigTrees),
// снеговики и подарки у домов (только картинка).
function festiveMap(spec) {
  const bigTrees = spec.bigTrees || [];
  const map = winterMap({ ...spec, clear: [...(spec.clear || []), ...bigTrees.map((tree) => ({ x: tree.x, y: tree.y, r: tree.size }))] });
  map.theme = FESTIVE_THEME;
  for (const tree of bigTrees) {
    map.walls.push({ x: tree.x - tree.size / 2, y: tree.y - tree.size / 2, w: tree.size, h: tree.size, kind: "xmasTree" });
  }
  const random = makeRandom((spec.seed || 1) * 7 + 3);
  const solid = map.walls.filter((wall) => wall.kind !== "tree");
  const blocked = (x, y) => solid.some((wall) => x > wall.x - 24 && x < wall.x + wall.w + 24 && y > wall.y - 24 && y < wall.y + wall.h + 24) ||
    map.rivers.some((river) => distanceToPath(x, y, river.path) < river.width / 2 + 10);
  // Фонари по обе стороны дороги через одного; гирлянда — от фонаря к следующему, через дорогу
  const lamps = [];
  const garlands = [];
  map.roads.forEach((road, index) => {
    let previous = null;
    let side = index % 2 ? 1 : -1;
    let travelled = 120;
    for (let k = 1; k < road.path.length; k += 1) {
      const a = road.path[k - 1];
      const b = road.path[k];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      travelled += length;
      if (travelled < 230) continue;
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
      if (previous) garlands.push({ a: previous, b: lamp, seed: random() });
      previous = lamp;
    }
  });
  for (const extra of spec.garlands || []) garlands.push({ a: extra.a, b: extra.b, seed: random() });
  map.lamps = lamps;
  map.garlands = garlands;
  // Подарки у дверей домов и снеговики
  for (const house of spec.houses || []) {
    map.decor.push({ x: house.x + house.w / 2 + (random() - 0.5) * house.w * 0.6, y: house.y + house.h + 18, size: 14, kind: "gifts", tone: random() });
  }
  for (const man of spec.snowmen || []) map.decor.push({ x: man.x, y: man.y, size: 18, kind: "snowman", tone: random() });
  return map;
}

// Кольцо пути «Бубенца»: замкнутый эллипс из точек.
function ringTrack(cx, cy, rx, ry, count = 64) {
  const points = [];
  for (let index = 0; index < count; index += 1) {
    const angle = index * Math.PI * 2 / count;
    points.push(p(Math.round(cx + Math.cos(angle) * rx), Math.round(cy + Math.sin(angle) * ry)));
  }
  return points;
}

// 1. Сочельник: окраина → замёрзшая речка → Нижняя улица → площадь с большой ёлкой.
const christmasEve = {
  id: "xmas-1",
  title: "Сочельник",
  brief: "Проведи отряд через ночной Звонец: окраина, речка, Нижняя улица и площадь с большой ёлкой. Снеговики на улицах — это турели. В темноте видно только то, что освещено: держись фонарей.",
  story: [
    "Праздничная история в стороне от главной войны. Сочельник, отряд заезжает в горный городок Звонец — а город тёмен: «Кронверк» занял улицы и погасил все огни.",
    "У окраины отряд встречает фонарщик Тихон. «Пробьёмся к площади — зажгу ёлку, и люди выйдут из домов», — обещает он."
  ],
  storyAfter: "Ёлка на площади снова горит! Но к ярмарке уже стягиваются машины «Кронверка» — они хотят её свалить.",
  lives: 4,
  star3: { type: "time", value: 450 },
  map: festiveMap({
    id: "xmas-1", label: "Звонец", width: 4200, height: 2400, seed: 307, density: 0.4,
    clear: [
      { x: 250, y: 1250, r: 260 }, { x: 3300, y: 1200, r: 430 }, { x: 2100, y: 1200, r: 260 }, { x: 900, y: 300, r: 260 },
      { x: 3300, y: 300, r: 220 }
    ],
    roads: [
      { width: 150, path: [p(0, 1250), p(600, 1230), p(1150, 1200), p(1700, 1180), p(2300, 1200), p(2900, 1210), p(3300, 1200), p(4200, 1180)] },
      { width: 120, path: [p(3300, 1200), p(3300, 750), p(3300, 420)] },
      { width: 120, path: [p(3300, 1200), p(3250, 1800), p(3300, 2400)] },
      { width: 110, path: [p(600, 1230), p(700, 700), p(900, 330)] }
    ],
    rivers: [{ width: 120, path: [p(1250, 0), p(1180, 600), p(1220, 1200), p(1150, 1800), p(1250, 2400)] }],
    bigTrees: [{ x: 3300, y: 1200, size: 96 }],
    houses: [
      { x: 1650, y: 1010, w: 100, h: 70 }, { x: 1900, y: 1000, w: 90, h: 80 }, { x: 2200, y: 1015, w: 100, h: 70 }, { x: 2480, y: 1005, w: 90, h: 75 },
      { x: 1700, y: 1330, w: 100, h: 70 }, { x: 1980, y: 1340, w: 90, h: 75 }, { x: 2300, y: 1330, w: 100, h: 70 }, { x: 2560, y: 1335, w: 90, h: 70 },
      { x: 2950, y: 850, w: 110, h: 80 }, { x: 3600, y: 850, w: 110, h: 80 }, { x: 2950, y: 1480, w: 110, h: 80 }, { x: 3620, y: 1500, w: 100, h: 80 },
      { x: 3235, y: 220, w: 130, h: 110 }, { x: 790, y: 170, w: 100, h: 70 }, { x: 1010, y: 330, w: 90, h: 70 }
    ],
    covers: [
      { x: 900, y: 1120, w: 60, h: 24 }, { x: 980, y: 1320, w: 24, h: 60 }, { x: 1850, y: 1250, w: 24, h: 60 }, { x: 2150, y: 1120, w: 60, h: 24 },
      { x: 2750, y: 1150, w: 24, h: 60 }, { x: 3050, y: 1300, w: 60, h: 24 }, { x: 3550, y: 1100, w: 60, h: 24 }
    ],
    drifts: [
      { x: 700, y: 1900, rx: 360, ry: 200 }, { x: 2000, y: 2000, rx: 420, ry: 220 }, { x: 2200, y: 420, rx: 380, ry: 200 },
      { x: 3900, y: 2000, rx: 260, ry: 220 }, { x: 3900, y: 400, rx: 260, ry: 200 }
    ],
    ice: [{ x: 2700, y: 1800, rx: 200, ry: 120 }],
    snowmen: [{ x: 450, y: 1450 }, { x: 2050, y: 1470 }, { x: 3050, y: 1050 }, { x: 3550, y: 1390 }],
    pickups: [p(1150, 1200), p(2100, 1200), p(3300, 1500), p(3300, 700)]
  }),
  start: p(250, 1250),
  respawn: [p(250, 1250)],
  allies: [{ x: 300, y: 1400, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: "Миссия: очисти Звонец от машин «Кронверка»" },
    { at: 5, from: CAST.tikhon, text: "Темно, хоть глаз выколи. Фары не гаси и держись фонарей — в темноте враг тебя тоже не видит" },
    { at: 18, from: CAST.gaika, text: "Снеговики на улицах — переделанные турели. Не подъезжай вплотную: у них дробь" }
  ],
  waves: [
    { at: 0, enemies: [e("scout", 900, 1150, "guard", 420), e("trooper", 950, 1300, "guard", 420), e("snowman", 1000, 1020)] },
    { zone: { x: 1000, y: 1220, r: 240 }, from: CAST.tikhon, text: "Над речкой жужжит — дроны!", enemies: [e("drone", 1100, 300), e("drone", 1300, 350)] },
    { at: 0, enemies: [
      e("trooper", 1800, 1180, "guard", 420), e("shotgun", 2100, 1120, "guard", 300), e("snowman", 2200, 1450), e("torcher", 2400, 1250, "guard", 360),
      e("tesla", 2550, 1180, "guard", 420)
    ] },
    { zone: { x: 1550, y: 1200, r: 240 }, checkpoint: p(1300, 1220), from: CAST.bor, text: "Нижняя улица. Под окнами светло — там тебя видно", enemies: [] },
    { at: 0, enemies: [
      e("snowman", 3000, 1200), e("snowman", 3600, 1200), e("heavy", 3300, 950, "guard", 420), e("mortar", 3300, 520, "guard", 420),
      e("trooper", 3500, 1320, "guard", 420), e("sniperIce", 3750, 1000, "guard", 620)
    ] },
    { zone: { x: 2800, y: 1200, r: 240 }, checkpoint: p(2500, 1200), from: CAST.tikhon, text: "Площадь! Ёлку не задень — после боя зажжём", enemies: [] },
    { afterClear: true, delay: 2, from: CAST.bor, text: "С восточной дороги последние! И дроны с ними", enemies: [
      e("heavy", 4100, 1100, "hunt"), e("scout", 4100, 1300, "hunt"), e("drone", 4100, 400), e("drone", 4100, 2000)
    ] }
  ]
};

// 2. Ярмарка: удержать большую ёлку на площади 3 минуты. Враги идут по четырём улицам.
const fair = {
  id: "xmas-2",
  title: "Ярмарка",
  brief: "Удержи большую ёлку на ярмарочной площади 3 минуты. Машины «Кронверка» идут по четырём улицам, чтобы её свалить. Ночью видно недалеко — слушай рацию.",
  story: [
    "На площади зажглась ёлка, и Звонец ожил: открылась ярмарка, захлопали двери, кто-то заиграл на гармони.",
    "«Кронверку» это не по нраву. Гайка перехватила приказ: свалить ёлку и разогнать ярмарку. Тихон остаётся у ёлки с огнемётом — «пусть только сунутся»."
  ],
  storyAfter: "Ёлка устояла. Но пока мы держали площадь, машины вынесли из домов все подарки — мешки разбросаны по всему городу.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Ёлка цела больше чем наполовину" },
  map: festiveMap({
    id: "xmas-2", label: "Ярмарочная площадь", width: 3400, height: 2800, seed: 311, density: 0.42,
    clear: [{ x: 1700, y: 1400, r: 500 }, { x: 300, y: 300, r: 220 }, { x: 3000, y: 450, r: 240 }, { x: 3000, y: 2400, r: 220 }],
    roads: [
      { width: 120, path: [p(1700, 0), p(1680, 700), p(1700, 1250)] },
      { width: 120, path: [p(1700, 2800), p(1720, 2100), p(1700, 1550)] },
      { width: 120, path: [p(0, 1450), p(800, 1400), p(1550, 1400)] },
      { width: 120, path: [p(3400, 1350), p(2600, 1400), p(1850, 1400)] }
    ],
    rivers: [{ width: 110, path: [p(600, 0), p(650, 1400), p(550, 2800)] }],
    houses: [
      { x: 1380, y: 1130, w: 70, h: 50 }, { x: 1960, y: 1130, w: 70, h: 50 }, { x: 1330, y: 1610, w: 70, h: 50 }, { x: 1990, y: 1620, w: 70, h: 50 },
      { x: 1250, y: 700, w: 100, h: 70 }, { x: 2150, y: 700, w: 100, h: 70 }, { x: 1200, y: 2100, w: 100, h: 70 }, { x: 2200, y: 2100, w: 100, h: 70 },
      { x: 2700, y: 1100, w: 90, h: 70 }, { x: 2750, y: 1650, w: 90, h: 70 }, { x: 850, y: 1150, w: 90, h: 70 }, { x: 850, y: 1700, w: 90, h: 70 }
    ],
    covers: [
      { x: 1500, y: 1250, w: 60, h: 24 }, { x: 1850, y: 1250, w: 60, h: 24 }, { x: 1500, y: 1560, w: 60, h: 24 }, { x: 1850, y: 1560, w: 60, h: 24 },
      { x: 1420, y: 1400, w: 24, h: 60 }, { x: 1960, y: 1380, w: 24, h: 60 }
    ],
    drifts: [
      { x: 400, y: 2300, rx: 300, ry: 220 }, { x: 2900, y: 2200, rx: 340, ry: 220 }, { x: 2700, y: 400, rx: 300, ry: 200 }, { x: 1100, y: 400, rx: 280, ry: 180 }
    ],
    snowmen: [{ x: 1580, y: 1170 }, { x: 1820, y: 1650 }, { x: 2350, y: 1500 }],
    pickups: [p(1700, 900), p(1700, 1900), p(1100, 1400), p(2300, 1400)]
  }),
  start: p(1700, 1650),
  respawn: [p(1700, 1650)],
  allies: [{ x: 1580, y: 1560, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: {
    type: "defend", duration: 180, victory: "Ярмарка спасена!", lost: "Ёлка уничтожена — праздник сорван",
    depot: { x: 1700, y: 1400, w: 100, h: 100, health: 60, label: "Ёлка", style: "xmasTree" }
  },
  messages: [
    { at: 0.6, text: "Миссия: удержи ёлку на площади 3 минуты" },
    { at: 5, from: CAST.tikhon, text: "Встаём у ёлки. Пусть подъезжают на свет — тут мы их и встретим" },
    { at: 40, from: CAST.gaika, text: "Дроны охотятся за танками, не за ёлкой. Сбивай их подальше от площади" },
    { at: 150, from: CAST.bor, text: "Полминуты! Держитесь!" }
  ],
  waves: [
    { at: 8, every: 40, limit: 6, from: CAST.tikhon, text: "С севера идут!", enemies: [e("scout", 1700, 150, "siege"), e("trooper", 1650, 260, "siege")] },
    { at: 18, every: 32, limit: 6, enemies: [e("trooper", 3250, 1350, "siege"), e("torcher", 3150, 1420, "siege")] },
    { at: 28, every: 34, limit: 5, enemies: [e("shotgun", 1700, 2650, "siege"), e("scout", 1760, 2550, "siege")] },
    { at: 40, every: 34, limit: 5, enemies: [e("trooper", 150, 1450, "siege"), e("ricochet", 250, 1380, "siege")] },
    { at: 60, every: 45, limit: 3, text: "Дроны над крышами!", enemies: [e("drone", 300, 300), e("drone", 3100, 300), e("drone", 3100, 2500)] },
    { at: 90, every: 50, limit: 2, from: CAST.bor, text: "Громилы с севера и юга!", enemies: [e("heavy", 1700, 100, "siege"), e("heavy", 1700, 2700, "siege")] },
    { at: 120, text: "Мортирщики на крышах!", enemies: [e("mortar", 1250, 600, "siege"), e("mortar", 2200, 2250, "siege")] }
  ]
};

// 3. Украденные подарки: собрать 8 мешков по дворам города. Каждый мешок — тревога у «Кронверка».
const stolenGifts = {
  id: "xmas-3",
  title: "Украденные подарки",
  brief: "Собери 8 мешков с подарками по дворам Звонца — они отмечены звёздами. Мешки сторожат, а за каждым взятым мешком «Кронверк» шлёт погоню.",
  story: [
    "Пока отряд держал ярмарку, машины «Кронверка» обошли дома и вынесли все подарки. Мешки бросили по дворам — видно, везли на завод, да не успели.",
    "Тихон знает каждый двор: «Соберём всё до рассвета — и у каждого дома будет Рождество»."
  ],
  storyAfter: "Все подарки собраны! Тихон грузит их на сани: до хутора Ольховка за лесом — по ночной дороге, а там своих ждут дети.",
  lives: 4,
  star3: { type: "time", value: 480 },
  map: festiveMap({
    id: "xmas-3", label: "Дворы Звонца", width: 4000, height: 3000, seed: 317, density: 0.36,
    clear: [
      { x: 2000, y: 2800, r: 240 }, { x: 2000, y: 1500, r: 320 }, { x: 3400, y: 400, r: 220 }, { x: 300, y: 300, r: 220 }, { x: 3700, y: 2750, r: 220 }
    ],
    roads: [
      { width: 130, path: [p(2000, 3000), p(2050, 2200), p(2000, 1500), p(1950, 800), p(2000, 0)] },
      { width: 130, path: [p(0, 1500), p(900, 1480), p(2000, 1500), p(3000, 1520), p(4000, 1500)] },
      { width: 110, path: [p(2050, 2300), p(1200, 2420), p(500, 2150)] },
      { width: 110, path: [p(1950, 700), p(3000, 620), p(3500, 1000)] }
    ],
    bigTrees: [{ x: 2000, y: 1500, size: 90 }],
    houses: [
      { x: 900, y: 800, w: 100, h: 70 }, { x: 1200, y: 1050, w: 90, h: 70 }, { x: 700, y: 1100, w: 90, h: 70 },
      { x: 2750, y: 900, w: 100, h: 70 }, { x: 3100, y: 1150, w: 90, h: 70 }, { x: 3330, y: 1080, w: 100, h: 70 },
      { x: 800, y: 1850, w: 100, h: 70 }, { x: 1200, y: 2000, w: 90, h: 70 },
      { x: 2750, y: 2050, w: 100, h: 70 }, { x: 3250, y: 2150, w: 90, h: 70 }, { x: 2900, y: 2450, w: 90, h: 70 },
      { x: 3320, y: 260, w: 120, h: 90 }
    ],
    covers: [
      { x: 1100, y: 1350, w: 60, h: 24 }, { x: 2600, y: 1350, w: 60, h: 24 }, { x: 2150, y: 2000, w: 24, h: 60 }, { x: 1800, y: 1000, w: 24, h: 60 },
      { x: 3000, y: 1750, w: 60, h: 24 }, { x: 900, y: 2200, w: 60, h: 24 }
    ],
    drifts: [
      { x: 500, y: 2700, rx: 320, ry: 200 }, { x: 3500, y: 1900, rx: 280, ry: 200 }, { x: 1400, y: 400, rx: 360, ry: 200 }, { x: 2600, y: 2700, rx: 300, ry: 180 }
    ],
    ice: [{ x: 1300, y: 1700, rx: 160, ry: 100 }],
    snowmen: [{ x: 1000, y: 1000 }, { x: 2900, y: 1100 }, { x: 1000, y: 2050 }, { x: 3050, y: 2300 }],
    pickups: [p(2000, 1250), p(900, 1480), p(3000, 1520), p(2050, 2300)]
  }),
  start: p(2000, 2800),
  respawn: [p(2000, 2750)],
  allies: [{ x: 2100, y: 2850, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: {
    type: "gather", label: "Мешки", item: "giftSack", victory: "Все подарки собраны!",
    items: [p(600, 700), p(1350, 1250), p(3000, 700), p(3550, 1250), p(600, 2300), p(1350, 2250), p(3100, 1900), p(3500, 2600)]
  },
  messages: [
    { at: 0.6, text: "Миссия: собери 8 мешков с подарками" },
    { at: 5, from: CAST.tikhon, text: "Звёзды у края экрана — это мешки. Начни с ближних дворов" },
    { at: 20, from: CAST.gaika, text: "Как возьмёшь мешок — «Кронверк» поднимет тревогу. Не стой на месте" }
  ],
  waves: [
    { at: 0, enemies: [
      e("trooper", 700, 800, "guard", 400), e("snowman", 1450, 1150), e("trooper", 3100, 700, "guard", 400), e("shotgun", 3450, 1300, "guard", 320),
      e("scout", 700, 2250, "guard", 400), e("snowman", 1250, 2150), e("tesla", 3050, 1950, "guard", 420), e("heavy", 3450, 2550, "guard", 420),
      e("snowman", 2900, 1650), e("trooper", 1250, 1500, "guard", 420)
    ] },
    { on: "gift:2", from: CAST.gaika, text: "Тревога! Погоня с севера", enemies: [e("scout", 2000, 150, "hunt"), e("torcher", 1950, 250, "hunt")] },
    { on: "gift:4", text: "Дроны ищут вора!", enemies: [e("drone", 300, 300), e("drone", 3700, 300), e("drone", 3700, 2700)] },
    { on: "gift:5", from: CAST.bor, text: "Громила вышел на главную улицу!", enemies: [e("heavy", 3900, 1500, "hunt"), e("trooper", 3850, 1400, "hunt")] },
    { on: "gift:7", from: CAST.tikhon, text: "Последний мешок! Они бросили на нас всё", enemies: [
      e("heavy", 100, 1500, "hunt"), e("ricochet", 150, 1400, "hunt"), e("mortar", 2000, 300, "guard", 600), e("drone", 2000, 100)
    ] },
    { at: 50, every: 50, limit: 4, text: "Патруль дронов!", enemies: [e("drone", 2000, 100), e("drone", 3900, 1500)] }
  ]
};

// 4. Санный путь: сани с подарками через ночной лес к хутору Ольховка. Фонари — по всей дороге.
const sleighRoute = [p(200, 1300), p(800, 1250), p(1300, 1000), p(1900, 950), p(2400, 1250), p(2900, 1500), p(3400, 1400), p(3900, 1250), p(4250, 1200)];
const sleighPath = {
  id: "xmas-4",
  title: "Санный путь",
  brief: "Проведи сани с подарками через ночной лес к хутору Ольховка. Сани едут, только когда ты рядом, и стоят, если рядом враги. Через речку — по льду.",
  story: [
    "Мешки на санях, а до Ольховки — час по лесной дороге. Тихон зажёг фонари вдоль всей дороги, но в лесу между ними темно.",
    "Гайка: «Сани лёгкие, долго огня не выдержат. В лесу засады — на каждом повороте»."
  ],
  storyAfter: "Сани в Ольховке, дети уже разворачивают подарки. Старый пасечник показал Тихону: на холмах «Кронверк» погасил три сигнальные звезды — по ним путники находят дорогу через горы.",
  lives: 4,
  star3: { type: "health", value: 0.5, label: "Сани целы больше чем наполовину" },
  map: festiveMap({
    id: "xmas-4", label: "Лесная дорога", width: 4400, height: 2600, seed: 331, density: 0.5,
    clear: [{ x: 200, y: 1300, r: 260 }, { x: 4150, y: 1250, r: 300 }, { x: 900, y: 400, r: 220 }, { x: 3400, y: 2250, r: 240 }, { x: 1500, y: 2100, r: 200 }],
    roads: [
      { width: 140, path: sleighRoute },
      { width: 110, path: [p(1900, 950), p(1800, 300), p(2000, 0)] },
      { width: 110, path: [p(2900, 1500), p(3000, 2200), p(3100, 2600)] }
    ],
    rivers: [{ width: 120, path: [p(2100, 0), p(2200, 1100), p(2150, 2600)] }],
    bigTrees: [{ x: 4000, y: 1650, size: 80 }],
    houses: [
      { x: 4000, y: 1000, w: 100, h: 70 }, { x: 4150, y: 1380, w: 100, h: 70 }, { x: 3780, y: 1430, w: 90, h: 70 },
      { x: 300, y: 1080, w: 90, h: 70 }, { x: 250, y: 1500, w: 90, h: 70 }
    ],
    covers: [
      { x: 1250, y: 1150, w: 60, h: 24 }, { x: 1950, y: 1100, w: 24, h: 60 }, { x: 2600, y: 1250, w: 60, h: 24 }, { x: 3300, y: 1550, w: 60, h: 24 },
      { x: 3700, y: 1150, w: 24, h: 60 }
    ],
    drifts: [
      { x: 700, y: 2000, rx: 380, ry: 240 }, { x: 1600, y: 500, rx: 320, ry: 200 }, { x: 2800, y: 600, rx: 360, ry: 220 },
      { x: 3600, y: 600, rx: 300, ry: 200 }, { x: 2600, y: 2100, rx: 260, ry: 200 }
    ],
    snowmen: [{ x: 450, y: 1250 }, { x: 4200, y: 950 }],
    pickups: [p(1300, 1000), p(2400, 1250), p(3400, 1400), p(1800, 300)]
  }),
  start: p(330, 1350),
  respawn: [p(330, 1350)],
  allies: [{ x: 420, y: 1450, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: { type: "escort", route: sleighRoute, truck: { health: 60, speed: 68, label: "Сани" }, nearDistance: 340, victory: "Сани в Ольховке!", lost: "Сани разбиты — подарки не доехали" },
  messages: [
    { at: 0.6, text: "Миссия: проведи сани с подарками до Ольховки" },
    { at: 4.5, from: CAST.tikhon, text: "Трогай! Держись рядом с санями, в темноте не отставай" },
    { at: 16, from: CAST.gaika, text: "На речке лёд: тормози заранее, сани ждать не будут" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 900, 1150, "guard", 420), e("snowman", 1050, 1400)] },
    { on: "route:2", text: "Засада у поворота!", enemies: [e("shotgun", 1350, 800, "siege"), e("scout", 1500, 1200, "siege"), e("mortar", 1200, 600, "guard", 500)] },
    { on: "route:3", from: CAST.tikhon, text: "Дроны над лесом!", enemies: [e("drone", 1900, 200), e("drone", 2050, 250), e("drone", 1700, 2300)] },
    { on: "route:4", text: "С того берега бьют!", enemies: [e("sniperIce", 2600, 900, "guard", 650), e("torcher", 2500, 1700, "siege"), e("trooper", 2700, 1650, "siege")] },
    { on: "route:5", from: CAST.bor, text: "Мортирщик в лесу и громила на дороге!", enemies: [
      e("mortar", 3000, 2100, "guard", 500), e("heavy", 3200, 1550, "siege"), e("snowman", 3150, 1250)
    ] },
    { on: "route:6", text: "Ещё дроны!", enemies: [e("drone", 3400, 300), e("drone", 3550, 350), e("drone", 3500, 2500)] },
    { on: "route:7", from: CAST.tikhon, text: "У хутора заслон! Прорывайтесь!", enemies: [
      e("heavy", 4050, 1200, "siege"), e("tesla", 4150, 1100, "siege"), e("mortar", 4250, 800, "guard", 450), e("scout", 3900, 1900, "hunt")
    ] }
  ]
};

// 5. Звёзды на холмах: зажечь три сигнальные звезды (захват точек A, B, C).
const hillStars = {
  id: "xmas-5",
  title: "Звёзды на холмах",
  brief: "Отбей у «Кронверка» три холма с сигнальными звёздами — A, B и C. Победа, когда все три твои одновременно. Звёзды горят — их видно издалека.",
  story: [
    "По трём звёздам на холмах путники находят дорогу через горы. «Кронверк» погасил их — чтобы никто не дошёл до завода незамеченным.",
    "Тихон: «Отобьём холмы — я зажгу звёзды. И нам дорогу покажут, и тем, кто пойдёт следом». С отрядом снова Ёж."
  ],
  storyAfter: "Три звезды горят над Звонцом. С холма видно площадь: по кольцу вокруг ёлки гремит бронесани «Бубенец» — последняя машина «Кронверка» в городе.",
  lives: 4,
  star3: { type: "time", value: 450 },
  map: festiveMap({
    id: "xmas-5", label: "Холмы Звонца", width: 3800, height: 3000, seed: 337, density: 0.46,
    clear: [
      { x: 800, y: 800, r: 300 }, { x: 1900, y: 2300, r: 300 }, { x: 3000, y: 800, r: 300 }, { x: 1900, y: 2850, r: 220 },
      { x: 1900, y: 1300, r: 260 }, { x: 300, y: 2600, r: 220 }, { x: 3500, y: 2500, r: 240 }
    ],
    roads: [
      { width: 130, path: [p(1900, 3000), p(1900, 2300), p(1900, 1300), p(1900, 0)] },
      { width: 120, path: [p(1900, 1300), p(1300, 1000), p(800, 800)] },
      { width: 120, path: [p(1900, 1300), p(2500, 1000), p(3000, 800)] }
    ],
    rivers: [{ width: 110, path: [p(0, 1700), p(900, 1800), p(1900, 1750), p(2900, 1850), p(3800, 1700)] }],
    bigTrees: [{ x: 1900, y: 1300, size: 80 }],
    houses: [{ x: 650, y: 600, w: 90, h: 70 }, { x: 3100, y: 600, w: 90, h: 70 }, { x: 2050, y: 2450, w: 90, h: 70 }, { x: 2150, y: 1500, w: 80, h: 60 }],
    covers: [
      { x: 900, y: 950, w: 60, h: 24 }, { x: 700, y: 700, w: 24, h: 60 }, { x: 2900, y: 950, w: 60, h: 24 }, { x: 3100, y: 750, w: 24, h: 60 },
      { x: 1800, y: 2200, w: 60, h: 24 }, { x: 2000, y: 2300, w: 24, h: 60 }
    ],
    drifts: [
      { x: 900, y: 2400, rx: 380, ry: 240 }, { x: 2900, y: 2400, rx: 380, ry: 240 }, { x: 1900, y: 400, rx: 300, ry: 180 },
      { x: 400, y: 1300, rx: 260, ry: 200 }, { x: 3400, y: 1300, rx: 260, ry: 200 }
    ],
    snowmen: [{ x: 1500, y: 2700 }, { x: 2300, y: 2700 }],
    pickups: [p(1900, 1500), p(1300, 1000), p(2500, 1000), p(1900, 2600)],
    points: [{ id: "A", x: 800, y: 800 }, { id: "B", x: 1900, y: 2300 }, { id: "C", x: 3000, y: 800 }]
  }),
  start: p(1900, 2850),
  respawn: [p(1900, 2850)],
  allies: [
    { x: 1800, y: 2900, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon },
    { x: 2000, y: 2900, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh }
  ],
  objective: { type: "points", owner: 1, victory: "Все три звезды горят!" },
  messages: [
    { at: 0.6, text: "Миссия: отбей три холма со звёздами" },
    { at: 5, from: CAST.tikhon, text: "Холм B прямо по дороге. Потом A и C — за речкой, лёд выдержит" },
    { at: 30, from: CAST.ezh, text: "Снеговики на холмах — разбирай их из миномёта, я помогу" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1850, 2250, "points"), e("snowman", 2050, 2150), e("scout", 1950, 2400, "points")] },
    { at: 0, enemies: [e("snowman", 700, 950), e("snowman", 950, 700), e("heavy", 800, 800, "points"), e("trooper", 900, 900, "points")] },
    { at: 0, enemies: [e("snowman", 2850, 700), e("snowman", 3150, 950), e("tesla", 3000, 800, "points"), e("shotgun", 2950, 900, "points")] },
    { at: 45, every: 40, limit: 5, enemies: [e("trooper", 1900, 100, "points"), e("scout", 1950, 200, "points")] },
    { at: 70, every: 50, limit: 3, text: "Дроны над холмами!", enemies: [e("drone", 100, 100), e("drone", 3700, 100)] },
    { at: 100, every: 60, limit: 2, from: CAST.bor, text: "Тяжёлые с севера!", enemies: [e("heavy", 1900, 100, "points"), e("mortar", 1800, 300, "points")] }
  ]
};

// 6. «Бубенец»: бронесани-паровоз гремит по кольцу вокруг ёлки на площади.
const bellTrack = ringTrack(1700, 1250, 820, 500);
const bubenets = {
  id: "xmas-6",
  title: "Бубенец",
  brief: "Бронесани «Бубенец» мчатся по кольцу вокруг ёлки. Пока целы вагоны — паровоз под бронёй: сначала разбей вагоны. Салют бьёт по красным кругам, мины-подарки ложатся на путь, а после гудка сани разгоняются — уходи с рельсов.",
  story: [
    "«Бубенец» — бронированный санный поезд «Кронверка». Он возил по горам руду и приказы, а теперь гремит по кольцу вокруг ёлки на главной площади Звонца.",
    "Гайка: «Паровоз крепкий, но его броня держится на вагонах. Разбей вагоны — и он голый». Тихон: «Только под колёса не лезь — сани не тормозят»."
  ],
  storyAfter: "«Бубенец» остановился у ёлки, колокольчик звякнул в последний раз. Звонец празднует Рождество. Тихон дарит отряду колокольчик «Бубенца» на память — и отряд возвращается на главную дорогу войны.",
  lives: 3,
  boss: true,
  star3: { type: "time", value: 420 },
  map: festiveMap({
    id: "xmas-6", label: "Площадь Звонца", width: 3400, height: 2800, seed: 347, density: 0.34,
    clear: [{ x: 1700, y: 1250, r: 1000 }, { x: 1700, y: 2550, r: 260 }, { x: 300, y: 300, r: 220 }, { x: 3150, y: 2450, r: 220 }, { x: 3150, y: 400, r: 220 }],
    roads: [
      { width: 130, path: [...bellTrack, bellTrack[0]] },
      { width: 140, path: [p(1700, 2800), p(1700, 2200), p(1700, 1760)] }
    ],
    bigTrees: [{ x: 1700, y: 1250, size: 110 }],
    houses: [
      { x: 450, y: 450, w: 110, h: 80 }, { x: 2850, y: 450, w: 110, h: 80 }, { x: 450, y: 1950, w: 110, h: 80 }, { x: 2850, y: 1950, w: 110, h: 80 },
      { x: 1640, y: 380, w: 120, h: 80 }
    ],
    covers: [
      { x: 1300, y: 1100, w: 60, h: 24 }, { x: 2050, y: 1100, w: 60, h: 24 }, { x: 1450, y: 1450, w: 24, h: 60 }, { x: 1950, y: 1450, w: 24, h: 60 },
      { x: 600, y: 1250, w: 24, h: 60 }, { x: 2780, y: 1250, w: 24, h: 60 }, { x: 1200, y: 2050, w: 60, h: 24 }, { x: 2200, y: 2050, w: 60, h: 24 }
    ],
    drifts: [{ x: 500, y: 1250, rx: 260, ry: 380 }, { x: 2900, y: 1250, rx: 260, ry: 380 }],
    ice: [{ x: 1700, y: 1250, rx: 330, ry: 190 }],
    snowmen: [{ x: 1150, y: 2250 }, { x: 2250, y: 2250 }],
    pickups: [p(600, 1600), p(2800, 1600), p(1700, 2100), p(1700, 450)]
  }),
  start: p(1700, 2550),
  respawn: [p(1700, 2550)],
  allies: [{ x: 1580, y: 2600, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: { type: "boss", victory: "«Бубенец» остановлен! С Рождеством!" },
  messages: [
    { at: 0.6, text: "Миссия: останови бронесани «Бубенец»" },
    { at: 5, from: CAST.tikhon, text: "Слышишь колокольчик? Это он. Выезжай на площадь, но не на рельсы" }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1600, 2150, "guard", 400), e("scout", 1800, 2100, "guard", 400), e("snowman", 1500, 1950)] },
    { zone: { x: 1700, y: 2100, r: 260 }, checkpoint: p(1700, 2250), from: CAST.gaika, text: "Площадь рядом. Сначала вагоны — потом паровоз!", enemies: [] },
    { zone: { x: 1700, y: 1950, r: 320 }, text: "«Бубенец» выехал на кольцо!", enemies: [{ type: "sleigh", x: 1700, y: 750, track: bellTrack }] }
  ]
};

// --- Доп. задания (см. js/sidequests.js) ---
// По два на миссию, в пустых углах карты. Подсказка (hint) приходит по рации в нужную секунду,
// а если подъехать ближе 650 px — задание откроется само.
const SIDE_QUESTS = {
  "forest-1": [
    { id: "sych", type: "rescue", title: "Спасти Сыча", done: "Сыч снова на ходу", x: 900, y: 2000,
      name: "Сыч", hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: "Наш разведчик Сыч подбит в лесу к югу от дороги. Доберись до него — заведём мотор" },
      guards: [e("scout", 1060, 1900), e("trooper", 1100, 2100)] },
    { id: "cache", type: "cache", title: "Тайник лесника", done: "Тайник лесника найден", x: 3300, y: 450, reward: "life",
      hint: { at: 70, from: CAST.bor, text: "Лесник прятал припасы к северу от заставы. Найдёшь — будет запасной танк" },
      guards: [e("trooper", 3180, 540), e("shotgun", 3420, 560)] }
  ],
  "forest-2": [
    { id: "crates", type: "collect", title: "Собрать 3 ящика патронов", done: "Все ящики собраны", item: "crate", itemLabel: "Ящики",
      x: 800, y: 700, items: [p(800, 700), p(2600, 650), p(2500, 2300)], reward: "heal",
      hint: { at: 10, from: CAST.gaika, text: "Обоз растерял по лесу три ящика патронов. Соберёшь — подлатаю и склад, и тебя" } },
    { id: "ace", type: "ace", title: "Сбить аса «Пила»", done: "Ас «Пила» сбит", x: 2650, y: 1950,
      base: "shotgun", name: "Ас «Пила»", health: 16, reward: "droneGunner",
      hint: { at: 40, from: CAST.bor, text: "К юго-востоку от склада бродит ас «Пила». Свалишь его — получишь запасной танк" } }
  ],
  "forest-3": [
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 800, y: 800, reward: "damage",
      hint: { at: 25, from: CAST.gaika, text: "На северо-западе вышка «Кронверка», по ней они наводят засады. Взорви — дам тебе усиленные снаряды" },
      guards: [e("trooper", 680, 920), e("sniper", 960, 700), e("trooper", 940, 930)] },
    { id: "cache", type: "cache", title: "Брошенный склад", done: "Склад найден", x: 3700, y: 2300, reward: "life",
      hint: { at: 70, from: CAST.bor, text: "На юго-востоке брошенный армейский склад. Там ещё стоит запасной танк" },
      guards: [e("mortar", 3560, 2180), e("trooper", 3820, 2220)] }
  ],
  "forest-4": [
    { id: "barrels", type: "collect", title: "Собрать 3 бочки топлива", done: "Топливо собрано", item: "barrel", itemLabel: "Бочки",
      x: 500, y: 1300, items: [p(500, 1300), p(2400, 2700), p(3300, 1700)], reward: "heal",
      hint: { at: 15, from: CAST.gaika, text: "По лесу раскиданы бочки с топливом — три штуки. Привезёшь — починю весь отряд" } },
    { id: "ace", type: "ace", title: "Сбить аса «Шершень»", done: "Ас «Шершень» сбит", x: 2300, y: 300,
      base: "ricochet", name: "Ас «Шершень»", health: 14, reward: "droneGunner",
      hint: { at: 50, from: CAST.ezh, text: "На севере, за рекой, засел ас «Шершень». Его рикошеты бьют из-за деревьев — осторожно" } }
  ],
  "forest-5": [
    { id: "filin", type: "rescue", title: "Спасти Филина", done: "Филин с нами", x: 600, y: 900,
      name: "Филин", hull: "heavy", weapon: "mortar", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: "Филин подбит на северо-западе, у реки. Доедешь — он поедет с тобой к крепости" },
      guards: [e("scout", 720, 790), e("shotgun", 480, 1020)] },
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 2900, y: 2500, reward: "droneInterceptor",
      hint: { at: 60, from: CAST.bor, text: "На юго-востоке вышка связи крепости. Взорви её — Гайка зарядит тебе усиленные снаряды" },
      guards: [e("trooper", 2780, 2400), e("heavy", 3020, 2620), e("sniper", 3100, 2400)] }
  ],
  "forest-6": [
    { id: "cache", type: "cache", title: "Склад снарядов", done: "Склад снарядов найден", x: 600, y: 500, reward: "life",
      hint: { at: 15, from: CAST.gaika, text: "На северо-западе старый склад снарядов. Там и запасной танк найдётся" },
      guards: [e("trooper", 480, 600), e("trooper", 720, 620)] },
    { id: "kedr", type: "rescue", title: "Спасти Кедра", done: "Кедр с нами", x: 2500, y: 2200,
      name: "Кедр", hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 35, from: CAST.bor, text: "Кедр подбит на юго-востоке, его стерегут. Вытащишь — вдвоём с Дредноутом будет проще" },
      guards: [e("scout", 2380, 2100), e("torcher", 2620, 2080)] }
  ],
  "desert-1": [
    { id: "water", type: "collect", title: "Собрать 3 канистры воды", done: "Вода собрана", item: "canister", itemLabel: "Канистры",
      x: 450, y: 1950, items: [p(450, 1950), p(2350, 2050), p(2250, 450)], reward: "heal",
      hint: { at: 15, from: CAST.gaika, text: "В песках разбросаны канистры с водой — три штуки. Без воды моторы перегреются: собери, и я всех подлатаю" } },
    { id: "ace", type: "ace", title: "Сбить аса «Скорпион»", done: "Ас «Скорпион» сбит", x: 3800, y: 2050,
      base: "shotgun", name: "Ас «Скорпион»", health: 16, reward: "droneGunner",
      hint: { at: 60, from: CAST.bor, text: "На юго-востоке, за скалами, ас «Скорпион». Близко не подпускай — у него дробовик" } }
  ],
  "desert-2": [
    { id: "varan", type: "rescue", title: "Спасти Варана", done: "Варан с нами", x: 2350, y: 2400,
      name: "Варан", hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: "Варан застрял на юге, под большой скалой. Доберись до него — поможет ловить рудовозы" },
      guards: [e("scout", 2220, 2320), e("shotgun", 2480, 2330)] },
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 4000, y: 900, reward: "droneScout",
      hint: { at: 45, from: CAST.bor, text: "На северо-востоке вышка, по ней рудовозы держат связь. Взорви — получишь усиленные снаряды" },
      guards: [e("trooper", 3880, 1000), e("sniper", 4120, 800)] }
  ],
  "desert-3": [
    { id: "cache", type: "cache", title: "Тайник Сойки", done: "Тайник Сойки найден", x: 3000, y: 1000, reward: "life",
      hint: { at: 25, from: CAST.soyka, text: "Мой тайник — на северо-востоке, у скалы. Там запасной танк, бери" },
      guards: [e("trooper", 2880, 1080), e("trooper", 3120, 1080)] },
    { id: "parts", type: "collect", title: "Собрать 3 детали для насоса", done: "Детали для насоса собраны", item: "parts", itemLabel: "Детали",
      x: 450, y: 1100, items: [p(450, 1100), p(1150, 2650), p(3100, 2000)], reward: "heal",
      hint: { at: 50, from: CAST.gaika, text: "Насосу нужны запчасти: три детали лежат по оазису. Соберёшь — подлатаю насос и вас" } }
  ],
  "desert-4": [
    { id: "tushkan", type: "rescue", title: "Спасти Тушкана", done: "Тушкан с нами", x: 700, y: 500,
      name: "Тушкан", hull: "medium", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: "Тушкан подбит на северо-западе, за скалой. Вытащи его — нам нужен каждый ствол" },
      guards: [e("scout", 820, 420), e("sniper", 600, 380)] },
    { id: "ace", type: "ace", title: "Сбить аса «Бархан»", done: "Ас «Бархан» сбит", x: 3500, y: 2100,
      base: "mortar", name: "Ас «Бархан»", health: 14, reward: "droneGunner",
      hint: { at: 55, from: CAST.strizh, text: "На юго-востоке, между скал, ас «Бархан» с миномётом. Уходи из красных кругов!" } }
  ],
  "desert-5": [
    { id: "cache", type: "cache", title: "Тайник в каньоне", done: "Тайник найден", x: 800, y: 500, reward: "life",
      hint: { at: 15, from: CAST.soyka, text: "Над первой скалой, на севере, лежит наш тайник. В нём запасной танк" },
      guards: [e("trooper", 680, 580), e("sniper", 940, 420)] },
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 3300, y: 2150, reward: "droneScout",
      hint: { at: 50, from: CAST.bor, text: "На юго-востоке, между скал, вышка «Кронверка». Взорви — получишь усиленные снаряды" },
      guards: [e("trooper", 3180, 2060), e("heavy", 3420, 2250)] }
  ],
  "desert-6": [
    { id: "fenek", type: "rescue", title: "Спасти Фенека", done: "Фенек с нами", x: 450, y: 2300,
      name: "Фенек", hull: "heavy", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 15, from: CAST.soyka, text: "Фенек подбит на юго-западе, за скалой. Втроём к «Наковальне» идти веселее" },
      guards: [e("scout", 560, 2200), e("torcher", 340, 2180)] },
    { id: "cache", type: "cache", title: "Склад у каньона", done: "Склад найден", x: 2950, y: 2300, reward: "life",
      hint: { at: 30, from: CAST.gaika, text: "На юго-востоке склад, там запасной танк. Пригодится против форта" },
      guards: [e("trooper", 2840, 2200), e("shotgun", 3060, 2200)] }
  ],
  "winter-1": [
    { id: "pesets", type: "rescue", title: "Спасти Песца", done: "Песец выбрался из сугроба", x: 3000, y: 2050,
      name: "Песец", hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: "Разведчик Песец завяз в сугробе южнее седловины. Подъедешь — вытащим" },
      guards: [e("scout", 2880, 1950), e("trooper", 3120, 1950)] },
    { id: "cache", type: "cache", title: "Схрон полярников", done: "Схрон найден", x: 600, y: 700, reward: "life",
      hint: { at: 50, from: CAST.buryi, text: "На озерце к северу от развилки мой старый схрон. Там запасной танк. Лёд скользкий — не промахнись" },
      guards: [e("drone", 700, 600), e("drone", 500, 800)] }
  ],
  "winter-2": [
    { id: "barrels", type: "collect", title: "Собрать 3 упавшие бочки", done: "Бочки собраны", item: "barrel", itemLabel: "Бочки",
      x: 1700, y: 1800, items: [p(1700, 1800), p(2900, 1700), p(2300, 900)], reward: "heal",
      hint: { at: 12, from: CAST.buryi, text: "С тягача на льду слетели три бочки. Подбери — горючее и ремонт будут" } },
    { id: "ace", type: "ace", title: "Сбить аса «Пурга»", done: "Ас «Пурга» сбит", x: 1300, y: 2450,
      base: "tesla", name: "Ас «Пурга»", health: 16, reward: "droneGunner",
      hint: { at: 45, from: CAST.strizh, text: "На южном берегу ас «Пурга» с теслой. Не подходи к нему толпой" } }
  ],
  "winter-3": [
    { id: "cache", type: "cache", title: "Охотничий лабаз", done: "Лабаз найден", x: 260, y: 260, reward: "life",
      hint: { at: 20, from: CAST.buryi, text: "В северо-западном углу охотничий лабаз. Там запасной танк — если успеешь вернуться" } },
    { id: "morzh", type: "rescue", title: "Спасти Моржа", done: "Морж с нами", x: 3100, y: 2700,
      name: "Морж", hull: "heavy", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 60, from: CAST.ezh, text: "Морж застрял на юго-востоке! Вытащишь — ещё один ствол у избы" },
      guards: [e("scout", 3000, 2600), e("trooper", 3200, 2580)] }
  ],
  "winter-4": [
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 1300, y: 520, reward: "droneShield",
      hint: { at: 30, from: CAST.gaika, text: "На северо-западе вышка — по ней «Северянин» зовёт подмогу. Взорви — дам усиленные снаряды" },
      guards: [e("trooper", 1200, 620), e("sniperIce", 1420, 420)] },
    { id: "parts", type: "collect", title: "Собрать 3 детали снегохода", done: "Детали собраны", item: "parts", itemLabel: "Детали",
      x: 900, y: 1700, items: [p(900, 1700), p(3200, 1500), p(2900, 2300)], reward: "heal",
      hint: { at: 60, from: CAST.gaika, text: "По тракту раскиданы детали от разбитых снегоходов. Собери три — всех подлатаю" } }
  ],
  "winter-5": [
    { id: "belka", type: "rescue", title: "Спасти Белку", done: "Белка с нами", x: 3500, y: 2650,
      name: "Белка", hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: "Белка подбита в сугробах на юго-востоке. Вытащи её — пригодится у антенн" },
      guards: [e("scout", 3380, 2550), e("trooper", 3620, 2550)] },
    { id: "ace", type: "ace", title: "Сбить аса «Сугроб»", done: "Ас «Сугроб» сбит", x: 3500, y: 420,
      base: "heavy", name: "Ас «Сугроб»", health: 18, reward: "droneGunner",
      hint: { at: 70, from: CAST.bor, text: "На северо-востоке плато ас «Сугроб». Крепкий, со щитом — бей, когда щит погас" } }
  ],
  "winter-6": [
    { id: "cache", type: "cache", title: "Склад станции", done: "Склад найден", x: 500, y: 700, reward: "life",
      hint: { at: 12, from: CAST.gaika, text: "На северо-западе склад станции. Там запасной танк — пригодится против роя" },
      guards: [e("drone", 600, 600), e("drone", 400, 800)] },
    { id: "tyulen", type: "rescue", title: "Спасти Тюленя", done: "Тюлень с нами", x: 2900, y: 2150,
      name: "Тюлень", hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: "Тюлень подбит на юго-востоке, в сугробе. Вытащишь — поможет со всем роем" },
      guards: [e("scout", 2780, 2050), e("trooper", 3020, 2050)] }
  ],
  "factory-1": [
    { id: "shurup", type: "rescue", title: "Спасти Шурупа", done: "Шуруп снова на ходу", x: 700, y: 350,
      name: "Шуруп", hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: "Наш разведчик Шуруп подбит на северо-западе, у старого склада. Вытащи его до ворот" },
      guards: [e("scout", 820, 450), e("trooper", 600, 500)] },
    { id: "cache", type: "cache", title: "Кладовая сторожа", done: "Кладовая найдена", x: 4200, y: 2400, reward: "life",
      hint: { at: 60, from: CAST.bor, text: "За проходной, на юго-востоке, кладовая сторожа. Там запасной танк" },
      guards: [e("trooper", 4050, 2300), e("shotgun", 4250, 2200)] }
  ],
  "factory-2": [
    { id: "ace", type: "ace", title: "Сбить аса «Домкрат»", done: "Ас «Домкрат» сбит", x: 3300, y: 2850,
      base: "rammer", name: "Ас «Домкрат»", health: 16, reward: "droneGunner",
      hint: { at: 30, from: CAST.strizh, text: "На юго-востоке ас «Домкрат» — таран. Уйди с полосы, пусть врежется в стену" } },
    { id: "gears", type: "collect", title: "Собрать 3 шестерни", done: "Шестерни собраны", item: "parts", itemLabel: "Шестерни",
      x: 300, y: 300, items: [p(300, 300), p(3300, 250), p(300, 2850)], reward: "heal",
      hint: { at: 15, from: CAST.gaika, text: "По углам двора валяются шестерни от станков. Привези три — подлатаю отряд" } }
  ],
  "factory-3": [
    { id: "sverchok", type: "rescue", title: "Спасти Сверчка", done: "Сверчок с нами", x: 1100, y: 2450,
      name: "Сверчок", hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 20, from: CAST.strizh, text: "Сверчок подбит на юге, у старых путей. Вытащишь — поможет с перфокартой" },
      guards: [e("scout", 950, 2350), e("trooper", 1250, 2350)] },
    { id: "tower", type: "outpost", title: "Взорвать вышку сортировки", done: "Вышка взорвана", x: 3900, y: 400, label: "Вышка", reward: "droneShield",
      hint: { at: 45, from: CAST.gaika, text: "На северо-востоке вышка: она переводит стрелки лент. Взорви — дам усиленные снаряды" },
      guards: [e("trooper", 3750, 500), e("mortar", 4050, 550)] }
  ],
  "factory-4": [
    { id: "cache", type: "cache", title: "Ремонтный бокс", done: "Бокс найден", x: 3800, y: 2900, reward: "life",
      hint: { at: 25, from: CAST.ezh, text: "В юго-восточном углу ремонтный бокс. Там запасной танк" },
      guards: [e("trooper", 3650, 2850)] },
    { id: "ace", type: "ace", title: "Сбить аса «Окалина»", done: "Ас «Окалина» сбит", x: 3700, y: 300,
      base: "gunner", name: "Ас «Окалина»", health: 18, reward: "droneGunner",
      hint: { at: 60, from: CAST.bor, text: "На северо-востоке ас «Окалина» с пулемётом. Выманивай и бей, пока не раскрутил стволы" } }
  ],
  "factory-5": [
    { id: "klest", type: "rescue", title: "Спасти Клеста", done: "Клёст с нами", x: 600, y: 2250,
      name: "Клёст", hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 15, from: CAST.kronverk, text: "На юго-западе подбит ваш танк, Клёст. Мой тягач подождёт — вытащите его" },
      guards: [e("scout", 450, 2150), e("trooper", 750, 2150)] },
    { id: "pump", type: "hold", title: "Удержать насосную", done: "Насосная наша", label: "Насосная", x: 2900, y: 2250, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 70, from: CAST.gaika, text: "На юге цеха насосная. Постой там 10 секунд — в ней ремкомплект" },
      guards: [e("trooper", 2750, 2150)] }
  ],
  "glitch-1": [
    { id: "tools", type: "collect", title: "Собрать инструменты Гайки", done: "Инструменты Гайки собраны", item: "wrench", itemLabel: "Инструменты",
      x: 700, y: 250, items: [p(700, 250), p(1600, 2250), p(3400, 250)], reward: "heal",
      hint: { at: 12, from: CAST.kronverk, text: "Ключи на полу… Это её инструменты: Гайка шла здесь. Собери их — пригодятся" } },
    { id: "cache", type: "cache", title: "Аптечка полигона", done: "Аптечка найдена", x: 3400, y: 2200, reward: "life",
      hint: { at: 40, from: CAST.kronverk, text: "В юго-восточном углу арены — учебная аптечка. Там запасной танк" } }
  ],
  "factory-6": [
    { id: "cache", type: "cache", title: "Бытовка рабочих", done: "Бытовка найдена", x: 250, y: 2300, reward: "life",
      hint: { at: 8, from: CAST.gaika, text: "На западе, у стены зала, бытовка рабочих. Там запасной танк — пригодится против «Горна»" } },
    { id: "barsuk", type: "rescue", title: "Спасти Барсука", done: "Барсук с нами", x: 3450, y: 2320,
      name: "Барсук", hull: "heavy", weapon: "mortar", module: "shield", reward: "ally",
      hint: { at: 15, from: CAST.ezh, text: "Барсук подбит на востоке, у стены зала. Вытащишь — ещё один ствол против ядра" },
      guards: [e("trooper", 3300, 2290), e("scout", 3500, 2520)] }
  ]
};

// DLC «Сбой»: у «Входа» ещё два, у остальных миссий — по четыре. В видах сбоку вещи стоят там, где стоит танк на полке
// (верх полки − 26), постройки — на полу. «Конвейер» бежит сам — всё по ходу ленты и без «удержать».
const SIM_SIDE_QUESTS = {
  "glitch-1": [
    { id: "kubik", type: "rescue", title: "Спасти «Кубика»", done: "«Кубик» с нами", x: 260, y: 260,
      name: "Кубик", hull: "light", weapon: "tweens", module: "dash", palette: 3, reward: "ally",
      hint: { at: 25, from: CAST.kronverk, text: "На северо-западе стрельбища — учебный танк «Кубик», подбит мишенями. Заведи его — поедет с тобой" },
      guards: [e("scout", 430, 340)] },
    { id: "jammers", type: "sabotage", title: "Взорвать 2 глушилки", done: "Глушилки взорваны", label: "Глушилка", style: "ammo",
      targets: [p(1700, 150), p(2200, 2280)], reward: "droneScout",
      hint: { at: 55, from: CAST.kronverk, text: "Связь шумит: в лабиринте две глушилки — на севере и на юге. Взорви — пришлю разведдрона" } }
  ],
  "glitch-2": [
    { id: "floppies", type: "collect", title: "Собрать 3 дискеты", done: "Дискеты собраны", item: "floppy", itemLabel: "Дискеты",
      x: 2300, y: 3734, items: [p(2300, 3734), p(1500, 2534), p(1950, 2054)], reward: "heal",
      hint: { at: 10, from: CAST.kronverk, text: "На полках шахты лежат дискеты с уроками. Собери три — подлатаю отряд" } },
    { id: "cache", type: "cache", title: "Аптечка на дне", done: "Аптечка найдена", x: 2300, y: 4334, reward: "life",
      hint: { at: 4, from: CAST.kronverk, text: "На дне шахты, справа, — учебная аптечка. Там запасной танк" },
      guards: [e("turret", 2050, 4334)] },
    { id: "ace", type: "ace", title: "Сбить аса «Ступенька»", done: "Ас «Ступенька» сбит", x: 1800, y: 1014,
      base: "lancer", name: "Ас «Ступенька»", health: 14, radius: 200, reward: "droneGunner",
      hint: { at: 45, from: CAST.kronverk, text: "У полок-сбоев сидит ас «Ступенька». Сбей — дам боевого дрона" } },
    { id: "drones", type: "bounty", title: "Сбить 4 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 4, itemLabel: "Дроны", reward: "droneInterceptor",
      hint: { at: 30, from: CAST.kronverk, text: "В шахте летают учебные дроны. Сбей четыре — соберу перехватчика" } }
  ],
  "glitch-3": [
    { id: "switches", type: "sabotage", title: "Взорвать 2 рубильника ленты", done: "Рубильники взорваны", label: "Рубильник", style: "ammo",
      targets: [p(1500, 1380), p(1850, 1380)], reward: "damage",
      hint: { at: 2, from: CAST.kronverk, text: "Внизу цеха — рубильники ленты. Взорви оба, пока завеса не догнала, — снаряды станут злее" } },
    { id: "floppies", type: "collect", title: "Собрать 3 дискеты", done: "Дискеты собраны", item: "floppy", itemLabel: "Дискеты",
      x: 1000, y: 1100, items: [p(1000, 1100), p(3400, 1034), p(5300, 650)], reward: "heal",
      hint: { at: 5, from: CAST.kronverk, text: "По ленте раскиданы дискеты. Подбирай на ходу — три штуки, и отряд подлатан" } },
    { id: "vintik", type: "rescue", title: "Спасти «Винтика»", done: "«Винтик» с нами", x: 5100, y: 1380,
      name: "Винтик", hull: "light", weapon: "scatter", module: "dash", palette: 3, reward: "ally",
      hint: { at: 30, from: CAST.gaika, text: "Внизу третьего цеха застрял папин учебный «Винтик». Подъедь — заведу" } },
    { id: "drones", type: "bounty", title: "Сбить 3 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 3, itemLabel: "Дроны", reward: "droneShield",
      hint: { at: 12, from: CAST.kronverk, text: "Над лентой летают дроны. Сбей трёх — дам щитоносца" } }
  ],
  "glitch-4": [
    { id: "tools", type: "collect", title: "Собрать папины инструменты", done: "Инструменты собраны", item: "wrench", itemLabel: "Инструменты",
      x: 250, y: 1550, items: [p(250, 1550), p(1230, 700), p(3500, 1100)], reward: "heal",
      hint: { at: 10, from: CAST.gaika, text: "Папины ключи… по одному на каждом острове. Соберу все три" } },
    { id: "chair", type: "hold", title: "Посидеть в кресле отца", done: "Посидела в кресле отца", label: "Кресло отца", x: 450, y: 450, r: 110, time: 8, reward: "life",
      hint: { at: 40, from: CAST.gaika, text: "На чердаке папино кресло. Посижу рядом немножко — станет легче" } },
    { id: "boltik", type: "rescue", title: "Спасти «Болтика»", done: "«Болтик» с нами", x: 3300, y: 1780,
      name: "Болтик", hull: "medium", weapon: "tesla", module: "shield", palette: 3, reward: "ally",
      hint: { at: 70, from: CAST.gaika, text: "В Цеху, внизу, — «Болтик», папин учебный. Подлатаю — поедет с нами" },
      guards: [e("scout", 3150, 1740)] },
    { id: "drones", type: "bounty", title: "Сбить 3 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 3, itemLabel: "Дроны", reward: "droneMedic",
      hint: { at: 25, from: CAST.gaika, text: "Дроны «Сбоя» кружат над островами. Собью трёх — соберу из них «Светлячка»" } }
  ],
  "glitch-5": [
    { id: "floppies", type: "collect", title: "Собрать 3 дискеты", done: "Дискеты собраны", item: "floppy", itemLabel: "Дискеты",
      x: 300, y: 950, items: [p(300, 950), p(2250, 874), p(5100, 474)], reward: "heal",
      hint: { at: 6, from: CAST.gaika, text: "Папины дискеты! По одной в комнатах. Соберём три — подлатаю" } },
    { id: "cache", type: "cache", title: "Тайник разработчика", done: "Тайник найден", x: 3400, y: 950, reward: "life",
      hint: { at: 40, from: CAST.gaika, text: "Папа прятал в лабиринте тайник разработчика — внизу, между стенками. Там запасной танк" } },
    { id: "ace", type: "ace", title: "Сбить аса «Глюк»", done: "Ас «Глюк» сбит", x: 700, y: 250,
      base: "trickster", name: "Ас «Глюк»", health: 14, radius: 300, reward: "droneGunner",
      hint: { at: 3, from: CAST.gaika, text: "В первой комнате, наверху, — ас «Глюк». Он мигает. Бей, когда видно" } },
    { id: "drones", type: "bounty", title: "Сбить 4 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 4, itemLabel: "Дроны", reward: "droneShield",
      hint: { at: 20, from: CAST.kronverk, text: "Восьмибитные дроны — тоже дроны. Сбей четыре — дам щитоносца" } }
  ],
  "glitch-6": [
    { id: "nodes", type: "sabotage", title: "Взорвать 2 портальных узла", done: "Узлы взорваны", label: "Узел", style: "ammo",
      targets: [p(330, 520), p(2870, 520)], reward: "damage",
      hint: { at: 10, from: CAST.gaika, text: "Под северными порталами — узлы. Взорвёшь оба — снаряды станут злее" } },
    { id: "heavies", type: "bounty", title: "Сбить 2 тяжёлых", done: "Тяжёлые сбиты", enemies: ["heavy"], count: 2, itemLabel: "Тяжёлые", reward: "droneShield",
      hint: { at: 62, from: CAST.kronverk, text: "С севера идут тяжёлые. Сбей обоих — дам щитоносца" } },
    { id: "patches", type: "collect", title: "Собрать 3 дискеты с патчами", done: "Патчи собраны", item: "floppy", itemLabel: "Патчи",
      x: 1000, y: 300, items: [p(1000, 300), p(2200, 2100), p(2800, 1300)], reward: "heal",
      hint: { at: 20, from: CAST.gaika, text: "По залу раскиданы дискеты с патчами. Привези три — подлатаю всех" } },
    { id: "backup", type: "hold", title: "Удержать резервный пульт", done: "Резервный пульт наш", label: "Резервный пульт", x: 600, y: 1200, r: 120, time: 8, reward: "life",
      hint: { at: 35, from: CAST.gaika, text: "На западе резервный пульт. Постой у него восемь секунд — скачаю запасной танк" } }
  ],
  "glitch-7": [
    { id: "shards", type: "collect", title: "Собрать 3 осколка кода", done: "Осколки собраны", item: "floppy", itemLabel: "Осколки",
      x: 400, y: 1384, items: [p(400, 1384), p(2000, 1244), p(1400, 964)], reward: "heal",
      hint: { at: 10, from: CAST.gaika, text: "Вижу осколки его кода — над полом арены. Собери три, я подлатаю" } },
    { id: "cache", type: "cache", title: "Аварийный блок", done: "Аварийный блок найден", x: 150, y: 1534, reward: "life",
      hint: { at: 25, from: CAST.kronverk, text: "В юго-западном углу арены — аварийный блок. Там запасной танк" } },
    { id: "ace", type: "ace", title: "Сбить аса «Битый пиксель»", done: "Ас «Битый пиксель» сбит", x: 2600, y: 300,
      base: "trickster", name: "Ас «Битый пиксель»", health: 16, radius: 400, reward: "droneGunner",
      hint: { at: 15, from: CAST.gaika, text: "На северо-востоке — ас «Битый пиксель». Сбей, и дам боевого дрона" } },
    { id: "drones", type: "bounty", title: "Сбить 4 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 4, itemLabel: "Дроны", reward: "droneInterceptor",
      hint: { at: 40, from: CAST.kronverk, text: "Когда арена перевернётся, полетят дроны. Сбей четыре — соберу перехватчика" } }
  ]
};

// Ещё по два задания на каждую миссию первых трёх миров и по четыре — в «Рождестве».
// Новые виды: hold (удержать место), bounty (охота за наградой — без места на карте), sabotage (взорвать постройки).
const MORE_SIDE_QUESTS = {
  "forest-1": [
    { id: "tower", type: "hold", title: "Удержать старую вышку", done: "Вышка наша", label: "Вышка", x: 420, y: 220, r: 120, time: 10, reward: "heal",
      hint: { at: 95, from: CAST.bor, text: "На северо-западе старая пожарная вышка. Постой у неё 10 секунд — Гайка поставит туда наш ретранслятор" },
      guards: [e("scout", 600, 260), e("trooper", 420, 420)] },
    { id: "scouts", type: "bounty", title: "Сбить 6 разведчиков", done: "Разведка «Кронверка» ослепла", enemies: ["scout"], count: 6, itemLabel: "Разведчики", reward: "radar",
      hint: { at: 35, from: CAST.gaika, text: "Сбей шесть разведчиков — я соберу из их антенн радар и покажу все тайники на карте" } }
  ],
  "forest-2": [
    { id: "fuel", type: "sabotage", title: "Взорвать 2 цистерны", done: "Цистерны взорваны", label: "Цистерна", targets: [p(470, 2600), p(640, 2650)], reward: "radar",
      hint: { at: 80, from: CAST.gaika, text: "На юго-западе две цистерны с топливом «Кронверка». Взорвёшь — и радар заработает" },
      guards: [e("trooper", 560, 2480), e("scout", 760, 2560)] },
    { id: "heavies", type: "bounty", title: "Сбить 3 громил", done: "Громилы сбиты", enemies: ["heavy"], count: 3, itemLabel: "Громилы", reward: "droneShield",
      hint: { at: 30, from: CAST.bor, text: "Громилы ломают склад быстрее всех. Свалишь троих — дам усиленные снаряды" } }
  ],
  "forest-3": [
    { id: "fork", type: "hold", title: "Удержать развилку", done: "Развилка наша", label: "Развилка", x: 2660, y: 2620, r: 120, time: 10, reward: "radar",
      hint: { at: 90, from: CAST.gaika, text: "На юге лесная развилка — постой там 10 секунд, поставлю радар" },
      guards: [e("trooper", 2500, 2560), e("shotgun", 2820, 2560)] },
    { id: "troopers", type: "bounty", title: "Сбить 8 стрелков", done: "Стрелки сбиты", enemies: ["trooper"], count: 8, itemLabel: "Стрелки", reward: "droneMedic",
      hint: { at: 30, from: CAST.bor, text: "Восемь стрелков — и я подлатаю и грузовик, и отряд" } }
  ],
  "forest-4": [
    { id: "ammo", type: "sabotage", title: "Взорвать склад снарядов", done: "Склад снарядов взорван", label: "Ящики", style: "ammo", itemLabel: "Ящики со снарядами",
      targets: [p(1320, 1460), p(1460, 1470), p(1390, 1580)], reward: "damage",
      hint: { at: 70, from: CAST.ezh, text: "Посреди леса штабель снарядов «Кронверка». Взорви все три — снаряды станут злее" },
      guards: [e("trooper", 1250, 1350), e("tesla", 1550, 1600)] },
    { id: "snipers", type: "bounty", title: "Сбить обоих снайперов", done: "Снайперы сбиты", enemies: ["sniper"], count: 2, itemLabel: "Снайперы", reward: "radar",
      hint: { at: 30, from: CAST.strizh, text: "Тут два снайпера. Сними обоих — у них хорошие прицелы, сделаем радар" } }
  ],
  "forest-5": [
    { id: "mill", type: "hold", title: "Удержать мельницу", done: "Мельница наша", label: "Мельница", x: 260, y: 1940, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 90, from: CAST.gaika, text: "На западе старая мельница. Постой там 10 секунд — у мельника есть запчасти" },
      guards: [e("scout", 420, 1850), e("trooper", 300, 2120)] },
    { id: "turrets", type: "bounty", title: "Сбить 3 турели", done: "Турели сбиты", enemies: ["turret"], count: 3, itemLabel: "Турели", reward: "radar",
      hint: { at: 30, from: CAST.ezh, text: "Сбей три турели крепости — разберём их на радар" } }
  ],
  "forest-6": [
    { id: "fuel", type: "sabotage", title: "Взорвать цистерны лесорубов", done: "Цистерны взорваны", label: "Цистерна", targets: [p(2840, 1230), p(2870, 1400)], reward: "droneGunner",
      hint: { at: 40, from: CAST.gaika, text: "На востоке цистерны с горючим для лесорубов. Взорви — дам усиленные снаряды против Дредноута" },
      guards: [e("trooper", 2700, 1300), e("torcher", 2750, 1480)] },
    { id: "camp", type: "bounty", title: "Разогнать лагерь: 6 врагов", done: "Лагерь разогнан", enemies: ["torcher", "scout", "trooper"], count: 6, itemLabel: "Лагерь", reward: "droneInterceptor",
      hint: { at: 20, from: CAST.bor, text: "Сбей шестерых из лагеря и подмоги — подлатаю отряд перед боссом" } }
  ],
  "desert-1": [
    { id: "well", type: "hold", title: "Удержать колодец", done: "Колодец наш", label: "Колодец", x: 260, y: 260, r: 120, time: 10, reward: "radar",
      hint: { at: 90, from: CAST.soyka, text: "В северо-западном углу старый колодец. Постой у него — я поставлю там маяк-радар" },
      guards: [e("scout", 450, 300), e("shotgun", 300, 460)] },
    { id: "turrets", type: "bounty", title: "Сбить 3 турели", done: "Турели сбиты", enemies: ["turret"], count: 3, itemLabel: "Турели", reward: "droneShield",
      hint: { at: 30, from: CAST.gaika, text: "Три турели — и я соберу из них усиленные снаряды" } }
  ],
  "desert-2": [
    { id: "fuel", type: "sabotage", title: "Взорвать 2 цистерны", done: "Цистерны взорваны", label: "Цистерна", targets: [p(2980, 230), p(3150, 260)], reward: "droneMedic",
      hint: { at: 70, from: CAST.gaika, text: "На севере, у рельсов, цистерны для рудовозов. Взорви — топливо им станет нечем заливать" },
      guards: [e("trooper", 3060, 400), e("scout", 2850, 350)] },
    { id: "howitzers", type: "bounty", title: "Сбить обе гаубицы", done: "Гаубицы замолчали", enemies: ["howitzer"], count: 2, itemLabel: "Гаубицы", reward: "life",
      hint: { at: 35, from: CAST.soyka, text: "Две гаубицы бьют по рельсам. Заткнёшь обе — получишь запасной танк" } }
  ],
  "desert-3": [
    { id: "tower", type: "hold", title: "Удержать водокачку", done: "Водокачка наша", label: "Водокачка", x: 260, y: 260, r: 120, time: 10, reward: "droneGunner",
      hint: { at: 100, from: CAST.soyka, text: "На северо-западе водокачка. Постой там 10 секунд — Гайка зальёт воду в моторы" },
      guards: [e("trooper", 450, 260), e("scout", 260, 450)] },
    { id: "troopers", type: "bounty", title: "Сбить 8 стрелков", done: "Стрелки сбиты", enemies: ["trooper"], count: 8, itemLabel: "Стрелки", reward: "radar",
      hint: { at: 30, from: CAST.gaika, text: "Сбей восемь стрелков — из их раций сделаю радар" } }
  ],
  "desert-4": [
    { id: "powder", type: "sabotage", title: "Взорвать бочки с порохом", done: "Порох взорван", label: "Порох", style: "ammo", itemLabel: "Порох",
      targets: [p(1260, 2820), p(1400, 2840), p(1330, 2930)], reward: "damage",
      hint: { at: 80, from: CAST.ezh, text: "На юге рудника склад пороха для взрывов. Подорви его — и снаряды станут злее" },
      guards: [e("trooper", 1200, 2700), e("shotgun", 1480, 2720)] },
    { id: "howitzers", type: "bounty", title: "Сбить 3 гаубицы", done: "Гаубицы замолчали", enemies: ["howitzer"], count: 3, itemLabel: "Гаубицы", reward: "droneInterceptor",
      hint: { at: 30, from: CAST.gaika, text: "Три гаубицы — и я подлатаю отряд" } }
  ],
  "desert-5": [
    { id: "beacon", type: "hold", title: "Удержать маяк", done: "Маяк наш", label: "Маяк", x: 4200, y: 1900, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 90, from: CAST.soyka, text: "На юго-востоке маяк каньона. Постой у него — там ремонтный ящик" },
      guards: [e("trooper", 4050, 1850), e("torcher", 4150, 2100)] },
    { id: "fast", type: "bounty", title: "Сбить 5 быстрых", done: "Быстрые сбиты", enemies: ["scout", "torcher"], count: 5, itemLabel: "Быстрые", reward: "radar",
      hint: { at: 30, from: CAST.gaika, text: "Разведчики и поджигатели гоняются за глушилкой. Сбей пятерых — сделаю радар" } }
  ],
  "desert-6": [
    { id: "fuel", type: "sabotage", title: "Взорвать цистерны форта", done: "Цистерны форта взорваны", label: "Цистерна", targets: [p(3200, 560), p(3240, 720)], reward: "droneInterceptor",
      hint: { at: 25, from: CAST.gaika, text: "На северо-востоке цистерны форта. Взорвёшь — снаряды станут злее" },
      guards: [e("trooper", 3050, 650), e("scout", 3100, 820)] },
    { id: "support", type: "bounty", title: "Сбить 8 из подмоги", done: "Подмога разбита", enemies: ["scout", "trooper", "torcher", "heavy"], count: 8, itemLabel: "Подмога", reward: "droneMedic",
      hint: { at: 40, from: CAST.soyka, text: "Из ворот форта лезет подмога. Сбей восьмерых — подлатаю всех" } }
  ],
  "winter-1": [
    { id: "meteo", type: "hold", title: "Удержать метеостанцию", done: "Метеостанция наша", label: "Метеостанция", x: 3950, y: 2200, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 80, from: CAST.buryi, text: "На юго-востоке моя старая метеостанция. Постой там — в будке аптечка" },
      guards: [e("trooper", 3800, 2150), e("drone", 4100, 2000)] },
    { id: "drones", type: "bounty", title: "Сбить 6 дронов", done: "Дроны сбиты", enemies: ["drone"], count: 6, itemLabel: "Дроны", reward: "radar",
      hint: { at: 25, from: CAST.gaika, text: "Сбей шесть дронов — из их камер я соберу радар" } }
  ],
  "winter-2": [
    { id: "fuel", type: "sabotage", title: "Взорвать 2 цистерны", done: "Цистерны взорваны", label: "Цистерна", targets: [p(380, 230), p(540, 250)], reward: "droneShield",
      hint: { at: 60, from: CAST.buryi, text: "На северо-западе, у дороги, цистерны «Кронверка». Взорвёшь — дам усиленные снаряды" },
      guards: [e("trooper", 460, 420), e("scout", 650, 300)] },
    { id: "drones", type: "bounty", title: "Сбить 5 дронов", done: "Дроны сбиты", enemies: ["drone"], count: 5, itemLabel: "Дроны", reward: "radar",
      hint: { at: 25, from: CAST.strizh, text: "Пять дронов — и Гайка сделает радар" } }
  ],
  "winter-3": [
    { id: "tower", type: "hold", title: "Удержать охотничью вышку", done: "Вышка наша", label: "Вышка", x: 980, y: 2180, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 70, from: CAST.ezh, text: "На юго-западе охотничья вышка. Постой там 10 секунд — в ней ремкомплект" } },
    { id: "fast", type: "bounty", title: "Сбить 7 поджигателей и рикошетчиков", done: "Сбиты", enemies: ["torcher", "ricochet"], count: 7, itemLabel: "Поджигатели и рикошетчики", reward: "droneScout",
      hint: { at: 30, from: CAST.buryi, text: "Поджигатели и рикошетчики лезут ближе всех. Сбей семерых — дам злые снаряды" } }
  ],
  "winter-4": [
    { id: "fuel", type: "sabotage", title: "Взорвать 2 цистерны", done: "Цистерны взорваны", label: "Цистерна", targets: [p(230, 1050), p(270, 1210)], reward: "droneGunner",
      hint: { at: 50, from: CAST.gaika, text: "На западе, у тракта, цистерны снегоходов. Взорвёшь — снаряды станут злее" },
      guards: [e("trooper", 420, 1100), e("scout", 350, 1300)] },
    { id: "snipers", type: "bounty", title: "Сбить обоих ледовых снайперов", done: "Снайперы сбиты", enemies: ["sniperIce"], count: 2, itemLabel: "Снайперы", reward: "radar",
      hint: { at: 30, from: CAST.bor, text: "У «Северянина» два ледовых снайпера. Сними обоих — их прицелы станут нашим радаром" } }
  ],
  "winter-5": [
    { id: "relay", type: "hold", title: "Удержать радиорелейку", done: "Релейка наша", label: "Релейка", x: 2420, y: 2780, r: 120, time: 10, reward: "radar",
      hint: { at: 80, from: CAST.gaika, text: "На юге релейная мачта станции. Постой у неё — подключу радар" },
      guards: [e("trooper", 2300, 2650), e("drone", 2600, 2600)] },
    { id: "drones", type: "bounty", title: "Сбить 8 дронов", done: "Дроны сбиты", enemies: ["drone"], count: 8, itemLabel: "Дроны", reward: "droneScout",
      hint: { at: 30, from: CAST.buryi, text: "Сбей восемь дронов — подлатаю отряд" } }
  ],
  "winter-6": [
    { id: "fuel", type: "sabotage", title: "Взорвать цистерны станции", done: "Цистерны взорваны", label: "Цистерна", targets: [p(3180, 560), p(3220, 720)], reward: "droneMedic",
      hint: { at: 20, from: CAST.gaika, text: "На северо-востоке цистерны станции. Взорвёшь — в обломках найдём ремкомплект" },
      guards: [e("trooper", 3050, 650), e("drone", 3100, 800)] },
    { id: "swarm", type: "bounty", title: "Сбить 12 дронов роя", done: "Рой поредел", enemies: ["drone"], count: 12, itemLabel: "Дроны", every: 2, reward: "damage",
      hint: { at: 30, from: CAST.buryi, text: "Сбей дюжину дронов роя — дам злые снаряды против матки" } }
  ],
  "xmas-1": [
    { id: "snegir", type: "rescue", title: "Спасти Снегиря", done: "Снегирь с нами", x: 700, y: 2050,
      name: "Снегирь", hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.tikhon, text: "Снегирь, наш почтальон, застрял в сугробе к югу от окраины. Вытащи его!" },
      guards: [e("scout", 850, 1950), e("trooper", 600, 1900)] },
    { id: "lanterns", type: "collect", title: "Собрать 3 фонаря", done: "Фонари собраны", item: "lantern", itemLabel: "Фонари",
      x: 2200, y: 420, items: [p(2200, 420), p(3900, 2050), p(1650, 2150)], reward: "heal",
      hint: { at: 45, from: CAST.tikhon, text: "«Кронверк» поснимал мои фонари и разбросал по снегу. Найдёшь три — у меня в сумке ремкомплект" } },
    { id: "belfry", type: "hold", title: "Удержать колокольню", done: "Колокольня наша", label: "Колокольня", x: 3300, y: 520, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 80, from: CAST.bor, text: "Колокольня на севере площади. Постой у неё — звонарь даст запасной танк" } },
    { id: "snowmen", type: "bounty", title: "Растопить 3 снеговиков", done: "Снеговики растоплены", enemies: ["snowman"], count: 3, itemLabel: "Снеговики", reward: "droneScout",
      hint: { at: 30, from: CAST.gaika, text: "Растопи трёх снеговиков-турелей — из их моторов я сделаю злые снаряды" } }
  ],
  "xmas-2": [
    { id: "toys", type: "cache", title: "Ящик игрушек", done: "Игрушки найдены", item: "cache", x: 320, y: 320, reward: "life",
      hint: { at: 25, from: CAST.tikhon, text: "В северо-западном дворе ящик ёлочных игрушек, а под ним — запасной танк ярмарки" },
      guards: [e("trooper", 480, 380), e("scout", 340, 520)] },
    { id: "fuel", type: "sabotage", title: "Взорвать 3 бочки с горючим", done: "Горючее взорвано", label: "Горючее", targets: [p(2950, 420), p(3100, 520), p(2930, 600)], reward: "droneGunner",
      hint: { at: 55, from: CAST.gaika, text: "На северо-востоке бочки с горючим для поджигателей. Взорви все три!" },
      guards: [e("trooper", 2800, 500), e("torcher", 3100, 700)] },
    { id: "torchers", type: "bounty", title: "Сбить 4 поджигателей", done: "Поджигатели сбиты", enemies: ["torcher"], count: 4, itemLabel: "Поджигатели", reward: "droneShield",
      hint: { at: 35, from: CAST.tikhon, text: "Поджигатели метят в ёлку. Сбей четверых — подлатаю и ёлку, и вас" } },
    { id: "shchegol", type: "rescue", title: "Спасти Щегла", done: "Щегол с нами", x: 3000, y: 2420,
      name: "Щегол", hull: "medium", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 70, from: CAST.bor, text: "Щегол подбит на юго-востоке. Вытащишь — у ёлки станет на ствол больше" },
      guards: [e("scout", 2850, 2350), e("trooper", 3100, 2300)] }
  ],
  "xmas-3": [
    { id: "post", type: "hold", title: "Удержать почту", done: "Почта наша", label: "Почта", x: 3400, y: 440, r: 120, time: 12, reward: "life",
      hint: { at: 40, from: CAST.tikhon, text: "Почта на северо-востоке — там письма Деду Морозу! Постой у неё, почтмейстер даст запасной танк" },
      guards: [e("trooper", 3250, 520), e("snowman", 3550, 560)] },
    { id: "radio", type: "outpost", title: "Взорвать радиовышку", done: "Радиовышка взорвана", x: 330, y: 330, reward: "droneGunner",
      hint: { at: 25, from: CAST.gaika, text: "На северо-западе вышка: по ней «Кронверк» шлёт погоню. Взорви её!" },
      guards: [e("trooper", 480, 420), e("sniperIce", 300, 520)] },
    { id: "drones", type: "bounty", title: "Сбить 6 дронов", done: "Дроны сбиты", enemies: ["drone"], count: 6, itemLabel: "Дроны", reward: "radar",
      hint: { at: 55, from: CAST.gaika, text: "Сбей шесть дронов — сделаю радар и покажу все тайники" } },
    { id: "klest", type: "rescue", title: "Спасти Клеста", done: "Клест с нами", x: 3700, y: 2760,
      name: "Клест", hull: "light", weapon: "scatter", module: "dash", reward: "ally",
      hint: { at: 70, from: CAST.bor, text: "Клест подбит в юго-восточном углу. Вытащишь — поможет таскать мешки" },
      guards: [e("scout", 3550, 2700), e("trooper", 3750, 2600)] }
  ],
  "xmas-4": [
    { id: "lodge", type: "cache", title: "Лесная сторожка", done: "Сторожка найдена", x: 900, y: 420, reward: "life",
      hint: { at: 20, from: CAST.tikhon, text: "В лесу на севере сторожка лесника. Там запасной танк — если успеешь вернуться к саням" },
      guards: [e("trooper", 1050, 480), e("scout", 800, 560)] },
    { id: "fuel", type: "sabotage", title: "Взорвать 2 цистерны", done: "Цистерны взорваны", label: "Цистерна", targets: [p(3330, 2260), p(3500, 2200)], reward: "droneScout",
      hint: { at: 60, from: CAST.gaika, text: "На юге, у лесной дороги, цистерны «Кронверка». Взорвёшь — снаряды станут злее" },
      guards: [e("trooper", 3350, 2050), e("snowman", 3550, 2350)] },
    { id: "mortars", type: "bounty", title: "Сбить 2 мортирщиков", done: "Мортирщики сбиты", enemies: ["mortar"], count: 2, itemLabel: "Мортирщики", reward: "droneMedic",
      hint: { at: 30, from: CAST.bor, text: "Мортирщики бьют по саням из леса. Сбей двоих — подлатаю сани" } },
    { id: "glade", type: "hold", title: "Удержать поляну", done: "Поляна наша", label: "Поляна", x: 1500, y: 2100, r: 120, time: 10, reward: "radar",
      hint: { at: 90, from: CAST.tikhon, text: "На южной поляне старый маяк. Постой у него — Гайка подключит радар" },
      guards: [e("scout", 1650, 2000)] }
  ],
  "xmas-5": [
    { id: "sviristel", type: "rescue", title: "Спасти Свиристеля", done: "Свиристель с нами", x: 330, y: 2600,
      name: "Свиристель", hull: "light", weapon: "hornet", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: "Свиристель подбит на юго-западе. Вытащишь — отобьём холмы быстрее" },
      guards: [e("scout", 500, 2500), e("trooper", 300, 2400)] },
    { id: "ace", type: "ace", title: "Сбить аса «Хлопушка»", done: "Ас «Хлопушка» сбит", x: 3500, y: 2500,
      base: "mortar", name: "Ас «Хлопушка»", health: 16, reward: "droneGunner",
      hint: { at: 50, from: CAST.tikhon, text: "На юго-востоке ас «Хлопушка» с миномётом. Уходи из красных кругов!" } },
    { id: "lanterns", type: "collect", title: "Собрать 3 фонаря-звезды", done: "Фонари собраны", item: "lantern", itemLabel: "Фонари",
      x: 330, y: 250, items: [p(330, 250), p(1900, 250), p(3500, 250)], reward: "heal",
      hint: { at: 35, from: CAST.tikhon, text: "Запасные фонари для звёзд разбросаны на севере. Привезёшь три — подлатаю отряд" } },
    { id: "snowmen", type: "bounty", title: "Растопить 4 снеговиков", done: "Снеговики растоплены", enemies: ["snowman"], count: 4, itemLabel: "Снеговики", reward: "droneShield",
      hint: { at: 25, from: CAST.ezh, text: "Снеговики держат холмы. Растопи четверых — дам злые снаряды" } }
  ],
  "xmas-6": [
    { id: "fireworks", type: "cache", title: "Склад фейерверков", done: "Склад найден", x: 330, y: 330, reward: "life",
      hint: { at: 12, from: CAST.tikhon, text: "В северо-западном дворе склад фейерверков. Там и запасной танк — пригодится" },
      guards: [e("trooper", 480, 300), e("snowman", 300, 520)] },
    { id: "zyablik", type: "rescue", title: "Спасти Зяблика", done: "Зяблик с нами", x: 3120, y: 2450,
      name: "Зяблик", hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.bor, text: "Зяблик подбит на юго-востоке площади. Вытащишь — вагоны падут быстрее" },
      guards: [e("scout", 2950, 2400), e("trooper", 3150, 2250)] },
    { id: "wagons", type: "bounty", title: "Разбить 5 вагонов", done: "Вагоны разбиты", enemies: ["wagon"], count: 5, itemLabel: "Вагоны", reward: "droneInterceptor",
      hint: { at: 40, from: CAST.gaika, text: "Разбей все пять вагонов «Бубенца» — первые три и тех, что он прицепит потом" } },
    { id: "fuel", type: "sabotage", title: "Взорвать 2 бочки с горючим", done: "Горючее взорвано", label: "Горючее", targets: [p(3130, 380), p(3200, 520)], reward: "droneMedic",
      hint: { at: 30, from: CAST.tikhon, text: "На северо-востоке бочки с горючим для «Бубенца». Взорвёшь — подлатаю отряд" },
      guards: [e("trooper", 3000, 450)] }
  ],
  "factory-1": [
    { id: "power", type: "sabotage", title: "Взорвать 2 трансформатора", done: "Трансформаторы взорваны", label: "Трансформатор", targets: [p(1900, 2470), p(2120, 2470)], reward: "droneShield",
      hint: { at: 40, from: CAST.gaika, text: "На юге двора трансформаторы — от них питаются турели. Взорвёшь — дам усиленные снаряды" },
      guards: [e("trooper", 2300, 2450)] },
    { id: "turrets", type: "bounty", title: "Сбить 4 турели", done: "Турели сбиты", enemies: ["turret"], count: 4, itemLabel: "Турели", reward: "radar",
      hint: { at: 10, from: CAST.gaika, text: "Сбей все четыре турели завода — из их прицелов соберу радар" } }
  ],
  "factory-2": [
    { id: "archive", type: "hold", title: "Удержать архив", done: "Архив наш", label: "Архив", x: 300, y: 1100, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 50, from: CAST.kronverk, text: "На западе архив заводоуправления. Постойте там — в шкафу аптечка" } },
    { id: "repairers", type: "bounty", title: "Сбить 2 ремонтников", done: "Ремонтники сбиты", enemies: ["repairer"], count: 2, itemLabel: "Ремонтники", reward: "droneInterceptor",
      hint: { at: 70, from: CAST.gaika, text: "Ремонтники чинят своих. Сбей обоих — дам дрона-перехватчика" } }
  ],
  "factory-3": [
    { id: "canisters", type: "collect", title: "Собрать 3 канистры", done: "Канистры собраны", item: "canister", itemLabel: "Канистры",
      x: 600, y: 150, items: [p(600, 150), p(2300, 2450), p(4400, 2450)], reward: "heal",
      hint: { at: 30, from: CAST.strizh, text: "Синие канистры с охлаждайкой раскиданы по сортировочной. Три штуки — и всех подлатаю" } },
    { id: "heavies", type: "bounty", title: "Сбить 3 тяжёлых", done: "Тяжёлые сбиты", enemies: ["heavy"], count: 3, itemLabel: "Тяжёлые", reward: "damage",
      hint: { at: 25, from: CAST.bor, text: "Сбей троих тяжёлых — снаряды станут злее" } }
  ],
  "factory-4": [
    { id: "ladles", type: "sabotage", title: "Взорвать 2 шлаковых ковша", done: "Ковши взорваны", label: "Ковш", targets: [p(300, 1500), p(300, 1700)], reward: "droneScout",
      hint: { at: 40, from: CAST.gaika, text: "На западе шлаковые ковши. Взорвёшь — шлака в каналах станет меньше, а я соберу разведдрона" },
      guards: [e("trooper", 450, 1600)] },
    { id: "rammers", type: "bounty", title: "Сбить 2 тарана", done: "Тараны сбиты", enemies: ["rammer"], count: 2, itemLabel: "Тараны", reward: "radar",
      hint: { at: 60, from: CAST.ezh, text: "Сбей оба тарана — их фары станут нашим радаром" } }
  ],
  "factory-5": [
    { id: "panels", type: "sabotage", title: "Взорвать 2 пульта прессов", done: "Пульты взорваны", label: "Пульт", targets: [p(1100, 250), p(1300, 250)], reward: "droneShield",
      hint: { at: 25, from: CAST.kronverk, text: "На севере, у стены цеха, пульты прессов. Взорвёте — дам усиленные снаряды" },
      guards: [e("trooper", 1200, 400)] },
    { id: "drones", type: "bounty", title: "Сбить 3 дрона", done: "Дроны сбиты", enemies: ["drone"], count: 3, itemLabel: "Дроны", reward: "droneInterceptor",
      hint: { at: 40, from: CAST.gaika, text: "Над цехом летают дроны. Сбей троих — соберу перехватчика" } }
  ],
  "factory-6": [
    { id: "pumps", type: "sabotage", title: "Взорвать 2 насоса охлаждения", done: "Насосы взорваны", label: "Насос", targets: [p(300, 900), p(3300, 900)], reward: "damage",
      hint: { at: 25, from: CAST.gaika, text: "У западной и восточной стен зала — насосы охлаждения. Взорвёшь оба — снаряды станут злее" } },
    { id: "line", type: "bounty", title: "Сбить 4 таранов и ремонтников", done: "Линия сборки сломана", enemies: ["rammer", "repairer"], count: 4, itemLabel: "Тараны и ремонтники", reward: "droneMedic",
      hint: { at: 40, from: CAST.bor, text: "Ленты собирают таранов и ремонтников. Сбей четверых — подлатаю всех" } }
  ]
};

// Находки мира: одна спрятанная вещь в каждой миссии, без подсказок и меток.
const RELICS = {
  "forest-1": p(2260, 2250), "forest-2": p(240, 240), "forest-3": p(260, 260), "forest-4": p(1100, 2850), "forest-5": p(1380, 3050), "forest-6": p(1540, 400),
  "desert-1": p(3950, 250), "desert-2": p(1380, 1820), "desert-3": p(260, 2550), "desert-4": p(3600, 2800), "desert-5": p(2700, 230), "desert-6": p(260, 620),
  "winter-1": p(1220, 230), "winter-2": p(260, 2600), "winter-3": p(340, 2800), "winter-4": p(4000, 230), "winter-5": p(240, 1380), "winter-6": p(260, 2600),
  "factory-1": p(3150, 150), "factory-2": p(3000, 150), "factory-3": p(4450, 150), "factory-4": p(2100, 2900), "factory-5": p(4500, 2300), "factory-6": p(200, 2900),
  "xmas-1": p(2500, 2250), "xmas-2": p(450, 2450), "xmas-3": p(260, 2750), "xmas-4": p(2700, 350), "xmas-5": p(3600, 1600), "xmas-6": p(260, 2550),
  // «Сбой»: в видах сбоку — на полках (верх полки − 26)
  "glitch-1": p(3480, 150), "glitch-2": p(170, 3254), "glitch-3": p(8200, 854), "glitch-4": p(320, 230), "glitch-5": p(5250, 374),
  "glitch-6": p(3100, 2320), "glitch-7": p(2300, 1104)
};

// Вокруг мест заданий убираем деревья и кактусы, чтобы туда было удобно подъехать.
function clearSideSites(map, mission) {
  const sites = [
    ...mission.side.flatMap((quest) => [quest, ...(quest.items || []), ...(quest.targets || [])]),
    ...(mission.relic ? [mission.relic] : []),
    ...(mission.objective.items || [])
  ];
  map.walls = map.walls.filter((wall) => {
    if (wall.kind !== "tree" && wall.kind !== "cactus") return true;
    const cx = wall.x + wall.w / 2;
    const cy = wall.y + wall.h / 2;
    return !sites.some((site) => Math.hypot(cx - site.x, cy - site.y) < 110);
  });
}

// --- DLC «Сбой»: Тренажёр ---
// Виртуальный полигон, где машины «Кронверка» учились воевать (построил Павел Гайдуков, отец Гайки).
// Пол — сетка-«каркас», стены — светящиеся блоки, укрытия — голограммы (js/render-sim.js). glitch — сколько сбоев
// на полу и экране (0…1), растёт к концу DLC. Открывается после победы над «Горном» (requires у мира).
const SIM_THEME = {
  style: "sim",
  ground: "#0b1626",
  tileLight: "rgba(120,220,255,.04)",
  tileDark: "rgba(0,0,0,.08)",
  border: "rgba(110,220,255,.5)",
  road: "#13263c",
  roadEdge: "#1b3550",
  rock: "#1c3550",
  edge: ["rgba(30,70,110,.9)", "rgba(50,110,160,.9)"],
  bush: ["#1b3a55", "#204563", "#16324a"],
  flowers: ["#6fe3ff", "#ff6ad5", "#7dffcf"]
};

// Пустота вокруг островов: сетка по краям островов, свободные клетки сливаем по строкам в прямоугольники.
function voidAround(width, height, islands) {
  const xs = [...new Set([0, width, ...islands.flatMap((island) => [island.x, island.x + island.w])])].sort((a, b) => a - b);
  const ys = [...new Set([0, height, ...islands.flatMap((island) => [island.y, island.y + island.h])])].sort((a, b) => a - b);
  const rects = [];
  for (let row = 0; row < ys.length - 1; row += 1) {
    let run = null;
    for (let column = 0; column < xs.length - 1; column += 1) {
      const cx = (xs[column] + xs[column + 1]) / 2;
      const cy = (ys[row] + ys[row + 1]) / 2;
      const empty = !islands.some((island) => cx > island.x && cx < island.x + island.w && cy > island.y && cy < island.y + island.h);
      if (empty && run) run.w = xs[column + 1] - run.x;
      else if (empty) run = { kind: "void", low: true, x: xs[column], y: ys[row], w: xs[column + 1] - xs[column], h: ys[row + 1] - ys[row] };
      if (!empty && run) {
        rects.push(run);
        run = null;
      }
    }
    if (run) rects.push(run);
  }
  return rects;
}

// «8 бит»: пол посветлее (тёмно-синий из 16 цветов), чтобы комнаты отличались от чёрной пустоты
const PIXEL_THEME = { ...SIM_THEME, ground: "#1d2b53", tileLight: "rgba(41,173,255,.06)" };

function simMap(spec) {
  const { id, label, width, height, walls = [], blocks = [], covers = [], pickups = [], points = [], glitch = 0.3,
    side = false, ledges = [], lifts = [], sideSpans = null, conveyors = [], viewHeight, islands = null, teleports = [], trees = [], pixel = 0, flippable = false } = spec;
  // Острова над пустотой («Память»): всё, что не остров, — пустота (низкая стена: танк не проедет, снаряд пролетит)
  const voids = islands ? voidAround(width, height, islands) : [];
  return {
    id, label, width, height,
    viewHeight: viewHeight || (side ? 640 : 780), // сбоку — камера ближе
    // Вид сбоку (js/side.js): гравитация, полки и лифты; sideSpans — только полосы карты («Конвейер»)
    ...(side ? { side: true } : {}),
    ...(side || sideSpans || flippable ? { ledges, lifts } : {}),
    // flippable — арена босса «Сбой»: вид сбоку включается посреди боя (js/sboy.js меняет map.side)
    ...(flippable ? { flippable: true } : {}),
    ...(sideSpans ? { sideSpans } : {}),
    ...(conveyors.length ? { conveyors: conveyors.map((belt) => ({ dir: "e", ...belt })) } : {}),
    ...(islands ? { islands, voids } : {}),
    ...(teleports.length ? { teleports } : {}),
    ...(pixel ? { pixel } : {}), // «8 бит»: доля разрешения мира (render.js, beginPixelPass)
    theme: pixel ? PIXEL_THEME : SIM_THEME,
    glitch,
    guardian: null,
    bases: [],
    freeSpawns: [],
    walls: [
      ...walls.map((wall) => ({ kind: "wall", ...wall })),
      ...blocks.map((block) => ({ kind: "house", ...block })),
      ...trees.map(([x, y, size = 56]) => ({ kind: "tree", x: x - size / 2, y: y - size / 2, w: size, h: size, tone: 0.6 })),
      ...voids
    ],
    covers: covers.map((cover) => ({ kind: "crate", ...cover })),
    pickups,
    points,
    roads: [],
    rivers: [],
    bridges: [],
    decor: []
  };
}

// 1. Вход: учебный полигон — стрельбище, лабиринт, арена. Сбои пока безобидные (только мигают).
const simEntry = {
  id: "glitch-1",
  title: "Вход",
  brief: "Пройди учебный полигон «Тренажёра»: стрельбище, лабиринт и арену. Машины здесь — копии, но бьют по-настоящему. Мигающие клетки пола — сбои, пока они безобидны. На арене тебя ждёт Гайка: её лёгкий танк с ремонтным лучом чинит своих.",
  story: [
    "Через неделю после «Горна» пульт «Тренажёра» в зале ядра замигал сильнее. Гайка подключилась к нему, чтобы стереть то, что там осталось, — и не вернулась: кресло пустое, а по экрану бегут чужие строчки.",
    "Кронверк: «„Тренажёр“ построил Павел Гайдуков — её отец. Здесь мои машины учились воевать. Садись в кресло пилота, Искра: твой танк окажется внутри. Я буду на связи снаружи»."
  ],
  storyAfter: "Полигон пройден. Гайка подъехала к люку учебной шахты — и пол под её танком мигнул и пропал. «…Искра! Шахта… там всё переворачивается…» — голос тише и тише. «Сбой» снова утянул её. Люк открыт.",
  lives: 4,
  star3: { type: "time", value: 360 },
  map: simMap({
    id: "glitch-1", label: "Учебный полигон", width: 3600, height: 2400, glitch: 0.25,
    walls: [
      // Перегородки с проходами: стрельбище | лабиринт | арена
      { x: 1200, y: 0, w: 40, h: 1050 }, { x: 1200, y: 1350, w: 40, h: 1050 },
      { x: 2400, y: 0, w: 40, h: 500 }, { x: 2400, y: 750, w: 40, h: 900 }, { x: 2400, y: 1900, w: 40, h: 500 }
    ],
    blocks: [
      { x: 500, y: 700, w: 160, h: 80 }, { x: 500, y: 1600, w: 160, h: 80 },
      { x: 1450, y: 300, w: 80, h: 400 }, { x: 1700, y: 900, w: 320, h: 80 }, { x: 1450, y: 1500, w: 80, h: 500 },
      { x: 1900, y: 1300, w: 80, h: 400 }, { x: 2100, y: 500, w: 200, h: 80 }, { x: 1700, y: 1950, w: 300, h: 80 },
      { x: 2900, y: 700, w: 120, h: 120 }, { x: 2900, y: 1600, w: 120, h: 120 }, { x: 3200, y: 1150, w: 120, h: 120 }
    ],
    covers: [
      { x: 800, y: 1000, w: 60, h: 24 }, { x: 800, y: 1400, w: 60, h: 24 }, { x: 350, y: 1180, w: 24, h: 60 },
      { x: 1650, y: 1200, w: 24, h: 60 }, { x: 2150, y: 1000, w: 60, h: 24 }, { x: 1300, y: 600, w: 60, h: 24 },
      { x: 2650, y: 1000, w: 24, h: 60 }, { x: 2650, y: 1400, w: 24, h: 60 }, { x: 3100, y: 900, w: 60, h: 24 },
      { x: 3100, y: 1500, w: 60, h: 24 }, { x: 3450, y: 1200, w: 24, h: 60 }
    ],
    pickups: [p(700, 1200), p(1800, 1200), p(3000, 1200), p(2700, 300)]
  }),
  start: p(250, 1200),
  objective: { type: "eliminate", victory: "Полигон пройден!" },
  messages: [
    { at: 0.6, text: "Миссия: пройди учебный полигон «Тренажёра»" },
    { at: 5, from: CAST.kronverk, text: "Ты внутри. Всё вокруг — программа, но урон настоящий: танк связан с креслом" },
    { at: 18, from: CAST.kronverk, text: "Мигающие клетки пола — сбои. Пока они безобидны. Пока" }
  ],
  waves: [
    // Стрельбище
    { at: 0, enemies: [e("turret", 950, 600), e("turret", 950, 1800), e("scout", 900, 1200, "guard", 400)] },
    // Лабиринт
    { at: 0, enemies: [e("trooper", 1700, 700, "guard", 380), e("scout", 1600, 1700, "guard", 380), e("shotgun", 2050, 1200, "guard", 320)] },
    { zone: { x: 1150, y: 1200, r: 220 }, checkpoint: p(1000, 1200), from: CAST.kronverk, text: "Учебный лабиринт. Копии машин сидят за углами — не лезь вслепую", enemies: [] },
    // Арена
    { at: 0, enemies: [
      e("trooper", 3000, 1000, "guard", 420), e("heavy", 3250, 1450, "guard", 420), e("scout", 3100, 600, "guard", 420),
      e("mortar", 3300, 1850, "guard", 450)
    ] },
    { zone: { x: 2250, y: 1200, r: 520 }, checkpoint: p(2200, 1200), from: CAST.gaika, text: "…кто здесь?.. Искра?.. …не ходи за мной… здесь всё…", enemies: [] },
    { zone: { x: 2600, y: 1200, r: 300 }, from: CAST.gaika, text: "Искра! Это я — меня затянуло сюда вместе с танком. Держись рядом, подлатаю!", enemies: [],
      allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 2560, y: 1050 }] },
    { zone: { x: 2900, y: 1200, r: 320 }, delay: 6, text: "Сбой: машины копируются!", enemies: [e("trooper", 3500, 300, "hunt"), e("scout", 3500, 2100, "hunt")] },
    { zone: { x: 2900, y: 1200, r: 320 }, delay: 14, from: CAST.gaika, text: "Мой луч чинит своих. Побило — держись ближе ко мне", enemies: [] }
  ]
};

// 2. Шахта: учебная шахта прыжков — вид сбоку (js/side.js). Снизу вверх: лестница полок, лифты, полки-сбои,
// наверху зал с охраной — выход открывается, когда она сбита.
// Полки: L(x, верх, ширина), сбой — blink; on(x, верх) — точка, где стоит танк на полке с этим верхом.
const L = (x, y, w, blink) => ({ x, y, w, ...(blink ? { blink } : {}) });
const on = (x, top) => p(x, top - 26);
// Соседние полки-сбои появляются по очереди с секундным нахлёстом: успеваешь перепрыгнуть, если не мешкаешь
const flicker = (offset) => ({ period: 4.2, on: 2.9, offset });
const simShaft = {
  id: "glitch-2",
  title: "Шахта",
  brief: "Учебная шахта прыжков: здесь всё повёрнуто набок. Поднимайся по полкам и лифтам наверх. W, ↑ (B или «вверх» на геймпаде) — прыжок, «вниз» — спрыгнуть с полки. Модули работают по горизонтали: рывок — даже в воздухе, «Прыжок» — высокий и двойной. Розовые полки — сбои: мигают и пропадают. Выход наверху откроется, когда сбита охрана зала.",
  story: [
    "Под полигоном «Тренажёра» — учебная шахта. Отец Гайки построил её, чтобы машины учились прыгать: здесь «верх» — это верх, а внизу — пустота.",
    "Кронверк: «Твой танк в шахте будет прыгать — „Тренажёр“ так переписывает правила. Гайку утянуло наверх. Поднимайся за ней»."
  ],
  storyAfter: "Выход из шахты вывел на ленту огромного конвейера. Где-то впереди мигнул зелёный луч — танк Гайки! «Искра… лента… не отставай, она сама везёт…» — и связь снова оборвалась.",
  lives: 6,
  star3: { type: "time", value: 420 },
  map: simMap({
    id: "glitch-2", label: "Учебная шахта", width: 2400, height: 4400, glitch: 0.3, side: true,
    blocks: [
      { x: 0, y: 4360, w: 2400, h: 40 }, // дно шахты
      { x: 400, y: 3160, w: 2000, h: 40 }, // перекрытие 1 (проём слева)
      { x: 0, y: 1960, w: 1850, h: 40 }, // перекрытие 2 (проём справа)
      { x: 0, y: 920, w: 1750, h: 40 }, // пол зала (проём справа)
      { x: 600, y: 440, w: 500, h: 40 } // площадка выхода
    ],
    ledges: [
      // Лестница полок: вправо, потом влево к проёму
      L(500, 4240, 330), L(900, 4120, 330), L(1300, 4000, 330), L(1700, 3880, 300), L(1970, 3760, 380),
      L(1600, 3640, 330), L(1100, 3520, 430), L(600, 3400, 430), L(150, 3280, 380),
      // Между лифтами
      L(1160, 2560, 490), L(1810, 2080, 440),
      // Полки-сбои (розовые) вперемешку с целыми
      L(1300, 1845, 360, flicker(0)), L(900, 1730, 360, flicker(3.2)), L(500, 1615, 360),
      L(150, 1500, 330, flicker(1.5)), L(500, 1385, 360, flicker(0.5)), L(900, 1270, 360),
      L(1300, 1155, 360, flicker(2)), L(1700, 1040, 360),
      // Зал
      L(200, 800, 350), L(600, 680, 330), L(200, 560, 350), L(1300, 800, 300), L(1000, 680, 250)
    ],
    lifts: [
      { x: 1000, w: 160, y1: 3160, y2: 2560, period: 10 },
      { x: 1650, w: 160, y1: 2560, y2: 2080, period: 9, offset: 3 }
    ],
    pickups: [p(2200, 3730), p(1350, 2530), p(700, 1585), p(400, 530)]
  }),
  start: p(150, 4320),
  objective: { type: "climb", exit: { x: 850, y: 380, r: 90 }, opened: "Охрана зала сбита — выход открыт!", victory: "Шахта пройдена!" },
  messages: [
    { at: 0.6, text: "Миссия: поднимись по учебной шахте" },
    { at: 3, from: CAST.kronverk, text: "Здесь „верх“ — это верх. W или ↑ — прыжок, пробел — модуль, как обычно" },
    { at: 14, from: CAST.kronverk, text: "Стой на полке и жми „вниз“ — спрыгнешь. Целиться можно куда угодно" }
  ],
  waves: [
    // Лестница
    { at: 0, enemies: [e("trooper", 1450, 3974, "guard", 140), e("scout", 1250, 3494, "guard", 160), e("turret", 2200, 3736)] },
    { at: 0, enemies: [e("trooper", 750, 3374, "guard", 150)] },
    { zone: { x: 2150, y: 3740, r: 220 }, checkpoint: on(2150, 3760), enemies: [] },
    // Лифты
    { zone: { x: 600, y: 3100, r: 160 }, checkpoint: p(600, 3120), from: CAST.kronverk, text: "Лифты ходят сами. Встань на площадку — довезёт",
      enemies: [e("trooper", 1400, 2534, "guard", 150), e("turret", 2300, 3136), e("drone", 1500, 2700, "hunt"), e("drone", 600, 2600, "hunt")] },
    { zone: { x: 1400, y: 2540, r: 300 }, enemies: [e("lancer", 2050, 2054, "guard", 170), e("drone", 2200, 2300, "hunt")] },
    // Полки-сбои
    { zone: { x: 1200, y: 1920, r: 500 }, checkpoint: p(1500, 1920), from: CAST.gaika, text: "…розовые… не стой на них долго… они…",
      enemies: [e("turret", 700, 1591), e("trooper", 1100, 1244, "guard", 120), e("scout", 1900, 1014, "guard", 130)] },
    // Зал: охрана выхода
    { zone: { x: 1450, y: 860, r: 200 }, checkpoint: p(1600, 880), gate: true, from: CAST.kronverk, text: "Зал наверху. Сбей охрану — выход откроется",
      enemies: [
        e("heavy", 400, 894, "guard", 260), e("trooper", 800, 654, "guard", 120), e("shotgun", 1450, 774, "guard", 130),
        e("trooper", 1100, 654, "guard", 100), e("turret", 350, 534), e("drone", 1200, 500, "hunt")
      ] },
    { zone: { x: 850, y: 600, r: 260 }, delay: 2, from: CAST.gaika, text: "Искра!.. Я выше… лента… она тянет…", enemies: [] }
  ]
};

// 3. Конвейер: бегущий экран. Завеса сбоя ползёт слева направо — отстал, и она стирает танк. Карта — полосы: сверху
// (лента цеха), сбоку (портал — и танк уже прыгает), снова сверху, снова сбоку. Гайка догоняет в середине.
// В полосах сбоку пол — верх 1240 (FLOOR), ямы глубиной 200 с полкой-ступенькой внутри: упал — выберешься, но потеряешь время.
const FLOOR = 1240;
const floorBlock = (x, w) => ({ x, y: FLOOR, w, h: 1500 - FLOOR });
const pit = (x, w) => ({ x, y: 1440, w, h: 60 });
const simBelt = {
  id: "glitch-3",
  title: "Конвейер",
  brief: "Огромный учебный конвейер. Экран бежит сам: слева ползёт завеса сбоя — кто отстал, теряет броню, а враги за ней просто стираются. Розовые столбы — порталы: за ними вид меняется на «сбоку» и танк прыгает (W, ↑ или B на геймпаде), потом обратно. Доберись до выхода в конце ленты.",
  story: [
    "Шахта вывела на ленту огромного конвейера. «Тренажёр» гонял по ней машины, пока те не научатся воевать на ходу: стоять нельзя, «сбой» стирает отставших.",
    "Кронверк: «Лента меняет правила кусками — то сверху, то сбоку. Розовые столбы — порталы. И не оглядывайся: сзади ничего нет»."
  ],
  storyAfter: "В конце ленты Гайка затормозила у портала. «Искра, дальше я одна — там мои воспоминания, „Сбой“ собирает из них ловушку. Я пройду и открою тебе дверь». Портал вспыхнул зелёным и закрылся.",
  lives: 5,
  star3: { type: "time", value: 210 },
  map: simMap({
    id: "glitch-3", label: "Учебный конвейер", width: 8400, height: 1500, glitch: 0.35, viewHeight: 700,
    sideSpans: [{ x1: 2400, x2: 4600 }, { x1: 6400, x2: 8400 }],
    blocks: [
      // Полоса 1 (сверху): цех и воронка к порталу у пола
      { x: 700, y: 220, w: 120, h: 200 }, { x: 1150, y: 1150, w: 160, h: 160 }, { x: 1550, y: 260, w: 160, h: 140 },
      { x: 1250, y: 760, w: 100, h: 100 },
      { x: 2000, y: 0, w: 400, h: 1000 }, { x: 2000, y: FLOOR, w: 400, h: 1500 - FLOOR },
      // Полоса 2 (сбоку): пол, яма, лента, яма под полками-сбоями
      floorBlock(2400, 500), pit(2900, 250), floorBlock(3150, 700), pit(3850, 300), floorBlock(4150, 450),
      // Полоса 3 (сверху): арена с лентой против хода, снова воронка
      { x: 5000, y: 800, w: 160, h: 160 }, { x: 5450, y: 250, w: 140, h: 300 }, { x: 5750, y: 950, w: 200, h: 120 },
      { x: 6000, y: 0, w: 400, h: 1000 }, { x: 6000, y: FLOOR, w: 400, h: 1500 - FLOOR },
      // Полоса 4 (сбоку): финиш
      floorBlock(6400, 900), pit(7300, 250), floorBlock(7550, 850)
    ],
    ledges: [
      L(2960, 1340, 130), L(2600, 1080, 250), L(3300, 1060, 300), L(3600, 920, 260),
      L(3870, 1150, 120, flicker(0)), L(4010, 1110, 120, flicker(1.4)), L(3950, 1340, 140),
      L(7360, 1340, 130), L(6700, 1100, 260), L(7000, 980, 260, flicker(0.7)), L(7400, 1080, 300), L(7800, 1000, 300), L(8050, 880, 250)
    ],
    conveyors: [
      { x: 300, y: 560, w: 1600, h: 120, dir: "e" }, { x: 300, y: 920, w: 1600, h: 120, dir: "e" },
      { x: 3150, y: 1232, w: 700, h: 20, dir: "e", speed: 80 },
      { x: 4700, y: 420, w: 1250, h: 120, dir: "w" },
      { x: 6500, y: 1232, w: 750, h: 20, dir: "e", speed: 80 }
    ],
    covers: [
      { x: 900, y: 800, w: 24, h: 60 }, { x: 1700, y: 1150, w: 60, h: 24 }, { x: 5300, y: 1100, w: 60, h: 24 },
      { x: 5600, y: 700, w: 24, h: 60 }, { x: 5200, y: 300, w: 60, h: 24 }
    ],
    pickups: [p(1600, 1250), p(3500, 1200), p(5400, 800), p(7100, 1200)]
  }),
  start: p(200, 760),
  objective: { type: "run", exit: { x: 8250, y: 1150, r: 160 }, scroll: { speed: 100, delay: 6 },
    opened: "Охрана ленты сбита — портал выхода открыт!", victory: "Конвейер пройден!" },
  messages: [
    { at: 0.6, text: "Миссия: доберись до конца конвейера" },
    { at: 3, from: CAST.kronverk, text: "Слева идёт завеса сбоя. Отстанешь — сотрёт. Вперёд!" },
    { at: 16, from: CAST.kronverk, text: "Лента под гусеницами везёт сама — по ходу быстрее" }
  ],
  waves: [
    // Полоса 1
    { at: 0, enemies: [e("turret", 1000, 300), e("trooper", 1450, 760, "guard", 260), e("scout", 1700, 1100, "guard", 220), e("turret", 1850, 450)] },
    { zone: { x: 1900, y: 1120, r: 260 }, from: CAST.kronverk, text: "Розовый столб — портал. За ним танк прыгает: W или ↑", enemies: [] },
    // Полоса 2
    { zone: { x: 2400, y: 1150, r: 300 }, checkpoint: p(2500, 1200), enemies: [
      e("trooper", 3500, 1214, "guard", 160), e("turret", 3700, on(0, 920).y), e("scout", 2700, on(0, 1080).y, "guard", 90),
      e("drone", 3300, 800, "hunt")
    ] },
    { zone: { x: 3200, y: 1200, r: 200 }, from: CAST.gaika, text: "…Искра?.. Я впереди… держись ленты…", enemies: [e("shotgun", 4400, 1214, "guard", 120), e("drone", 4300, 900, "hunt")] },
    // Полоса 3: Гайка
    { zone: { x: 4700, y: 1150, r: 320 }, checkpoint: p(4800, 1150), from: CAST.gaika, text: "Искра! Нашла тебя! Еду рядом — подлатаю на ходу",
      allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 4900, y: 1000 }],
      enemies: [e("heavy", 5650, 700, "guard", 300), e("trooper", 5200, 400, "guard", 220), e("mortar", 5850, 300, "guard", 200), e("runner", 5500, 1150, "hunt")] },
    { zone: { x: 5300, y: 800, r: 500 }, delay: 4, from: CAST.gaika, text: "Верхняя лента едет назад — держись низа!", enemies: [e("drone", 6000, 1100, "hunt"), e("wasp", 5900, 600, "hunt")] },
    // Полоса 4: охрана выхода
    { zone: { x: 6500, y: 1150, r: 300 }, checkpoint: p(6550, 1200), gate: true, from: CAST.kronverk, text: "Портал выхода держит охрана. Сбей её — откроется",
      enemies: [
        e("heavy", 7900, 1214, "guard", 200), e("trooper", 7550, on(0, 1080).y, "guard", 110), e("turret", 7950, on(0, 1000).y),
        e("lancer", 8150, on(0, 880).y, "guard", 80), e("drone", 7600, 800, "hunt")
      ] },
    { zone: { x: 7300, y: 1150, r: 300 }, from: CAST.gaika, text: "Яма! Не падай — завеса сзади", enemies: [] }
  ]
};

// 4. Память: играем за Гайку (pilot). «Сбой» разорвал её воспоминания на острова над пустотой; между ними — только
// площадки-телепорты (js/teleports.js). Площадка острова заперта, пока не починена его машина (цель mend: ремонтный
// луч в машину с ключом). Мастерская → Лес (+ чердак с записью отца) → Цех → Дверь, у Двери — копии «Сбоя».
const simMemory = {
  id: "glitch-4",
  title: "Память",
  brief: "Ты — Гайка. «Сбой» разорвал её воспоминания на острова над пустотой. С острова на остров — только по площадкам-телепортам: встань и постой. Площадка заперта, пока не починишь машину острова — целься ремонтным лучом в машину с ключом. Луч чинит своих и жалит врагов, пробел — «Ремонт» себя.",
  story: [
    "А глубже в «Тренажёре» Гайка открыла глаза в отцовской мастерской. Верстак, станок, запах масла — только мастерская висела над пустотой, а за краем пола начиналась тьма.",
    "Гайка: «Это мои воспоминания. „Сбой“ собрал из них клетку. Папа всегда говорил: сломанное — чини. Значит, буду чинить. Искра, держись — я открою тебе дверь»."
  ],
  storyAfter: "Дверь открылась — за ней мигнул знакомый танк Искры. «Нашла тебя!» Гайка рванула навстречу, но пол под обеими пошёл крупными пикселями: «Сбой» тянул их в самый старый учебный модуль — первую версию «Тренажёра», восьмибитную.",
  lives: 6,
  star3: { type: "time", value: 360 },
  pilot: { name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2 },
  map: simMap({
    id: "glitch-4", label: "Память Гайки", width: 3800, height: 2700, glitch: 0.35,
    islands: [
      { x: 150, y: 1000, w: 750, h: 650, label: "Мастерская", tint: "rgba(255,179,71,.85)" },
      { x: 250, y: 150, w: 500, h: 450, label: "Чердак", tint: "rgba(232,211,160,.8)" },
      { x: 1150, y: 200, w: 1050, h: 850, label: "Лес", tint: "rgba(150,225,150,.8)" },
      { x: 2500, y: 1000, w: 1100, h: 850, label: "Цех", tint: "rgba(196,155,255,.85)" },
      { x: 1150, y: 1650, w: 1050, h: 850, label: "Дверь", tint: "rgba(255,106,213,.85)" }
    ],
    teleports: [
      { id: "a1", x: 820, y: 1570, to: "b0", lock: "m1" },
      { id: "b0", x: 1250, y: 960 },
      { id: "b2", x: 1240, y: 290, to: "e0" },
      { id: "e0", x: 660, y: 520, to: "b2" },
      { id: "b1", x: 2120, y: 960, to: "c0", lock: "m2" },
      { id: "c0", x: 2590, y: 1090 },
      { id: "c1", x: 2590, y: 1760, to: "d0", lock: "m3" },
      { id: "d0", x: 2110, y: 1740 }
    ],
    blocks: [
      // Мастерская: верстак и стеллажи
      { x: 560, y: 1330, w: 160, h: 60 }, { x: 230, y: 1180, w: 50, h: 160 },
      // Цех: станины
      { x: 2850, y: 1250, w: 160, h: 80 }, { x: 3150, y: 1100, w: 80, h: 200 }, { x: 2950, y: 1600, w: 200, h: 60 },
      // Дверь: колонны
      { x: 1500, y: 1900, w: 80, h: 80 }, { x: 1850, y: 2150, w: 80, h: 80 }, { x: 1500, y: 2300, w: 80, h: 80 }
    ],
    trees: [[1350, 500], [1550, 700], [1700, 350], [1450, 850, 48], [2000, 650], [1800, 900, 48], [2080, 300, 48]],
    covers: [
      { x: 1600, y: 500, w: 60, h: 24 }, { x: 2700, y: 1450, w: 24, h: 60 }, { x: 3400, y: 1300, w: 60, h: 24 },
      { x: 1700, y: 2000, w: 60, h: 24 }, { x: 2000, y: 2350, w: 24, h: 60 }
    ],
    pickups: [p(400, 350), p(560, 300), p(1950, 1000), p(3450, 1750), p(1300, 2050)]
  }),
  start: p(330, 1480),
  objective: {
    type: "mend",
    machines: [
      { id: "m1", label: "Станок отца", x: 420, y: 1130, w: 110, h: 70, fixed: "Станок отца ожил — площадка к Лесу открыта!" },
      { id: "m2", label: "Маяк", x: 1900, y: 470, w: 70, h: 90, fixed: "Маяк горит — площадка к Цеху открыта!" },
      { id: "m3", label: "Пульт Тренажёра", x: 3350, y: 1550, w: 120, h: 70, fixed: "Пульт на связи — площадка к Двери открыта!" }
    ],
    exit: { x: 1300, y: 2380, r: 90 },
    opened: "Копии сбиты — Дверь открыта!",
    victory: "Гайка вырвалась!"
  },
  messages: [
    { at: 0.6, text: "Миссия: почини машины островов и выберись к Двери" },
    { at: 3, from: CAST.gaika, text: "Станок отца… сломан. Луч — на него, и держи, пока полоса не станет полной" },
    { at: 16, from: CAST.gaika, text: "Мой луч чинит своих и жалит чужих. Побило — пробел, «Ремонт»" }
  ],
  waves: [
    // Мастерская
    { at: 7, from: CAST.sboy, text: "Куда ты, механик? Здесь же всё твоё", enemies: [e("runner", 820, 1100, "hunt"), e("scout", 800, 1250, "hunt")] },
    { on: "mend:m1", from: CAST.gaika, text: "Площадка у края ожила! Встань на неё и постой — перенесёт",
      allies: [{ id: "pupil", name: "Ученик", hull: "medium", weapon: "smoke", palette: 3, x: 560, y: 1480 }], enemies: [] },
    { on: "mend:m1", delay: 4, from: CAST.gaika, text: "Папин учебный танк! Подлатаю — будет прикрывать", enemies: [] },
    // Лес (выцветший — первый мир)
    { zone: { x: 1250, y: 960, r: 160 }, checkpoint: p(1300, 920), from: CAST.gaika, text: "Лес у Опушки… тот самый. Только цвета не те",
      enemies: [e("trooper", 1650, 600, "guard", 200), e("shotgun", 1950, 800, "guard", 160), e("mortar", 1500, 330, "guard", 120)] },
    { zone: { x: 1600, y: 600, r: 300 }, delay: 6, enemies: [e("drone", 2300, 200, "hunt"), e("drone", 1100, 150, "hunt")] },
    // Чердак — запись отца
    { zone: { x: 660, y: 520, r: 200 }, from: CAST.pavel, text: "«Дочка, если слышишь — „Тренажёр“ начал учиться сам. Я не успел его выключить. Не дай ему забрать машины»", enemies: [] },
    // Цех
    { zone: { x: 2590, y: 1090, r: 180 }, checkpoint: p(2650, 1150), from: CAST.sboy, text: "Твой отец строил меня. Я — его лучшая машина",
      enemies: [e("trooper", 3200, 1450, "guard", 220), e("scout", 2900, 1450, "guard", 200), e("medic", 3300, 1250, "guard", 200)] },
    { zone: { x: 3000, y: 1400, r: 400 }, delay: 8, enemies: [e("wasp", 3500, 1800, "hunt"), e("drone", 3600, 1000, "hunt")] },
    // Дверь
    { zone: { x: 2110, y: 1740, r: 180 }, checkpoint: p(2050, 1800), gate: true, from: CAST.sboy, text: "Останься. Здесь твой отец, здесь все, кого ты чинила",
      enemies: [e("lancer", 1400, 2150, "guard", 220), e("trickster", 1700, 2300, "guard", 200), e("trooper", 1350, 1850, "guard", 180), e("drone", 1200, 2450, "hunt")] },
    { zone: { x: 2110, y: 1740, r: 180 }, delay: 5, from: CAST.gaika, text: "Папа так не говорил. Ты — копия «Горна». И ты сломан", enemies: [] }
  ]
};

// 5. 8 бит: первая версия «Тренажёра». Картинка — крупные пиксели и 16 цветов (map.pixel). Комнаты-острова по очереди
// сверху и сбоку (sideSpans), двери — площадки-телепорты, запертые до зачистки комнаты (волны с unlock). Гайка — союзник.
// Комнаты сбоку: пол — блоки с верхом 900, ниже — пустота.
const sideRoomFloor = (x, w) => ({ x, y: 900, w, h: 150 });
const simPixel = {
  id: "glitch-5",
  title: "8 бит",
  brief: "Самый старый учебный модуль «Тренажёра» — первая версия, шестнадцать цветов. Комнаты по очереди: то сверху, то сбоку (там танк прыгает). Дверь комнаты — площадка у стены: откроется, когда комната зачищена, встань на неё и постой. Гайка рядом и чинит.",
  story: [
    "Пол рассыпался пикселями, и Искра с Гайкой оказались в первой версии «Тренажёра». Павел Гайдуков собрал её на старом заводском вычислителе: шестнадцать цветов, квадратные танки, двери-площадки.",
    "Гайка: «Это папин первый модуль! Каждая комната — урок: зачистил — дверь открылась. В конце — ядро. Там и сидит „Сбой“»."
  ],
  storyAfter: "Последняя дверь вывела в огромный пустой зал. Пиксели медленно сложились в силуэт — раскалённое ядро, как у «Горна», только из мигающих квадратов. «Наконец-то вы обе здесь», — сказал «Сбой».",
  lives: 5,
  star3: { type: "time", value: 300 },
  map: simMap({
    id: "glitch-5", label: "Модуль 1.0", width: 7000, height: 1200, glitch: 0.2, pixel: 0.34, viewHeight: 720,
    islands: [
      { x: 100, y: 150, w: 1100, h: 900, label: "1 · Сверху", tint: "#29adff" },
      { x: 1500, y: 150, w: 1200, h: 900, label: "2 · Сбоку", tint: "#ff6ad5" },
      { x: 3000, y: 150, w: 1100, h: 900, label: "3 · Лабиринт", tint: "#29adff" },
      { x: 4400, y: 150, w: 1100, h: 900, label: "4 · Башня", tint: "#ff6ad5" },
      { x: 5800, y: 150, w: 1100, h: 900, label: "5 · Ядро", tint: "#ffb347" }
    ],
    sideSpans: [{ x1: 1500, x2: 2700 }, { x1: 4400, x2: 5500 }],
    teleports: [
      { id: "r1o", x: 1130, y: 600, to: "r2i", lock: "r1" },
      { id: "r2i", x: 1580, y: 876 },
      { id: "r2o", x: 2630, y: 416, to: "r3i", lock: "r2" },
      { id: "r3i", x: 3080, y: 300 },
      { id: "r3o", x: 4030, y: 600, to: "r4i", lock: "r3" },
      { id: "r4i", x: 4480, y: 876 },
      { id: "r4o", x: 5430, y: 276, to: "r5i", lock: "r4" },
      { id: "r5i", x: 5880, y: 600 }
    ],
    blocks: [
      // 1: сверху
      { x: 500, y: 350, w: 80, h: 200 }, { x: 800, y: 650, w: 200, h: 80 }, { x: 900, y: 250, w: 80, h: 120 },
      // 2: сбоку — пол с ямой, площадка двери наверху
      sideRoomFloor(1500, 500), sideRoomFloor(2150, 550), { x: 2480, y: 440, w: 220, h: 30 },
      // 3: лабиринт
      { x: 3250, y: 150, w: 60, h: 550 }, { x: 3500, y: 450, w: 60, h: 600 }, { x: 3750, y: 150, w: 60, h: 550 },
      // 4: башня
      sideRoomFloor(4400, 1100), { x: 5300, y: 300, w: 200, h: 30 },
      // 5: ядро
      { x: 6200, y: 350, w: 100, h: 100 }, { x: 6200, y: 750, w: 100, h: 100 }, { x: 6550, y: 550, w: 80, h: 80 }
    ],
    ledges: [
      L(1750, 780, 250), L(2000, 660, 260, flicker(0)), L(2300, 560, 300),
      L(4800, 500, 350), L(5150, 400, 200, flicker(1))
    ],
    lifts: [{ x: 4650, w: 150, y1: 900, y2: 500, period: 8 }],
    covers: [{ x: 300, y: 400, w: 24, h: 60 }, { x: 6000, y: 400, w: 60, h: 24 }, { x: 6000, y: 780, w: 60, h: 24 }],
    pickups: [p(700, 900), p(2200, 876), p(3650, 900), p(5000, 474), p(6400, 600)]
  }),
  start: p(250, 600),
  objective: { type: "rooms", exit: { x: 6800, y: 600, r: 90 }, opened: "Ядро без охраны — выход открыт!", victory: "Модуль пройден!" },
  messages: [
    { at: 0.6, text: "Миссия: пройди комнаты старого модуля" },
    { at: 3, from: CAST.gaika, text: "Площадка у стены — дверь. Откроется, когда комната будет чиста" },
    { at: 12, from: CAST.kronverk, text: "Связь шумит… Вижу вас. Это первая версия: правила те же, картинка проще" }
  ],
  waves: [
    { at: 0, enemies: [], allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 330, y: 750 }] },
    // 1
    { at: 0, unlock: "r1", enemies: [e("trooper", 900, 500, "guard", 200), e("scout", 1000, 850, "guard", 200), e("turret", 1100, 300)] },
    // 2: сбоку
    { zone: { x: 1580, y: 876, r: 300 }, checkpoint: p(1620, 870), unlock: "r2", from: CAST.gaika, text: "Сбоку! Прыгай — W или ↑",
      enemies: [e("trooper", 2400, 876, "guard", 140), e("scout", 2450, 534, "guard", 90), e("turret", 2640, 876), e("drone", 2200, 400, "hunt")] },
    // 3: лабиринт
    { zone: { x: 3080, y: 300, r: 250 }, checkpoint: p(3100, 350), unlock: "r3", from: CAST.gaika, text: "Лабиринт. Папа любил ставить копии за углом",
      enemies: [e("shotgun", 3400, 850, "guard", 160), e("trooper", 3650, 300, "guard", 160), e("mortar", 3950, 950, "guard", 120), e("runner", 3900, 300, "hunt")] },
    // 4: башня
    { zone: { x: 4480, y: 876, r: 300 }, checkpoint: p(4520, 870), unlock: "r4", from: CAST.gaika, text: "Лифт! Дверь — на самом верху",
      enemies: [e("heavy", 5200, 876, "guard", 150), e("trooper", 5000, 474, "guard", 100), e("turret", 5340, 276), e("drone", 5000, 300, "hunt"), e("drone", 4700, 300, "hunt")] },
    // 5: ядро
    { zone: { x: 5880, y: 600, r: 250 }, checkpoint: p(5920, 600), gate: true, from: CAST.sboy, text: "Урок последний. Посмотрим, чему вас научили",
      enemies: [e("lancer", 6600, 350, "guard", 200), e("trickster", 6600, 850, "guard", 200), e("heavy", 6450, 600, "guard", 200), e("drone", 6800, 200, "hunt"), e("drone", 6800, 1000, "hunt")] }
  ]
};

// 6. Отладка: оборона пульта отладчика (Гайка в нём ищет, где у «Сбоя» ядро). Копии лезут из четырёх порталов
// по углам и с севера, пол всё чаще проваливается (glitchFloor, js/sboy.js).
const simDebug = {
  id: "glitch-6",
  title: "Отладка",
  brief: "«Сбой» закрылся бронёй из кода. Гайка подключилась к старому пульту отладчика — ей нужно 2:30, чтобы снять броню. Не подпускай копии к пульту. Пол проваливается: розовая рамка — через секунду там дыра, съезжай с неё.",
  story: [
    "Ядро «Сбоя» висело в пустом зале под бронёй из строчек кода: ни снаряд, ни луч его не брали. Зато у стены нашёлся пульт отладчика — Павел Гайдуков оставлял такие в каждом модуле.",
    "Гайка: «Папин отладчик! Дай мне две с половиной минуты — найду, где у него ядро, и сниму броню. Только не подпускай копии к пульту»."
  ],
  storyAfter: "Пульт пискнул: «Отладка завершена». Броня «Сбоя» осыпалась пикселями — ядро открыто. «Он будет ломать всё: правила, пол, даже управление, — сказала Гайка. — Но теперь его можно бить».",
  lives: 5,
  star3: { type: "time", value: 150 },
  glitchFloor: { from: 15, every: [8, 4], count: [1, 3], ramp: 120 },
  map: simMap({
    id: "glitch-6", label: "Зал отладчика", width: 3200, height: 2400, glitch: 0.45,
    blocks: [
      { x: 900, y: 700, w: 160, h: 80 }, { x: 2140, y: 700, w: 160, h: 80 }, { x: 900, y: 1620, w: 160, h: 80 }, { x: 2140, y: 1620, w: 160, h: 80 },
      { x: 1560, y: 450, w: 80, h: 160 }, { x: 1560, y: 1800, w: 80, h: 160 }
    ],
    covers: [
      { x: 1400, y: 1050, w: 60, h: 24 }, { x: 1740, y: 1050, w: 60, h: 24 }, { x: 1400, y: 1330, w: 60, h: 24 }, { x: 1740, y: 1330, w: 60, h: 24 },
      { x: 1250, y: 1180, w: 24, h: 60 }, { x: 1930, y: 1180, w: 24, h: 60 }
    ],
    teleports: [
      { id: "nw", x: 330, y: 280 }, { id: "ne", x: 2870, y: 280 }, { id: "sw", x: 330, y: 2120 }, { id: "se", x: 2870, y: 2120 },
      { id: "n", x: 1650, y: 200 }, { id: "s", x: 1600, y: 2250 }
    ],
    pickups: [p(1600, 900), p(1600, 1500), p(600, 1200), p(2600, 1200)]
  }),
  start: p(1600, 1450),
  objective: { type: "defend", duration: 150, victory: "Броня «Сбоя» снята!", lost: "Пульт разбит — Гайку выбросило из отладчика",
    depot: { x: 1600, y: 1200, w: 140, h: 90, health: 160, label: "Пульт отладчика", style: "terminal" } },
  messages: [
    { at: 0.6, text: "Миссия: удержи пульт отладчика 2:30" },
    { at: 4, from: CAST.gaika, text: "Я в пульте. Копии полезут из порталов по углам — встречай их на подходе" },
    { at: 17, from: CAST.kronverk, text: "Пол сыплется! Розовая рамка — через секунду там дыра. Съезжай с неё" },
    { at: 75, from: CAST.gaika, text: "Половина! Вижу ядро… оно прячется в правилах. Держитесь!" },
    { at: 130, from: CAST.gaika, text: "Ещё чуть-чуть! Снимаю последний слой!" }
  ],
  waves: [
    // «Ученик» — учебный танк отца из «Памяти»: Гайка взяла его с собой
    { at: 1, from: CAST.gaika, text: "Ученик, прикрой Искру!", enemies: [], allies: [{ id: "pupil", name: "Ученик", hull: "medium", weapon: "smoke", palette: 3, x: 1500, y: 1450 }] },
    { at: 8, every: 32, enemies: [e("trooper", 330, 330, "siege"), e("scout", 420, 280, "hunt")] },
    { at: 16, every: 40, enemies: [e("shotgun", 2870, 330, "siege"), e("scout", 2780, 280, "hunt")] },
    { at: 24, every: 40, enemies: [e("trooper", 330, 2070, "siege"), e("scout", 420, 2120, "hunt")] },
    { at: 32, every: 40, enemies: [e("lancer", 2870, 2070, "hunt"), e("scout", 2780, 2120, "hunt")] },
    { at: 60, every: 55, from: CAST.sboy, text: "Отладчик? Смешно. Я сам себя отлажу", enemies: [e("heavy", 1650, 260, "siege"), e("medic", 1750, 220, "siege")] },
    { at: 95, every: 40, enemies: [e("drone", 1600, 2250, "hunt"), e("drone", 1500, 2250, "hunt"), e("wasp", 1700, 2250, "hunt")] }
  ]
};

// 7. Сбой — босс DLC. Арена: сверху, а во второй фазе — вид сбоку (пол — нижняя полоса, полки над ним).
const sboyArena = { x: 1400, y: 700, floor: 1560 };
const simBoss = {
  id: "glitch-7",
  title: "Сбой",
  brief: "Ядро «Сбоя» открыто. Три фазы: сверху — веера и провалы пола; потом арена переворачивается набок — прыгай через ударные волны по полу (W, ↑ или B); в конце правила сыплются: управление на 3 с меняется наоборот (с предупреждением), появляются ложные копии твоего танка. Гайка с тобой весь бой: чинит броню и латает пол вокруг себя — держись ближе к ней.",
  story: [
    "Броня осыпалась. Ядро «Сбоя» висело посреди зала — квадратное, из мигающих пикселей, и смотрело прямо на Искру.",
    "Сбой: «Я — лучшая машина Павла Гайдукова. Я учусь быстрее вас. Я перепишу правила, пока вы стреляете»."
  ],
  storyAfter: "«Сбой» рассыпался на квадраты, а квадраты — на ноли. В тишине зала осталась одна строчка — последняя запись Павла Гайдукова: «Если ты это читаешь, дочка, — ты справилась. Я горжусь тобой». Искра и Гайка открыли глаза в креслах пилотов. Гайка долго смотрела на погасший экран, потом выключила «Тренажёр» — насовсем.",
  // Катсцена после победы (тёмный экран, окно диалога, грустная музыка) — до итогов миссии
  outro: [
    [CAST.gaika, "Искра… ты слышала? Это был его голос. Папин."],
    [CAST.gaika, "Он строил „Тренажёр“, чтобы машины учились. Не воевать — учиться. А потом „Тренажёр“ начал учиться сам, и папа не успел его выключить."],
    [CAST.gaika, "Знаешь, что я видела в „Памяти“? Его мастерскую. Кружку с отбитой ручкой. Верстак, за которым он учил меня держать ключ на десять."],
    [CAST.gaika, "„Сбой“ собрал всё это, чтобы я осталась. И я почти осталась. Там папа был — пусть ненастоящий, из квадратиков."],
    [CAST.gaika, "А здесь только погасший экран."],
    [CAST.gaika, "Я выключила „Тренажёр“ насовсем. Это правильно, я знаю. Просто это было последнее, что от него осталось."],
    [CAST.gaika, "«Ты справилась. Я горжусь тобой». Он записал это заранее, Искра. Он знал, что я приду."],
    [CAST.gaika, "…Ладно. Солдаты не плачут."],
    [CAST.gaika, "Пойдём. Бор наверняка ворчит, что мы час просидели в креслах. А у меня полный ангар сломанных танков — и каждый можно починить."],
    [CAST.gaika, "Спасибо, что не отпустила меня там, внутри."]
  ],
  lives: 6,
  star3: { type: "time", value: 300 },
  map: simMap({
    id: "glitch-7", label: "Ядро «Тренажёра»", width: 2800, height: 1700, glitch: 0.6, flippable: true, viewHeight: 820,
    blocks: [{ x: 0, y: sboyArena.floor, w: 2800, h: 1700 - sboyArena.floor }],
    covers: [
      { x: 600, y: 500, w: 60, h: 24 }, { x: 2140, y: 500, w: 60, h: 24 }, { x: 880, y: 860, w: 24, h: 60 }, { x: 1896, y: 860, w: 24, h: 60 }
    ],
    // Полки для вида сбоку: подъём по 140–150 пикс., щели не шире 90 — допрыгивает и тяжёлый корпус без модулей
    ledges: [
      L(220, 1410, 380), L(640, 1270, 320), L(420, 1130, 260),
      L(2200, 1410, 380), L(1840, 1270, 320), L(2120, 1130, 260),
      L(1050, 1130, 700), L(1200, 990, 400)
    ],
    pickups: [p(300, 300), p(2500, 300), p(300, 1300), p(2500, 1300)]
  }),
  start: p(1400, 1350),
  objective: { type: "boss", victory: "«Сбой» стёрт!" },
  messages: [
    { at: 0.6, text: "Миссия: сотри «Сбой»" },
    { at: 4, from: CAST.kronverk, text: "Розовые рамки на полу — провалы. Веера уводи в сторону, кольцо — через просвет" }
  ],
  waves: [
    { at: 0, enemies: [{ type: "sboy", x: sboyArena.x, y: sboyArena.y, floor: sboyArena.floor,
      corners: [p(200, 200), p(2600, 200), p(200, 1400), p(2600, 1400)] }] }
  ]
};

// Миры. relic — какая вещь спрятана в каждой миссии мира; quests — задания мира (см. js/worldquests.js).
const ALL_WORLDS = [
  {
    id: "forest",
    title: "Лес",
    relic: { name: "Резной знак лесника", kind: "sign" },
    missions: [edgeOfForest, sawmill, convoy, glades, fortress, dreadnought],
    quests: [
      { id: "relics", type: "relics", title: "Тропы лесника", text: "Найти все резные знаки лесника — по одному спрятано в каждой миссии" },
      { id: "side", type: "side", count: 18, title: "Правая рука капитана", text: "Сделать 18 доп. заданий в Лесу" },
      { id: "aces", type: "sideType", side: "ace", title: "Гроза асов", text: "Сбить всех асов Леса" },
      { id: "kills", type: "kills", count: 150, title: "Лес без машин", text: "Сбить 150 машин «Кронверка» в Лесу" },
      { id: "stars", type: "stars", count: 15, title: "Звёздный лес", text: "Собрать 15 звёзд в Лесу" }
    ]
  },
  {
    id: "desert",
    title: "Пустыня",
    relic: { name: "Черепок древней карты", kind: "shard" },
    missions: [dustyRoad, oreConvoy, oasis, deepMine, windCanyon, anvil],
    quests: [
      { id: "relics", type: "relics", title: "Древняя карта", text: "Собрать все черепки древней карты — по одному в каждой миссии" },
      { id: "side", type: "side", count: 18, title: "Знаток каньонов", text: "Сделать 18 доп. заданий в Пустыне" },
      { id: "rescue", type: "sideType", side: "rescue", title: "Никого не бросаем", text: "Спасти всех подбитых в Пустыне" },
      { id: "guns", type: "kills", enemies: ["howitzer", "turret", "rocketTurret"], count: 12, title: "Тишина в каньонах", text: "Сбить 12 турелей и гаубиц в Пустыне" },
      { id: "stars", type: "stars", count: 15, title: "Звёзды песков", text: "Собрать 15 звёзд в Пустыне" }
    ]
  },
  {
    id: "winter",
    title: "Зима",
    relic: { name: "Метеозонд", kind: "probe" },
    missions: [pass, iceLake, lodge, northman, poleAntennas, blizzard],
    quests: [
      { id: "relics", type: "relics", title: "Метеозонды Бурого", text: "Найти все упавшие метеозонды — по одному в каждой миссии" },
      { id: "side", type: "side", count: 18, title: "Полярник", text: "Сделать 18 доп. заданий в Зиме" },
      { id: "drones", type: "kills", enemies: ["drone"], count: 60, title: "Дроноборец", text: "Сбить 60 дронов в Зиме" },
      { id: "aces", type: "sideType", side: "ace", title: "Гроза асов", text: "Сбить всех асов Зимы" },
      { id: "stars", type: "stars", count: 15, title: "Северное сияние", text: "Собрать 15 звёзд в Зиме" }
    ]
  },
  {
    id: "factory",
    title: "Завод",
    relic: { name: "Жетон рабочего", kind: "token" },
    missions: [checkpoint, adminBuilding, sortingYard, slagChannels, pressHall, gornHall],
    quests: [
      { id: "relics", type: "relics", title: "Жетоны рабочих", text: "Найти все жетоны рабочих — по одному спрятано в каждой миссии" },
      { id: "side", type: "side", count: 18, title: "Мастер цеха", text: "Сделать 18 доп. заданий на Заводе" },
      { id: "repairers", type: "kills", enemies: ["repairer"], count: 30, title: "Без запчастей", text: "Сбить 30 «Ремонтников» на Заводе" },
      { id: "aces", type: "sideType", side: "ace", title: "Гроза асов", text: "Сбить всех асов Завода" },
      { id: "stars", type: "stars", count: 15, title: "Звёзды над трубами", text: "Собрать 15 звёзд на Заводе" }
    ]
  },
  {
    id: "xmas",
    title: "Рождество",
    // DLC: отдельный раздел меню, своя цепочка миссий — открыт сразу, не ждёт основной кампании
    dlc: true,
    relic: { name: "Ёлочная игрушка", kind: "toy" },
    missions: [christmasEve, fair, stolenGifts, sleighPath, hillStars, bubenets],
    quests: [
      { id: "relics", type: "relics", title: "Игрушки на ёлку", text: "Найти все старинные ёлочные игрушки — по одной в каждой миссии" },
      { id: "side", type: "side", count: 18, title: "Добрые дела", text: "Сделать 18 доп. заданий в Рождестве" },
      { id: "snowmen", type: "kills", enemies: ["snowman"], count: 20, title: "Оттепель", text: "Растопить 20 снеговиков-турелей" },
      { id: "rescue", type: "sideType", side: "rescue", title: "Все дома к празднику", text: "Спасти всех подбитых в Рождестве" },
      { id: "stars", type: "stars", count: 15, title: "Рождественская звезда", text: "Собрать 15 звёзд в Рождестве" }
    ]
  },
  {
    id: "glitch",
    title: "Сбой",
    // DLC про Гайку: своя цепочка, но открывается только после победы над «Горном». Награда — модуль «Прыжок»
    // (campaign.js, MODULE_REWARDS).
    dlc: true,
    requires: "factory-6",
    relic: { name: "Обрывок старой фотографии", kind: "photo" },
    missions: [simEntry, simShaft, simBelt, simMemory, simPixel, simDebug, simBoss],
    quests: [
      { id: "relics", type: "relics", title: "Семейный альбом", text: "Найти все обрывки старой фотографии — по одному в каждой миссии" },
      { id: "side", type: "side", count: 21, title: "Отладчик", text: "Сделать 21 доп. задание в «Сбое»" },
      { id: "rescue", type: "sideType", side: "rescue", title: "Папины ученики", text: "Спасти все учебные танки в «Сбое»" },
      { id: "drones", type: "kills", enemies: ["drone"], count: 25, title: "Тихое небо", text: "Сбить 25 дронов в «Сбое»" },
      { id: "stars", type: "stars", count: 15, title: "Чистый код", text: "Собрать 15 звёзд в «Сбое»" }
    ]
  }
];

// Недостроенный мир (wip) виден только с ?unlock=all — для проверки; остальным он пока в «Скоро».
const SHOW_WIP = typeof location !== "undefined" && new URLSearchParams(location.search).get("unlock") === "all";
export const WORLDS = ALL_WORLDS.filter((world) => !world.wip || SHOW_WIP);

// Следующие миры — пока только названия для меню.
export const UPCOMING_WORLDS = ALL_WORLDS.filter((world) => world.wip && !SHOW_WIP).map((world) => world.title);

// Разновидности врагов: в каждом мире свой набор новых машин (ENEMY_TYPES в campaign.js). Каждый третий
// разведчик/стрелок из волн становится одной из них (as — кем он был: охоты доп. заданий считают и его).
const VARIETY = {
  forest: ["runner", "jumper", "harpooner", "engineer"],
  desert: ["wasp", "lancer", "bomber", "smoker"],
  winter: ["trickster", "medic", "jammer", "bastion"],
  factory: ["berserk", "harpooner", "wasp", "jammer", "engineer"],
  xmas: ["runner", "trickster", "medic", "berserk", "bomber"],
  glitch: ["runner", "wasp", "lancer", "jumper"]
};
for (const world of ALL_WORLDS) {
  const pool = VARIETY[world.id] || [];
  world.missions.forEach((mission, index) => {
    let seen = 0;
    let used = index;
    for (const wave of mission.waves || []) {
      wave.enemies = (wave.enemies || []).map((spec) => {
        if (!pool.length || (spec.type !== "scout" && spec.type !== "trooper") || spec.follow) return spec;
        seen += 1;
        if (seen % 3 !== 2) return spec;
        const type = pool[used % pool.length];
        used += 1;
        return { ...spec, type, as: spec.type };
      });
    }
  });
}

// Доп. задания и находки — прямо в миссии, чтобы их видели и меню миров, и бой.
for (const world of WORLDS) {
  for (const mission of world.missions) {
    mission.side = [...(SIDE_QUESTS[mission.id] || []), ...(MORE_SIDE_QUESTS[mission.id] || []), ...(SIM_SIDE_QUESTS[mission.id] || [])];
    if (RELICS[mission.id]) mission.relic = { ...RELICS[mission.id], ...world.relic };
    // Сцены-диалоги перед миссией и после первой победы (js/dialogs.js)
    const dialog = DIALOGS[mission.id];
    if (dialog) {
      mission.dialog = dialog.before || null;
      mission.dialogAfter = dialog.after || null;
    }
    clearSideSites(mission.map, mission);
  }
}

// chain — цепочка открытия: основная кампания одна на все миры, у каждого DLC своя.
// requires — миссия, после победы в которой открывается первая миссия мира (DLC «Сбой» ждёт «Горна»).
export const MISSIONS = WORLDS.flatMap((world) => world.missions.map((mission) => ({
  ...mission, world: world.id, dlc: Boolean(world.dlc), chain: world.dlc ? world.id : "main", requires: world.requires || null
})));
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((mission) => [mission.id, mission]));
