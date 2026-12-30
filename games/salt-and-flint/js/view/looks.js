// Живые подробности рисунков: где висит флаг, откуда идёт дым, где ось крыльев. Точки в пикселях рисунка здания.
export const FLAGS = { keep: [130, 6], tower: [66, 11] };
export const CHIMNEYS = { house: [59, 5], barracks: [95, 20], bakery: [45, 18], saltern: [54, 17] };
/** Левый верх кадра sails.png от левого верха мельницы: ось крыльев приходится на (54, 62). */
export const SAILS = [6, 14];

/** Номера значков в assets/icons.png. */
export const ICON = {
  wood: 0, food: 1, veg: 1, coins: 2, people: 3, army: 4, build: 5, spearman: 6, archer: 7, stop: 8, raze: 9, attack: 10, pause: 12, play: 13, menu: 14, cancel: 15, accept: 16, move: 17, unhire: 18,
  stone: 19, iron: 20, salt: 21, grain: 22, flour: 23, bread: 24, meat: 25, fish: 26, mood: 27, tax: 28, ration: 29, guard: 30, patrol: 31, assault: 32, retreat: 33, refill: 34, mend: 35,
  swordsman: 36, crossbow: 37, ram: 38, trebuchet: 39, works: 40, meals: 41, fort: 42, supply: 43, grit: 44, more: 45, less: 46, town: 47,
};
