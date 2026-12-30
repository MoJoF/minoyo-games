// Все числа матча. Логика их только читает: баланс правится здесь.
// Время в шагах: 20 шагов это секунда. Расстояния в клетках.
export const TICKS = 20;

/** Еда, которую едят жители и войско. */
export const FOODS = ['veg', 'bread', 'meat', 'fish'];
/** Остальное, что лежит на складе. Монеты места не занимают. */
export const GOODS = ['wood', 'stone', 'iron', 'salt', 'grain', 'flour'];
export const STOCKS = [...GOODS, ...FOODS, 'coins'];

export const RULES = {
  start: { wood: 100, stone: 20, iron: 0, salt: 0, grain: 0, flour: 0, veg: 70, bread: 40, meat: 0, fish: 0, coins: 80 },
  villagers: 8,              // сколько жителей в начале
  villagerLimit: 36,         // больше жителей у стороны не бывает
  squadSize: 6,              // бойцов в отряде пехоты
  armyLimit: 60,             // бойцов на сторону
  queueLimit: 4,             // отрядов в очереди одной казармы
  mealTicks: 300,            // раз в столько шагов каждый съедает свой паёк
  taxTicks: 300,             // раз в столько шагов собирают налог
  growTicks: 170,            // раз в столько шагов приходит житель при обычной устроенности
  leaveTicks: 700,           // раз в столько шагов житель уходит, если жить невыносимо
  hungryWork: 0.6,           // во сколько раз медленнее работают голодные
  buildersPerSite: 3,
  healRadius: 12,            // у штаба сытые бойцы лечатся
  healTicks: 20,
  leash: 8,                  // дальше этого от места бойцы врага не преследуют
  guardLeash: 11,            // охрана отходит от своего объекта не дальше
  enemyGap: 7,               // ближе к вражескому зданию строить нельзя
  hurtNotice: 200,
  alarmTicks: 600,           // столько шагов после нападения жителям тревожно
  mendShare: 0.5,            // починка стоит такую долю цены за всё потерянное здоровье
  roadSpeed: 1.4,
  shallowSpeed: 0.6,
  stoneGuard: 0.2,           // такая доля урона обычного оружия проходит по камню
  sandSpeed: 0.9,            // по песку идти тяжелее
  highStep: 3,               // каждые столько ступеней высоты прибавляют клетку дальности стрелкам и обзору
  highMost: 2,               // но не больше стольких клеток
};

/** Снабжение и стойкость отряда. Всё в секундах и в очках от 0 до 100. */
export const SUPPLY = {
  keep: 20, depot: 15,       // радиус зоны вокруг штаба и полевого склада
  carried: 90,               // на столько секунд отряду хватает своего запаса
  refill: 4,                 // секунд запаса за секунду в зоне
  rest: 2, tire: 1,          // стойкость за секунду: растёт в зоне, падает без еды
  shock: 5,                  // сколько стойкости отнимает гибель товарища
  weak: 50, broken: 25,      // ниже этого отряд бьётся медленнее
  pace: { weak: 0.8, broken: 0.6 },
};

/** Налоги и паёк: coins — монет с жителя за сбор, eats — доля пайка, mood — вклад в устроенность. */
export const TAXES = [{ key: 'none', coins: 0, mood: 8 }, { key: 'low', coins: 1, mood: 0 }, { key: 'high', coins: 2, mood: -14 }, { key: 'cruel', coins: 3, mood: -32 }];
export const RATIONS = [{ key: 'half', eats: 0.5, mood: -14 }, { key: 'full', eats: 1, mood: 0 }, { key: 'rich', eats: 1.5, mood: 10 }];

/** Из чего складывается устроенность. */
export const MOOD = {
  start: 55, base: 50, step: 20,                 // step — раз в столько шагов показатель сдвигается на единицу
  hungry: -35, lowFood: -10, fed: 5, lowSeconds: 60,
  variety: 6, varietyFrom: 10,                   // за каждый вид еды сверх первого, если его хотя бы столько
  crowded: -15, full: -4, roomy: 3,
  idle: -6, idleShare: 0.5, alarm: -8,
  chapel: 7, chapels: 2,
  leave: 20, slow: 40, good: 70,                 // границы: ниже leave уходят, ниже slow приходят редко, выше good часто
  pace: { slow: 2.2, normal: 1, good: 0.65 }, work: { bad: 0.75, good: 1.1 },
};

