// Хозяйство командира: налог и паёк, работы, рынок и что строить дальше.
import { BUILDINGS, DUTY, FOODS, LOT, PRICES, RATIONS, RULES, TICKS } from '../../data/rules.js';
import { foodLasts, foodTotal, housing, lacks } from '../economy.js';
import { buildOutpost, buildRoad, findSite, treesAround } from './site.js';

/** Сколько еды в секунду даёт одна постройка: грубая оценка с ходьбой. */
const YIELD = { garden: 1.1, fishery: 1.1, hunter: 0.8, bakery: 1.6 };
const SELL_ABOVE = { wood: 150, stone: 170, iron: 60, salt: 0, grain: 160, veg: 130, bread: 130, meat: 130, fish: 130 };
const SOURCE = { wood: 'lumber', stone: 'quarry', iron: 'mine' };

/**
 * Сколько еды в секунду добывают постройки стороны.
 * @param {Record<string, number>} has - Сколько каких построек.
 * @returns {number} Паёв в секунду.
 */
export function foodSupply(has) {
  const bread = has.mill && has.farm ? Math.min((has.bakery ?? 0) * YIELD.bakery, has.farm * 1.3) : 0;
  return bread + (has.garden ?? 0) * YIELD.garden + (has.fishery ?? 0) * YIELD.fishery + (has.hunter ?? 0) * YIELD.hunter;
}

/**
 * Ступень налога и пайка по настроению и запасам.
 * @param {{ tax: number, ration: number }} commander - Мирные ступени командира.
 * @param {number} mood - Устроенность.
 * @param {number} lasts - На сколько секунд хватит еды.
 * @param {number} coins - Монеты.
 * @returns {{ tax: number, ration: number }} Что поставить.
 */
export function chooseLevels(commander, mood, lasts, coins) {
  const ration = lasts < 45 ? 0 : lasts > 200 && mood < 60 ? 2 : commander.ration;
  const tax = mood < 34 ? 0 : mood < 46 || coins > 600 ? Math.min(1, commander.tax) : mood >= 62 && coins < 250 ? 2 : commander.tax;
  return { tax, ration };
}

function levels(ctx) {
  const { w, side, commander, command, men } = ctx, me = w.s.sides[side], next = chooseLevels(commander, me.mood, foodLasts(foodTotal(me.stock), men.length, RATIONS[1].eats), me.stock.coins);
  if (next.tax !== me.tax) command({ t: 'tax', level: next.tax });
  if (next.ration !== me.ration) command({ t: 'ration', level: next.ration });
}

/** Закрывает лишнюю работу, еду при нехватке ставит вперёд, выработанные лагеря сносит. */
function duties(ctx) {
  const { w, side, own, command, hungry } = ctx, me = w.s.sides[side], caps = w.caps(side), { grid } = w.view(side);
  for (const b of own) {
    const { job, size, near } = BUILDINGS[b.kind]; if (!job || !b.done) continue;
    const [what] = Object.keys(job.out), food = FOODS.includes(what) || what === 'grain' || what === 'flour', cap = FOODS.includes(what) ? caps.food : caps.goods;
    if (job.at === 'tree' && !treesAround(grid, b.x + size / 2, b.y + size / 2, near.r + 2, 1)) { command({ t: 'raze', building: b.id }); continue; }
    let duty = food && hungry ? DUTY.first : DUTY.normal;
    if (me.stock[what] >= cap - 15 || (b.duty === DUTY.closed && me.stock[what] > cap * 0.6)) duty = DUTY.closed;
    if (duty !== b.duty) command({ t: 'duty', building: b.id, duty });
  }
}

/** Торгует: сначала еда и то, чего ждёт стройка или найм, потом лишнее на продажу. */
function trade(ctx) {
  const { w, side, own, men, command, want } = ctx, me = w.s.sides[side]; if (!own.some((b) => b.kind === 'market' && b.done)) return;
  if (foodTotal(me.stock) < men.length * 1.5 && me.stock.coins >= PRICES.veg.buy) { command({ t: 'trade', what: me.stock.bread < me.stock.veg ? 'bread' : 'veg', way: 'buy', lots: 3 }); return; }
  for (const [what, level] of Object.entries(SELL_ABOVE)) if (me.stock[what] > level + LOT) command({ t: 'trade', what, way: 'sell', lots: Math.min(6, Math.floor((me.stock[what] - level) / LOT)) });
  for (const [what, much] of Object.entries(want)) {
    if (what === 'coins' || !PRICES[what] || me.stock[what] >= much) continue;
    if (me.stock.coins >= PRICES[what].buy + 30) command({ t: 'trade', what, way: 'buy', lots: Math.min(4, Math.ceil((much - me.stock[what]) / LOT), Math.floor((me.stock.coins - 30) / PRICES[what].buy)) });
  }
  if (me.stock.coins < 20) for (const what of ['wood', 'stone', 'iron']) if (me.stock[what] > 70 && !want[what]) { command({ t: 'trade', what, way: 'sell', lots: 4 }); return; }
}

