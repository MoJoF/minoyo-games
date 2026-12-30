// Войско командира: найм, разведка, поход, отступление, оборона и помощь союзнику.
import { BUILDINGS, RULES, UNITS } from '../../data/rules.js';
import { foodLasts, foodTotal, lacks } from '../economy.js';
import { wasSeen } from '../vision.js';
import { say } from './talk.js';

const HERO_AT = { tis: 110, brann: 135, gorn: 160 };   // с таким кошельком командир зовёт Искру
const WORKERS = 14;                                     // столько жителей остаётся при хозяйстве
const LONGEST = 9600;                                   // дольше этого поход не длится
const WATCH = 18;                                       // враг ближе этого к штабу — тревога
const SIEGE_WORKS = new Set(['tower', 'gatex', 'gatey']);

/** Какие машины и сколько нужно на этот поход: после долгой осады берут больше. */
const engines = ({ commander, level, brain }) => (brain.waves < commander.siege ? [] : Object.entries(commander.machines).map(([kind, much]) => [kind, Math.max(1, Math.round(much * level.wave)) + Math.min(2, Math.floor(brain.waves / 4))]));
const dist2 = (a, b, c, d) => (a - c) ** 2 + (b - d) ** 2;
const mid = (k) => [k.x + BUILDINGS[k.kind].size / 2, k.y + BUILDINGS[k.kind].size / 2];

/**
 * Сколько бойцов нужно на поход.
 * @param {{ wave: number, grow: number, most: number }} commander - Числа командира.
 * @param {{ wave: number }} level - Сложность.
 * @param {number} waves - Сколько походов уже кончилось.
 * @returns {number} Бойцов.
 */
export const waveSize = (commander, level, waves) => Math.max(RULES.squadSize, Math.round(Math.min(commander.most, commander.wave + commander.grow * waves) * level.wave));

/** Своё войско по отрядам и заказы в казармах. */
function muster(ctx) {
  const { w, side, own } = ctx;
  const squads = w.s.squads.filter((q) => q.side === side).map((q) => ({ q, id: q.id, kind: q.kind, men: w.members(q.id) })).filter((o) => o.men.length);
  const queued = {}; let waiting = 0;
  for (const b of own) for (const o of b.queue) { queued[o.kind] = (queued[o.kind] ?? 0) + o.left; waiting += o.left; }
  const enlisting = ctx.villagers.filter((u) => u.enlist);
  for (const u of enlisting) { queued[u.enlist.kind] = (queued[u.enlist.kind] ?? 0) + 1; waiting++; }
  return { squads, queued, waiting, workers: ctx.villagers.length - enlisting.length };
}

const isFoot = (o) => !UNITS[o.kind].machine && !UNITS[o.kind].hero;
const count = (list) => list.reduce((a, o) => a + o.men.length, 0);
const centre = (ctx, list) => ctx.w.middle(list.flatMap((o) => o.men));

/** Приказ идти к точке, но только тем, кто ещё не идёт туда и не стоит там. */
function send(ctx, t, list, x, y, slack = 6) {
  const { w, command } = ctx, ids = list.filter((o) => {
    const { order } = o.q; if (order.t === t && dist2(order.x, order.y, x, y) <= slack * slack) return false;
    if (order.t === 'hold') { const [ax, ay] = w.middle(o.men); if (dist2(ax, ay, x, y) <= slack * slack) return false; }
    return true;
  }).map((o) => o.id);
  for (const one of ids) command({ t, squads: [one], x, y });                      // по одному: запертый отряд не тянет остальных в свой тупик
}
function strike(ctx, list, target) {
  const ids = list.filter((o) => o.q.order.t !== 'attack' || o.q.order.building !== target.id).map((o) => o.id);
  if (ids.length && !ctx.command({ t: 'attack', squads: ids, building: target.id }).ok) ctx.brain.gone = [...ctx.brain.gone.slice(-40), target.id];
}

/** Что команда знает о чужих штабах и постройках. */
function intel(ctx) {
  const { w, side, brain } = ctx, known = w.view(side).memory.known.filter((k) => w.foe(side, k.side) && !w.s.sides[k.side].out && !brain.gone.includes(k.id));
  return { known, keeps: known.filter((k) => k.kind === 'keep') };
}

/** Что грозит дому: чужие бойцы у штаба или у постройки, по которой бьют. */
function threatAt(ctx) {
  const { w, side, own, cx, cy } = ctx, soldiers = (x, y, r) => w.foesNear(side, x, y, r).filter((u) => u.kind !== 'villager');
  let foes = soldiers(cx, cy, WATCH);
  if (!foes.length) { const b = own.find((o) => o.alarm > w.s.tick && o.kind !== 'road'); if (b) foes = soldiers(...mid(b), 10); }
  if (!foes.length) return null;
  const near = foes.reduce((a, u) => (dist2(u.x, u.y, cx, cy) < dist2(a.x, a.y, cx, cy) ? u : a));
  return { x: near.x, y: near.y, count: foes.length };
}

