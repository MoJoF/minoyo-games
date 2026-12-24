// Улучшения за очки развития (docs/04 §13: пять направлений). Список, цены и эффекты придуманы по поручению
// пользователя 2026-12-24. Чистая логика без DOM; сервер (server/supermarket, catalog.rs) хранит те же числа.
//
// Улучшение — это несколько ступеней, costs — цена каждой в очках. Купленные ступени — progression.upgrades.
// Все вместе стоят 71 очко: к 70-му уровню магазин можно развить целиком.

/** Направления (docs/04 §13) — разделы вкладки «Развитие». */
export const DIRECTIONS = Object.freeze({
  goods: 'Товары и категории',
  staff: 'Персонал',
  economy: 'Экономика',
  equipment: 'Оборудование',
  service: 'Обслуживание покупателей',
});

/** Порядок — порядок ключей progression.upgrades: в нём они и сохраняются. */
export const UPGRADES = Object.freeze([
  { id: 'shelf-capacity', direction: 'goods', name: 'Вместительные полки', text: 'На полку помещается больше товара', costs: [2, 3, 4] },
  { id: 'supplier', direction: 'goods', name: 'Договор с поставщиком', text: 'Товар закупается дешевле', costs: [1, 2, 2, 3, 3] },
  { id: 'slots-cashier', direction: 'staff', name: 'Ещё один кассир', text: 'Можно нанять на одного больше', costs: [1, 2, 3], role: 'cashier' },
  { id: 'slots-seller', direction: 'staff', name: 'Ещё один продавец', text: 'Можно нанять на одного больше', costs: [1, 2], role: 'seller' },
  { id: 'slots-loader', direction: 'staff', name: 'Ещё один грузчик', text: 'Можно нанять на одного больше', costs: [1], role: 'loader' },
  { id: 'slots-cleaner', direction: 'staff', name: 'Ещё один уборщик', text: 'Можно нанять на одного больше', costs: [1], role: 'cleaner' },
  { id: 'slots-guard', direction: 'staff', name: 'Ещё один охранник', text: 'Можно нанять на одного больше', costs: [2], role: 'guard' },
  { id: 'training', direction: 'staff', name: 'Обучение', text: 'Сотрудники работают быстрее', costs: [1, 2, 3] },
  { id: 'rent', direction: 'economy', name: 'Договор аренды', text: 'Аренда дешевле', costs: [1, 2, 2] },
  { id: 'scanner', direction: 'equipment', name: 'Быстрый сканер', text: 'На кассе пробивается сразу два товара', costs: [3] },
  { id: 'maintenance', direction: 'equipment', name: 'Надёжная техника', text: 'Оборудование ломается реже', costs: [1, 1, 2] },
  { id: 'shoes', direction: 'equipment', name: 'Удобная обувь', text: 'Вы ходите быстрее', costs: [2, 3] },
  { id: 'advertising', direction: 'service', name: 'Реклама', text: 'Приходит больше покупателей', costs: [1, 1, 2, 2, 3] },
  { id: 'patience', direction: 'service', name: 'Музыка в зале', text: 'Покупатели терпеливее ждут в очереди', costs: [1, 2] },
  { id: 'courtesy', direction: 'service', name: 'Вежливый персонал', text: 'Репутация растёт быстрее', costs: [1, 2] },
]);

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function getUpgrade(id) {
  return BY_ID.get(id);
}

/** Ни одной купленной ступени. */
export function noUpgrades() {
  return Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
}

/** Эффект одной ступени. */
export const SUPPLIER_PERCENT = 2;
export const RENT_PERCENT = 10;
export const TRAINING_SPEED = 0.1;
export const SHOES_SPEED = 0.1;
export const ADVERTISING_BONUS = 0.05;
export const PATIENCE_MINUTES = 20;
/** Скидка поставщика на категорию дня (economy/events.js), %. */
export const SALE_PERCENT = 20;

/**
 * Курсы (баланс поздней игры, 2026-12-24): очко развития за деньги, каждое следующее дороже. На что тратить деньги,
 * когда зал, помещения и люди уже куплены. Больше, чем нужно на все улучшения, очков не продают.
 */
export const COURSE_CENTS = 5_000_00;
export const COURSE_STEP_CENTS = 1_000_00;

const sumCosts = (costs) => costs.reduce((sum, cost) => sum + cost, 0);

/** Очков потрачено на улучшения и нужно на оставшиеся. */
function pointsUsed(progression) {
  const used = UPGRADES.reduce((sum, u) => sum + sumCosts(u.costs.slice(0, progression.step(u.id))), 0);
  return { used, needed: UPGRADES.reduce((sum, u) => sum + sumCosts(u.costs), 0) - used };
}

/** Цена следующего очка. Очки дают только уровни и курсы — столько курсов уже пройдено. */
export function courseCents(progression) {
  const taken = Math.max(0, pointsUsed(progression).used + progression.points - progression.level);
  return COURSE_CENTS + COURSE_STEP_CENTS * taken;
}

/** Почему на курсы нельзя, или ''. */
export function courseBlockReason(game) {
  if (game.progression.points >= pointsUsed(game.progression).needed) return 'Очков хватит на всё';
  if (!game.ledger.canAfford(courseCents(game.progression))) return 'Недостаточно средств';
  return '';
}

/** @returns {{ ok: true } | { ok: false, reason: string }} */
export function takeCourse(game) {
  const reason = courseBlockReason(game);
  if (reason) return { ok: false, reason };
  game.applyMoney('courses', -courseCents(game.progression));
  game.progression.points += 1;
  return { ok: true };
}

/** Почему следующую ступень купить нельзя, или ''. */
export function upgradeBlockReason(progression, id) {
  const upgrade = getUpgrade(id);
  if (!upgrade) return 'Нет такого улучшения';
  const step = progression.step(id);
  if (step >= upgrade.costs.length) return 'Уже куплено полностью';
  if (progression.points < upgrade.costs[step]) return 'Не хватает очков развития';
  return '';
}

/** Купить следующую ступень. @returns {{ ok: true, step: number } | { ok: false, reason: string }} */
export function buyUpgrade(game, id) {
  const { progression } = game;
  const reason = upgradeBlockReason(progression, id);
  if (reason) return { ok: false, reason };
  const upgrade = getUpgrade(id);
  progression.points -= upgrade.costs[progression.step(id)];
  progression.upgrades[id] += 1;
  if (upgrade.role) game.staff.slots[upgrade.role] += 1;
  return { ok: true, step: progression.upgrades[id] };
}