/**
 * Здания. size — сторона в клетках, work — шагов работы одного строителя, housing — мест для жителей, sight — обзор,
 * tab — раздел стройки, open — по нему можно ходить, line — ставится линией, over — можно ставить поверх своей стены,
 * near — что нужно рядом и в скольких клетках, shoot — здание само стреляет, core — без него сторона проигрывает,
 * stone — каменное, gate — пропускает своих, но только вдоль этой оси карты, goods и food — прибавка к вместимости, supply — зона снабжения.
 * soil — на песке не растёт. job — работа: count мест, ticks шагов, out что выходит, in что нужно, at где работают (tree, field или у здания), cut — дерево убывает.
 */
export const BUILDINGS = {
  keep: { size: 4, hp: 1600, cost: {}, work: 1, housing: 8, core: true, stone: true, sight: 13, goods: 200, food: 200, supply: SUPPLY.keep, shoot: { attack: 6, range: 8, cool: 34 } },
  house: { size: 2, hp: 220, cost: { wood: 20 }, work: 260, housing: 6, sight: 5, tab: 'works' },
  lumber: { size: 2, hp: 200, cost: { wood: 12 }, work: 200, sight: 5, tab: 'works', near: { what: 'tree', r: 9 }, job: { count: 3, ticks: 60, at: 'tree', cut: true, out: { wood: 5 } } },
  quarry: { size: 2, hp: 240, cost: { wood: 20 }, work: 260, sight: 5, tab: 'works', near: { what: 'rock', r: 4 }, job: { count: 3, ticks: 90, out: { stone: 5 } } },
  mine: { size: 2, hp: 240, cost: { wood: 25, stone: 10 }, work: 320, sight: 5, tab: 'works', near: { what: 'iron', r: 4 }, job: { count: 2, ticks: 130, out: { iron: 4 } } },
  saltern: { size: 2, hp: 200, cost: { wood: 20, stone: 5 }, work: 260, sight: 5, tab: 'works', near: { what: 'salt', r: 3 }, job: { count: 2, ticks: 120, out: { salt: 4 } } },
  store: { size: 2, hp: 300, cost: { wood: 25 }, work: 240, sight: 5, tab: 'works', goods: 200 },
  market: { size: 3, hp: 260, cost: { wood: 30, stone: 10 }, work: 320, sight: 5, tab: 'works', trade: true },
  road: { size: 1, hp: 1, cost: { wood: 1 }, work: 16, line: true, open: true, flat: true, sight: 0, tab: 'works' },
  garden: { size: 3, hp: 140, cost: { wood: 16 }, work: 220, open: true, soil: true, sight: 5, tab: 'food', job: { count: 2, ticks: 105, at: 'field', out: { veg: 5 } } },
  farm: { size: 3, hp: 140, cost: { wood: 14 }, work: 240, open: true, soil: true, sight: 5, tab: 'food', job: { count: 2, ticks: 110, at: 'field', out: { grain: 6 } } },
  mill: { size: 2, hp: 240, cost: { wood: 30, stone: 10 }, work: 320, sight: 6, tab: 'food', job: { count: 1, ticks: 60, in: { grain: 8 }, out: { flour: 8 } } },
  bakery: { size: 2, hp: 240, cost: { wood: 25, stone: 10 }, work: 300, sight: 5, tab: 'food', job: { count: 1, ticks: 70, in: { flour: 5 }, out: { bread: 10 } } },
  hunter: { size: 2, hp: 200, cost: { wood: 18 }, work: 220, sight: 6, tab: 'food', near: { what: 'tree', r: 7 }, job: { count: 2, ticks: 150, at: 'tree', out: { meat: 5 } } },
  fishery: { size: 2, hp: 200, cost: { wood: 18 }, work: 220, sight: 6, tab: 'food', near: { what: 'water', r: 3 }, job: { count: 2, ticks: 120, out: { fish: 5 } } },
  granary: { size: 2, hp: 260, cost: { wood: 25 }, work: 240, sight: 5, tab: 'food', food: 200 },
  chapel: { size: 2, hp: 400, cost: { wood: 15, stone: 30 }, work: 420, stone: true, sight: 6, tab: 'food' },
  barracks: { size: 3, hp: 480, cost: { wood: 45 }, work: 420, sight: 7, tab: 'fort', hires: ['spearman', 'archer', 'swordsman', 'crossbow', 'iskra'] },
  workshop: { size: 3, hp: 420, cost: { wood: 50, stone: 15 }, work: 480, sight: 6, tab: 'fort', hires: ['ram', 'trebuchet'] },
  palisade: { size: 1, hp: 170, cost: { wood: 3 }, work: 50, line: true, sight: 2, tab: 'fort' },
  wall: { size: 1, hp: 520, cost: { stone: 4 }, work: 80, line: true, stone: true, sight: 2, tab: 'fort' },
  gatex: { size: 2, hp: 640, cost: { wood: 15, stone: 12 }, work: 260, stone: true, gate: 'x', over: true, sight: 4, tab: 'fort', turn: 'gatey' },
  gatey: { size: 2, hp: 640, cost: { wood: 15, stone: 12 }, work: 260, stone: true, gate: 'y', over: true, sight: 4, turn: 'gatex' },
  tower: { size: 2, hp: 900, cost: { wood: 5, stone: 32 }, work: 420, stone: true, over: true, sight: 13, tab: 'fort', shoot: { attack: 8, range: 10, cool: 30 } },
  lookout: { size: 1, hp: 120, cost: { wood: 15 }, work: 160, sight: 15, tab: 'fort' },
  depot: { size: 2, hp: 240, cost: { wood: 30 }, work: 260, sight: 6, tab: 'fort', supply: SUPPLY.depot, link: true },
};
export const TABS = ['works', 'food', 'fort'];
/** Что можно строить в каждом разделе, в порядке карточек. */
export const BUILD_MENU = Object.fromEntries(TABS.map((tab) => [tab, Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].tab === tab)]));