function hire(ctx, army) {
  const { w, side, commander, level, brain, own, command } = ctx, me = w.s.sides[side], { squads, queued, waiting } = army;
  const barracks = own.filter((b) => b.done && BUILDINGS[b.kind].hires?.includes('spearman') && b.queue.length < 2), shops = own.filter((b) => b.done && b.kind === 'workshop' && b.queue.length < 2);
  if (army.workers < WORKERS || foodLasts(foodTotal(me.stock), ctx.men.length) < 45) return;
  const alive = (kind) => squads.filter((o) => o.kind === kind).reduce((a, o) => a + o.men.length, 0) + (queued[kind] ?? 0);
  const foot = count(squads.filter(isFoot)) + Object.entries(queued).reduce((a, [k, v]) => a + (UNITS[k].machine || UNITS[k].hero ? 0 : v), 0);
  const want = (brain.want = {}), size = waveSize(commander, level, brain.waves), goal = size + commander.guard * RULES.squadSize;
  const order = (b, kind) => {
    const rule = UNITS[kind], short = lacks(me.stock, rule.cost, rule.squad);
    if (short) { for (const [k, v] of Object.entries(rule.cost)) want[k] = Math.max(want[k] ?? 0, v * rule.squad); return false; }
    return command({ t: 'hire', building: b.id, kind }).ok;
  };
  if (!ctx.novice && barracks.length && !alive('iskra') && ctx.w.s.tick >= level.peace * commander.haste && me.stock.coins >= HERO_AT[me.who] && order(barracks[0], 'iskra')) { say(ctx, 'hero'); return; }
  // Машины заказываем, когда пехота для похода уже есть наполовину
  if (shops.length && foot >= size / 2) for (const [kind, much] of engines(ctx)) {
    if (alive(kind) < much) { if (order(shops[0], kind) || foot >= size * 0.7) return; break; }
  }
  if (!barracks.length || foot >= goal || ctx.men.length - army.workers + waiting >= RULES.armyLimit - RULES.squadSize) return;
  let kind = commander.mix[brain.mix % commander.mix.length];
  if (brain.anti > w.s.tick && kind === 'archer') kind = 'crossbow';
  if (order(barracks[0], kind)) { brain.mix++; return; }
  // Не хватает редкого, а монеты лежат: берём копейщиков, чтобы не стоять
  if (kind !== 'spearman' && (me.stock.coins > 100 || foot < 12) && order(barracks[0], foot % 12 ? 'archer' : 'spearman')) brain.mix++;
}

/** Пополняет потрёпанные отряды, пока они дома. */
function refill(ctx, army, home) {
  const { w, side, command } = ctx; if (w.s.sides[side].stock.coins < 40 || army.workers < WORKERS) return;
  const ids = home.filter((o) => isFoot(o) && o.men.length <= UNITS[o.kind].squad - 2).map((o) => o.id);
  if (ids.length) command({ t: 'refill', squads: ids.slice(0, 2) });
}

/** Ищет чужие штабы по стартовым местам карты: они известны всем. Возвращает, кто в разведке. */
function scout(ctx, army, free, seen) {
  const { w, side, brain, command, starts } = ctx, v = w.view(side), n = w.grid.n;
  let who = army.squads.find((o) => o.id === brain.scout);
  const mine = (p) => w.s.buildings.some((b) => b.kind === 'keep' && !w.foe(side, b.side) && b.x === p.x && b.y === p.y);
  for (let i = 0; i < starts.length; i++) {
    const p = starts[i]; if (brain.empty.includes(i) || mine(p)) continue;
    if (wasSeen(v.memory, (p.y + 1) * n + p.x + 1) && !seen.keeps.some((k) => k.x === p.x && k.y === p.y)) brain.empty.push(i);
  }
  if (seen.keeps.length) { if (who) command({ t: 'retreat', squads: [who.id] }); brain.scout = 0; return null; }
  const left = starts.filter((p, i) => !brain.empty.includes(i) && !mine(p)).sort((a, b) => dist2(a.x, a.y, ctx.cx, ctx.cy) - dist2(b.x, b.y, ctx.cx, ctx.cy));
  if (!left.length) { brain.empty = []; return who ?? null; }
  if (!who) {
    if (w.s.tick < ctx.level.peace * ctx.commander.haste * 0.6 + 600) return null;
    const foot = free.filter(isFoot); who = foot.sort((a, b) => a.men.length - b.men.length || a.id - b.id)[0]; if (!who || (free.length < 2 && brain.phase === 'march')) return null;
    brain.scout = who.id;
  }
  const p = left[0], dx = ctx.cx - p.x - 2, dy = ctx.cy - p.y - 2, d = Math.sqrt(dx * dx + dy * dy) || 1;
  send(ctx, 'move', [who], p.x + 2 + (dx / d) * 8, p.y + 2 + (dy / d) * 8, 3);
  return who;
}