/** Что из плана ещё не стоит. Заодно двигает счётчик пройденных шагов. */
function planLeft(ctx) {
  const { commander: { plan }, has, brain } = ctx, count = {}, left = [];
  let done = 0;
  for (const kind of plan) { count[kind] = (count[kind] ?? 0) + 1; if ((has[kind] ?? 0) >= count[kind]) done++; else left.push(kind); }
  brain.step = Math.max(brain.step, done);
  return left;
}

/** Что строить сверх плана и вперёд него, по порядку важности. */
function wishes(ctx) {
  const { w, side, has, men, villagers, own, brain, hungry, want } = ctx, me = w.s.sides[side], caps = w.caps(side), out = [], add = (kind, most = 99) => { if ((has[kind] ?? 0) < most) out.push(kind); };
  const need = (men.length * RATIONS[me.ration].eats) / (RULES.mealTicks / TICKS), food = () => {
    add('garden', 8); add('fishery', 3); add('hunter', 4);
    if ((has.farm ?? 0) * 1.3 <= (has.bakery ?? 0) * YIELD.bakery) add('farm', 6);
    if ((has.farm ?? 0) > 0) { add('mill', 1); if ((has.mill ?? 0) > 0) add('bakery', 3); }
  };
  const short = foodSupply(has) < need * 1.15 + 0.4 && foodTotal(me.stock) < Math.max(80, men.length * 4);
  if (short && !own.some((b) => !b.done && BUILDINGS[b.kind].tab === 'food')) food();
  const left = planLeft(ctx), homes = housing(w.s.buildings, side);
  if (villagers.length >= homes && homes < RULES.villagerLimit && !has.unbuiltHouse && brain.step >= 4) add('house', 7);
  out.push(...left);
  if (brain.step >= 8) add('market', 1);
  if (homes < RULES.villagerLimit && villagers.length >= homes - 1 && !has.unbuiltHouse) add('house', 7);
  if (hungry || short) food();
  add('lumber', me.stock.wood < 60 ? 3 : 2);
  if (want.iron) add('mine', 3);
  if (want.stone || me.stock.stone < 60) add('quarry', 2);
  if (me.stock.wood >= caps.goods - 20 || me.stock.stone >= caps.goods - 20) add('store', 2);
  if (FOODS.some((k) => me.stock[k] >= caps.food - 20)) add('granary', 2);
  add('saltern', has.market ? 1 : 0);
  if (me.mood < 62) add('chapel', 2);
  if (brain.step >= ctx.commander.plan.length - 4) add('barracks', 2);
  return out;
}

/** Закладывает не больше одной постройки за ход. */
function build(ctx) {
  const { w, side, own, brain, command, want, has } = ctx, me = w.s.sides[side];
  if (own.filter((b) => !b.done && !BUILDINGS[b.kind].line).length >= 2) return;
  for (const kind of wishes(ctx)) {
    if ((brain.fail[kind] ?? 0) > w.s.tick) continue;
    const { cost, near } = BUILDINGS[kind], lack = lacks(me.stock, cost);
    if (lack) {
      for (const [k, v] of Object.entries(cost)) want[k] = Math.max(want[k] ?? 0, v);
      if (!has[SOURCE[lack]] && !has.market) continue;                     // этого ниоткуда не взять: смотрим дальше по списку
      return;                                                              // копим
    }
    const spot = findSite(ctx, kind);
    if (spot) { command({ t: 'build', kind, cells: [spot] }); return; }
    if (brain.seek) return;
    if (near && near.what !== 'tree' && (has.lookout ?? 0) < 4 && me.stock.wood >= 30) buildOutpost(ctx, has.lookout ?? 0);
    return;
  }
}

function roads(ctx) {
  const { w, side, own, brain, keep } = ctx; if (brain.step < 12 || w.s.sides[side].stock.wood < 60) return;
  const b = own.find((o) => o.done && ['quarry', 'mine', 'lumber', 'fishery'].includes(o.kind) && !brain.roads.includes(o.id) && (o.x - keep.x) ** 2 + (o.y - keep.y) ** 2 > 64);
  if (b) { brain.roads = [...brain.roads.slice(-60), b.id]; buildRoad(ctx, b); }
}

/**
 * Ход хозяйства.
 * @param {object} ctx - Ход командира; ctx.want — чего ждут найм и стройка, заполняется по дороге.
 */
export function economyStep(ctx) {
  ctx.hungry = foodLasts(foodTotal(ctx.w.s.sides[ctx.side].stock), ctx.men.length) < 90;
  levels(ctx); duties(ctx); build(ctx); roads(ctx); trade(ctx);
}