/**
 * Люди и машины. siege — урон зданиям, breaker — бьёт камень в полную силу, only — бьёт только здания, cool — шагов между ударами,
 * cost — цена одного, train — шагов обучения, squad — сколько в отряде, near — ближе стрелять не может, setup — шагов на подготовку, splash — радиус осколков,
 * deflect — какую долю лёгких выстрелов спереди отбивает клинком, heavy — тяжёлый выстрел, его не отбить, hero — именной герой: у стороны он один,
 * charge — заряд по зданию вплотную: siege урон, setup шагов на закладку, rest шагов до следующего.
 */
export const UNITS = {
  villager: { hp: 20, speed: 1.7, armor: 0, sight: 5 },
  spearman: { hp: 42, speed: 1.6, armor: 2, attack: 9, siege: 7, range: 1.1, cool: 22, sight: 8, train: 50, squad: 6, cost: { coins: 5, wood: 2 } },
  archer: { hp: 26, speed: 1.75, armor: 0, attack: 7, siege: 2, range: 7, cool: 34, sight: 9, train: 50, squad: 6, cost: { coins: 6, wood: 3 } },
  swordsman: { hp: 72, speed: 1.35, armor: 5, attack: 14, siege: 9, range: 1.1, cool: 26, sight: 8, train: 80, squad: 6, deflect: 0.45, cost: { coins: 11, iron: 3 } },
  crossbow: { hp: 34, speed: 1.5, armor: 1, attack: 15, siege: 3, range: 8, cool: 66, sight: 9, train: 80, squad: 6, heavy: true, cost: { coins: 10, iron: 2, wood: 2 } },
  iskra: { hp: 160, speed: 2.1, armor: 2, attack: 11, siege: 3, range: 6.5, cool: 9, sight: 11, train: 260, squad: 1, hero: true, charge: { siege: 450, setup: 60, rest: 500, range: 1.2 }, cost: { coins: 90, iron: 10 } },
  ram: { hp: 300, speed: 0.95, armor: 6, siege: 55, breaker: true, only: 'building', range: 1.2, cool: 50, sight: 6, train: 300, squad: 1, cost: { coins: 25, wood: 45 }, machine: true },
  trebuchet: { hp: 130, speed: 0.8, armor: 2, siege: 85, breaker: true, only: 'building', range: 14, near: 4, cool: 150, setup: 80, splash: 1.4, sight: 7, train: 420, squad: 1, cost: { coins: 45, wood: 55, iron: 8 }, machine: true },
};

/** Сколько дерева в одном дереве на карте. */
export const TREE_WOOD = 30;

/** Рынок: сколько монет за пять штук. */
export const LOT = 5;
export const PRICES = {
  wood: { buy: 12, sell: 5 }, stone: { buy: 16, sell: 6 }, iron: { buy: 36, sell: 16 }, salt: { buy: 46, sell: 22 }, grain: { buy: 11, sell: 4 }, flour: { buy: 15, sell: 6 },
  veg: { buy: 13, sell: 4 }, bread: { buy: 16, sell: 6 }, meat: { buy: 17, sell: 7 }, fish: { buy: 17, sell: 7 },
};

/** Во время стройки и найма игроку советуют собрать столько бойцов для штурма. */
export const STORM = 36;
export const FORMS = ['line', 'column', 'wedge', 'loose'];
/** Работа здания: закрыто, обычно, в первую очередь. */
export const DUTY = { closed: 0, normal: 1, first: 2 };
