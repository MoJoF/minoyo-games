// Каталог текстур: координаты спрайтов в листах (client/assets/sprites/).
// Источник: client/assets/textures/ (исходники пользователя). Координаты получены
// автоматическим разбором атласа на связные области и проверены визуально.
//
// Размеры в исходниках рассчитаны на сетку 16 px; в игре рисуются с масштабом
// SPRITE_SCALE = 2, что даёт утверждённый тайл 32×32 px (ADR-003).
//
// ВНИМАНИЕ: идентификаторы ниже ВРЕМЕННЫЕ, названы по внешнему виду.
// Часть предметов не опознана точно (помечены «?»), см. process/05_TEXTURES.md.

export const SPRITE_SCALE = 2;

/** Файлы листов. Ключ — идентификатор ресурса в загрузчике. */
export const SHEET_FILES = Object.freeze({
  atlas: 'client/assets/sprites/atlas.png',
  maleWalk: 'client/assets/sprites/characters-male-walk.png',
  femaleWalk: 'client/assets/sprites/characters-female-walk.png',
  uiBox: 'client/assets/sprites/ui-box.png',
  extra: 'client/assets/sprites/extra.png',
  goods: 'client/assets/sprites/goods.png',
  world: 'client/assets/sprites/world.png',
  people: 'client/assets/sprites/people.png',
});

/**
 * Недостающие текстуры (этап 15б): лист extra.png рисует tools/draw-extra-sprites.mjs
 * цветами палитры atlas.png. ВРЕМЕННО: нарисованы Claude, пользователь может заменить лист
 * своим с теми же координатами. id -> [x, y, w, h].
 *   sidewalk, asphalt — блоки 32×32 = 2×2 тайла игры (как пол), рисуются ×2;
 *   door — дверь в тонкой стене (вид сбоку), ×2; road-dash-* — штрих разметки, ×2;
 *   dirt-* — пятна грязи, ×2; thief-mark — значок вора, ×2;
 *   mop-floor, mop-held — швабра на полу и в руках, ×2 (пользователь 2026-12-08);
 *   icon-* — иконки HUD и уведомлений 8×8 (звезда и предупреждение 9 px), ×1;
 *   pause-button — кнопка паузы целиком 20×20 (фон DOM-кнопки #pause-button), ×1 игрового пикселя;
 *   poster-*, sign, plant, lamp — декор (этап 15в, rendering/decor.js), ×2.
 */
export const EXTRA_SPRITES = Object.freeze({
  sidewalk: [0, 0, 32, 32],
  asphalt: [32, 0, 32, 32],
  door: [64, 0, 6, 16],
  'road-dash-v': [72, 0, 2, 12],
  'road-dash-h': [76, 0, 12, 2],
  'thief-mark': [100, 0, 9, 13],
  'dirt-1': [64, 16, 12, 8],
  'dirt-2': [78, 16, 12, 8],
  'dirt-3': [92, 16, 12, 8],
  'mop-floor': [64, 26, 21, 13],
  'mop-held': [88, 26, 13, 21],
  'icon-coin': [0, 48, 8, 8],
  'icon-calendar': [10, 48, 8, 8],
  'icon-clock': [20, 48, 8, 8],
  'icon-star': [30, 48, 9, 9],
  'icon-info': [41, 48, 8, 8],
  'icon-success': [51, 48, 8, 8],
  'icon-warning': [61, 48, 9, 8],
  'icon-error': [72, 48, 8, 8],
  'pause-button': [106, 16, 20, 20],
  'poster-sale': [0, 64, 12, 14],
  'poster-fruit': [14, 64, 12, 14],
  sign: [28, 64, 14, 18],
  plant: [44, 64, 12, 20],
  lamp: [58, 64, 8, 40],
});

/** Размер листа extra.png. */
export const EXTRA_SHEET_SIZE = Object.freeze({ w: 128, h: 112 });

