// Жизнь поселения по часам: паёк, налог, устроенность, новые жители, лечение, стрельба зданий.
import { BUILDINGS, FOODS, MOOD, RATIONS, RULES, TAXES, UNITS } from '../data/rules.js';
import { changeStock, eat, foodTotal, housing } from './economy.js';
import { highBonus } from './battle.js';
import { rectDistance } from './grid.js';
import { growthPace, moodFactors, moodTarget } from './mood.js';

/** Один шаг поселения. Меняет сторону и её людей. */
export function settlementStep(w, side) {
  const { s } = w, me = s.sides[side], mine = s.units.filter((u) => u.side === side), villagers = mine.filter((u) => u.kind === 'villager');
  if (s.tick % RULES.mealTicks === 0) meal(w, me, side, mine.length);
  if (s.tick % RULES.taxTicks === 0) me.stock = changeStock(me.stock, { coins: villagers.length * TAXES[me.tax].coins }, 1);
  if (s.tick % MOOD.step === 0) { const target = moodTarget(moodFactors(s, side)), was = me.mood; me.mood += Math.sign(target - me.mood); if (was >= MOOD.leave && me.mood < MOOD.leave) w.emit('people:unhappy', { side }); }
  newcomers(w, me, side, villagers);
  if (s.tick % RULES.healTicks === 0 && foodTotal(me.stock) >= 1) { const keep = w.keep(side); for (const u of mine) if (u.act !== 'fight' && u.hp < UNITS[u.kind].hp && !UNITS[u.kind].machine && rectDistance(u.x, u.y, keep.x, keep.y, BUILDINGS.keep.size) < RULES.healRadius) u.hp = Math.min(UNITS[u.kind].hp, u.hp + 1); }
}

function meal(w, me, side, eaters) {
  me.owed += eaters * RATIONS[me.ration].eats; const much = Math.floor(me.owed), had = foodTotal(me.stock), { stock } = eat(me.stock, much); me.owed -= much; me.stock = stock;
  if (had >= 1 && foodTotal(stock) < 1) { for (const k of FOODS) me.stock[k] = 0; w.emit('economy:hunger', { side }); }
}

/** Хорошо живётся — приходят чаще, совсем плохо — уходят. */
function newcomers(w, me, side, villagers) {
  const pace = growthPace(me.mood), { s } = w;
  if (pace === Infinity) { me.grow = 0; if (s.tick % RULES.leaveTicks === 0 && villagers.length > 4) { const u = villagers.findLast((v) => !v.enlist) ?? villagers.at(-1); s.units.splice(s.units.indexOf(u), 1); w.index(); w.emit('people:left', { side }); } return; }
  if (villagers.length >= housing(s.buildings, side)) { me.grow = 0; return; }
  me.grow += 1 / pace; if (me.grow < RULES.growTicks) return; me.grow = 0; w.settle(side); w.emit('people:came', { side });
}

/** Здания, которые умеют стрелять: штаб и башня. */
export function guardStep(w, b) {
  const { shoot, size } = BUILDINGS[b.kind]; if (!shoot || !b.done || b.hp <= 0) return; if (b.cool > 0) { b.cool--; return; } if ((w.s.tick + b.id) % 5) return;
  const reach = shoot.range + highBonus(w.grid.high[w.cellOf(b)]), from = { x: b.x + size / 2, y: b.y + size / 2, side: b.side }; let best = null, low = Infinity;
  for (const u of w.foesNear(b.side, from.x, from.y, reach)) { const d = (u.x - from.x) ** 2 + (u.y - from.y) ** 2; if (d < low) { low = d; best = u; } }
  if (best) { b.cool = shoot.cool; w.shoot(from, best, shoot.attack); }
}