/** Точка сбора перед крепостью, в сторону середины карты. */
function rally(ctx) {
  const { w, cx, cy, commander } = ctx, n = w.grid.n, dx = n / 2 - cx, dy = n / 2 - cy, d = Math.sqrt(dx * dx + dy * dy) || 1, far = commander.fort.r + 4;
  return [cx + (dx / d) * far, cy + (dy / d) * far];
}

/** Куда бить походом: чужой штаб, что послабее на отшибе или укрепления. */
function aim(ctx, seen, keep, wx, wy, size) {
  const { commander, level } = ctx; if (!keep) return null;
  const [kx, ky] = mid(keep), theirs = seen.known.filter((k) => k.side === keep.side && !BUILDINGS[k.kind].line && !BUILDINGS[k.kind].flat && k.kind !== 'keep');
  if (commander.aim === 'weak' && size < commander.wave * level.wave + commander.grow * 2 * level.wave) {
    const towers = theirs.filter((k) => k.kind === 'tower'), soft = theirs.filter((k) => !SIEGE_WORKS.has(k.kind) && dist2(k.x, k.y, kx, ky) > 49 && !towers.some((t) => dist2(k.x, k.y, t.x, t.y) < 100) && dist2(k.x, k.y, wx, wy) < dist2(kx, ky, wx, wy) + 400);
    const score = (k) => Math.sqrt(dist2(k.x, k.y, wx, wy)) - Math.sqrt(dist2(k.x, k.y, kx, ky));
    if (soft.length) return soft.reduce((a, b) => (score(b) < score(a) ? b : a));
  }
  if (commander.aim === 'wall') {
    const towers = theirs.filter((k) => k.kind === 'tower' && dist2(k.x, k.y, kx, ky) < 256);
    if (towers.length) return towers.reduce((a, b) => (dist2(b.x, b.y, wx, wy) < dist2(a.x, a.y, wx, wy) ? b : a));
  }
  return keep;
}

/** Чей штаб штурмовать: ближайший из известных. */
const enemyKeep = (ctx, seen) => seen.keeps.slice().sort((a, b) => dist2(a.x, a.y, ctx.cx, ctx.cy) - dist2(b.x, b.y, ctx.cx, ctx.cy) || a.id - b.id)[0] ?? null;

function endWave(ctx, broken) {
  const { brain, w, command } = ctx, ids = brain.wave.filter((id) => w.hasCrew(id));
  if (ids.length) command({ t: 'retreat', squads: ids });
  if (broken) say(ctx, 'broke');
  Object.assign(brain, { phase: 'home', wave: [], sent: 0, since: w.s.tick, waves: brain.waves + 1, breach: false, rest: w.s.tick + (broken ? 1200 : 400) });
}

/** Ведёт поход: держит пехоту при машинах, бьёт выбранную цель, отступает, когда разбит. */
function march(ctx, army, seen) {
  const { w, side, brain, starts } = ctx, wave = army.squads.filter((o) => brain.wave.includes(o.id));
  const men = count(wave);
  const keep = enemyKeep(ctx, seen), winning = keep && keep.hp < BUILDINGS.keep.hp * 0.4;
  if (!wave.length || (men < brain.sent * 0.3 && !winning)) { endWave(ctx, true); return; }
  if (w.s.tick - brain.since > LONGEST && !winning) { endWave(ctx, false); return; }          // поход увяз: домой и собраться заново
  const [wx, wy] = centre(ctx, wave), grit = wave.reduce((a, o) => a + o.q.grit, 0) / wave.length;
  if (grit < 15 && !winning) { endWave(ctx, true); return; }
  if (!keep) {
    const p = starts.map((o, i) => ({ ...o, i })).filter((o) => !brain.empty.includes(o.i) && !w.s.buildings.some((b) => b.kind === 'keep' && !w.foe(side, b.side) && b.x === o.x && b.y === o.y))[0];
    if (p) send(ctx, 'assault', wave, p.x + 2, p.y + 5); else endWave(ctx, false);
    return;
  }
  const [kx, ky] = mid(keep), target = aim(ctx, seen, keep, wx, wy, brain.sent), [tx, ty] = mid(target);
  if (!brain.breach && wave.some((o) => o.men.some((u) => dist2(u.x, u.y, kx, ky) < 100))) { brain.breach = true; say(ctx, 'breach'); }
  const machines = wave.filter((o) => UNITS[o.kind].machine), others = wave.filter((o) => !UNITS[o.kind].machine);
  if (machines.length) {
    strike(ctx, machines, target);
    const [mx, my] = centre(ctx, machines), left = Math.sqrt(dist2(mx, my, tx, ty));
    if (left > 20) { const step = 5 / left; send(ctx, 'assault', others, mx + (tx - mx) * step, my + (ty - my) * step, 5); return; }
  }
  strike(ctx, others, target);
}