/** Спрайты атласа: id -> [x, y, w, h] в пикселях исходника. */
export const ATLAS_SPRITES = Object.freeze({
  // Оборудование («ХРАНЕНИЕ»)
  'meat-fridge': [205, 156, 48, 38],
  'meat-semi-fridge': [254, 158, 48, 36],
  'veg-rack-scales': [303, 159, 76, 35], // стеллаж для овощей с весами
  'veg-basket': [380, 180, 10, 14],
  'frozen-fridge': [205, 196, 46, 21],
  'shelf-small': [252, 196, 48, 33],
  'shelf-wide': [301, 196, 48, 27],
  'storage-unit': [205, 230, 32, 21], // камера хранения (вторая копия в атласе не используется)
  checkout: [238, 235, 64, 39],
  'anti-theft-gate': [303, 245, 16, 28], // арка антикражных ворот
  'trash-can': [322, 243, 10, 14],
  mailbox: [322, 258, 10, 15],
  'video-camera': [335, 244, 13, 16], // камера видеонаблюдения
  'robot-vacuum': [335, 262, 14, 15],
  'coffee-machine': [205, 275, 24, 48],
  bag: [232, 276, 6, 13], // пакет: появляется на кассе при сканировании
  'computer-desk': [230, 290, 26, 33],
  // Склад
  'warehouse-box': [205, 94, 17, 22], // пустая коробка
  'warehouse-rack': [223, 94, 48, 47],
  // Окружение
  'floor-tile': [205, 324, 32, 32], // блок 32×32 (2×2 тайла игры), повторяется без швов
  'wall-panel': [238, 324, 48, 48], // стена, вид спереди
  'wall-bar-h': [287, 324, 48, 6], // стена, вид сзади
  'wall-bar-v': [287, 331, 6, 48], // стена, вид сбоку
  // Тень персонажа
  shadow: [208, 61, 12, 6],
  // UI
  'ui-button-small': [205, 401, 18, 17],
  'ui-button-wide': [224, 396, 40, 22],
  'ui-panel': [265, 396, 47, 33],
});

/**
 * Спрайты «Продуктов»: id товара (game/data/products.js) -> [x, y, w, h] в атласе.
 * Порядок слева направо, верхний ряд, затем нижний.
 */
export const GOODS_SPRITES = Object.freeze({
  // верхний ряд
  bread: [1, 7, 16, 20],
  rice: [18, 8, 14, 19],
  butter: [36, 12, 10, 15],
  salt: [53, 9, 9, 18],
  'baking-soda': [67, 10, 12, 17],
  'pearl-barley': [83, 7, 12, 20],
  mayonnaise: [100, 10, 10, 17],
  'apple-juice': [117, 7, 7, 20],
  'tuna-pate': [131, 15, 12, 12],
  eggs: [149, 8, 7, 19],
  'corn-flakes': [162, 8, 14, 19],
  // нижний ряд
  buckwheat: [2, 29, 14, 19],
  pasta: [18, 29, 14, 19],
  'sunflower-oil': [36, 28, 10, 20],
  sugar: [50, 34, 14, 14],
  margarine: [66, 40, 14, 8],
  'egg-noodles': [83, 28, 12, 20],
  ketchup: [100, 31, 10, 17],
  'bbq-sauce': [117, 29, 7, 19],
  mustard: [133, 29, 7, 19],
  'honey-flakes': [146, 29, 14, 19],
  'chocolate-flakes': [162, 29, 14, 19],
});

