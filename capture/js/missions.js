// --- КАМПАНИЯ: МИРЫ, КАРТЫ И МИССИИ ---
// Здесь только данные. Как они оживают (волны, цели, звёзды) — в campaign.js.
//
// Волна (waves) появляется, когда выполнено её условие:
//   at: 12          — на 12-й секунде миссии;
//   afterClear: true — все прошлые волны вышли и врагов не осталось;
//   on: "route:3"   — по событию миссии (грузовик доехал до 3-й точки, взяли флаг…);
//   zone: {x,y,r}   — игрок въехал в круг.
// delay — подождать ещё столько секунд, every — повторять волну, limit — сколько раз.
//
// Две версии миссии (missionVersion): обычный бой — минут на 5–8, с двумя доп. заданиями (MAIN_SIDE), и «Полный бой» —
// длинный, со всеми врагами и заданиями; открывается после первой победы. Только для полного боя: враг more(…) вместо
// e(…), волна или реплика с full: true; inFull: { … } — что в полном бою другое (время волны, сколько держаться).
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
import { TEXT } from "./texts.js";
import { buildUnder } from "./under.js";
import { desertScenes, forestScenes, winterScenes } from "./boss-scenes.js";

export const CAST = {
  iskra: TEXT.cast.iskra, // героиня — водитель последнего исправного танка (это игрок); говорит в сценах (js/dialogs.js)
  bor: TEXT.cast.bor,      // капитан Ольха Бор, командир отряда, на связи; в «Лесопилке» воюет рядом
  gaika: TEXT.cast.gaika,  // механик отряда, чинит и разгадывает машины «Кронверка»
  ezh: TEXT.cast.ezh,       // союзный экипаж, появляется в «Трёх полянах»
  strizh: TEXT.cast.strizh, // союзный экипаж, появляется в «Трёх полянах»
  soyka: TEXT.cast.soyka,  // проводница из каньонов, мир «Пустыня»
  buryi: TEXT.cast.buryi,  // старый полярник на тягаче, знает перевал; мир «Зима»
  tikhon: TEXT.cast.tikhon,  // фонарщик городка Звонец, зажигает огни; мир «Рождество»
  kronverk: TEXT.cast.kronverk, // Аркадий Кронверк, хозяин завода, заперт машинами снаружи; мир «Завод»
  gorn: TEXT.cast.gorn,     // ядро завода, босс мира «Завод»: говорит сам
  sboy: TEXT.cast.sboy,     // копия «Горна» в «Тренажёре», босс DLC «Сбой»
  pavel: TEXT.cast.pavel, // отец Гайки, построил «Тренажёр»; в DLC — старые записи
  kolibri: TEXT.cast.kolibri, // вожак «Чёрных» (DLC «Защитница Пустошей»), друг детства Сойки
  pastukh: TEXT.cast.pastukh  // «Пастух» — командный тягач «Кронверка», говорит по радио (DLC «Защитница Пустошей»)
};

// Как выглядит реплика по рации (js/ui.js, всплывающее сообщение): кто это, значок и цвет рамки.
// Сообщение «Имя: текст» с именем из этой таблицы показывается карточкой говорящего, без имени — подсказкой.
// avatar — круглая аватарка (images/persons/avatars/, 256×256, вырезана из портрета images/persons/*.jpeg);
// icon — запасной значок, если картинка не загрузилась.
const avatar = (file) => "images/persons/avatars/" + file + ".jpg";
export const SPEAKERS = {
  [CAST.iskra]: { role: TEXT.roles["iskra.role"], icon: "✦", color: "#ff8a5c", avatar: avatar("iskra") },
  [CAST.bor]: { role: TEXT.roles["bor.role"], icon: "★", color: "#6fb7ff", avatar: avatar("bor") },
  [CAST.gaika]: { role: TEXT.roles["gaika.role"], icon: "🔧", color: "#ffb347", avatar: avatar("gaika") },
  [CAST.ezh]: { role: TEXT.roles["ezh.role"], icon: "◆", color: "#9be16b", avatar: avatar("ezh") },
  [CAST.strizh]: { role: TEXT.roles["strizh.role"], icon: "➶", color: "#6fe3dc", avatar: avatar("strizh") },
  [CAST.soyka]: { role: TEXT.roles["soyka.role"], icon: "☼", color: "#f2c86b", avatar: avatar("soyka") },
  [CAST.buryi]: { role: TEXT.roles["buryi.role"], icon: "❄", color: "#cfe3f5", avatar: avatar("buryi") },
  [CAST.tikhon]: { role: TEXT.roles["tikhon.role"], icon: "✦", color: "#ffd84a", avatar: avatar("tikhon") },
  [CAST.kronverk]: { role: TEXT.roles["kronverk.role"], icon: "⚙", color: "#c49bff", avatar: avatar("kronverk") },
  [CAST.gorn]: { role: TEXT.roles["gorn.role"], icon: "◉", color: "#ff7a2e", avatar: avatar("gorn") },
  [CAST.sboy]: { role: TEXT.roles["sboy.role"], icon: "⚠", color: "#ff6ad5", avatar: avatar("sboy") },
  [CAST.pavel]: { role: TEXT.roles["pavel.role"], icon: "📼", color: "#e8d3a0", avatar: avatar("pavel-gaydukov") },
  [CAST.kolibri]: { role: TEXT.roles["kolibri.role"], icon: "✧", color: "#9aa3b8", avatar: avatar("kolibri") },
  [CAST.pastukh]: { role: TEXT.roles["pastukh.role"], icon: "⚙", color: "#e3b24a", avatar: avatar("pastukh") }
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

// Ближе ли точка к линии (дорога, река, обрыв), чем limit: то же, что «расстояние до линии < limit», но быстро.
// Генератор расставляет тысячи деревьев и кустов и для каждого проверяет все дороги и реки, а сглаженная дорога —
// это сотни отрезков; при загрузке игры так строятся все карты кампании, и это была большая часть запуска.
// Линия разбита на куски по 16 отрезков с рамками: кусок, чья рамка дальше limit, пропускаем целиком — результат тот же.
const PATH_CHUNK = 16;
const pathChunks = new WeakMap();
function chunksOf(path) {
  let chunks = pathChunks.get(path);
  if (chunks) return chunks;
  chunks = [];
  for (let start = 1; start < path.length; start += PATH_CHUNK) {
    const end = Math.min(path.length, start + PATH_CHUNK);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let index = start - 1; index < end; index += 1) {
      const point = path[index];
      left = Math.min(left, point.x);
      top = Math.min(top, point.y);
      right = Math.max(right, point.x);
      bottom = Math.max(bottom, point.y);
    }
    chunks.push({ start, end, left, top, right, bottom });
  }
  pathChunks.set(path, chunks);
  return chunks;
}

function pathWithin(x, y, path, limit) {
  for (const chunk of chunksOf(path)) {
    if (x < chunk.left - limit || x > chunk.right + limit || y < chunk.top - limit || y > chunk.bottom + limit) continue;
    for (let index = chunk.start; index < chunk.end; index += 1) {
      if (distanceToSegment(x, y, path[index - 1], path[index]) < limit) return true;
    }
  }
  return false;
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

// Река: широкая лента воды. Танки её не переезжают, снаряды перелетают. Переправа — по мостам и бродам.
// Вода собирается из квадратов вдоль русла; у мостов и бродов квадраты пропускаются.
// Брод (fords, T2: «Крепость на холме») — мелкое место поперёк русла: проезжий, рисуется песчаным дном.
const BRIDGE_SPAN = 150;
const FORD_SPAN = 130;

// Направление поперёк русла у точки (мост и брод кладутся поперёк)
function crossAngle(river, point) {
  let best = Infinity;
  let angle = 0;
  for (let index = 1; index < river.path.length; index += 1) {
    const a = river.path[index - 1];
    const b = river.path[index];
    const distance = distanceToSegment(point.x, point.y, a, b);
    if (distance < best) {
      best = distance;
      angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    }
  }
  return angle;
}

function riverParts(river) {
  const water = [];
  const bridges = [];
  const side = river.width * 0.8;
  const span = river.span || BRIDGE_SPAN;
  for (const bridge of river.bridges || []) {
    bridges.push({ x: bridge.x, y: bridge.y, angle: crossAngle(river, bridge), span, length: river.width + 56 });
  }
  const fords = (river.fords || []).map((ford) => ({ x: ford.x, y: ford.y, angle: crossAngle(river, ford), span: FORD_SPAN, length: river.width + 40 }));
  const crossings = [...bridges, ...fords];
  for (let index = 1; index < river.path.length; index += 1) {
    const a = river.path[index - 1];
    const b = river.path[index];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14);
    for (let step = 0; step < steps; step += 1) {
      const x = a.x + (b.x - a.x) * step / steps;
      const y = a.y + (b.y - a.y) * step / steps;
      if (crossings.some((crossing) => Math.hypot(x - crossing.x, y - crossing.y) < crossing.span / 2 + side / 2)) continue;
      water.push({ x: x - side / 2, y: y - side / 2, w: side, h: side, kind: "water", low: true });
    }
  }
  return { water, bridges, fords };
}

// Лес: деревья растут везде, кроме полян (clear), дорог (roads), рек и места вокруг построек.
// Бочки с топливом (UPDATE.md, U1): центр бочки → укрытие 34×34, ломается с 2 попаданий и взрывается
export const BARREL_SIZE = 34;
export function barrelCovers(list = []) {
  return list.map((spot) => ({
    kind: "barrel", explosive: true, health: 2,
    x: spot.x - BARREL_SIZE / 2, y: spot.y - BARREL_SIZE / 2, w: BARREL_SIZE, h: BARREL_SIZE
  }));
}

// Штабель брёвен (UPDATE.md, L2): { x, y, dx, dy, length, time } — центр штабеля 56×56 у дороги, куда катятся
// брёвна (dx, dy — одно из четырёх направлений), длина полосы и сколько секунд она лежит. Ломается с 2 попаданий
export const LOG_PILE_SIZE = 56;
export function logPileCovers(list = []) {
  return list.map((spot) => ({
    kind: "logPile", health: 2, roll: { dx: spot.dx || 0, dy: spot.dy || 0, length: spot.length || 200, time: spot.time || 20 },
    x: spot.x - LOG_PILE_SIZE / 2, y: spot.y - LOG_PILE_SIZE / 2, w: LOG_PILE_SIZE, h: LOG_PILE_SIZE
  }));
}

// Снежный козырёк над обрывом (UPDATE.md, V1): { x, y, w, slide: { y2, w2 }, pile: { x, y, rx, ry } } — центр
// козырька у кромки скалы. Ломается с 2 попаданий, и вниз сходит лавина: полоса от козырька (ширина w) до y2
// (ширина w2), потом на её месте лежит сугроб pile (js/combat.js, startAvalanche; js/terrain.js — в нём вязнешь)
export function corniceCovers(list = []) {
  return list.map((spot) => {
    const w = spot.w || 150;
    return {
      kind: "cornice", health: 2, x: spot.x - w / 2, y: spot.y - 20, w, h: 40,
      avalanche: { cx: spot.x, y0: spot.y, w0: w, y2: spot.slide.y2, w2: spot.slide.w2 || w * 3, pile: spot.pile }
    };
  });
}

// Ларёк с фейерверками (UPDATE.md, Y1): центр ларька → укрытие 44×36, ломается с 2 попаданий и взрывается салютом
export function fireworkCovers(list = []) {
  return list.map((spot) => ({ kind: "fireworks", explosive: true, health: 2, x: spot.x - 22, y: spot.y - 18, w: 44, h: 36 }));
}

// Карусель (UPDATE.md, Y3): центр → деревянный помост 124×124. Помост — низкое препятствие: не проехать, снаряды
// пролетают; их ловят кружащиеся лошадки и столб в середине (world.js, carouselHit). Не ломается
export const CAROUSEL_HALF = 62;
export function carouselCovers(list = []) {
  return list.map((spot) => ({
    kind: "carousel", low: true, unbreakable: true, cx: spot.x, cy: spot.y,
    x: spot.x - CAROUSEL_HALF, y: spot.y - CAROUSEL_HALF, w: CAROUSEL_HALF * 2, h: CAROUSEL_HALF * 2
  }));
}

// Особые объекты карты — одинаково в лесу, пустыне и зиме: бочки (U1), штабели брёвен (L2), ларьки с фейерверками (Y1),
// карусели (Y3), снежные козырьки (V1)
function specialCovers(spec) {
  return [...barrelCovers(spec.barrels), ...logPileCovers(spec.logPiles), ...fireworkCovers(spec.fireworks), ...carouselCovers(spec.carousels),
    ...corniceCovers(spec.cornices)];
}

export function forestMap(spec) {
  const {
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers: plainCovers = [],
    rocks = [], logs = [], pickups = [], points = [], gates = [], density = 0.62, spacing = 92
  } = spec;
  // Бочки с топливом (UPDATE.md, U1) — тоже укрытия, но взрываются (combat.js, fuelBlast)
  const covers = [...plainCovers.map((cover) => ({ kind: "crate", ...cover })), ...specialCovers(spec)];
  // Дороги и реки — плавные; kind дороги — покрытие (см. ROAD_KINDS в render.js), по умолчанию грунтовка.
  const roads = (spec.roads || []).map((road, index) => ({ kind: "dirt", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, seed: seed * 17 + index * 5, path: smoothPath(river.path) }));
  const random = makeRandom(seed);
  const solids = [...walls, ...houses, ...covers, ...rocks, ...logs, ...gates];
  const parts = rivers.map(riverParts);
  const bridges = parts.flatMap((part) => [...part.bridges, ...part.fords]);
  const fords = parts.flatMap((part) => part.fords);
  // Дерево, которое повалят поперёк дороги (B1, «Обоз»): по линии его падения лес не растёт
  // Мелкие ручьи (B3) — проезжие, как дорога: по ним лес не растёт
  const streams = (spec.streams || []).map((stream, index) => ({ ...stream, seed: seed * 13 + index * 3, path: smoothPath(stream.path) }));
  const fellLines = (spec.fells || []).map((fell) => [{ x: fell.x, y: fell.y }, { x: fell.x + Math.cos(fell.angle) * fell.length, y: fell.y + Math.sin(fell.angle) * fell.length }]);
  const trees = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.55;
      const centerY = y + (random() - 0.5) * spacing * 0.55;
      const size = 30 + Math.floor(random() * 9);
      if (centerX < 24 || centerY < 24 || centerX > width - 24 || centerY > height - 24) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => pathWithin(centerX, centerY, road.path, road.width / 2 + 26))) continue;
      if (rivers.some((river) => pathWithin(centerX, centerY, river.path, river.width / 2 + 30))) continue;
      // У моста — съезд с настила свободен
      if (bridges.some((bridge) => Math.hypot(centerX - bridge.x, centerY - bridge.y) < bridge.length / 2 + 40)) continue;
      if (fellLines.some((line) => pathWithin(centerX, centerY, line, 70))) continue;
      if (streams.some((stream) => pathWithin(centerX, centerY, stream.path, stream.width / 2 + 26))) continue;
      if (solids.some((rect) => centerX > rect.x - 48 && centerX < rect.x + rect.w + 48 &&
        centerY > rect.y - 48 && centerY < rect.y + rect.h + 48)) continue;
      trees.push({ x: centerX - size / 2, y: centerY - size / 2, w: size, h: size, kind: "tree", tone: random() });
    }
  }
  const decor = [];
  for (let index = 0; index < width * height / 26000; index += 1) {
    const x = random() * width;
    const y = random() * height;
    if (roads.some((road) => pathWithin(x, y, road.path, road.width / 2))) continue;
    if (rivers.some((river) => pathWithin(x, y, river.path, river.width / 2 + 14))) continue;
    if (streams.some((stream) => pathWithin(x, y, stream.path, stream.width / 2 + 8))) continue;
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
      // Баррикада из брёвен (UPDATE.md, U2): как ворота завода — исчезает по событию миссии (gate.on, js/factory.js);
      // blast — не открывается, а взлетает на воздух
      ...gates.map((gate) => ({ kind: "barricade", gateId: gate.id, x: gate.x, y: gate.y, w: gate.w, h: gate.h })),
      ...trees
    ],
    ...(gates.length ? { gates } : {}),
    covers,
    pickups,
    points,
    roads,
    rivers,
    bridges: parts.flatMap((part) => part.bridges),
    decor,
    ...(spec.fells ? { fells: spec.fells } : {}),
    ...(streams.length ? { streams } : {}),
    ...(fords.length ? { fords } : {}),
    // Тревога в крепости (T1): колокол и жаровни (render.js, drawAlarm)
    ...(spec.alarm ? { alarm: spec.alarm } : {})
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
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers: plainCovers = [],
    rocks = [], palms = [], pickups = [], points = [], density = 0.16, spacing = 120
  } = spec;
  const roads = (spec.roads || []).map((road, index) => ({ kind: "sand", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, oasis: true, seed: seed * 17 + index * 5, path: smoothPath(river.path, 16) }));
  const cliffs = (spec.cliffs || []).map((cliff, index) => ({ ...cliff, seed: seed * 13 + index * 3, path: smoothPath(cliff.path, 18) }));
  const random = makeRandom(seed);
  // Бочки с топливом и штабели (UPDATE.md, U1/L2) — как в лесу
  const covers = [...plainCovers.map((cover) => ({ kind: "crate", ...cover })), ...specialCovers(spec)];
  const solids = [...walls, ...houses, ...covers, ...rocks];
  const parts = rivers.map(riverParts);
  const palmTrees = palms.map((palm, index) => {
    const size = 30 + ((index * 7 + seed) % 6);
    return { x: palm.x - size / 2, y: palm.y - size / 2, w: size, h: size, kind: "palm", tone: ((index * 0.37 + seed * 0.13) % 1) };
  });
  const nearCliff = (x, y, pad) => cliffs.some((cliff) => pathWithin(x, y, cliff.path, cliff.width / 2 + pad));
  const cacti = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.6;
      const centerY = y + (random() - 0.5) * spacing * 0.6;
      const size = 20 + Math.floor(random() * 8);
      if (centerX < 30 || centerY < 30 || centerX > width - 30 || centerY > height - 30) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => pathWithin(centerX, centerY, road.path, road.width / 2 + 40))) continue;
      if (rivers.some((river) => pathWithin(centerX, centerY, river.path, river.width / 2 + 40))) continue;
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
    if (roads.some((road) => pathWithin(x, y, road.path, road.width / 2))) continue;
    if (rivers.some((river) => pathWithin(x, y, river.path, river.width / 2 + 14))) continue;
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
    covers,
    pickups,
    points,
    roads,
    rivers,
    cliffs,
    bridges: parts.flatMap((part) => part.bridges),
    // «Рудник Глубокий»: вход в шахту (G1) и вагонетки на рельсах (G2)
    ...(spec.mine ? { mine: spec.mine } : {}),
    ...(spec.carts ? { carts: spec.carts } : {}),
    // «Рудная колонна»: стрелка и тупик (D2)
    ...(spec.siding ? { siding: spec.siding } : {}),
    decor,
    // Каменные арки над ущельями (W2): { id, x1, y1, x2, y2 } — концы на скалах; валит их действие волны arch
    ...(spec.arches ? { arches: spec.arches } : {}),
    // Подземелье (N1, «Наковальня»): входы map.caves (js/caves.js) и ходы map.under (js/under.js, js/layers.js)
    ...(spec.under ? { under: spec.under, caves: spec.caves || [] } : {})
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
export function winterMap(spec, themeExtra = null) {
  const {
    id, label, width, height, seed = 1, clear = [], walls = [], houses = [], covers: plainCovers = [],
    rocks = [], pickups = [], points = [], ice = [], drifts = [], density = 0.42, spacing = 100
  } = spec;
  const roads = (spec.roads || []).map((road, index) => ({ kind: "snow", ...road, seed: seed * 31 + index * 7, path: smoothPath(road.path) }));
  const rivers = (spec.rivers || []).map((river, index) => ({ ...river, frozen: true, seed: seed * 17 + index * 5, path: smoothPath(river.path) }));
  const cliffs = (spec.cliffs || []).map((cliff, index) => ({ ...cliff, seed: seed * 13 + index * 3, path: smoothPath(cliff.path, 18) }));
  const random = makeRandom(seed);
  const covers = [...plainCovers.map((cover) => ({ kind: "crate", ...cover })), ...specialCovers(spec)];
  const solids = [...walls, ...houses, ...covers, ...rocks];
  const inEllipse = (x, y, shape, pad) => ((x - shape.x) / (shape.rx + pad)) ** 2 + ((y - shape.y) / (shape.ry + pad)) ** 2 <= 1;
  const nearCliff = (x, y, pad) => cliffs.some((cliff) => pathWithin(x, y, cliff.path, cliff.width / 2 + pad));
  const firs = [];
  for (let y = spacing / 2; y < height; y += spacing) {
    for (let x = spacing / 2; x < width; x += spacing) {
      if (random() > density) continue;
      const centerX = x + (random() - 0.5) * spacing * 0.55;
      const centerY = y + (random() - 0.5) * spacing * 0.55;
      const size = 28 + Math.floor(random() * 10);
      if (centerX < 24 || centerY < 24 || centerX > width - 24 || centerY > height - 24) continue;
      if (clear.some((zone) => Math.hypot(centerX - zone.x, centerY - zone.y) < zone.r + 24)) continue;
      if (roads.some((road) => pathWithin(centerX, centerY, road.path, road.width / 2 + 26))) continue;
      if (rivers.some((river) => pathWithin(centerX, centerY, river.path, river.width / 2 + 30))) continue;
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
    if (roads.some((road) => pathWithin(x, y, road.path, road.width / 2))) continue;
    if (rivers.some((river) => pathWithin(x, y, river.path, river.width / 2 + 14))) continue;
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
    covers,
    pickups,
    points,
    roads,
    rivers,
    cliffs,
    ice,
    drifts,
    bridges: [],
    decor,
    // Фонари станции (A2, «Антенны «Полюса»»): гаснут вместе со своей антенной (render.js, drawBeacons)
    ...(spec.beacons ? { beacons: spec.beacons } : {}),
    // Вертолёт на площадке (L3, «Охота на «Северянина»»; render.js, drawHelicopter)
    ...(spec.helicopter ? { helicopter: spec.helicopter } : {}),
    // Детские горки (L4, «Украденные подарки»; terrain.js, slideFactor)
    ...(spec.slides ? { slides: spec.slides } : {})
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
    pickups = [], points = [], conveyors = [], presses = [], gates = [],
    // Финал «Завода»: полосы вида сбоку (js/side.js), полки, лифты, площадки-телепорты, поршни (js/pistons.js),
    // комната со сдвигающимися стенами (room)
    sideSpans = null, ledges = [], lifts = [], teleports = [], pistons = [], room = null, viewHeight = 780,
    // Сцена с крюками: подвесные ленты (js/hooks.js), барьеры у лент (только картинка); земля в меньшем разрешении.
    // backdrop — стекло в задней стене, за ним вдали цех сборки танков (render-factory.js, drawFarProduction)
    rails = [], barriers = [], backdrop = null, groundScale = 1,
    // Фаза 3 (падение в трубу): труба, волна, полувиртуальный фон, портал (js/render-fall.js)
    fall = null,
    // Фаза 3б («карманный» мир): весь мир рисуется 8-битным набором (js/render-gb.js)
    gb = null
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
    if (rivers.some((river) => pathWithin(x, y, river.path, river.width / 2 + 20))) continue;
    if ([...conveyors, ...presses].some((rect) => inRect(x, y, rect, 16))) continue;
    if (solids.some((rect) => inRect(x, y, rect, 6))) continue;
    const onRoad = roads.some((road) => pathWithin(x, y, road.path, road.width / 2));
    if (onRoad && roll > 0.3) continue;
    decor.push({ x, y, size: 8 + random() * 14, kind: roll < 0.4 ? "oil" : roll < 0.62 ? "grate" : roll < 0.84 ? "bolts" : "scrap", tone: random() });
  }
  return {
    id, label, width, height,
    viewHeight,
    ...(sideSpans ? { sideSpans, ledges, lifts } : {}),
    ...(teleports.length ? { teleports } : {}),
    ...(pistons.length ? { pistons } : {}),
    ...(room ? { room } : {}),
    ...(rails.length ? { rails } : {}),
    ...(barriers.length ? { barriers } : {}),
    ...(backdrop ? { backdrop } : {}),
    ...(groundScale !== 1 ? { groundScale } : {}),
    ...(fall ? { fall } : {}),
    ...(gb ? { gb } : {}),
    // Гермоворота ядра (P3, «Цех прессов»): створка в стене, открывается на победе (render-factory.js, drawHermetic)
    ...(spec.hermetic ? { hermetic: spec.hermetic } : {}),
    // Ковши над шлаком (F2, «Проходная»): { x, y } — опрокидывает действие волны ladle (render.js, drawLadles)
    ...(spec.ladles ? { ladles: spec.ladles } : {}),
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
// Враг только из «Полного боя» (длинная версия миссии, missionVersion ниже)
const more = (...spec) => ({ ...e(...spec), full: true });

// --- Мир 1: Лес ---
// Каждая миссия — несколько участков подряд: поляна, мост, деревня, застава… Волны по зонам
// просыпаются, когда отряд доходит до участка, поэтому на поле одновременно не больше десятка врагов.

// Ящики у дороги для первых пробных выстрелов (обучение, js/tutorial.js)
export const PRACTICE_CRATES = [{ x: 566, y: 1050, w: 44, h: 44 }, { x: 566, y: 1222, w: 44, h: 44 }];

// 1. Опушка: дорога на восток → мост через реку → деревня Берёзовка → застава.
const edgeOfForest = {
  id: "forest-1",
  title: TEXT["forest-1"].title,
  brief: TEXT["forest-1"].brief,
  story: [
    TEXT["forest-1"]["story[0]"],
    TEXT["forest-1"]["story[1]"]
  ],
  storyAfter: TEXT["forest-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 330 }, fullFight: { star3: { type: "time", value: 420 } },
  map: forestMap({
    id: "forest-1", label: TEXT["forest-1"]["map.label"], width: 4200, height: 2400, seed: 11,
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
      { x: 3560, y: 1020, w: 24, h: 90 }, { x: 3574, y: 1284, w: 24, h: 90 },
      { x: 3820, y: 1060, w: 90, h: 24 }, { x: 3820, y: 1320, w: 90, h: 24 }
    ],
    covers: [
      { x: 1030, y: 1010, w: 64, h: 24 }, { x: 1170, y: 1250, w: 24, h: 64 }, { x: 900, y: 1260, w: 64, h: 24 },
      { x: 1880, y: 1010, w: 24, h: 60 }, { x: 1880, y: 1260, w: 24, h: 60 },
      { x: 2560, y: 1080, w: 60, h: 24 }, { x: 2600, y: 1300, w: 60, h: 24 }, { x: 2330, y: 1180, w: 24, h: 60 },
      { x: 3300, y: 1080, w: 60, h: 24 }, { x: 3300, y: 1300, w: 60, h: 24 }, { x: 3450, y: 1190, w: 24, h: 60 },
      ...PRACTICE_CRATES
    ],
    rocks: [{ x: 700, y: 800, w: 90, h: 70 }, { x: 1250, y: 1600, w: 80, h: 90 }, { x: 3300, y: 700, w: 100, h: 80 }],
    // Бочки с топливом (UPDATE.md, U1): у поста за мостом, в Берёзовке у громилы и дробовика, на заставе у мортиры
    barrels: [p(2020, 1010), p(2048, 1028), p(2680, 1100), p(2620, 1350), p(2648, 1372), p(3960, 1125), p(3988, 1146)],
    pickups: [p(1100, 600), p(2600, 1900), p(3300, 1800), p(2000, 1150)],
    // Баррикада на восточной дороге (UPDATE.md, U3): её взрывают перед последней волной
    gates: [{ id: "outpost-bar", x: 4110, y: 1080, w: 28, h: 240, on: "outpost:breach", blast: true }]
  }),
  start: p(250, 1200),
  objective: { type: "eliminate" },
  messages: [
    { at: 0.6, text: TEXT["forest-1"]["messages[0].text"] },
    // basics — основы управления: если только что шло обучение (js/tutorial.js), эти реплики не нужны
    { at: 5, basics: true, from: CAST.bor, text: TEXT["forest-1"]["messages[1].text"] },
    { at: 12, from: CAST.gaika, text: TEXT["forest-1"]["messages[2].text"] },
    { at: 24, basics: true, from: CAST.gaika, text: TEXT["forest-1"]["messages[3].text"] }
  ],
  waves: [
    // Опушка
    { at: 0, enemies: [
      e("scout", 1000, 1080, "guard", 500), e("scout", 1100, 1230, "guard", 500),
      more("scout", 1150, 1100, "guard", 500), e("trooper", 1200, 1180, "guard", 500)
    ] },
    // Пост за мостом
    { at: 0, enemies: [e("trooper", 1980, 1060, "guard", 520), more("trooper", 1980, 1250, "guard", 520), e("sniper", 2080, 1150, "guard", 680)] },
    { zone: { x: 1400, y: 1150, r: 220 }, from: CAST.bor, text: TEXT["forest-1"]["waves[2].text"], enemies: [
      e("scout", 1450, 500, "hunt"), e("scout", 1500, 560, "hunt")
    ] },
    // Мост (UPDATE.md, U3): у перил рвётся заряд — враги хотели взорвать мост, не успели. Без урона
    { zone: { x: 1610, y: 1150, r: 150 }, from: CAST.bor, text: TEXT["forest-1"]["waves[3].text"], enemies: [],
      fx: [{ boom: { x: 1700, y: 1080, scale: 0.9 } }, { fire: { x: 1690, y: 1076, r: 22, time: 12 } }] },
    { zone: { x: 1800, y: 1150, r: 200 }, delay: 1, from: CAST.gaika, text: TEXT["forest-1"]["waves[4].text"], enemies: [] },
    // Деревня: горит дом; когда гарнизон и подмога сбиты — передышка, пожар тушат
    { at: 0, tag: "village", enemies: [
      e("trooper", 2500, 1120, "guard", 450), more("trooper", 2700, 1260, "guard", 450), e("scout", 2600, 1050, "guard", 450),
      e("shotgun", 2560, 1260, "guard", 300), e("heavy", 2650, 1200, "guard", 450)
    ] },
    { zone: { x: 2250, y: 1190, r: 200 }, checkpoint: p(2000, 1150), text: TEXT["forest-1"]["waves[6].text"], enemies: [],
      fx: [{ fire: { x: 2435, y: 1030, r: 40 } }, { look: { x: 2435, y: 1035, r: 220, time: 1.5 } }] },
    { zone: { x: 2600, y: 1200, r: 220 }, delay: 5, tag: "village", from: CAST.bor, text: TEXT["forest-1"]["waves[7].text"], enemies: [
      e("trooper", 2520, 120, "hunt"), e("trooper", 2600, 180, "hunt"), e("scout", 2560, 240, "hunt"), more("scout", 2480, 200, "hunt")
    ] },
    { cleared: "village", delay: 1.5, from: CAST.bor, text: TEXT["forest-1"]["waves[8].text"], enemies: [],
      fx: [{ out: { x: 2435, y: 1035, r: 120 } }] },
    // Застава: турели отдельной волной — когда обе молчат, Гайка даёт знак давить
    { at: 0, tag: "turrets", enemies: [e("turret", 3600, 990), e("turret", 3600, 1410)] },
    { at: 0, enemies: [
      e("heavy", 3750, 1200, "guard", 500), e("trooper", 3700, 1080, "guard", 500),
      more("trooper", 3700, 1320, "guard", 500), e("sniper", 3950, 1200, "guard", 560), e("mortar", 4020, 1090, "guard", 420)
    ] },
    { zone: { x: 3200, y: 1190, r: 220 }, checkpoint: p(2700, 1200), from: CAST.bor, text: TEXT["forest-1"]["waves[11].text"], enemies: [] },
    { zone: { x: 3350, y: 1190, r: 260 }, delay: 3, from: CAST.gaika, text: TEXT["forest-1"]["waves[12].text"], enemies: [] },
    { cleared: "turrets", from: CAST.gaika, text: TEXT["forest-1"]["waves[13].text"], enemies: [] },
    // Последние взрывают баррикаду на восточной дороге и выходят из пролома
    { afterClear: true, delay: 2, emit: "outpost:breach", fx: [{ look: { x: 4124, y: 1200, r: 200, time: 2.5 } }],
      text: TEXT["forest-1"]["waves[14].text"], enemies: [
        e("heavy", 4175, 1150, "hunt"), more("trooper", 4175, 1250, "hunt"), e("torcher", 4160, 1100, "hunt"), more("scout", 4160, 1300, "hunt")
      ] }
  ]
};

// 2. Лесопилка: удержать склад 3 минуты, враги идут по четырём дорогам; западная — через мост.
const sawmill = {
  id: "forest-2",
  title: TEXT["forest-2"].title,
  brief: TEXT["forest-2"].brief,
  story: [
    TEXT["forest-2"]["story[0]"],
    TEXT["forest-2"]["story[1]"]
  ],
  storyAfter: TEXT["forest-2"].storyAfter,
  lives: 3,
  star3: { type: "health", value: 0.5, label: TEXT["forest-2"]["star3.label"] },
  map: forestMap({
    id: "forest-2", label: TEXT["forest-2"]["map.label"], width: 3200, height: 2800, seed: 23,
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
    // Бочки-ловушки Гайки (UPDATE.md, L1): по паре у каждой дороги — север, запад у моста, восток, юг
    barrels: [p(1672, 600), p(1690, 628), p(930, 1362), p(904, 1352), p(2700, 1236), p(2728, 1224), p(1835, 2250), p(1850, 2278)],
    // Штабеля брёвен (UPDATE.md, L2): север — к востоку от дороги, катятся на запад; юг — к западу, катятся на восток
    logPiles: [{ x: 1700, y: 420, dx: -1, length: 240 }, { x: 1718, y: 2450, dx: 1, length: 220 }],
    pickups: [p(1100, 800), p(2300, 2000), p(2400, 700), p(450, 2300)]
  }),
  start: p(1500, 1600),
  allies: [{ x: 1700, y: 1660, hull: "medium", weapon: "tesla", module: "repair", name: CAST.bor }],
  objective: { type: "defend", duration: 135, inFull: { duration: 180 }, depot: { x: 1600, y: 1400, w: 120, h: 90, health: 60, label: TEXT["forest-2"]["objective.depot.label"] } },
  messages: [
    { at: 0.6, text: TEXT["forest-2"]["messages[0].text"] },
    { at: 4, from: CAST.bor, text: TEXT["forest-2"]["messages[1].text"] },
    { at: 12, from: CAST.gaika, text: TEXT["forest-2"]["messages[2].text"] },
    { at: 50, from: CAST.bor, text: TEXT["forest-2"]["messages[3].text"] },
    // Последние 20 секунд (UPDATE.md, L3)
    { at: 115, inFull: { at: 160 }, from: CAST.gaika, text: TEXT["forest-2"]["messages[4].text"] }
  ],
  waves: [
    { at: 6, from: CAST.bor, text: TEXT["forest-2"]["waves[0].text"], enemies: [e("scout", 1560, 80, "siege"), e("scout", 1640, 80, "siege"), e("scout", 1600, 170, "siege")] },
    { at: 22, text: TEXT["forest-2"]["waves[1].text"], enemies: [e("trooper", 80, 1410, "siege"), e("trooper", 80, 1490, "siege"), e("scout", 170, 1450, "hunt")] },
    { at: 40, from: CAST.bor, text: TEXT["forest-2"]["waves[2].text"], enemies: [e("heavy", 3120, 1250, "siege"), e("scout", 3040, 1200, "hunt"), e("scout", 3040, 1300, "hunt")] },
    { at: 58, text: TEXT["forest-2"]["waves[3].text"], enemies: [e("trooper", 1880, 2720, "siege"), e("trooper", 1960, 2700, "siege"), e("sniper", 1900, 2620, "hunt")] },
    { at: 76, from: CAST.gaika, text: TEXT["forest-2"]["waves[4].text"], enemies: [
      e("trooper", 1600, 80, "siege"), more("torcher", 1650, 150, "siege"), e("trooper", 80, 1450, "siege"), e("torcher", 160, 1400, "siege")
    ] },
    // Передышка (UPDATE.md, L3): первая машина Гайки уходит на юг по колее; следующая волна — на 1:42
    { at: 82, inFull: { at: 90 }, from: CAST.gaika, text: TEXT["forest-2"]["waves[5].text"], enemies: [],
      fx: [{ truck: { label: TEXT["forest-2"]["truck.label"], speed: 120, route: [p(1600, 1470), p(1690, 1900), p(1760, 2250), p(1900, 2800), p(1910, 2900)] } }] },
    { at: 102, text: TEXT["forest-2"]["waves[6].text"], enemies: [
      e("heavy", 3120, 1250, "siege"), e("trooper", 3040, 1300, "siege"), e("scout", 1880, 2720, "siege"), more("scout", 1960, 2680, "hunt")
    ] },
    { at: 116, text: TEXT["forest-2"]["waves[7].text"], enemies: [
      e("sniper", 1600, 100, "hunt"), e("trooper", 1560, 160, "siege"), more("trooper", 1640, 160, "siege"), e("heavy", 120, 1450, "siege"),
      e("mortar", 1900, 2660, "siege")
    ] },
    { at: 136, full: true, from: CAST.bor, text: TEXT["forest-2"]["waves[8].text"], enemies: [
      e("heavy", 100, 1450, "siege"), e("heavy", 3120, 1250, "siege"), e("tesla", 1880, 2720, "siege"), e("scout", 1960, 2700, "siege")
    ] },
    { at: 156, full: true, from: CAST.gaika, text: TEXT["forest-2"]["waves[9].text"], enemies: [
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
  title: TEXT["forest-3"].title,
  brief: TEXT["forest-3"].brief,
  story: [
    TEXT["forest-3"]["story[0]"],
    TEXT["forest-3"]["story[1]"]
  ],
  storyAfter: TEXT["forest-3"].storyAfter,
  lives: 4,
  star3: { type: "objective", label: TEXT["forest-3"]["star3.label"] },
  map: forestMap({
    id: "forest-3", label: TEXT["forest-3"]["map.label"], width: 4400, height: 2800, seed: 37,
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
    rocks: [{ x: 1550, y: 2250, w: 90, h: 80 }, { x: 2600, y: 1900, w: 100, h: 80 }, { x: 3600, y: 1100, w: 90, h: 80 }],
    pickups: [p(600, 1300), p(2700, 2200), p(3800, 1600), p(3000, 1250)],
    // Старая ель у дороги за поляной снайпера — враг повалит её поперёк пути (B1)
    fells: [{ id: "road", x: 1757, y: 2005, angle: -2.29, length: 270 }],
    // Ручей у лагеря — дорога переходит его вброд (B3)
    streams: [{ width: 84, path: [p(3600, 0), p(3740, 320), p(3860, 610), p(4060, 860), p(4400, 990)] }]
  }),
  start: p(280, 2380),
  // Колонна (js/frames.js, convoyGoal): едет сама, стоит только при враге впереди; parking — места в лагере
  objective: {
    type: "convoy", route: convoyRoute, trucks: 3, truck: { health: 60, speed: 78, label: TEXT["forest-3"]["objective.truck.label"] },
    parking: [p(4300, 250), p(4210, 210), p(4130, 330)]
  },
  messages: [
    { at: 0.6, text: TEXT["forest-3"]["messages[0].text"] },
    { at: 4.5, from: CAST.gaika, text: TEXT["forest-3"]["messages[1].text"] }
  ],
  waves: [
    { on: "route:2", text: TEXT["forest-3"]["waves[0].text"], enemies: [e("shotgun", 1300, 2550, "siege"), more("scout", 1360, 2480, "siege"), e("scout", 900, 1700, "hunt")] },
    // B1: вместо засады — завал. Ель падает поперёк дороги, снайпер с поляны его стережёт
    { on: "route:3", from: CAST.gaika, text: TEXT["forest-3"]["fell.text"], enemies: [e("sniper", 1500, 1600, "guard", 700)],
      fx: [{ fell: "road" }, { look: { x: 1668, y: 1903, r: 240, time: 2 } }] },
    { on: "route:3", delay: 3.5, text: TEXT["forest-3"]["waves[1].text"], enemies: [] },
    { on: "fellCleared", from: CAST.gaika, text: TEXT["forest-3"]["fellCleared.text"], enemies: [] },
    { at: 0, enemies: [e("trooper", 2480, 1400, "guard", 480), more("trooper", 2520, 1520, "guard", 480)] },
    { on: "route:4", from: CAST.bor, text: TEXT["forest-3"]["waves[3].text"], enemies: [e("heavy", 2550, 1450, "siege"), e("scout", 2450, 1380, "siege")] },
    { on: "route:5", text: TEXT["forest-3"]["waves[4].text"], enemies: [e("scout", 1500, 1600, "hunt"), more("scout", 900, 1700, "hunt")] },
    { at: 0, enemies: [
      e("trooper", 2900, 1200, "guard", 420), more("trooper", 3100, 1260, "guard", 420),
      e("scout", 3000, 1150, "guard", 420), e("turret", 3050, 1460), e("torcher", 3230, 1200, "guard", 380),
      e("shotgun", 2850, 1300, "guard", 300)
    ] },
    { on: "route:6", text: TEXT["forest-3"]["waves[6].text"], enemies: [] },
    // B2: Сосновка встречает — жители латают грузовик, машины с севера выходят после передышки
    { on: "route:7", from: CAST.bor, text: TEXT["forest-3"]["village.text"], enemies: [], fx: [
      { villagers: { menders: [p(2800, 1170), p(3205, 1420)], wavers: [p(3165, 1012), p(2845, 1512), p(3340, 1352)], time: 6.5, heal: 10 } },
      { hold: { time: 6.5, chip: TEXT["forest-3"]["village.chip"] } }
    ] },
    { on: "route:7", delay: 6.6, from: CAST.gaika, text: TEXT["forest-3"]["village.done"], enemies: [] },
    { on: "route:7", delay: 9, from: CAST.gaika, text: TEXT["forest-3"]["waves[7].text"], enemies: [
      e("trooper", 3000, 120, "hunt"), e("trooper", 3100, 180, "hunt"), more("scout", 3050, 240, "hunt")
    ] },
    { on: "route:8", from: CAST.gaika, text: TEXT["forest-3"]["waves[8].text"], enemies: [
      e("sniper", 3550, 450, "guard", 700), e("mortar", 3620, 380, "guard", 360), e("trooper", 4250, 1080, "siege"), more("trooper", 4200, 1150, "siege")
    ] },
    { on: "route:9", text: TEXT["forest-3"]["waves[9].text"], enemies: [more("heavy", 3800, 1600, "siege"), e("heavy", 4250, 1100, "siege")] },
    { on: "route:10", from: CAST.bor, text: TEXT["forest-3"]["waves[10].text"], enemies: [
      e("trooper", 4150, 250, "siege"), more("trooper", 4300, 380, "siege"), e("torcher", 4100, 400, "hunt"), e("scout", 4300, 250, "hunt")
    ] },
    // B3: брод и Стриж — выезжает из лагеря и бьёт последней засаде в спину
    { on: "ford", from: CAST.gaika, text: TEXT["forest-3"]["ford.text"], enemies: [] },
    { on: "route:10", delay: 2.5, from: CAST.strizh, text: TEXT["forest-3"]["strizh.text"], enemies: [],
      allies: [{ id: "strizh", x: 4330, y: 90, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }] }
  ]
};

// 4. Три поляны: река делит лес пополам, через неё два моста; подкрепления врага идут с востока.
const glades = {
  id: "forest-4",
  title: TEXT["forest-4"].title,
  brief: TEXT["forest-4"].brief,
  story: [
    TEXT["forest-4"]["story[0]"],
    TEXT["forest-4"]["story[1]"]
  ],
  storyAfter: TEXT["forest-4"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 330 }, fullFight: { star3: { type: "time", value: 420 } },
  map: forestMap({
    id: "forest-4", label: TEXT["forest-4"]["map.label"], width: 3600, height: 3000, seed: 53,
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
    rocks: [{ x: 1187, y: 1185, w: 100, h: 90 }, { x: 2090, y: 1900, w: 90, h: 90 }, { x: 3150, y: 1400, w: 90, h: 80 }],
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
    { at: 0.6, text: TEXT["forest-4"]["messages[0].text"] },
    { at: 4.5, text: TEXT["forest-4"]["messages[1].text"] },
    { at: 9, from: CAST.strizh, text: TEXT["forest-4"]["messages[2].text"] },
    { at: 20, from: CAST.ezh, text: TEXT["forest-4"]["messages[3].text"] },
    { at: 40, from: CAST.bor, text: TEXT["forest-4"]["messages[4].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("scout", 860, 650, "guard", 400), e("trooper", 950, 760, "guard", 400), more("trooper", 820, 780, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 600, 1600, "guard", 450), e("scout", 650, 1650, "guard", 450)] },
    { at: 0, enemies: [e("trooper", 1650, 2250, "guard", 400), e("heavy", 1750, 2350, "guard", 400), e("tesla", 1700, 2200, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1900, 800, "guard", 450), more("trooper", 1900, 960, "guard", 450), e("sniper", 2500, 1450, "guard", 600)] },
    { at: 0, enemies: [
      e("turret", 2760, 760), e("rocketTurret", 3040, 1040), more("trooper", 2900, 860, "guard", 450),
      e("sniper", 3000, 800, "guard", 500), e("heavy", 2850, 980, "guard", 450)
    ] },
    { at: 45, every: 45, inFull: { every: 30 }, texts: TEXT["forest-4"]["waves[5].texts"], enemies: [
      e("trooper", 3450, 200, "points"), e("scout", 3400, 260, "points"), e("trooper", 3450, 2800, "points")
    ] },
    { at: 90, every: 90, inFull: { every: 60 }, from: CAST.bor, text: TEXT["forest-4"]["waves[6].text"], enemies: [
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
  // Южная стена: у юго-западного угла — калитка (T2), между — ворота
  { x: 2600, y: 1126, w: 100, h: 24 },
  { x: 2790, y: 1126, w: 160, h: 24 },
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
  title: TEXT["forest-5"].title,
  brief: TEXT["forest-5"].brief,
  story: [
    TEXT["forest-5"]["story[0]"],
    TEXT["forest-5"]["story[1]"]
  ],
  storyAfter: TEXT["forest-5"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 480 } },
  map: forestMap({
    id: "forest-5", label: TEXT["forest-5"]["map.label"], width: 3800, height: 3200, seed: 71,
    clear: [
      { x: 3050, y: 700, r: 560 }, { x: 300, y: 2900, r: 260 }, { x: 2000, y: 1600, r: 230 }, { x: 2300, y: 900, r: 140 },
      { x: 3050, y: 1350, r: 180 }, { x: 3600, y: 1600, r: 150 }, { x: 2300, y: 150, r: 150 }, { x: 2400, y: 2400, r: 150 },
      { x: 1100, y: 700, r: 130 }, { x: 800, y: 1500, r: 140 }, { x: 1150, y: 1700, r: 130 }, { x: 1150, y: 2150, r: 130 },
      { x: 1650, y: 1900, r: 150 }
    ],
    roads: [
      { width: 140, kind: "cobble", path: [p(300, 2900), p(900, 2500), p(1400, 1900), p(2000, 1600), p(2400, 1400), p(3050, 1300), p(3050, 1150)] },
      { width: 120, kind: "track", path: [p(2000, 1600), p(2300, 900), p(2600, 700)] },
      // Старая тропа (T2): от калитки через лес к броду и к базе — для бегства со знаменем
      { width: 100, kind: "track", path: [p(2745, 1150), p(2700, 1500), p(2380, 2000), p(2150, 2450), p(1850, 2700), p(1595, 2745), p(1250, 2760), p(850, 2720), p(560, 2830)] }
    ],
    rivers: [{ width: 130, path: [p(1200, 0), p(1500, 1000), p(1400, 1900), p(1595, 2745), p(1700, 3200)], bridges: [p(1400, 1900)], fords: [p(1595, 2745)] }],
    walls: fortressWalls,
    // Калитка (T2): снаружи не открыть — открывается изнутри, когда знамя взято
    gates: [{ id: "postern", x: 2700, y: 1126, w: 90, h: 24, on: "flagTaken" }],
    // Тревога (T1): колокол в цитадели, жаровни на углах стен, у ворот, калитки и входа в цитадель
    alarm: {
      bell: p(3115, 515),
      fires: [
        p(3150, 709), p(3270, 709), p(3070, 470), p(3350, 470), p(2612, 588), p(2612, 812), p(2938, 1138), p(3162, 1138),
        p(2688, 1138), p(2802, 1138), p(2612, 262), p(3488, 262), p(3488, 1138), p(2612, 1138)
      ]
    },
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
    { at: 0.6, text: TEXT["forest-5"]["messages[0].text"] },
    { at: 4.5, from: CAST.bor, text: TEXT["forest-5"]["messages[1].text"] }
  ],
  waves: [
    // Мост
    { at: 0, enemies: [e("turret", 1620, 1780), e("turret", 1620, 2030), e("trooper", 1650, 1900, "guard", 450)] },
    // Лагерь в чаще
    { at: 0, enemies: [
      e("scout", 1950, 1580, "guard", 450), e("torcher", 2050, 1650, "guard", 450),
      e("heavy", 2100, 1560, "guard", 450), more("trooper", 2300, 900, "guard", 420)
    ] },
    { zone: { x: 1650, y: 1850, r: 220 }, checkpoint: p(1650, 1900), from: CAST.ezh, text: TEXT["forest-5"]["waves[2].text"], enemies: [] },
    // Крепость
    { at: 0, enemies: [
      e("rocketTurret", 2880, 1070), e("turret", 3220, 1070), more("rocketTurret", 2680, 560), e("turret", 2680, 840),
      e("trooper", 3000, 900, "guard", 380), e("tesla", 2800, 700, "guard", 380), e("heavy", 3100, 850, "guard", 380),
      more("heavy", 3250, 800, "guard", 380), e("sniper", 3400, 400, "guard", 450), e("ricochet", 2900, 400, "guard", 380),
      more("trooper", 3300, 1000, "guard", 380), e("shotgun", 2750, 1000, "guard", 380), e("mortar", 3210, 560, "guard", 260)
    ] },
    { zone: { x: 2700, y: 1350, r: 250 }, checkpoint: p(2300, 1450), from: CAST.bor, text: TEXT["forest-5"]["waves[4].text"], enemies: [] },
    { zone: { x: 2900, y: 1000, r: 260 }, from: CAST.gaika, text: TEXT["forest-5"]["waves[5].text"], enemies: [] },
    { on: "flagTaken", from: CAST.ezh, text: TEXT["forest-5"]["waves[6].text"], fx: [{ alarm: true }], enemies: [
      e("torcher", 3600, 1600, "hunt"), more("trooper", 3600, 1680, "hunt"), e("trooper", 2300, 150, "hunt"), e("scout", 2380, 180, "hunt")
    ] },
    { on: "flagTaken", delay: 20, text: TEXT["forest-5"]["waves[7].text"], enemies: [e("scout", 2400, 2400, "hunt"), more("scout", 1100, 700, "hunt"), e("trooper", 2450, 2450, "hunt")] },
    // Калитка открылась (T2): Бор знает старую тропу к броду
    { on: "flagTaken", delay: 3.5, from: CAST.bor, text: TEXT["forest-5"]["postern.text"], enemies: [] },
    // Завал на мосту (T3): брёвна поперёк настила — разбить или уйти бродом
    { on: "flagTaken", delay: 40, from: CAST.bor, text: TEXT["forest-5"]["waves[8].text"],
      fx: [{ barricade: { id: "bridge", x: 1376, y: 1815, w: 48, h: 170, health: 8, event: "bridgeCleared" } }],
      enemies: [e("trooper", 1150, 2150, "hunt")] },
    { on: "bridgeCleared", from: CAST.ezh, text: TEXT["forest-5"]["bridge.cleared"], enemies: [] }
  ]
};

// 6. Лесной Дредноут: лагерь лесорубов → мост через ручей → логово, где просыпается босс.
const dreadnought = {
  id: "forest-6",
  title: TEXT["forest-6"].title,
  brief: TEXT["forest-6"].brief,
  story: [
    TEXT["forest-6"]["story[0]"],
    TEXT["forest-6"]["story[1]"]
  ],
  storyAfter: TEXT["forest-6"].storyAfter,
  lives: 3,
  boss: true,
  star3: { type: "time", value: 300 }, fullFight: { star3: { type: "time", value: 360 } },
  map: forestMap({
    id: "forest-6", label: TEXT["forest-6"]["map.label"], width: 3000, height: 2600, seed: 97, density: 0.8,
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
      { x: 1736, y: 1186, w: 80, h: 80 }, { x: 2450, y: 1250, w: 80, h: 80 }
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
    { at: 0.6, text: TEXT["forest-6"]["messages[0].text"] },
    { at: 5, from: CAST.bor, text: TEXT["forest-6"]["messages[1].text"] }
  ],
  waves: [
    { at: 0, enemies: [
      e("torcher", 850, 1900, "guard", 450), e("scout", 950, 2000, "guard", 450), e("trooper", 1000, 1850, "guard", 450),
      more("trooper", 800, 2050, "guard", 450), e("heavy", 900, 1950, "guard", 450)
    ] },
    { at: 0, enemies: [more("trooper", 1600, 1620, "guard", 500), e("sniper", 1650, 1700, "guard", 600), e("shotgun", 1530, 1560, "guard", 300)] },
    { zone: { x: 900, y: 1950, r: 260 }, delay: 6, text: TEXT["forest-6"]["waves[2].text"], enemies: [
      e("torcher", 600, 1500, "hunt"), e("scout", 660, 1540, "hunt"), more("trooper", 2500, 2100, "hunt")
    ] },
    { zone: { x: 1600, y: 1650, r: 200 }, checkpoint: p(1600, 1650), from: CAST.bor, text: TEXT["forest-6"]["waves[3].text"], enemies: [] },
    // Пробуждение (L1): камера на логово, Дредноут ревёт в лесу и выезжает на поляну, ломая деревья
    { zone: { x: 1850, y: 1300, r: 260 }, text: TEXT["forest-6"]["waves[4].text"], fx: [{ look: { x: 2450, y: 430, r: 340, time: 5 } }],
      enemies: [{ type: "boss", x: 2300, y: 700, emerge: { x: 2660, y: 150 } }] },
    { zone: { x: 1850, y: 1300, r: 260 }, delay: 5.5, from: CAST.bor, text: TEXT["forest-6"]["waves[5].text"], enemies: [] }
  ]
};

// --- Мир 2: Пустыня ---
// Рыжие каньоны: песок, скальные гряды, кактусы. Новое: песчаная буря (storm — видно только рядом, враги не
// бьют издалека), гаубицы за скалами, перехват колонны, подрыв буровых и босс-форт под куполом.
// storm: { first, every, duration } — буря начинается на first-й секунде и повторяется каждые every секунд.

// 1. Пыльный тракт: дюны → ворота каньона → станция Сухой Ключ → блокпост.
const dustyRoad = {
  id: "desert-1",
  title: TEXT["desert-1"].title,
  brief: TEXT["desert-1"].brief,
  story: [
    TEXT["desert-1"]["story[0]"],
    TEXT["desert-1"]["story[1]"]
  ],
  storyAfter: TEXT["desert-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 300 }, fullFight: { star3: { type: "time", value: 420 } },
  map: desertMap({
    id: "desert-1", label: TEXT["desert-1"]["map.label"], width: 4200, height: 2400, seed: 113,
    clear: [
      { x: 250, y: 1200, r: 260 }, { x: 1050, y: 1180, r: 260 }, { x: 2600, y: 1180, r: 420 }, { x: 3750, y: 1200, r: 340 },
      { x: 1000, y: 600, r: 120 }, { x: 2650, y: 1900, r: 140 }, { x: 3300, y: 1650, r: 130 }, { x: 1300, y: 520, r: 140 }
    ],
    roads: [
      { width: 150, path: [p(0, 1200), p(700, 1150), p(1300, 1240), p(1950, 1200), p(2600, 1160), p(3300, 1240), p(4200, 1200)] },
      { width: 120, kind: "sand", path: [p(2600, 1160), p(2680, 600), p(2600, 0)] },
      // Железная дорога через Сухой Ключ (UPDATE.md, P1): с севера на юг сразу за воротами каньона
      { width: 90, kind: "rail", path: [p(2240, 0), p(2240, 2400)] }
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
      { x: 3560, y: 1040, w: 24, h: 90 }, { x: 3571, y: 1328, w: 24, h: 90 },
      { x: 3820, y: 1060, w: 90, h: 24 }, { x: 3820, y: 1340, w: 90, h: 24 }
    ],
    covers: [
      { x: 1030, y: 1060, w: 64, h: 24 }, { x: 1170, y: 1300, w: 24, h: 64 }, { x: 880, y: 1290, w: 64, h: 24 },
      { x: 1880, y: 1080, w: 24, h: 60 }, { x: 1880, y: 1290, w: 24, h: 60 },
      { x: 2520, y: 1060, w: 60, h: 24 }, { x: 2560, y: 1290, w: 60, h: 24 }, { x: 2280, y: 1180, w: 24, h: 60 },
      { x: 3300, y: 1100, w: 60, h: 24 }, { x: 3300, y: 1320, w: 60, h: 24 }, { x: 3450, y: 1210, w: 24, h: 60 }
    ],
    rocks: [{ x: 700, y: 800, w: 90, h: 70 }, { x: 1300, y: 1650, w: 80, h: 90 }, { x: 3150, y: 700, w: 100, h: 80 }],
    // Склад горючего у блокпоста (UPDATE.md, P3): последняя волна пойдёт мимо этих бочек
    barrels: [p(3985, 1135), p(4008, 1152), p(3985, 1268), p(4008, 1250)],
    pickups: [p(1000, 600), p(2650, 1900), p(3300, 1650), p(2000, 1200)]
  }),
  start: p(250, 1200),
  // Прорыв (js/frames.js, operationGoal): ворота, блокпост, выезд; станцию и засады можно обойти
  objective: {
    type: "operation", victory: TEXT["desert-1"]["op.victory"], steps: [
      { clear: "gate", label: TEXT["desert-1"]["op.gate"], done: TEXT["desert-1"]["op.gate.done"] },
      { clear: "post", label: TEXT["desert-1"]["op.post"], done: TEXT["desert-1"]["op.post.done"] },
      { reach: { x: 4070, y: 1200, r: 130 }, label: TEXT["desert-1"]["op.exit"], name: TEXT["desert-1"]["op.exit.name"] }
    ]
  },
  messages: [
    { at: 0.6, text: TEXT["desert-1"]["messages[0].text"] },
    { at: 5, from: CAST.soyka, text: TEXT["desert-1"]["messages[1].text"] },
    { at: 14, from: CAST.gaika, text: TEXT["desert-1"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [
      e("scout", 1000, 1130, "guard", 500), e("scout", 1100, 1260, "guard", 500),
      more("scout", 1150, 1150, "guard", 500), e("trooper", 1200, 1200, "guard", 500)
    ] },
    // Ворота каньона
    { at: 0, tag: "gate", enemies: [e("turret", 2090, 1060), e("turret", 2090, 1340), e("trooper", 2000, 1200, "guard", 450)] },
    { zone: { x: 1550, y: 1200, r: 220 }, from: CAST.soyka, text: TEXT["desert-1"]["waves[2].text"], enemies: [
      e("scout", 1250, 500, "hunt"), more("scout", 1320, 560, "hunt")
    ] },
    // Поезд (UPDATE.md, P1): ворота каньона взяты — гудок, с севера идёт состав и ~7 с закрывает переезд
    { cleared: "gate", delay: 1.5, from: CAST.soyka, text: TEXT["desert-1"]["waves[3].text"], enemies: [],
      fx: [{ train: { x: 2240, speed: 200, cars: 7, crossing: { y1: 800, y2: 1600 } } }, { look: { x: 2240, y: 820, r: 240, time: 4.5 } }] },
    // Станция
    { at: 0, enemies: [
      e("trooper", 2450, 1120, "guard", 450), more("trooper", 2700, 1260, "guard", 450), e("scout", 2600, 1080, "guard", 450),
      e("shotgun", 2560, 1250, "guard", 300), e("howitzer", 2640, 820)
    ] },
    { zone: { x: 2200, y: 1200, r: 200 }, checkpoint: p(2000, 1200), from: CAST.gaika,
      text: TEXT["desert-1"]["waves[5].text"], enemies: [] },
    // Подмога по северной песчаной дороге (P3): камера на 2 с показывает пыль над дорогой
    { zone: { x: 2600, y: 1180, r: 220 }, delay: 5, from: CAST.soyka, text: TEXT["desert-1"]["waves[6].text"],
      fx: [{ look: { x: 2620, y: 380, r: 220, time: 2 } }], enemies: [
      e("trooper", 2560, 120, "hunt"), e("trooper", 2640, 180, "hunt"), more("scout", 2600, 240, "hunt"), e("torcher", 2520, 200, "hunt")
    ] },
    // Буря-помощник (UPDATE.md, P2): на подъезде к блокпосту — песчаная буря на 22 с: враги и турели видят только
    // ближних, блокпост проще обойти. Через 2 с после «Песчаная буря!» — подсказка Сойки
    { zone: { x: 2950, y: 1210, r: 230 }, enemies: [], fx: [{ storm: { time: 22 } }] },
    { zone: { x: 2950, y: 1210, r: 230 }, delay: 2, from: CAST.soyka, text: TEXT["desert-1"]["waves[8].text"], enemies: [] },
    // Блокпост
    { at: 0, tag: "post", enemies: [
      e("turret", 3620, 990), e("turret", 3620, 1440),
      e("heavy", 3750, 1200, "guard", 500), e("trooper", 3700, 1080, "guard", 500),
      more("trooper", 3700, 1330, "guard", 500), e("sniper", 3950, 1200, "guard", 560), e("howitzer", 4060, 1060)
    ] },
    { zone: { x: 3200, y: 1220, r: 220 }, checkpoint: p(2800, 1200), from: CAST.bor, text: TEXT["desert-1"]["waves[10].text"], enemies: [] },
    // Последние — по тракту с востока, мимо склада горючего (P3)
    { on: "step:2", delay: 0.5, from: CAST.soyka, text: TEXT["desert-1"]["waves[11].text"],
      fx: [{ look: { x: 4040, y: 1200, r: 220, time: 2 } }], enemies: [
      e("heavy", 4100, 1150, "hunt"), more("trooper", 4100, 1270, "hunt"), e("torcher", 4050, 1100, "hunt"), more("ricochet", 4050, 1300, "hunt")
    ] }
  ]
};

// 2. Рудная колонна: рудовозы идут по рельсам к туннелю; хребет отделяет отряд от путей.
// p(1600, 850) — развилка: здесь стрелка (D2) может увести рудовоз в тупик (map.siding)
const oreRoute = [p(120, 450), p(700, 520), p(1300, 800), p(1600, 850), p(1900, 900), p(2500, 1200), p(3100, 1300), p(3700, 1650), p(4280, 2050)];
const oreConvoy = {
  id: "desert-2",
  title: TEXT["desert-2"].title,
  brief: TEXT["desert-2"].brief,
  story: [
    TEXT["desert-2"]["story[0]"],
    TEXT["desert-2"]["story[1]"]
  ],
  storyAfter: TEXT["desert-2"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 90 },
  storm: { first: 52, every: 999, duration: 22 },
  map: desertMap({
    id: "desert-2", label: TEXT["desert-2"]["map.label"], width: 4400, height: 2600, seed: 127,
    clear: [
      { x: 500, y: 2200, r: 260 }, { x: 1900, y: 900, r: 260 }, { x: 2500, y: 1250, r: 300 }, { x: 4200, y: 2050, r: 220 },
      { x: 1200, y: 1600, r: 140 }, { x: 3300, y: 2000, r: 140 }, { x: 2900, y: 700, r: 130 }, { x: 800, y: 900, r: 130 }
    ],
    roads: [
      { width: 110, kind: "rail", path: oreRoute },
      // Тупик у развилки (D2)
      { width: 90, kind: "rail", path: [p(1600, 850), p(1800, 960), p(1980, 1060)] },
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
    pickups: [p(1290, 1600), p(3300, 2100), p(2900, 700), p(800, 900)],
    // Стрелка (D2): рычаг у развилки — выстрел переводит стрелку, следующий рудовоз уходит в тупик (at — номер точки
    // развилки в маршруте) и стоит там wait секунд
    walls: [{ kind: "railSwitch", id: "rail-switch", x: 1526, y: 916, w: 28, h: 28, destructible: true, health: 1 }],
    siding: { at: 3, junction: p(1600, 850), path: [p(1800, 960), p(1980, 1060)], lever: p(1540, 930), wait: 20 }
  }),
  start: p(500, 2200),
  objective: {
    type: "intercept", route: oreRoute, first: 6, interval: 16, need: 3,
    truck: { health: 12, speed: 70, label: TEXT["desert-2"]["objective.truck.label"] },
    escorts: [["scout", "trooper"], ["heavy", "scout"], ["tesla", "torcher"]]
  },
  messages: [
    { at: 0.6, text: TEXT["desert-2"]["messages[0].text"] },
    { at: 4, from: CAST.soyka, text: TEXT["desert-2"]["messages[1].text"] },
    { at: 40, from: CAST.soyka, text: TEXT["desert-2"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1850, 1000, "guard", 420), e("scout", 1980, 820, "guard", 420), e("sniper", 2200, 650, "guard", 600)] },
    { at: 0, enemies: [e("howitzer", 2150, 560), e("rocketTurret", 3350, 1080), e("trooper", 3150, 1180, "guard", 400)] },
    // Стрелка (D2): подсказка, когда отряд у развилки; рудовоз в тупике
    { zone: { x: 1540, y: 1000, r: 420 }, unless: "switchThrown", from: CAST.soyka, text: TEXT["desert-2"]["switch.hint"], enemies: [] },
    { on: "siding", from: CAST.soyka, text: TEXT["desert-2"]["switch.siding"], enemies: [] },
    { at: 30, text: TEXT["desert-2"]["waves[2].text"], enemies: [e("scout", 300, 2400, "hunt"), e("torcher", 200, 2300, "hunt")] },
    { at: 70, from: CAST.bor, text: TEXT["desert-2"]["waves[3].text"], enemies: [
      e("heavy", 4100, 1900, "guard", 450), e("trooper", 4000, 1800, "guard", 450), e("howitzer", 4250, 1600)
    ] }
  ]
};

// 3. Оазис: удержать насос у пруда 3 минуты; бури налетают одна за другой.
const oasis = {
  id: "desert-3",
  title: TEXT["desert-3"].title,
  brief: TEXT["desert-3"].brief,
  story: [
    TEXT["desert-3"]["story[0]"],
    TEXT["desert-3"]["story[1]"]
  ],
  storyAfter: TEXT["desert-3"].storyAfter,
  lives: 3,
  star3: { type: "health", value: 0.5, label: TEXT["desert-3"]["star3.label"] },
  storm: { first: 38, every: 62, duration: 22 },
  map: desertMap({
    id: "desert-3", label: TEXT["desert-3"]["map.label"], width: 3400, height: 2800, seed: 139,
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
  // Насос (js/frames.js, pumpGoal): вода набирается, пока рядом нет врага; с деталями — быстрее
  objective: { type: "pump", time: 120, inFull: { time: 180 }, boost: 0.25, radius: 270, depot: { x: 1700, y: 1600, w: 120, h: 90, health: 75, label: TEXT["desert-3"]["objective.depot.label"], style: "pump" } },
  messages: [
    { at: 0.6, text: TEXT["desert-3"]["messages[0].text"] },
    { at: 4, from: CAST.soyka, text: TEXT["desert-3"]["messages[1].text"] },
    { at: 30, from: CAST.soyka, text: TEXT["desert-3"]["messages[2].text"] }
  ],
  waves: [
    { at: 6, text: TEXT["desert-3"]["waves[0].text"], enemies: [e("scout", 1660, 80, "siege"), e("scout", 1740, 80, "siege"), e("trooper", 1700, 170, "siege")] },
    { at: 22, text: TEXT["desert-3"]["waves[1].text"], enemies: [e("trooper", 80, 1660, "siege"), e("trooper", 80, 1740, "siege"), e("scout", 170, 1700, "hunt")] },
    { at: 40, from: CAST.soyka, text: TEXT["desert-3"]["waves[2].text"], enemies: [
      e("heavy", 3320, 1500, "siege"), e("torcher", 3240, 1450, "siege"), more("scout", 3240, 1550, "siege")
    ] },
    { at: 58, text: TEXT["desert-3"]["waves[3].text"], enemies: [e("trooper", 1480, 2720, "siege"), more("trooper", 1560, 2700, "siege"), e("sniper", 1500, 2620, "hunt")] },
    { at: 78, from: CAST.bor, text: TEXT["desert-3"]["waves[4].text"], enemies: [
      e("howitzer", 1700, 300), e("trooper", 1650, 150, "siege"), more("shotgun", 1750, 150, "siege")
    ] },
    { at: 100, text: TEXT["desert-3"]["waves[5].text"], enemies: [
      e("torcher", 80, 1700, "siege"), e("scout", 160, 1660, "siege"), e("heavy", 3320, 1500, "siege"), more("trooper", 3240, 1550, "siege")
    ] },
    { at: 118, full: true, text: TEXT["desert-3"]["waves[6].text"], enemies: [
      e("tesla", 1500, 2700, "siege"), more("trooper", 1560, 2650, "siege"), e("ricochet", 80, 1700, "siege"), e("trooper", 160, 1740, "siege")
    ] },
    { on: "water:85", from: CAST.gaika, text: TEXT["desert-3"]["messages[3].text"], enemies: [] },
    { on: "water:70", from: CAST.gaika, text: TEXT["desert-3"]["waves[7].text"], enemies: [
      e("heavy", 1700, 90, "siege"), e("torcher", 1640, 160, "siege"), e("trooper", 80, 1700, "siege"), e("scout", 3320, 1500, "siege"),
      more("heavy", 3240, 1550, "siege"), more("mortar", 1500, 2700, "siege"), e("trooper", 1560, 2700, "siege")
    ] },
    // O1–O2: оазис оживает, когда набирается вода: круг, где буря не мешает видеть, всё шире
    { on: "water:20", from: CAST.gaika, text: TEXT["desert-3"]["oasis1.text"], enemies: [], fx: [{ oasis: { x: 1700, y: 1480, r: 340 } }] },
    { on: "water:45", from: CAST.soyka, text: TEXT["desert-3"]["oasis2.text"], enemies: [], fx: [{ oasis: { x: 1700, y: 1480, r: 460 } }] },
    { on: "water:90", from: CAST.gaika, text: TEXT["desert-3"]["oasis3.text"], enemies: [], fx: [{ oasis: { x: 1700, y: 1480, r: 580 } }] },
    // O3: каждая деталь из доп. задания — насос чихает паром (первая — с репликой Гайки)
    { on: "part:1", delay: 0.5, from: CAST.gaika, text: TEXT["desert-3"]["part.text"], enemies: [], fx: [{ steam: { x: 1700, y: 1490 } }] },
    { on: "part:2", delay: 0.5, enemies: [], fx: [{ steam: { x: 1700, y: 1490 } }] },
    { on: "part:3", delay: 0.5, enemies: [], fx: [{ steam: { x: 1700, y: 1490 } }] }
  ]
};

// 4. Рудник Глубокий: ущелья между скалами, четыре буровые, гаубицы и подмога из шахты.
const deepMine = {
  id: "desert-4",
  title: TEXT["desert-4"].title,
  brief: TEXT["desert-4"].brief,
  story: [
    TEXT["desert-4"]["story[0]"],
    TEXT["desert-4"]["story[1]"]
  ],
  storyAfter: TEXT["desert-4"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 480 } },
  map: desertMap({
    id: "desert-4", label: TEXT["desert-4"]["map.label"], width: 3800, height: 3000, seed: 151, density: 0.12,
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
    rocks: [{ x: 927, y: 2665, w: 90, h: 80 }, { x: 2854, y: 989, w: 80, h: 80 }, { x: 1223, y: 1435, w: 80, h: 80 },
      // Скала над входом в шахту (G1)
      { x: 3460, y: 20, w: 300, h: 190 }],
    pickups: [p(1000, 2300), p(2900, 2000), p(1300, 500), p(3400, 2200)],
    // Вход в шахту у конца рельсов (G1) и вагонетка у первой буровой (G2)
    mine: { x: 3600, y: 215 },
    carts: [{ id: "west", path: [p(780, 1650), p(1000, 1650), p(1500, 1550), p(1720, 1505)] }]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700), p(420, 2760), p(260, 2580)],
  allies: [
    { x: 420, y: 2760, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh },
    { x: 260, y: 2580, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: {
    type: "destroy", label: TEXT["desert-4"]["objective.label"], style: "drill", health: 16, w: 70, h: 70,
    targets: [p(450, 1650), p(1950, 450), p(3300, 900), p(2450, 2550)]
  },
  messages: [
    { at: 0.6, text: TEXT["desert-4"]["messages[0].text"] },
    { at: 5, from: CAST.ezh, text: TEXT["desert-4"]["messages[1].text"] },
    { at: 12, from: CAST.strizh, text: TEXT["desert-4"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 600, 1700, "guard", 420), e("scout", 350, 1560, "guard", 420), more("shotgun", 550, 1780, "guard", 300)] },
    { at: 0, enemies: [e("howitzer", 1350, 1600), more("trooper", 1600, 1650, "guard", 400), e("heavy", 1700, 1400, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1850, 520, "guard", 420), e("sniper", 2050, 300, "guard", 560), e("tesla", 1950, 650, "guard", 420), more("howitzer", 1300, 500)] },
    { at: 0, enemies: [
      e("heavy", 3250, 1000, "guard", 420), e("trooper", 3400, 850, "guard", 420), e("rocketTurret", 3100, 760),
      more("ricochet", 3300, 1150, "guard", 400), e("howitzer", 3600, 1100)
    ] },
    { at: 0, enemies: [e("trooper", 2350, 2450, "guard", 420), more("torcher", 2550, 2600, "guard", 400), e("turret", 2600, 2350), e("mortar", 2400, 2700, "guard", 380)] },
    { zone: { x: 1550, y: 1900, r: 220 }, checkpoint: p(1550, 2000), from: CAST.bor, text: TEXT["desert-4"]["waves[5].text"], enemies: [] },
    // G2: вагонетка на рельсах у первой буровой
    { at: 0, enemies: [], fx: [{ cart: "west" }] },
    { zone: { x: 780, y: 1650, r: 420 }, from: CAST.strizh, text: TEXT["desert-4"]["cart.hint"], enemies: [], unless: "cartCrash" },
    { on: "cartCrash", from: CAST.strizh, text: TEXT["desert-4"]["cart.crash"], enemies: [] },
    // G1: после третьей буровой шахту заваливает — подмоги больше нет
    { on: "destroyed:3", from: CAST.gaika, text: TEXT["desert-4"]["mine.text"], enemies: [], fx: [{ mineCollapse: true }, { stopWaves: "mine" }] },
    { at: 40, every: 60, inFull: { every: 45 }, tag: "mine", from: CAST.gaika, text: TEXT["desert-4"]["waves[6].text"], enemies: [
      e("trooper", 3600, 300, "hunt"), e("scout", 3650, 380, "hunt"), more("torcher", 3550, 380, "hunt")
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
  title: TEXT["desert-5"].title,
  brief: TEXT["desert-5"].brief,
  story: [
    TEXT["desert-5"]["story[0]"],
    TEXT["desert-5"]["story[1]"]
  ],
  storyAfter: TEXT["desert-5"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["desert-5"]["star3.label"] },
  storm: { first: 30, every: 55, duration: 24 },
  map: desertMap({
    id: "desert-5", label: TEXT["desert-5"]["map.label"], width: 4400, height: 2400, seed: 163, density: 0.1,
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
    walls: [{ x: 3950, y: 500, w: 24, h: 70 }, { x: 4157, y: 817, w: 80, h: 24 }],
    covers: [
      { x: 760, y: 1700, w: 60, h: 24 }, { x: 1250, y: 1250, w: 24, h: 60 }, { x: 1700, y: 1400, w: 60, h: 24 },
      { x: 2350, y: 1300, w: 24, h: 60 }, { x: 2900, y: 1050, w: 60, h: 24 }, { x: 3400, y: 820, w: 24, h: 60 },
      { x: 3850, y: 900, w: 60, h: 24 }
    ],
    rocks: [{ x: 1500, y: 1550, w: 80, h: 80 }, { x: 2792, y: 1242, w: 90, h: 80 }, { x: 3700, y: 900, w: 80, h: 80 }],
    pickups: [p(1350, 1350), p(2400, 1450), p(3300, 900), p(600, 600)],
    // W2: арка над южным ущельем — от скалы до скалы над песчаной дорогой
    arches: [{ id: "south", x1: 1740, y1: 1700, x2: 2270, y2: 1915, cut: { x: 2000, y: 2150, r: 520 } }]
  }),
  start: p(280, 1780),
  respawn: [p(280, 1780)],
  allies: [{ x: 380, y: 2000, hull: "light", weapon: "scatter", module: "dash", name: CAST.soyka }],
  // W1: глушилка заряжается 40 с и бьёт разрядом по турелям рядом с грузовиком (4 с не стреляют)
  objective: { type: "escort", route: windRoute, truck: { health: 60, speed: 70, label: TEXT["desert-5"]["objective.truck.label"], jammer: { charge: 40, radius: 600, stun: 4 } }, nearDistance: 330,
    // Перебежки (js/frames.js, TRUCK_FRAMES.dash): укрытия — точки маршрута с этими номерами
    frame: "dash", stops: [2, 4, 6, 8, 9], pace: 1.7 },
  messages: [
    { at: 0.6, text: TEXT["desert-5"]["messages[0].text"] },
    { at: 4.5, from: CAST.gaika, text: TEXT["desert-5"]["messages[1].text"] },
    { at: 22, from: CAST.soyka, text: TEXT["desert-5"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1150, 1500, "guard", 420), e("scout", 1300, 1350, "guard", 420)] },
    { on: "route:2", text: TEXT["desert-5"]["waves[1].text"], enemies: [e("shotgun", 1450, 1300, "siege"), e("scout", 1500, 1200, "siege")] },
    { on: "route:3", from: CAST.soyka, text: TEXT["desert-5"]["waves[2].text"], enemies: [
      more("trooper", 1850, 250, "siege"), e("torcher", 1800, 350, "siege"), e("howitzer", 1850, 520)
    ] },
    { on: "route:4", from: CAST.soyka, text: TEXT["desert-5"]["waves[3].text"], enemies: [e("heavy", 2000, 2250, "siege"), e("trooper", 2050, 2150, "siege")] },
    { on: "route:5", text: TEXT["desert-5"]["waves[4].text"], enemies: [e("rocketTurret", 2800, 1100), e("trooper", 2900, 1000, "siege"), more("ricochet", 3000, 1100, "siege")] },
    { on: "route:6", from: CAST.gaika, text: TEXT["desert-5"]["waves[5].text"], enemies: [more("scout", 2100, 1400, "hunt"), e("scout", 1850, 1300, "hunt"), e("torcher", 1900, 1400, "hunt")] },
    { on: "route:7", from: CAST.bor, text: TEXT["desert-5"]["waves[6].text"], enemies: [
      e("heavy", 3600, 750, "siege"), e("tesla", 3550, 650, "siege"), e("howitzer", 4100, 1000), more("trooper", 3700, 800, "siege")
    ] },
    { on: "route:8", from: CAST.gaika, text: TEXT["desert-5"]["waves[7].text"], enemies: [
      e("trooper", 4250, 450, "siege"), more("shotgun", 4300, 700, "siege"), e("torcher", 3900, 650, "hunt"), e("scout", 4150, 900, "hunt")
    ] },
    // W2: южная засада выехала — ветер валит арку над ущельем прямо на неё; глыбы перекрывают ущелье (их можно расстрелять)
    { on: "route:4", delay: 2.5, enemies: [], fx: [{ arch: "south" }] },
    { on: "arch", delay: 1.4, from: CAST.soyka, text: TEXT["desert-5"]["arch.text"], enemies: [] },
    // W1: глушилка — первый заряд и первый разряд
    { on: "jamReady", from: CAST.gaika, text: TEXT["desert-5"]["jamReady.text"], enemies: [] },
    { on: "jam", delay: 0.3, from: CAST.gaika, text: TEXT["desert-5"]["jam.text"], enemies: [] }
  ]
};

// Туннели под «Наковальней» (UPDATE.md §29, js/anvil.js): старая шахта у старта ведёт в ходы под скалой.
// Два пути — западный и восточный, по два зала, тупики с бонусами; оба сходятся в пещере прямо под фортом,
// где его держат четыре стальные опоры (стены опор ставит js/anvil.js — они ломаются).
const ANVIL_UNDER = {
  halls: [
    { x: 1500, y: 2450, r: 150 },   // под шахтой
    { x: 650, y: 1780, r: 200 },    // западный зал
    { x: 850, y: 950, r: 180 },     // западный верхний
    { x: 300, y: 1450, r: 130 },    // западный тупик
    { x: 2700, y: 1820, r: 200 },   // восточный зал
    { x: 2560, y: 950, r: 180 },    // восточный верхний
    { x: 3080, y: 2250, r: 130 },   // восточный тупик
    { x: 1700, y: 600, r: 330 }     // пещера под фортом
  ],
  tunnels: [
    { width: 130, path: [p(1500, 2450), p(1150, 2350), p(850, 2150), p(650, 1780)] },
    { width: 120, path: [p(650, 1780), p(560, 1400), p(700, 1100), p(850, 950)] },
    { width: 130, path: [p(850, 950), p(1150, 760), p(1420, 640)] },
    { width: 110, path: [p(560, 1600), p(300, 1450)] },
    { width: 130, path: [p(1500, 2450), p(1900, 2400), p(2300, 2200), p(2700, 1820)] },
    { width: 120, path: [p(2700, 1820), p(2850, 1450), p(2680, 1100), p(2560, 950)] },
    { width: 130, path: [p(2560, 950), p(2250, 760), p(1980, 640)] },
    { width: 110, path: [p(2800, 2000), p(3080, 2250)] }
  ],
  pickups: [p(300, 1450), p(3080, 2250), p(850, 950)]
};
const ANVIL_PILLARS = [p(1540, 470), p(1860, 470), p(1540, 730), p(1860, 730)];
const anvilUnder = () => Object.assign(buildUnder(ANVIL_UNDER, 3400, 2800), { pillars: ANVIL_PILLARS, fort: p(1700, 520) });
// Враги подземелья: стоят под землёй (spawnEnemy, spec.under)
const below = (list) => list.map((spec) => ({ ...spec, under: true }));

// 6. Наковальня: подход по ущелью под гаубицами → арена у выхода из каньона, форт под куполом.
const anvil = {
  id: "desert-6",
  title: TEXT["desert-6"].title,
  brief: TEXT["desert-6"].brief,
  story: [
    TEXT["desert-6"]["story[0]"],
    TEXT["desert-6"]["story[1]"]
  ],
  storyAfter: TEXT["desert-6"].storyAfter,
  lives: 3,
  boss: true,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 420 } },
  map: desertMap({
    id: "desert-6", label: TEXT["desert-6"]["map.label"], width: 3400, height: 2800, seed: 179, density: 0.1,
    clear: [
      { x: 1700, y: 900, r: 900 }, { x: 1700, y: 2650, r: 220 }, { x: 600, y: 1600, r: 160 }, { x: 2800, y: 1600, r: 160 },
      { x: 1500, y: 2450, r: 130 }
    ],
    // Старая шахта у старта (N1) — вход в туннели под фортом
    caves: [{ id: "shaft", x: 1500, y: 2450 }],
    under: anvilUnder(),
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
  // tunnels — второй путь (UPDATE.md §29, js/anvil.js): снести опоры под фортом и успеть выбраться
  objective: { type: "boss", victory: TEXT["desert-6"]["objective.victory"], tunnels: { time: 90 } },
  messages: [
    { at: 0.6, text: TEXT["desert-6"]["messages[0].text"] },
    { at: 9.5, from: CAST.bor, text: TEXT["desert-6"]["messages[1].text"] }
  ],
  waves: [
    // Вступление (N1): форт стоит с начала и спит (asleep — до события fortWake); камера 4 с на нём, управление отнято
    { at: 0, enemies: [{ type: "fort", x: 1700, y: 520, asleep: "fortWake" }], fx: [{ look: { x: 1700, y: 780, r: 420, time: 4, solo: true, lock: true } }] },
    { at: 4.6, from: CAST.soyka, text: TEXT["desert-6"]["tunnel.hint"], enemies: [], fx: [{ look: { x: 1500, y: 2450, r: 220, time: 2.4 } }] },
    { at: 0, enemies: [
      e("howitzer", 1450, 2050), e("howitzer", 1950, 2050), more("trooper", 1650, 2100, "guard", 420),
      e("scout", 1750, 2000, "guard", 420), e("shotgun", 1700, 1900, "guard", 300)
    ] },
    { zone: { x: 1700, y: 2000, r: 220 }, checkpoint: p(1700, 2100), from: CAST.soyka, text: TEXT["desert-6"]["waves[1].text"], enemies: [] },
    { zone: { x: 1700, y: 1650, r: 300 }, text: TEXT["desert-6"]["waves[2].text"], emit: "fortWake", enemies: [] },
    { zone: { x: 1700, y: 1650, r: 300 }, delay: 4, from: CAST.gaika, text: TEXT["desert-6"]["waves[3].text"], enemies: [] },
    // Туннели (N1): гарнизоны залов, по патрулю на каждом пути (patrol — маршрут), четверо в пещере под фортом
    { at: 0, under: true, enemies: below([e("trooper", 620, 1700, "guard", 300), e("scout", 720, 1860, "guard", 300)]) },
    { at: 0, under: true, enemies: below([e("shotgun", 2720, 1760, "guard", 300), e("trooper", 2640, 1890, "guard", 300)]) },
    { at: 0, under: true, patrol: [p(650, 1780), p(560, 1400), p(700, 1100), p(850, 950), p(700, 1100), p(560, 1400)],
      enemies: below([e("scout", 600, 1450, "guard", 300), e("trooper", 620, 1350, "guard", 300)]) },
    { at: 0, under: true, patrol: [p(2700, 1820), p(2850, 1450), p(2680, 1100), p(2560, 950), p(2680, 1100), p(2850, 1450)],
      enemies: below([e("scout", 2830, 1500, "guard", 300), e("shotgun", 2820, 1400, "guard", 300)]) },
    // Пещера под фортом (N2): Бор понимает, где отряд; на табличке — сколько опор стоит
    { zone: { x: 1700, y: 600, r: 330, under: true }, from: CAST.bor, text: TEXT["desert-6"]["tunnel.cave"], emit: "anvilCave", enemies: [] },
    { at: 0, under: true, enemies: below([
      e("heavy", 1700, 600, "guard", 380), e("trooper", 1460, 600, "guard", 380), more("trooper", 1940, 600, "guard", 380),
      e("shotgun", 1700, 820, "guard", 380)
    ]) }
  ]
};

// --- DLC «Защитница Пустошей» (IDEAS.md, план W1–W9) ---
// После «Наковальни» отряд Бора ушёл на север, Сойка осталась в Сухом Ключе одна. Во всех уровнях: игрок (свой танк из
// меню), друзья и боты-напарники едут вместе с Сойкой (companion — в каждой сцене рядом со стартом) и в её цвете
// (squadPalette); уровень — несколько коротких сцен (scenes); подбитые враги иногда роняют «Урон ×4»
// (quadDrops, dropQuad в js/combat.js).
const SOYKA_PALETTE = 3;
const SOYKA_TANK = { name: CAST.soyka, hull: "light", weapon: "scatter", module: "dash", palette: SOYKA_PALETTE };

// Сухой Ключ: станция посреди деревни, дорога с запада на восток, на север — дорога к перевалу (по ней уходит
// отряд). С востока к деревне ведёт проход между скал — оттуда идут машины «Кронверка».
const dryKey = desertMap({
  id: "wastes-1-gate", label: TEXT["wastes-1"]["map.label"], width: 3200, height: 2200, seed: 401, density: 0.08,
  clear: [{ x: 1250, y: 1100, r: 520 }, { x: 2300, y: 1100, r: 260 }],
  roads: [
    { width: 140, path: [p(0, 1120), p(800, 1100), p(1700, 1100), p(2400, 1080), p(3200, 1100)] },
    { width: 120, path: [p(1250, 1100), p(1280, 600), p(1350, 0)] }
  ],
  cliffs: [
    { width: 260, path: [p(2150, 0), p(2250, 450), p(2320, 820)] },
    { width: 260, path: [p(2330, 1400), p(2260, 1800), p(2180, 2200)] },
    { width: 220, path: [p(0, 300), p(500, 380), p(900, 260)] },
    { width: 220, path: [p(0, 1950), p(600, 1880), p(1000, 2000)] }
  ],
  houses: [
    { x: 880, y: 860, w: 110, h: 76 }, { x: 1480, y: 840, w: 96, h: 84 }, { x: 860, y: 1290, w: 110, h: 76 },
    { x: 1490, y: 1300, w: 96, h: 84 }, { x: 640, y: 1060, w: 84, h: 96 }, { x: 1700, y: 700, w: 90, h: 70 },
    { x: 1720, y: 1450, w: 90, h: 70 }
  ],
  covers: [
    { x: 1950, y: 980, w: 24, h: 60 }, { x: 1950, y: 1180, w: 24, h: 60 }, { x: 2050, y: 1080, w: 24, h: 60 },
    { x: 1600, y: 1020, w: 60, h: 24 }, { x: 1600, y: 1200, w: 60, h: 24 }, { x: 2600, y: 950, w: 60, h: 24 },
    { x: 2650, y: 1250, w: 60, h: 24 }
  ],
  rocks: [{ x: 2750, y: 600, w: 90, h: 80 }, { x: 2800, y: 1550, w: 90, h: 80 }, { x: 400, y: 600, w: 80, h: 80 }],
  pickups: [p(1700, 900), p(1700, 1300), p(600, 700), p(2550, 1100)]
});

// Враги с востока, из прохода между скал: siege — едут к станции и бьют её
const raid = (type, y) => e(type, 3120, y, "siege");

// Дюны к востоку от Сухого Ключа: по накатанной колее угнанные цистерны уходят на восток
const tankerRoute = [p(700, 760), p(1300, 980), p(1900, 760), p(2500, 1020), p(3100, 820), p(3750, 920)];
const dunes = desertMap({
  id: "wastes-1-dunes", label: TEXT["wastes-1"]["dunes.label"], width: 3800, height: 1800, seed: 402, density: 0.12,
  clear: [{ x: 300, y: 1000, r: 260 }],
  roads: [{ width: 120, path: tankerRoute }],
  cliffs: [
    { width: 240, path: [p(0, 120), p(900, 260), p(1700, 100), p(2600, 280), p(3800, 140)] },
    { width: 240, path: [p(0, 1700), p(1000, 1560), p(1900, 1720), p(2900, 1540), p(3800, 1700)] },
    { width: 180, path: [p(1600, 1300), p(2000, 1380)] },
    { width: 180, path: [p(2800, 480), p(3150, 420)] }
  ],
  covers: [
    { x: 1000, y: 1150, w: 60, h: 24 }, { x: 1650, y: 600, w: 24, h: 60 }, { x: 2250, y: 1180, w: 60, h: 24 },
    { x: 2850, y: 650, w: 24, h: 60 }, { x: 3350, y: 1150, w: 60, h: 24 }
  ],
  rocks: [{ x: 1150, y: 420, w: 90, h: 80 }, { x: 2050, y: 520, w: 80, h: 80 }, { x: 3000, y: 1250, w: 90, h: 80 }],
  pickups: [p(1200, 1250), p(2300, 450), p(3200, 1300)]
});

// Ущелье Шакала: извилистый проход между скал с юга на север, посередине — скальные острова.
// Шакал ждёт у первого укрытия, от огня рывками уходит ко второму, оттуда — к выходу на севере
const jackalRoute1 = [p(1300, 1850), p(1450, 1550), p(1250, 1250), p(950, 1050)];
const jackalRoute2 = [p(950, 1050), p(800, 750), p(1150, 520), p(1450, 300), p(1500, 110)];
const gorge = desertMap({
  id: "wastes-1-gorge", label: TEXT["wastes-1"]["gorge.label"], width: 2600, height: 3000, seed: 403, density: 0.1,
  clear: [{ x: 1300, y: 2800, r: 220 }, { x: 1300, y: 1850, r: 200 }, { x: 950, y: 1050, r: 200 }, { x: 1500, y: 150, r: 180 }],
  roads: [{ width: 110, path: [p(1300, 3000), p(1250, 2400), ...jackalRoute1, ...jackalRoute2.slice(1), p(1500, 0)] }],
  cliffs: [
    { width: 300, path: [p(450, 3000), p(650, 2300), p(380, 1600), p(420, 900), p(250, 0)] },
    { width: 300, path: [p(2150, 3000), p(1950, 2300), p(2250, 1600), p(1950, 800), p(2200, 0)] },
    { width: 200, path: [p(1500, 2150), p(1800, 2050)] },
    { width: 180, path: [p(1500, 1050), p(1700, 850)] },
    { width: 160, path: [p(800, 1600), p(950, 1450)] }
  ],
  covers: [
    { x: 1150, y: 2350, w: 60, h: 24 }, { x: 1450, y: 2500, w: 24, h: 60 }, { x: 1150, y: 1700, w: 24, h: 60 },
    { x: 1600, y: 1600, w: 60, h: 24 }, { x: 1050, y: 850, w: 60, h: 24 }, { x: 1300, y: 600, w: 24, h: 60 }
  ],
  rocks: [{ x: 1600, y: 2650, w: 80, h: 80 }, { x: 900, y: 2050, w: 80, h: 80 }, { x: 1650, y: 400, w: 80, h: 80 }],
  pickups: [p(1000, 2400), p(1650, 1350), p(800, 500)]
});

// 1. «Одна»: проводы отряда и первый набег на Сухой Ключ. Сцены — W1 (ворота), дальше W2 (погоня, водокачка, «Шакал»)
const wastesAlone = {
  id: "wastes-1",
  title: TEXT["wastes-1"].title,
  brief: TEXT["wastes-1"].brief,
  story: [TEXT["wastes-1"]["story[0]"], TEXT["wastes-1"]["story[1]"]],
  storyAfter: TEXT["wastes-1"].storyAfter,
  lives: 3,
  star3: { type: "time", value: 840 },
  companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE,
  quadDrops: { teach: { from: CAST.soyka, text: TEXT["wastes-1"]["quad.teach"] } },
  map: dryKey,
  start: p(1350, 1100),
  respawn: [p(1250, 1180)],
  objective: { type: "defend", duration: 90, depot: { x: 1180, y: 1100, w: 120, h: 90, label: TEXT["wastes-1"]["gate.depot"], health: 30 },
    victory: TEXT["wastes-1"]["gate.victory"] },
  waves: []
};
const wastesTalk = (key) => ({ lines: TEXT["wastes-1"][key] });
wastesAlone.scenes = [
  // Сцена 1 «Ворота»: грузовик Гайки уходит на север, следом — набег с востока; 90 с удержать станцию
  {
    map: dryKey, start: wastesAlone.start, respawn: wastesAlone.respawn, objective: wastesAlone.objective,
    messages: [
      { at: 0.6, text: TEXT["wastes-1"]["gate.messages[0]"] },
      { at: 3, from: CAST.bor, text: TEXT["wastes-1"]["gate.messages[1]"] },
      { at: 50, from: CAST.bor, text: TEXT["wastes-1"]["gate.messages[2]"] },
      { at: 56, from: CAST.soyka, text: TEXT["wastes-1"]["gate.messages[3]"] }
    ],
    waves: [
      { at: 0, enemies: [], fx: [{ truck: { route: [p(1300, 1000), p(1290, 700), p(1330, 300), p(1350, 30)], speed: 120, label: CAST.gaika } }] },
      { at: 9, from: CAST.soyka, text: TEXT["wastes-1"]["gate.waves[1]"], enemies: [raid("scout", 1000), raid("scout", 1200), raid("trooper", 1100)] },
      { at: 22, every: 13, limit: 5, enemies: [raid("scout", 960), raid("trooper", 1240)] },
      { at: 38, from: CAST.soyka, text: TEXT["wastes-1"]["gate.waves[3]"], enemies: [e("trooper", 2700, 150, "siege"), e("scout", 2900, 200, "siege"), e("trooper", 2700, 2050, "siege")] },
      { at: 58, enemies: [raid("heavy", 1100), raid("trooper", 950), raid("shotgun", 1250)] },
      { at: 72, enemies: [raid("scout", 1000), raid("scout", 1200), e("trooper", 2900, 2000, "siege")] }
    ],
    talk: wastesTalk("talk[0]")
  },
  // Сцена 2 «Дюны»: четыре угнанные цистерны с охраной уходят по колее на восток — подбить три, пока не ушли
  {
    map: dunes, start: p(260, 1000), respawn: [p(260, 1000)],
    objective: {
      type: "intercept", route: tankerRoute, first: 3, interval: 11, need: 3,
      truck: { health: 9, speed: 88, label: TEXT["wastes-1"]["dunes.tanker"] },
      texts: {
        end: TEXT["wastes-1"]["dunes.end"], lost: TEXT["wastes-1"]["dunes.lost"], won: TEXT["wastes-1"]["dunes.won"], clean: TEXT["wastes-1"]["dunes.clean"],
        killed: TEXT["wastes-1"]["dunes.killed"], chip: TEXT["wastes-1"]["dunes.chip"]
      },
      escorts: [["scout"], ["runner", "trooper"], ["shotgun", "scout"]]
    },
    messages: [
      { at: 0.6, text: TEXT["wastes-1"]["dunes.messages[0]"] },
      { at: 2, from: CAST.soyka, text: TEXT["wastes-1"]["dunes.messages[1]"] },
      { at: 30, from: CAST.soyka, text: TEXT["wastes-1"]["dunes.messages[2]"] }
    ],
    waves: [
      { at: 0, enemies: [e("turret", 2050, 560), e("trooper", 1700, 1250, "guard", 360), e("scout", 2900, 1250, "guard", 360)] }
    ],
    talk: wastesTalk("talk[1]")
  },
  // Сцена 3 «Водокачка»: тараны с севера и востока идут на водокачку — продержаться 75 с
  {
    map: dryKey, start: p(1300, 820), respawn: [p(1300, 820)],
    objective: { type: "defend", duration: 75, depot: { x: 1160, y: 640, w: 90, h: 110, label: TEXT["wastes-1"]["tower.depot"], health: 24 },
      victory: TEXT["wastes-1"]["tower.victory"] },
    messages: [
      { at: 0.6, text: TEXT["wastes-1"]["tower.messages[0]"] },
      { at: 3, from: CAST.soyka, text: TEXT["wastes-1"]["tower.messages[1]"] }
    ],
    waves: [
      { at: 6, enemies: [raid("rammer", 1100), raid("scout", 950)] },
      { at: 16, from: CAST.soyka, text: TEXT["wastes-1"]["tower.waves[1]"], enemies: [e("rammer", 1350, 40, "siege"), e("scout", 1250, 60, "siege")] },
      { at: 28, every: 12, limit: 4, enemies: [raid("rammer", 1050), raid("trooper", 1200)] },
      { at: 45, enemies: [e("rammer", 1350, 40, "siege"), e("heavy", 1450, 60, "siege"), raid("scout", 1000)] }
    ],
    talk: wastesTalk("talk[2]")
  },
  // Сцена 4 «Ущелье»: вожак налётчиков Шакал — сбить, пока не ушёл из ущелья на север
  {
    map: gorge, start: p(1300, 2850), respawn: [p(1300, 2850)],
    objective: {
      type: "hunt",
      commander: { type: "jackal", name: TEXT["wastes-1"]["gorge.jackal"], health: 26 },
      routes: [jackalRoute1, jackalRoute2],
      spook: 380,
      escapeLabel: TEXT["wastes-1"]["gorge.escape"],
      victory: TEXT["wastes-1"]["gorge.victory"]
    },
    messages: [
      { at: 0.6, text: TEXT["wastes-1"]["gorge.messages[0]"] },
      { at: 2.5, from: CAST.soyka, text: TEXT["wastes-1"]["gorge.messages[1]"] }
    ],
    waves: [
      { at: 0, enemies: [
        e("trooper", 1150, 2250, "guard", 320), e("scout", 1500, 2350, "guard", 320),
        e("shotgun", 1450, 1800, "guard", 300), e("trooper", 1150, 1900, "guard", 300),
        e("turret", 800, 1150), e("scout", 1100, 1000, "guard", 300), e("trooper", 1300, 450, "guard", 300)
      ] },
      { zone: { x: 1000, y: 1100, r: 300 }, from: CAST.soyka, text: TEXT["wastes-1"]["gorge.waves[1]"], enemies: [e("runner", 1500, 120, "hunt"), e("runner", 1200, 140, "hunt")] }
    ]
  }
];

// 2. «Караван»: водовоз из Сухого Ключа в оазис Белый Камень, где «Кронверк» разбил насос. Четыре сцены:
// тракт с засадами из-под песка → буря → сухое русло под гаубицами → оборона водовоза у оазиса.
// Засада из-под песка: враги появляются у колеи вместе с фонтаном песка (emerge — заранее на карте не стоят)
const sandAmbush = (wave, list) => ({ ...wave, enemies: list.map((spec) => ({ ...spec, emerge: true })), fx: [{ sandPuff: list.map((spec) => p(spec.x, spec.y)) }] });

const caravanRoute = [p(200, 820), p(900, 700), p(1600, 920), p(2300, 700), p(3000, 860), p(3450, 800)];
const caravanTrail = desertMap({
  id: "wastes-2-trail", label: TEXT["wastes-2"]["trail.label"], width: 3600, height: 1600, seed: 411, density: 0.1,
  clear: [{ x: 250, y: 900, r: 260 }],
  roads: [{ width: 120, path: caravanRoute }],
  cliffs: [
    { width: 240, path: [p(0, 100), p(1200, 240), p(2400, 90), p(3600, 220)] },
    { width: 240, path: [p(0, 1520), p(1100, 1380), p(2300, 1540), p(3600, 1400)] },
    { width: 170, path: [p(1250, 450), p(1500, 380)] },
    { width: 170, path: [p(2550, 1100), p(2800, 1180)] }
  ],
  covers: [
    { x: 800, y: 950, w: 60, h: 24 }, { x: 1400, y: 650, w: 24, h: 60 }, { x: 2000, y: 1000, w: 60, h: 24 },
    { x: 2700, y: 600, w: 24, h: 60 }, { x: 3200, y: 1050, w: 60, h: 24 }
  ],
  rocks: [{ x: 1900, y: 400, w: 90, h: 80 }, { x: 600, y: 1150, w: 80, h: 80 }],
  pickups: [p(1100, 1150), p(2150, 420), p(3100, 500)]
});

const stormRoute = [p(250, 1750), p(800, 1500), p(1200, 1100), p(1850, 1000), p(2400, 650), p(3150, 300)];
const caravanStorm = desertMap({
  id: "wastes-2-storm", label: TEXT["wastes-2"]["storm.label"], width: 3400, height: 2000, seed: 412, density: 0.14,
  clear: [{ x: 300, y: 1750, r: 240 }, { x: 3150, y: 300, r: 200 }],
  roads: [{ width: 120, path: stormRoute }],
  cliffs: [
    { width: 220, path: [p(400, 0), p(700, 600), p(400, 1100)] },
    { width: 220, path: [p(1500, 2000), p(1900, 1500), p(2600, 1450)] },
    { width: 180, path: [p(1500, 500), p(1800, 650)] },
    { width: 200, path: [p(3400, 1100), p(2900, 1000)] }
  ],
  covers: [
    { x: 900, y: 1700, w: 60, h: 24 }, { x: 1300, y: 1350, w: 24, h: 60 }, { x: 1700, y: 1200, w: 60, h: 24 },
    { x: 2300, y: 900, w: 24, h: 60 }, { x: 2800, y: 450, w: 60, h: 24 }
  ],
  rocks: [{ x: 1000, y: 900, w: 90, h: 80 }, { x: 2150, y: 1150, w: 80, h: 80 }, { x: 2650, y: 200, w: 80, h: 80 }],
  pickups: [p(700, 1200), p(1600, 1450), p(2600, 800)]
});

// Сухое русло: колея по дну между двумя берегами-скалами; на берегах — гаубицы, к ним ведут пологие съезды
const bedRoute = [p(1500, 2350), p(1450, 1900), p(1550, 1450), p(1450, 1000), p(1550, 550), p(1500, 120)];
const caravanBed = desertMap({
  id: "wastes-2-bed", label: TEXT["wastes-2"]["bed.label"], width: 3000, height: 2400, seed: 413, density: 0.1,
  clear: [{ x: 1500, y: 2300, r: 200 }, { x: 650, y: 1700, r: 150 }, { x: 2350, y: 1250, r: 150 }, { x: 650, y: 750, r: 150 }, { x: 2350, y: 500, r: 150 }],
  roads: [{ width: 130, path: bedRoute }],
  cliffs: [
    // Левый берег с двумя съездами (разрывы у y 1900 и 1000)
    { width: 160, path: [p(1180, 2400), p(1170, 2050)] },
    { width: 160, path: [p(1170, 1760), p(1200, 1150)] },
    { width: 160, path: [p(1180, 860), p(1170, 0)] },
    // Правый берег со съездами у y 1450 и 550
    { width: 160, path: [p(1820, 2400), p(1830, 1600)] },
    { width: 160, path: [p(1830, 1300), p(1800, 700)] },
    { width: 160, path: [p(1830, 400), p(1820, 0)] }
  ],
  covers: [
    { x: 700, y: 1900, w: 60, h: 24 }, { x: 2300, y: 1450, w: 60, h: 24 }, { x: 700, y: 950, w: 60, h: 24 },
    { x: 2300, y: 650, w: 60, h: 24 }, { x: 1500, y: 1650, w: 24, h: 50 }, { x: 1500, y: 800, w: 24, h: 50 }
  ],
  rocks: [{ x: 400, y: 1300, w: 90, h: 80 }, { x: 2550, y: 1900, w: 90, h: 80 }, { x: 2550, y: 900, w: 80, h: 80 }],
  pickups: [p(600, 2100), p(2400, 1000), p(600, 500)]
});

// Оазис Белый Камень: пруд с пальмами, дома, разбитый насос; водовоз стоит у пруда
const whiteStone = desertMap({
  id: "wastes-2-oasis", label: TEXT["wastes-2"]["oasis.label"], width: 3000, height: 2200, seed: 414, density: 0.08,
  clear: [{ x: 1500, y: 1100, r: 520 }],
  roads: [
    { width: 130, path: [p(0, 1150), p(800, 1120), p(1350, 1120)] },
    { width: 120, path: [p(1500, 1250), p(1520, 1700), p(1500, 2200)] },
    { width: 120, path: [p(1650, 1100), p(2300, 1000), p(3000, 1050)] }
  ],
  rivers: [{ width: 170, path: [p(1300, 900), p(1500, 950), p(1720, 880)] }],
  palms: [p(1240, 820), p(1420, 800), p(1640, 790), p(1800, 850), p(1220, 1000), p(1820, 1010)],
  houses: [
    { x: 1050, y: 1250, w: 100, h: 80 }, { x: 1800, y: 1250, w: 90, h: 80 }, { x: 1100, y: 600, w: 90, h: 76 },
    { x: 1850, y: 600, w: 96, h: 80 }
  ],
  cliffs: [
    { width: 220, path: [p(0, 300), p(700, 450), p(1100, 250)] },
    { width: 220, path: [p(2000, 250), p(2500, 420), p(3000, 300)] },
    { width: 220, path: [p(0, 1950), p(800, 1850)] },
    { width: 220, path: [p(2200, 1850), p(3000, 1980)] }
  ],
  covers: [
    { x: 1300, y: 1350, w: 60, h: 24 }, { x: 1650, y: 1350, w: 60, h: 24 }, { x: 900, y: 1050, w: 24, h: 60 },
    { x: 2100, y: 1050, w: 24, h: 60 }, { x: 1480, y: 1550, w: 60, h: 24 }
  ],
  rocks: [{ x: 600, y: 800, w: 80, h: 80 }, { x: 2400, y: 1500, w: 90, h: 80 }],
  pickups: [p(800, 1400), p(2200, 800), p(1500, 1800)]
});

const wastesCaravan = {
  id: "wastes-2",
  title: TEXT["wastes-2"].title,
  brief: TEXT["wastes-2"].brief,
  story: [TEXT["wastes-2"]["story[0]"], TEXT["wastes-2"]["story[1]"]],
  storyAfter: TEXT["wastes-2"].storyAfter,
  lives: 3,
  star3: { type: "time", value: 780 },
  companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE,
  quadDrops: {},
  map: caravanTrail,
  start: p(330, 960),
  objective: { type: "escort", route: caravanRoute, truck: { health: 50, speed: 80, label: TEXT["wastes-2"]["truck"] }, nearDistance: 360 },
  waves: []
};
const caravanTalk = (key) => ({ lines: TEXT["wastes-2"][key] });
wastesCaravan.scenes = [
  // Сцена 1 «Тракт»: водовоз идёт по колее на восток; дважды из-под песка вылезает засада
  {
    map: caravanTrail, start: wastesCaravan.start, respawn: [p(330, 960)],
    objective: { ...wastesCaravan.objective, endLabel: TEXT["wastes-2"]["trail.end"], victory: TEXT["wastes-2"]["trail.victory"] },
    messages: [
      { at: 0.6, text: TEXT["wastes-2"]["trail.messages[0]"] },
      { at: 3, from: CAST.soyka, text: TEXT["wastes-2"]["trail.messages[1]"] }
    ],
    waves: [
      { at: 0, enemies: [e("trooper", 1650, 1150, "guard", 380), e("scout", 1750, 600, "guard", 380)] },
      sandAmbush({ on: "route:1", from: CAST.soyka, text: TEXT["wastes-2"]["trail.waves[1]"] }, [e("scout", 1150, 600, "siege"), e("trooper", 1250, 980, "siege"), e("scout", 1350, 560, "siege")]),
      sandAmbush({ on: "route:3", text: TEXT["wastes-2"]["trail.waves[2]"] }, [e("runner", 2550, 900, "siege"), e("shotgun", 2650, 560, "siege"), e("runner", 2750, 980, "siege")]),
      { on: "route:4", enemies: [e("heavy", 3350, 1050, "siege"), e("trooper", 3350, 600, "siege")] }
    ],
    talk: caravanTalk("talk[0]")
  },
  // Сцена 2 «Буря»: всю сцену — песчаная буря (видно только рядом, турели слепнут); враги рыщут в пыли
  {
    map: caravanStorm, start: p(380, 1650), respawn: [p(380, 1650)],
    objective: { type: "escort", route: stormRoute, truck: { health: 50, speed: 74, label: TEXT["wastes-2"]["truck"] }, nearDistance: 300,
      endLabel: TEXT["wastes-2"]["storm.end"], victory: TEXT["wastes-2"]["storm.victory"] },
    messages: [
      { at: 0.6, text: TEXT["wastes-2"]["storm.messages[0]"] },
      { at: 3, from: CAST.soyka, text: TEXT["wastes-2"]["storm.messages[1]"] },
      { at: 26, from: CAST.soyka, text: TEXT["wastes-2"]["storm.messages[2]"] }
    ],
    waves: [
      { at: 0, enemies: [e("turret", 1350, 900), e("turret", 2500, 450), e("trooper", 1900, 800, "guard", 360)], fx: [{ storm: { time: 600, blind: true } }] },
      { on: "route:1", enemies: [e("runner", 600, 1100, "hunt"), e("runner", 1300, 1700, "hunt")] },
      sandAmbush({ on: "route:2", from: CAST.soyka, text: TEXT["wastes-2"]["storm.waves[2]"] }, [e("scout", 1700, 1250, "siege"), e("trooper", 1950, 1250, "siege"), e("lancer", 1800, 750, "siege")]),
      { on: "route:4", enemies: [e("heavy", 2900, 600, "siege"), e("scout", 3000, 200, "siege"), e("runner", 2600, 900, "hunt")] }
    ],
    talk: caravanTalk("talk[1]")
  },
  // Сцена 3 «Русло»: по дну высохшей реки, на берегах — гаубицы; водовоз ждёт, пока рядом опасно
  {
    map: caravanBed, start: p(1380, 2300), respawn: [p(1380, 2300)],
    objective: { type: "escort", route: bedRoute, truck: { health: 50, speed: 76, label: TEXT["wastes-2"]["truck"] }, nearDistance: 340,
      endLabel: TEXT["wastes-2"]["bed.end"], victory: TEXT["wastes-2"]["bed.victory"] },
    messages: [
      { at: 0.6, text: TEXT["wastes-2"]["bed.messages[0]"] },
      { at: 3, from: CAST.soyka, text: TEXT["wastes-2"]["bed.messages[1]"] }
    ],
    waves: [
      { at: 0, enemies: [
        e("howitzer", 650, 1700), e("howitzer", 2350, 1250), e("howitzer", 650, 750), e("howitzer", 2350, 500),
        e("trooper", 800, 1800, "guard", 300), e("scout", 2200, 1150, "guard", 300), e("trooper", 2200, 600, "guard", 300)
      ] },
      sandAmbush({ on: "route:2", from: CAST.soyka, text: TEXT["wastes-2"]["bed.waves[1]"] }, [e("shotgun", 1450, 1200, "siege"), e("scout", 1600, 1150, "siege")]),
      { on: "route:3", enemies: [e("runner", 1500, 120, "hunt"), e("trooper", 1400, 200, "siege")] }
    ],
    talk: caravanTalk("talk[2]")
  },
  // Сцена 4 «Белый Камень»: пока жители чинят насос, водовоз у пруда — продержаться 80 с
  {
    map: whiteStone, start: p(1500, 1300), respawn: [p(1500, 1350)],
    objective: { type: "defend", duration: 80, depot: { kind: "truck", x: 1500, y: 1120, w: 60, h: 60, label: TEXT["wastes-2"]["truck"], health: 30 },
      victory: TEXT["wastes-2"]["oasis.victory"] },
    messages: [
      { at: 0.6, text: TEXT["wastes-2"]["oasis.messages[0]"] },
      { at: 3, from: CAST.soyka, text: TEXT["wastes-2"]["oasis.messages[1]"] },
      { at: 62, from: CAST.soyka, text: TEXT["wastes-2"]["oasis.messages[2]"] }
    ],
    waves: [
      { at: 6, from: CAST.soyka, text: TEXT["wastes-2"]["oasis.waves[0]"], enemies: [e("scout", 2950, 1050, "siege"), e("trooper", 2950, 950, "siege"), e("scout", 50, 1150, "siege")] },
      { at: 18, every: 12, limit: 4, enemies: [e("trooper", 1500, 2150, "siege"), e("runner", 2950, 1050, "siege")] },
      sandAmbush({ at: 32, from: CAST.soyka, text: TEXT["wastes-2"]["oasis.waves[2]"] }, [e("shotgun", 1000, 900, "siege"), e("scout", 2000, 1300, "siege"), e("trooper", 1100, 1500, "siege")]),
      { at: 50, enemies: [e("heavy", 50, 1100, "siege"), e("rammer", 2950, 1000, "siege"), e("trooper", 1500, 2150, "siege")] }
    ]
  }
];

// --- DLC «Защитница Пустошей», уровни 3–10 (W4–W11; механики — js/wastes.js) ---
const wt = (n, key) => TEXT["wastes-" + n][key];
const wtalk = (n, key) => ({ lines: TEXT["wastes-" + n][key] });
const wmsg = (n, list) => list.map(([at, key, from]) => ({ at, text: wt(n, key), ...(from ? { from } : {}) }));
// Ночная карта (уровень «Ночь дронов») и пещера чёрных песков (theme.blackout — свет только вокруг танка, js/render.js)
const nightMap = (map, id) => ({ ...map, id, theme: { ...map.theme, night: true } });
const blackMap = (map) => { map.theme = { ...map.theme, night: true, blackout: true }; return map; };
// «Чёрные» Колибри (уровни 6 и 9): союзники в чёрном, вдали от отряда — в невидимости (js/wastes.js, cloak)
const blackPack = (x, y) => [
  { x, y, hull: "medium", weapon: "railgun", module: "dash", palette: 8, name: CAST.kolibri, cloak: true },
  { x: x + 80, y: y + 60, hull: "light", weapon: "scatter", module: "dash", palette: 8, name: TEXT["world:wastes"]["black.1"], cloak: true },
  { x: x - 80, y: y + 60, hull: "light", weapon: "tweens", module: "smoke", palette: 8, name: TEXT["world:wastes"]["black.2"], cloak: true }
];
const SOYKA_CROSS = { ...SOYKA_TANK, weapon: "cross" }; // «Крестовик» — у всех, у Сойки тоже

// ===== 3. «Ночь дронов» =====
// Ночь в Сухом Ключе: зажечь четыре фонаря → удержать генератор под роем → по пеленгу через каньон → «Матка роя» на мачте
const dryNight = nightMap(dryKey, "wastes-3-night");
const lampSpots = [p(1000, 720), p(1620, 760), p(1450, 1560), p(760, 1500)];
const bearingRoute = [p(250, 1650), p(800, 1500), p(1300, 1000), p(1900, 900), p(2500, 500), p(3000, 300)];
const bearingCanyon = nightMap(desertMap({
  id: "wastes-3-canyon", label: wt(3, "canyon.label"), width: 3200, height: 1900, seed: 431, density: 0.12,
  clear: [{ x: 250, y: 1650, r: 220 }, { x: 3000, y: 300, r: 220 }],
  roads: [{ width: 120, path: bearingRoute }],
  cliffs: [
    { width: 240, path: [p(0, 1250), p(600, 1150), p(1000, 700), p(1500, 600), p(2100, 520), p(2400, 120)] },
    { width: 240, path: [p(500, 1900), p(1200, 1450), p(1800, 1250), p(2500, 950), p(3200, 800)] },
    { width: 160, path: [p(1500, 900), p(1650, 980)] }
  ],
  covers: [{ x: 900, y: 1600, w: 60, h: 24 }, { x: 1400, y: 1150, w: 24, h: 60 }, { x: 2100, y: 850, w: 60, h: 24 }, { x: 2700, y: 520, w: 24, h: 60 }],
  rocks: [{ x: 1700, y: 1050, w: 80, h: 80 }, { x: 2300, y: 700, w: 80, h: 80 }],
  pickups: [p(1100, 1300), p(2400, 800)]
}), "wastes-3-canyon");
const mastField = nightMap(desertMap({
  id: "wastes-3-mast", label: wt(3, "mast.label"), width: 2600, height: 2000, seed: 432, density: 0.1,
  clear: [{ x: 1300, y: 900, r: 380 }, { x: 1300, y: 1800, r: 200 }],
  roads: [{ width: 120, path: [p(1300, 2000), p(1300, 1300), p(1300, 900)] }],
  cliffs: [
    { width: 220, path: [p(0, 400), p(600, 300), p(900, 0)] },
    { width: 220, path: [p(1800, 0), p(2100, 350), p(2600, 400)] }
  ],
  houses: [{ x: 1250, y: 850, w: 100, h: 100 }],
  covers: [
    { x: 900, y: 1100, w: 60, h: 24 }, { x: 1700, y: 1100, w: 60, h: 24 }, { x: 1000, y: 650, w: 24, h: 60 },
    { x: 1600, y: 650, w: 24, h: 60 }, { x: 1300, y: 1450, w: 60, h: 24 }
  ],
  rocks: [{ x: 600, y: 1300, w: 90, h: 80 }, { x: 2000, y: 1300, w: 90, h: 80 }],
  pickups: [p(700, 900), p(1900, 900), p(1300, 1650)]
}), "wastes-3-mast");

const wastesDrones = {
  id: "wastes-3", title: wt(3, "title"), brief: wt(3, "brief"), story: [wt(3, "story[0]"), wt(3, "story[1]")], storyAfter: wt(3, "storyAfter"),
  lives: 3, star3: { type: "time", value: 840 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: dryNight, start: p(1300, 1100), respawn: [p(1300, 1100)],
  objective: { type: "gather", items: lampSpots, item: "lantern", label: wt(3, "lamps.label"), victory: wt(3, "lamps.victory") },
  waves: []
};
wastesDrones.scenes = [
  // Сцена 1 «Фонари»: объехать четыре фонарных столба станции; после второго — первые дроны
  {
    map: dryNight, start: p(1300, 1100), respawn: [p(1300, 1100)],
    objective: { type: "gather", items: lampSpots, item: "lantern", label: wt(3, "lamps.label"), victory: wt(3, "lamps.victory") },
    messages: wmsg(3, [[0.6, "lamps.messages[0]"], [3, "lamps.messages[1]", CAST.soyka]]),
    waves: [
      { on: "gift:1", from: CAST.soyka, text: wt(3, "lamps.waves[0]"), enemies: [] },
      { on: "gift:2", text: wt(3, "lamps.waves[1]"), enemies: [e("drone", 3100, 300), e("drone", 3100, 1900), e("drone", 100, 300)] },
      { on: "gift:3", enemies: [e("drone", 1350, 40), e("drone", 3100, 1100), e("runner", 3120, 1050, "hunt"), e("runner", 3120, 1150, "hunt")] }
    ],
    talk: wtalk(3, "talk[0]")
  },
  // Сцена 2 «Генератор»: свет погас — генератор станции под роем 2 минуты
  {
    map: dryNight, start: p(1300, 1180), respawn: [p(1300, 1200)],
    objective: { type: "defend", duration: 120, depot: { kind: "generator", x: 1180, y: 1100, w: 60, h: 60, label: wt(3, "gen.depot"), health: 30 },
      victory: wt(3, "gen.victory") },
    messages: wmsg(3, [[0.6, "gen.messages[0]"], [3, "gen.messages[1]", CAST.soyka], [95, "gen.messages[2]", CAST.soyka]]),
    waves: [
      { at: 5, enemies: [e("drone", 3100, 400), e("drone", 3100, 1800), e("drone", 100, 400)] },
      { at: 16, every: 14, limit: 6, enemies: [e("drone", 3100, 1100), e("drone", 1350, 40), raid("runner", 1050)] },
      { at: 30, from: CAST.soyka, text: wt(3, "gen.waves[2]"), enemies: [raid("scout", 1000), raid("trooper", 1150), e("bomber", 60, 1120, "siege")] },
      { at: 60, text: wt(3, "gen.waves[3]"), enemies: [e("drone", 100, 2100), e("drone", 3100, 2100), e("drone", 100, 100), e("drone", 3100, 100), raid("heavy", 1100)] },
      { at: 88, enemies: [e("drone", 1350, 40), e("drone", 1450, 40), raid("wasp", 1000), raid("scout", 1200)] }
    ],
    talk: wtalk(3, "talk[1]")
  },
  // Сцена 3 «Пеленг»: по пеленгу через ночной каньон к мачте-ретранслятору; дроны из засад
  {
    map: bearingCanyon, start: p(300, 1700), respawn: [p(300, 1700)],
    objective: { type: "reach", zone: { x: 3000, y: 300, r: 130 }, label: wt(3, "canyon.goal"), victory: wt(3, "canyon.victory") },
    messages: wmsg(3, [[0.6, "canyon.messages[0]"], [3, "canyon.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("turret", 1350, 1250), e("trooper", 1250, 1050, "guard", 300), e("turret", 2350, 760), e("scout", 2150, 800, "guard", 300)] },
      { zone: { x: 850, y: 1500, r: 300 }, from: CAST.soyka, text: wt(3, "canyon.waves[1]"), enemies: [e("drone", 1500, 700), e("drone", 1700, 700), e("drone", 400, 1100)] },
      { zone: { x: 1900, y: 900, r: 300 }, text: wt(3, "canyon.waves[2]"), enemies: [e("drone", 2600, 300), e("drone", 2700, 1200), e("runner", 2900, 400, "hunt"), e("wasp", 2950, 350, "hunt")] },
      { zone: { x: 2500, y: 520, r: 280 }, enemies: [e("drone", 3100, 900), e("drone", 3150, 100), e("heavy", 2950, 250, "guard", 300)] }
    ],
    talk: wtalk(3, "talk[2]")
  },
  // Сцена 4 «Мачта»: над мачтой висит «Матка роя» — сбить её и весь рой
  {
    map: mastField, start: p(1300, 1850), respawn: [p(1300, 1850)], bossMusic: true,
    objective: { type: "eliminate", victory: wt(3, "mast.victory") },
    messages: wmsg(3, [[0.6, "mast.messages[0]"], [3, "mast.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [{ type: "swarmMother", x: 1300, y: 700 }, e("drone", 1150, 650), e("drone", 1450, 650), e("trooper", 900, 1000, "guard", 300), e("trooper", 1700, 1000, "guard", 300)] },
      { at: 25, every: 22, limit: 3, enemies: [e("drone", 100, 100), e("drone", 2500, 100), e("runner", 100, 1500, "hunt")] }
    ]
  }
];

// ===== 4. «Чёрные пески» =====
// Буря загоняет в пещеру → лабиринт в темноте (свет только от танка, монолог Сойки) → зал «Голиафа»: катушка →
// пески приходят в движение — гонка к выходу
const stormDunes = desertMap({
  id: "wastes-4-storm", label: wt(4, "storm.label"), width: 3400, height: 1800, seed: 441, density: 0.12,
  clear: [{ x: 250, y: 900, r: 240 }, { x: 3150, y: 900, r: 200 }],
  roads: [{ width: 110, path: [p(200, 900), p(1000, 1050), p(1800, 800), p(2600, 950), p(3200, 900)] }],
  cliffs: [
    { width: 260, path: [p(0, 150), p(1200, 300), p(2400, 120), p(3400, 300)] },
    { width: 260, path: [p(0, 1700), p(1100, 1550), p(2300, 1720), p(3400, 1500)] },
    { width: 300, path: [p(3300, 500), p(3200, 700)] }, { width: 300, path: [p(3300, 1300), p(3200, 1100)] }
  ],
  covers: [{ x: 700, y: 1100, w: 60, h: 24 }, { x: 1400, y: 750, w: 24, h: 60 }, { x: 2100, y: 1000, w: 60, h: 24 }, { x: 2800, y: 800, w: 24, h: 60 }],
  rocks: [{ x: 1100, y: 600, w: 90, h: 80 }, { x: 2400, y: 1250, w: 90, h: 80 }],
  pickups: [p(1200, 1300), p(2300, 600)]
});
// Лабиринт: три стены с проходами то справа, то слева; старт внизу слева, выход в зал — вверху слева
const blackMaze = blackMap(desertMap({
  id: "wastes-4-maze", label: wt(4, "maze.label"), width: 2800, height: 2000, seed: 442, density: 0.05,
  clear: [{ x: 250, y: 1780, r: 200 }],
  cliffs: [
    { width: 200, path: [p(0, 1450), p(2150, 1450)] },
    { width: 200, path: [p(650, 1000), p(2800, 1000)] },
    { width: 200, path: [p(0, 550), p(2150, 550)] },
    { width: 160, path: [p(1100, 2000), p(1100, 1720)] },
    { width: 160, path: [p(1700, 1000), p(1700, 1230)] },
    { width: 160, path: [p(1000, 550), p(1000, 780)] },
    { width: 160, path: [p(1600, 0), p(1600, 260)] }
  ],
  rocks: [{ x: 600, y: 1700, w: 70, h: 70 }, { x: 2400, y: 1700, w: 80, h: 70 }, { x: 1300, y: 1200, w: 70, h: 70 }, { x: 2300, y: 780, w: 70, h: 70 }, { x: 600, y: 300, w: 70, h: 70 }],
  pickups: [p(2500, 1250), p(300, 800)]
}));
const goliathHall = blackMap(desertMap({
  id: "wastes-4-hall", label: wt(4, "hall.label"), width: 2400, height: 1800, seed: 443, density: 0.05,
  clear: [{ x: 1200, y: 800, r: 320 }, { x: 1200, y: 1650, r: 180 }],
  cliffs: [
    { width: 240, path: [p(0, 300), p(700, 200), p(1000, 0)] }, { width: 240, path: [p(1400, 0), p(1700, 200), p(2400, 300)] },
    { width: 240, path: [p(0, 1400), p(600, 1500), p(900, 1800)] }, { width: 240, path: [p(1500, 1800), p(1800, 1500), p(2400, 1400)] }
  ],
  rocks: [{ x: 900, y: 700, w: 70, h: 70 }, { x: 1450, y: 650, w: 70, h: 70 }, { x: 1000, y: 1050, w: 70, h: 70 }, { x: 1400, y: 1050, w: 70, h: 70 }],
  covers: [{ x: 600, y: 900, w: 24, h: 60 }, { x: 1800, y: 900, w: 24, h: 60 }],
  pickups: [p(400, 800), p(2000, 800)]
}));
const sandsRun = blackMap(desertMap({
  id: "wastes-4-run", label: wt(4, "run.label"), width: 3600, height: 1400, seed: 444, density: 0.05,
  clear: [{ x: 250, y: 700, r: 200 }, { x: 3400, y: 700, r: 200 }],
  cliffs: [
    { width: 220, path: [p(0, 100), p(900, 250), p(1800, 80), p(2700, 260), p(3600, 100)] },
    { width: 220, path: [p(0, 1300), p(900, 1150), p(1800, 1320), p(2700, 1140), p(3600, 1300)] },
    { width: 180, path: [p(1200, 450), p(1300, 700)] }, { width: 180, path: [p(2200, 950), p(2300, 700)] }
  ],
  rocks: [{ x: 700, y: 800, w: 70, h: 70 }, { x: 1700, y: 600, w: 70, h: 70 }, { x: 2700, y: 800, w: 70, h: 70 }]
}));

const wastesBlack = {
  id: "wastes-4", title: wt(4, "title"), brief: wt(4, "brief"), story: [wt(4, "story[0]"), wt(4, "story[1]")], storyAfter: wt(4, "storyAfter"),
  lives: 3, star3: { type: "time", value: 780 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: stormDunes, start: p(300, 900), respawn: [p(300, 900)],
  objective: { type: "reach", zone: { x: 3150, y: 900, r: 120 }, label: wt(4, "storm.goal") },
  waves: []
};
wastesBlack.scenes = [
  // Сцена 1 «Буря»: песчаная буря — к пещере в скалах на востоке, налётчики в пыли
  {
    map: stormDunes, start: p(300, 900), respawn: [p(300, 900)],
    objective: { type: "reach", zone: { x: 3150, y: 900, r: 120 }, label: wt(4, "storm.goal"), victory: wt(4, "storm.victory") },
    messages: wmsg(4, [[0.6, "storm.messages[0]"], [3, "storm.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, fx: [{ storm: { time: 600, blind: true } }], enemies: [e("trooper", 1300, 1000, "guard", 350), e("scout", 1900, 800, "guard", 350), e("turret", 2500, 1100)] },
      { at: 8, enemies: [e("runner", 1500, 300, "hunt"), e("runner", 1500, 1500, "hunt")] },
      { zone: { x: 1800, y: 850, r: 320 }, from: CAST.soyka, text: wt(4, "storm.waves[2]"), enemies: [e("heavy", 2700, 900, "guard", 400), e("scout", 2900, 600, "hunt"), e("wasp", 2900, 1200, "hunt")] }
    ],
    talk: wtalk(4, "talk[0]")
  },
  // Сцена 2 «Лабиринт»: темнота, свет — только вокруг танка; монолог Сойки по ходу; осыпи и слепые патрули
  {
    map: blackMaze, start: p(250, 1780), respawn: [p(250, 1780)], noMinimap: true,
    objective: { type: "reach", zone: { x: 250, y: 260, r: 120 }, label: wt(4, "maze.goal"), quake: { first: 25, every: 13 }, victory: wt(4, "maze.victory") },
    messages: wmsg(4, [[0.6, "maze.messages[0]"], [3, "maze.messages[1]", CAST.soyka], [26, "maze.messages[2]"]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1800, 1750, "guard", 200), e("scout", 1500, 1230, "guard", 200), e("trooper", 800, 1230, "guard", 200),
        e("shotgun", 2400, 780, "guard", 200), e("trooper", 1300, 780, "guard", 200), e("scout", 1900, 300, "guard", 200)] },
      { zone: { x: 1300, y: 1750, r: 250 }, from: CAST.soyka, text: wt(4, "maze.waves[1]"), enemies: [] },
      { zone: { x: 2450, y: 1250, r: 250 }, from: CAST.soyka, text: wt(4, "maze.waves[2]"), enemies: [] },
      { zone: { x: 400, y: 800, r: 250 }, from: CAST.soyka, text: wt(4, "maze.waves[3]"), enemies: [e("runner", 1400, 780, "hunt")] },
      { zone: { x: 2400, y: 300, r: 250 }, from: CAST.soyka, text: wt(4, "maze.waves[4]"), enemies: [] },
      { zone: { x: 1000, y: 300, r: 250 }, from: CAST.soyka, text: wt(4, "maze.waves[5]"), enemies: [] }
    ],
    talk: wtalk(4, "talk[1]")
  },
  // Сцена 3 «Голиаф»: в зале — остов сверхтяжёлого «Голиафа»; снять с него катушку, пока «Кронверк» не забрал
  {
    map: goliathHall, start: p(1200, 1650), respawn: [p(1200, 1650)], noMinimap: true,
    objective: { type: "gather", items: [p(1200, 800)], item: "wreck", label: wt(4, "hall.item"), victory: wt(4, "hall.victory") },
    messages: wmsg(4, [[0.6, "hall.messages[0]"], [3, "hall.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 900, 900, "guard", 250), e("trooper", 1500, 900, "guard", 250), e("heavy", 1200, 500, "guard", 280), e("shotgun", 700, 600, "guard", 250), e("shotgun", 1700, 600, "guard", 250)] },
      { zone: { x: 1200, y: 1100, r: 260 }, from: CAST.soyka, text: wt(4, "hall.waves[1]"), enemies: [e("runner", 300, 800, "hunt"), e("runner", 2100, 800, "hunt")] }
    ],
    talk: wtalk(4, "talk[2]")
  },
  // Сцена 4 «Пески в движении»: пещеру засыпает — 70 с до выхода, с потолка падают камни
  {
    map: sandsRun, start: p(250, 700), respawn: [p(250, 700)], noMinimap: true,
    objective: { type: "reach", zone: { x: 3400, y: 700, r: 130 }, label: wt(4, "run.goal"), time: 70, quake: { first: 2, every: 3.5 },
      lost: wt(4, "run.lost"), victory: wt(4, "run.victory") },
    messages: wmsg(4, [[0.6, "run.messages[0]"], [2.5, "run.messages[1]", CAST.soyka], [45, "run.messages[2]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1500, 800, "guard", 220), e("scout", 2500, 600, "guard", 220)] },
      { at: 12, enemies: [e("runner", 3300, 400, "hunt"), e("runner", 3300, 1000, "hunt")] }
    ]
  }
];

// ===== 5. «Крестовик» =====
// Гайка по рации помогает собрать из катушки Tesla «Крестовик» — в этом уровне она у всех, другой пушки нет
const scrapyard = desertMap({
  id: "wastes-5-yard", label: wt(5, "yard.label"), width: 2800, height: 1900, seed: 451, density: 0.1,
  clear: [{ x: 300, y: 950, r: 240 }],
  roads: [{ width: 120, path: [p(0, 950), p(900, 950), p(1700, 1000), p(2800, 950)] }],
  cliffs: [{ width: 220, path: [p(0, 120), p(1400, 220), p(2800, 120)] }, { width: 220, path: [p(0, 1800), p(1400, 1680), p(2800, 1800)] }],
  covers: [
    { x: 700, y: 700, w: 60, h: 24 }, { x: 700, y: 1200, w: 60, h: 24 }, { x: 1300, y: 600, w: 24, h: 60 }, { x: 1300, y: 1300, w: 24, h: 60 },
    { x: 1900, y: 750, w: 60, h: 24 }, { x: 1900, y: 1250, w: 60, h: 24 }, { x: 2400, y: 950, w: 24, h: 60 }
  ],
  rocks: [{ x: 1000, y: 400, w: 90, h: 80 }, { x: 1700, y: 1450, w: 90, h: 80 }],
  pickups: [p(1000, 1500), p(2300, 500)]
});
const depotYard = desertMap({
  id: "wastes-5-depot", label: wt(5, "store.label"), width: 2600, height: 2200, seed: 452, density: 0.08,
  clear: [{ x: 1300, y: 1100, r: 420 }],
  roads: [{ width: 130, path: [p(0, 1100), p(2600, 1100)] }, { width: 120, path: [p(1300, 0), p(1300, 2200)] }],
  houses: [{ x: 900, y: 700, w: 140, h: 100 }, { x: 1560, y: 700, w: 140, h: 100 }, { x: 900, y: 1400, w: 140, h: 100 }, { x: 1560, y: 1400, w: 140, h: 100 }],
  covers: [{ x: 1150, y: 950, w: 60, h: 24 }, { x: 1400, y: 1230, w: 60, h: 24 }, { x: 1100, y: 1250, w: 24, h: 60 }, { x: 1500, y: 950, w: 24, h: 60 }],
  barrels: [p(1050, 900), p(1600, 1300)],
  pickups: [p(700, 500), p(1900, 1700)]
});
const crossOreRoute = [p(150, 500), p(800, 650), p(1500, 600), p(2200, 900), p(2900, 1100), p(3550, 1300)];
const crossRails = desertMap({
  id: "wastes-5-rails", label: wt(5, "ore.label"), width: 3700, height: 1800, seed: 453, density: 0.1,
  clear: [{ x: 600, y: 1400, r: 240 }],
  roads: [{ width: 110, kind: "rail", path: crossOreRoute }, { width: 120, path: [p(500, 1700), p(1200, 1200), p(2000, 1300), p(2600, 1500)] }],
  cliffs: [{ width: 220, path: [p(0, 100), p(1800, 180), p(3700, 80)] }, { width: 200, path: [p(1400, 1000), p(1700, 1050)] }],
  covers: [{ x: 1000, y: 900, w: 60, h: 24 }, { x: 1800, y: 800, w: 24, h: 60 }, { x: 2500, y: 1100, w: 60, h: 24 }, { x: 3100, y: 1350, w: 24, h: 60 }],
  rocks: [{ x: 2300, y: 500, w: 90, h: 80 }, { x: 900, y: 1350, w: 80, h: 80 }],
  pickups: [p(1300, 1500), p(2700, 700)]
});
const hedgehogPit = desertMap({
  id: "wastes-5-pit", label: wt(5, "hog.label"), width: 2400, height: 2000, seed: 454, density: 0.08,
  clear: [{ x: 1200, y: 1000, r: 500 }],
  cliffs: [
    { width: 240, path: [p(200, 200), p(1200, 120), p(2200, 200)] }, { width: 240, path: [p(200, 1800), p(1200, 1880), p(2200, 1800)] },
    { width: 240, path: [p(120, 400), p(80, 1600)] }, { width: 240, path: [p(2280, 400), p(2320, 1600)] }
  ],
  covers: [
    { x: 800, y: 700, w: 60, h: 24 }, { x: 1600, y: 700, w: 60, h: 24 }, { x: 800, y: 1300, w: 60, h: 24 }, { x: 1600, y: 1300, w: 60, h: 24 },
    { x: 1200, y: 600, w: 24, h: 60 }, { x: 1200, y: 1400, w: 24, h: 60 }
  ],
  rocks: [{ x: 600, y: 1000, w: 80, h: 80 }, { x: 1800, y: 1000, w: 80, h: 80 }],
  pickups: [p(400, 500), p(2000, 1500)]
});
// Мишени полигона: кучками по четыре — «Крестовик» бьёт крестом
const dummy = (x, y) => ({ ...e("turret", x, y), name: wt(5, "yard.dummy") });
const targetCluster = (x, y) => [dummy(x - 120, y), dummy(x + 120, y), dummy(x, y - 120), dummy(x, y + 120)];

const wastesCross = {
  id: "wastes-5", title: wt(5, "title"), brief: wt(5, "brief"), story: [wt(5, "story[0]"), wt(5, "story[1]")], storyAfter: wt(5, "storyAfter"),
  lives: 3, star3: { type: "time", value: 780 }, companion: SOYKA_CROSS, squadPalette: SOYKA_PALETTE, quadDrops: {},
  loadout: { weapon: "cross" },
  map: scrapyard, start: p(300, 950), respawn: [p(300, 950)],
  objective: { type: "eliminate" },
  waves: []
};
wastesCross.scenes = [
  // Сцена 1 «Полигон»: мишени-турели на свалке стоят крестом — «Крестовик» бьёт сразу по четырём
  {
    map: scrapyard, start: p(300, 950), respawn: [p(300, 950)],
    objective: { type: "eliminate", victory: wt(5, "yard.victory") },
    messages: wmsg(5, [[0.6, "yard.messages[0]"], [2.5, "yard.messages[1]", CAST.gaika], [8, "yard.messages[2]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: targetCluster(1000, 950) },
      { afterClear: true, from: CAST.gaika, text: wt(5, "yard.waves[1]"), enemies: [...targetCluster(1700, 700), ...targetCluster(1700, 1250)] },
      { afterClear: true, from: CAST.soyka, text: wt(5, "yard.waves[2]"), enemies: [e("scout", 2600, 800, "hunt"), e("scout", 2600, 1100, "hunt"), e("runner", 2700, 950, "hunt"), e("runner", 2700, 600, "hunt")] }
    ],
    talk: wtalk(5, "talk[0]")
  },
  // Сцена 2 «Склад»: склад «Кронверка» — лёгкие машины лезут со всех сторон; 75 с
  {
    map: depotYard, start: p(1300, 1100), respawn: [p(1300, 1100)],
    objective: { type: "survive", duration: 75, victory: wt(5, "store.victory") },
    messages: wmsg(5, [[0.6, "store.messages[0]"], [3, "store.messages[1]", CAST.soyka], [50, "store.messages[2]", CAST.gaika]]),
    waves: [
      { at: 3, enemies: [e("scout", 60, 1100, "hunt"), e("scout", 2540, 1100, "hunt"), e("runner", 1300, 60, "hunt"), e("runner", 1300, 2140, "hunt")] },
      { at: 14, every: 11, limit: 5, enemies: [e("runner", 60, 1050, "hunt"), e("scout", 2540, 1150, "hunt"), e("wasp", 1250, 60, "hunt"), e("runner", 1350, 2140, "hunt")] },
      { at: 40, from: CAST.soyka, text: wt(5, "store.waves[2]"), enemies: [e("bomber", 60, 1100, "hunt"), e("bomber", 2540, 1100, "hunt"), e("shotgun", 1300, 60, "hunt")] }
    ],
    talk: wtalk(5, "talk[1]")
  },
  // Сцена 3 «Рудовоз»: рудовозы «Кронверка» с охраной идут по рельсам — остановить три из четырёх
  {
    map: crossRails, start: p(600, 1450), respawn: [p(600, 1450)],
    objective: {
      type: "intercept", route: crossOreRoute, first: 4, interval: 14, need: 3,
      truck: { health: 10, speed: 72, label: wt(5, "ore.truck") },
      texts: { end: wt(5, "ore.end"), lost: wt(5, "ore.lost"), won: wt(5, "ore.won"), clean: wt(5, "ore.clean"), killed: wt(5, "ore.killed"), chip: wt(5, "ore.chip") },
      escorts: [["scout", "scout"], ["shotgun", "scout"], ["heavy", "runner"]]
    },
    messages: wmsg(5, [[0.6, "ore.messages[0]"], [3, "ore.messages[1]", CAST.soyka]]),
    waves: [{ at: 0, enemies: [e("turret", 1500, 850), e("trooper", 2300, 1100, "guard", 350)] }],
    talk: wtalk(5, "talk[2]")
  },
  // Сцена 4 «Ёж»: тяжёлый «Ёж» прикрывается щитом — бить, пока щит опущен; с ним свита
  {
    map: hedgehogPit, start: p(1200, 1700), respawn: [p(1200, 1700)], bossMusic: true,
    objective: { type: "eliminate", victory: wt(5, "hog.victory") },
    messages: wmsg(5, [[0.6, "hog.messages[0]"], [3, "hog.messages[1]", CAST.gaika]]),
    waves: [
      { at: 0, enemies: [e("hedgehog", 1200, 500, "hunt"), e("trooper", 900, 600, "hunt"), e("trooper", 1500, 600, "hunt")] },
      { at: 25, every: 20, limit: 3, enemies: [e("runner", 300, 400, "hunt"), e("runner", 2100, 400, "hunt")] }
    ]
  }
];

// ===== 6. «Колибри» =====
// «Чёрные» Колибри помогают, но по-своему: охотятся сами, вдали от Сойки — в невидимости
const meetOasis = desertMap({
  id: "wastes-6-oasis", label: wt(6, "oasis.label"), width: 2800, height: 2000, seed: 461, density: 0.08,
  clear: [{ x: 1400, y: 1000, r: 460 }],
  roads: [{ width: 130, path: [p(0, 1050), p(1250, 1050)] }, { width: 120, path: [p(1550, 1050), p(2800, 1000)] }],
  rivers: [{ width: 170, path: [p(1250, 900), p(1400, 960), p(1560, 900)] }],
  palms: [p(1200, 820), p(1380, 800), p(1580, 820), p(1180, 1000), p(1620, 1010)],
  houses: [{ x: 1000, y: 1200, w: 100, h: 80 }, { x: 1700, y: 1200, w: 90, h: 80 }],
  cliffs: [{ width: 220, path: [p(0, 300), p(900, 400), p(1200, 150)] }, { width: 220, path: [p(1700, 150), p(2200, 400), p(2800, 300)] }],
  covers: [{ x: 1250, y: 1300, w: 60, h: 24 }, { x: 1550, y: 1300, w: 60, h: 24 }, { x: 800, y: 1000, w: 24, h: 60 }, { x: 2000, y: 1000, w: 24, h: 60 }],
  rocks: [{ x: 600, y: 1500, w: 80, h: 80 }, { x: 2200, y: 1500, w: 80, h: 80 }],
  pickups: [p(700, 700), p(2100, 700), p(1400, 1700)]
});
const pastukhConvoyRoute = [p(150, 1400), p(800, 1300), p(1500, 1450), p(2200, 1200), p(2900, 1300), p(3550, 1150)];
const convoyFlats = desertMap({
  id: "wastes-6-convoy", label: wt(6, "convoy.label"), width: 3700, height: 1800, seed: 462, density: 0.1,
  clear: [{ x: 600, y: 400, r: 240 }],
  roads: [{ width: 130, path: pastukhConvoyRoute }, { width: 110, path: [p(600, 400), p(1300, 700), p(1700, 1400)] }],
  cliffs: [{ width: 220, path: [p(1600, 0), p(1900, 400), p(2500, 350)] }, { width: 220, path: [p(0, 1750), p(1700, 1680), p(3700, 1760)] }],
  covers: [{ x: 1000, y: 1150, w: 60, h: 24 }, { x: 1800, y: 1250, w: 24, h: 60 }, { x: 2500, y: 1050, w: 60, h: 24 }, { x: 3200, y: 1150, w: 24, h: 60 }],
  rocks: [{ x: 1200, y: 900, w: 90, h: 80 }, { x: 2800, y: 800, w: 90, h: 80 }],
  pickups: [p(1300, 500), p(2600, 1500)]
});
const turretCanyon = desertMap({
  id: "wastes-6-canyon", label: wt(6, "canyon.label"), width: 2600, height: 3000, seed: 463, density: 0.1,
  clear: [{ x: 1300, y: 2800, r: 220 }],
  roads: [{ width: 130, path: [p(1300, 3000), p(1250, 2200), p(1350, 1400), p(1250, 700), p(1300, 0)] }],
  cliffs: [
    { width: 260, path: [p(700, 3000), p(800, 2300), p(650, 1500), p(800, 700), p(700, 0)] },
    { width: 260, path: [p(1900, 3000), p(1800, 2300), p(1950, 1500), p(1800, 700), p(1900, 0)] }
  ],
  covers: [{ x: 1150, y: 2400, w: 60, h: 24 }, { x: 1450, y: 2000, w: 60, h: 24 }, { x: 1150, y: 1600, w: 60, h: 24 }, { x: 1450, y: 1100, w: 60, h: 24 }, { x: 1150, y: 600, w: 60, h: 24 }],
  rocks: [{ x: 1350, y: 1800, w: 70, h: 70 }, { x: 1250, y: 900, w: 70, h: 70 }],
  pickups: [p(1300, 2100), p(1300, 1000)]
});
const fuelDump = desertMap({
  id: "wastes-6-fuel", label: wt(6, "fuel.label"), width: 2800, height: 2200, seed: 464, density: 0.08,
  clear: [{ x: 1400, y: 900, r: 480 }, { x: 1400, y: 2000, r: 200 }],
  roads: [{ width: 130, path: [p(1400, 2200), p(1400, 1300), p(1400, 900)] }],
  walls: [{ x: 900, y: 450, w: 40, h: 300 }, { x: 1860, y: 450, w: 40, h: 300 }, { x: 900, y: 450, w: 1000, h: 40 }],
  cliffs: [{ width: 240, path: [p(0, 200), p(700, 100)] }, { width: 240, path: [p(2100, 100), p(2800, 200)] }],
  covers: [{ x: 1100, y: 1200, w: 60, h: 24 }, { x: 1650, y: 1200, w: 60, h: 24 }, { x: 800, y: 900, w: 24, h: 60 }, { x: 2000, y: 900, w: 24, h: 60 }],
  rocks: [{ x: 500, y: 1500, w: 80, h: 80 }, { x: 2300, y: 1500, w: 80, h: 80 }],
  pickups: [p(600, 900), p(2200, 900), p(1400, 1700)]
});

const wastesKolibri = {
  id: "wastes-6", title: wt(6, "title"), brief: wt(6, "brief"), story: [wt(6, "story[0]"), wt(6, "story[1]")], storyAfter: wt(6, "storyAfter"),
  lives: 3, star3: { type: "time", value: 840 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: meetOasis, start: p(1400, 1200), respawn: [p(1400, 1250)],
  objective: { type: "survive", duration: 70 },
  waves: []
};
wastesKolibri.scenes = [
  // Сцена 1 «Оазис»: «Кронверк» нападает на оазис — Колибри с «Чёрными» тут же; продержаться 70 с
  {
    map: meetOasis, start: p(1400, 1200), respawn: [p(1400, 1250)], allies: blackPack(1400, 700),
    objective: { type: "survive", duration: 70, victory: wt(6, "oasis.victory") },
    messages: wmsg(6, [[0.6, "oasis.messages[0]"], [2.5, "oasis.messages[1]", CAST.kolibri], [6, "oasis.messages[2]", CAST.soyka], [30, "oasis.messages[3]", CAST.kolibri]]),
    waves: [
      { at: 5, enemies: [e("scout", 60, 1050, "hunt"), e("trooper", 60, 1150, "hunt"), e("scout", 2740, 1000, "hunt")] },
      { at: 15, every: 13, limit: 4, enemies: [e("runner", 2740, 1050, "hunt"), e("trooper", 60, 1100, "hunt"), e("wasp", 1400, 1960, "hunt")] },
      { at: 40, enemies: [e("heavy", 2740, 1000, "hunt"), e("shotgun", 60, 1050, "hunt"), e("lancer", 1400, 1960, "hunt")] }
    ],
    talk: wtalk(6, "talk[0]")
  },
  // Сцена 2 «Конвой»: конвой «Пастуха» — четыре грузовика с охраной; остановить три
  {
    map: convoyFlats, start: p(600, 400), respawn: [p(600, 400)], allies: blackPack(800, 500),
    objective: {
      type: "intercept", route: pastukhConvoyRoute, first: 4, interval: 12, need: 3,
      truck: { health: 11, speed: 78, label: wt(6, "convoy.truck") },
      texts: { end: wt(6, "convoy.end"), lost: wt(6, "convoy.lost"), won: wt(6, "convoy.won"), clean: wt(6, "convoy.clean"), killed: wt(6, "convoy.killed"), chip: wt(6, "convoy.chip") },
      escorts: [["scout", "trooper"], ["heavy", "scout"], ["lancer", "trooper"]]
    },
    messages: wmsg(6, [[0.6, "convoy.messages[0]"], [3, "convoy.messages[1]", CAST.kolibri]]),
    waves: [{ at: 0, enemies: [e("turret", 2200, 900), e("trooper", 1500, 1200, "guard", 350)] }],
    talk: wtalk(6, "talk[1]")
  },
  // Сцена 3 «Каньон турелей»: «Чёрные» отвлекают — турели и гаубицы в каньоне сбить все
  {
    map: turretCanyon, start: p(1300, 2850), respawn: [p(1300, 2850)], allies: blackPack(1300, 2650),
    objective: { type: "eliminate", victory: wt(6, "canyon.victory") },
    messages: wmsg(6, [[0.6, "canyon.messages[0]"], [3, "canyon.messages[1]", CAST.kolibri]]),
    waves: [
      { at: 0, enemies: [e("turret", 1050, 2200), e("turret", 1550, 2000), e("trooper", 1300, 2100, "guard", 300),
        e("howitzer", 1000, 1500), e("rocketTurret", 1600, 1400), e("trooper", 1300, 1500, "guard", 300),
        e("turret", 1050, 800), e("turret", 1550, 700), e("howitzer", 1300, 300), e("heavy", 1300, 500, "guard", 300)] },
      { zone: { x: 1300, y: 1500, r: 350 }, from: CAST.kolibri, text: wt(6, "canyon.waves[1]"), enemies: [e("runner", 1300, 100, "hunt"), e("runner", 1200, 120, "hunt")] }
    ],
    talk: wtalk(6, "talk[2]")
  },
  // Сцена 4 «Склад топлива»: цистерны «Пастуха» — взорвать четыре, склад взлетает на воздух
  {
    map: fuelDump, start: p(1400, 2000), respawn: [p(1400, 2000)], allies: blackPack(1400, 1750),
    objective: { type: "destroy", style: "fuel", label: wt(6, "fuel.target"), w: 70, h: 70, health: 9,
      targets: [p(1100, 650), p(1700, 650), p(1100, 950), p(1700, 950)], victory: wt(6, "fuel.victory") },
    messages: wmsg(6, [[0.6, "fuel.messages[0]"], [3, "fuel.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("heavy", 1400, 800, "guard", 300), e("trooper", 1000, 1100, "guard", 300), e("trooper", 1800, 1100, "guard", 300), e("turret", 1400, 550)] },
      { on: "destroyed:2", from: CAST.kolibri, text: wt(6, "fuel.waves[1]"), enemies: [e("scout", 60, 900, "hunt"), e("scout", 2740, 900, "hunt"), e("lancer", 1400, 60, "hunt")] }
    ]
  }
];

// ===== 7. «Бронепоезд» =====
// По старой рудной ветке к Сухому Ключу идёт бронепоезд «Пастуха» (цель train, js/wastes.js)
const embankmentRoute = [p(0, 690), p(700, 650), p(1500, 800), p(2300, 650), p(3100, 750), p(3900, 700), p(4200, 720)];
const embankment = desertMap({
  id: "wastes-7-embankment", label: wt(7, "bank.label"), width: 4200, height: 1600, seed: 471, density: 0.1,
  clear: [{ x: 300, y: 1250, r: 220 }],
  roads: [{ width: 120, kind: "rail", path: embankmentRoute }, { width: 120, path: [p(200, 1300), p(1200, 1150), p(2200, 1250), p(3200, 1100), p(4100, 1200)] }],
  cliffs: [{ width: 220, path: [p(0, 120), p(1500, 240), p(3000, 100), p(4200, 220)] }],
  covers: [{ x: 900, y: 1000, w: 60, h: 24 }, { x: 1700, y: 1050, w: 24, h: 60 }, { x: 2500, y: 950, w: 60, h: 24 }, { x: 3300, y: 1000, w: 24, h: 60 }],
  rocks: [{ x: 1300, y: 400, w: 90, h: 80 }, { x: 2800, y: 420, w: 90, h: 80 }],
  pickups: [p(1200, 1400), p(2600, 1400), p(3600, 400)]
});
const switchPost = desertMap({
  id: "wastes-7-switch", label: wt(7, "switch.label"), width: 2600, height: 2000, seed: 472, density: 0.08,
  clear: [{ x: 1300, y: 1000, r: 380 }, { x: 300, y: 1700, r: 200 }],
  roads: [
    { width: 110, kind: "rail", path: [p(0, 1000), p(1300, 1000), p(2600, 900)] },
    { width: 100, kind: "rail", path: [p(1300, 1000), p(1900, 1400), p(2600, 1600)] },
    { width: 110, path: [p(300, 1700), p(900, 1300), p(1250, 1150)] }
  ],
  houses: [{ x: 1150, y: 700, w: 120, h: 90 }],
  covers: [{ x: 1000, y: 1200, w: 60, h: 24 }, { x: 1600, y: 800, w: 24, h: 60 }, { x: 1550, y: 1200, w: 60, h: 24 }],
  rocks: [{ x: 700, y: 600, w: 80, h: 80 }, { x: 2000, y: 600, w: 90, h: 80 }],
  points: [{ id: "A", x: 1300, y: 1000 }],
  pickups: [p(600, 1000), p(2100, 1200)]
});
const bridgeRoute = [p(0, 980), p(600, 950), p(1300, 1000), p(2100, 1000), p(2900, 950), p(3600, 1050), p(3800, 1050)];
const railBridge = desertMap({
  id: "wastes-7-bridge", label: wt(7, "bridge.label"), width: 3800, height: 2000, seed: 473, density: 0.1,
  clear: [{ x: 1700, y: 1600, r: 220 }],
  roads: [{ width: 120, kind: "rail", path: bridgeRoute }, { width: 120, path: [p(1700, 1700), p(1700, 1150)] }, { width: 120, path: [p(1700, 850), p(1700, 300)] }],
  // Сухое ущелье под мостом: обрывы по обе стороны моста, проезд к путям — только по мосту
  cliffs: [
    { width: 220, path: [p(1300, 0), p(1350, 800)] }, { width: 220, path: [p(1300, 2000), p(1350, 1200)] },
    { width: 220, path: [p(2100, 0), p(2050, 800)] }, { width: 220, path: [p(2100, 2000), p(2050, 1200)] }
  ],
  covers: [{ x: 800, y: 1300, w: 60, h: 24 }, { x: 2600, y: 1300, w: 60, h: 24 }, { x: 800, y: 700, w: 60, h: 24 }, { x: 2600, y: 700, w: 60, h: 24 }],
  rocks: [{ x: 500, y: 1600, w: 90, h: 80 }, { x: 3200, y: 400, w: 90, h: 80 }],
  pickups: [p(900, 1600), p(2800, 400)]
});
const deadEndRoute = [p(200, 800), p(900, 800), p(1500, 900), p(2100, 900)];
const deadEnd = desertMap({
  id: "wastes-7-deadend", label: wt(7, "end.label"), width: 2600, height: 1800, seed: 474, density: 0.08,
  clear: [{ x: 2100, y: 900, r: 260 }, { x: 400, y: 1500, r: 200 }],
  roads: [{ width: 120, kind: "rail", path: [p(0, 800), ...deadEndRoute.slice(1), p(2250, 900)] }, { width: 120, path: [p(400, 1600), p(1200, 1300), p(1900, 1200)] }],
  walls: [{ x: 2280, y: 820, w: 40, h: 160 }],
  cliffs: [{ width: 240, path: [p(2400, 0), p(2350, 700)] }, { width: 240, path: [p(2400, 1800), p(2350, 1100)] }],
  covers: [{ x: 1000, y: 1100, w: 60, h: 24 }, { x: 1600, y: 1150, w: 60, h: 24 }, { x: 1900, y: 650, w: 24, h: 60 }, { x: 1300, y: 600, w: 60, h: 24 }],
  rocks: [{ x: 700, y: 400, w: 90, h: 80 }],
  pickups: [p(800, 1300), p(1700, 1500)]
});
const trainTexts = () => ({ car: wt(7, "train.car"), stop: wt(7, "train.stop") });

const wastesTrain = {
  id: "wastes-7", title: wt(7, "title"), brief: wt(7, "brief"), story: [wt(7, "story[0]"), wt(7, "story[1]")], storyAfter: wt(7, "storyAfter"),
  lives: 3, star3: { type: "time", value: 780 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: embankment, start: p(300, 1250), respawn: [p(300, 1250)],
  objective: { type: "eliminate" },
  waves: []
};
wastesTrain.scenes = [
  // Сцена 1 «Насыпь»: поезд идёт по насыпи на восток — догнать и сбить все три бронеплатформы, пока он не ушёл
  {
    map: embankment, start: p(300, 1250), respawn: [p(300, 1250)],
    objective: { type: "train", route: embankmentRoute, start: 900, speed: 62, goal: "cars", cars: ["trainGun", "trainMortar", "trainGun"],
      locoLabel: wt(7, "train.loco"), chip: wt(7, "train.chip"), pathLabel: wt(7, "train.path"), texts: trainTexts(), lost: wt(7, "bank.lost"), victory: wt(7, "bank.victory") },
    messages: wmsg(7, [[0.6, "bank.messages[0]"], [3, "bank.messages[1]", CAST.soyka]]),
    waves: [
      { at: 10, enemies: [e("scout", 2200, 1500, "hunt"), e("runner", 2400, 1500, "hunt")] },
      { at: 30, from: CAST.pastukh, text: wt(7, "bank.waves[1]"), enemies: [e("wasp", 4100, 1200, "hunt"), e("trooper", 4100, 1300, "hunt")] }
    ],
    talk: wtalk(7, "talk[0]")
  },
  // Сцена 2 «Стрелка»: стрелочный пост держит «Кронверк» — взять, чтобы перевести поезд на мост
  {
    map: switchPost, start: p(300, 1700), respawn: [p(300, 1700)],
    objective: { type: "points", owner: 1, pointLabel: wt(7, "switch.point"), victory: wt(7, "switch.victory") },
    messages: wmsg(7, [[0.6, "switch.messages[0]"], [3, "switch.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1200, 900, "guard", 300), e("heavy", 1400, 1100, "guard", 300), e("shotgun", 1500, 900, "guard", 300), e("turret", 1700, 700)] },
      { at: 20, every: 15, limit: 4, enemies: [e("scout", 2540, 900, "siege"), e("runner", 2540, 1600, "siege")] }
    ],
    talk: wtalk(7, "talk[1]")
  },
  // Сцена 3 «Мост»: поезд на мосту — сбить четыре платформы, пока не ушёл; к путям — только по мосту
  {
    map: railBridge, start: p(1700, 1650), respawn: [p(1700, 1650)],
    objective: { type: "train", route: bridgeRoute, start: 1100, speed: 55, goal: "cars", cars: ["trainGun", "trainMortar", "trainGun", "trainMortar"],
      locoLabel: wt(7, "train.loco"), chip: wt(7, "train.chip"), pathLabel: wt(7, "train.path"), texts: trainTexts(), lost: wt(7, "bridge.lost"), victory: wt(7, "bridge.victory") },
    messages: wmsg(7, [[0.6, "bridge.messages[0]"], [3, "bridge.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1700, 1300, "guard", 250), e("trooper", 1700, 700, "guard", 250)] },
      { at: 25, from: CAST.pastukh, text: wt(7, "bridge.waves[1]"), enemies: [e("runner", 3700, 1500, "hunt"), e("runner", 100, 1500, "hunt"), e("wasp", 3700, 500, "hunt")] }
    ],
    talk: wtalk(7, "talk[2]")
  },
  // Сцена 4 «Тупик»: паровоз загнан в тупик — броня больше не спасает, сбить его
  {
    map: deadEnd, start: p(400, 1550), respawn: [p(400, 1550)], bossMusic: true,
    objective: { type: "train", route: deadEndRoute, start: 150, speed: 60, goal: "loco", locoHealth: 45, cars: ["trainGun"],
      locoLabel: wt(7, "train.loco"), chip: wt(7, "train.chip"), pathLabel: wt(7, "train.path"), texts: trainTexts(), victory: wt(7, "end.victory") },
    messages: wmsg(7, [[0.6, "end.messages[0]"], [3, "end.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1800, 1200, "guard", 300), e("heavy", 1900, 600, "guard", 300)] },
      { at: 15, every: 16, limit: 4, from: CAST.pastukh, texts: [wt(7, "end.waves[1]")], enemies: [e("scout", 2200, 60, "hunt"), e("runner", 2200, 1740, "hunt")] }
    ]
  }
];

// ===== 8. «Миражи» =====
// Полуденный зной: «Пастух» глушит глаза ложными целями — миражи тают от первого попадания и не ранят (spec.mirage)
const mirage = (spec) => ({ ...spec, mirage: true });
const heatField = desertMap({
  id: "wastes-8-heat", label: wt(8, "heat.label"), width: 3000, height: 2200, seed: 481, density: 0.12,
  clear: [{ x: 300, y: 1900, r: 220 }],
  roads: [{ width: 120, path: [p(300, 1900), p(1000, 1500), p(1700, 1200), p(2400, 800), p(2900, 500)] }],
  cliffs: [{ width: 220, path: [p(0, 300), p(1000, 200), p(1500, 0)] }, { width: 220, path: [p(1900, 2200), p(2400, 1900), p(3000, 1950)] }],
  covers: [{ x: 800, y: 1600, w: 60, h: 24 }, { x: 1300, y: 1250, w: 24, h: 60 }, { x: 1900, y: 1000, w: 60, h: 24 }, { x: 2500, y: 600, w: 24, h: 60 }, { x: 1500, y: 1700, w: 60, h: 24 }],
  rocks: [{ x: 1100, y: 800, w: 90, h: 80 }, { x: 2200, y: 1500, w: 90, h: 80 }],
  pickups: [p(700, 1000), p(2000, 1700), p(2600, 300)]
});
const mirrorField = desertMap({
  id: "wastes-8-mirrors", label: wt(8, "mirrors.label"), width: 2800, height: 2200, seed: 482, density: 0.08,
  clear: [{ x: 1400, y: 2000, r: 220 }, { x: 1400, y: 1000, r: 400 }],
  roads: [{ width: 120, path: [p(1400, 2200), p(1400, 1000), p(1400, 200)] }],
  cliffs: [{ width: 220, path: [p(0, 600), p(500, 700), p(700, 300)] }, { width: 220, path: [p(2100, 300), p(2300, 700), p(2800, 600)] }],
  covers: [
    { x: 1100, y: 1500, w: 60, h: 24 }, { x: 1650, y: 1500, w: 60, h: 24 }, { x: 900, y: 1100, w: 24, h: 60 }, { x: 1900, y: 1100, w: 24, h: 60 },
    { x: 1250, y: 700, w: 60, h: 24 }, { x: 1550, y: 700, w: 60, h: 24 }
  ],
  rocks: [{ x: 500, y: 1500, w: 90, h: 80 }, { x: 2300, y: 1500, w: 90, h: 80 }],
  pickups: [p(600, 1900), p(2200, 1900), p(1400, 400)]
});
const jammerDune = desertMap({
  id: "wastes-8-jammer", label: wt(8, "jam.label"), width: 3000, height: 2000, seed: 483, density: 0.12,
  clear: [{ x: 2500, y: 500, r: 260 }, { x: 300, y: 1700, r: 220 }],
  roads: [{ width: 110, path: [p(300, 1700), p(1100, 1400), p(1900, 1000), p(2500, 500)] }],
  cliffs: [{ width: 220, path: [p(2000, 0), p(2100, 300)] }, { width: 220, path: [p(2900, 900), p(2600, 1000)] }],
  covers: [{ x: 1000, y: 1200, w: 60, h: 24 }, { x: 1600, y: 1100, w: 24, h: 60 }, { x: 2200, y: 700, w: 60, h: 24 }, { x: 2300, y: 400, w: 24, h: 60 }],
  rocks: [{ x: 1300, y: 600, w: 90, h: 80 }, { x: 900, y: 1700, w: 80, h: 80 }],
  pickups: [p(800, 900), p(2000, 1500)]
});
const ambushRidge = desertMap({
  id: "wastes-8-ambush", label: wt(8, "ambush.label"), width: 2600, height: 2200, seed: 484, density: 0.1,
  clear: [{ x: 1300, y: 1100, r: 420 }],
  roads: [{ width: 120, path: [p(0, 1100), p(2600, 1100)] }],
  cliffs: [{ width: 240, path: [p(400, 0), p(700, 500), p(400, 800)] }, { width: 240, path: [p(2200, 0), p(1900, 500), p(2200, 800)] },
    { width: 240, path: [p(400, 2200), p(700, 1700), p(400, 1400)] }, { width: 240, path: [p(2200, 2200), p(1900, 1700), p(2200, 1400)] }],
  covers: [{ x: 1100, y: 900, w: 60, h: 24 }, { x: 1500, y: 900, w: 60, h: 24 }, { x: 1100, y: 1300, w: 60, h: 24 }, { x: 1500, y: 1300, w: 60, h: 24 }],
  rocks: [{ x: 800, y: 1100, w: 80, h: 80 }, { x: 1800, y: 1100, w: 80, h: 80 }],
  pickups: [p(700, 1100), p(1900, 1100)]
});

const wastesMirage = {
  id: "wastes-8", title: wt(8, "title"), brief: wt(8, "brief"), story: [wt(8, "story[0]"), wt(8, "story[1]")], storyAfter: wt(8, "storyAfter"),
  lives: 3, star3: { type: "time", value: 780 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: heatField, start: p(300, 1900), respawn: [p(300, 1900)],
  objective: { type: "eliminate" },
  waves: []
};
wastesMirage.scenes = [
  // Сцена 1 «Зной»: из марева выезжают танки — большинство миражи; найти настоящих
  {
    map: heatField, start: p(300, 1900), respawn: [p(300, 1900)],
    objective: { type: "eliminate", victory: wt(8, "heat.victory") },
    messages: wmsg(8, [[0.6, "heat.messages[0]"], [3, "heat.messages[1]", CAST.soyka], [12, "heat.messages[2]", CAST.pastukh]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1300, 1200, "hunt"), mirage(e("trooper", 1200, 1000, "hunt")), mirage(e("heavy", 1500, 1400, "hunt")), mirage(e("scout", 1000, 1300, "hunt"))] },
      { afterClear: true, text: wt(8, "heat.waves[1]"), enemies: [e("heavy", 2200, 900, "hunt"), e("scout", 2400, 700, "hunt"),
        mirage(e("heavy", 2000, 700, "hunt")), mirage(e("heavy", 2500, 1000, "hunt")), mirage(e("lancer", 2300, 500, "hunt")), mirage(e("trooper", 2600, 900, "hunt"))] },
      { afterClear: true, from: CAST.soyka, text: wt(8, "heat.waves[2]"), enemies: [e("lancer", 2800, 500, "hunt"), e("shotgun", 2700, 400, "hunt"),
        mirage(e("heavy", 2600, 300, "hunt")), mirage(e("heavy", 2850, 700, "hunt")), mirage(e("berserk", 2500, 500, "hunt")), mirage(e("bastion", 2700, 650, "hunt"))] }
    ],
    talk: wtalk(8, "talk[0]")
  },
  // Сцена 2 «Зеркала»: солнечные зеркала ловят солнце и бьют зайчиком по танку — разбить все четыре
  {
    map: mirrorField, start: p(1400, 2050), respawn: [p(1400, 2050)],
    objective: { type: "destroy", style: "mirror", label: wt(8, "mirrors.target"), w: 60, h: 60, health: 8,
      targets: [p(900, 1300), p(1900, 1300), p(1000, 600), p(1800, 600)], victory: wt(8, "mirrors.victory") },
    messages: wmsg(8, [[0.6, "mirrors.messages[0]"], [3, "mirrors.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1400, 1300, "guard", 300), e("shotgun", 1400, 800, "guard", 300), e("turret", 1400, 450)] },
      { at: 15, every: 18, limit: 4, enemies: [mirage(e("heavy", 60, 1200, "hunt")), mirage(e("heavy", 2740, 1200, "hunt")), e("runner", 1400, 60, "hunt")] }
    ],
    talk: wtalk(8, "talk[1]")
  },
  // Сцена 3 «Глушилка»: на бархане мачта-глушилка — пока стоит, миражи лезут без конца
  {
    map: jammerDune, start: p(300, 1700), respawn: [p(300, 1700)],
    objective: { type: "destroy", style: "radio", label: wt(8, "jam.target"), w: 80, h: 80, health: 16, targets: [p(2500, 480)], victory: wt(8, "jam.victory") },
    messages: wmsg(8, [[0.6, "jam.messages[0]"], [3, "jam.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("heavy", 2350, 650, "guard", 300), e("lancer", 2200, 500, "guard", 400), e("turret", 1900, 900)] },
      { at: 6, every: 10, limit: 8, texts: [wt(8, "jam.waves[1]")], enemies: [mirage(e("heavy", 2900, 1700, "hunt")), mirage(e("berserk", 100, 900, "hunt")), mirage(e("trooper", 1500, 60, "hunt"))] },
      { zone: { x: 1900, y: 1000, r: 300 }, enemies: [e("scout", 2900, 200, "hunt"), e("shotgun", 2900, 800, "hunt")] }
    ],
    talk: wtalk(8, "talk[2]")
  },
  // Сцена 4 «Засада»: глушилки нет — настоящая засада «Пастуха» со всех сторон; 70 с
  {
    map: ambushRidge, start: p(1300, 1100), respawn: [p(1300, 1100)],
    objective: { type: "survive", duration: 70, victory: wt(8, "ambush.victory") },
    messages: wmsg(8, [[0.6, "ambush.messages[0]"], [2.5, "ambush.messages[1]", CAST.pastukh], [5, "ambush.messages[2]", CAST.soyka]]),
    waves: [
      { at: 3, enemies: [e("trooper", 60, 1050, "hunt"), e("trooper", 2540, 1150, "hunt"), e("scout", 1300, 60, "hunt"), e("scout", 1300, 2140, "hunt")] },
      { at: 15, every: 12, limit: 4, enemies: [e("runner", 60, 1100, "hunt"), e("lancer", 2540, 1100, "hunt"), e("wasp", 1300, 60, "hunt")] },
      { at: 40, enemies: [e("heavy", 60, 1100, "hunt"), e("heavy", 2540, 1100, "hunt"), e("bomber", 1300, 2140, "hunt")] }
    ],
    talk: wtalk(8, "talk[3]")
  }
];

// ===== 9. «Логово Пастуха» =====
// Старый карьер «Пастуха»; с «Чёрными» вместе. Отвалы → цех сборки → сам «Пастух» (чинит своих) → карьер рушится
const quarryDumps = desertMap({
  id: "wastes-9-dumps", label: wt(9, "dumps.label"), width: 3200, height: 2200, seed: 491, density: 0.12,
  clear: [{ x: 300, y: 1900, r: 240 }],
  roads: [{ width: 120, path: [p(300, 1900), p(900, 1500), p(1600, 1400), p(2300, 900), p(2900, 400)] }],
  cliffs: [
    { width: 260, path: [p(700, 1200), p(1100, 900), p(1300, 600)] }, { width: 260, path: [p(1800, 2200), p(2000, 1700), p(2500, 1500)] },
    { width: 220, path: [p(2300, 300), p(2600, 100)] }
  ],
  covers: [{ x: 900, y: 1700, w: 60, h: 24 }, { x: 1500, y: 1200, w: 24, h: 60 }, { x: 2000, y: 1100, w: 60, h: 24 }, { x: 2700, y: 700, w: 24, h: 60 }],
  rocks: [{ x: 600, y: 1500, w: 100, h: 90 }, { x: 1300, y: 1700, w: 100, h: 90 }, { x: 2100, y: 600, w: 100, h: 90 }, { x: 2700, y: 1200, w: 100, h: 90 }],
  pickups: [p(1000, 1000), p(2500, 1900), p(3000, 300)]
});
const shepherdShop = factoryMap({
  id: "wastes-9-shop", label: wt(9, "shop.label"), width: 2800, height: 2000, seed: 492,
  roads: [{ width: 140, path: [p(0, 1000), p(2800, 1000)] }, { width: 120, path: [p(1400, 0), p(1400, 2000)] }],
  walls: [{ x: 300, y: 300, w: 40, h: 500 }, { x: 2460, y: 300, w: 40, h: 500 }, { x: 300, y: 1200, w: 40, h: 500 }, { x: 2460, y: 1200, w: 40, h: 500 }],
  houses: [{ x: 600, y: 200, w: 300, h: 160 }, { x: 1900, y: 200, w: 300, h: 160 }, { x: 600, y: 1640, w: 300, h: 160 }, { x: 1900, y: 1640, w: 300, h: 160 }],
  covers: [{ x: 1100, y: 800, w: 60, h: 24 }, { x: 1700, y: 800, w: 60, h: 24 }, { x: 1100, y: 1200, w: 60, h: 24 }, { x: 1700, y: 1200, w: 60, h: 24 }],
  pickups: [p(400, 1000), p(2400, 1000)]
});
const shepherdRoute1 = [p(1500, 1700), p(1300, 1300), p(1500, 900)];
const shepherdRoute2 = [p(1500, 900), p(1200, 600), p(1500, 200)];
const shepherdPit = desertMap({
  id: "wastes-9-pit", label: wt(9, "boss.label"), width: 3000, height: 2600, seed: 493, density: 0.08,
  clear: [{ x: 1500, y: 2400, r: 220 }, { x: 1500, y: 1700, r: 250 }, { x: 1500, y: 900, r: 250 }, { x: 1500, y: 200, r: 200 }],
  roads: [{ width: 130, path: [p(1500, 2600), p(1500, 1700), p(1300, 1300), p(1500, 900), p(1200, 600), p(1500, 200)] }],
  cliffs: [
    { width: 260, path: [p(800, 2600), p(900, 1800), p(700, 1000), p(900, 0)] },
    { width: 260, path: [p(2200, 2600), p(2100, 1800), p(2300, 1000), p(2100, 0)] }
  ],
  covers: [{ x: 1300, y: 2100, w: 60, h: 24 }, { x: 1700, y: 1900, w: 60, h: 24 }, { x: 1700, y: 1200, w: 60, h: 24 }, { x: 1300, y: 900, w: 24, h: 60 }, { x: 1700, y: 500, w: 60, h: 24 }],
  rocks: [{ x: 1150, y: 1550, w: 80, h: 80 }, { x: 1850, y: 750, w: 80, h: 80 }],
  pickups: [p(1200, 2300), p(1800, 1500), p(1200, 400)]
});
const quarryFall = desertMap({
  id: "wastes-9-fall", label: wt(9, "fall.label"), width: 3600, height: 1600, seed: 494, density: 0.1,
  clear: [{ x: 250, y: 800, r: 220 }, { x: 3400, y: 800, r: 220 }],
  roads: [{ width: 130, path: [p(200, 800), p(1000, 600), p(1800, 900), p(2600, 650), p(3400, 800)] }],
  cliffs: [{ width: 240, path: [p(0, 100), p(1800, 250), p(3600, 100)] }, { width: 240, path: [p(0, 1500), p(1800, 1350), p(3600, 1500)] },
    { width: 180, path: [p(1300, 1000), p(1450, 1200)] }, { width: 180, path: [p(2300, 400), p(2200, 200)] }],
  rocks: [{ x: 800, y: 900, w: 80, h: 80 }, { x: 2000, y: 600, w: 80, h: 80 }, { x: 3000, y: 900, w: 80, h: 80 }]
});

const wastesLair = {
  id: "wastes-9", title: wt(9, "title"), brief: wt(9, "brief"), story: [wt(9, "story[0]"), wt(9, "story[1]")], storyAfter: wt(9, "storyAfter"),
  lives: 3, star3: { type: "time", value: 840 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: quarryDumps, start: p(300, 1900), respawn: [p(300, 1900)],
  objective: { type: "eliminate" },
  waves: []
};
wastesLair.scenes = [
  // Сцена 1 «Отвалы»: подход к карьеру через отвалы породы — зачистить
  {
    map: quarryDumps, start: p(300, 1900), respawn: [p(300, 1900)], allies: blackPack(450, 1750),
    objective: { type: "eliminate", victory: wt(9, "dumps.victory") },
    messages: wmsg(9, [[0.6, "dumps.messages[0]"], [3, "dumps.messages[1]", CAST.kolibri]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1000, 1350, "guard", 300), e("scout", 1200, 1500, "guard", 300), e("howitzer", 1500, 900)] },
      { zone: { x: 1600, y: 1400, r: 350 }, from: CAST.soyka, text: wt(9, "dumps.waves[1]"), enemies: [e("heavy", 2300, 900, "hunt"), e("lancer", 2400, 700, "hunt"), e("medic", 2500, 800, "hunt")] },
      { zone: { x: 2300, y: 900, r: 320 }, enemies: [e("turret", 2800, 450), e("trooper", 2900, 600, "hunt"), e("bomber", 3000, 300, "hunt")] }
    ],
    talk: wtalk(9, "talk[0]")
  },
  // Сцена 2 «Цех»: здесь «Пастух» собирает машины — взорвать три сборочных стенда
  {
    map: shepherdShop, start: p(150, 1000), respawn: [p(150, 1000)], allies: blackPack(250, 900),
    objective: { type: "destroy", style: "generator", label: wt(9, "shop.target"), w: 64, h: 64, health: 12,
      targets: [p(1400, 600), p(2200, 1000), p(1400, 1400)], victory: wt(9, "shop.victory") },
    messages: wmsg(9, [[0.6, "shop.messages[0]"], [3, "shop.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("trooper", 1200, 700, "guard", 300), e("gunner", 1600, 1000, "guard", 350), e("trooper", 2000, 1300, "guard", 300), e("turret", 2400, 700)] },
      { at: 18, every: 16, limit: 4, from: CAST.pastukh, texts: [wt(9, "shop.waves[1]")], enemies: [e("runner", 1400, 60, "hunt"), e("scout", 1400, 1940, "hunt"), e("medic", 2740, 1000, "hunt")] }
    ],
    talk: wtalk(9, "talk[1]")
  },
  // Сцена 3 «Пастух»: командный тягач чинит своих и уходит от укрытия к укрытию — сбить, пока не ушёл из карьера
  {
    map: shepherdPit, start: p(1500, 2450), respawn: [p(1500, 2450)], allies: blackPack(1500, 2250), bossMusic: true,
    objective: {
      type: "hunt",
      commander: { type: "shepherd", name: CAST.pastukh, health: 40 },
      routes: [shepherdRoute1, shepherdRoute2],
      spook: 420,
      escapeLabel: wt(9, "boss.escape"),
      victory: wt(9, "boss.victory")
    },
    messages: wmsg(9, [[0.6, "boss.messages[0]"], [2.5, "boss.messages[1]", CAST.pastukh], [6, "boss.messages[2]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("heavy", 1350, 1800, "guard", 300), e("trooper", 1650, 1650, "guard", 300), e("medic", 1500, 1600, "guard", 300),
        e("trooper", 1300, 1000, "guard", 300), e("turret", 1700, 800), e("shotgun", 1300, 400, "guard", 300), e("bastion", 1700, 300, "guard", 400)] },
      { zone: { x: 1500, y: 1300, r: 300 }, from: CAST.pastukh, text: wt(9, "boss.waves[1]"), enemies: [e("runner", 900, 100, "hunt"), e("runner", 2100, 100, "hunt")] }
    ],
    talk: wtalk(9, "talk[2]")
  },
  // Сцена 4 «Обвал»: карьер рушится — 60 с до выхода, камни сверху
  {
    map: quarryFall, start: p(250, 800), respawn: [p(250, 800)], allies: blackPack(350, 650),
    objective: { type: "reach", zone: { x: 3400, y: 800, r: 130 }, label: wt(9, "fall.goal"), time: 60, quake: { first: 1.5, every: 3.2 },
      lost: wt(9, "fall.lost"), victory: wt(9, "fall.victory") },
    messages: wmsg(9, [[0.6, "fall.messages[0]"], [2.5, "fall.messages[1]", CAST.kolibri], [40, "fall.messages[2]", CAST.soyka]]),
    waves: [{ at: 0, enemies: [e("trooper", 1800, 900, "guard", 250), e("scout", 2600, 650, "guard", 250)] }]
  }
];

// ===== 10. «Защитница Пустошей» (финал) =====
// «Бархан», огромный пескоход «Пастуха», идёт на Сухой Ключ: тревога → гусеницы на ходу → палуба → ядро. Потом клип
const barkhanRoute = [p(4100, 900), p(3300, 1100), p(2500, 900), p(1700, 1100), p(900, 950), p(200, 1000)];
const barkhanPlain = desertMap({
  id: "wastes-10-plain", label: wt(10, "tracks.label"), width: 4300, height: 2000, seed: 4101, density: 0.06,
  clear: [{ x: 600, y: 1600, r: 240 }],
  roads: [{ width: 200, kind: "sand", path: barkhanRoute }],
  cliffs: [{ width: 220, path: [p(0, 120), p(2100, 220), p(4300, 120)] }, { width: 220, path: [p(0, 1880), p(2100, 1780), p(4300, 1880)] }],
  covers: [{ x: 1000, y: 1500, w: 60, h: 24 }, { x: 2000, y: 1550, w: 60, h: 24 }, { x: 3000, y: 1500, w: 60, h: 24 }, { x: 1500, y: 500, w: 60, h: 24 }, { x: 2600, y: 450, w: 60, h: 24 }],
  rocks: [{ x: 1200, y: 400, w: 90, h: 80 }, { x: 3400, y: 450, w: 90, h: 80 }, { x: 2300, y: 1600, w: 90, h: 80 }],
  pickups: [p(800, 500), p(2000, 1700), p(3200, 400)]
});
// Палуба «Бархана»: стальной пол, надстройки, люки — карта завода
const barkhanDeck = factoryMap({
  id: "wastes-10-deck", label: wt(10, "deck.label"), width: 2800, height: 1500, seed: 4102,
  walls: [{ x: 0, y: 0, w: 2800, h: 40 }, { x: 0, y: 1460, w: 2800, h: 40 }],
  houses: [{ x: 900, y: 300, w: 220, h: 140 }, { x: 1700, y: 1060, w: 220, h: 140 }, { x: 2300, y: 500, w: 200, h: 140 }],
  covers: [
    { x: 600, y: 700, w: 60, h: 24 }, { x: 1300, y: 800, w: 24, h: 60 }, { x: 1600, y: 500, w: 60, h: 24 }, { x: 2000, y: 900, w: 24, h: 60 },
    { x: 700, y: 1100, w: 60, h: 24 }, { x: 2500, y: 1100, w: 60, h: 24 }
  ],
  pickups: [p(1100, 1200), p(2100, 300)]
});
const barkhanCore = factoryMap({
  id: "wastes-10-core", label: wt(10, "core.label"), width: 2200, height: 1700, seed: 4103,
  walls: [{ x: 700, y: 500, w: 40, h: 260 }, { x: 1460, y: 500, w: 40, h: 260 }, { x: 700, y: 940, w: 40, h: 260 }, { x: 1460, y: 940, w: 40, h: 260 }],
  covers: [{ x: 500, y: 850, w: 24, h: 60 }, { x: 1700, y: 850, w: 24, h: 60 }, { x: 1100, y: 400, w: 60, h: 24 }, { x: 1100, y: 1300, w: 60, h: 24 }],
  pickups: [p(300, 300), p(1900, 1400)]
});

const wastesFinale = {
  id: "wastes-10", title: wt(10, "title"), brief: wt(10, "brief"), story: [wt(10, "story[0]"), wt(10, "story[1]")], storyAfter: wt(10, "storyAfter"),
  lives: 4, star3: { type: "time", value: 900 }, companion: SOYKA_TANK, squadPalette: SOYKA_PALETTE, quadDrops: {},
  map: dryKey, start: p(1300, 1100), respawn: [p(1300, 1100)],
  objective: { type: "survive", duration: 75 },
  waves: []
};
wastesFinale.scenes = [
  // Сцена 1 «Тревога»: передовой отряд «Бархана» налетает на Сухой Ключ; 75 с
  {
    map: dryKey, start: p(1300, 1100), respawn: [p(1300, 1100)], allies: blackPack(1500, 1300),
    objective: { type: "survive", duration: 75, victory: wt(10, "alarm.victory") },
    messages: wmsg(10, [[0.6, "alarm.messages[0]"], [2.5, "alarm.messages[1]", CAST.soyka], [40, "alarm.messages[2]", CAST.kolibri], [65, "alarm.messages[3]", CAST.pastukh]]),
    waves: [
      { at: 4, enemies: [raid("scout", 1000), raid("trooper", 1150), raid("runner", 1100)] },
      { at: 14, every: 12, limit: 5, enemies: [raid("rammer", 1100), e("scout", 1350, 40, "hunt"), e("runner", 60, 1120, "hunt")] },
      { at: 35, enemies: [raid("heavy", 1100), raid("lancer", 1000), e("wasp", 1350, 40, "hunt")] }
    ],
    talk: wtalk(10, "talk[0]")
  },
  // Сцена 2 «Гусеницы»: «Бархан» идёт по пустоши на Сухой Ключ — сбить обе гусеницы на ходу
  {
    map: barkhanPlain, start: p(600, 1600), respawn: [p(600, 1600)], allies: blackPack(700, 1400), bossMusic: true,
    objective: { type: "barkhan", route: barkhanRoute, speed: 30, trackLabel: wt(10, "tracks.track"), chip: wt(10, "tracks.chip"), pathLabel: wt(10, "tracks.path"),
      texts: { track: wt(10, "tracks.one"), drop: wt(10, "tracks.drop") }, lost: wt(10, "tracks.lost"), victory: wt(10, "tracks.victory") },
    messages: wmsg(10, [[0.6, "tracks.messages[0]"], [3, "tracks.messages[1]", CAST.soyka], [30, "tracks.messages[2]", CAST.kolibri]]),
    waves: [{ at: 20, every: 25, limit: 4, enemies: [e("wasp", 4200, 300, "hunt"), e("scout", 4200, 1700, "hunt")] }],
    talk: wtalk(10, "talk[1]")
  },
  // Сцена 3 «Палуба»: «Бархан» встал — на палубу; сбить палубные орудия и охрану
  {
    map: barkhanDeck, start: p(150, 750), respawn: [p(150, 750)], allies: blackPack(250, 600), bossMusic: true,
    objective: { type: "eliminate", victory: wt(10, "deck.victory") },
    messages: wmsg(10, [[0.6, "deck.messages[0]"], [3, "deck.messages[1]", CAST.soyka]]),
    waves: [
      { at: 0, enemies: [e("turret", 800, 700), e("rocketTurret", 1300, 400), e("howitzer", 1500, 1200), e("turret", 2000, 700), e("rocketTurret", 2500, 300), e("howitzer", 2600, 1200),
        e("trooper", 1000, 1000, "guard", 300), e("gunner", 1800, 600, "guard", 350), e("trooper", 2300, 1000, "guard", 300)] },
      { zone: { x: 1500, y: 750, r: 350 }, from: CAST.pastukh, text: wt(10, "deck.waves[1]"), enemies: [e("berserk", 2750, 750, "hunt"), e("runner", 2750, 600, "hunt"), e("runner", 2750, 900, "hunt")] }
    ],
    talk: wtalk(10, "talk[2]")
  },
  // Сцена 4 «Ядро»: сердце «Бархана» — взорвать ядро; за ним — клип
  {
    map: barkhanCore, start: p(150, 850), respawn: [p(150, 850)], allies: blackPack(250, 700), bossMusic: true,
    objective: { type: "destroy", style: "generator", label: wt(10, "core.target"), w: 110, h: 110, health: 40, targets: [p(1100, 850)], victory: wt(10, "core.victory") },
    messages: wmsg(10, [[0.6, "core.messages[0]"], [3, "core.messages[1]", CAST.soyka], [20, "core.messages[2]", CAST.pastukh]]),
    waves: [
      { at: 0, enemies: [e("heavy", 900, 600, "guard", 250), e("heavy", 1300, 1100, "guard", 250), e("medic", 1100, 600, "guard", 250)] },
      { at: 12, every: 12, limit: 5, enemies: [e("runner", 2140, 300, "hunt"), e("scout", 2140, 1400, "hunt"), e("wasp", 1100, 60, "hunt")] }
    ],
    // Клип после победы: картинки сменяют друг друга под тему wastes (ui.js, playCutscene: третье поле — картинка)
    outro: TEXT["wastes-10"].clip,
    outroMusic: "wastes"
  }
];

// Все карты DLC играют свою тему wastes (js/music.js)
const WASTES_MISSIONS = [wastesAlone, wastesCaravan, wastesDrones, wastesBlack, wastesCross, wastesKolibri, wastesTrain, wastesMirage, wastesLair, wastesFinale];
for (const mission of WASTES_MISSIONS) {
  for (const scene of [mission, ...(mission.scenes || [])]) if (scene.map) scene.map.theme = { ...scene.map.theme, music: "wastes" };
}

// --- Мир 3: Зима ---
// Перевал и станция связи «Полюс». Новое: лёд (замёрзшие реки и озёра — едешь, но несёт), сугробы (вязнешь,
// дороги расчищены), метель (видно только рядом), дроны (летят над всем и таранят). Цели: зачистка, проводка
// тягача по льду, выживание без базы, охота на командира, подрыв антенн; босс — рой «Метель».

// 1. Перевал: дорога вверх между гряд, сугробы по сторонам, застава в седловине.
const pass = {
  id: "winter-1",
  title: TEXT["winter-1"].title,
  brief: TEXT["winter-1"].brief,
  story: [
    TEXT["winter-1"]["story[0]"],
    TEXT["winter-1"]["story[1]"]
  ],
  storyAfter: TEXT["winter-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 340 }, fullFight: { star3: { type: "time", value: 450 } },
  map: winterMap({
    id: "winter-1", label: TEXT["winter-1"]["map.label"], width: 4400, height: 2400, seed: 211,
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
      { x: 3406, y: 926, w: 24, h: 90 }, { x: 3420, y: 1200, w: 24, h: 90 }
    ],
    covers: [
      { x: 1250, y: 1480, w: 60, h: 24 }, { x: 1380, y: 1700, w: 24, h: 60 }, { x: 1900, y: 1150, w: 60, h: 24 },
      { x: 2500, y: 1060, w: 60, h: 24 }, { x: 2700, y: 1300, w: 60, h: 24 }, { x: 2580, y: 1180, w: 24, h: 60 },
      { x: 3250, y: 1040, w: 24, h: 60 }, { x: 3250, y: 1220, w: 24, h: 60 }, { x: 3650, y: 1100, w: 24, h: 60 }
    ],
    rocks: [{ x: 1700, y: 1700, w: 80, h: 70 }, { x: 3300, y: 1700, w: 90, h: 80 }, { x: 2200, y: 300, w: 80, h: 80 }],
    // Козырёк над седловиной (V1): лавина сходит на гарнизон заставы и оставляет сугроб севернее дороги
    cornices: [{ x: 2620, y: 945, w: 150, slide: { y2: 1290, w2: 460 }, pile: { x: 2640, y: 1045, rx: 230, ry: 78 } }],
    pickups: [p(1300, 1600), p(600, 700), p(2600, 1130), p(4200, 1050)]
  }),
  start: p(250, 1900),
  allies: [{ x: 300, y: 2050, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi }],
  // Взять заставу и удержать её под контратакой (js/frames.js, operationGoal)
  objective: {
    type: "operation", victory: TEXT["winter-1"]["op.victory"], steps: [
      { clear: "saddle", label: TEXT["winter-1"]["op.saddle"], done: TEXT["winter-1"]["op.saddle.done"] },
      { clear: "post", label: TEXT["winter-1"]["op.post"], done: TEXT["winter-1"]["op.post.done"] },
      { hold: { x: 3700, y: 1080, r: 250 }, time: 40, inFull: { time: 60 }, label: TEXT["winter-1"]["op.hold"] }
    ]
  },
  messages: [
    { at: 0.6, text: TEXT["winter-1"]["messages[0].text"] },
    { at: 5, from: CAST.buryi, text: TEXT["winter-1"]["messages[1].text"] },
    { at: 16, from: CAST.gaika, text: TEXT["winter-1"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("scout", 1250, 1550, "guard", 480), e("trooper", 1350, 1680, "guard", 480), more("scout", 1200, 1700, "guard", 480)] },
    { zone: { x: 1100, y: 1700, r: 240 }, from: CAST.buryi, text: TEXT["winter-1"]["waves[1].text"], enemies: [
      e("drone", 1300, 900), e("drone", 1400, 950)
    ] },
    { at: 0, tag: "saddle", enemies: [
      e("trooper", 2450, 1100, "guard", 450), more("trooper", 2650, 1260, "guard", 450), e("sniperIce", 2900, 1100, "guard", 640),
      e("shotgun", 2550, 1180, "guard", 300), e("tesla", 2750, 1150, "guard", 450)
    ] },
    { zone: { x: 2100, y: 1230, r: 230 }, checkpoint: p(1700, 1380), from: CAST.bor, text: TEXT["winter-1"]["waves[3].text"], enemies: [] },
    { zone: { x: 2500, y: 1160, r: 220 }, delay: 6, text: TEXT["winter-1"]["waves[4].text"], enemies: [e("drone", 2400, 300), e("drone", 2550, 250), more("drone", 2700, 300)] },
    { at: 0, tag: "post", enemies: [
      e("turret", 3460, 870), e("turret", 3460, 1330), e("heavy", 3700, 1080, "guard", 480), e("trooper", 3650, 980, "guard", 480),
      more("trooper", 3650, 1200, "guard", 480), e("mortar", 4000, 1000, "guard", 420)
    ] },
    { zone: { x: 3150, y: 1130, r: 240 }, checkpoint: p(2700, 1180), from: CAST.bor, text: TEXT["winter-1"]["waves[6].text"], enemies: [] },
    { on: "step:2", delay: 4, from: CAST.buryi, text: TEXT["winter-1"]["waves[7].text"], enemies: [
      e("heavy", 4250, 950, "hunt"), e("scout", 4250, 1150, "hunt"), e("drone", 4300, 600), more("drone", 4300, 1500)
    ] },
    { on: "hold:50", from: CAST.bor, text: TEXT["winter-1"]["op.half"], enemies: [
      e("trooper", 4250, 950, "hunt"), e("torcher", 4250, 1150, "hunt"), more("heavy", 4150, 1050, "hunt")
    ] },
    // V1: Бурый показывает козырёк над заставой (если лавина ещё не сошла — unless)
    { zone: { x: 2100, y: 1230, r: 230 }, delay: 3, unless: "avalanche", from: CAST.buryi, text: TEXT["winter-1"]["cornice.text"], enemies: [],
      fx: [{ look: { x: 2620, y: 1010, r: 240, time: 3.5 } }] },
    { on: "avalanche", delay: 0.8, from: CAST.buryi, text: TEXT["winter-1"]["avalanche.text"], enemies: [] },
    // V2: метеостанция взята (emit "meteo" у доп. задания) — сводка, потом метель, в которой турели слепнут
    { on: "meteo", delay: 1.5, from: CAST.buryi, text: TEXT["winter-1"]["meteo.text"], enemies: [] },
    { on: "meteo", delay: 15, from: CAST.gaika, text: TEXT["winter-1"]["blizzard.text"], enemies: [], fx: [{ storm: { time: 30, blind: true } }] }
  ]
};

// 2. Ледяное озеро: тягач Бурого везёт горючее по льду. На льду танк несёт — тормози заранее.
const iceRoute = [p(200, 1450), p(800, 1430), p(1300, 1380), p(1800, 1400), p(2300, 1360), p(2800, 1400), p(3300, 1380), p(3800, 1300), p(4250, 1250)];
const iceLake = {
  id: "winter-2",
  title: TEXT["winter-2"].title,
  brief: TEXT["winter-2"].brief,
  story: [
    TEXT["winter-2"]["story[0]"],
    TEXT["winter-2"]["story[1]"]
  ],
  storyAfter: TEXT["winter-2"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["winter-2"]["star3.label"] },
  map: winterMap({
    id: "winter-2", label: TEXT["winter-2"]["map.label"], width: 4400, height: 2800, seed: 223, density: 0.46,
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
  // bends (I1): к точке 4 тягач едет дугой на 115 к югу (между трещиной и камнем острова) — в обход трещины, что встаёт поперёк пути на route:3
  objective: { type: "escort", route: iceRoute, truck: { health: 60, speed: 66, label: TEXT["winter-2"]["objective.truck.label"] }, nearDistance: 340, bends: { 4: 115 },
    // На льду тягач не останавливается, только ползёт (js/frames.js, TRUCK_FRAMES.ice)
    frame: "ice" },
  messages: [
    { at: 0.6, text: TEXT["winter-2"]["messages[0].text"] },
    { at: 4.5, from: CAST.buryi, text: TEXT["winter-2"]["messages[1].text"] },
    { at: 14, from: CAST.gaika, text: TEXT["winter-2"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1250, 1250, "guard", 420), e("scout", 1350, 1550, "guard", 420)] },
    { on: "route:2", text: TEXT["winter-2"]["waves[1].text"], enemies: [e("sniperIce", 1750, 900, "guard", 700), e("shotgun", 1850, 1150, "siege"), more("scout", 1700, 1650, "siege")] },
    { on: "creep", from: CAST.buryi, text: TEXT["winter-2"]["creep.text"], enemies: [] },
    // Трещина (UPDATE.md, I1): поперёк пути тягача с хрустом расходится лёд — Бурый объезжает южнее
    { on: "route:3", from: CAST.buryi, text: TEXT["winter-2"]["crack.text"], enemies: [], fx: [{ crack: { from: p(2045, 1230), to: p(2075, 1450) } }] },
    { on: "route:3", from: CAST.strizh, text: TEXT["winter-2"]["waves[2].text"], enemies: [e("drone", 2300, 300), e("drone", 2450, 350), more("drone", 2300, 2500)] },
    // Полынья (I2): громила из засады через 3 с, как выедет на лёд, проваливается и тонет без боя
    { on: "route:4", text: TEXT["winter-2"]["waves[3].text"], enemies: [e("torcher", 2400, 2300, "siege"), e("trooper", 2600, 2250, "siege"), e("heavy", 2500, 2150, "siege")],
      fx: [{ sink: { type: "heavy", after: 3, from: CAST.buryi, text: TEXT["winter-2"]["sink.text"] } }] },
    { on: "route:5", tag: "island", from: CAST.buryi, text: TEXT["winter-2"]["waves[4].text"], enemies: [
      e("rocketTurret", 2950, 870), e("trooper", 3000, 1100, "siege"), more("ricochet", 3200, 1000, "siege")
    ] },
    // Северное сияние (I3): остров зачищен — сумерки и сияние 12 с, 10 с новые волны ждут (передышка)
    { cleared: "island", delay: 1, from: CAST.ezh, text: TEXT["winter-2"]["aurora.text"], enemies: [], fx: [{ aurora: { time: 12, calm: 10 } }] },
    { on: "route:6", text: TEXT["winter-2"]["waves[5].text"], enemies: [e("drone", 3300, 300), more("drone", 3500, 350), e("drone", 3400, 2500), e("drone", 3550, 2450)] },
    { on: "route:7", from: CAST.bor, text: TEXT["winter-2"]["waves[6].text"], enemies: [
      e("heavy", 4000, 1200, "siege"), e("tesla", 4100, 1350, "siege"), e("mortar", 4200, 1050, "guard", 400), more("scout", 3950, 2000, "hunt")
    ] }
  ]
};

// 3. Зимовье: продержаться 4 минуты на поляне у охотничьей избы. Базы нет — только отряд, жизни и метель.
const lodge = {
  id: "winter-3",
  title: TEXT["winter-3"].title,
  brief: TEXT["winter-3"].brief,
  story: [
    TEXT["winter-3"]["story[0]"],
    TEXT["winter-3"]["story[1]"]
  ],
  storyAfter: TEXT["winter-3"].storyAfter,
  lives: 5,
  star3: { type: "objective", label: TEXT["winter-3"]["star3.label"] },
  storm: { first: 45, every: 70, duration: 26 },
  map: winterMap({
    id: "winter-3", label: TEXT["winter-3"]["map.label"], width: 3400, height: 3000, seed: 233, density: 0.5,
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
    // Изба (N1): lodge — тёмная, пока Бурый не затопит печь (действие волны lodge)
    houses: [{ x: 1600, y: 1380, w: 110, h: 80, lodge: true }, { x: 1880, y: 1580, w: 80, h: 70 }],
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
  objective: { type: "survive", duration: 160, inFull: { duration: 240 }, victory: TEXT["winter-3"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["winter-3"]["messages[0].text"] },
    { at: 4, from: CAST.bor, text: TEXT["winter-3"]["messages[1].text"] },
    { at: 30, from: CAST.ezh, text: TEXT["winter-3"]["messages[2].text"] },
    { at: 130, inFull: { at: 200 }, from: CAST.buryi, text: TEXT["winter-3"]["messages[3].text"] }
  ],
  waves: [
    // Изба оживает (N1): печь затоплена — свет в окнах, дым из трубы
    { at: 9, from: CAST.buryi, text: TEXT["winter-3"]["lodge.text"], fx: [{ lodge: true }], enemies: [] },
    // Сигнальная ракета Бора (N2): мортирщики вышли на опушку — поле видно 7 с
    { at: 107, inFull: { at: 162 }, from: CAST.bor, text: TEXT["winter-3"]["flare.text"], fx: [{ flare: { x: 1700, y: 1500, time: 7, from: { x: 1655, y: 1420 } } }], enemies: [] },
    // Ракета с вышки (N3): доп. задание «Удержать охотничью вышку» (emit towerFlare)
    { on: "towerFlare", delay: 1, from: CAST.ezh, text: TEXT["winter-3"]["towerFlare.text"], fx: [{ flare: { x: 1500, y: 1750, time: 7, from: { x: 980, y: 2180 } } }], enemies: [] },
    // Баланс (18.12, после прохождения): на 1:30–2:30 было 26 врагов за минуту — волны реже, всего 63 вместо 77
    { at: 6, every: 40, limit: 4, inFull: { limit: 6 }, enemies: [e("scout", 1700, 150, "hunt"), e("trooper", 1640, 250, "hunt")] },
    { at: 16, every: 40, limit: 4, inFull: { limit: 6 }, enemies: [e("trooper", 3250, 1450, "hunt"), e("shotgun", 3200, 1550, "hunt")] },
    { at: 26, every: 40, limit: 3, inFull: { limit: 5 }, enemies: [e("scout", 1700, 2850, "hunt"), e("torcher", 1760, 2750, "hunt")] },
    { at: 36, every: 40, limit: 3, inFull: { limit: 5 }, enemies: [e("trooper", 150, 1550, "hunt"), e("ricochet", 250, 1450, "hunt")] },
    { at: 50, every: 70, limit: 2, inFull: { limit: 3 }, text: TEXT["winter-3"]["waves[4].text"], enemies: [e("drone", 300, 300), e("drone", 3100, 300), e("drone", 3100, 2700)] },
    { at: 85, every: 65, limit: 1, inFull: { at: 90, limit: 3 }, from: CAST.bor, text: TEXT["winter-3"]["waves[5].text"], enemies: [e("heavy", 1700, 100, "hunt"), e("heavy", 1700, 2900, "hunt")] },
    { at: 105, every: 40, limit: 1, inFull: { at: 160, limit: 2 }, text: TEXT["winter-3"]["waves[6].text"], enemies: [e("mortar", 900, 900, "guard", 600), e("mortar", 2500, 2100, "guard", 600)] }
  ]
};

// 4. Охота на «Северянина»: командир удирает от укрытия к укрытию, а в конце — к вертолёту.
const northRoad = [p(400, 2600), p(1100, 2400), p(1700, 2000), p(2300, 1700)];
const hunterRoute1 = [p(2300, 1700), p(2600, 1300), p(2700, 900), p(3000, 600)];
const hunterRoute2 = [p(3000, 600), p(3500, 700), p(3800, 1200), p(3800, 1800), p(3600, 2500)];
const northman = {
  id: "winter-4",
  title: TEXT["winter-4"].title,
  brief: TEXT["winter-4"].brief,
  story: [
    TEXT["winter-4"]["story[0]"],
    TEXT["winter-4"]["story[1]"]
  ],
  storyAfter: TEXT["winter-4"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 300 }, fullFight: { star3: { type: "time", value: 360 } },
  map: winterMap({
    id: "winter-4", label: TEXT["winter-4"]["map.label"], width: 4200, height: 3000, seed: 241,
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
    houses: [{ x: 2190, y: 1430, w: 90, h: 70 }, { x: 2880, y: 400, w: 100, h: 70 }, { x: 3700, y: 2620, w: 120, h: 80 }],
    covers: [
      { x: 2200, y: 1640, w: 24, h: 60 }, { x: 2400, y: 1780, w: 60, h: 24 }, { x: 3100, y: 700, w: 24, h: 60 },
      { x: 2850, y: 700, w: 60, h: 24 }, { x: 3500, y: 2400, w: 60, h: 24 }, { x: 1600, y: 2150, w: 60, h: 24 }
    ],
    rocks: [{ x: 1179, y: 2129, w: 80, h: 70 }, { x: 2730, y: 1100, w: 80, h: 80 }, { x: 3920, y: 1500, w: 80, h: 80 }],
    pickups: [p(800, 600), p(2300, 1700), p(3000, 600), p(3200, 1500)],
    // Вертолёт «Северянина» на площадке у конца пути (L3): винты крутятся, к концу охоты — всё быстрее
    helicopter: { x: 3600, y: 2500, angle: -2.4 }
  }),
  start: p(400, 2600),
  respawn: [p(400, 2600)],
  objective: {
    type: "hunt",
    commander: { type: "heavy", name: TEXT["winter-4"]["objective.commander.name"], health: 22 },
    // Первое укрытие — у сторожки за рекой, далеко от старта: с края карты его не достать
    routes: [hunterRoute1, hunterRoute2],
    spook: 420,
    escapeLabel: TEXT["winter-4"]["objective.escapeLabel"],
    victory: TEXT["winter-4"]["objective.victory"]
  },
  messages: [
    { at: 0.6, text: TEXT["winter-4"]["messages[0].text"] },
    { at: 5, from: CAST.bor, text: TEXT["winter-4"]["messages[1].text"] },
    { at: 15, from: CAST.gaika, text: TEXT["winter-4"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [more("trooper", 1000, 2300, "guard", 400), e("scout", 1200, 2500, "guard", 400), e("shotgun", 1150, 2350, "guard", 300)] },
    { at: 0, enemies: [e("trooper", 2150, 1600, "guard", 450), e("sniperIce", 2500, 1500, "guard", 650)] },
    { zone: { x: 1700, y: 2000, r: 320 }, from: CAST.bor, text: TEXT["winter-4"]["waves[2].text"], enemies: [e("drone", 2300, 1100), e("drone", 2400, 1200)] },
    { on: "hideout:1", text: TEXT["winter-4"]["waves[3].text"], enemies: [
      e("turret", 3200, 500), e("tesla", 3000, 750, "guard", 450), e("heavy", 2850, 650, "guard", 450), e("drone", 3300, 900), more("drone", 3400, 800)
    ] },
    { on: "hideout:1", delay: 3, from: CAST.gaika, text: TEXT["winter-4"]["waves[4].text"], enemies: [
      e("trooper", 3700, 2400, "guard", 400), e("mortar", 3800, 2700, "guard", 450)
    ] }
  ]
};

// 5. Антенны «Полюса»: взорвать три антенны станции. Метели одна за другой.
const poleAntennas = {
  id: "winter-5",
  title: TEXT["winter-5"].title,
  brief: TEXT["winter-5"].brief,
  story: [
    TEXT["winter-5"]["story[0]"],
    TEXT["winter-5"]["story[1]"]
  ],
  storyAfter: TEXT["winter-5"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 480 } },
  storm: { first: 40, every: 60, duration: 22 },
  map: winterMap({
    id: "winter-5", label: TEXT["winter-5"]["map.label"], width: 4000, height: 3000, seed: 251, density: 0.36,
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
      { x: 1650, y: 1470, w: 24, h: 120 }, { x: 2238, y: 1308, w: 24, h: 120 }, { x: 1799, y: 1849, w: 24, h: 120 },
      { x: 2280, y: 1750, w: 24, h: 120 }, { x: 760, y: 760, w: 90, h: 24 }, { x: 3200, y: 950, w: 24, h: 90 }
    ],
    houses: [{ x: 2080, y: 1680, w: 140, h: 100 }, { x: 2150, y: 450, w: 90, h: 70 }],
    covers: [
      { x: 1500, y: 2000, w: 60, h: 24 }, { x: 1150, y: 1150, w: 24, h: 60 }, { x: 2050, y: 1100, w: 24, h: 60 },
      { x: 2600, y: 1400, w: 60, h: 24 }, { x: 1000, y: 2350, w: 60, h: 24 }, { x: 3000, y: 1150, w: 24, h: 60 }
    ],
    rocks: [{ x: 1700, y: 2350, w: 80, h: 70 }, { x: 2500, y: 2200, w: 90, h: 80 }],
    pickups: [p(1300, 2100), p(2000, 1100), p(2700, 1350), p(1400, 1200)],
    // Фонари станции (A2): group — какая антенна их питает (индекс цели); взорвана — гаснут
    beacons: [
      { x: 1700, y: 1440, group: 0 }, { x: 1740, y: 1840, group: 0 }, { x: 980, y: 820, group: 0 },
      { x: 1990, y: 1360, group: 1 }, { x: 2270, y: 1450, group: 1 }, { x: 1900, y: 560, group: 1 },
      { x: 2290, y: 1690, group: 2 }, { x: 2050, y: 1820, group: 2 }, { x: 3220, y: 1180, group: 2 }
    ]
  }),
  start: p(300, 2700),
  respawn: [p(300, 2700)],
  allies: [{ x: 420, y: 2820, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.buryi }],
  objective: {
    type: "destroy", style: "radio", label: TEXT["winter-5"]["objective.label"], w: 80, h: 80, health: 16,
    targets: [p(900, 900), p(2000, 600), p(3300, 1100)], victory: TEXT["winter-5"]["objective.victory"]
  },
  messages: [
    { at: 0.6, text: TEXT["winter-5"]["messages[0].text"] },
    { at: 5, from: CAST.gaika, text: TEXT["winter-5"]["messages[1].text"] },
    { at: 30, from: CAST.buryi, text: TEXT["winter-5"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1300, 2050, "guard", 420), more("scout", 1450, 2150, "guard", 420)] },
    { at: 0, enemies: [
      e("turret", 1820, 1300), e("turret", 2180, 1900), more("heavy", 2000, 1750, "guard", 450), e("tesla", 2100, 1400, "guard", 450)
    ] },
    { at: 0, enemies: [e("trooper", 900, 1050, "guard", 450), e("sniperIce", 750, 650, "guard", 650), more("drone", 1000, 500)] },
    { at: 0, enemies: [e("rocketTurret", 2150, 700), e("shotgun", 1900, 750, "guard", 320), more("ricochet", 2100, 450, "guard", 400)] },
    { at: 0, enemies: [e("howitzer", 3450, 1000), e("heavy", 3200, 1250, "guard", 450), more("trooper", 3400, 1250, "guard", 450)] },
    { zone: { x: 1700, y: 1900, r: 260 }, checkpoint: p(1300, 2100), from: CAST.bor, text: TEXT["winter-5"]["waves[5].text"], enemies: [
      e("drone", 2000, 300), e("drone", 2200, 350), more("drone", 3000, 600)
    ] },
    { at: 120, every: 60, limit: 3, inFull: { every: 45, limit: 5 }, tag: "drones", text: TEXT["winter-5"]["waves[6].text"], enemies: [e("drone", 2000, 200), e("drone", 2300, 250)] },
    // Вторая антенна (A3): дроны теряют связь на 10 с, новых станция больше не высылает
    { on: "destroyed:2", delay: 1, from: CAST.gaika, text: TEXT["winter-5"]["dronesLost.text"], fx: [{ dronesLost: 10 }, { stopWaves: "drones" }], enemies: [] }
  ]
};

// 6. Метель: арена у главного купола станции. Матка роя летает над всем.
const blizzard = {
  id: "winter-6",
  title: TEXT["winter-6"].title,
  brief: TEXT["winter-6"].brief,
  story: [
    TEXT["winter-6"]["story[0]"],
    TEXT["winter-6"]["story[1]"]
  ],
  storyAfter: TEXT["winter-6"].storyAfter,
  lives: 3,
  boss: true,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 420 } },
  map: winterMap({
    id: "winter-6", label: TEXT["winter-6"]["map.label"], width: 3400, height: 2800, seed: 263, density: 0.3,
    clear: [{ x: 1700, y: 1300, r: 900 }, { x: 1700, y: 2600, r: 240 }],
    roads: [{ width: 140, path: [p(1700, 2800), p(1680, 2300), p(1700, 1900)] }],
    ice: [{ x: 1700, y: 1150, rx: 420, ry: 260 }],
    drifts: [{ x: 600, y: 700, rx: 320, ry: 220 }, { x: 2800, y: 700, rx: 320, ry: 220 }, { x: 500, y: 2100, rx: 300, ry: 200 }, { x: 2900, y: 2100, rx: 300, ry: 200 }],
    cliffs: [
      { width: 240, path: [p(0, 250), p(900, 300), p(1400, 200)] },
      { width: 240, path: [p(2000, 200), p(2500, 300), p(3400, 250)] }
    ],
    houses: [{ x: 900, y: 1500, w: 100, h: 70 }, { x: 2400, y: 1500, w: 100, h: 70 }],
    // Главный купол станции (L2): из него поднимается «Метель»
    walls: [{ kind: "dome", x: 1580, y: 590, w: 240, h: 240 }],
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
  objective: { type: "boss", victory: TEXT["winter-6"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["winter-6"]["messages[0].text"] },
    { at: 5, from: CAST.buryi, text: TEXT["winter-6"]["messages[1].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1600, 2100, "guard", 400), e("scout", 1800, 2050, "guard", 400), e("drone", 1700, 1600)] },
    // Купол раскрывается (L2): камера на купол, лепестки расходятся, через DOME.rise[0] с из шахты поднимается матка
    { zone: { x: 1700, y: 2000, r: 260 }, checkpoint: p(1700, 2200), from: CAST.gaika, text: TEXT["winter-6"]["waves[1].text"], emit: "domeOpen",
      fx: [{ dome: true }, { look: { x: 1700, y: 710, r: 320, time: 4.8 } }], enemies: [] },
    { on: "domeOpen", delay: 1.4, text: TEXT["winter-6"]["waves[2].text"], enemies: [{ type: "queen", x: 1700, y: 710 }] },
    { on: "domeOpen", delay: 6, from: CAST.gaika, text: TEXT["winter-6"]["waves[3].text"], enemies: [] }
  ]
};

// --- Мир 5: Завод ---
// Сердце «Кронверка»: цеха, трубы, шлаковые каналы, конвейеры и прессы. Ядро «Горн» охлаждают водой Семи Рек.
// Хозяин завода Аркадий Кронверк заперт машинами снаружи и выходит на связь после первой миссии.

// 1. Проходная: подъезд → ворота в заборе → двор с конвейерами → шлаковый канал → коридор прессов → проходная.
const checkpoint = {
  id: "factory-1",
  title: TEXT["factory-1"].title,
  brief: TEXT["factory-1"].brief,
  story: [
    TEXT["factory-1"]["story[0]"],
    TEXT["factory-1"]["story[1]"]
  ],
  storyAfter: TEXT["factory-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 340 }, fullFight: { star3: { type: "time", value: 450 } },
  map: factoryMap({
    id: "factory-1", label: TEXT["factory-1"]["map.label"], width: 4400, height: 2600, seed: 307,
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
    // group — рубильник (F1) останавливает их на 10 с
    presses: [
      { x: 3040, y: 1200, w: 110, h: 220, period: 4.2, offset: 0, group: "corridor" },
      { x: 3220, y: 1200, w: 110, h: 220, period: 4.2, offset: 1.4, group: "corridor" },
      { x: 3400, y: 1200, w: 110, h: 220, period: 4.2, offset: 2.8, group: "corridor" }
    ],
    ladles: [{ x: 2731, y: 1060 }],
    houses: [
      { x: 2960, y: 930, w: 500, h: 250 }, { x: 2960, y: 1440, w: 580, h: 260 },
      { x: 1560, y: 280, w: 380, h: 200 }, { x: 2100, y: 2050, w: 420, h: 220 },
      { x: 3920, y: 980, w: 170, h: 130 }, { x: 3920, y: 1490, w: 170, h: 130 }
    ],
    walls: [
      // Забор с воротами и стена проходной
      { x: 1290, y: 0, w: 32, h: 1180 }, { x: 1290, y: 1420, w: 32, h: 1180 },
      { x: 3660, y: 0, w: 32, h: 1180 }, { x: 3660, y: 1420, w: 32, h: 1180 },
      // Щиток с рубильником у входа в коридор прессов (F1): выстрел — прессы стоят 10 с (id — чтобы гость его не убрал)
      { kind: "breaker", id: "breaker", group: "corridor", x: 2925, y: 1140, w: 32, h: 32, destructible: true, health: 1 }
    ],
    // Ворота проходной: открываются, когда взорваны обе подстанции
    gates: [{ id: "yard", x: 3656, y: 1180, w: 40, h: 240, on: "step:1", text: TEXT["factory-1"]["op.gate.text"] }],
    pipes: [
      { x: 1500, y: 600, w: 1000, h: 28 }, { x: 3020, y: 360, w: 28, h: 320 }, { x: 1440, y: 2300, w: 1100, h: 28 },
      { x: 3100, y: 1980, w: 420, h: 28 }
    ],
    covers: [
      { x: 900, y: 1170, w: 64, h: 24 }, { x: 900, y: 1410, w: 64, h: 24 }, { x: 1100, y: 1280, w: 24, h: 64 },
      { x: 1600, y: 1250, w: 24, h: 64 }, { x: 1950, y: 1180, w: 64, h: 24 }, { x: 1950, y: 1400, w: 64, h: 24 },
      { x: 2450, y: 1220, w: 24, h: 64 }, { x: 2550, y: 1400, w: 64, h: 24 },
      { x: 2200, y: 740, w: 64, h: 24 }, { x: 2300, y: 1850, w: 64, h: 24 },
      { x: 3780, y: 1180, w: 24, h: 64 }, { x: 3780, y: 1360, w: 24, h: 64 }, { x: 4150, y: 1260, w: 24, h: 80 }
    ],
    pickups: [p(1050, 1300), p(2000, 800), p(2000, 1900), p(3560, 900), p(4200, 1300)]
  }),
  start: p(250, 1300),
  allies: [{ x: 260, y: 1450, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh }],
  // Две подстанции держат ворота под током (js/frames.js, operationGoal), потом — проходная и дежурная смена
  objective: {
    type: "operation", victory: TEXT["factory-1"]["op.victory"], steps: [
      { destroy: [p(2150, 690), p(1880, 2130)], style: "generator", health: 14, name: TEXT["factory-1"]["op.power.name"],
        label: TEXT["factory-1"]["op.power"], next: TEXT["factory-1"]["op.power.next"], done: TEXT["factory-1"]["op.power.done"] },
      { clear: "post", label: TEXT["factory-1"]["op.post"], done: TEXT["factory-1"]["op.post.done"] },
      { clear: "last", label: TEXT["factory-1"]["op.last"] }
    ]
  },
  messages: [
    { at: 0.6, text: TEXT["factory-1"]["messages[0].text"] },
    { at: 5, from: CAST.bor, text: TEXT["factory-1"]["messages[1].text"] },
    { at: 18, from: CAST.ezh, text: TEXT["factory-1"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [
      e("turret", 1230, 1080), e("turret", 1230, 1520), e("trooper", 1000, 1220, "guard", 420), more("scout", 1050, 1400, "guard", 420)
    ] },
    { at: 0, enemies: [
      e("trooper", 1850, 1300, "guard", 420), e("shotgun", 2050, 1280, "guard", 320), more("trooper", 2300, 1320, "guard", 420),
      e("mortar", 2400, 800, "guard", 420), e("scout", 2000, 1900, "guard", 420)
    ] },
    { zone: { x: 1450, y: 1300, r: 230 }, checkpoint: p(1040, 1300), from: CAST.gaika, text: TEXT["factory-1"]["waves[2].text"], enemies: [] },
    { zone: { x: 2000, y: 1300, r: 260 }, delay: 3, from: CAST.bor, text: TEXT["factory-1"]["waves[3].text"], enemies: [
      e("trooper", 1750, 520), more("scout", 1850, 520), e("heavy", 1650, 500)
    ] },
    { at: 0, enemies: [
      e("heavy", 2950, 1300, "guard", 380), more("torcher", 2900, 820, "guard", 380), e("trooper", 2900, 1900, "guard", 420)
    ] },
    // Шлаковый ковш (F2) опрокидывается, когда отряд подъезжает к каналу
    { zone: { x: 2550, y: 1300, r: 230 }, checkpoint: p(2400, 1300), from: CAST.gaika, text: TEXT["factory-1"]["waves[5].text"], fx: [{ ladle: 0 }], enemies: [] },
    { zone: { x: 2950, y: 1300, r: 160 }, unless: "breaker", from: CAST.gaika, text: TEXT["factory-1"]["waves[6].text"], enemies: [] },
    // Рубильник (F1): первый раз — реплика
    { on: "breaker", from: CAST.gaika, text: TEXT["factory-1"]["breaker.text"], enemies: [] },
    { at: 0, tag: "post", enemies: [
      e("turret", 3730, 1090), e("turret", 3730, 1510), e("heavy", 4000, 1300, "guard", 460), e("trooper", 3880, 1240, "guard", 460),
      more("trooper", 3880, 1360, "guard", 460), e("mortar", 4250, 1100, "guard", 420), more("sniper", 4250, 1500, "guard", 640)
    ] },
    { zone: { x: 3450, y: 1300, r: 260 }, unless: "step:1", from: CAST.gaika, text: TEXT["factory-1"]["op.closed"], enemies: [] },
    { zone: { x: 3600, y: 1300, r: 220 }, checkpoint: p(3560, 900), from: CAST.bor, text: TEXT["factory-1"]["waves[8].text"], enemies: [] },
    { on: "step:2", delay: 2, tag: "last", from: CAST.gaika, text: TEXT["factory-1"]["waves[9].text"], enemies: [
      e("gunner", 4300, 1300, "hunt"), e("scout", 4300, 1000, "hunt"), more("scout", 4300, 1600, "hunt")
    ] }
  ]
};

// 2. Заводоуправление: держим здание, пока Кронверк качает планы. Враги идут с севера (через прессы и ленту),
// с востока (через шлаковый канал) и с юго-запада.
const adminBuilding = {
  id: "factory-2",
  title: TEXT["factory-2"].title,
  brief: TEXT["factory-2"].brief,
  story: [
    TEXT["factory-2"]["story[0]"],
    TEXT["factory-2"]["story[1]"]
  ],
  storyAfter: TEXT["factory-2"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["factory-2"]["star3.label"] },
  map: factoryMap({
    id: "factory-2", label: TEXT["factory-2"]["map.label"], width: 3600, height: 3000, seed: 311,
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
      { x: 1720, y: 1756, w: 430, h: 24 }, { x: 1450, y: 1240, w: 24, h: 330 }
    ],
    pipes: [{ x: 1000, y: 1000, w: 28, h: 600 }, { x: 2300, y: 2000, w: 290, h: 28 }, { x: 600, y: 2200, w: 340, h: 28 }],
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
    { x: 1630, y: 1350, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
  ],
  objective: {
    type: "relay", time: 115, inFull: { time: 170 }, cut: 2.5, boards: [p(2050, 1050), p(2330, 1510), p(1330, 1990)], // js/frames.js, relayGoal
    victory: TEXT["factory-2"]["objective.victory"], lost: TEXT["factory-2"]["objective.lost"],
    depot: { x: 1800, y: 1500, w: 180, h: 120, health: 60, label: TEXT["factory-2"]["objective.depot.label"], style: "office" }
  },
  messages: [
    { at: 0.6, text: TEXT["factory-2"]["messages[0].text"] },
    { at: 3, from: CAST.kronverk, text: TEXT["factory-2"]["messages[1].text"] },
    { at: 14, from: CAST.bor, text: TEXT["factory-2"]["messages[2].text"] },
    { at: 60, from: CAST.gaika, text: TEXT["factory-2"]["messages[3].text"] }
  ],
  waves: [
    { at: 6, from: CAST.bor, text: TEXT["factory-2"]["waves[0].text"], enemies: [e("trooper", 1750, 150, "siege"), e("scout", 1850, 200, "relay"), more("trooper", 1800, 300, "siege")] },
    { at: 22, from: CAST.strizh, text: TEXT["factory-2"]["waves[1].text"], enemies: [e("heavy", 3450, 1500, "siege"), e("trooper", 3400, 1420, "relay"), more("trooper", 3400, 1580, "siege")] },
    { at: 40, text: TEXT["factory-2"]["waves[2].text"], enemies: [
      e("torcher", 150, 2700, "siege"), e("shotgun", 250, 2650, "relay"), more("scout", 200, 2800, "relay")
    ] },
    { at: 58, every: 40, limit: 2, inFull: { limit: 3 }, text: TEXT["factory-2"]["waves[3].text"], enemies: [e("trooper", 1750, 120, "relay"), e("scout", 1850, 120, "relay")] },
    { at: 70, from: CAST.gaika, text: TEXT["factory-2"]["waves[5].text"], enemies: [
      e("repairer", 1800, 120, "siege"), e("heavy", 1750, 180, "siege"), more("trooper", 1850, 180, "relay")
    ] },
    { at: 84, from: CAST.gaika, text: TEXT["factory-2"]["waves[4].text"], enemies: [
      e("gunner", 3450, 1500, "siege"), more("mortar", 3400, 2600, "siege"), e("trooper", 3400, 2450, "relay")
    ] },
    { at: 112, full: true, text: TEXT["factory-2"]["waves[6].text"], enemies: [e("drone", 600, 300), e("drone", 3100, 300), e("drone", 3300, 2900)] },
    { at: 125, full: true, enemies: [e("heavy", 1800, 150, "siege"), e("tesla", 1700, 200, "siege"), e("shotgun", 250, 2700, "relay")] },
    // Скачивание (события «load:N», js/frames.js): середина, таран с востока, последний натиск
    { on: "load:50", from: CAST.kronverk, text: TEXT["factory-2"]["messages[4].text"], enemies: [] },
    { on: "load:60", from: CAST.bor, text: TEXT["factory-2"]["waves[7].text"], enemies: [
      e("rammer", 3450, 1500, "siege"), e("repairer", 3450, 1400, "siege")
    ] },
    { on: "load:75", from: CAST.bor, text: TEXT["factory-2"]["waves[9].text"], enemies: [
      more("heavy", 3450, 1500, "siege"), e("gunner", 1800, 150, "siege"), e("torcher", 150, 2700, "relay"), e("mortar", 3300, 2700, "siege")
    ] },
    { on: "load:90", from: CAST.kronverk, text: TEXT["factory-2"]["messages[5].text"], enemies: [] },
    { on: "boardOff", from: CAST.kronverk, text: TEXT["factory-2"]["board.text"], enemies: [] },
    // K2: Кронверк опускает заслон на восточный въезд двора — таран с разгона сминает его и стоит оглушённый 5 с
    { on: "load:60", delay: 3, from: CAST.kronverk, text: TEXT["factory-2"]["shutter.text"], enemies: [], fx: [{ shutter: { id: "east", x: 2122, y: 1410, w: 32, h: 190 } }] },
    { on: "shutterBroken", delay: 0.4, from: CAST.kronverk, text: TEXT["factory-2"]["shutterBroken.text"], enemies: [] }
  ]
};

// 3. Сортировочная: угнать перфокарту из диспетчерской и привезти к своим. Две ленты-полосы: южная везёт
// на восток (туда), северная — на запад (обратно). Шлак посередине, мосты только на полосах.
const sortingYard = {
  id: "factory-3",
  title: TEXT["factory-3"].title,
  brief: TEXT["factory-3"].brief,
  story: [
    TEXT["factory-3"]["story[0]"],
    TEXT["factory-3"]["story[1]"]
  ],
  storyAfter: TEXT["factory-3"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 330 }, fullFight: { star3: { type: "time", value: 420 } },
  map: factoryMap({
    id: "factory-3", label: TEXT["factory-3"]["map.label"], width: 4600, height: 2600, seed: 317,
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
    type: "steal", flag: p(4200, 1300), deliver: { x: 300, y: 1300, r: 130 }, victory: TEXT["factory-3"]["objective.victory"],
    item: { name: TEXT["factory-3"]["objective.item.name"], acc: TEXT["factory-3"]["objective.item.acc"], where: TEXT["factory-3"]["objective.item.where"], to: TEXT["factory-3"]["objective.item.to"] }
  },
  messages: [
    { at: 0.6, text: TEXT["factory-3"]["messages[0].text"] },
    { at: 5, from: CAST.gaika, text: TEXT["factory-3"]["messages[1].text"] },
    { at: 18, from: CAST.strizh, text: TEXT["factory-3"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1300, 1750, "guard", 380), e("scout", 1900, 1700, "guard", 380), more("trooper", 2300, 1800, "guard", 380)] },
    { at: 0, enemies: [more("trooper", 1400, 950, "guard", 380), e("shotgun", 2000, 950, "guard", 320), e("mortar", 1800, 700, "guard", 420)] },
    { at: 0, enemies: [
      e("heavy", 3000, 1750, "guard", 400), e("torcher", 3100, 950, "guard", 380), more("sniper", 3200, 1300, "guard", 650),
      e("repairer", 3100, 1650, "guard", 400)
    ] },
    { at: 0, enemies: [
      e("turret", 3860, 920), e("turret", 3860, 1660), e("gunner", 4100, 1300, "guard", 420), e("trooper", 4000, 1180, "guard", 420),
      more("trooper", 4000, 1420, "guard", 420)
    ] },
    { zone: { x: 2550, y: 1750, r: 220 }, from: CAST.gaika, text: TEXT["factory-3"]["waves[4].text"], enemies: [] },
    { on: "flagTaken", from: CAST.bor, text: TEXT["factory-3"]["waves[5].text"], enemies: [
      e("heavy", 4500, 300, "hunt"), e("scout", 4500, 400, "hunt"), more("scout", 4500, 2200, "hunt"), e("drone", 4400, 2400), more("drone", 4400, 200)
    ] },
    { on: "flagTaken", delay: 12, text: TEXT["factory-3"]["waves[6].text"], enemies: [e("trooper", 2900, 300, "hunt"), more("shotgun", 2900, 2300, "hunt"), e("tesla", 2800, 300, "hunt")] },
    { on: "flagTaken", delay: 18, from: CAST.gaika, text: TEXT["factory-3"]["waves[7].text"], enemies: [e("rammer", 3300, 2300, "hunt"), e("repairer", 3400, 2300, "hunt")] },
    { on: "flagTaken", delay: 25, from: CAST.strizh, text: TEXT["factory-3"]["waves[8].text"], enemies: [more("trooper", 1300, 150, "hunt"), e("heavy", 1000, 2500, "hunt")] }
  ]
};

// 4. Шлаковые каналы: отбить три насосные. A — на острове в шлаковом кольце, B — у ленты, C — за каналом
// под прессами. Из труб то и дело валит дым.
const slagChannels = {
  id: "factory-4",
  title: TEXT["factory-4"].title,
  brief: TEXT["factory-4"].brief,
  story: [
    TEXT["factory-4"]["story[0]"],
    TEXT["factory-4"]["story[1]"]
  ],
  storyAfter: TEXT["factory-4"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 480 } },
  storm: { first: 50, every: 75, duration: 22 },
  map: factoryMap({
    id: "factory-4", label: TEXT["factory-4"]["map.label"], width: 4000, height: 3000, seed: 331,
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
      { x: 820, y: 640, w: 160, h: 90 }, { x: 2060, y: 1880, w: 140, h: 100 }, { x: 3130, y: 680, w: 160, h: 100 },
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
  // Насосная раскручивается spin секунд и запирается за нами (js/frames.js, stationsGoal)
  objective: { type: "stations", spin: 18, victory: TEXT["factory-4"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["factory-4"]["messages[0].text"] },
    { at: 5, text: TEXT["factory-4"]["messages[1].text"] },
    { at: 10, from: CAST.kronverk, text: TEXT["factory-4"]["messages[2].text"] },
    { at: 45, from: CAST.gaika, text: TEXT["factory-4"]["messages[3].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 850, 760, "guard", 380), more("shotgun", 960, 860, "guard", 300), e("mortar", 800, 900, "guard", 400)] },
    { at: 0, enemies: [e("trooper", 1950, 2200, "guard", 380), e("heavy", 2050, 2280, "guard", 380), more("scout", 1700, 1900, "guard", 420)] },
    { at: 0, enemies: [
      e("turret", 3050, 1050), e("gunner", 3200, 820, "guard", 420), more("trooper", 3300, 1000, "guard", 420), e("sniper", 3400, 700, "guard", 600)
    ] },
    { at: 0, enemies: [e("trooper", 2300, 950, "guard", 400), e("torcher", 2400, 2050, "guard", 380)] },
    { at: 50, every: 35, texts: TEXT["factory-4"]["waves[4].texts"], enemies: [e("trooper", 3800, 200, "points"), e("scout", 3800, 2800, "points"), e("trooper", 2400, 100, "points")] },
    { on: "point:A", from: CAST.kronverk, text: TEXT["factory-4"]["waves[5].text"], enemies: [
      e("heavy", 2400, 150, "points"), more("torcher", 2300, 150, "points"), e("repairer", 2500, 150, "points")
    ] },
    { at: 100, from: CAST.ezh, text: TEXT["factory-4"]["waves[6].text"], enemies: [e("rammer", 3800, 1500, "points"), e("rammer", 3800, 2800, "points")] },
    { on: "point:B", from: CAST.ezh, text: TEXT["factory-4"]["waves[7].text"], enemies: [e("gunner", 3800, 2000, "points"), more("trooper", 3800, 2100, "points")] },
    { on: "point:C", from: CAST.bor, text: TEXT["factory-4"]["waves[8].text"], enemies: [e("drone", 3900, 300), more("drone", 3900, 2700), e("heavy", 3800, 1500, "points")] }
  ]
};

// 5. Цех прессов: тягач Кронверка везёт перфокарту к гермоворотам ядра. Ворота цехов открывают
// рычагами; в середине — ряд прессов прямо на дороге (тягач ждёт, пока пресс не ударит) и ленты поперёк пути.
const tractorRoute = [
  p(250, 1200), p(800, 1200), p(1380, 1200), p(1900, 1200), p(2300, 1000), p(2700, 1000), p(3150, 1000), p(3500, 1200),
  p(3880, 1200), p(4350, 1200)
];
const pressHall = {
  id: "factory-5",
  title: TEXT["factory-5"].title,
  brief: TEXT["factory-5"].brief,
  story: [
    TEXT["factory-5"]["story[0]"],
    TEXT["factory-5"]["story[1]"]
  ],
  storyAfter: TEXT["factory-5"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["factory-5"]["star3.label"] },
  map: factoryMap({
    id: "factory-5", label: TEXT["factory-5"]["map.label"], width: 4600, height: 2400, seed: 347,
    roads: [{ width: 150, path: tractorRoute }, { width: 110, path: [p(1900, 1200), p(2100, 1800), p(3300, 1800), p(3500, 1200)] }],
    slag: [{ width: 110, path: [p(1500, 450), p(2500, 520), p(3700, 450)], bridges: [] }],
    conveyors: [
      { x: 2000, y: 1100, w: 96, h: 600, dir: "s" },
      { x: 3300, y: 800, w: 96, h: 500, dir: "n" }
    ],
    presses: [
      // group: "road" — их останавливают пульты на севере (P1, доп. задание «Взорвать 2 пульта прессов»)
      { x: 2420, y: 900, w: 110, h: 200, period: 4.4, offset: 0, group: "road" },
      { x: 2640, y: 900, w: 110, h: 200, period: 4.4, offset: 1.5, group: "road" },
      { x: 2860, y: 900, w: 110, h: 200, period: 4.4, offset: 3, group: "road" },
      { x: 2600, y: 1720, w: 160, h: 160, period: 5, offset: 1 }
    ],
    gates: [
      { id: "hall", x: 1480, y: 1080, w: 40, h: 240, on: "console:hall", text: TEXT["factory-5"]["map.gates.hall.text"] },
      { id: "core", x: 3980, y: 1080, w: 40, h: 240, on: "console:core", text: TEXT["factory-5"]["map.gates.core.text"] },
      // Ангары охраны ядра (P2): ворота к дороге поднимаются вместе с последними воротами
      { id: "hangarN", x: 4180, y: 870, w: 240, h: 30, on: "console:core" },
      { id: "hangarS", x: 4180, y: 1500, w: 240, h: 30, on: "console:core" }
    ],
    // Стена ядра на востоке с гермоворотами (P3)
    hermetic: { x: 4450, y: 1040, w: 150, h: 320 },
    walls: [
      // Стены цеха прессов с воротами на западе и востоке
      { x: 1480, y: 0, w: 40, h: 1080 }, { x: 1480, y: 1320, w: 40, h: 1080 },
      { x: 3980, y: 0, w: 40, h: 1080 }, { x: 3980, y: 1320, w: 40, h: 1080 },
      // Стена ядра (P3)
      { x: 4450, y: 0, w: 150, h: 1040 }, { x: 4450, y: 1040, w: 150, h: 320 }, { x: 4450, y: 1360, w: 150, h: 1040 },
      // Ангары охраны (P2): три стены, четвёртая — ворота к дороге
      { x: 4150, y: 400, w: 30, h: 500 }, { x: 4150, y: 400, w: 300, h: 30 }, { x: 4420, y: 430, w: 30, h: 470 },
      { x: 4150, y: 1500, w: 30, h: 500 }, { x: 4150, y: 1970, w: 300, h: 30 }, { x: 4420, y: 1500, w: 30, h: 470 }
    ],
    houses: [
      { x: 500, y: 300, w: 500, h: 300 }, { x: 500, y: 1600, w: 500, h: 400 }, { x: 1660, y: 1400, w: 220, h: 220 },
      { x: 2300, y: 1250, w: 800, h: 320 }, { x: 3500, y: 1450, w: 300, h: 250 }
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
    type: "escort", route: tractorRoute, truck: { health: 60, speed: 66, label: TEXT["factory-5"]["objective.truck.label"] }, nearDistance: 340,
    // Едет сам до ворот; ворота открывают рычагами (js/frames.js, TRUCK_FRAMES.gates): stop — точка маршрута перед воротами
    frame: "gates", consoles: [
      { x: 1290, y: 1880, stop: 2, event: "console:hall", name: TEXT["factory-5"]["console.hall"] },
      { x: 3800, y: 1930, stop: 8, event: "console:core", name: TEXT["factory-5"]["console.core"] }
    ],
    victory: TEXT["factory-5"]["objective.victory"], lost: TEXT["factory-5"]["objective.lost"]
  },
  messages: [
    { at: 0.6, text: TEXT["factory-5"]["messages[0].text"] },
    { at: 4, from: CAST.kronverk, text: TEXT["factory-5"]["messages[1].text"] },
    { at: 16, from: CAST.gaika, text: TEXT["factory-5"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1100, 1100, "guard", 380), more("scout", 1200, 1350, "guard", 380), e("turret", 1400, 950)] },
    { on: "route:1", text: TEXT["factory-5"]["waves[1].text"], enemies: [more("trooper", 1350, 300, "siege"), e("shotgun", 1350, 2100, "siege")] },
    { on: "console:hall", enemies: [
      e("heavy", 2200, 1100, "guard", 420), more("torcher", 2100, 1900, "guard", 380), e("trooper", 3200, 1000, "guard", 420),
      e("mortar", 3300, 1950, "guard", 420)
    ] },
    { on: "route:3", from: CAST.kronverk, text: TEXT["factory-5"]["waves[3].text"], enemies: [
      e("trooper", 3700, 300, "siege"), more("scout", 3700, 2100, "siege")
    ] },
    { on: "route:5", from: CAST.gaika, text: TEXT["factory-5"]["waves[4].text"], enemies: [
      e("gunner", 3800, 1000, "siege"), e("repairer", 3900, 1200, "siege")
    ] },
    { on: "route:7", text: TEXT["factory-5"]["waves[5].text"], enemies: [e("drone", 3000, 200), e("drone", 3300, 2200), more("drone", 2600, 200)] },
    // P2: охрана ядра ждёт в ангарах и выезжает, когда поднимаются ворота
    { on: "console:core", from: CAST.bor, text: TEXT["factory-5"]["waves[6].text"], enemies: [
      e("turret", 4250, 1000), e("turret", 4250, 1400), e("heavy", 4290, 650, "siege"), e("rammer", 4290, 520, "siege"),
      more("trooper", 4290, 1750, "siege")
    ] },
    { at: 9, from: CAST.gaika, text: TEXT["factory-5"]["console.first"], enemies: [] },
    { on: "route:6", unless: "console:core", from: CAST.gaika, text: TEXT["factory-5"]["console.next"], enemies: [] },
    // P1: пульты взорваны — прессы на дороге встали
    { on: "pressesOff", from: CAST.kronverk, text: TEXT["factory-5"]["pressesOff.text"], enemies: [], fx: [{ pressesOff: "road" }] }
  ],
  // P3: победа — Кронверк вставляет перфокарту, гермоворота ядра открываются
  victoryFx: { delay: 6.5, from: CAST.kronverk, text: TEXT["factory-5"]["victory.text"], fx: [{ hermetic: true }, { look: { x: 4400, y: 1200, r: 280, time: 6 } }] }
};

// 6. Горн: миссия из шести сцен (gornHall.scenes, ниже). Здесь — зал ядра для первой сцены: «Горн» спит в центре,
// четыре ленты, прессы по краям, охрана у входа. Сам бой — через три консоли в следующих сценах.
const gornMouths = [p(380, 530), p(3220, 530), p(380, 1550), p(3220, 1550)];
const gornHall = {
  id: "factory-6",
  title: TEXT.cast.gorn,
  brief: TEXT["factory-6"].brief,
  story: [
    TEXT["factory-6"]["story[0]"],
    TEXT["factory-6"]["story[1]"]
  ],
  storyAfter: TEXT["factory-6"].storyAfter,
  lives: 4,
  boss: true,
  finale: true, // после победы — финальный экран кампании (ui.js, showFinale)
  noMinimap: true, // во всех сценах финала мини-карты нет (render.js)
  star3: { type: "time", value: 1020 }, fullFight: { star3: { type: "time", value: 1200 } }, // все шесть сцен финала (сцены — ниже, gornHall.scenes)
  map: factoryMap({
    id: "factory-6", label: TEXT["factory-6"]["map.label"], width: 3600, height: 3000, seed: 353,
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
      { x: 900, y: 880, w: 60, h: 90 }, { x: 2640, y: 880, w: 60, h: 90 }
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
  objective: { type: "approach", victory: TEXT["factory-6"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["factory-6"]["messages[0].text"] },
    { at: 5, from: CAST.gaika, text: TEXT["factory-6"]["messages[1].text"] },
    { at: 14, from: CAST.bor, text: TEXT["factory-6"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [
      e("trooper", 1600, 2450, "guard", 380), e("shotgun", 2000, 2400, "guard", 340), e("turret", 1560, 2280), e("turret", 2040, 2280),
      e("repairer", 1800, 2300, "guard", 300)
    ] }
  ]
};

// --- Мир 4: Рождество ---
// Ночь перед Рождеством в горном городке Звонец — на дороге к заводу. «Кронверк» погасил огни и растащил
// подарки. Всё как в «Зиме» (снег, лёд, сугробы), но ночью: видно то, что освещено — фары отряда, фонари
// вдоль дорог, окна домов, гирлянды и ёлки. Враги тоже видят недалеко (NIGHT_SIGHT в ai.js).
// Новое: снеговики-турели, цель «собрать подарки» (gather), босс — бронесани «Бубенчик» на кольце.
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
    map.rivers.some((river) => pathWithin(x, y, river.path, river.width / 2 + 10));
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
  // darkTown — город погашен (S1, «Сочельник»): фонари, окна и гирлянды загораются по действию волны lights
  if (spec.darkTown) map.darkTown = true;
  return map;
}

// Кольцо пути «Бубенчика»: замкнутый эллипс из точек.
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
  title: TEXT["xmas-1"].title,
  brief: TEXT["xmas-1"].brief,
  story: [
    TEXT["xmas-1"]["story[0]"],
    TEXT["xmas-1"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 340 }, fullFight: { star3: { type: "time", value: 450 } },
  map: festiveMap({
    id: "xmas-1", label: TEXT["xmas-1"]["map.label"], width: 4200, height: 2400, seed: 307, density: 0.4, darkTown: true,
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
  // Рубильники в трёх кварталах, потом ёлка (js/frames.js, operationGoal)
  objective: {
    type: "operation", victory: TEXT["xmas-1"]["op.victory"], steps: [
      { touch: [
        { x: 760, y: 1110, event: "lamp:1", name: TEXT["xmas-1"]["op.lamps.name"] },
        { x: 2300, y: 1160, event: "lamp:2", name: TEXT["xmas-1"]["op.lamps.name"] },
        { x: 3070, y: 1400, event: "lamp:3", name: TEXT["xmas-1"]["op.lamps.name"] }
      ], time: 2.5, guard: 300, label: TEXT["xmas-1"]["op.lamps"], next: TEXT["xmas-1"]["op.lamps.next"], done: TEXT["xmas-1"]["op.lamps.done"] },
      { touch: [{ x: 3300, y: 1200, r: 190, name: TEXT["xmas-1"]["op.tree.name"] }], time: 12, guard: 300, label: TEXT["xmas-1"]["op.tree"] }
    ]
  },
  // S2: победа — Тихон зажигает ёлку, и огни расходятся от площади по всему Звонцу, гирлянды тоже
  victoryFx: { delay: 6, from: CAST.tikhon, text: TEXT["xmas-1"]["victory.text"], fx: [{ lightTree: true }, { lights: { x: 3300, y: 1200, garlands: true } }] },
  messages: [
    { at: 0.6, text: TEXT["xmas-1"]["messages[0].text"] },
    { at: 5, from: CAST.tikhon, text: TEXT["xmas-1"]["messages[1].text"] },
    { at: 18, from: CAST.gaika, text: TEXT["xmas-1"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [more("scout", 900, 1150, "guard", 420), e("trooper", 950, 1300, "guard", 420), e("snowman", 1000, 1020)] },
    { zone: { x: 1000, y: 1220, r: 240 }, from: CAST.tikhon, text: TEXT["xmas-1"]["waves[1].text"], enemies: [e("drone", 1100, 300), more("drone", 1300, 350)] },
    { at: 0, enemies: [
      e("trooper", 1800, 1180, "guard", 420), more("shotgun", 2100, 1120, "guard", 300), e("snowman", 2200, 1450), e("torcher", 2400, 1250, "guard", 360),
      e("tesla", 2550, 1180, "guard", 420)
    ] },
    { zone: { x: 1550, y: 1200, r: 240 }, checkpoint: p(1300, 1220), from: CAST.bor, text: TEXT["xmas-1"]["waves[3].text"], enemies: [] },
    { at: 0, enemies: [
      e("snowman", 3000, 1200), e("snowman", 3600, 1200), e("heavy", 3300, 950, "guard", 420), e("mortar", 3300, 520, "guard", 420),
      more("trooper", 3500, 1320, "guard", 420), e("sniperIce", 3750, 1000, "guard", 620)
    ] },
    { zone: { x: 2800, y: 1200, r: 240 }, checkpoint: p(2500, 1200), from: CAST.tikhon, text: TEXT["xmas-1"]["waves[5].text"], enemies: [] },
    { on: "step:1", delay: 2, from: CAST.bor, text: TEXT["xmas-1"]["waves[6].text"], enemies: [
      e("heavy", 4100, 1100, "hunt"), more("scout", 4100, 1300, "hunt"), e("drone", 4100, 400), more("drone", 4100, 2000)
    ] },
    // S1: рубильник включён — в квартале загораются фонари и окна (волной от точки)
    { on: "lamp:1", delay: 0.6, from: CAST.tikhon, text: TEXT["xmas-1"]["outskirts.text"], enemies: [], fx: [{ lights: { x: 700, y: 1000, r: 750 } }] },
    { on: "lamp:2", delay: 0.6, from: CAST.tikhon, text: TEXT["xmas-1"]["street.text"], enemies: [], fx: [{ lights: { x: 2150, y: 1200, r: 750 } }] },
    { on: "lamp:3", delay: 0.6, from: CAST.tikhon, text: TEXT["xmas-1"]["square.text"], enemies: [], fx: [{ lights: { x: 3300, y: 1200, r: 800 } }] }
  ]
};

// 2. Ярмарка: отбить от большой ёлки на площади все раунды атаки. Враги идут по четырём улицам.
const fair = {
  id: "xmas-2",
  title: TEXT["xmas-2"].title,
  brief: TEXT["xmas-2"].brief,
  story: [
    TEXT["xmas-2"]["story[0]"],
    TEXT["xmas-2"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-2"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["xmas-2"]["star3.label"] },
  map: festiveMap({
    id: "xmas-2", label: TEXT["xmas-2"]["map.label"], width: 3400, height: 2800, seed: 311, density: 0.42,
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
    // Ларьки с фейерверками (UPDATE.md, Y1): по паре у каждой улицы — север, юг, запад, восток
    fireworks: [p(1785, 760), p(1785, 812), p(1628, 2000), p(1628, 2052), p(1040, 1318), p(1094, 1318), p(2380, 1318), p(2434, 1318)],
    // Карусель (Y3) — на площади юго-западнее ёлки, видна со старта
    carousels: [p(1520, 1720)],
    pickups: [p(1700, 900), p(1700, 1900), p(1100, 1400), p(2300, 1400)]
  }),
  start: p(1700, 1650),
  respawn: [p(1700, 1650)],
  allies: [{ x: 1580, y: 1560, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: {
    // Раунды (js/frames.js, roundsGoal): волны раунда N — on: "round:N", round: N; между ними передышка и подарки
    type: "rounds", rounds: 5, inFull: { rounds: 7 }, first: 8, rest: 12, limit: 70, mend: 8,
    gifts: [p(1560, 1480), p(1840, 1480), p(1700, 1560)],
    victory: TEXT["xmas-2"]["objective.victory"], lost: TEXT["xmas-2"]["objective.lost"],
    depot: { x: 1700, y: 1400, w: 100, h: 100, health: 60, label: TEXT["xmas-2"]["objective.depot.label"], style: "xmasTree" }
  },
  // Победа (Y3): ёлка зажигается, над площадью салют — враги стоят и смотрят; итоги — через 5 с
  victoryFx: { delay: 5, fx: [{ lightTree: true }, { fireworks: { x: 1700, y: 1400, r: 380, time: 6, stun: true } }] },
  messages: [
    { at: 0.6, text: TEXT["xmas-2"]["messages[0].text"] },
    { at: 5, from: CAST.tikhon, text: TEXT["xmas-2"]["messages[1].text"] },
    { at: 16, from: CAST.tikhon, text: TEXT["xmas-2"]["messages[2].text"] },
    { at: 30, from: CAST.gaika, text: TEXT["xmas-2"]["messages[5].text"] },
    { at: 40, from: CAST.gaika, text: TEXT["xmas-2"]["messages[3].text"] }
  ],
  waves: [
    { on: "round:1", round: 1, from: CAST.tikhon, text: TEXT["xmas-2"]["waves[0].text"], enemies: [
      e("scout", 1700, 150, "siege"), e("trooper", 1650, 260, "siege"), e("trooper", 3250, 1350, "siege"), more("scout", 3150, 1420, "siege")
    ] },
    { on: "round:2", round: 2, enemies: [
      e("trooper", 3250, 1350, "siege"), e("torcher", 3150, 1420, "siege"), e("trooper", 150, 1450, "siege"), e("ricochet", 250, 1380, "siege"),
      more("shotgun", 1700, 2650, "siege")
    ] },
    { on: "round:3", round: 3, from: CAST.gaika, text: TEXT["xmas-2"]["waves[4].text"], enemies: [
      e("drone", 300, 300), e("drone", 3100, 300), more("drone", 3100, 2500), e("shotgun", 1700, 2650, "siege"), e("scout", 1760, 2550, "siege"),
      e("trooper", 1650, 260, "siege")
    ] },
    { on: "round:4", round: 4, from: CAST.bor, text: TEXT["xmas-2"]["waves[5].text"], enemies: [
      e("heavy", 1700, 100, "siege"), e("heavy", 1700, 2700, "siege"), e("trooper", 3250, 1350, "siege"), more("torcher", 150, 1450, "siege")
    ] },
    { on: "round:5", round: 5, from: CAST.tikhon, text: TEXT["xmas-2"]["waves[6].text"], enemies: [
      e("mortar", 1250, 600, "siege"), e("mortar", 2200, 2250, "siege"), e("heavy", 1700, 150, "siege"), e("ricochet", 150, 1450, "siege"),
      e("torcher", 3250, 1400, "siege"), e("trooper", 1700, 2650, "siege")
    ] },
    { on: "round:6", round: 6, full: true, enemies: [
      e("drone", 300, 300), e("drone", 3100, 300), e("drone", 3100, 2500), e("tesla", 3250, 1350, "siege"), e("shotgun", 150, 1450, "siege"),
      e("trooper", 1650, 260, "siege"), e("trooper", 1760, 2550, "siege")
    ] },
    { on: "round:7", round: 7, full: true, enemies: [
      e("heavy", 1700, 100, "siege"), e("heavy", 1700, 2700, "siege"), e("ricochet", 150, 1450, "siege"), e("ricochet", 3250, 1350, "siege"),
      e("mortar", 1250, 600, "siege"), e("torcher", 250, 1380, "siege"), e("scout", 3150, 1420, "siege")
    ] },
    { on: "round:last", delay: 4, from: CAST.bor, text: TEXT["xmas-2"]["messages[4].text"], enemies: [] },
    // Фейерверк-передышка (UPDATE.md, Y2): после каждого раунда — салют над площадью; недобитые враги стоят и смотрят
    { on: "rest:1", from: CAST.tikhon, text: TEXT["xmas-2"]["waves[7].text"], enemies: [], fx: [{ fireworks: { x: 1700, y: 1400, r: 280, time: 8, stun: true } }] },
    ...[2, 3, 4, 5, 6].map((n) => ({ on: "rest:" + n, enemies: [], fx: [{ fireworks: { x: 1700, y: 1400, r: 280, time: 6, stun: true } }] }))
  ]
};

// 3. Украденные подарки: собрать 8 мешков по дворам города. Каждый мешок — тревога у «Кронверка».
const stolenGifts = {
  id: "xmas-3",
  title: TEXT["xmas-3"].title,
  brief: TEXT["xmas-3"].brief,
  story: [
    TEXT["xmas-3"]["story[0]"],
    TEXT["xmas-3"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-3"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 480 } },
  map: festiveMap({
    id: "xmas-3", label: TEXT["xmas-3"]["map.label"], width: 4000, height: 3000, seed: 317, density: 0.36,
    clear: [
      { x: 2000, y: 2800, r: 240 }, { x: 2000, y: 1500, r: 320 }, { x: 3400, y: 400, r: 220 }, { x: 300, y: 300, r: 220 }, { x: 3700, y: 2750, r: 220 },
      { x: 1560, y: 2200, r: 200 }
    ],
    // Детская горка во дворе (L4): вниз по ней танк едет быстрее (terrain.js, slideFactor)
    slides: [{ from: p(1730, 2165), to: p(1420, 2215), width: 96 }],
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
    type: "gather", label: TEXT["xmas-3"]["objective.label"], item: "giftSack", victory: TEXT["xmas-3"]["objective.victory"],
    // Мешки с full — только в полном бою
    items: [
      p(600, 700), { ...p(1350, 1250), full: true }, p(3000, 700), p(3550, 1250), p(600, 2300), p(1350, 2250), { ...p(3100, 1900), full: true }, p(3500, 2600)
    ],
    // В этом мешке кот (L4): мешок иногда пищит и подпрыгивает, а когда его берут — кот выскакивает и удирает
    catItem: 4, inFull: { catItem: 5 }
  },
  messages: [
    { at: 0.6, text: TEXT["xmas-3"]["messages[0].text"] },
    { at: 5, from: CAST.tikhon, text: TEXT["xmas-3"]["messages[1].text"] },
    { at: 20, from: CAST.gaika, text: TEXT["xmas-3"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [
      e("trooper", 700, 800, "guard", 400), e("snowman", 1450, 1150), e("trooper", 3100, 700, "guard", 400), e("shotgun", 3450, 1300, "guard", 320),
      more("scout", 700, 2250, "guard", 400), e("snowman", 1250, 2150), e("tesla", 3050, 1950, "guard", 420), e("heavy", 3450, 2550, "guard", 420),
      more("snowman", 2900, 1650), more("trooper", 1250, 1500, "guard", 420)
    ] },
    { on: "gift:2", from: CAST.gaika, text: TEXT["xmas-3"]["waves[1].text"], enemies: [e("scout", 2000, 150, "hunt"), e("torcher", 1950, 250, "hunt")] },
    { on: "gift:4", text: TEXT["xmas-3"]["waves[2].text"], enemies: [e("drone", 300, 300), e("drone", 3700, 300), more("drone", 3700, 2700)] },
    { on: "gift:5", from: CAST.bor, text: TEXT["xmas-3"]["waves[3].text"], enemies: [e("heavy", 3900, 1500, "hunt"), e("trooper", 3850, 1400, "hunt")] },
    { on: "gift:7", full: true, from: CAST.tikhon, text: TEXT["xmas-3"]["waves[4].text"], enemies: [
      e("heavy", 100, 1500, "hunt"), e("ricochet", 150, 1400, "hunt"), e("mortar", 2000, 300, "guard", 600), e("drone", 2000, 100)
    ] },
    { at: 50, every: 60, limit: 3, inFull: { every: 50, limit: 4 }, text: TEXT["xmas-3"]["waves[5].text"], enemies: [e("drone", 2000, 100), e("drone", 3900, 1500)] },
    // Горка (L4): Тихон подсказывает, когда отряд рядом с ней
    { zone: { x: 1650, y: 2180, r: 220 }, from: CAST.tikhon, text: TEXT["xmas-3"]["slide.text"], enemies: [] }
  ]
};

// 4. Санный путь: сани с подарками через ночной лес к хутору Ольховка. Фонари — по всей дороге.
const sleighRoute = [p(200, 1300), p(800, 1250), p(1300, 1000), p(1900, 950), p(2400, 1250), p(2900, 1500), p(3400, 1400), p(3900, 1250), p(4250, 1200)];
const sleighPath = {
  id: "xmas-4",
  title: TEXT["xmas-4"].title,
  brief: TEXT["xmas-4"].brief,
  story: [
    TEXT["xmas-4"]["story[0]"],
    TEXT["xmas-4"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-4"].storyAfter,
  lives: 4,
  star3: { type: "health", value: 0.5, label: TEXT["xmas-4"]["star3.label"] },
  // sleighs: сани вместо грузовика (C1, render.js → drawSleigh) — с полозьями, следом и бубенчиком
  map: Object.assign(festiveMap({
    id: "xmas-4", label: TEXT["xmas-4"]["map.label"], width: 4400, height: 2600, seed: 331, density: 0.5,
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
  }), { sleighs: true }),
  start: p(330, 1350),
  respawn: [p(330, 1350)],
  allies: [{ x: 420, y: 1450, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  objective: { type: "escort", route: sleighRoute, truck: { health: 60, speed: 72, label: TEXT["xmas-4"]["objective.truck.label"] }, nearDistance: 340,
    // Сани не ждут отряд, а от попаданий с них падают мешки (js/frames.js, TRUCK_FRAMES.sacks)
    frame: "sacks", sacks: { every: 6, life: 30, heal: 4 }, victory: TEXT["xmas-4"]["objective.victory"], lost: TEXT["xmas-4"]["objective.lost"] },
  // Сани в Ольховке (C4): ёлка хутора зажигается, над хутором салют; итоги — через 4 с
  victoryFx: { delay: 4, fx: [{ lightTree: true }, { fireworks: { x: 4100, y: 1350, r: 360, time: 4.5 } }] },
  messages: [
    { at: 0.6, text: TEXT["xmas-4"]["messages[0].text"] },
    { at: 4.5, from: CAST.tikhon, text: TEXT["xmas-4"]["messages[1].text"] },
    { at: 16, from: CAST.gaika, text: TEXT["xmas-4"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 900, 1150, "guard", 420), e("snowman", 1050, 1400)] },
    { on: "route:2", text: TEXT["xmas-4"]["waves[1].text"], enemies: [e("shotgun", 1350, 800, "siege"), more("scout", 1500, 1200, "siege"), e("mortar", 1200, 600, "guard", 500)] },
    // Олени (UPDATE.md, C2): перед речкой стадо перебегает дорогу, сани 3 с стоят — передышка вместо дронов.
    // Чтобы путь не стал дольше (C5), сани едут чуть быстрее, чем на «Ледяном озере»: 72 вместо 68
    { on: "route:3", from: CAST.tikhon, text: TEXT["xmas-4"]["waves[2].text"], enemies: [],
      fx: [{ deer: { from: p(1985, 640), to: p(2075, 1420), count: 5, time: 3.6 } }, { hold: { time: 3, chip: TEXT["xmas-4"]["hold.deer"] } }] },
    { on: "sack", from: CAST.tikhon, text: TEXT["xmas-4"]["sack.text"], enemies: [] },
    // Лёд на речке (C3): сани выехали на лёд — хруст, скользят до берега; Гайка подгоняет
    { on: "ice", from: CAST.gaika, text: TEXT["xmas-4"]["ice.text"], enemies: [] },
    { on: "route:4", from: CAST.gaika, text: TEXT["xmas-4"]["waves[3].text"], enemies: [e("sniperIce", 2600, 900, "guard", 650), e("torcher", 2500, 1700, "siege"), more("trooper", 2700, 1650, "siege")] },
    { on: "route:5", from: CAST.bor, text: TEXT["xmas-4"]["waves[4].text"], enemies: [
      e("mortar", 3000, 2100, "guard", 500), e("heavy", 3200, 1550, "siege"), e("snowman", 3150, 1250)
    ] },
    // Снеговики-турели (C4) вместо дронов: вылезают из снега у дороги перед санями
    { on: "route:6", from: CAST.bor, text: TEXT["xmas-4"]["waves[5].text"], enemies: [{ ...e("snowman", 3650, 1230), emerge: true }, { ...e("snowman", 3560, 1460), emerge: true }],
      fx: [{ snowPuff: [p(3650, 1230), p(3560, 1460)] }] },
    // Заслон у хутора, а через 4 с дети Ольховки пускают салют — враги у хутора загляделись (C4)
    { on: "route:7", delay: 4, from: CAST.gaika, text: TEXT["xmas-4"]["salute.text"], enemies: [],
      fx: [{ fireworks: { x: 4150, y: 1150, r: 320, time: 5, stun: true, stunRadius: 650 } }] },
    { on: "route:7", from: CAST.tikhon, text: TEXT["xmas-4"]["waves[6].text"], enemies: [
      e("heavy", 4050, 1200, "siege"), e("tesla", 4150, 1100, "siege"), e("mortar", 4250, 800, "guard", 450), more("scout", 3900, 1900, "hunt")
    ] }
  ]
};

// 5. Звёзды на холмах: донести огонь от костра до трёх сигнальных звёзд (A, B, C).
const hillStars = {
  id: "xmas-5",
  title: TEXT["xmas-5"].title,
  brief: TEXT["xmas-5"].brief,
  story: [
    TEXT["xmas-5"]["story[0]"],
    TEXT["xmas-5"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-5"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 340 }, fullFight: { star3: { type: "time", value: 450 } },
  // torch: очаг у старта — от него берут огонь для звёзд (render.js рисует огонь и звёзды вместо знамени и точек)
  map: Object.assign(festiveMap({
    id: "xmas-5", label: TEXT["xmas-5"]["map.label"], width: 3800, height: 3000, seed: 337, density: 0.46,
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
  }), { torch: p(1900, 2690) }),
  start: p(1900, 2850),
  respawn: [p(1900, 2850)],
  allies: [
    { x: 1800, y: 2900, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon },
    { x: 2000, y: 2900, hull: "heavy", weapon: "mortar", module: "shield", name: CAST.ezh }
  ],
  // Донести огонь до трёх звёзд, пока он не погас (js/frames.js, torchGoal)
  objective: { type: "torch", hearth: p(1900, 2690), burn: 35, inFull: { burn: 28 }, time: 5, victory: TEXT["xmas-5"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["xmas-5"]["messages[0].text"] },
    { at: 5, from: CAST.tikhon, text: TEXT["xmas-5"]["messages[1].text"] },
    { at: 30, from: CAST.ezh, text: TEXT["xmas-5"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [e("trooper", 1850, 2250, "points"), e("snowman", 2050, 2150), more("scout", 1950, 2400, "points")] },
    { at: 0, enemies: [e("snowman", 700, 950), e("snowman", 950, 700), e("heavy", 800, 800, "points"), more("trooper", 900, 900, "points")] },
    { at: 0, enemies: [e("snowman", 2850, 700), e("snowman", 3150, 950), e("tesla", 3000, 800, "points"), more("shotgun", 2950, 900, "points")] },
    // Огонь у старта: светит в темноте
    { at: 0, enemies: [], fx: [{ fire: { x: 1900, y: 2690, r: 24 } }] },
    { on: "torch", from: CAST.tikhon, text: TEXT["xmas-5"]["torch.text"], enemies: [] },
    { on: "star:1", delay: 1, from: CAST.tikhon, text: TEXT["xmas-5"]["star1.text"], enemies: [] },
    { at: 45, every: 40, limit: 5, enemies: [e("trooper", 1900, 100, "points"), e("scout", 1950, 200, "points")] },
    { at: 70, every: 50, limit: 3, text: TEXT["xmas-5"]["waves[4].text"], enemies: [e("drone", 100, 100), e("drone", 3700, 100)] },
    { at: 100, every: 60, limit: 2, from: CAST.bor, text: TEXT["xmas-5"]["waves[5].text"], enemies: [e("heavy", 1900, 100, "points"), e("mortar", 1800, 300, "points")] }
  ]
};

// 6. «Бубенчик»: бронесани-паровоз гремит по кольцу вокруг ёлки на площади.
const bellTrack = ringTrack(1700, 1250, 820, 500);
const bellSquare = {
  id: "xmas-6", label: TEXT["xmas-6"]["map.label"], width: 3400, height: 2800, seed: 347, density: 0.34,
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
  pickups: [p(600, 1600), p(2800, 1600), p(1700, 2100), p(1700, 540)]
};
const bubenets = {
  id: "xmas-6",
  title: TEXT["xmas-6"].title,
  brief: TEXT["xmas-6"].brief,
  story: [
    TEXT["xmas-6"]["story[0]"],
    TEXT["xmas-6"]["story[1]"]
  ],
  storyAfter: TEXT["xmas-6"].storyAfter,
  lives: 3,
  boss: true,
  star3: { type: "time", value: 660 }, fullFight: { star3: { type: "time", value: 720 } }, // все четыре сцены финала: площадь, перевал, депо, котёл
  map: festiveMap(bellSquare),
  start: p(1700, 2550),
  respawn: [p(1700, 2550)],
  allies: [{ x: 1580, y: 2600, hull: "medium", weapon: "torch", module: "dash", name: CAST.tikhon }],
  // Миссия из четырёх сцен (bubenets.scenes ниже); у самой миссии — только охрана площади, её берёт первая сцена
  objective: { type: "bellDepart" },
  waves: [
    { at: 0, enemies: [e("trooper", 1600, 2150, "guard", 400), e("scout", 1800, 2100, "guard", 400), e("snowman", 1500, 1950)] }
  ]
};

// Финал «Рождества» (IDEAS.md, этапы R1–R8): «Бубенчик» — миссия из четырёх сцен, как финал «Завода»; старого боя на
// кольце больше нет. Сцена 1 «Площадь»: мирный «Бубенчик» катается по кольцу вокруг ёлки (calm: вагоны только водят
// пушками), охрана у въезда. Подъехал к ёлке — «Маршрут изменён», сани разгоняются, уходят с кольца на север,
// сносят ворота площади и скрываются в горах (цель bellDepart, campaign.js). Мини-карты нет.
const BELL_EXIT_AT = 55; // вершина кольца bellTrack, где съезд в горы (северо-восток)
const bellExit = [p(2285, 700), p(2300, 520), p(2300, 0), p(2300, -900)];
const bellGate = { id: "plaza-gate", x: 2210, y: 380, w: 180, h: 34, on: "plaza:gate" };
// Перевал (сцена 2): маленькая карта вида сбоку — мир едет навстречу саням (js/pass.js), фон и рельсы рисует
// js/render-pass.js по game.pass.dist. floorY — верх нашего рельса (под ним — насыпь), farY — рельс соседней колеи.
const PASS_FLOOR = 790;
const bellPassMap = winterMap({
  id: "xmas-6-pass", label: TEXT["xmas-6"]["pass.label"], width: 2600, height: 900, seed: 353, density: 0,
  walls: [{ x: 0, y: PASS_FLOOR, w: 2600, h: 110, kind: "passBed" }]
});
// Маршрут (ед. пути от старта; при 300 ед./с — ≈ секунды × 300): туннель, лавина, мост над пропастью, после
// depotAfter — депо (как только «Бубенчик» без вагонов)
Object.assign(bellPassMap, {
  side: true, viewHeight: 700,
  pass: {
    floorY: PASS_FLOOR, farY: 560,
    route: { tunnels: [{ from: 7200, to: 10200 }], avalanche: 11500, chasm: { from: 19500, to: 20300 }, depotAfter: 21500 }
  }
});
// Депо (сцена 3, js/depot.js): вид сверху, бетонный пол, рельсы и поворотный круг рисует js/render-depot.js по
// map.depot. С круга: север — в горы, юг и запад — в мастерские, восток — главный путь кольцом через 4 стрелки
// (у каждой «в сторону» — ворота в горы), в конце — тупик с упором. Рычаги — площадки pad.
const DEPOT_W = 3200;
const DEPOT_H = 2500;
const DEPOT_C = p(1600, 1250);
const depotLayout = {
  turntable: { center: DEPOT_C, radius: 170, pad: { x: 1370, y: 1490, r: 70 } },
  exits: [
    { end: "mountain", path: [p(1600, 560), p(1600, 70)] },
    { main: true },
    { end: "shop", path: [p(1600, 1700)] },
    { end: "shop", path: [p(1150, 1250)] }
  ],
  switches: [
    { x: 2250, y: 1250, before: [], side: [p(2700, 1250), p(3130, 1250)], pad: { x: 2110, y: 1110, r: 70 } },
    { x: 2250, y: 1950, before: [], side: [p(2250, 2250), p(2250, 2430)], pad: { x: 2110, y: 1810, r: 70 } },
    { x: 900, y: 1950, before: [], side: [p(500, 1950), p(70, 1950)], pad: { x: 1040, y: 1810, r: 70 } },
    { x: 900, y: 800, before: [], side: [p(900, 400), p(900, 70)], pad: { x: 1040, y: 940, r: 70 } }
  ],
  deadEnd: { path: [p(1350, 800)] },
  // Боковые ворота, откуда нападают (только картинка)
  sideGates: [p(60, 560), p(3140, 560), p(3140, 2250)],
  // Колокольня депо: на ней Тихон, от неё расходится золотая волна «Колокольного звона» (стена kind "belfry" ниже)
  belfry: p(2350, 330)
};
const bellDepotMap = factoryMap({
  id: "xmas-6-depot", label: TEXT["xmas-6"]["depot.label"], width: DEPOT_W, height: DEPOT_H, seed: 359,
  walls: [
    { x: 0, y: 0, w: DEPOT_W, h: 60 }, { x: 0, y: DEPOT_H - 60, w: DEPOT_W, h: 60 },
    { x: 0, y: 0, w: 60, h: DEPOT_H }, { x: DEPOT_W - 60, y: 0, w: 60, h: DEPOT_H },
    { kind: "belfry", x: 2280, y: 260, w: 140, h: 140 }
  ],
  covers: [
    { x: 1880, y: 580, w: 60, h: 24 }, { x: 2560, y: 700, w: 24, h: 60 }, { x: 2600, y: 1600, w: 60, h: 24 },
    { x: 640, y: 1380, w: 24, h: 60 }, { x: 1300, y: 2150, w: 60, h: 24 }, { x: 1950, y: 2180, w: 60, h: 24 },
    { x: 400, y: 700, w: 60, h: 24 }, { x: 2900, y: 2000, w: 24, h: 60 }, { x: 1250, y: 560, w: 24, h: 60 }
  ],
  pickups: [p(400, 2200), p(2850, 300), p(1850, 1650)]
});
bellDepotMap.depot = depotLayout;
// Тупик депо (сцена 4, js/boiler.js): рельс с запада к разбитому упору, над паровозом пролом в крыше (снег, лунный
// свет), трое ворот, откуда по гудку выкатываются снеговики; гирлянды по стенам гаснут по одной — порядок в списке
// перемешан, чтобы гасли вразброс (render-boiler.js)
const BOILER_W = 2600;
const BOILER_H = 1800;
const boilerLayout = {
  rail: { y: 900, x1: 60, x2: 2160 }, buffer: p(2160, 900), hole: { x: 1900, y: 880, r: 430 },
  gates: [{ x: 900, y: 90 }, { x: 900, y: 1710 }, { x: 2510, y: 400, vertical: true }],
  garlands: [
    { a: p(1500, 90), b: p(1900, 90) }, { a: p(300, 1710), b: p(700, 1710), sagY: -1 }, { a: p(2510, 1000), b: p(2510, 1400), sagX: -1, sagY: 0 },
    { a: p(1100, 90), b: p(1500, 90) }, { a: p(1900, 1710), b: p(2300, 1710), sagY: -1 }, { a: p(90, 300), b: p(90, 700), sagX: 1, sagY: 0 },
    { a: p(1100, 1710), b: p(1500, 1710), sagY: -1 }, { a: p(1900, 90), b: p(2300, 90) }, { a: p(90, 1100), b: p(90, 1500), sagX: 1, sagY: 0 },
    { a: p(300, 90), b: p(700, 90) }, { a: p(1500, 1710), b: p(1900, 1710), sagY: -1 }, { a: p(2510, 550), b: p(2510, 850), sagX: -1, sagY: 0 }
  ]
};
const bellBoilerMap = factoryMap({
  id: "xmas-6-boiler", label: TEXT["xmas-6"]["boiler.label"], width: BOILER_W, height: BOILER_H, seed: 367,
  walls: [
    { x: 0, y: 0, w: BOILER_W, h: 60 }, { x: 0, y: BOILER_H - 60, w: BOILER_W, h: 60 },
    { x: 0, y: 0, w: 60, h: BOILER_H }, { x: BOILER_W - 60, y: 0, w: 60, h: BOILER_H }
  ],
  covers: [
    { x: 700, y: 560, w: 60, h: 24 }, { x: 700, y: 1220, w: 60, h: 24 }, { x: 1200, y: 420, w: 24, h: 60 }, { x: 1200, y: 1320, w: 24, h: 60 },
    { x: 1550, y: 640, w: 60, h: 24 }, { x: 1550, y: 1140, w: 60, h: 24 }, { x: 400, y: 900, w: 24, h: 60 }
  ],
  pickups: [p(300, 300), p(300, 1500), p(1400, 900)]
});
bellBoilerMap.boiler = boilerLayout;
// Ночной лес (сцена 5, js/boiler.js): поляна за Звонцом, ели стеной по краям, посередине — Старшая ёлка (стена
// kind "elderTree": ствол не пропускает; рисует js/render-forest.js), котёл лежит у её корней. Сугробы по поляне
// (в них танк вязнет), лунный свет на поляне, ночь к краям кадра.
const FOREST_W = 2600;
const FOREST_H = 1800;
const FOREST_TREE = { x: 1300, y: 600, trunk: 180, r: 270 };
const forestLayout = {
  tree: FOREST_TREE,
  lights: 6, // огней, что гаснут по одной, пока котёл держится на последних силах (game.puzzle[0])
  moon: { x: 1300, y: 950, r: 950 },
  // Свечи вокруг ёлки (js/boiler.js candles): зажгли — светят и ослабляют броню котла
  candles: [p(940, 470), p(1660, 470), p(860, 820), p(1740, 820), p(1040, 1130), p(1560, 1130)],
  // Сугробы — из них лезут снеговики: кольцом вокруг котла (p(1300, 960)), чтобы прикрывать его
  drifts: [p(1060, 990), p(1540, 990), p(1150, 1210), p(1450, 1210), p(1090, 800), p(1510, 800)]
};
const bellForestMap = winterMap({
  id: "xmas-6-forest", label: TEXT["xmas-6"]["forest.label"], width: FOREST_W, height: FOREST_H, seed: 373, density: 0.85, spacing: 90,
  clear: [{ x: 1300, y: 950, r: 720 }, { x: 760, y: 1000, r: 480 }, { x: 1840, y: 1000, r: 480 }, { x: 1300, y: 1500, r: 360 }],
  walls: [{ kind: "elderTree", x: FOREST_TREE.x - FOREST_TREE.trunk / 2, y: FOREST_TREE.y - FOREST_TREE.trunk / 2, w: FOREST_TREE.trunk, h: FOREST_TREE.trunk }],
  // Сугробы у котла — небольшие, чтобы не вязнуть вокруг него
  drifts: forestLayout.drifts.map((spot) => ({ x: spot.x, y: spot.y, rx: 60, ry: 36 })),
  pickups: [p(700, 1450), p(1900, 1450)]
});
bellForestMap.forest = forestLayout;
{
  const plaza = festiveMap({
    ...bellSquare, id: "xmas-6-plaza",
    clear: [...bellSquare.clear, { x: 2300, y: 480, r: 230 }, { x: 2290, y: 760, r: 150 }],
    roads: [...bellSquare.roads, { width: 130, path: [bellTrack[BELL_EXIT_AT], ...bellExit.slice(0, 3)] }],
    walls: [{ kind: "gate", gateId: bellGate.id, x: bellGate.x, y: bellGate.y, w: bellGate.w, h: bellGate.h }]
  });
  plaza.gates = [bellGate];
  bubenets.noMinimap = true;
  const [guards] = bubenets.waves;
  bubenets.scenes = [
    {
      map: plaza, start: bubenets.start, respawn: bubenets.respawn, allies: bubenets.allies,
      messages: [
        { at: 0.6, text: TEXT["xmas-6"]["plaza.messages[0]"] },
        { at: 5, from: CAST.tikhon, text: TEXT["xmas-6"]["plaza.messages[1]"] },
        { at: 14, from: CAST.gaika, text: TEXT["xmas-6"]["plaza.messages[2]"] }
      ],
      waves: [guards, { at: 0, enemies: [{ type: "sleigh", x: 1700, y: 750, track: bellTrack }] }],
      objective: {
        type: "bellDepart", chip: TEXT["xmas-6"]["plaza.chip"],
        // Разгон по кольцу до съезда — самое долгое ≈ круг на полном ходу (≈ 11 с)
        exit: { at: BELL_EXIT_AT, path: bellExit, speed: 380, accel: 150 },
        gate: { x: bellGate.x + bellGate.w / 2, y: bellGate.y + bellGate.h / 2 }, gateEvent: bellGate.on,
        rerouteText: TEXT["xmas-6"]["plaza.reroute"], chaseLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["plaza.chase"] }
      },
      fadeOut: "black", quietEnd: true
    },
    // Сцена 2 «Перевал» (js/pass.js): вид сбоку, у каждого танка свои санки на своей колее (вперёд-назад, модули),
    // мир едет навстречу. По дальней колее — «Бубенчик» с вагонами: бьём вагоны, отцепленные катятся на нас; на колеях
    // мины и ёлки
    {
      map: bellPassMap, start: p(180, PASS_FLOOR - 60), respawn: [p(180, PASS_FLOOR - 60)], allies: [],
      messages: [
        { at: 0.8, from: CAST.tikhon, text: TEXT["xmas-6"]["pass.messages[0]"] },
        { at: 6, from: CAST.gaika, text: TEXT["xmas-6"]["pass.messages[1]"] },
        { at: 14, from: CAST.tikhon, text: TEXT["xmas-6"]["pass.messages[2]"] }
      ],
      waves: [],
      objective: {
        type: "bellPass", victory: TEXT["xmas-6"]["pass.victory"],
        // Скорость «Снегиря»: обычная, разгон после сбитого препятствия, торможение после удара
        speed: 300, boost: 380, slow: 180, accel: 140, decel: 260, boostTime: 2, slowTime: 2,
        wagons: ["salute", "salute", "salute", "salute", "salute", "salute"],
        // Последний целый вагон — на ahead правее VIEW_FRONT (js/pass.js, ± sway), поезд подтягивается с ease
        train: { ahead: 250, sway: 60, ease: 1.1, leaveAccel: 320 },
        // Залп по танку: метка падения видна flight с — игрок успевает отъехать по своей колее
        salvo: { first: 4, every: 4.5, shells: 2, spread: 60, damage: 0.4, splash: 50, flight: 1.5 },
        hazards: ["giftMine", "fallenFir", "giftMine", "giftMine", "fallenFir"], hazardFirst: 10, hazardEvery: 7, hazardEveryAvalanche: 3.6, hazardDamage: 1,
        roll: { accel: 150, max: 480, damage: 2 },
        // Туннель: через darkAfter ед. маршрута после въезда «Бубенчик» гасит фары
        tunnel: { darkAfter: 900, line: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.tunnel"] }, darkLine: { from: CAST.gaika, text: TEXT["xmas-6"]["pass.dark"] } },
        // Лавина: отрыв в начале и наибольший, её скорость, урон тому, кого накрыла, и на сколько его выносит вперёд от края
        avalanche: {
          startGap: 330, maxGap: 460, speed: 312, damage: 1, knock: 200,
          line: { from: CAST.bor, text: TEXT["xmas-6"]["pass.avalanche"] }, hitLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.avalancheHit"] },
          goneLine: { from: CAST.gaika, text: TEXT["xmas-6"]["pass.avalancheGone"] }
        },
        // Мост: гарпуны выдаются, когда до пропасти window
        bridge: {
          window: 1100, blowLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.blow"] },
          hookLine: { from: CAST.gaika, text: TEXT["xmas-6"]["pass.hook"] }, landLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.land"] }
        },
        // Депо: появляется ahead за краем; «Бубенчик» в locoLead перед ним едет к воротам на locoSpeed; сани встают
        // в stopGap от здания (торможение brake)
        depot: {
          ahead: 900, locoLead: 900, locoSpeed: 150, stopGap: 420, brake: 260, closeTime: 1.3, hold: 2.2,
          line: { from: CAST.bor, text: TEXT["xmas-6"]["pass.depot"] }, closedLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.closed"] }
        },
        rollLine: { from: CAST.gaika, text: TEXT["xmas-6"]["pass.roll"] },
        hitLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.hit"] },
        rollHitLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["pass.rollHit"] },
        leaveLine: { from: CAST.bor, text: TEXT["xmas-6"]["pass.leave"] },
        leaveEarlyLine: { from: CAST.bor, text: TEXT["xmas-6"]["pass.leaveEarly"] }
      },
      fadeOut: "black", quietEnd: true
    },
    // Сцена 3 «Депо» (js/depot.js): тревога, «Бубенчик» на поворотном круге под бронёй; повернуть круг и стрелки так,
    // чтобы он ушёл в тупик; три нападения из боковых ворот
    {
      map: bellDepotMap, start: p(1600, 2300), respawn: [p(1600, 2300), p(1500, 2320), p(1700, 2320)], allies: [], alarm: true,
      messages: [
        { at: 0.6, from: CAST.bor, text: TEXT["xmas-6"]["depot.messages[0]"] },
        { at: 5, from: CAST.gaika, text: TEXT["xmas-6"]["depot.messages[1]"] }
      ],
      waves: [],
      objective: {
        type: "bellDepot", start: [0, 1, 0, 1, 1], victory: TEXT["xmas-6"]["depot.sceneEnd"],
        hintAt: 45, hintLine: { from: CAST.gaika, text: TEXT["xmas-6"]["depot.hint"] },
        solvedLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["depot.solved"] },
        // «Колокольный звон»: Тихон даёт модуль на giveAt с; заряд charge с, в первый раз — пауза lock с на реплику;
        // звенит, когда нажали все живые игроки или через wait с после первого нажатия; враги оглушены на stun с
        // «Колокольного звона» (spec.bell, js/depot.js) в депо больше нет — убран по просьбе 17.12.2026
        // Стрелки собраны, нападения отбиты: через delay с «Бубенчик» срывается с круга, разгоняется (accel до max) и
        // врезается в упор; в миг удара время замедляется (slowMo), через hold с (игрового времени) — белый экран
        crash: { delay: 1.2, accel: 340, max: 780, slowMo: 0.25, hold: 0.7, line: { from: CAST.tikhon, text: TEXT["xmas-6"]["depot.launch"] } },
        // Нападения: первое на at, следующее — через delay после того, как отбили прошлое
        waves: [
          { at: 12, line: { from: CAST.bor, text: TEXT["xmas-6"]["depot.wave1"] }, enemies: [
            e("trooper", 220, 560, "hunt"), e("scout", 260, 680, "hunt"), e("trooper", 300, 460, "hunt")
          ] },
          { delay: 9, line: { from: CAST.gaika, text: TEXT["xmas-6"]["depot.wave2"] }, enemies: [
            e("shotgun", 2980, 560, "hunt"), e("trooper", 2940, 680, "hunt"), e("mortar", 3000, 440, "hunt"), e("medic", 2900, 560, "hunt")
          ] },
          { delay: 9, line: { from: CAST.bor, text: TEXT["xmas-6"]["depot.wave3"] }, enemies: [
            e("heavy", 2980, 2250, "hunt"), e("berserk", 2900, 2150, "hunt"), e("trooper", 220, 560, "hunt"), e("bomber", 260, 680, "hunt"),
            e("shotgun", 2960, 2350, "hunt")
          ] }
        ]
      },
      fadeOut: "white", quietEnd: true
    },
    // Сцена 4 «Котёл» (js/boiler.js): паровоз без брони в тупике, раскалённый котёл — последняя цель. Пар по меткам,
    // гудок — снеговики-турели. На 80% брони — колокольчик звенит сам, луч телепортации по котлу и отряду, затемнение
    {
      map: bellBoilerMap, start: p(500, 900), respawn: [p(500, 900), p(450, 800), p(450, 1000)], allies: [],
      messages: [
        { at: 0.8, from: CAST.gaika, text: TEXT["xmas-6"]["boiler.messages[0]"] },
        { at: 6, from: CAST.bor, text: TEXT["xmas-6"]["boiler.messages[1]"] }
      ],
      waves: [],
      objective: {
        type: "bellBoiler", boiler: p(2050, 900), victory: TEXT["xmas-6"]["boiler.victory"], whiteHold: 1.6,
        // Телепорт: котёл держится на at от полной брони; колокольчик звенит charge с, потом луч и ещё beam с
        teleport: {
          at: 0.8, charge: 1.8, beam: 1.4,
          line: { from: CAST.gaika, text: TEXT["xmas-6"]["boiler.teleport"] },
          beamLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["boiler.beam"] }
        },
        // Пар: первая метка на first с, потом раз в every с (котёл слабее половины — раз в everyLow); удар через warn с
        steam: { first: 4, every: 2.4, everyLow: 1.6, warn: 1.2, r: 80, life: 0.6, damage: 1 },
        // Гудок: на first с и раз в every с; снеговиков за гудок — count[номер гудка], всего живых — не больше max
        whistle: {
          first: 8, every: 22, count: [2, 3, 3], max: 5,
          spots: [p(900, 250), p(900, 1550), p(2350, 400), p(1500, 300), p(1500, 1500), p(2350, 1450)],
          lines: [{ from: CAST.bor, text: TEXT["xmas-6"]["boiler.whistle"] }, { from: CAST.gaika, text: TEXT["xmas-6"]["boiler.whistle2"] }]
        },
        fade: { at: 0.12, time: 9, lines: [] }
      },
      fadeOut: "black", quietEnd: true
    },
    // Сцена 5 «Ночной лес» (js/boiler.js): поляна у Старшей ёлки, котёл у её корней — с тем же здоровьем (80%).
    // Пар по меткам, гудок — снеговики из сугробов. Котёл держится на последних силах: колокольчик тише, огни гаснут,
    // свечи, метель (видно только у фар и свечей, ветер сносит и задувает свечи); в конце свечи гаснут по одной,
    // реплики Тихона и Гайки → последний выстрел → ёлка вспыхивает, белый экран, музыка обрывается → аутро
    {
      map: bellForestMap, start: p(1300, 1600), respawn: [p(1300, 1600), p(1150, 1620), p(1450, 1620)], allies: [],
      messages: [
        { at: 0.8, from: CAST.gaika, text: TEXT["xmas-6"]["forest.messages[0]"] },
        { at: 5, from: CAST.tikhon, text: TEXT["xmas-6"]["forest.messages[1]"] }
      ],
      waves: [],
      objective: {
        // Сначала камера на look.time с показывает ёлку и котёл
        look: { x: 1300, y: 800, r: 320, time: 4.5 },
        type: "bellBoiler", boiler: p(1300, 960), angle: -0.25, startHealth: 0.8, lights: forestLayout.lights, victory: TEXT["xmas-6"]["boiler.victory"], whiteHold: 1.6,
        // Последний выстрел: flare с вспыхивает ёлка, потом белый экран
        flare: 1.8,
        steam: { first: 5, every: 2.4, everyLow: 1.6, warn: 1.2, r: 80, life: 0.6, damage: 1 },
        // Свечи: стоять рядом (ближе reach) light с — зажглась; урон по котлу ×(base + per × горящих)
        candles: {
          light: 1.4, reach: 90, base: 0.5, per: 0.2,
          hintLine: { at: 7, from: CAST.tikhon, text: TEXT["xmas-6"]["forest.candles"] },
          firstLine: { from: CAST.gaika, text: TEXT["xmas-6"]["forest.candleFirst"] },
          allLine: { from: CAST.bor, text: TEXT["xmas-6"]["forest.candleAll"] }
        },
        // Метель: с first с, потом через every с после конца — на time с (нарастает и стихает за ramp с); ветер wind ед/с
        // сносит отряд, каждые blowOut с задувает горящую свечу
        blizzard: {
          first: 24, every: 26, time: 13, ramp: 2, wind: 55, blowOut: 4,
          startLine: { from: CAST.bor, text: TEXT["xmas-6"]["forest.blizzard"] },
          endLine: { from: CAST.gaika, text: TEXT["xmas-6"]["forest.blizzardEnd"] },
          blowLine: { from: CAST.tikhon, text: TEXT["xmas-6"]["forest.candleOut"] }
        },
        // Гудок: снеговики вылезают из сугробов (forestLayout.drifts) через emerge с — сначала сугроб шевелится;
        // чем меньше здоровья у котла, тем чаще гудок (every × от 0,55 до 1)
        // Пока жив хоть один снеговик (или шевелится сугроб) — котёл под ледяным щитом, урон не проходит
        guard: { line: { from: CAST.gaika, text: TEXT["xmas-6"]["forest.guard"] } },
        whistle: {
          first: 12, every: 20, count: [2, 3, 3], max: 5, emerge: 1.2, faster: true,
          spots: forestLayout.drifts,
          lines: [{ from: CAST.bor, text: TEXT["xmas-6"]["forest.whistle"] }, { from: CAST.gaika, text: TEXT["xmas-6"]["forest.whistle2"] }]
        },
        // Угасание: котёл не опускается ниже at от полной брони; time с гаснут огни, реплики по at
        fade: {
          at: 0.12, time: 9,
          lines: [
            { at: 1.5, from: CAST.tikhon, text: TEXT["xmas-6"]["boiler.quiet"] },
            { at: 6, from: CAST.gaika, text: TEXT["xmas-6"]["boiler.loud"] }
          ]
        }
      },
      quietEnd: true,
      outro: TEXT["xmas-6"]["boiler.outro"],
      outroMusic: "festive"
    }
  ];
}

// --- Доп. задания (см. js/sidequests.js) ---
// По два на миссию, в пустых углах карты. Подсказка (hint) приходит по рации в нужную секунду,
// а если подъехать ближе 650 px — задание откроется само.
const SIDE_QUESTS = {
  "forest-1": [
    { id: "sych", type: "rescue", title: TEXT["forest-1"]["side.sych.title"], done: TEXT["forest-1"]["side.sych.done"], x: 900, y: 2000,
      name: TEXT["forest-1"]["side.sych.name"], hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: TEXT["forest-1"]["side.sych.hint.text"] },
      guards: [e("scout", 1060, 1900), e("trooper", 1100, 2100)] },
    { id: "cache", type: "cache", title: TEXT["forest-1"]["side.cache.title"], done: TEXT["forest-1"]["side.cache.done"], x: 3300, y: 450, reward: "life",
      hint: { at: 70, from: CAST.bor, text: TEXT["forest-1"]["side.cache.hint.text"] },
      guards: [e("trooper", 3180, 540), e("shotgun", 3420, 560)] }
  ],
  "forest-2": [
    { id: "crates", type: "collect", title: TEXT["forest-2"]["side.crates.title"], done: TEXT["forest-2"]["side.crates.done"], item: "crate", itemLabel: TEXT["forest-2"]["side.crates.itemLabel"],
      x: 800, y: 700, items: [p(800, 700), p(2600, 650), p(2500, 2300)], reward: "regen",
      hint: { at: 10, from: CAST.gaika, text: TEXT["forest-2"]["side.crates.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["forest-2"]["side.ace.title"], done: TEXT["forest-2"]["side.ace.done"], x: 2650, y: 1950,
      base: "shotgun", name: TEXT["forest-2"]["side.ace.name"], health: 16, reward: "strike",
      hint: { at: 40, from: CAST.bor, text: TEXT["forest-2"]["side.ace.hint.text"] } }
  ],
  "forest-3": [
    { id: "radio", type: "outpost", title: TEXT["forest-3"]["side.radio.title"], done: TEXT["forest-3"]["side.radio.done"], x: 800, y: 800, reward: "intel",
      hint: { at: 25, from: CAST.gaika, text: TEXT["forest-3"]["side.radio.hint.text"] },
      guards: [e("trooper", 680, 920), e("sniper", 960, 700), e("trooper", 940, 930)] },
    { id: "cache", type: "cache", title: TEXT["forest-3"]["side.cache.title"], done: TEXT["forest-3"]["side.cache.done"], x: 3700, y: 2300, reward: "life",
      hint: { at: 70, from: CAST.bor, text: TEXT["forest-3"]["side.cache.hint.text"] },
      guards: [e("mortar", 3560, 2180), e("trooper", 3820, 2220)] }
  ],
  "forest-4": [
    { id: "barrels", type: "collect", title: TEXT["forest-4"]["side.barrels.title"], done: TEXT["forest-4"]["side.barrels.done"], item: "barrel", itemLabel: TEXT["forest-4"]["side.barrels.itemLabel"],
      x: 500, y: 1300, items: [p(500, 1300), p(2400, 2700), p(3300, 1700)], reward: "regen",
      hint: { at: 15, from: CAST.gaika, text: TEXT["forest-4"]["side.barrels.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["forest-4"]["side.ace.title"], done: TEXT["forest-4"]["side.ace.done"], x: 2300, y: 300,
      base: "ricochet", name: TEXT["forest-4"]["side.ace.name"], health: 14, reward: "strike",
      hint: { at: 50, from: CAST.ezh, text: TEXT["forest-4"]["side.ace.hint.text"] } }
  ],
  "forest-5": [
    { id: "filin", type: "rescue", title: TEXT["forest-5"]["side.filin.title"], done: TEXT["forest-5"]["side.filin.done"], x: 600, y: 900,
      name: TEXT["forest-5"]["side.filin.name"], hull: "heavy", weapon: "mortar", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: TEXT["forest-5"]["side.filin.hint.text"] },
      guards: [e("scout", 720, 790), e("shotgun", 480, 1020)] },
    { id: "radio", type: "outpost", title: TEXT["forest-5"]["side.radio.title"], done: TEXT["forest-5"]["side.radio.done"], x: 2900, y: 2500, reward: "intel",
      hint: { at: 60, from: CAST.bor, text: TEXT["forest-5"]["side.radio.hint.text"] },
      guards: [e("trooper", 2780, 2400), e("heavy", 3020, 2620), e("sniper", 3100, 2400)] }
  ],
  "forest-6": [
    { id: "cache", type: "cache", title: TEXT["forest-6"]["side.cache.title"], done: TEXT["forest-6"]["side.cache.done"], x: 600, y: 500, reward: "life",
      hint: { at: 15, from: CAST.gaika, text: TEXT["forest-6"]["side.cache.hint.text"] },
      guards: [e("trooper", 480, 600), e("trooper", 720, 620)] },
    { id: "kedr", type: "rescue", title: TEXT["forest-6"]["side.kedr.title"], done: TEXT["forest-6"]["side.kedr.done"], x: 2500, y: 2200,
      name: TEXT["forest-6"]["side.kedr.name"], hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 35, from: CAST.bor, text: TEXT["forest-6"]["side.kedr.hint.text"] },
      guards: [e("scout", 2380, 2100), e("torcher", 2620, 2080)] }
  ],
  "desert-1": [
    { id: "water", type: "collect", title: TEXT["desert-1"]["side.water.title"], done: TEXT["desert-1"]["side.water.done"], item: "canister", itemLabel: TEXT["desert-1"]["side.water.itemLabel"],
      x: 450, y: 1950, items: [p(450, 1950), p(2350, 2050), p(2250, 450)], reward: "regen",
      hint: { at: 15, from: CAST.gaika, text: TEXT["desert-1"]["side.water.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["desert-1"]["side.ace.title"], done: TEXT["desert-1"]["side.ace.done"], x: 3800, y: 2050,
      base: "shotgun", name: TEXT["desert-1"]["side.ace.name"], health: 16, reward: "strike",
      hint: { at: 60, from: CAST.bor, text: TEXT["desert-1"]["side.ace.hint.text"] } }
  ],
  "desert-2": [
    { id: "varan", type: "rescue", title: TEXT["desert-2"]["side.varan.title"], done: TEXT["desert-2"]["side.varan.done"], x: 2350, y: 2400,
      name: TEXT["desert-2"]["side.varan.name"], hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.gaika, text: TEXT["desert-2"]["side.varan.hint.text"] },
      guards: [e("scout", 2220, 2320), e("shotgun", 2480, 2330)] },
    { id: "radio", type: "outpost", title: TEXT["desert-2"]["side.radio.title"], done: TEXT["desert-2"]["side.radio.done"], x: 4000, y: 900, reward: "intel",
      hint: { at: 45, from: CAST.bor, text: TEXT["desert-2"]["side.radio.hint.text"] },
      guards: [e("trooper", 3880, 1000), e("sniper", 4120, 800)] }
  ],
  "desert-3": [
    { id: "cache", type: "cache", title: TEXT["desert-3"]["side.cache.title"], done: TEXT["desert-3"]["side.cache.done"], x: 3000, y: 1000, reward: "life",
      hint: { at: 25, from: CAST.soyka, text: TEXT["desert-3"]["side.cache.hint.text"] },
      guards: [e("trooper", 2880, 1080), e("trooper", 3120, 1080)] },
    { id: "parts", type: "collect", title: TEXT["desert-3"]["side.parts.title"], done: TEXT["desert-3"]["side.parts.done"], item: "parts", itemLabel: TEXT["desert-3"]["side.parts.itemLabel"],
      x: 450, y: 1100, items: [p(450, 1100), p(1150, 2650), p(3100, 2000)], reward: "regen", emitEach: "part",
      hint: { at: 50, from: CAST.gaika, text: TEXT["desert-3"]["side.parts.hint.text"] } }
  ],
  "desert-4": [
    { id: "tushkan", type: "rescue", title: TEXT["desert-4"]["side.tushkan.title"], done: TEXT["desert-4"]["side.tushkan.done"], x: 700, y: 500,
      name: TEXT["desert-4"]["side.tushkan.name"], hull: "medium", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: TEXT["desert-4"]["side.tushkan.hint.text"] },
      guards: [e("scout", 820, 420), e("sniper", 600, 380)] },
    { id: "ace", type: "ace", title: TEXT["desert-4"]["side.ace.title"], done: TEXT["desert-4"]["side.ace.done"], x: 3500, y: 2100,
      base: "mortar", name: TEXT["desert-4"]["side.ace.name"], health: 14, reward: "strike",
      hint: { at: 55, from: CAST.strizh, text: TEXT["desert-4"]["side.ace.hint.text"] } }
  ],
  "desert-5": [
    { id: "cache", type: "cache", title: TEXT["desert-5"]["side.cache.title"], done: TEXT["desert-5"]["side.cache.done"], x: 800, y: 500, reward: "life",
      hint: { at: 15, from: CAST.soyka, text: TEXT["desert-5"]["side.cache.hint.text"] },
      guards: [e("trooper", 680, 580), e("sniper", 940, 420)] },
    { id: "radio", type: "outpost", title: TEXT["desert-5"]["side.radio.title"], done: TEXT["desert-5"]["side.radio.done"], x: 3300, y: 2150, reward: "intel",
      hint: { at: 50, from: CAST.bor, text: TEXT["desert-5"]["side.radio.hint.text"] },
      guards: [e("trooper", 3180, 2060), e("heavy", 3420, 2250)] }
  ],
  "desert-6": [
    { id: "fenek", type: "rescue", title: TEXT["desert-6"]["side.fenek.title"], done: TEXT["desert-6"]["side.fenek.done"], x: 450, y: 2300,
      name: TEXT["desert-6"]["side.fenek.name"], hull: "heavy", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 15, from: CAST.soyka, text: TEXT["desert-6"]["side.fenek.hint.text"] },
      guards: [e("scout", 560, 2200), e("torcher", 340, 2180)] },
    { id: "cache", type: "cache", title: TEXT["desert-6"]["side.cache.title"], done: TEXT["desert-6"]["side.cache.done"], x: 2950, y: 2300, reward: "life",
      hint: { at: 30, from: CAST.gaika, text: TEXT["desert-6"]["side.cache.hint.text"] },
      guards: [e("trooper", 2840, 2200), e("shotgun", 3060, 2200)] }
  ],
  "winter-1": [
    { id: "pesets", type: "rescue", title: TEXT["winter-1"]["side.pesets.title"], done: TEXT["winter-1"]["side.pesets.done"], x: 3000, y: 2050,
      name: TEXT["winter-1"]["side.pesets.name"], hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: TEXT["winter-1"]["side.pesets.hint.text"] },
      guards: [e("scout", 2880, 1950), e("trooper", 3120, 1950)] },
    { id: "cache", type: "cache", title: TEXT["winter-1"]["side.cache.title"], done: TEXT["winter-1"]["side.cache.done"], x: 600, y: 700, reward: "life",
      hint: { at: 50, from: CAST.buryi, text: TEXT["winter-1"]["side.cache.hint.text"] },
      guards: [e("drone", 700, 600), e("drone", 500, 800)] }
  ],
  "winter-2": [
    { id: "barrels", type: "collect", title: TEXT["winter-2"]["side.barrels.title"], done: TEXT["winter-2"]["side.barrels.done"], item: "barrel", itemLabel: TEXT["winter-2"]["side.barrels.itemLabel"],
      x: 1700, y: 1800, items: [p(1700, 1800), p(2900, 1700), p(2300, 900)], reward: "regen",
      hint: { at: 12, from: CAST.buryi, text: TEXT["winter-2"]["side.barrels.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["winter-2"]["side.ace.title"], done: TEXT["winter-2"]["side.ace.done"], x: 1300, y: 2450,
      base: "tesla", name: TEXT["winter-2"]["side.ace.name"], health: 16, reward: "strike",
      hint: { at: 45, from: CAST.strizh, text: TEXT["winter-2"]["side.ace.hint.text"] } }
  ],
  "winter-3": [
    { id: "cache", type: "cache", title: TEXT["winter-3"]["side.cache.title"], done: TEXT["winter-3"]["side.cache.done"], x: 260, y: 260, reward: "life",
      hint: { at: 20, from: CAST.buryi, text: TEXT["winter-3"]["side.cache.hint.text"] } },
    { id: "morzh", type: "rescue", title: TEXT["winter-3"]["side.morzh.title"], done: TEXT["winter-3"]["side.morzh.done"], x: 3100, y: 2700,
      name: TEXT["winter-3"]["side.morzh.name"], hull: "heavy", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 60, from: CAST.ezh, text: TEXT["winter-3"]["side.morzh.hint.text"] },
      guards: [e("scout", 3000, 2600), e("trooper", 3200, 2580)] }
  ],
  "winter-4": [
    { id: "radio", type: "outpost", title: TEXT["winter-4"]["side.radio.title"], done: TEXT["winter-4"]["side.radio.done"], x: 1300, y: 520, reward: "intel",
      hint: { at: 30, from: CAST.gaika, text: TEXT["winter-4"]["side.radio.hint.text"] },
      guards: [e("trooper", 1200, 620), e("sniperIce", 1420, 420)] },
    { id: "parts", type: "collect", title: TEXT["winter-4"]["side.parts.title"], done: TEXT["winter-4"]["side.parts.done"], item: "parts", itemLabel: TEXT["winter-4"]["side.parts.itemLabel"],
      x: 900, y: 1700, items: [p(900, 1700), p(3200, 1500), p(2900, 2300)], reward: "regen",
      hint: { at: 60, from: CAST.gaika, text: TEXT["winter-4"]["side.parts.hint.text"] } }
  ],
  "winter-5": [
    { id: "belka", type: "rescue", title: TEXT["winter-5"]["side.belka.title"], done: TEXT["winter-5"]["side.belka.done"], x: 3500, y: 2650,
      name: TEXT["winter-5"]["side.belka.name"], hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: TEXT["winter-5"]["side.belka.hint.text"] },
      guards: [e("scout", 3380, 2550), e("trooper", 3620, 2550)] },
    { id: "ace", type: "ace", title: TEXT["winter-5"]["side.ace.title"], done: TEXT["winter-5"]["side.ace.done"], x: 3500, y: 420,
      base: "heavy", name: TEXT["winter-5"]["side.ace.name"], health: 18, reward: "strike",
      hint: { at: 70, from: CAST.bor, text: TEXT["winter-5"]["side.ace.hint.text"] } }
  ],
  "winter-6": [
    { id: "cache", type: "cache", title: TEXT["winter-6"]["side.cache.title"], done: TEXT["winter-6"]["side.cache.done"], x: 500, y: 700, reward: "life",
      hint: { at: 12, from: CAST.gaika, text: TEXT["winter-6"]["side.cache.hint.text"] },
      guards: [e("drone", 600, 600), e("drone", 400, 800)] },
    { id: "tyulen", type: "rescue", title: TEXT["winter-6"]["side.tyulen.title"], done: TEXT["winter-6"]["side.tyulen.done"], x: 2900, y: 2150,
      name: TEXT["winter-6"]["side.tyulen.name"], hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 25, from: CAST.buryi, text: TEXT["winter-6"]["side.tyulen.hint.text"] },
      guards: [e("scout", 2780, 2050), e("trooper", 3020, 2050)] }
  ],
  "factory-1": [
    { id: "shurup", type: "rescue", title: TEXT["factory-1"]["side.shurup.title"], done: TEXT["factory-1"]["side.shurup.done"], x: 700, y: 350,
      name: TEXT["factory-1"]["side.shurup.name"], hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: TEXT["factory-1"]["side.shurup.hint.text"] },
      guards: [e("scout", 820, 450), e("trooper", 600, 500)] },
    { id: "cache", type: "cache", title: TEXT["factory-1"]["side.cache.title"], done: TEXT["factory-1"]["side.cache.done"], x: 4200, y: 2400, reward: "life",
      hint: { at: 60, from: CAST.bor, text: TEXT["factory-1"]["side.cache.hint.text"] },
      guards: [e("trooper", 4050, 2300), e("shotgun", 4250, 2200)] }
  ],
  "factory-2": [
    { id: "ace", type: "ace", title: TEXT["factory-2"]["side.ace.title"], done: TEXT["factory-2"]["side.ace.done"], x: 3300, y: 2850,
      base: "rammer", name: TEXT["factory-2"]["side.ace.name"], health: 16, reward: "strike",
      hint: { at: 30, from: CAST.strizh, text: TEXT["factory-2"]["side.ace.hint.text"] } },
    { id: "gears", type: "collect", title: TEXT["factory-2"]["side.gears.title"], done: TEXT["factory-2"]["side.gears.done"], item: "parts", itemLabel: TEXT["factory-2"]["side.gears.itemLabel"],
      x: 300, y: 300, items: [p(300, 300), p(3300, 250), p(300, 2850)], reward: "regen",
      hint: { at: 15, from: CAST.gaika, text: TEXT["factory-2"]["side.gears.hint.text"] } }
  ],
  "factory-3": [
    { id: "sverchok", type: "rescue", title: TEXT["factory-3"]["side.sverchok.title"], done: TEXT["factory-3"]["side.sverchok.done"], x: 1100, y: 2450,
      name: TEXT["factory-3"]["side.sverchok.name"], hull: "medium", weapon: "tesla", module: "repair", reward: "ally",
      hint: { at: 20, from: CAST.strizh, text: TEXT["factory-3"]["side.sverchok.hint.text"] },
      guards: [e("scout", 950, 2350), e("trooper", 1250, 2350)] },
    { id: "tower", type: "outpost", title: TEXT["factory-3"]["side.tower.title"], done: TEXT["factory-3"]["side.tower.done"], x: 3900, y: 400, label: TEXT["factory-3"]["side.tower.label"], reward: "intel",
      hint: { at: 45, from: CAST.gaika, text: TEXT["factory-3"]["side.tower.hint.text"] },
      guards: [e("trooper", 3750, 500), e("mortar", 4050, 550)] }
  ],
  "factory-4": [
    { id: "cache", type: "cache", title: TEXT["factory-4"]["side.cache.title"], done: TEXT["factory-4"]["side.cache.done"], x: 3800, y: 2900, reward: "life",
      hint: { at: 25, from: CAST.ezh, text: TEXT["factory-4"]["side.cache.hint.text"] },
      guards: [e("trooper", 3650, 2850)] },
    { id: "ace", type: "ace", title: TEXT["factory-4"]["side.ace.title"], done: TEXT["factory-4"]["side.ace.done"], x: 3700, y: 300,
      base: "gunner", name: TEXT["factory-4"]["side.ace.name"], health: 18, reward: "strike",
      hint: { at: 60, from: CAST.bor, text: TEXT["factory-4"]["side.ace.hint.text"] } }
  ],
  "factory-5": [
    { id: "klest", type: "rescue", title: TEXT["factory-5"]["side.klest.title"], done: TEXT["factory-5"]["side.klest.done"], x: 600, y: 2250,
      name: TEXT["factory-5"]["side.klest.name"], hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 15, from: CAST.kronverk, text: TEXT["factory-5"]["side.klest.hint.text"] },
      guards: [e("scout", 450, 2150), e("trooper", 750, 2150)] },
    { id: "pump", type: "hold", title: TEXT["factory-5"]["side.pump.title"], done: TEXT["factory-5"]["side.pump.done"], label: TEXT["factory-5"]["side.pump.label"], x: 2900, y: 2250, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 70, from: CAST.gaika, text: TEXT["factory-5"]["side.pump.hint.text"] },
      guards: [e("trooper", 2750, 2150)] }
  ],
  "glitch-1": [
    { id: "tools", type: "collect", title: TEXT["glitch-1"]["side.tools.title"], done: TEXT["glitch-1"]["side.tools.done"], item: "wrench", itemLabel: TEXT["glitch-1"]["side.tools.itemLabel"],
      x: 700, y: 250, items: [p(700, 250), p(1600, 2250), p(3400, 250)], reward: "regen",
      hint: { at: 12, from: CAST.kronverk, text: TEXT["glitch-1"]["side.tools.hint.text"] } },
    { id: "cache", type: "cache", title: TEXT["glitch-1"]["side.cache.title"], done: TEXT["glitch-1"]["side.cache.done"], x: 3400, y: 2200, reward: "life",
      hint: { at: 40, from: CAST.kronverk, text: TEXT["glitch-1"]["side.cache.hint.text"] } }
  ]
  // factory-6 («Горн»): задания — по сценам нового финала (FINALE_SIDE ниже)
};

// DLC «Сбой»: у «Входа» ещё два, у остальных миссий — по четыре. В видах сбоку вещи стоят там, где стоит танк на полке
// (верх полки − 26), постройки — на полу. «Конвейер» бежит сам — всё по ходу ленты и без «удержать».
const SIM_SIDE_QUESTS = {
  "glitch-1": [
    { id: "kubik", type: "rescue", title: TEXT["glitch-1"]["side.kubik.title"], done: TEXT["glitch-1"]["side.kubik.done"], x: 260, y: 260,
      name: TEXT["glitch-1"]["side.kubik.name"], hull: "light", weapon: "tweens", module: "dash", palette: 3, reward: "ally",
      hint: { at: 25, from: CAST.kronverk, text: TEXT["glitch-1"]["side.kubik.hint.text"] },
      guards: [e("scout", 430, 340)] },
    { id: "jammers", type: "sabotage", title: TEXT["glitch-1"]["side.jammers.title"], done: TEXT["glitch-1"]["side.jammers.done"], label: TEXT["glitch-1"]["side.jammers.label"], style: "ammo",
      targets: [p(1700, 150), p(2200, 2280)], reward: "droneGunner",
      hint: { at: 55, from: CAST.kronverk, text: TEXT["glitch-1"]["side.jammers.hint.text"] } }
  ],
  "glitch-2": [
    { id: "floppies", type: "collect", title: TEXT["glitch-2"]["side.floppies.title"], done: TEXT["glitch-2"]["side.floppies.done"], item: "floppy", itemLabel: TEXT["glitch-2"]["side.floppies.itemLabel"],
      x: 2300, y: 3734, items: [p(2300, 3734), p(1500, 2534), p(1950, 2054)], reward: "regen",
      hint: { at: 10, from: CAST.kronverk, text: TEXT["glitch-2"]["side.floppies.hint.text"] } },
    { id: "cache", type: "cache", title: TEXT["glitch-2"]["side.cache.title"], done: TEXT["glitch-2"]["side.cache.done"], x: 2300, y: 4334, reward: "life",
      hint: { at: 4, from: CAST.kronverk, text: TEXT["glitch-2"]["side.cache.hint.text"] },
      guards: [e("turret", 2050, 4334)] },
    { id: "ace", type: "ace", title: TEXT["glitch-2"]["side.ace.title"], done: TEXT["glitch-2"]["side.ace.done"], x: 1800, y: 1014,
      base: "lancer", name: TEXT["glitch-2"]["side.ace.name"], health: 14, radius: 200, reward: "strike",
      hint: { at: 45, from: CAST.kronverk, text: TEXT["glitch-2"]["side.ace.hint.text"] } },
    { id: "drones", type: "bounty", title: TEXT["glitch-2"]["side.drones.title"], done: TEXT["glitch-2"]["side.drones.done"], enemies: ["drone"], count: 4, itemLabel: TEXT["glitch-2"]["side.drones.itemLabel"], reward: "droneInterceptor",
      hint: { at: 30, from: CAST.kronverk, text: TEXT["glitch-2"]["side.drones.hint.text"] } }
  ],
  "glitch-3": [
    { id: "switches", type: "sabotage", title: TEXT["glitch-3"]["side.switches.title"], done: TEXT["glitch-3"]["side.switches.done"], label: TEXT["glitch-3"]["side.switches.label"], style: "ammo",
      targets: [p(1500, 1380), p(1850, 1380)], reward: "sabotage",
      hint: { at: 2, from: CAST.kronverk, text: TEXT["glitch-3"]["side.switches.hint.text"] } },
    { id: "floppies", type: "collect", title: TEXT["glitch-3"]["side.floppies.title"], done: TEXT["glitch-3"]["side.floppies.done"], item: "floppy", itemLabel: TEXT["glitch-3"]["side.floppies.itemLabel"],
      x: 1000, y: 1100, items: [p(1000, 1100), p(3400, 1034), p(5300, 650)], reward: "regen",
      hint: { at: 5, from: CAST.kronverk, text: TEXT["glitch-3"]["side.floppies.hint.text"] } },
    { id: "vintik", type: "rescue", title: TEXT["glitch-3"]["side.vintik.title"], done: TEXT["glitch-3"]["side.vintik.done"], x: 5100, y: 1380,
      name: TEXT["glitch-3"]["side.vintik.name"], hull: "light", weapon: "scatter", module: "dash", palette: 3, reward: "ally",
      hint: { at: 30, from: CAST.gaika, text: TEXT["glitch-3"]["side.vintik.hint.text"] } },
    { id: "drones", type: "bounty", title: TEXT["glitch-3"]["side.drones.title"], done: TEXT["glitch-3"]["side.drones.done"], enemies: ["drone"], count: 3, itemLabel: TEXT["glitch-3"]["side.drones.itemLabel"], reward: "droneShield",
      hint: { at: 12, from: CAST.kronverk, text: TEXT["glitch-3"]["side.drones.hint.text"] } }
  ],
  "glitch-4": [
    { id: "tools", type: "collect", title: TEXT["glitch-4"]["side.tools.title"], done: TEXT["glitch-4"]["side.tools.done"], item: "wrench", itemLabel: TEXT["glitch-4"]["side.tools.itemLabel"],
      x: 250, y: 1550, items: [p(250, 1550), p(1230, 700), p(3500, 1100)], reward: "regen",
      hint: { at: 10, from: CAST.gaika, text: TEXT["glitch-4"]["side.tools.hint.text"] } },
    { id: "chair", type: "hold", title: TEXT["glitch-4"]["side.chair.title"], done: TEXT["glitch-4"]["side.chair.done"], label: TEXT["glitch-4"]["side.chair.label"], x: 450, y: 450, r: 110, time: 8, reward: "life",
      hint: { at: 40, from: CAST.gaika, text: TEXT["glitch-4"]["side.chair.hint.text"] } },
    { id: "boltik", type: "rescue", title: TEXT["glitch-4"]["side.boltik.title"], done: TEXT["glitch-4"]["side.boltik.done"], x: 3300, y: 1780,
      name: TEXT["glitch-4"]["side.boltik.name"], hull: "medium", weapon: "tesla", module: "shield", palette: 3, reward: "ally",
      hint: { at: 70, from: CAST.gaika, text: TEXT["glitch-4"]["side.boltik.hint.text"] },
      guards: [e("scout", 3150, 1740)] },
    { id: "drones", type: "bounty", title: TEXT["glitch-4"]["side.drones.title"], done: TEXT["glitch-4"]["side.drones.done"], enemies: ["drone"], count: 3, itemLabel: TEXT["glitch-4"]["side.drones.itemLabel"], reward: "droneMedic",
      hint: { at: 25, from: CAST.gaika, text: TEXT["glitch-4"]["side.drones.hint.text"] } }
  ],
  "glitch-5": [
    { id: "floppies", type: "collect", title: TEXT["glitch-5"]["side.floppies.title"], done: TEXT["glitch-5"]["side.floppies.done"], item: "floppy", itemLabel: TEXT["glitch-5"]["side.floppies.itemLabel"],
      x: 300, y: 950, items: [p(300, 950), p(2250, 874), p(5100, 474)], reward: "regen",
      hint: { at: 6, from: CAST.gaika, text: TEXT["glitch-5"]["side.floppies.hint.text"] } },
    { id: "cache", type: "cache", title: TEXT["glitch-5"]["side.cache.title"], done: TEXT["glitch-5"]["side.cache.done"], x: 3400, y: 950, reward: "life",
      hint: { at: 40, from: CAST.gaika, text: TEXT["glitch-5"]["side.cache.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["glitch-5"]["side.ace.title"], done: TEXT["glitch-5"]["side.ace.done"], x: 700, y: 250,
      base: "trickster", name: TEXT["glitch-5"]["side.ace.name"], health: 14, radius: 300, reward: "strike",
      hint: { at: 3, from: CAST.gaika, text: TEXT["glitch-5"]["side.ace.hint.text"] } },
    { id: "drones", type: "bounty", title: TEXT["glitch-5"]["side.drones.title"], done: TEXT["glitch-5"]["side.drones.done"], enemies: ["drone"], count: 4, itemLabel: TEXT["glitch-5"]["side.drones.itemLabel"], reward: "droneShield",
      hint: { at: 20, from: CAST.kronverk, text: TEXT["glitch-5"]["side.drones.hint.text"] } }
  ],
  "glitch-6": [
    { id: "nodes", type: "sabotage", title: TEXT["glitch-6"]["side.nodes.title"], done: TEXT["glitch-6"]["side.nodes.done"], label: TEXT["glitch-6"]["side.nodes.label"], style: "ammo",
      targets: [p(330, 520), p(2870, 520)], reward: "sabotage",
      hint: { at: 10, from: CAST.gaika, text: TEXT["glitch-6"]["side.nodes.hint.text"] } },
    { id: "heavies", type: "bounty", title: TEXT["glitch-6"]["side.heavies.title"], done: TEXT["glitch-6"]["side.heavies.done"], enemies: ["heavy"], count: 2, itemLabel: TEXT["glitch-6"]["side.heavies.itemLabel"], reward: "droneShield",
      hint: { at: 62, from: CAST.kronverk, text: TEXT["glitch-6"]["side.heavies.hint.text"] } },
    { id: "patches", type: "collect", title: TEXT["glitch-6"]["side.patches.title"], done: TEXT["glitch-6"]["side.patches.done"], item: "floppy", itemLabel: TEXT["glitch-6"]["side.patches.itemLabel"],
      x: 1000, y: 300, items: [p(1000, 300), p(2200, 2100), p(2800, 1300)], reward: "regen",
      hint: { at: 20, from: CAST.gaika, text: TEXT["glitch-6"]["side.patches.hint.text"] } },
    { id: "backup", type: "hold", title: TEXT["glitch-6"]["side.backup.title"], done: TEXT["glitch-6"]["side.backup.done"], label: TEXT["glitch-6"]["side.backup.label"], x: 600, y: 1200, r: 120, time: 8, reward: "life",
      hint: { at: 35, from: CAST.gaika, text: TEXT["glitch-6"]["side.backup.hint.text"] } }
  ],
  "glitch-7": [
    { id: "shards", type: "collect", title: TEXT["glitch-7"]["side.shards.title"], done: TEXT["glitch-7"]["side.shards.done"], item: "floppy", itemLabel: TEXT["glitch-7"]["side.shards.itemLabel"],
      x: 400, y: 1384, items: [p(400, 1384), p(2000, 1244), p(1400, 964)], reward: "regen",
      hint: { at: 10, from: CAST.gaika, text: TEXT["glitch-7"]["side.shards.hint.text"] } },
    { id: "cache", type: "cache", title: TEXT["glitch-7"]["side.cache.title"], done: TEXT["glitch-7"]["side.cache.done"], x: 150, y: 1534, reward: "life",
      hint: { at: 25, from: CAST.kronverk, text: TEXT["glitch-7"]["side.cache.hint.text"] } },
    { id: "ace", type: "ace", title: TEXT["glitch-7"]["side.ace.title"], done: TEXT["glitch-7"]["side.ace.done"], x: 2600, y: 300,
      base: "trickster", name: TEXT["glitch-7"]["side.ace.name"], health: 16, radius: 400, reward: "strike",
      hint: { at: 15, from: CAST.gaika, text: TEXT["glitch-7"]["side.ace.hint.text"] } },
    { id: "drones", type: "bounty", title: TEXT["glitch-7"]["side.drones.title"], done: TEXT["glitch-7"]["side.drones.done"], enemies: ["drone"], count: 4, itemLabel: TEXT["glitch-7"]["side.drones.itemLabel"], reward: "droneInterceptor",
      hint: { at: 40, from: CAST.kronverk, text: TEXT["glitch-7"]["side.drones.hint.text"] } }
  ]
};

// Ещё по два задания на каждую миссию первых трёх миров и по четыре — в «Рождестве».
// Новые виды: hold (удержать место), bounty (охота за наградой — без места на карте), sabotage (взорвать постройки).
const MORE_SIDE_QUESTS = {
  "forest-1": [
    { id: "tower", type: "hold", title: TEXT["forest-1"]["side.tower.title"], done: TEXT["forest-1"]["side.tower.done"], label: TEXT["forest-1"]["side.tower.label"], x: 420, y: 220, r: 120, time: 10, reward: "regen",
      hint: { at: 95, from: CAST.bor, text: TEXT["forest-1"]["side.tower.hint.text"] },
      guards: [e("scout", 600, 260), e("trooper", 420, 420)] },
    { id: "scouts", type: "bounty", title: TEXT["forest-1"]["side.scouts.title"], done: TEXT["forest-1"]["side.scouts.done"], enemies: ["scout"], count: 6, itemLabel: TEXT["forest-1"]["side.scouts.itemLabel"], reward: "weaken",
      hint: { at: 35, from: CAST.gaika, text: TEXT["forest-1"]["side.scouts.hint.text"] } }
  ],
  "forest-2": [
    { id: "fuel", type: "sabotage", title: TEXT["forest-2"]["side.fuel.title"], done: TEXT["forest-2"]["side.fuel.done"], label: TEXT["forest-2"]["side.fuel.label"], targets: [p(470, 2600), p(640, 2650)], reward: "sabotage",
      hint: { at: 80, from: CAST.gaika, text: TEXT["forest-2"]["side.fuel.hint.text"] },
      guards: [e("trooper", 560, 2480), e("scout", 760, 2560)] },
    { id: "heavies", type: "bounty", title: TEXT["forest-2"]["side.heavies.title"], done: TEXT["forest-2"]["side.heavies.done"], enemies: ["heavy"], count: 3, itemLabel: TEXT["forest-2"]["side.heavies.itemLabel"], reward: "droneShield",
      hint: { at: 30, from: CAST.bor, text: TEXT["forest-2"]["side.heavies.hint.text"] } }
  ],
  "forest-3": [
    { id: "fork", type: "hold", title: TEXT["forest-3"]["side.fork.title"], done: TEXT["forest-3"]["side.fork.done"], label: TEXT["forest-3"]["side.fork.label"], x: 2660, y: 2620, r: 120, time: 10, reward: "intel",
      hint: { at: 90, from: CAST.gaika, text: TEXT["forest-3"]["side.fork.hint.text"] },
      guards: [e("trooper", 2500, 2560), e("shotgun", 2820, 2560)] },
    { id: "troopers", type: "bounty", title: TEXT["forest-3"]["side.troopers.title"], done: TEXT["forest-3"]["side.troopers.done"], enemies: ["trooper"], count: 5, itemLabel: TEXT["forest-3"]["side.troopers.itemLabel"], reward: "droneMedic",
      hint: { at: 30, from: CAST.bor, text: TEXT["forest-3"]["side.troopers.hint.text"] } }
  ],
  "forest-4": [
    { id: "ammo", type: "sabotage", title: TEXT["forest-4"]["side.ammo.title"], done: TEXT["forest-4"]["side.ammo.done"], label: TEXT["forest-4"]["side.ammo.label"], style: "ammo", itemLabel: TEXT["forest-4"]["side.ammo.itemLabel"],
      targets: [p(1320, 1460), p(1460, 1470), p(1390, 1580)], reward: "sabotage",
      hint: { at: 70, from: CAST.ezh, text: TEXT["forest-4"]["side.ammo.hint.text"] },
      guards: [e("trooper", 1250, 1350), e("tesla", 1550, 1600)] },
    { id: "snipers", type: "bounty", title: TEXT["forest-4"]["side.snipers.title"], done: TEXT["forest-4"]["side.snipers.done"], enemies: ["sniper"], count: 2, itemLabel: TEXT["forest-4"]["side.snipers.itemLabel"], reward: "weaken",
      hint: { at: 30, from: CAST.strizh, text: TEXT["forest-4"]["side.snipers.hint.text"] } }
  ],
  "forest-5": [
    { id: "mill", type: "hold", title: TEXT["forest-5"]["side.mill.title"], done: TEXT["forest-5"]["side.mill.done"], label: TEXT["forest-5"]["side.mill.label"], x: 260, y: 1940, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 90, from: CAST.gaika, text: TEXT["forest-5"]["side.mill.hint.text"] },
      guards: [e("scout", 420, 1850), e("trooper", 300, 2120)] },
    { id: "turrets", type: "bounty", title: TEXT["forest-5"]["side.turrets.title"], done: TEXT["forest-5"]["side.turrets.done"], enemies: ["turret"], count: 3, itemLabel: TEXT["forest-5"]["side.turrets.itemLabel"], reward: "weaken",
      hint: { at: 30, from: CAST.ezh, text: TEXT["forest-5"]["side.turrets.hint.text"] } }
  ],
  "forest-6": [
    { id: "fuel", type: "sabotage", title: TEXT["forest-6"]["side.fuel.title"], done: TEXT["forest-6"]["side.fuel.done"], label: TEXT["forest-6"]["side.fuel.label"], targets: [p(2840, 1230), p(2870, 1400)], reward: "bossDisarm", disarm: "ram",
      hint: { at: 40, from: CAST.gaika, text: TEXT["forest-6"]["side.fuel.hint.text"] },
      guards: [e("trooper", 2700, 1300), e("torcher", 2750, 1480)] },
    { id: "camp", type: "bounty", title: TEXT["forest-6"]["side.camp.title"], done: TEXT["forest-6"]["side.camp.done"], enemies: ["torcher", "scout", "trooper"], count: 6, itemLabel: TEXT["forest-6"]["side.camp.itemLabel"], reward: "droneInterceptor",
      hint: { at: 20, from: CAST.bor, text: TEXT["forest-6"]["side.camp.hint.text"] } }
  ],
  "desert-1": [
    { id: "well", type: "hold", title: TEXT["desert-1"]["side.well.title"], done: TEXT["desert-1"]["side.well.done"], label: TEXT["desert-1"]["side.well.label"], x: 260, y: 260, r: 120, time: 10, reward: "intel",
      hint: { at: 90, from: CAST.soyka, text: TEXT["desert-1"]["side.well.hint.text"] },
      guards: [e("scout", 450, 300), e("shotgun", 300, 460)] },
    { id: "turrets", type: "bounty", title: TEXT["desert-1"]["side.turrets.title"], done: TEXT["desert-1"]["side.turrets.done"], enemies: ["turret"], count: 3, itemLabel: TEXT["desert-1"]["side.turrets.itemLabel"], reward: "droneShield",
      hint: { at: 30, from: CAST.gaika, text: TEXT["desert-1"]["side.turrets.hint.text"] } }
  ],
  "desert-2": [
    { id: "fuel", type: "sabotage", title: TEXT["desert-2"]["side.fuel.title"], done: TEXT["desert-2"]["side.fuel.done"], label: TEXT["desert-2"]["side.fuel.label"], targets: [p(2980, 230), p(3150, 260)], reward: "sabotage",
      hint: { at: 70, from: CAST.gaika, text: TEXT["desert-2"]["side.fuel.hint.text"] },
      guards: [e("trooper", 3060, 400), e("scout", 2850, 350)] },
    { id: "howitzers", type: "bounty", title: TEXT["desert-2"]["side.howitzers.title"], done: TEXT["desert-2"]["side.howitzers.done"], enemies: ["howitzer"], count: 2, itemLabel: TEXT["desert-2"]["side.howitzers.itemLabel"], reward: "life",
      hint: { at: 35, from: CAST.soyka, text: TEXT["desert-2"]["side.howitzers.hint.text"] } }
  ],
  "desert-3": [
    { id: "tower", type: "hold", title: TEXT["desert-3"]["side.tower.title"], done: TEXT["desert-3"]["side.tower.done"], label: TEXT["desert-3"]["side.tower.label"], x: 260, y: 260, r: 120, time: 10, reward: "droneGunner",
      hint: { at: 100, from: CAST.soyka, text: TEXT["desert-3"]["side.tower.hint.text"] },
      guards: [e("trooper", 450, 260), e("scout", 260, 450)] },
    { id: "troopers", type: "bounty", title: TEXT["desert-3"]["side.troopers.title"], done: TEXT["desert-3"]["side.troopers.done"], enemies: ["trooper"], count: 8, itemLabel: TEXT["desert-3"]["side.troopers.itemLabel"], reward: "weaken",
      hint: { at: 30, from: CAST.gaika, text: TEXT["desert-3"]["side.troopers.hint.text"] } }
  ],
  "desert-4": [
    { id: "powder", type: "sabotage", title: TEXT["desert-4"]["side.powder.title"], done: TEXT["desert-4"]["side.powder.done"], label: TEXT["desert-4"]["side.powder.label"], style: "ammo", itemLabel: TEXT["desert-4"]["side.powder.itemLabel"],
      targets: [p(1260, 2820), p(1400, 2840), p(1330, 2930)], reward: "sabotage",
      hint: { at: 80, from: CAST.ezh, text: TEXT["desert-4"]["side.powder.hint.text"] },
      guards: [e("trooper", 1200, 2700), e("shotgun", 1480, 2720)] },
    { id: "howitzers", type: "bounty", title: TEXT["desert-4"]["side.howitzers.title"], done: TEXT["desert-4"]["side.howitzers.done"], enemies: ["howitzer"], count: 3, itemLabel: TEXT["desert-4"]["side.howitzers.itemLabel"], reward: "droneInterceptor",
      hint: { at: 30, from: CAST.gaika, text: TEXT["desert-4"]["side.howitzers.hint.text"] } }
  ],
  "desert-5": [
    { id: "beacon", type: "hold", title: TEXT["desert-5"]["side.beacon.title"], done: TEXT["desert-5"]["side.beacon.done"], label: TEXT["desert-5"]["side.beacon.label"], x: 4200, y: 1900, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 90, from: CAST.soyka, text: TEXT["desert-5"]["side.beacon.hint.text"] },
      guards: [e("trooper", 4050, 1850), e("torcher", 4150, 2100)] },
    { id: "fast", type: "bounty", title: TEXT["desert-5"]["side.fast.title"], done: TEXT["desert-5"]["side.fast.done"], enemies: ["scout", "torcher"], count: 5, itemLabel: TEXT["desert-5"]["side.fast.itemLabel"], reward: "weaken",
      hint: { at: 30, from: CAST.gaika, text: TEXT["desert-5"]["side.fast.hint.text"] } }
  ],
  "desert-6": [
    { id: "fuel", type: "sabotage", title: TEXT["desert-6"]["side.fuel.title"], done: TEXT["desert-6"]["side.fuel.done"], label: TEXT["desert-6"]["side.fuel.label"], targets: [p(3200, 560), p(3240, 720)], reward: "bossDisarm", disarm: "ring",
      hint: { at: 25, from: CAST.gaika, text: TEXT["desert-6"]["side.fuel.hint.text"] },
      guards: [e("trooper", 3050, 650), e("scout", 3100, 820)] },
    { id: "support", type: "bounty", title: TEXT["desert-6"]["side.support.title"], done: TEXT["desert-6"]["side.support.done"], enemies: ["scout", "trooper", "torcher", "heavy"], count: 8, itemLabel: TEXT["desert-6"]["side.support.itemLabel"], reward: "droneMedic",
      hint: { at: 40, from: CAST.soyka, text: TEXT["desert-6"]["side.support.hint.text"] } }
  ],
  "winter-1": [
    { id: "meteo", type: "hold", title: TEXT["winter-1"]["side.meteo.title"], done: TEXT["winter-1"]["side.meteo.done"], label: TEXT["winter-1"]["side.meteo.label"], x: 3950, y: 2200, r: 120, time: 10, reward: "droneMedic", emit: "meteo",
      hint: { at: 80, from: CAST.buryi, text: TEXT["winter-1"]["side.meteo.hint.text"] },
      guards: [e("trooper", 3800, 2150), e("drone", 4100, 2000)] },
    { id: "drones", type: "bounty", title: TEXT["winter-1"]["side.drones.title"], done: TEXT["winter-1"]["side.drones.done"], enemies: ["drone"], count: 6, itemLabel: TEXT["winter-1"]["side.drones.itemLabel"], reward: "weaken",
      hint: { at: 25, from: CAST.gaika, text: TEXT["winter-1"]["side.drones.hint.text"] } }
  ],
  "winter-2": [
    { id: "fuel", type: "sabotage", title: TEXT["winter-2"]["side.fuel.title"], done: TEXT["winter-2"]["side.fuel.done"], label: TEXT["winter-2"]["side.fuel.label"], targets: [p(380, 230), p(540, 250)], reward: "sabotage",
      hint: { at: 60, from: CAST.buryi, text: TEXT["winter-2"]["side.fuel.hint.text"] },
      guards: [e("trooper", 460, 420), e("scout", 650, 300)] },
    { id: "drones", type: "bounty", title: TEXT["winter-2"]["side.drones.title"], done: TEXT["winter-2"]["side.drones.done"], enemies: ["drone"], count: 5, itemLabel: TEXT["winter-2"]["side.drones.itemLabel"], reward: "weaken",
      hint: { at: 25, from: CAST.strizh, text: TEXT["winter-2"]["side.drones.hint.text"] } }
  ],
  "winter-3": [
    { id: "tower", type: "hold", title: TEXT["winter-3"]["side.tower.title"], done: TEXT["winter-3"]["side.tower.done"], label: TEXT["winter-3"]["side.tower.label"], x: 980, y: 2180, r: 120, time: 10, reward: "droneMedic", emit: "towerFlare",
      hint: { at: 70, from: CAST.ezh, text: TEXT["winter-3"]["side.tower.hint.text"] } },
    { id: "fast", type: "bounty", title: TEXT["winter-3"]["side.fast.title"], done: TEXT["winter-3"]["side.fast.done"], enemies: ["torcher", "ricochet"], count: 7, itemLabel: TEXT["winter-3"]["side.fast.itemLabel"], reward: "droneScout",
      hint: { at: 30, from: CAST.buryi, text: TEXT["winter-3"]["side.fast.hint.text"] } }
  ],
  "winter-4": [
    { id: "fuel", type: "sabotage", title: TEXT["winter-4"]["side.fuel.title"], done: TEXT["winter-4"]["side.fuel.done"], label: TEXT["winter-4"]["side.fuel.label"], targets: [p(230, 1050), p(270, 1210)], reward: "sabotage",
      hint: { at: 50, from: CAST.gaika, text: TEXT["winter-4"]["side.fuel.hint.text"] },
      guards: [e("trooper", 420, 1100), e("scout", 350, 1300)] },
    { id: "snipers", type: "bounty", title: TEXT["winter-4"]["side.snipers.title"], done: TEXT["winter-4"]["side.snipers.done"], enemies: ["sniperIce"], count: 2, itemLabel: TEXT["winter-4"]["side.snipers.itemLabel"], reward: "weaken",
      hint: { at: 30, from: CAST.bor, text: TEXT["winter-4"]["side.snipers.hint.text"] } }
  ],
  "winter-5": [
    { id: "relay", type: "hold", title: TEXT["winter-5"]["side.relay.title"], done: TEXT["winter-5"]["side.relay.done"], label: TEXT["winter-5"]["side.relay.label"], x: 2420, y: 2780, r: 120, time: 10, reward: "intel",
      hint: { at: 80, from: CAST.gaika, text: TEXT["winter-5"]["side.relay.hint.text"] },
      guards: [e("trooper", 2300, 2650), e("drone", 2600, 2600)] },
    { id: "drones", type: "bounty", title: TEXT["winter-5"]["side.drones.title"], done: TEXT["winter-5"]["side.drones.done"], enemies: ["drone"], count: 8, itemLabel: TEXT["winter-5"]["side.drones.itemLabel"], reward: "droneScout",
      hint: { at: 30, from: CAST.buryi, text: TEXT["winter-5"]["side.drones.hint.text"] } }
  ],
  "winter-6": [
    { id: "fuel", type: "sabotage", title: TEXT["winter-6"]["side.fuel.title"], done: TEXT["winter-6"]["side.fuel.done"], label: TEXT["winter-6"]["side.fuel.label"], targets: [p(3180, 560), p(3220, 720)], reward: "bossDisarm", disarm: "drones",
      hint: { at: 20, from: CAST.gaika, text: TEXT["winter-6"]["side.fuel.hint.text"] },
      guards: [e("trooper", 3050, 650), e("drone", 3100, 800)] },
    { id: "swarm", type: "bounty", title: TEXT["winter-6"]["side.swarm.title"], done: TEXT["winter-6"]["side.swarm.done"], enemies: ["drone"], count: 12, itemLabel: TEXT["winter-6"]["side.swarm.itemLabel"], every: 2, reward: "weaken",
      hint: { at: 30, from: CAST.buryi, text: TEXT["winter-6"]["side.swarm.hint.text"] } }
  ],
  "xmas-1": [
    { id: "snegir", type: "rescue", title: TEXT["xmas-1"]["side.snegir.title"], done: TEXT["xmas-1"]["side.snegir.done"], x: 700, y: 2050,
      name: TEXT["xmas-1"]["side.snegir.name"], hull: "light", weapon: "tweens", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.tikhon, text: TEXT["xmas-1"]["side.snegir.hint.text"] },
      guards: [e("scout", 850, 1950), e("trooper", 600, 1900)] },
    { id: "lanterns", type: "collect", title: TEXT["xmas-1"]["side.lanterns.title"], done: TEXT["xmas-1"]["side.lanterns.done"], item: "lantern", itemLabel: TEXT["xmas-1"]["side.lanterns.itemLabel"],
      x: 2200, y: 420, items: [p(2200, 420), p(3900, 2050), p(1650, 2150)], reward: "regen",
      hint: { at: 45, from: CAST.tikhon, text: TEXT["xmas-1"]["side.lanterns.hint.text"] } },
    { id: "belfry", type: "hold", title: TEXT["xmas-1"]["side.belfry.title"], done: TEXT["xmas-1"]["side.belfry.done"], label: TEXT["xmas-1"]["side.belfry.label"], x: 3300, y: 520, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 80, from: CAST.bor, text: TEXT["xmas-1"]["side.belfry.hint.text"] } },
    { id: "snowmen", type: "bounty", title: TEXT["xmas-1"]["side.snowmen.title"], done: TEXT["xmas-1"]["side.snowmen.done"], enemies: ["snowman"], count: 3, itemLabel: TEXT["xmas-1"]["side.snowmen.itemLabel"], reward: "droneScout",
      hint: { at: 30, from: CAST.gaika, text: TEXT["xmas-1"]["side.snowmen.hint.text"] } }
  ],
  "xmas-2": [
    { id: "toys", type: "cache", title: TEXT["xmas-2"]["side.toys.title"], done: TEXT["xmas-2"]["side.toys.done"], item: "cache", x: 320, y: 320, reward: "life",
      hint: { at: 25, from: CAST.tikhon, text: TEXT["xmas-2"]["side.toys.hint.text"] },
      guards: [e("trooper", 480, 380), e("scout", 340, 520)] },
    { id: "fuel", type: "sabotage", title: TEXT["xmas-2"]["side.fuel.title"], done: TEXT["xmas-2"]["side.fuel.done"], label: TEXT["xmas-2"]["side.fuel.label"], targets: [p(2950, 420), p(3100, 520), p(2930, 600)], reward: "sabotage",
      hint: { at: 55, from: CAST.gaika, text: TEXT["xmas-2"]["side.fuel.hint.text"] },
      guards: [e("trooper", 2800, 500), e("torcher", 3100, 700)] },
    { id: "torchers", type: "bounty", title: TEXT["xmas-2"]["side.torchers.title"], done: TEXT["xmas-2"]["side.torchers.done"], enemies: ["torcher"], count: 4, itemLabel: TEXT["xmas-2"]["side.torchers.itemLabel"], reward: "droneShield",
      hint: { at: 35, from: CAST.tikhon, text: TEXT["xmas-2"]["side.torchers.hint.text"] } },
    { id: "shchegol", type: "rescue", title: TEXT["xmas-2"]["side.shchegol.title"], done: TEXT["xmas-2"]["side.shchegol.done"], x: 3000, y: 2420,
      name: TEXT["xmas-2"]["side.shchegol.name"], hull: "medium", weapon: "smoke", module: "shield", reward: "ally",
      hint: { at: 70, from: CAST.bor, text: TEXT["xmas-2"]["side.shchegol.hint.text"] },
      guards: [e("scout", 2850, 2350), e("trooper", 3100, 2300)] }
  ],
  "xmas-3": [
    { id: "post", type: "hold", title: TEXT["xmas-3"]["side.post.title"], done: TEXT["xmas-3"]["side.post.done"], label: TEXT["xmas-3"]["side.post.label"], x: 3400, y: 440, r: 120, time: 12, reward: "life",
      hint: { at: 40, from: CAST.tikhon, text: TEXT["xmas-3"]["side.post.hint.text"] },
      guards: [e("trooper", 3250, 520), e("snowman", 3550, 560)] },
    { id: "radio", type: "outpost", title: TEXT["xmas-3"]["side.radio.title"], done: TEXT["xmas-3"]["side.radio.done"], x: 330, y: 330, reward: "intel",
      hint: { at: 25, from: CAST.gaika, text: TEXT["xmas-3"]["side.radio.hint.text"] },
      guards: [e("trooper", 480, 420), e("sniperIce", 300, 520)] },
    { id: "drones", type: "bounty", title: TEXT["xmas-3"]["side.drones.title"], done: TEXT["xmas-3"]["side.drones.done"], enemies: ["drone"], count: 6, itemLabel: TEXT["xmas-3"]["side.drones.itemLabel"], reward: "weaken",
      hint: { at: 55, from: CAST.gaika, text: TEXT["xmas-3"]["side.drones.hint.text"] } },
    { id: "klest", type: "rescue", title: TEXT["xmas-3"]["side.klest.title"], done: TEXT["xmas-3"]["side.klest.done"], x: 3700, y: 2760,
      name: TEXT["xmas-3"]["side.klest.name"], hull: "light", weapon: "scatter", module: "dash", reward: "ally",
      hint: { at: 70, from: CAST.bor, text: TEXT["xmas-3"]["side.klest.hint.text"] },
      guards: [e("scout", 3550, 2700), e("trooper", 3750, 2600)] }
  ],
  "xmas-4": [
    { id: "lodge", type: "cache", title: TEXT["xmas-4"]["side.lodge.title"], done: TEXT["xmas-4"]["side.lodge.done"], x: 900, y: 420, reward: "life",
      hint: { at: 20, from: CAST.tikhon, text: TEXT["xmas-4"]["side.lodge.hint.text"] },
      guards: [e("trooper", 1050, 480), e("scout", 800, 560)] },
    { id: "fuel", type: "sabotage", title: TEXT["xmas-4"]["side.fuel.title"], done: TEXT["xmas-4"]["side.fuel.done"], label: TEXT["xmas-4"]["side.fuel.label"], targets: [p(3330, 2260), p(3500, 2200)], reward: "sabotage",
      hint: { at: 60, from: CAST.gaika, text: TEXT["xmas-4"]["side.fuel.hint.text"] },
      guards: [e("trooper", 3350, 2050), e("snowman", 3550, 2350)] },
    { id: "mortars", type: "bounty", title: TEXT["xmas-4"]["side.mortars.title"], done: TEXT["xmas-4"]["side.mortars.done"], enemies: ["mortar"], count: 2, itemLabel: TEXT["xmas-4"]["side.mortars.itemLabel"], reward: "droneMedic",
      hint: { at: 30, from: CAST.bor, text: TEXT["xmas-4"]["side.mortars.hint.text"] } },
    { id: "glade", type: "hold", title: TEXT["xmas-4"]["side.glade.title"], done: TEXT["xmas-4"]["side.glade.done"], label: TEXT["xmas-4"]["side.glade.label"], x: 1500, y: 2100, r: 120, time: 10, reward: "intel",
      hint: { at: 90, from: CAST.tikhon, text: TEXT["xmas-4"]["side.glade.hint.text"] },
      guards: [e("scout", 1650, 2000)] }
  ],
  "xmas-5": [
    { id: "sviristel", type: "rescue", title: TEXT["xmas-5"]["side.sviristel.title"], done: TEXT["xmas-5"]["side.sviristel.done"], x: 330, y: 2600,
      name: TEXT["xmas-5"]["side.sviristel.name"], hull: "light", weapon: "hornet", module: "dash", reward: "ally",
      hint: { at: 20, from: CAST.ezh, text: TEXT["xmas-5"]["side.sviristel.hint.text"] },
      guards: [e("scout", 500, 2500), e("trooper", 300, 2400)] },
    { id: "ace", type: "ace", title: TEXT["xmas-5"]["side.ace.title"], done: TEXT["xmas-5"]["side.ace.done"], x: 3500, y: 2500,
      base: "mortar", name: TEXT["xmas-5"]["side.ace.name"], health: 16, reward: "strike",
      hint: { at: 50, from: CAST.tikhon, text: TEXT["xmas-5"]["side.ace.hint.text"] } },
    { id: "lanterns", type: "collect", title: TEXT["xmas-5"]["side.lanterns.title"], done: TEXT["xmas-5"]["side.lanterns.done"], item: "lantern", itemLabel: TEXT["xmas-5"]["side.lanterns.itemLabel"],
      x: 330, y: 250, items: [p(330, 250), p(1900, 250), p(3500, 250)], reward: "regen",
      hint: { at: 35, from: CAST.tikhon, text: TEXT["xmas-5"]["side.lanterns.hint.text"] } },
    { id: "snowmen", type: "bounty", title: TEXT["xmas-5"]["side.snowmen.title"], done: TEXT["xmas-5"]["side.snowmen.done"], enemies: ["snowman"], count: 4, itemLabel: TEXT["xmas-5"]["side.snowmen.itemLabel"], reward: "droneShield",
      hint: { at: 25, from: CAST.ezh, text: TEXT["xmas-5"]["side.snowmen.hint.text"] } }
  ],
  "xmas-6": [
    { id: "fireworks", type: "cache", title: TEXT["xmas-6"]["side.fireworks.title"], done: TEXT["xmas-6"]["side.fireworks.done"], x: 330, y: 330, reward: "life",
      hint: { at: 12, from: CAST.tikhon, text: TEXT["xmas-6"]["side.fireworks.hint.text"] },
      guards: [e("trooper", 480, 300), e("snowman", 300, 520)] },
    { id: "zyablik", type: "rescue", title: TEXT["xmas-6"]["side.zyablik.title"], done: TEXT["xmas-6"]["side.zyablik.done"], x: 3120, y: 2450,
      name: TEXT["xmas-6"]["side.zyablik.name"], hull: "heavy", weapon: "scatter", module: "shield", reward: "ally",
      hint: { at: 20, from: CAST.bor, text: TEXT["xmas-6"]["side.zyablik.hint.text"] },
      guards: [e("scout", 2950, 2400), e("trooper", 3150, 2250)] },
  ],
  "factory-1": [
    { id: "turrets", type: "bounty", title: TEXT["factory-1"]["side.turrets.title"], done: TEXT["factory-1"]["side.turrets.done"], enemies: ["turret"], count: 4, itemLabel: TEXT["factory-1"]["side.turrets.itemLabel"], reward: "weaken",
      hint: { at: 10, from: CAST.gaika, text: TEXT["factory-1"]["side.turrets.hint.text"] } }
  ],
  "factory-2": [
    { id: "archive", type: "hold", title: TEXT["factory-2"]["side.archive.title"], done: TEXT["factory-2"]["side.archive.done"], label: TEXT["factory-2"]["side.archive.label"], x: 300, y: 1100, r: 120, time: 10, reward: "droneMedic",
      hint: { at: 50, from: CAST.kronverk, text: TEXT["factory-2"]["side.archive.hint.text"] } },
    { id: "repairers", type: "bounty", title: TEXT["factory-2"]["side.repairers.title"], done: TEXT["factory-2"]["side.repairers.done"], enemies: ["repairer"], count: 2, itemLabel: TEXT["factory-2"]["side.repairers.itemLabel"], reward: "droneInterceptor",
      hint: { at: 70, from: CAST.gaika, text: TEXT["factory-2"]["side.repairers.hint.text"] } }
  ],
  "factory-3": [
    { id: "canisters", type: "collect", title: TEXT["factory-3"]["side.canisters.title"], done: TEXT["factory-3"]["side.canisters.done"], item: "canister", itemLabel: TEXT["factory-3"]["side.canisters.itemLabel"],
      x: 600, y: 150, items: [p(600, 150), p(2300, 2450), p(4400, 2450)], reward: "regen",
      hint: { at: 30, from: CAST.strizh, text: TEXT["factory-3"]["side.canisters.hint.text"] } },
    { id: "heavies", type: "bounty", title: TEXT["factory-3"]["side.heavies.title"], done: TEXT["factory-3"]["side.heavies.done"], enemies: ["heavy"], count: 3, itemLabel: TEXT["factory-3"]["side.heavies.itemLabel"], reward: "weaken",
      hint: { at: 25, from: CAST.bor, text: TEXT["factory-3"]["side.heavies.hint.text"] } }
  ],
  "factory-4": [
    { id: "ladles", type: "sabotage", title: TEXT["factory-4"]["side.ladles.title"], done: TEXT["factory-4"]["side.ladles.done"], label: TEXT["factory-4"]["side.ladles.label"], targets: [p(300, 1500), p(300, 1700)], reward: "sabotage",
      hint: { at: 40, from: CAST.gaika, text: TEXT["factory-4"]["side.ladles.hint.text"] },
      guards: [e("trooper", 450, 1600)] },
    { id: "rammers", type: "bounty", title: TEXT["factory-4"]["side.rammers.title"], done: TEXT["factory-4"]["side.rammers.done"], enemies: ["rammer"], count: 2, itemLabel: TEXT["factory-4"]["side.rammers.itemLabel"], reward: "weaken",
      hint: { at: 60, from: CAST.ezh, text: TEXT["factory-4"]["side.rammers.hint.text"] } }
  ],
  "factory-5": [
    { id: "panels", type: "sabotage", title: TEXT["factory-5"]["side.panels.title"], done: TEXT["factory-5"]["side.panels.done"], label: TEXT["factory-5"]["side.panels.label"], targets: [p(1100, 250), p(1300, 250)], reward: "sabotage", emit: "pressesOff",
      hint: { at: 25, from: CAST.kronverk, text: TEXT["factory-5"]["side.panels.hint.text"] },
      guards: [e("trooper", 1200, 400)] },
    { id: "drones", type: "bounty", title: TEXT["factory-5"]["side.drones.title"], done: TEXT["factory-5"]["side.drones.done"], enemies: ["drone"], count: 3, itemLabel: TEXT["factory-5"]["side.drones.itemLabel"], reward: "droneInterceptor",
      hint: { at: 40, from: CAST.gaika, text: TEXT["factory-5"]["side.drones.hint.text"] } }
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
    side = false, ledges = [], lifts = [], sideSpans = null, conveyors = [], viewHeight, islands = null, teleports = [], trees = [], pixel = 0, flippable = false,
    ghosts = false } = spec;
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
    // Сбой «копирует» декор (L6, «Вход»): блоки на миг перекрашиваются, рядом проступают их копии (render-sim.js)
    ...(ghosts ? { ghosts: true } : {}),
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
  title: TEXT["glitch-1"].title,
  brief: TEXT["glitch-1"].brief,
  story: [
    TEXT["glitch-1"]["story[0]"],
    TEXT["glitch-1"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-1"].storyAfter,
  lives: 4,
  star3: { type: "time", value: 330 }, fullFight: { star3: { type: "time", value: 360 } },
  map: simMap({
    id: "glitch-1", label: TEXT["glitch-1"]["map.label"], width: 3600, height: 2400, glitch: 0.25, ghosts: true,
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
  objective: { type: "eliminate", victory: TEXT["glitch-1"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["glitch-1"]["messages[0].text"] },
    { at: 5, from: CAST.kronverk, text: TEXT["glitch-1"]["messages[1].text"] },
    { at: 18, from: CAST.kronverk, text: TEXT["glitch-1"]["messages[2].text"] }
  ],
  waves: [
    // Стрельбище
    { at: 0, enemies: [e("turret", 950, 600), e("turret", 950, 1800), more("scout", 900, 1200, "guard", 400)] },
    // Лабиринт
    { at: 0, enemies: [e("trooper", 1700, 700, "guard", 380), more("scout", 1600, 1700, "guard", 380), e("shotgun", 2050, 1200, "guard", 320)] },
    { zone: { x: 1150, y: 1200, r: 220 }, checkpoint: p(1000, 1200), from: CAST.kronverk, text: TEXT["glitch-1"]["waves[2].text"], enemies: [] },
    // Арена
    { at: 0, enemies: [
      more("trooper", 3000, 1000, "guard", 420), e("heavy", 3250, 1450, "guard", 420), e("scout", 3100, 600, "guard", 420),
      e("mortar", 3300, 1850, "guard", 450)
    ] },
    { zone: { x: 2250, y: 1200, r: 520 }, checkpoint: p(2200, 1200), from: CAST.gaika, text: TEXT["glitch-1"]["waves[4].text"], enemies: [] },
    { zone: { x: 2600, y: 1200, r: 300 }, from: CAST.gaika, text: TEXT["glitch-1"]["waves[5].text"], enemies: [],
      allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 2560, y: 1050 }] },
    { zone: { x: 2900, y: 1200, r: 320 }, delay: 6, text: TEXT["glitch-1"]["waves[6].text"], enemies: [e("trooper", 3500, 300, "hunt"), e("scout", 3500, 2100, "hunt")] },
    { zone: { x: 2900, y: 1200, r: 320 }, delay: 14, from: CAST.gaika, text: TEXT["glitch-1"]["waves[7].text"], enemies: [] }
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
  title: TEXT["glitch-2"].title,
  brief: TEXT["glitch-2"].brief,
  story: [
    TEXT["glitch-2"]["story[0]"],
    TEXT["glitch-2"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-2"].storyAfter,
  lives: 6,
  star3: { type: "time", value: 360 }, fullFight: { star3: { type: "time", value: 420 } },
  map: simMap({
    id: "glitch-2", label: TEXT["glitch-2"]["map.label"], width: 2400, height: 4400, glitch: 0.3, side: true,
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
  objective: { type: "climb", exit: { x: 850, y: 380, r: 90 }, opened: TEXT["glitch-2"]["objective.opened"], victory: TEXT["glitch-2"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["glitch-2"]["messages[0].text"] },
    { at: 3, from: CAST.kronverk, text: TEXT["glitch-2"]["messages[1].text"] },
    { at: 14, from: CAST.kronverk, text: TEXT["glitch-2"]["messages[2].text"] }
  ],
  waves: [
    // Лестница
    { at: 0, enemies: [e("trooper", 1450, 3974, "guard", 140), more("scout", 1250, 3494, "guard", 160), e("turret", 2200, 3736)] },
    { at: 0, enemies: [e("trooper", 750, 3374, "guard", 150)] },
    { zone: { x: 2150, y: 3740, r: 220 }, checkpoint: on(2150, 3760), enemies: [] },
    // Лифты
    { zone: { x: 600, y: 3100, r: 160 }, checkpoint: p(600, 3120), from: CAST.kronverk, text: TEXT["glitch-2"]["waves[3].text"],
      enemies: [e("trooper", 1400, 2534, "guard", 150), e("turret", 2300, 3136), e("drone", 1500, 2700, "hunt"), more("drone", 600, 2600, "hunt")] },
    { zone: { x: 1400, y: 2540, r: 300 }, enemies: [e("lancer", 2050, 2054, "guard", 170), e("drone", 2200, 2300, "hunt")] },
    // Полки-сбои
    { zone: { x: 1200, y: 1920, r: 500 }, checkpoint: p(1500, 1920), from: CAST.gaika, text: TEXT["glitch-2"]["waves[5].text"],
      enemies: [e("turret", 700, 1591), e("trooper", 1100, 1244, "guard", 120), e("scout", 1900, 1014, "guard", 130)] },
    // Зал: охрана выхода
    { zone: { x: 1450, y: 860, r: 200 }, checkpoint: p(1600, 880), gate: true, from: CAST.kronverk, text: TEXT["glitch-2"]["waves[6].text"],
      enemies: [
        e("heavy", 400, 894, "guard", 260), more("trooper", 800, 654, "guard", 120), e("shotgun", 1450, 774, "guard", 130),
        e("trooper", 1100, 654, "guard", 100), e("turret", 350, 534), e("drone", 1200, 500, "hunt")
      ] },
    { zone: { x: 850, y: 600, r: 260 }, delay: 2, from: CAST.gaika, text: TEXT["glitch-2"]["waves[7].text"], enemies: [] }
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
  title: TEXT["glitch-3"].title,
  brief: TEXT["glitch-3"].brief,
  story: [
    TEXT["glitch-3"]["story[0]"],
    TEXT["glitch-3"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-3"].storyAfter,
  lives: 5,
  star3: { type: "time", value: 210 },
  map: simMap({
    id: "glitch-3", label: TEXT["glitch-3"]["map.label"], width: 8400, height: 1500, glitch: 0.35, viewHeight: 700,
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
    opened: TEXT["glitch-3"]["objective.opened"], victory: TEXT["glitch-3"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["glitch-3"]["messages[0].text"] },
    { at: 3, from: CAST.kronverk, text: TEXT["glitch-3"]["messages[1].text"] },
    { at: 16, from: CAST.kronverk, text: TEXT["glitch-3"]["messages[2].text"] }
  ],
  waves: [
    // Полоса 1
    { at: 0, enemies: [e("turret", 1000, 300), e("trooper", 1450, 760, "guard", 260), more("scout", 1700, 1100, "guard", 220), e("turret", 1850, 450)] },
    { zone: { x: 1900, y: 1120, r: 260 }, from: CAST.kronverk, text: TEXT["glitch-3"]["waves[1].text"], enemies: [] },
    // Полоса 2
    { zone: { x: 2400, y: 1150, r: 300 }, checkpoint: p(2500, 1200), enemies: [
      e("trooper", 3500, 1214, "guard", 160), e("turret", 3700, on(0, 920).y), e("scout", 2700, on(0, 1080).y, "guard", 90),
      e("drone", 3300, 800, "hunt")
    ] },
    { zone: { x: 3200, y: 1200, r: 200 }, from: CAST.gaika, text: TEXT["glitch-3"]["waves[3].text"], enemies: [e("shotgun", 4400, 1214, "guard", 120), e("drone", 4300, 900, "hunt")] },
    // Полоса 3: Гайка
    { zone: { x: 4700, y: 1150, r: 320 }, checkpoint: p(4800, 1150), from: CAST.gaika, text: TEXT["glitch-3"]["waves[4].text"],
      allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 4900, y: 1000 }],
      enemies: [e("heavy", 5650, 700, "guard", 300), e("trooper", 5200, 400, "guard", 220), e("mortar", 5850, 300, "guard", 200), e("runner", 5500, 1150, "hunt")] },
    { zone: { x: 5300, y: 800, r: 500 }, delay: 4, from: CAST.gaika, text: TEXT["glitch-3"]["waves[5].text"], enemies: [e("drone", 6000, 1100, "hunt"), e("wasp", 5900, 600, "hunt")] },
    // Полоса 4: охрана выхода
    { zone: { x: 6500, y: 1150, r: 300 }, checkpoint: p(6550, 1200), gate: true, from: CAST.kronverk, text: TEXT["glitch-3"]["waves[6].text"],
      enemies: [
        e("heavy", 7900, 1214, "guard", 200), e("trooper", 7550, on(0, 1080).y, "guard", 110), e("turret", 7950, on(0, 1000).y),
        e("lancer", 8150, on(0, 880).y, "guard", 80), e("drone", 7600, 800, "hunt")
      ] },
    { zone: { x: 7300, y: 1150, r: 300 }, from: CAST.gaika, text: TEXT["glitch-3"]["waves[7].text"], enemies: [] }
  ]
};

// 4. Память: играем за Гайку (pilot). «Сбой» разорвал её воспоминания на острова над пустотой; между ними — только
// площадки-телепорты (js/teleports.js). Площадка острова заперта, пока не починена его машина (цель mend: ремонтный
// луч в машину с ключом). Мастерская → Лес (+ чердак с записью отца) → Цех → Дверь, у Двери — копии «Сбоя».
const simMemory = {
  id: "glitch-4",
  title: TEXT["glitch-4"].title,
  brief: TEXT["glitch-4"].brief,
  story: [
    TEXT["glitch-4"]["story[0]"],
    TEXT["glitch-4"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-4"].storyAfter,
  lives: 6,
  star3: { type: "time", value: 330 }, fullFight: { star3: { type: "time", value: 360 } },
  pilot: { name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2 },
  map: simMap({
    id: "glitch-4", label: TEXT["glitch-4"]["map.label"], width: 3800, height: 2700, glitch: 0.35,
    islands: [
      { x: 150, y: 1000, w: 750, h: 650, label: TEXT["glitch-4"]["map.islands[0].label"], tint: "rgba(255,179,71,.85)" },
      { x: 250, y: 150, w: 500, h: 450, label: TEXT["glitch-4"]["map.islands[1].label"], tint: "rgba(232,211,160,.8)" },
      { x: 1150, y: 200, w: 1050, h: 850, label: TEXT["glitch-4"]["map.islands[2].label"], tint: "rgba(150,225,150,.8)" },
      { x: 2500, y: 1000, w: 1100, h: 850, label: TEXT["glitch-4"]["map.islands[3].label"], tint: "rgba(196,155,255,.85)" },
      { x: 1150, y: 1650, w: 1050, h: 850, label: TEXT["glitch-4"]["map.islands[4].label"], tint: "rgba(255,106,213,.85)" }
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
      { id: "m1", label: TEXT["glitch-4"]["objective.machines.m1.label"], x: 420, y: 1130, w: 110, h: 70, fixed: TEXT["glitch-4"]["objective.machines.m1.fixed"] },
      { id: "m2", label: TEXT["glitch-4"]["objective.machines.m2.label"], x: 1900, y: 470, w: 70, h: 90, fixed: TEXT["glitch-4"]["objective.machines.m2.fixed"] },
      { id: "m3", label: TEXT["glitch-4"]["objective.machines.m3.label"], x: 3350, y: 1550, w: 120, h: 70, fixed: TEXT["glitch-4"]["objective.machines.m3.fixed"] }
    ],
    exit: { x: 1300, y: 2380, r: 90 },
    opened: TEXT["glitch-4"]["objective.opened"],
    victory: TEXT["glitch-4"]["objective.victory"]
  },
  messages: [
    { at: 0.6, text: TEXT["glitch-4"]["messages[0].text"] },
    { at: 3, from: CAST.gaika, text: TEXT["glitch-4"]["messages[1].text"] },
    { at: 16, from: CAST.gaika, text: TEXT["glitch-4"]["messages[2].text"] }
  ],
  waves: [
    // Мастерская
    { at: 7, from: CAST.sboy, text: TEXT["glitch-4"]["waves[0].text"], enemies: [e("runner", 820, 1100, "hunt"), e("scout", 800, 1250, "hunt")] },
    { on: "mend:m1", from: CAST.gaika, text: TEXT["glitch-4"]["waves[1].text"],
      allies: [{ id: "pupil", name: TEXT["glitch-4"]["waves[1].allies.pupil.name"], hull: "medium", weapon: "smoke", palette: 3, x: 560, y: 1480 }], enemies: [] },
    { on: "mend:m1", delay: 4, from: CAST.gaika, text: TEXT["glitch-4"]["waves[2].text"], enemies: [] },
    // Лес (выцветший — первый мир)
    { zone: { x: 1250, y: 960, r: 160 }, checkpoint: p(1300, 920), from: CAST.gaika, text: TEXT["glitch-4"]["waves[3].text"],
      enemies: [e("trooper", 1650, 600, "guard", 200), more("shotgun", 1950, 800, "guard", 160), e("mortar", 1500, 330, "guard", 120)] },
    { zone: { x: 1600, y: 600, r: 300 }, delay: 6, enemies: [e("drone", 2300, 200, "hunt"), e("drone", 1100, 150, "hunt")] },
    // Чердак — запись отца
    { zone: { x: 660, y: 520, r: 200 }, from: CAST.pavel, text: TEXT["glitch-4"]["waves[5].text"], enemies: [] },
    // Цех
    { zone: { x: 2590, y: 1090, r: 180 }, checkpoint: p(2650, 1150), from: CAST.sboy, text: TEXT["glitch-4"]["waves[6].text"],
      enemies: [e("trooper", 3200, 1450, "guard", 220), more("scout", 2900, 1450, "guard", 200), e("medic", 3300, 1250, "guard", 200)] },
    { zone: { x: 3000, y: 1400, r: 400 }, delay: 8, enemies: [e("wasp", 3500, 1800, "hunt"), e("drone", 3600, 1000, "hunt")] },
    // Дверь
    { zone: { x: 2110, y: 1740, r: 180 }, checkpoint: p(2050, 1800), gate: true, from: CAST.sboy, text: TEXT["glitch-4"]["waves[8].text"],
      enemies: [e("lancer", 1400, 2150, "guard", 220), more("trickster", 1700, 2300, "guard", 200), e("trooper", 1350, 1850, "guard", 180), e("drone", 1200, 2450, "hunt")] },
    { zone: { x: 2110, y: 1740, r: 180 }, delay: 5, from: CAST.gaika, text: TEXT["glitch-4"]["waves[9].text"], enemies: [] }
  ]
};

// 5. 8 бит: первая версия «Тренажёра». Картинка — крупные пиксели и 16 цветов (map.pixel). Комнаты-острова по очереди
// сверху и сбоку (sideSpans), двери — площадки-телепорты, запертые до зачистки комнаты (волны с unlock). Гайка — союзник.
// Комнаты сбоку: пол — блоки с верхом 900, ниже — пустота.
const sideRoomFloor = (x, w) => ({ x, y: 900, w, h: 150 });
const simPixel = {
  id: "glitch-5",
  title: TEXT["glitch-5"].title,
  brief: TEXT["glitch-5"].brief,
  story: [
    TEXT["glitch-5"]["story[0]"],
    TEXT["glitch-5"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-5"].storyAfter,
  lives: 5,
  star3: { type: "time", value: 300 },
  map: simMap({
    id: "glitch-5", label: TEXT["glitch-5"]["map.label"], width: 7000, height: 1200, glitch: 0.2, pixel: 0.34, viewHeight: 720,
    islands: [
      { x: 100, y: 150, w: 1100, h: 900, label: TEXT["glitch-5"]["map.islands[0].label"], tint: "#29adff" },
      { x: 1500, y: 150, w: 1200, h: 900, label: TEXT["glitch-5"]["map.islands[1].label"], tint: "#ff6ad5" },
      { x: 3000, y: 150, w: 1100, h: 900, label: TEXT["glitch-5"]["map.islands[2].label"], tint: "#29adff" },
      { x: 4400, y: 150, w: 1100, h: 900, label: TEXT["glitch-5"]["map.islands[3].label"], tint: "#ff6ad5" },
      { x: 5800, y: 150, w: 1100, h: 900, label: TEXT["glitch-5"]["map.islands[4].label"], tint: "#ffb347" }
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
  objective: { type: "rooms", exit: { x: 6800, y: 600, r: 90 }, opened: TEXT["glitch-5"]["objective.opened"], victory: TEXT["glitch-5"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["glitch-5"]["messages[0].text"] },
    { at: 3, from: CAST.gaika, text: TEXT["glitch-5"]["messages[1].text"] },
    { at: 12, from: CAST.kronverk, text: TEXT["glitch-5"]["messages[2].text"] }
  ],
  waves: [
    { at: 0, enemies: [], allies: [{ id: "gaika", name: CAST.gaika, hull: "light", weapon: "mender", module: "repair", palette: 2, x: 330, y: 750 }] },
    // 1
    { at: 0, unlock: "r1", enemies: [e("trooper", 900, 500, "guard", 200), more("scout", 1000, 850, "guard", 200), e("turret", 1100, 300)] },
    // 2: сбоку
    { zone: { x: 1580, y: 876, r: 300 }, checkpoint: p(1620, 870), unlock: "r2", from: CAST.gaika, text: TEXT["glitch-5"]["waves[2].text"],
      enemies: [e("trooper", 2400, 876, "guard", 140), e("scout", 2450, 534, "guard", 90), e("turret", 2640, 876), e("drone", 2200, 400, "hunt")] },
    // 3: лабиринт
    { zone: { x: 3080, y: 300, r: 250 }, checkpoint: p(3100, 350), unlock: "r3", from: CAST.gaika, text: TEXT["glitch-5"]["waves[3].text"],
      enemies: [e("shotgun", 3400, 850, "guard", 160), more("trooper", 3650, 300, "guard", 160), e("mortar", 3950, 950, "guard", 120), e("runner", 3900, 300, "hunt")] },
    // 4: башня
    { zone: { x: 4480, y: 876, r: 300 }, checkpoint: p(4520, 870), unlock: "r4", from: CAST.gaika, text: TEXT["glitch-5"]["waves[4].text"],
      enemies: [e("heavy", 5200, 876, "guard", 150), e("trooper", 5000, 474, "guard", 100), e("turret", 5340, 276), e("drone", 5000, 300, "hunt"), more("drone", 4700, 300, "hunt")] },
    // 5: ядро
    { zone: { x: 5880, y: 600, r: 250 }, checkpoint: p(5920, 600), gate: true, from: CAST.sboy, text: TEXT["glitch-5"]["waves[5].text"],
      enemies: [e("lancer", 6600, 350, "guard", 200), e("trickster", 6600, 850, "guard", 200), e("heavy", 6450, 600, "guard", 200), e("drone", 6800, 200, "hunt"), more("drone", 6800, 1000, "hunt")] }
  ]
};

// 6. Отладка: оборона пульта отладчика (Гайка в нём ищет, где у «Сбоя» ядро). Копии лезут из четырёх порталов
// по углам и с севера, пол всё чаще проваливается (glitchFloor, js/sboy.js).
const simDebug = {
  id: "glitch-6",
  title: TEXT["glitch-6"].title,
  brief: TEXT["glitch-6"].brief,
  story: [
    TEXT["glitch-6"]["story[0]"],
    TEXT["glitch-6"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-6"].storyAfter,
  lives: 5,
  star3: { type: "time", value: 150 },
  glitchFloor: { from: 15, every: [8, 4], count: [1, 3], ramp: 120 },
  map: simMap({
    id: "glitch-6", label: TEXT["glitch-6"]["map.label"], width: 3200, height: 2400, glitch: 0.45,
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
  objective: { type: "defend", duration: 150, victory: TEXT["glitch-6"]["objective.victory"], lost: TEXT["glitch-6"]["objective.lost"],
    depot: { x: 1600, y: 1200, w: 140, h: 90, health: 160, label: TEXT["glitch-6"]["objective.depot.label"], style: "terminal" } },
  messages: [
    { at: 0.6, text: TEXT["glitch-6"]["messages[0].text"] },
    { at: 4, from: CAST.gaika, text: TEXT["glitch-6"]["messages[1].text"] },
    { at: 17, from: CAST.kronverk, text: TEXT["glitch-6"]["messages[2].text"] },
    { at: 75, from: CAST.gaika, text: TEXT["glitch-6"]["messages[3].text"] },
    { at: 130, from: CAST.gaika, text: TEXT["glitch-6"]["messages[4].text"] }
  ],
  waves: [
    // «Ученик» — учебный танк отца из «Памяти»: Гайка взяла его с собой
    { at: 1, from: CAST.gaika, text: TEXT["glitch-6"]["waves[0].text"], enemies: [], allies: [{ id: "pupil", name: TEXT["glitch-6"]["waves[0].allies.pupil.name"], hull: "medium", weapon: "smoke", palette: 3, x: 1500, y: 1450 }] },
    { at: 8, every: 32, enemies: [e("trooper", 330, 330, "siege"), e("scout", 420, 280, "hunt")] },
    { at: 16, every: 40, enemies: [e("shotgun", 2870, 330, "siege"), e("scout", 2780, 280, "hunt")] },
    { at: 24, every: 40, enemies: [e("trooper", 330, 2070, "siege"), e("scout", 420, 2120, "hunt")] },
    { at: 32, every: 40, enemies: [e("lancer", 2870, 2070, "hunt"), e("scout", 2780, 2120, "hunt")] },
    { at: 60, every: 55, from: CAST.sboy, text: TEXT["glitch-6"]["waves[5].text"], enemies: [e("heavy", 1650, 260, "siege"), e("medic", 1750, 220, "siege")] },
    { at: 95, every: 40, enemies: [e("drone", 1600, 2250, "hunt"), e("drone", 1500, 2250, "hunt"), e("wasp", 1700, 2250, "hunt")] }
  ]
};

// 7. Сбой — босс DLC. Арена: сверху, а во второй фазе — вид сбоку (пол — нижняя полоса, полки над ним).
const sboyArena = { x: 1400, y: 700, floor: 1560 };
const simBoss = {
  id: "glitch-7",
  title: TEXT.cast.sboy,
  brief: TEXT["glitch-7"].brief,
  story: [
    TEXT["glitch-7"]["story[0]"],
    TEXT["glitch-7"]["story[1]"]
  ],
  storyAfter: TEXT["glitch-7"].storyAfter,
  // Катсцена после победы (тёмный экран, окно диалога, грустная музыка) — до итогов миссии
  outro: TEXT["glitch-7"].outro,
  lives: 6,
  star3: { type: "time", value: 300 },
  map: simMap({
    id: "glitch-7", label: TEXT["glitch-7"]["map.label"], width: 2800, height: 1700, glitch: 0.6, flippable: true, viewHeight: 820,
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
  objective: { type: "boss", victory: TEXT["glitch-7"]["objective.victory"] },
  messages: [
    { at: 0.6, text: TEXT["glitch-7"]["messages[0].text"] },
    { at: 4, from: CAST.kronverk, text: TEXT["glitch-7"]["messages[1].text"] }
  ],
  waves: [
    { at: 0, enemies: [{ type: "sboy", x: sboyArena.x, y: sboyArena.y, floor: sboyArena.floor,
      corners: [p(200, 200), p(2600, 200), p(200, 1400), p(2600, 1400)] }] }
  ]
};

// 7 (бонус). Снежки: после победы над «Метелью» отряд играет в снежки в ночном городке полярников. Каждый сам
// за себя (цель snowball в js/campaign.js): игрок и пятеро героев, все синие, у всех Smoke, модулей нет. Дома и
// укрытия по кварталам, улицы с фонарями и гирляндами, посередине — каток. Открывается после winter-6 (bonus) и
// ничего не закрывает: «Завод» по-прежнему ждёт только победы над «Метелью».
// Объявлена здесь, после festiveMap (фонари и гирлянды вдоль улиц), тема — обычная зимняя ночь.
const SNOW_W = 3000;
const SNOW_H = 2400;
const snowTown = festiveMap({
  id: "winter-7", label: TEXT["winter-7"]["map.label"], width: SNOW_W, height: SNOW_H, seed: 271, density: 0.14, spacing: 110,
  clear: [{ x: 1500, y: 1200, r: 330 }],
  roads: [
    { width: 130, path: [p(0, 700), p(1000, 690), p(2000, 710), p(3000, 700)] },
    { width: 130, path: [p(0, 1700), p(1000, 1710), p(2000, 1690), p(3000, 1700)] },
    { width: 130, path: [p(900, 0), p(910, 1200), p(900, 2400)] },
    { width: 130, path: [p(2100, 0), p(2090, 1200), p(2100, 2400)] }
  ],
  ice: [{ x: 1500, y: 1200, rx: 260, ry: 160 }],
  drifts: [{ x: 450, y: 1200, rx: 160, ry: 90 }, { x: 2550, y: 1200, rx: 160, ry: 90 }, { x: 1500, y: 300, rx: 200, ry: 80 }, { x: 1500, y: 2100, rx: 200, ry: 80 }],
  houses: [
    { x: 250, y: 260, w: 120, h: 90 }, { x: 560, y: 380, w: 100, h: 80 },
    { x: 1120, y: 250, w: 130, h: 90 }, { x: 1700, y: 420, w: 110, h: 80 }, { x: 1300, y: 470, w: 90, h: 70 },
    { x: 2350, y: 260, w: 120, h: 90 }, { x: 2680, y: 420, w: 100, h: 80 },
    { x: 280, y: 950, w: 120, h: 90 }, { x: 560, y: 1380, w: 110, h: 80 },
    { x: 1120, y: 900, w: 100, h: 80 }, { x: 1800, y: 1420, w: 100, h: 80 },
    { x: 2400, y: 950, w: 120, h: 90 }, { x: 2660, y: 1380, w: 110, h: 80 },
    { x: 280, y: 1950, w: 120, h: 90 }, { x: 600, y: 2120, w: 100, h: 80 },
    { x: 1150, y: 1950, w: 130, h: 90 }, { x: 1720, y: 1980, w: 120, h: 90 },
    { x: 2380, y: 1950, w: 120, h: 90 }, { x: 2700, y: 2120, w: 100, h: 80 }
  ],
  covers: [
    // Снежные валы у перекрёстков и во дворах
    { x: 780, y: 560, w: 60, h: 24 }, { x: 1010, y: 820, w: 24, h: 60 }, { x: 1980, y: 560, w: 60, h: 24 }, { x: 2200, y: 820, w: 24, h: 60 },
    { x: 780, y: 1820, w: 60, h: 24 }, { x: 1010, y: 1540, w: 24, h: 60 }, { x: 1980, y: 1820, w: 60, h: 24 }, { x: 2200, y: 1540, w: 24, h: 60 },
    { x: 1200, y: 1150, w: 24, h: 70 }, { x: 1780, y: 1150, w: 24, h: 70 }, { x: 1460, y: 960, w: 80, h: 24 }, { x: 1460, y: 1420, w: 80, h: 24 },
    { x: 420, y: 650, w: 60, h: 24 }, { x: 2560, y: 650, w: 60, h: 24 }, { x: 420, y: 1760, w: 60, h: 24 }, { x: 2560, y: 1760, w: 60, h: 24 },
    { x: 700, y: 1100, w: 24, h: 60 }, { x: 2300, y: 1260, w: 24, h: 60 }, { x: 1500, y: 620, w: 60, h: 24 }, { x: 1450, y: 1760, w: 60, h: 24 },
    { x: 160, y: 1500, w: 60, h: 24 }, { x: 2800, y: 900, w: 60, h: 24 }
  ],
  rocks: [],
  snowmen: [p(1300, 1050), p(1720, 1360), p(700, 300), p(2300, 2150)],
  pickups: []
});
snowTown.theme = { ...WINTER_THEME, night: true, allLights: true }; // allLights — фары у всех участников (render.js)
// Укрытия городка — снежные валы, а не ящики (render.js, drawSnowWall)
snowTown.covers = snowTown.covers.map((cover) => ({ ...cover, kind: "snowWall" }));

const snowballs = {
  id: "winter-7",
  title: TEXT["winter-7"].title,
  brief: TEXT["winter-7"].brief,
  story: [TEXT["winter-7"]["story[0]"], TEXT["winter-7"]["story[1]"]],
  storyAfter: TEXT["winter-7"].storyAfter,
  bonus: "winter-6", // открывается после этой миссии, в свою цепочку (основную не задерживает)
  lives: 3,
  star3: { type: "objective", label: TEXT["winter-7"]["star3.label"] },
  // Звёзды за место (js/campaign.js, snowball → stars)
  starLabels: [TEXT["winter-7"]["stars[0]"], TEXT["winter-7"]["stars[1]"], TEXT["winter-7"]["star3.label"]],
  // У всех участников одна пушка и нет модулей (у игрока и живых друзей — тоже, js/campaign.js startMission)
  loadout: { weapon: "snowball", module: null },
  map: snowTown,
  start: p(1500, 2280),
  respawn: [p(1500, 2280)],
  allies: [],
  objective: {
    type: "snowball", duration: 180, victory: TEXT["winter-7"]["objective.victory"],
    // Где начинают гости по сети (у каждого свой край; друзья у экрана — рядом с игроком)
    spots: [{ x: 150, y: 1200 }, { x: 2850, y: 1200 }, { x: 1500, y: 1500 }],
    // Соперники — по разным краям карты (игрок — внизу посередине)
    rivals: [
      // voice — чьи реплики говорит (TEXT["winter-7"]["banter.<voice>.hit/frozen"])
      { name: CAST.gaika, voice: "gaika", hull: "light", x: 200, y: 200 },
      { name: CAST.bor, voice: "bor", hull: "medium", x: 1500, y: 120 },
      { name: CAST.strizh, voice: "strizh", hull: "ultralight", x: 2800, y: 200 },
      { name: CAST.ezh, voice: "ezh", hull: "medium", x: 200, y: 2200 },
      { name: CAST.buryi, voice: "buryi", hull: "heavy", x: 2800, y: 2200 }
    ]
  },
  music: "snowball",
  messages: [
    { at: 0.6, text: TEXT["winter-7"]["messages[0].text"] },
    { at: 3, from: CAST.gaika, text: TEXT["winter-7"]["messages[1].text"] },
    { at: 90, from: CAST.buryi, text: TEXT["winter-7"]["messages[2].text"] },
    { at: 150, from: CAST.bor, text: TEXT["winter-7"]["messages[3].text"] },
    { at: 170, from: CAST.strizh, text: TEXT["winter-7"]["messages[4].text"] }
  ],
  waves: []
};

// Миры. relic — какая вещь спрятана в каждой миссии мира; quests — задания мира (см. js/worldquests.js).
const ALL_WORLDS = [
  {
    id: "forest",
    title: TEXT["world:forest"].title,
    relic: { name: TEXT["world:forest"]["relic.name"], kind: "sign" },
    missions: [edgeOfForest, sawmill, convoy, glades, fortress, dreadnought],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:forest"]["quests.relics.title"], text: TEXT["world:forest"]["quests.relics.text"] },
      { id: "aces", type: "sideType", side: "ace", perk: "strike", title: TEXT["world:forest"]["quests.aces.title"], text: TEXT["world:forest"]["quests.aces.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:forest"]["quests.stars.title"], text: TEXT["world:forest"]["quests.stars.text"] }
    ]
  },
  {
    id: "desert",
    title: TEXT["world:desert"].title,
    relic: { name: TEXT["world:desert"]["relic.name"], kind: "shard" },
    missions: [dustyRoad, oreConvoy, oasis, deepMine, windCanyon, anvil],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:desert"]["quests.relics.title"], text: TEXT["world:desert"]["quests.relics.text"] },
      { id: "guns", type: "kills", enemies: ["howitzer", "turret", "rocketTurret"], count: 12, perk: "strike", title: TEXT["world:desert"]["quests.guns.title"], text: TEXT["world:desert"]["quests.guns.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:desert"]["quests.stars.title"], text: TEXT["world:desert"]["quests.stars.text"] }
    ]
  },
  {
    id: "winter",
    title: TEXT["world:winter"].title,
    relic: { name: TEXT["world:winter"]["relic.name"], kind: "probe" },
    missions: [pass, iceLake, lodge, northman, poleAntennas, blizzard, snowballs],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:winter"]["quests.relics.title"], text: TEXT["world:winter"]["quests.relics.text"] },
      { id: "drones", type: "kills", enemies: ["drone"], count: 30, perk: "droneInterceptor", title: TEXT["world:winter"]["quests.drones.title"], text: TEXT["world:winter"]["quests.drones.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:winter"]["quests.stars.title"], text: TEXT["world:winter"]["quests.stars.text"] }
    ]
  },
  {
    id: "factory",
    title: TEXT["world:factory"].title,
    relic: { name: TEXT["world:factory"]["relic.name"], kind: "token" },
    missions: [checkpoint, adminBuilding, sortingYard, slagChannels, pressHall, gornHall],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:factory"]["quests.relics.title"], text: TEXT["world:factory"]["quests.relics.text"] },
      { id: "repairers", type: "kills", enemies: ["repairer"], count: 6, perk: "droneMedic", title: TEXT["world:factory"]["quests.repairers.title"], text: TEXT["world:factory"]["quests.repairers.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:factory"]["quests.stars.title"], text: TEXT["world:factory"]["quests.stars.text"] }
    ]
  },
  {
    id: "xmas",
    title: TEXT["world:xmas"].title,
    // DLC: отдельный раздел меню, своя цепочка миссий — открыт сразу, не ждёт основной кампании
    dlc: true,
    relic: { name: TEXT["world:xmas"]["relic.name"], kind: "toy" },
    missions: [christmasEve, fair, stolenGifts, sleighPath, hillStars, bubenets],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:xmas"]["quests.relics.title"], text: TEXT["world:xmas"]["quests.relics.text"] },
      { id: "rescue", type: "sideType", side: "rescue", perk: "droneShield", title: TEXT["world:xmas"]["quests.rescue.title"], text: TEXT["world:xmas"]["quests.rescue.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:xmas"]["quests.stars.title"], text: TEXT["world:xmas"]["quests.stars.text"] }
    ]
  },
  {
    id: "glitch",
    title: TEXT.cast.sboy,
    // DLC про Гайку: своя цепочка, но открывается только после победы над «Горном». Награда — модуль «Прыжок»
    // (campaign.js, MODULE_REWARDS).
    dlc: true,
    requires: "factory-6",
    relic: { name: TEXT["world:glitch"]["relic.name"], kind: "photo" },
    missions: [simEntry, simShaft, simBelt, simMemory, simPixel, simDebug, simBoss],
    quests: [
      { id: "relics", type: "relics", perk: "life", title: TEXT["world:glitch"]["quests.relics.title"], text: TEXT["world:glitch"]["quests.relics.text"] },
      { id: "rescue", type: "sideType", side: "rescue", perk: "droneGunner", title: TEXT["world:glitch"]["quests.rescue.title"], text: TEXT["world:glitch"]["quests.rescue.text"] },
      { id: "stars", type: "stars", count: 12, perk: "regen", title: TEXT["world:glitch"]["quests.stars.title"], text: TEXT["world:glitch"]["quests.stars.text"] }
    ]
  },
  {
    id: "wastes",
    title: TEXT["world:wastes"].title,
    // DLC «Защитница Пустошей» (IDEAS.md, план W1–W9): отряд едет вместе с Сойкой.
    // Открывается после победы над «Наковальней». Пока в проверке — wip (виден только с ?unlock=all; по сети
    // ссылка с ?unlock=all нужна и гостям, иначе они не знают миссий DLC)
    dlc: true,
    wip: true,
    requires: "desert-6",
    relic: { name: TEXT["world:wastes"]["relic.name"], kind: "shard" },
    missions: WASTES_MISSIONS,
    quests: [
      { id: "stars", type: "stars", count: 3, title: TEXT["world:wastes"]["quests.stars.title"], text: TEXT["world:wastes"]["quests.stars.text"] }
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
  glitch: ["runner", "wasp", "lancer", "jumper"],
  wastes: ["wasp", "lancer", "bomber", "smoker"]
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

// Финал «Рождества»: доп. задания по сценам, находка — на площади у кольца, музыка сцен и разговоры
// между сценами (окно диалога на тёмном экране перехода). Здесь, а не в списке сцен: задания площади — те же, что у
// старого боя (MORE_SIDE_QUESTS ниже списка сцен), находка — из мира (RELICS + world.relic).
{
  const [fireworks, zyablik] = MORE_SIDE_QUESTS["xmas-6"];
  const text = (key) => TEXT["xmas-6"][key];
  const talk = (index, music) => ({ lines: TEXT["xmas-6"]["talk[" + index + "]"], music });
  const XMAS_SIDE = {
    plaza: [fireworks, zyablik],
    // Перевал: все 6 катящихся вагонов сбить (врезались в сани или упали в пропасть — не в счёт)
    pass: [
      { id: "rollers", type: "bounty", title: text("side.rollers.title"), done: text("side.rollers.done"), enemies: ["rollWagon"], count: 6,
        itemLabel: text("side.rollers.itemLabel"), reward: "droneMedic", hint: { at: 8, from: CAST.gaika, text: text("side.rollers.hint.text") } }
    ],
    // Депо: ящики Тихона на мостках у стен
    depot: [
      { id: "toolbox", type: "collect", title: text("side.toolbox.title"), done: text("side.toolbox.done"), itemLabel: text("side.toolbox.itemLabel"),
        items: [p(250, 1250), p(2950, 1700), p(1300, 300)], reward: "life", hint: { at: 20, from: CAST.tikhon, text: text("side.toolbox.hint.text") } }
    ],
    // Ночной лес: после гудка 20 с ни один снеговик не выстрелил (событие ставит js/boiler.js)
    boiler: [
      { id: "silence", type: "event", event: "boiler:silence", title: text("side.silence.title"), done: text("side.silence.done"),
        reward: "droneShield", hint: { at: 15, from: CAST.bor, text: text("side.silence.hint.text") } }
    ]
  };
  const [plaza, pass, depot, boiler, forest] = bubenets.scenes;
  Object.assign(plaza, { side: XMAS_SIDE.plaza, relic: { ...bubenets.relic, x: 2620, y: 1250 }, talk: talk(0, "festive") });
  Object.assign(pass, { side: XMAS_SIDE.pass, music: "chase", talk: talk(1, "depot") });
  Object.assign(depot, { side: XMAS_SIDE.depot, music: "depot", talk: talk(2, "boiler") });
  Object.assign(boiler, { music: "boiler" });
  // «Снеговики молчат» — в лесу: в тупике котёл держится недолго, до телепорта
  Object.assign(forest, { side: XMAS_SIDE.boiler, music: "boiler" });
  forest.objective.silenceEvent = "boiler:silence";
  forest.objective.whistle.silence = 20;
  bubenets.side = Object.values(XMAS_SIDE).flat();
  bubenets.relic = plaza.relic;
}

// Боссы сценами (js/boss-scenes.js): первая сцена — бой миссии как есть, дальше — свои карты и правила.
// После циклов выше: доп. задания и находка миссии уже на месте
{
  const tools = { forestMap, desertMap, winterMap, factoryMap, themes: { forest: FOREST_THEME, desert: DESERT_THEME, winter: WINTER_THEME, factory: FACTORY_THEME }, e, more, p, CAST };
  forestScenes(dreadnought, tools);
  desertScenes(anvil, tools);
  winterScenes(blizzard, tools);
}

// Туннель под заводом (финал «Завода», сцена 2): узкий проход сверху вниз между полосами лавы, ряды стен
// с проёмами, лента поперёк, пресс в одном из проёмов, низкие трубы и ящики; внизу — площадка в один экран.
// Сверху ползёт стена с измельчителем.
const TUNNEL_W = 1500;
const TUNNEL_END = 5000; // нижний край туннеля: тут встаёт стена, ниже — площадка
const TUNNEL_L = 405; // проход между лавой: от TUNNEL_L до TUNNEL_R
const TUNNEL_R = 1095;
// Ряд стен поперёк прохода с проёмами gaps: [[от, до], …]
function tunnelRow(y, gaps, h = 60) {
  const walls = [];
  let x = TUNNEL_L;
  for (const [from, to] of [...gaps, [TUNNEL_R, TUNNEL_R]]) {
    if (from > x) walls.push({ x, y, w: from - x, h });
    x = to;
  }
  return walls;
}
const gornTunnel = factoryMap({
  id: "factory-6-tunnel", label: TEXT["factory-6"]["tunnel.label"], width: TUNNEL_W, height: 6000, seed: 361,
  walls: [
    // Лава по краям прохода: не проехать, пули летят над ней (low)
    { kind: "lava", low: true, x: 0, y: 0, w: TUNNEL_L, h: TUNNEL_END + 60, inner: TUNNEL_L },
    { kind: "lava", low: true, x: TUNNEL_R, y: 0, w: TUNNEL_W - TUNNEL_R, h: TUNNEL_END + 60, inner: TUNNEL_R },
    ...tunnelRow(1000, [[650, 850]]),
    ...tunnelRow(1450, [[TUNNEL_L, 620], [880, TUNNEL_R]]),
    ...tunnelRow(1900, [[480, 680], [880, TUNNEL_R]]),
    ...tunnelRow(2650, [[880, TUNNEL_R]]),
    ...tunnelRow(3050, [[TUNNEL_L, 620], [880, TUNNEL_R]]),
    ...tunnelRow(3450, [[TUNNEL_L, 600], [900, TUNNEL_R]]),
    ...tunnelRow(3900, [[600, 900]]),
    ...tunnelRow(4350, [[TUNNEL_L, 620], [880, TUNNEL_R]]),
    ...tunnelRow(TUNNEL_END, [[500, 1000]]),
    // Площадка под туннелем: бетонные блоки — укрытия в бою с волнами «Горна»
    { x: 260, y: 5420, w: 90, h: 90 }, { x: 1150, y: 5420, w: 90, h: 90 }, { x: 640, y: 5760, w: 220, h: 40 },
    { x: 180, y: 5780, w: 40, h: 120 }, { x: 1280, y: 5780, w: 40, h: 120 }
  ],
  conveyors: [{ x: TUNNEL_L, y: 2260, w: TUNNEL_R - TUNNEL_L, h: 120, dir: "w" }],
  presses: [{ x: 445, y: 3005, w: 150, h: 150, period: 3, offset: 0 }],
  pipes: [{ x: TUNNEL_L, y: 4680, w: 250, h: 28 }, { x: 845, y: 4680, w: 250, h: 28 }, { x: 560, y: 1250, w: 380, h: 28 }],
  covers: [
    { x: 700, y: 1180, w: 60, h: 24 }, { x: 480, y: 1680, w: 24, h: 60 }, { x: 1000, y: 1700, w: 24, h: 60 },
    { x: 720, y: 2100, w: 60, h: 24 }, { x: 900, y: 2850, w: 60, h: 24 }, { x: 520, y: 3300, w: 24, h: 60 },
    { x: 980, y: 3700, w: 60, h: 24 }, { x: 700, y: 4150, w: 24, h: 60 }, { x: 480, y: 4500, w: 60, h: 24 },
    { x: 960, y: 4520, w: 60, h: 24 }
  ],
  pickups: [p(750, 1700), p(1000, 3300), p(480, 4200), p(750, 5500)]
});

// Цех поршней (финал «Завода», фаза 2): слева — длинный вид сбоку (sideSpans), справа — комната со второй консолью
// (вид сверху, room). Сбоку по порядку: старт → три поршня → яма с полками (на дне площадка-возврат) → стена, через
// которую только площадкой → нападение 1 под потолком (гравитация) → поршень → яма с мигающими полками и лифтом →
// нападение 2 на полках → лента назад под тремя поршнями → нападение 3 под потолком (гравитация) → подъёмник через
// высокую стену → яма с полками → нападение 4 с поршнем → коридор с воротами (откроются, когда отбиты все
// нападения) → комната.
const PRESS_FLOOR = 1240;
const PRESS_CEIL = 450; // низ потолка над нападениями с гравитацией: при гравитации вверх танки стоят на нём
const PRESS_ROOM = 9600;
const PIT_FLOOR = 1360; // дно ям
const pressFloor = (x1, x2) => ({ x: x1, y: PRESS_FLOOR, w: x2 - x1, h: 1400 - PRESS_FLOOR });
const pressPit = (x1, x2) => ({ x: x1, y: PIT_FLOOR, w: x2 - x1, h: 1400 - PIT_FLOOR });
const piston = (x, top, zone, slams, period, offset) => ({ x, w: 160, top, bottom: PRESS_FLOOR, zone, slams, period, offset });
const gornPressHall = factoryMap({
  id: "factory-6-press", label: TEXT["factory-6"]["press.label"], width: 11000, height: 1400, seed: 367, viewHeight: 700,
  sideSpans: [{ x1: 0, x2: PRESS_ROOM }],
  room: { x1: PRESS_ROOM, x2: 11000, y1: 0, y2: 1400 },
  // За стеклом в задней стене — вдали собирают танки
  backdrop: [{ x1: 0, x2: PRESS_ROOM - 200, y1: 80, y2: PRESS_FLOOR, lines: [930, 1130], seed: 3 }],
  walls: [
    // Пол и дно трёх ям
    pressFloor(0, 1850), pressPit(1850, 2150), pressFloor(2150, 4000), pressPit(4000, 4600), pressFloor(4600, 8000),
    pressPit(8000, 8300), pressFloor(8300, PRESS_ROOM),
    // Стена, через которую — только площадкой
    { x: 2400, y: 700, w: 70, h: PRESS_FLOOR - 700 },
    // Высокая стена — через неё подъёмником
    { x: 7700, y: 560, w: 70, h: PRESS_FLOOR - 560 },
    // Потолки над нападениями с переворотом гравитации
    { x: 2600, y: 0, w: 1400, h: PRESS_CEIL }, { x: 6400, y: 0, w: 1000, h: PRESS_CEIL },
    // Воронка к комнате: коридор от 1000 до пола
    { x: PRESS_ROOM - 200, y: 0, w: 200, h: 1000 }
  ],
  gates: [{ id: "press-gate", x: PRESS_ROOM - 40, y: 1000, w: 40, h: PRESS_FLOOR - 1000, on: "press:portal" }],
  conveyors: [{ x: 5650, y: PRESS_FLOOR - 8, w: 700, h: 20, dir: "w", speed: 90 }],
  ledges: [
    // Яма 1
    L(1880, 1140, 110), L(2030, 1080, 110),
    // Нападение 1
    L(2800, 1080, 220), L(3150, 1000, 220),
    // Яма 2: полки-сбои
    L(4040, 1150, 120, flicker(0)), L(4460, 1150, 120, flicker(0.7)),
    // Нападение 2: этажи
    L(4850, 1060, 250), L(5200, 950, 250), L(5050, 820, 200),
    // Нападение 3
    L(6550, 1080, 220), L(6900, 1060, 220),
    // Над высокой стеной и яма 3
    L(7640, 560, 300), L(8030, 1140, 110), L(8170, 1080, 110),
    // Нападение 4
    L(8550, 1080, 220), L(9050, 1000, 250)
  ],
  lifts: [
    { x: 4240, w: 140, y1: PIT_FLOOR, y2: 1000, period: 6 },
    { x: 7520, w: 140, y1: PRESS_FLOOR, y2: 560, period: 7 }
  ],
  teleports: [
    { id: "pit1", x: 2000, y: PIT_FLOOR - 26, to: "back1" }, { id: "back1", x: 1760, y: PRESS_FLOOR - 26 },
    { id: "w1", x: 2330, y: PRESS_FLOOR - 26, to: "w2" }, { id: "w2", x: 2540, y: PRESS_FLOOR - 26 },
    { id: "pit2", x: 4120, y: PIT_FLOOR - 26, to: "back2" }, { id: "back2", x: 3950, y: PRESS_FLOOR - 26 },
    { id: "pit3", x: 8150, y: PIT_FLOOR - 26, to: "back3" }, { id: "back3", x: 7950, y: PRESS_FLOOR - 26 }
  ],
  pistons: [
    piston(950, 0, [850, 1700], 3, 1.6, 0), piston(1200, 0, [850, 1700], 3, 1.6, 0.5), piston(1450, 0, [850, 1700], 3, 1.6, 1),
    piston(3700, PRESS_CEIL, [3600, 3950], 4, 1.5, 0),
    piston(5700, 0, [5600, 6400], 4, 1.5, 0), piston(5950, 0, [5600, 6400], 4, 1.5, 0.5), piston(6200, 0, [5600, 6400], 4, 1.5, 1),
    piston(8800, 0, [8700, 9000], 5, 1.4, 0)
  ],
  pickups: [p(700, 1200), p(2550, 1200), p(4700, 1200), p(6450, 1200), p(8400, 1200), p(10300, 1100)]
});

// Сборочные цеха (финал «Завода», фаза 2б «Гайка, Ёж и Стриж бегут помочь»): полосы вида сбоку и две комнаты сверху.
// Слева направо: подъём по полкам и лифту к подвесной ленте → барьер → лента с крюками над пропастью (за стеклом
// вдали — цех, где собирают танки) → площадка → барьер → сектор «Гамма» сверху (нападение, два Дредноута, ворота) →
// подъём ко второй ленте → барьер → лента над пропастью → площадка → барьер → второй цех сверху (нападение, панель). Карта 15400×1400 — земля рисуется в половинном разрешении (groundScale).
const HOOK_FLOOR = 1240;
const HOOK_HANG = 72;
const GAMMA_X1 = 6900;
const GAMMA_X2 = 9500;
const SHOP_X1 = 13600;
const hookRails = [
  // Лента 1: крюк в начале — над площадкой у x 2335, отцепляется над площадкой за пропастью (≈20 с пути)
  { y: 300, x1: 1900, x2: 6620, drop: 6300, speed: 200, gap: 1.5, hang: HOOK_HANG },
  // Лента 2: ниже и короче (≈10 с)
  { y: 600, x1: 10300, x2: 13350, drop: 13050, speed: 220, gap: 1.4, hang: HOOK_HANG }
];
const gornHookHall = factoryMap({
  id: "factory-6-hooks", label: TEXT["factory-6"]["hooks.label"], width: 15400, height: 1400, seed: 373, viewHeight: 700,
  groundScale: 0.5,
  sideSpans: [{ x1: 0, x2: GAMMA_X1 }, { x1: GAMMA_X2, x2: SHOP_X1 }],
  rails: hookRails,
  // Барьер перед каждой лентой с крюками — как на границе вида сверху и сбоку
  barriers: [2150, 10620],
  // За стеклом в задней стене — вдали собирают танки (видно и сквозь пропасть под лентами)
  backdrop: [
    { x1: 0, x2: GAMMA_X1, y1: 40, y2: 1400, lines: [600, 950], seed: 5 },
    { x1: GAMMA_X2, x2: SHOP_X1, y1: 40, y2: 1400, lines: [800, 980], seed: 9 }
  ],
  walls: [
    // Подъём к ленте 1: пол и колонна-площадка у начала ленты (верх — на высоте, где висит танк на крюке)
    { x: 0, y: HOOK_FLOOR, w: 2150, h: 1400 - HOOK_FLOOR },
    { x: 2150, y: 392, w: 370, h: 1400 - 392 },
    // Площадка за пропастью
    { x: 6080, y: 560, w: GAMMA_X1 - 6080, h: 1400 - 560 },
    // Сектор «Гамма»: стены комнаты с проёмом слева (вход с площадки) и воротами справа
    { x: GAMMA_X1, y: 0, w: 40, h: 380 }, { x: GAMMA_X1, y: 760, w: 40, h: 640 },
    { x: GAMMA_X2 - 40, y: 0, w: 40, h: 1000 }, { x: GAMMA_X2 - 40, y: HOOK_FLOOR, w: 40, h: 1400 - HOOK_FLOOR },
    // Укрытия «Гаммы»: бетонные блоки
    { x: 7500, y: 300, w: 90, h: 90 }, { x: 7500, y: 1000, w: 90, h: 90 }, { x: 8250, y: 620, w: 70, h: 160 },
    { x: 8900, y: 260, w: 90, h: 90 }, { x: 8900, y: 1060, w: 90, h: 90 },
    // Подъём к ленте 2: пол и колонна-площадка
    { x: GAMMA_X2, y: HOOK_FLOOR, w: 10620 - GAMMA_X2, h: 1400 - HOOK_FLOOR },
    { x: 10620, y: 692, w: 330, h: 1400 - 692 },
    // Площадка за второй пропастью
    { x: 12850, y: 840, w: SHOP_X1 - 12850, h: 1400 - 840 },
    // Второй цех: стена с проёмом слева, блоки
    { x: SHOP_X1, y: 0, w: 40, h: 700 }, { x: SHOP_X1, y: 980, w: 40, h: 420 },
    { x: 14200, y: 350, w: 90, h: 90 }, { x: 14200, y: 1000, w: 90, h: 90 }, { x: 14750, y: 640, w: 70, h: 140 }
  ],
  gates: [{ id: "gamma-gate", x: GAMMA_X2 - 40, y: 1000, w: 40, h: HOOK_FLOOR - 1000, on: "gamma:open" }],
  ledges: [
    // Подъём 1
    L(550, 1100, 220), L(850, 960, 220), L(1220, 560, 220), L(1500, 520, 160, flicker(0)), L(1720, 470, 180), L(1960, 430, 160),
    // Подъём 2
    L(9800, 1100, 220), L(10100, 970, 200, flicker(1.2)), L(10380, 840, 200)
  ],
  lifts: [{ x: 1075, w: 140, y1: 960, y2: 560, period: 6 }],
  conveyors: [{ x: 7700, y: 1180, w: 1100, h: 90, dir: "e" }, { x: 13900, y: 200, w: 900, h: 90, dir: "w" }],
  pipes: [{ x: 7300, y: 700, w: 28, h: 260 }, { x: 8600, y: 400, w: 260, h: 28 }, { x: 14500, y: 500, w: 28, h: 300 }],
  covers: [
    { x: 7200, y: 420, w: 60, h: 24 }, { x: 7900, y: 860, w: 24, h: 60 }, { x: 8000, y: 260, w: 60, h: 24 },
    { x: 8550, y: 1000, w: 60, h: 24 }, { x: 9200, y: 640, w: 24, h: 60 },
    { x: 13900, y: 800, w: 60, h: 24 }, { x: 14450, y: 1100, w: 24, h: 60 }, { x: 15000, y: 1050, w: 60, h: 24 }
  ],
  pickups: [p(1300, 520), p(6500, 520), p(7300, 1200), p(9100, 500), p(10200, 1200), p(13300, 800), p(14800, 1250)]
});

// Падение в трубу (финал «Завода», фаза 3): справа — комната сверху, где кончилась фаза 2 (стены уже сдвинуты); пол
// проваливается — отряд падает по трубе (картинка поверх левого края полосы вида сбоку), сбивает дронов, зависает
// и падает на площадку. Дальше платформер слева направо: волна сзади, пропасть, полки появляются перед танком
// (appear), стальные опоры-«контрольные точки» (mixed — наполовину виртуальные), горизонтальные лифты, портал.
// Перепрыгнуть: подъём до ≈90, просвет ≈80 — прыжок берёт с запасом (высота ≈204).
const FALL_END = 9800; // конец полосы вида сбоку; дальше стена и комната
const FALL_ROOM = 10100;
const FALL_W = 11500;
const A = (x, y, w) => ({ x, y, w, appear: true });
const pillar = (x, y, w) => ({ x, y, w, h: 1400 - y, mixed: true });
const gornFallHall = factoryMap({
  id: "factory-6-fall", label: TEXT["factory-6"]["fall.label"], width: FALL_W, height: 1400, seed: 379, viewHeight: 700,
  groundScale: 0.5,
  sideSpans: [{ x1: 0, x2: FALL_END, plain: true }],
  room: { x1: FALL_ROOM, x2: FALL_W, y1: 350, y2: 1050 },
  fall: { pipe: { x: 700, w: 1000 }, portal: { x: 9300, y: 1005 }, wave: true },
  walls: [
    // Площадка, куда падает отряд из трубы
    { x: 0, y: 1240, w: 1400, h: 160, mixed: true },
    // Опоры над пропастью (контрольные точки)
    pillar(2660, 960, 360), pillar(3780, 980, 200), pillar(5180, 880, 300), pillar(7220, 880, 300),
    // Площадка с порталом
    { x: 8500, y: 1100, w: FALL_END - 8500, h: 300, mixed: true },
    // Стена между полосой и комнатой; комната — коридор 700 в высоту
    { x: FALL_END, y: 0, w: FALL_ROOM - FALL_END, h: 1400 },
    { x: FALL_ROOM, y: 0, w: FALL_W - FALL_ROOM, h: 350 }, { x: FALL_ROOM, y: 1050, w: FALL_W - FALL_ROOM, h: 350 }
  ],
  ledges: [
    A(1480, 1150, 160), A(1720, 1060, 160), A(1960, 1120, 140), A(2180, 1020, 160), A(2420, 940, 160),
    A(4060, 900, 150), A(4290, 820, 150), A(4520, 900, 140), A(4740, 980, 150), A(4960, 900, 150),
    A(6300, 860, 160),
    A(7600, 960, 150), A(7830, 880, 150), A(8060, 960, 150), A(8280, 1040, 150)
  ],
  // Горизонтальные лифты: от опоры к опоре (последний — от полки к опоре)
  lifts: [
    { x: 3030, x2: 3620, w: 150, y1: 960, period: 6 },
    { x: 5490, x2: 6080, w: 150, y1: 880, period: 6 },
    { x: 6470, x2: 7060, w: 150, y1: 860, period: 6, offset: 1.5 }
  ],
  pickups: [p(2840, 920), p(5330, 840), p(7370, 840)]
});

// «Карманный» мир (финал «Завода», фаза 3б): 8 бит, 4 оттенка (js/render-gb.js). Слева направо: платформер по
// искажённому миру (дома с крышей вверх ногами, деревья корнями вверх, вода течёт вверх, вращающиеся башни,
// вещи меняют форму) → барьер → раннер «T-DINO-RXE» на платформе до второго барьера → ворота → комната сверху
// с головоломкой из четырёх секций и последней консолью.
const POCKET_FLOOR = 1240;
const POCKET_GATE = 9780; // второй барьер: ворота
const POCKET_ROOM = 9900;
const POCKET_W = 11600;
const POCKET_CX = 10750; // середина головоломки
const POCKET_CY = 860;
const gornPocketWorld = factoryMap({
  id: "factory-6-pocket", label: TEXT["factory-6"]["pocket.label"], width: POCKET_W, height: 1400, seed: 383, viewHeight: 700,
  groundScale: 0.25,
  sideSpans: [{ x1: 0, x2: POCKET_GATE + 60, plain: true }],
  gb: {
    floorY: POCKET_FLOOR,
    room: { x1: POCKET_GATE + 60, x2: POCKET_W, y1: 480, y2: POCKET_FLOOR },
    barriers: [{ x: 3820, w: 60 }],
    decor: [
      { kind: "house", x: 420 }, { kind: "morph", x: 640 }, { kind: "tree", x: 1080 }, { kind: "pipe", x: 1380 },
      { kind: "spin", x: 1900, h: 60, speed: 0.3 }, { kind: "house", x: 2200 }, { kind: "morph", x: 2560 },
      { kind: "tree", x: 2700 }, { kind: "pipe", x: 3150 }, { kind: "spin", x: 3500, h: 44, speed: -0.45, phase: 1 },
      { kind: "morph", x: 3680 },
      // Раннер: мимо проносится тот же искажённый мир
      { kind: "tree", x: 4400 }, { kind: "house", x: 5100 }, { kind: "spin", x: 5800, h: 70, speed: 0.5 }, { kind: "pipe", x: 6500 },
      { kind: "tree", x: 7100 }, { kind: "house", x: 7800 }, { kind: "spin", x: 8400, h: 50, speed: -0.3 }, { kind: "tree", x: 9000 }
    ],
    puzzle: {
      tile: 240,
      tiles: [
        { x: POCKET_CX - 120, y: POCKET_CY - 120, col: 0, row: 0 }, { x: POCKET_CX + 120, y: POCKET_CY - 120, col: 1, row: 0 },
        { x: POCKET_CX - 120, y: POCKET_CY + 120, col: 0, row: 1 }, { x: POCKET_CX + 120, y: POCKET_CY + 120, col: 1, row: 1 }
      ],
      pads: [
        { x: POCKET_CX - 460, y: POCKET_CY - 200, r: 60 }, { x: POCKET_CX + 460, y: POCKET_CY - 200, r: 60 },
        { x: POCKET_CX - 460, y: POCKET_CY + 200, r: 60 }, { x: POCKET_CX + 460, y: POCKET_CY + 200, r: 60 }
      ]
    }
  },
  walls: [
    { x: 0, y: POCKET_FLOOR, w: POCKET_W, h: 1400 - POCKET_FLOOR },
    // Платформер: кирпичные уступы
    { x: 700, y: 1150, w: 160, h: 90 }, { x: 1500, y: 1060, w: 120, h: 180 }, { x: 2400, y: 1120, w: 200, h: 120 },
    { x: 3000, y: 1060, w: 140, h: 180 },
    // Второй барьер (ворота снизу) и стена над комнатой
    { x: POCKET_GATE, y: 0, w: POCKET_ROOM - POCKET_GATE, h: 1100 },
    { x: POCKET_ROOM, y: 0, w: POCKET_W - POCKET_ROOM, h: 480 }
  ],
  gates: [{ id: "pocket-gate", x: POCKET_GATE, y: 1100, w: POCKET_ROOM - POCKET_GATE, h: POCKET_FLOOR - 1100, on: "pocket:open" }],
  ledges: [L(1250, 1080, 160), L(1700, 960, 180), L(2000, 880, 160), L(2750, 1080, 180), L(3250, 1000, 200)],
  pickups: [p(1780, 930), p(3330, 970), p(10100, 700)]
});

// Финал «Завода» (ROADMAP.md §8) — миссия из шести сцен: зал «Горна» и провал пола → туннель со стеной-измельчителем
// и три волны, консоль 1 → цех поршней, консоль 2 → «Гайка, Ёж и Стриж бегут помочь» (крюки, «Гамма», панель) →
// падение в трубе и полувиртуальный платформер → «карманный» мир 8 бит, последняя консоль → аутро.
// Доп. задания — у каждой сцены свои (FINALE_SIDE); находка — в зале. Награды «жизнь», «быстрый ремонт» и дроны
// остаются до конца миссии (campaign.js, perks). talk — разговор на тёмном экране перехода к следующей сцене.
const sideText = (key) => TEXT["factory-6"]["side." + key];
const FINALE_SIDE = {
  // Зал «Горна»: пока не подъехал к нему — можно обшарить зал
  hall: [
    { id: "cache", type: "cache", title: sideText("cache.title"), done: sideText("cache.done"), x: 250, y: 2300, reward: "life",
      hint: { at: 8, from: CAST.gaika, text: sideText("cache.hint.text") } }
  ],
  // Туннель и площадка с тремя волнами
  tunnel: [
    { id: "heavies", type: "bounty", title: sideText("heavies.title"), done: sideText("heavies.done"), enemies: ["heavy"], count: 3,
      itemLabel: sideText("heavies.itemLabel"), reward: "droneMedic", hint: { at: 50, from: CAST.bor, text: sideText("heavies.hint.text") } }
  ],
  // Цех поршней: ящики на верхних полках (верх полки − 26)
  press: [
    { id: "parts", type: "collect", title: sideText("parts.title"), done: sideText("parts.done"), itemLabel: sideText("parts.itemLabel"),
      items: [p(2910, 1054), p(5150, 794), p(9175, 974)], reward: "life", hint: { at: 14, from: CAST.gaika, text: sideText("parts.hint.text") } }
  ],
  // Сектор «Гамма»: глушилка в углу комнаты
  hooks: [
    { id: "jammer", type: "outpost", title: sideText("jammer.title"), done: sideText("jammer.done"), label: sideText("jammer.label"),
      x: 9300, y: 200, reward: "droneGunner", hint: { at: 60, from: CAST.strizh, text: sideText("jammer.hint.text") } }
  ],
  // Труба и платформер: дроны
  fall: [
    { id: "swarm", type: "bounty", title: sideText("swarm.title"), done: sideText("swarm.done"), enemies: ["drone"], count: 10,
      itemLabel: sideText("swarm.itemLabel"), reward: "life", hint: { at: 4, from: CAST.bor, text: sideText("swarm.hint.text") } }
  ],
  // «Карманный» мир: картриджи на уступах до барьера (за барьером не вернуться)
  pocket: [
    { id: "carts", type: "collect", title: sideText("carts.title"), done: sideText("carts.done"), itemLabel: sideText("carts.itemLabel"),
      items: [p(1330, 1054), p(2080, 854), p(2840, 1054)], reward: "droneShield", hint: { at: 13, from: CAST.gaika, text: sideText("carts.hint.text") } }
  ]
};
// Разговор между сценами (окно диалога, как перед миссией): реплики — TEXT["factory-6"]["talk[N]"], music — тема окна
const finaleTalk = (index, music) => ({ lines: TEXT["factory-6"]["talk[" + index + "]"], music });
{
  const [guards] = gornHall.waves;
  gornHall.scenes = [
    // Зал «Горна»: охрана у входа, «Горн» спит под заслонками. Подъехал к нему — протокол сброса, пол проваливается
    {
      map: gornHall.map, start: gornHall.start, respawn: gornHall.respawn, allies: gornHall.allies, messages: gornHall.messages,
      // У «Горна» — его танки: стоят и только следят башнями за отрядом (watch, campaign.js), не стреляют
      waves: [guards, { at: 0, enemies: [
        { type: "gorn", x: 1800, y: 1000, mouths: gornMouths, dormant: true },
        ...[[1480, 1120], [2120, 1120], [1420, 820], [2180, 820], [1640, 1250], [1960, 1250]].map(([x, y], index) =>
          ({ type: index < 2 ? "heavy" : index < 4 ? "gunner" : "trooper", x, y, watch: true }))
      ] }],
      objective: {
        type: "approach", musicOff: true, zone: { x: 1800, y: 1450, r: 200 }, look: { x: 1800, y: 1000, r: 110 }, from: CAST.gorn, lockText: TEXT["factory-6"]["hall.reset"],
        label: TEXT["factory-6"]["hall.zone"], chip: TEXT["factory-6"]["hall.chip"]
      },
      // Без тревоги (она — со второй сцены); тема — обычная, пока не подъехали, у «Горна» музыка обрывается
      fadeOut: "black", quietEnd: true, calmMusic: true, side: FINALE_SIDE.hall, relic: gornHall.relic, talk: finaleTalk(0, "finale")
    },
    // Туннель под заводом: убежать вниз от стены с измельчителем. У одного экрана — экран делится по игрокам
    {
      map: gornTunnel, start: p(750, 500), respawn: [p(750, 500)], split: true, alarm: true, music: "finale",
      allies: gornHall.allies.map((ally, index) => ({ ...ally, x: 600 + index * 300, y: 420 })),
      messages: [
        { at: 0.8, from: CAST.bor, text: TEXT["factory-6"]["tunnel.messages[0]"] },
        { at: 6, from: CAST.gaika, text: TEXT["factory-6"]["tunnel.messages[1]"] }
      ],
      waves: [],
      objective: {
        // Скорость стены 125: самый медленный корпус (168) с объездами успевает, но без запаса
        type: "chase", exit: { y: TUNNEL_END + 100 }, scroll: { stop: TUNNEL_END - 10, speed: 125, delay: 4 }, spinDown: 3,
        from: CAST.gorn, stopText: TEXT["factory-6"]["tunnel.stop"], mergeFrom: CAST.bor, mergeText: TEXT["factory-6"]["tunnel.merge"],
        // Дальше на площадке — три волны «Горна», общее «Оглушение» и первая консоль (OBJECTIVES.gornCore)
        then: {
          type: "gornCore", respawn: [p(750, 5250), p(560, 5250), p(940, 5250)], gap: 3, stunWait: 15,
          waves: [
            { from: CAST.gorn, text: TEXT["factory-6"]["core.waves[0]"], enemies: [
              e("trooper", 320, 5880), e("trooper", 1180, 5880), e("shotgun", 750, 5950), e("scout", 100, 5450)
            ] },
            { from: CAST.gaika, text: TEXT["factory-6"]["core.waves[1]"], shake: true, enemies: [
              e("trooper", 150, 5950), e("trooper", 1350, 5950), e("heavy", 750, 5950), e("shotgun", 100, 5400),
              e("runner", 1400, 5400), e("mortar", 1000, 5950)
            ] },
            { from: CAST.gorn, text: TEXT["factory-6"]["core.waves[2]"], lasers: true,
              stun: { from: CAST.gaika, text: TEXT["factory-6"]["core.stun"] }, enemies: [
                e("heavy", 300, 5950), e("heavy", 1200, 5950), e("gunner", 750, 5960), e("lancer", 100, 5600),
                e("trooper", 1400, 5600), e("trooper", 500, 5950), e("berserk", 1000, 5950)
              ] }
          ],
          console: { x: 750, y: 5600, w: 130, h: 80, health: 14, label: TEXT["factory-6"]["core.console"] },
          consoleLine: { from: CAST.gaika, text: TEXT["factory-6"]["core.consoleLine"] },
          stunReady: { from: CAST.gaika, text: TEXT["factory-6"]["core.stunReady"] }
        }
      },
      fadeOut: "white", quietEnd: true, side: FINALE_SIDE.tunnel, talk: finaleTalk(1, "finale")
    },
    // Цех поршней: платформер, камера всё время немного трясётся. Поршни, площадки, два нападения с переворотом
    // гравитации, проход в комнату, консоль 2, стены сдвигаются — затухание
    {
      map: gornPressHall, start: p(200, 1200), respawn: [p(200, 1200)], allies: [], ambientShake: 1.2, alarm: true, music: "finale",
      messages: [
        { at: 1, from: CAST.gaika, text: TEXT["factory-6"]["press.messages[0]"] },
        { at: 6, from: CAST.gaika, text: TEXT["factory-6"]["press.messages[1]"] }
      ],
      waves: [
        { zone: { x: 2330, y: 1200, r: 160 }, checkpoint: p(2250, 1200), from: CAST.gaika, text: TEXT["factory-6"]["press.waves[0]"], enemies: [] },
        // Нападение 1: под потолком, гравитация переворачивается
        { zone: { x: 2700, y: 1150, r: 250 }, checkpoint: p(2650, 1200), raid: true, gravity: true, from: CAST.gorn, text: TEXT["factory-6"]["press.waves[1]"],
          enemies: [
            e("shotgun", 3000, 1214), e("trooper", 3250, 1214), more("trooper", 3450, 1214), e("scout", 3260, on(0, 1000).y), e("drone", 3100, 700, "hunt")
          ] },
        { zone: { x: 3950, y: 1200, r: 160 }, checkpoint: p(3900, 1200), from: CAST.gaika, text: TEXT["factory-6"]["press.waves[3]"], enemies: [] },
        // Нападение 2: этажи из полок
        { zone: { x: 4800, y: 1150, r: 250 }, checkpoint: p(4750, 1200), raid: true, from: CAST.gorn, text: TEXT["factory-6"]["press.waves[4]"],
          enemies: [
            more("trooper", 5100, 1214), e("heavy", 5450, 1214), e("sniper", 5300, on(0, 950).y), e("mortar", 5150, on(0, 820).y),
            e("drone", 5000, 650, "hunt")
          ] },
        { zone: { x: 5600, y: 1200, r: 160 }, from: CAST.gaika, text: TEXT["factory-6"]["press.waves[5]"], enemies: [] },
        // Нападение 3: под потолком, гравитация переворачивается
        { zone: { x: 6500, y: 1150, r: 250 }, checkpoint: p(6450, 1200), raid: true, gravity: true, from: CAST.gorn, text: TEXT["factory-6"]["press.waves[2]"],
          enemies: [
            e("trooper", 6800, 1214), more("trooper", 7100, 1214), e("lancer", 7000, on(0, 1060).y), e("berserk", 7300, 1214),
            e("drone", 6700, 700, "hunt"), more("drone", 7200, 700, "hunt")
          ] },
        { zone: { x: 7450, y: 1200, r: 160 }, checkpoint: p(7420, 1200), from: CAST.gaika, text: TEXT["factory-6"]["press.waves[6]"], enemies: [] },
        // Нападение 4: самое большое, посреди — поршень (он бьёт и врагов)
        { zone: { x: 8500, y: 1150, r: 250 }, checkpoint: p(8450, 1200), raid: true, from: CAST.gorn, text: TEXT["factory-6"]["press.waves[7]"],
          enemies: [
            e("heavy", 9100, 1214), more("heavy", 9350, 1214), e("gunner", 9000, on(0, 1000).y), e("trooper", 8700, 1214),
            e("runner", 9250, 1214), e("drone", 8800, 650, "hunt"), more("drone", 9200, 650, "hunt")
          ] }
      ],
      objective: {
        type: "gornPress", portalEvent: "press:portal", portalY: 1120, flipEvery: 7, closeTime: 5,
        console: { x: 10300, y: 700, w: 130, h: 80, health: 14, label: TEXT["factory-6"]["core.console"] },
        portalLine: { from: CAST.gaika, text: TEXT["factory-6"]["press.portal"] },
        consoleLine: { from: CAST.gaika, text: TEXT["factory-6"]["press.consoleLine"] },
        closeLine: { from: CAST.gaika, text: TEXT["factory-6"]["press.close"] }
      },
      fadeOut: "black", quietEnd: true, side: FINALE_SIDE.press, talk: finaleTalk(2, "sad")
    },
    // Гайка, Ёж и Стриж бегут помочь: связь с Искрой потеряна. Подъём к подвесной ленте, крюки над цехом сборки,
    // сектор «Гамма» (тревога, нападение, Дредноут), снова крюки, второй цех и панель управления — затухание.
    // Игроки — на своих танках; Гайка, Ёж и Стриж — союзники. Камера не трясётся, звуки цеха — до тревоги
    {
      map: gornHookHall, start: p(200, 1200), respawn: [p(200, 1200), p(120, 1200)], factoryHum: true, music: "finale",
      allies: [
        { x: 320, y: 1200, hull: "light", weapon: "mender", module: "repair", palette: 2, name: CAST.gaika },
        { x: 420, y: 1200, hull: "medium", weapon: "mortar", module: "shield", name: CAST.ezh },
        { x: 520, y: 1200, hull: "light", weapon: "hornet", module: "dash", name: CAST.strizh }
      ],
      messages: [
        { at: 0.8, from: CAST.gaika, text: TEXT["factory-6"]["hooks.messages[0]"] },
        { at: 3, from: CAST.bor, text: TEXT["factory-6"]["hooks.messages[1]"] },
        { at: 7, from: CAST.ezh, text: TEXT["factory-6"]["hooks.messages[2]"] },
        { at: 13, from: CAST.strizh, text: TEXT["factory-6"]["hooks.messages[3]"] }
      ],
      waves: [],
      objective: {
        type: "gornHooks", introLock: 4.5, climbWait: 20, endDelay: 1.8,
        rides: [
          {
            rail: 0, zone: { x1: 2150, x2: 2520, y: 400 }, board: p(2335, 372), lock: 2.5,
            respawn: [p(2335, 360), p(2240, 360), p(2440, 360)], land: p(6450, 530), landRespawn: [p(6450, 530), p(6300, 530), p(6650, 530)],
            voidY: 1300, line: { from: CAST.gaika, text: TEXT["factory-6"]["hooks.give"] }
          },
          {
            rail: 1, zone: { x1: 10620, x2: 10950, y: 700 }, board: p(10785, 672), lock: 0,
            respawn: [p(10785, 660), p(10700, 660), p(10870, 660)], land: p(13250, 810), landRespawn: [p(13250, 810), p(13100, 810), p(13400, 810)],
            voidY: 1300, line: { from: CAST.gaika, text: TEXT["factory-6"]["hooks.again"] }
          }
        ],
        fallLine: { from: CAST.gaika, text: TEXT["factory-6"]["hooks.fall"] },
        gamma: {
          x1: GAMMA_X1 + 40, door: p(GAMMA_X1 + 60, 560), respawn: [p(7100, 560), p(7100, 440), p(7100, 680)],
          after: [p(9650, 1200), p(9750, 1200)], gateEvent: "gamma:open",
          alarmLine: { text: TEXT["factory-6"]["gamma.alarm"] },
          raid: [
            e("trooper", 9000, 420), more("trooper", 9100, 950), e("heavy", 9250, 700), e("shotgun", 8800, 250),
            e("runner", 8800, 1200), e("mortar", 9350, 250)
          ],
          // Два Дредноута (как в Лесу), каждый слабее одного прежнего
          bosses: [{ type: "boss", x: 8650, y: 420, healthScale: 0.45 }, { type: "boss", x: 8650, y: 1000, healthScale: 0.45 }],
          bossLine: { from: CAST.strizh, text: TEXT["factory-6"]["gamma.boss"] },
          openLine: { from: CAST.gaika, text: TEXT["factory-6"]["gamma.open"] }
        },
        workshop: {
          x1: SHOP_X1 + 40, door: p(SHOP_X1 + 60, 840), respawn: [p(13800, 840), p(13800, 720), p(13800, 960)],
          raid: [
            e("heavy", 15000, 500), e("gunner", 15150, 900), e("trooper", 14900, 250), more("trooper", 14900, 1200),
            e("lancer", 15250, 650), more("berserk", 14700, 1150), e("shotgun", 15300, 300)
          ],
          raidLine: { from: CAST.gorn, text: TEXT["factory-6"]["shop.raid"] },
          console: { x: 15100, y: 700, w: 130, h: 80, health: 14, label: TEXT["factory-6"]["shop.console"] },
          consoleLine: { from: CAST.gaika, text: TEXT["factory-6"]["shop.consoleLine"] },
          doneLine: { from: CAST.gaika, text: TEXT["factory-6"]["shop.done"] }
        }
      },
      fadeOut: "black", quietEnd: true, side: FINALE_SIDE.hooks, talk: finaleTalk(3, "sad")
    },
    // Фаза 3: комната, где кончилась фаза 2, — стены не расходятся, пол проваливается; падение в трубе (только башня,
    // дроны), зависание и полувиртуальный платформер: волна слева, полки появляются перед танком, лифты, портал
    {
      map: gornFallHall, start: p(10800, 700), respawn: [p(10800, 700)], allies: [], music: "finale",
      waves: [],
      objective: {
        type: "gornFall", grindAt: 0.7, dropAt: 3.4, fadeTime: 0.8,
        lockLine: { from: CAST.gorn, text: TEXT["factory-6"]["fall.lock"] },
        pipe: {
          x: 700, y: 330, gap: 120, spread: 380, firstAt: 2.2, gapTime: 1.6, outTime: 1.4, hoverTime: 1.4, trickle: 0.7, droneSpeed: 0.7,
          line: { from: CAST.gaika, text: TEXT["factory-6"]["fall.pipe"] },
          waves: [
            { count: 3 },
            { count: 5, from: CAST.gorn, text: TEXT["factory-6"]["fall.drones"] },
            { count: 6, top: true, from: CAST.gaika, text: TEXT["factory-6"]["fall.drones2"] }
          ],
          doneLine: { from: CAST.gaika, text: TEXT["factory-6"]["fall.pipeEnd"] },
          hoverLine: { from: CAST.gorn, text: TEXT["factory-6"]["fall.hover"] }
        },
        run: {
          start: p(700, 1200), respawn: [p(700, 1200), p(560, 1200), p(840, 1200)], reveal: 360,
          wave: { back: 700, delay: 2.5, speed: 78, damage: 1.5, stop: 8700 },
          line: { from: CAST.gaika, text: TEXT["factory-6"]["fall.run"] },
          checkpoints: [
            { x: 2700, respawn: [p(2840, 930), p(2740, 930), p(2940, 930)] },
            { x: 5220, respawn: [p(5330, 850), p(5250, 850), p(5410, 850)] },
            { x: 7260, respawn: [p(7370, 850), p(7290, 850), p(7450, 850)] }
          ],
          fall: { voidY: 1300, damage: 2, line: { from: CAST.gaika, text: TEXT["factory-6"]["fall.void"] } },
          drones: { first: 4, every: 5, max: 2, y1: 450, y2: 950, line: { from: CAST.gaika, text: TEXT["factory-6"]["fall.chase"] } },
          exit: { x: 9300, y: 1040, r: 50, h: 160 }
        }
      },
      fadeOut: "black", quietEnd: true, side: FINALE_SIDE.fall, talk: finaleTalk(4, "sad")
    },
    // Фаза 3б: «карманный» мир (8 бит): платформер по искажённому миру, раннер «T-DINO-RXE», головоломка из четырёх
    // секций, последняя консоль; мир распадается → белый экран, музыка обрывается → аутро. Это последняя сцена
    {
      map: gornPocketWorld, start: p(200, 1200), respawn: [p(200, 1200), p(120, 1200)], allies: [], music: "pocket",
      messages: [
        { at: 1, from: CAST.gaika, text: TEXT["factory-6"]["pocket.messages[0]"] },
        { at: 4.5, from: CAST.gorn, text: TEXT["factory-6"]["pocket.messages[1]"] },
        { at: 9, from: CAST.bor, text: TEXT["factory-6"]["pocket.messages[2]"] }
      ],
      waves: [
        { zone: { x: 900, y: 1200, r: 260 }, checkpoint: p(900, 1200), from: CAST.gorn, text: TEXT["factory-6"]["pocket.waves[0]"], enemies: [
          e("trooper", 1700, 1214), e("scout", 2080, 850), e("drone", 1600, 700, "hunt")
        ] },
        { zone: { x: 2300, y: 1200, r: 260 }, checkpoint: p(2300, 1200), from: CAST.gaika, text: TEXT["factory-6"]["pocket.waves[1]"], enemies: [
          e("trooper", 3060, 1030), e("shotgun", 3350, 1214), e("drone", 2900, 650, "hunt"), e("drone", 3100, 700, "hunt")
        ] }
      ],
      objective: {
        type: "gornPocket", gateEvent: "pocket:open", whiteHold: 2.4, start: [1, 2, 3, 1],
        runner: {
          startX: 3880, x0: 3960, end: 9300, floorY: POCKET_FLOOR, cart: 16, speed: 170, boost: 480, accel: 260,
          target: 8, first: 2.5, every: 2.2, ahead: 1100, cactusSpeed: 55,
          sequence: ["cactus", "cactus", "cactusJump", "cactus", "cactusBig", "cactusJump", "cactus", "cactusBig", "cactus", "cactusJump"],
          line: { from: CAST.gaika, text: TEXT["factory-6"]["pocket.runner"] },
          hitLine: { from: CAST.gaika, text: TEXT["factory-6"]["pocket.hit"] },
          boostLine: { from: CAST.bor, text: TEXT["factory-6"]["pocket.boost"] }
        },
        stopLine: { from: CAST.gaika, text: TEXT["factory-6"]["pocket.stop"] },
        room: { x1: POCKET_ROOM, door: p(POCKET_GATE + 60, 1170), respawn: [p(10050, 1170), p(10050, 1080), p(10150, 1170)] },
        puzzleLine: { from: CAST.gaika, text: TEXT["factory-6"]["pocket.puzzle"] },
        console: { x: POCKET_CX, y: POCKET_CY, w: 130, h: 90, health: 12, label: TEXT["factory-6"]["pocket.console"] },
        consoleLine: { from: CAST.bor, text: TEXT["factory-6"]["pocket.consoleLine"] },
        consoleDrones: [e("drone", POCKET_CX - 700, 600, "hunt"), e("drone", POCKET_CX + 700, 600, "hunt"), e("drone", POCKET_CX, 1180, "hunt")],
        collapse: {
          time: 7.2,
          lines: [
            { at: 0.6, from: CAST.gorn, text: TEXT["factory-6"]["pocket.error"], error: true },
            { at: 3.2, from: CAST.gaika, text: TEXT["factory-6"]["pocket.gotHim"] },
            { at: 5.6, from: CAST.ezh, text: TEXT["factory-6"]["pocket.finish"] }
          ]
        }
      },
      quietEnd: true, side: FINALE_SIDE.pocket,
      outro: TEXT["factory-6"]["pocket.outro"],
      outroMusic: "sad"
    }
  ];
  gornHall.side = Object.values(FINALE_SIDE).flat();
}

// --- Доп. задания обычного боя ---
// По два на миссию (в финалах из сцен — по три): те, что ближе к её цели; за каждое — две награды. Остальные задания
// миссии встречаются только в «Полном бою». { миссия: { задание: [награды] } }
const MAIN_SIDE = {
  "forest-1": { sych: ["ally", "regen"], tower: ["intel", "life"] },
  "forest-2": { ace: ["strike", "life"], fuel: ["sabotage", "weaken"] },
  "forest-3": { radio: ["intel", "sabotage"], troopers: ["droneMedic", "regen"] },
  "forest-4": { ace: ["strike", "life"], barrels: ["regen", "droneMedic"] },
  "forest-5": { filin: ["ally", "regen"], turrets: ["weaken", "strike"] },
  "forest-6": { kedr: ["ally", "life"], fuel: ["bossDisarm", "strike"] },
  "desert-1": { water: ["regen", "life"], ace: ["strike", "intel"] },
  "desert-2": { varan: ["ally", "regen"], fuel: ["sabotage", "strike"] },
  "desert-3": { parts: ["regen", "droneMedic"], tower: ["droneGunner", "life"] },
  "desert-4": { tushkan: ["ally", "regen"], powder: ["sabotage", "strike"] },
  "desert-5": { beacon: ["droneMedic", "life"], fast: ["weaken", "regen"] },
  "desert-6": { fenek: ["ally", "regen"], fuel: ["bossDisarm", "life"] },
  "winter-1": { pesets: ["ally", "regen"], meteo: ["droneMedic", "strike"] },
  "winter-2": { barrels: ["regen", "life"], ace: ["strike", "droneInterceptor"] },
  "winter-3": { tower: ["droneMedic", "intel"], morzh: ["ally", "life"] },
  "winter-4": { radio: ["intel", "sabotage"], snipers: ["weaken", "strike"] },
  "winter-5": { belka: ["ally", "regen"], ace: ["strike", "droneInterceptor"] },
  "winter-6": { tyulen: ["ally", "life"], fuel: ["bossDisarm", "regen"] },
  "factory-1": { shurup: ["ally", "regen"], turrets: ["weaken", "strike"] },
  "factory-2": { ace: ["strike", "life"], gears: ["regen", "droneMedic"] },
  "factory-3": { sverchok: ["ally", "regen"], tower: ["intel", "sabotage"] },
  "factory-4": { ladles: ["sabotage", "weaken"], ace: ["strike", "life"] },
  "factory-5": { panels: ["sabotage", "strike"], klest: ["ally", "regen"] },
  "factory-6": { parts: ["life", "regen"], jammer: ["droneGunner", "life"], carts: ["droneShield", "regen"] },
  "xmas-1": { snegir: ["ally", "regen"], lanterns: ["droneScout", "life"] },
  "xmas-2": { shchegol: ["ally", "life"], fuel: ["sabotage", "weaken"] },
  "xmas-3": { radio: ["intel", "sabotage"], klest: ["ally", "life"] },
  "xmas-4": { lodge: ["life", "regen"], mortars: ["droneMedic", "weaken"] },
  "xmas-5": { sviristel: ["ally", "regen"], lanterns: ["life", "droneMedic"] },
  "xmas-6": { zyablik: ["ally", "life"], rollers: ["droneMedic", "regen"], silence: ["droneShield", "life"] },
  "glitch-1": { kubik: ["ally", "regen"], jammers: ["droneGunner", "life"] },
  "glitch-2": { floppies: ["life", "droneInterceptor"], ace: ["strike", "regen"] },
  "glitch-3": { switches: ["sabotage", "weaken"], vintik: ["ally", "life"] },
  "glitch-4": { chair: ["life", "regen"], boltik: ["ally", "droneMedic"] },
  "glitch-5": { cache: ["life", "droneShield"], ace: ["strike", "regen"] },
  "glitch-6": { nodes: ["sabotage", "weaken"], patches: ["regen", "droneShield"] },
  "glitch-7": { shards: ["regen", "life"], ace: ["strike", "droneGunner"] }
};
// side — задания обычного боя (их считает меню), sideFull — все задания, для «Полного боя»
for (const world of ALL_WORLDS) {
  for (const mission of world.missions) {
    const main = MAIN_SIDE[mission.id];
    for (const part of [mission, ...(mission.scenes || [])]) {
      const all = (part.side || []).map((quest) => (main && main[quest.id] ? { ...quest, reward: main[quest.id] } : quest));
      part.sideFull = all;
      part.side = main ? all.filter((quest) => main[quest.id]) : all;
    }
    mission.hasFull = [mission, ...(mission.scenes || [])].some((part) => part.sideFull.length > part.side.length || /"(full|inFull)":/.test(JSON.stringify([part.waves, part.objective])));
  }
}

// Волны, реплики и цель одной из версий: лишнее (full) убрать, отличия полного боя (inFull) применить
function fitVersion(value, full) {
  if (Array.isArray(value)) return value.filter((item) => full || !(item && item.full === true)).map((item) => fitVersion(item, full));
  if (!value || typeof value !== "object") return value;
  const { inFull, ...rest } = value;
  if (full) Object.assign(rest, inFull);
  for (const key of Object.keys(rest)) rest[key] = fitVersion(rest[key], full);
  return rest;
}

// Миссия для боя: обычная или длинная («Полный бой»). fullFight у миссии — звёзды и жизни длинной версии
export function missionVersion(def, full = false) {
  const version = (part) => ({
    ...part, waves: fitVersion(part.waves || [], full), messages: fitVersion(part.messages || [], full), objective: fitVersion(part.objective, full),
    side: full ? part.sideFull || part.side : part.side
  });
  return { ...version(def), ...(def.scenes ? { scenes: def.scenes.map(version) } : {}), ...(full ? def.fullFight : {}), isFull: Boolean(full) };
}

// chain — цепочка открытия: основная кампания одна на все миры, у каждого DLC своя.
// requires — миссия, после победы в которой открывается первая миссия мира (DLC «Сбой» ждёт «Горна»).
// Бонусная миссия (bonus — id миссии, после которой открывается) — в своей цепочке из одной миссии: основную не держит.
export const MISSIONS = WORLDS.flatMap((world) => world.missions.map((mission) => ({
  ...mission, world: world.id, dlc: Boolean(world.dlc),
  chain: mission.bonus ? mission.id : world.dlc ? world.id : "main",
  requires: mission.bonus || world.requires || null
})));
export const MISSION_BY_ID = Object.fromEntries(MISSIONS.map((mission) => [mission.id, mission]));
