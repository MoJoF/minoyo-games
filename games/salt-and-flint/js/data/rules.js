// Все числа матча. Логика их только читает: баланс правится здесь.
// Время в шагах: 20 шагов это секунда. Расстояния в клетках.
export const TICKS = 20;

export const RULES = {
  start: { wood: 70, food: 60, coins: 60 },
  villagers: 7,              // сколько жителей в начале
  squadSize: 6,              // бойцов в отряде
  armyLimit: 60,             // бойцов на сторону
  mealTicks: 300,            // раз в столько шагов каждый съедает единицу еды
  taxTicks: 300,             // раз в столько шагов каждый житель платит монету
  growTicks: 180,            // раз в столько шагов приходит житель, если есть жильё и еда
  hungryWork: 0.5,           // во сколько раз медленнее работают голодные
  buildersPerSite: 3,
  trainTicks: 50,            // сколько житель учится в казарме
  healRadius: 12,            // у штаба сытые бойцы лечатся
  healTicks: 20,             // единица здоровья раз в столько шагов
  leash: 8,                  // дальше этого от места бойцы врага не преследуют
  enemyGap: 7,               // ближе к вражескому зданию строить нельзя
  hurtNotice: 200,
  roadSpeed: 1.4,
  shallowSpeed: 0.6,
};

/**
 * Здания. size — сторона в клетках, work — шагов работы одного строителя, housing — мест для жителей,
 * jobs — рабочих мест, open — по нему можно ходить, line — ставится линией, near — рядом нужны деревья (в клетках),
 * shoot — здание само стреляет, core — без него сторона проигрывает.
 */
export const BUILDINGS = {
  keep: { size: 4, hp: 1400, cost: {}, work: 1, housing: 8, core: true, shoot: { attack: 6, range: 8, cool: 34 } },
  house: { size: 2, hp: 220, cost: { wood: 20 }, work: 260, housing: 6 },
  lumber: { size: 2, hp: 200, cost: { wood: 12 }, work: 200, jobs: 3, near: 9 },
  garden: { size: 3, hp: 140, cost: { wood: 16 }, work: 220, jobs: 2, open: true },
  barracks: { size: 3, hp: 480, cost: { wood: 45 }, work: 420, hires: ['spearman', 'archer'] },
  palisade: { size: 1, hp: 170, cost: { wood: 3 }, work: 50, line: true },
  road: { size: 1, hp: 1, cost: { wood: 1 }, work: 16, line: true, open: true, flat: true },
  tent: { size: 2, hp: 900, cost: {}, work: 1, core: true, shoot: { attack: 6, range: 8, cool: 30 } },
};
/** Что игрок может строить, в порядке карточек. */
export const BUILD_MENU = ['house', 'lumber', 'garden', 'barracks', 'palisade', 'road'];

/** Люди. siege — урон зданиям, cool — шагов между ударами, cost — цена одного бойца. */
export const UNITS = {
  villager: { hp: 20, speed: 1.7, armor: 0 },
  spearman: { hp: 42, speed: 1.6, armor: 2, attack: 9, siege: 7, range: 1.1, cool: 22, sight: 8, cost: { coins: 5, wood: 2 } },
  archer: { hp: 26, speed: 1.75, armor: 0, attack: 7, siege: 2, range: 7, cool: 34, sight: 8.5, cost: { coins: 6, wood: 3 } },
};

/** Работы: сколько шагов длится и сколько приносит. */
export const JOBS = {
  lumber: { ticks: 60, stock: 'wood', amount: 5 },
  garden: { ticks: 110, stock: 'food', amount: 5 },
};
/** Сколько дерева в одной ели. */
export const TREE_WOOD = 30;

/** Налётчики этапа A: полноценных командиров с хозяйством заменят боты этапа B. */
export const RAIDS = {
  first: 2200, every: 2400, warn: 500,
  storm: 42,                 // столько бойцов советуем собрать для штурма лагеря
  /** Охрана лагеря после n набегов: перед каждым набегом её пополняют до этого числа. */
  guard: (n) => ({ spearman: Math.min(18, 10 + n), archer: Math.min(12, 7 + Math.floor(n / 2)) }),
  /** Состав набега по его номеру, считая с нуля. */
  party: (n) => ({ spearman: Math.min(18, 4 + Math.floor(n * 1.5)), archer: Math.min(12, n) }),
};
export const FORMS = ['line', 'column', 'wedge', 'loose'];