/** Спрайты товаров остальных категорий в листе goods.png: рисует и печатает координаты tools/draw-goods.mjs. */
export const NEW_GOODS_SPRITES = Object.freeze({
  tomatoes: [0, 0, 14, 11],
  cucumbers: [15, 0, 14, 13],
  potatoes: [30, 0, 14, 11],
  carrots: [45, 0, 14, 14],
  onions: [60, 0, 14, 12],
  cabbage: [75, 0, 14, 13],
  apples: [90, 0, 14, 12],
  bananas: [105, 0, 14, 12],
  oranges: [0, 15, 14, 11],
  lemons: [15, 15, 14, 11],
  grapes: [30, 15, 14, 13],
  watermelon: [45, 15, 14, 10],
  milk: [60, 15, 11, 17],
  kefir: [72, 15, 10, 17],
  yogurt: [83, 15, 12, 12],
  cheese: [96, 15, 14, 12],
  'cottage-cheese': [111, 15, 15, 12],
  'sour-cream': [0, 33, 12, 13],
  water: [13, 33, 9, 19],
  cola: [23, 33, 9, 18],
  lemonade: [33, 33, 9, 18],
  'orange-juice': [43, 33, 10, 18],
  'iced-tea': [54, 33, 9, 18],
  'energy-drink': [64, 33, 9, 16],
  sausages: [74, 33, 14, 12],
  salami: [89, 33, 14, 12],
  chicken: [104, 33, 14, 12],
  'minced-meat': [0, 53, 15, 11],
  steak: [16, 53, 14, 11],
  salmon: [31, 53, 14, 10],
  dumplings: [46, 53, 15, 19],
  'ice-cream': [62, 53, 12, 15],
  pizza: [75, 53, 17, 16],
  'fish-sticks': [93, 53, 15, 15],
  'frozen-berries': [109, 53, 14, 19],
  'french-fries': [0, 73, 14, 19],
  chocolate: [15, 73, 15, 10],
  cookies: [31, 73, 15, 16],
  candies: [47, 73, 14, 17],
  chips: [62, 73, 14, 20],
  nuts: [77, 73, 13, 17],
  gingerbread: [91, 73, 14, 12],
  'toilet-paper': [106, 73, 14, 12],
  soap: [0, 94, 15, 10],
  shampoo: [16, 94, 10, 18],
  toothpaste: [27, 94, 17, 9],
  'washing-powder': [45, 94, 16, 19],
  'dish-soap': [62, 94, 10, 18],
  baguette: [73, 94, 16, 14],
  croissant: [90, 94, 16, 12],
  'cinnamon-roll': [107, 94, 14, 13],
  'meat-pie': [0, 114, 15, 10],
  donut: [16, 114, 14, 13],
  cake: [31, 114, 16, 15],
});

/**
 * Пекарня, кафе, парковка и зимняя площадь — лист world.png: рисует и печатает координаты tools/draw-world.mjs.
 * Рисуются ×2, как атлас; snow и lot — блоки 2×2 клетки.
 */
export const WORLD_SPRITES = Object.freeze({
  'bakery-case': [158, 93, 48, 36],
  oven: [195, 0, 32, 42],
  'oven-on': [0, 93, 32, 42],
  'oven-ready': [33, 93, 32, 42],
  'flour-table': [150, 136, 32, 24],
  'flour-sack': [172, 169, 16, 20],
  'cafe-counter': [66, 93, 64, 40],
  'cafe-table': [189, 169, 18, 20],
  'cafe-chair': [208, 169, 12, 20],
  'coffee-cup': [58, 213, 8, 7],
  snow: [0, 136, 32, 32],
  lot: [33, 136, 32, 32],
  'snow-edge': [66, 136, 6, 32],
  'fir-big': [0, 0, 64, 92],
  'fir-lights-0': [65, 0, 64, 92],
  'fir-lights-1': [130, 0, 64, 92],
  'fir-star': [33, 194, 15, 15],
  'fir-small': [131, 93, 26, 38],
  snowman: [207, 93, 24, 36],
  'drift-1': [0, 213, 34, 13],
  'drift-2': [35, 213, 22, 9],
  gifts: [141, 169, 30, 22],
  bench: [0, 194, 32, 18],
  board: [73, 136, 76, 32],
  garland: [49, 194, 64, 14],
  'garland-0': [114, 194, 64, 14],
  'garland-1': [179, 194, 64, 14],
  'bulbs-off': [67, 213, 20, 5],
  'bulbs-on': [88, 213, 20, 5],
  wreath: [221, 169, 18, 20],
  'candy-cane': [183, 136, 12, 24],
  'car-1': [196, 136, 46, 24],
  'car-2': [0, 169, 46, 24],
  'car-3': [47, 169, 46, 24],
  'car-4': [94, 169, 46, 24],
  'parking-sign': [232, 93, 16, 34],
});

