// Налётчики этапа A: лагерь с охраной раз за разом шлёт отряды к поселению. Хозяйства у них нет.
import { BUILDINGS, RAIDS, RULES } from '../data/rules.js';

/** Кого грабить: ближайшее к лагерю здание, мелочь вроде дороги и частокола не цель. */
export function raidGoal(buildings, side, from) {
  return buildings.filter((b) => b.side !== side && !BUILDINGS[b.kind].line)
    .reduce((best, b) => { const d = (b.x - from.x) ** 2 + (b.y - from.y) ** 2; return !best || d < best.d ? { b, d } : best; }, null)?.b ?? null;
}

/**
 * Скольких бойцов не хватает охране.
 * @param {object} want - Сколько нужно, например { spearman: 9, archer: 6 }.
 * @param {object[]} men - Кто из охраны жив.
 * @returns {object} Сколько каких добавить; лишних не убирает.
 */
export const guardGap = (want, men) => Object.fromEntries(Object.entries(want).map(([kind, count]) => [kind, Math.max(0, count - men.filter((u) => u.kind === kind).length)]));

/** Раз в шаг: предупредить, выслать набег, дать цель освободившимся отрядам. Меняет матч. */
export function raidStep(w) {
  const { raid } = w.s, camp = w.s.buildings.find((b) => b.kind === 'tent'); if (!raid || !camp) return;
  if (!raid.warned && w.s.tick >= raid.next - RAIDS.warn) { raid.warned = true; w.emit('raid:warning', { ticks: RAIDS.warn }); }
  if (w.s.tick >= raid.next) {
    const party = RAIDS.party(raid.count); raid.count++; raid.next += RAIDS.every; raid.warned = false;
    const guards = w.s.squads.filter((q) => q.side === camp.side && q.role === 'guard').flatMap((q) => w.members(q.id));
    for (const [kind, count] of Object.entries(guardGap(RAIDS.guard(raid.count), guards))) if (count) w.muster(camp, kind, count, 'guard');
    const room = RULES.armyLimit - w.s.units.filter((u) => u.side === camp.side).length;
    if (room >= party.spearman + party.archer) { for (const [kind, count] of Object.entries(party)) if (count) w.muster(camp, kind, count, 'raid'); w.emit('raid:started', { side: camp.side }); }
  }
  if (w.s.tick % 20) return;
  for (const squad of w.s.squads) if (squad.side === camp.side && squad.role === 'raid' && squad.order.t === 'hold') {
    const men = w.members(squad.id), goal = men.length && raidGoal(w.s.buildings, camp.side, men[0]); if (goal) squad.order = { t: 'raid', building: goal.id, x: goal.x, y: goal.y };
  }
}
