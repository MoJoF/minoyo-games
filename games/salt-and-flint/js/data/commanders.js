// Командиры и сложность. Только данные: как ими пользоваться, знает js/sim/bots/.

/**
 * plan — что строить по порядку; fort — крепость: из чего кольцо, на сколько клеток от штаба, башни по углам, когда начинать (номер шага плана);
 * mix — кого нанимать по кругу; wave — сколько бойцов в первом походе, grow — насколько больше в каждом следующем, most — предел; guard — сколько отрядов остаётся дома;
 * haste — во сколько раз позже мирного срока сложности он выходит в первый поход; aim — куда бить: weak (слабое на отшибе), keep (штаб), wall (сначала укрепления); machines — какие машины и сколько на поход; siege — с какого по счёту похода берут машины (0 — с первого); tax, ration — номера ступеней в мирное время.
 */
export const COMMANDERS = {
  tis: {
    plan: ['lumber', 'garden', 'barracks', 'house', 'lumber', 'mine', 'hunter', 'house', 'garden', 'quarry', 'house', 'lookout', 'workshop', 'store', 'farm', 'mill', 'bakery', 'house', 'mine', 'chapel', 'house', 'granary'],
    fort: { kind: 'palisade', r: 8, towers: true, after: 12 }, mix: ['spearman', 'archer', 'swordsman', 'archer'], wave: 14, grow: 8, most: 52, guard: 0, aim: 'weak', haste: 0.55, machines: { ram: 2 }, siege: 2, tax: 1, ration: 1,
  },
  brann: {
    plan: ['lumber', 'garden', 'house', 'quarry', 'lumber', 'barracks', 'house', 'mine', 'farm', 'store', 'house', 'mill', 'bakery', 'hunter', 'house', 'chapel', 'workshop', 'mine', 'house', 'granary', 'farm', 'house'],
    fort: { kind: 'wall', r: 8, towers: true, after: 9 }, mix: ['spearman', 'swordsman', 'swordsman', 'archer'], wave: 30, grow: 8, most: 50, guard: 1, aim: 'keep', haste: 1.3, machines: { ram: 2 }, siege: 0, tax: 2, ration: 1,
  },
  gorn: {
    plan: ['lumber', 'garden', 'quarry', 'house', 'lumber', 'house', 'mine', 'barracks', 'quarry', 'store', 'workshop', 'house', 'farm', 'mill', 'bakery', 'house', 'chapel', 'fishery', 'house', 'granary', 'mine', 'house'],
    fort: { kind: 'wall', r: 9, towers: true, after: 7 }, mix: ['spearman', 'crossbow', 'archer', 'crossbow'], wave: 24, grow: 6, most: 48, guard: 1, aim: 'wall', haste: 1, machines: { trebuchet: 2, ram: 1 }, siege: 0, tax: 1, ration: 1,
  },
};

/** Сложность: раз в сколько шагов командир принимает решение (кратно 6 — шагу обзора), во сколько раз меньше его войско и позже ли походы. Запасов она не прибавляет. */
export const LEVELS = {
  easy: { pause: 120, wave: 0.6, peace: 26000 },
  normal: { pause: 48, wave: 0.85, peace: 18000 },
  hard: { pause: 24, wave: 1, peace: 12000 },
};