/** Лист и прямоугольник спрайта атласа или world.png. @returns {{ asset: string, rect: number[] } | null} */
export function spriteOf(id) {
  if (ATLAS_SPRITES[id]) return { asset: 'atlas', rect: ATLAS_SPRITES[id] };
  return WORLD_SPRITES[id] ? { asset: 'world', rect: WORLD_SPRITES[id] } : null;
}

/** Лист и прямоугольник спрайта товара. @returns {{ asset: string, rect: number[] } | null} */
export function goodsSprite(productId) {
  if (GOODS_SPRITES[productId]) return { asset: 'atlas', rect: GOODS_SPRITES[productId] };
  return NEW_GOODS_SPRITES[productId] ? { asset: 'goods', rect: NEW_GOODS_SPRITES[productId] } : null;
}

/** Цвет стен и контуров, взятый из текстур (полоса стены атласа). */
export const WALL_COLOR = '#7d7390';

/**
 * Анимация ходьбы: 20 мужчин и 20 женщин (пользователь 2026-12-24). Первые пять каждого — в своём листе, остальные —
 * в people.png (tools/draw-people.mjs). На персонажа — 3 строки (вниз, влево, вверх) по 3 кадра: [шаг, стойка, шаг].
 * Вправо — зеркало «влево». Опорная точка — нижний край кадра по центру.
 * first — номер первого персонажа части, start — его место в листе, columns — персонажей в ряду листа.
 */
export const CHARACTER_SHEETS = Object.freeze({
  male: [
    { asset: 'maleWalk', frameW: 14, frameH: 22, first: 0, count: 5, start: 0, columns: 1 },
    { asset: 'people', frameW: 18, frameH: 27, first: 5, count: 15, start: 0, columns: 6 },
  ],
  female: [
    { asset: 'femaleWalk', frameW: 16, frameH: 27, first: 0, count: 5, start: 0, columns: 1 },
    { asset: 'people', frameW: 18, frameH: 27, first: 5, count: 15, start: 15, columns: 6 },
  ],
});

export const DIRECTION_ROW = Object.freeze({ down: 0, left: 1, up: 2, right: 1 });

/**
 * Прямоугольник кадра персонажа в листе.
 * @param {{ sheet: 'male'|'female', index: number }} skin
 * @param {'down'|'left'|'up'|'right'} direction
 * @param {0|1|2} frame  0 и 2 — шаги, 1 — стойка
 * @returns {{ asset: string, sx: number, sy: number, sw: number, sh: number, flip: boolean }}
 */
export function characterFrame(skin, direction, frame) {
  const parts = CHARACTER_SHEETS[skin.sheet];
  if (!parts) throw new Error(`Unknown character sheet "${skin.sheet}"`);
  const sheet = parts.find(({ first, count }) => skin.index >= first && skin.index < first + count);
  if (!sheet) throw new Error(`Skin index ${skin.index} out of range for "${skin.sheet}"`);
  const row = DIRECTION_ROW[direction];
  if (row === undefined) throw new Error(`Unknown direction "${direction}"`);
  if (!Number.isInteger(frame) || frame < 0 || frame > 2) throw new Error(`Bad frame ${frame}`);

  const place = sheet.start + skin.index - sheet.first;
  return {
    asset: sheet.asset,
    sx: ((place % sheet.columns) * 3 + frame) * sheet.frameW,
    sy: (Math.floor(place / sheet.columns) * 3 + row) * sheet.frameH,
    sw: sheet.frameW,
    sh: sheet.frameH,
    flip: direction === 'right',
  };
}
