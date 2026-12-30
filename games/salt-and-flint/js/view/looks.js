// Живые подробности рисунков: где висит флаг, откуда идёт дым, где голограмма, каким светом горит здание. Точки в пикселях увеличенного рисунка.
export const FLAGS = { keep: [130, 66], tower: [74, 28] };
export const CHIMNEYS = { workshop: [96, 20], bakery: [92, 44], saltern: [84, 48] };
/** Левый верх кадра sails.png от левого верха синтезатора: кольца голограммы обнимают бак. */
export const SAILS = [16, 62];
/** Отсвет здания на земле. Без цвета здание светит цветом своей стороны. */
export const LIGHTS = { keep: '#16cdee', house: '#ffb52e', store: '#ffb52e', granary: '#16cdee', market: '#ff3c9d', chapel: '#ff3c9d', bakery: '#ff7431', mill: '#2fe08c', garden: '#2fe08c', farm: '#2fe08c', saltern: '#16cdee', fishery: '#16cdee', hunter: '#ff7431', lumber: '#ff7431', quarry: '#ffb52e', mine: '#ff7431', workshop: '#ff7431', barracks: '', tower: '', depot: '', gatex: '', gatey: '' };

/** Номера значков в assets/icons.png. */
export const ICON = {
  wood: 0, food: 1, veg: 1, coins: 2, people: 3, army: 4, build: 5, spearman: 6, archer: 7, stop: 8, raze: 9, attack: 10, pause: 12, play: 13, menu: 14, cancel: 15, accept: 16, move: 17, unhire: 18,
  stone: 19, iron: 20, salt: 21, grain: 22, flour: 23, bread: 24, meat: 25, fish: 26, mood: 27, tax: 28, ration: 29, guard: 30, patrol: 31, assault: 32, retreat: 33, refill: 34, mend: 35,
  swordsman: 36, crossbow: 37, ram: 38, trebuchet: 39, works: 40, meals: 41, fort: 42, supply: 43, grit: 44, more: 45, less: 46, town: 47,
  iskra: 48, ally: 49, foe: 50, trade: 51, first: 52, closed: 53, add: 54, hero: 55,
};
