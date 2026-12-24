// Каталог товаров. Названия утверждены пользователем 2026-12-07 (по файлу «Товары 1.png»).
//
// Первые 22 товара (`regular`) продаются на обычных и настенных стеллажах (решение пользователя 2026-12-07).
// Остальные категории и товары (кроме выпечки, 2026-12-24) придуманы по поручению пользователя 2026-12-24 («придумай категории
// ассортимента, нарисуй текстуры»): текстуры — goods.png (tools/draw-goods.mjs).
// Категория — она же раздел меню во вкладке «Заказ» (НГ-4а 2026-12-08): `regular` называется «Продукты»
// (было «Обычные товары»; id прежний — сохранения не затронуты). Новая категория появится в меню сама.
// Начальные закупочные цены за единицу придуманы по поручению пользователя («придумай сам»),
// в центах, чтобы не было ошибок округления. Цена меняется по формуле docs/04 — этап 7.
// Размеры товаров и розничные цены не заданы. Спрайты — rendering/sprite-catalog.js под теми же id.

/**
 * Категории товаров и оборудование, на котором их можно продавать. Порядок — порядок разделов меню «Заказ» и
 * порядок, в котором покупатель добавляет товары в список (customers.js) — менять его нельзя без сервера.
 */
export const CATEGORIES = Object.freeze({
  regular: { name: 'Продукты', equipment: ['shelf-small', 'wall-shelf'] },
  vegetables: { name: 'Овощи и фрукты', equipment: ['veg-rack-scales', 'veg-basket'] },
  dairy: { name: 'Молочное', equipment: ['meat-fridge'] },
  drinks: { name: 'Напитки', equipment: ['meat-fridge'] },
  meat: { name: 'Мясо и рыба', equipment: ['meat-fridge', 'meat-semi-fridge'] },
  frozen: { name: 'Заморозка', equipment: ['frozen-fridge'] },
  snacks: { name: 'Сладости и снеки', equipment: ['shelf-small', 'wall-shelf'] },
  household: { name: 'Для дома', equipment: ['shelf-small', 'wall-shelf'] },
  bakery: { name: 'Выпечка', equipment: ['bakery-case'] },
});

/** Базовая категория: её товары есть в каждом списке покупок. */
export const BASE_CATEGORY = 'regular';
/** Своя выпечка: её не заказывают, а пекут (rooms/bakery.js). */
export const BAKED_CATEGORY = 'bakery';
/** Что привозит поставщик. */
export const SUPPLIED_CATEGORIES = Object.freeze(Object.keys(CATEGORIES).filter((id) => id !== BAKED_CATEGORY));

/**
 * @typedef {object} Product
 * @property {string} id  постоянный идентификатор
 * @property {string} name  название для игрока
 * @property {string} category  id из CATEGORIES
 * @property {number} purchasePriceCents  начальная закупочная цена за единицу, центы
 */

const of = (category) => (id, name, purchasePriceCents) => ({ id, name, category, purchasePriceCents });
const p = of('regular');
const veg = of('vegetables');
const dairy = of('dairy');
const drink = of('drinks');
const meat = of('meat');
const frozen = of('frozen');
const snack = of('snacks');
const home = of('household');
const baked = of(BAKED_CATEGORY);