/**
 * Ход войска.
 * @param {object} ctx - Ход командира.
 */
export function armyStep(ctx) {
  const { w, side, commander, level, brain, keep, command } = ctx, army = muster(ctx), seen = intel(ctx), tick = w.s.tick;
  const threat = threatAt(ctx), [rx, ry] = rally(ctx), peace = level.peace * commander.haste;
  if (w.foesNear(side, ctx.cx, ctx.cy, WATCH).filter((u) => u.kind === 'swordsman').length >= 3) brain.anti = tick + 3600;
  hire(ctx, army);

  if (keep.alarm > tick) {
    if (w.s.sides.some((o, i) => i !== side && !o.out && !w.foe(side, i))) say(ctx, 'help');
    say(ctx, 'hurt');
  } else if (ctx.own.some((b) => b.alarm > tick && (BUILDINGS[b.kind].line || SIEGE_WORKS.has(b.kind)))) say(ctx, 'hurt');
  if (keep.hp < BUILDINGS.keep.hp * 0.2) say(ctx, 'lose');
  if (seen.keeps.length === 1 && seen.keeps[0].hp < BUILDINGS.keep.hp * 0.25 && w.s.sides.filter((o, i) => !o.out && w.foe(side, i)).length === 1) say(ctx, 'win');

  const free = army.squads.filter((o) => !brain.wave.includes(o.id)), scouting = scout(ctx, army, free, seen);
  const home = free.filter((o) => o !== scouting);

  if (threat) {
    const strength = count(home.filter(isFoot));
    if (brain.phase === 'march' && threat.count > strength + 3 && brain.wave.some((id) => w.hasCrew(id))) { const [wx, wy] = centre(ctx, army.squads.filter((o) => brain.wave.includes(o.id))); if (dist2(wx, wy, ctx.cx, ctx.cy) < dist2(wx, wy, ...(enemyKeep(ctx, seen) ? mid(enemyKeep(ctx, seen)) : [ctx.cx, ctx.cy]))) endWave(ctx, false); }
    send(ctx, 'assault', home, threat.x, threat.y, 4);
    if (brain.phase === 'march') march(ctx, army, seen);
    return;
  }

  // Союзника бьют: половина домашних идёт к нему
  const friend = w.s.buildings.find((b) => b.kind === 'keep' && b.side !== side && !w.foe(side, b.side) && b.alarm + 400 > tick && b.alarm > 0);
  const aid = friend && brain.phase === 'home' ? home.slice(0, Math.ceil(home.length / 2)) : [];
  if (aid.length) send(ctx, 'assault', aid, friend.x + 2, friend.y + 6, 5);

  const rest = home.filter((o) => !aid.includes(o));
  send(ctx, 'move', rest, rx, ry, 7);
  if (!brain.want.wood) refill(ctx, army, rest);
  if (brain.phase === 'march') { march(ctx, army, seen); return; }

  const size = waveSize(commander, level, brain.waves), guard = rest.filter(isFoot).slice(0, commander.guard);
  const ready = rest.filter((o) => !guard.includes(o)), foot = count(ready.filter(isFoot));
  const machines = engines(ctx).every(([kind, much]) => ready.filter((o) => o.kind === kind).length >= much);
  const waited = tick - brain.since > 6000, full = ctx.men.length - army.workers >= RULES.armyLimit - 2 * RULES.squadSize;
  if (tick < peace || tick < brain.rest) return;
  if (!((foot >= size && (machines || waited)) || (waited && foot >= size * 0.6) || (full && foot >= size * 0.5))) return;
  if (!seen.keeps.length && !waited) return;
  Object.assign(brain, { phase: 'march', wave: ready.map((o) => o.id), sent: count(ready), since: tick, breach: false });
  say(ctx, 'attack');
  if (brain.scout && brain.wave.includes(brain.scout)) brain.scout = 0;
  march(ctx, army, seen);
}
