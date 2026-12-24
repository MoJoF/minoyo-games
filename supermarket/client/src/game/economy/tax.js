// Налог с выручки (баланс поздней игры, пользователь 2026-12-24). Числа придуманы.
//
//   Списывается вечером вместе с арендой. Маленький магазин не платит ничего; чем больше выручка за день,
//   тем больше доля: иначе после 20-го дня деньги копятся сами, а тратить их не на что.
//   Разорить налог не может: берут не больше, чем осталось после аренды.

/** С выручки выше fromCents — percent; доли как ступени, с каждой части своя. */
export const TAX_STEPS = Object.freeze([
  Object.freeze({ fromCents: 3_000_00, percent: 10 }),
  Object.freeze({ fromCents: 6_000_00, percent: 20 }),
  Object.freeze({ fromCents: 12_000_00, percent: 30 }),
]);

export function taxCents(revenueCents) {
  return TAX_STEPS.reduce((sum, { fromCents, percent }, i) => {
    const part = Math.min(revenueCents, TAX_STEPS[i + 1]?.fromCents ?? Infinity) - fromCents;
    return sum + Math.floor((Math.max(0, part) * percent) / 100);
  }, 0);
}