/** @type {readonly Product[]} В порядке расположения на текстуре: верхний ряд, затем нижний. */
export const PRODUCTS = Object.freeze([
  // верхний ряд
  p('bread', 'Хлеб', 100),
  p('rice', 'Рис', 150),
  p('butter', 'Масло сливочное', 250),
  p('salt', 'Соль', 50),
  p('baking-soda', 'Сода', 80),
  p('pearl-barley', 'Перловая крупа', 100),
  p('mayonnaise', 'Майонез', 180),
  p('apple-juice', 'Яблочный сок', 160),
  p('tuna-pate', 'Паштет из тунца', 220),
  p('eggs', 'Яйца', 200),
  p('corn-flakes', 'Хлопья кукурузные', 240),
  // нижний ряд
  p('buckwheat', 'Гречка', 140),
  p('pasta', 'Макароны', 120),
  p('sunflower-oil', 'Подсолнечное масло', 260),
  p('sugar', 'Сахар', 110),
  p('margarine', 'Маргарин', 130),
  p('egg-noodles', 'Яичная лапша', 150),
  p('ketchup', 'Кетчуп', 170),
  p('bbq-sauce', 'Соус барбекю', 210),
  p('mustard', 'Горчица', 120),
  p('honey-flakes', 'Медовые хлопья', 280),
  p('chocolate-flakes', 'Шоколадные хлопья', 300),
  // овощи и фрукты
  veg('tomatoes', 'Помидоры', 180),
  veg('cucumbers', 'Огурцы', 150),
  veg('potatoes', 'Картофель', 70),
  veg('carrots', 'Морковь', 80),
  veg('onions', 'Лук', 60),
  veg('cabbage', 'Капуста', 90),
  veg('apples', 'Яблоки', 140),
  veg('bananas', 'Бананы', 160),
  veg('oranges', 'Апельсины', 190),
  veg('lemons', 'Лимоны', 170),
  veg('grapes', 'Виноград', 320),
  veg('watermelon', 'Арбуз', 380),
  // молочное
  dairy('milk', 'Молоко', 140),
  dairy('kefir', 'Кефир', 130),
  dairy('yogurt', 'Йогурт', 110),
  dairy('cheese', 'Сыр', 420),
  dairy('cottage-cheese', 'Творог', 230),
  dairy('sour-cream', 'Сметана', 170),
  // напитки
  drink('water', 'Вода', 70),
  drink('cola', 'Кола', 150),
  drink('lemonade', 'Лимонад', 160),
  drink('orange-juice', 'Апельсиновый сок', 210),
  drink('iced-tea', 'Холодный чай', 170),
  drink('energy-drink', 'Энергетик', 240),
  // мясо и рыба
  meat('sausages', 'Сосиски', 350),
  meat('salami', 'Колбаса', 480),
  meat('chicken', 'Курица', 520),
  meat('minced-meat', 'Фарш', 460),
  meat('steak', 'Стейк', 780),
  meat('salmon', 'Лосось', 920),
  // заморозка
  frozen('dumplings', 'Пельмени', 380),
  frozen('ice-cream', 'Мороженое', 130),
  frozen('pizza', 'Пицца', 450),
  frozen('fish-sticks', 'Рыбные палочки', 340),
  frozen('frozen-berries', 'Ягоды', 410),
  frozen('french-fries', 'Картофель фри', 260),
  // сладости и снеки
  snack('chocolate', 'Шоколад', 190),
  snack('cookies', 'Печенье', 170),
  snack('candies', 'Конфеты', 280),
  snack('chips', 'Чипсы', 230),
  snack('nuts', 'Орехи', 360),
  snack('gingerbread', 'Пряники', 150),
  // для дома
  home('toilet-paper', 'Туалетная бумага', 220),
  home('soap', 'Мыло', 90),
  home('shampoo', 'Шампунь', 340),
  home('toothpaste', 'Зубная паста', 210),
  home('washing-powder', 'Стиральный порошок', 520),
  home('dish-soap', 'Средство для посуды', 190),
  // выпечка
  baked('baguette', 'Багет', 180),
  baked('croissant', 'Круассан', 240),
  baked('cinnamon-roll', 'Булочка с корицей', 260),
  baked('meat-pie', 'Пирожок с мясом', 280),
  baked('donut', 'Пончик', 210),
  baked('cake', 'Торт', 890),
]);

/** Что пекут в пекарне — в порядке выбора у печи. */
export const BAKED = Object.freeze(PRODUCTS.filter((product) => product.category === BAKED_CATEGORY));

const BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));

/** @returns {Product | undefined} */
export function getProduct(id) {
  return BY_ID.get(id);
}

export const isBaked = (id) => getProduct(id)?.category === BAKED_CATEGORY;

/** Можно ли продавать товар на оборудовании этого типа. */
export function canSellOn(productId, equipmentType) {
  const product = getProduct(productId);
  return Boolean(product) && CATEGORIES[product.category].equipment.includes(equipmentType);
}
