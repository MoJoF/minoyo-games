// Жители: кто где работает и что делает прямо сейчас.
import { BUILDINGS, JOBS, RULES, UNITS } from '../data/rules.js';
import { BLOCK, rectDistance } from './grid.js';
import { shareJobs } from './economy.js';
import { travel, leave } from './movement.js';

const REACH = 0.8;          // так близко к зданию или дереву уже можно работать
const FEAR = 4;             // ближе этого к врагу житель бросает дела
const BORROW = 2;           // столько рабочих можно снять со службы на стройку, если свободных нет

const far = (u, b) => (u.x - b.x) ** 2 + (u.y - b.y) ** 2;
const nearestOf = (people, b) => people.reduce((best, u) => (!best || far(u, b) < far(best, b) ? u : best), null);
const drop = (u) => { u.wait = 0; u.spot = -1; };

/** Распределяет жителей стороны: стройки, казарма, рабочие места. Меняет жителей. */
export function assignWork(w, side) {
  const all = w.s.units.filter((u) => u.side === side && u.kind === 'villager'), mine = w.s.buildings.filter((b) => b.side === side);
  for (const u of all) {
    if (u.job && !w.building(u.job)?.done) { u.job = 0; drop(u); }
    if (u.build && (w.building(u.build)?.done ?? true)) { u.build = 0; drop(u); }
    if (u.enlist && !w.building(u.enlist.at)) { u.enlist = null; drop(u); }
  }
  callRecruits(w, mine, all);
  const people = all.filter((u) => !u.enlist), idle = () => people.filter((u) => !u.job && !u.build);
  let builders = people.filter((u) => u.build).length;
  for (const site of mine.filter((b) => !b.done)) {
    let here = people.filter((u) => u.build === site.id).length; const want = BUILDINGS[site.kind].line ? 1 : RULES.buildersPerSite;
    while (here < want) {
      const u = nearestOf(idle(), site) ?? (builders < BORROW ? nearestOf(people.filter((p) => !p.build && !p.load), site) : null);
      if (!u) break; u.build = site.id; drop(u); here++; builders++;
    }
  }
  const places = mine.filter((b) => b.done && BUILDINGS[b.kind].jobs).map((b) => ({ id: b.id, jobs: BUILDINGS[b.kind].jobs })), need = shareJobs(places, people.length);
  for (const [id, count] of need) {
    const staff = people.filter((u) => u.job === id); while (staff.length > count) { const u = staff.pop(); u.job = 0; drop(u); }
    for (let here = staff.length; here < count; here++) { const u = nearestOf(idle(), w.building(id)); if (!u) break; u.job = id; drop(u); }
  }
}

/** Казарма зовёт жителей по одному. */
function callRecruits(w, mine, all) {
  for (const b of mine) {
    const order = b.queue?.[0]; if (!order || !b.done || all.some((u) => u.enlist?.at === b.id && !u.wait)) continue;
    const people = all.filter((u) => !u.enlist); if (people.length < 3) continue;      // совсем без рабочих рук поселение не оставляем
    const u = nearestOf(people.filter((p) => !p.job && !p.build && !p.load), b) ?? nearestOf(people, b);
    Object.assign(u, { enlist: { at: b.id, kind: order.kind, squad: order.squad }, job: 0, build: 0, load: null }); drop(u);
    if (--order.left <= 0) b.queue.shift();
  }
}

/** Один шаг жителя. Меняет u. */
export function villagerStep(w, u) {
  const rule = UNITS.villager, slow = w.s.sides[u.side].stock.food > 0 ? 1 : RULES.hungryWork, keep = w.keep(u.side);
  u.act = 'idle';
  if ((w.s.tick + u.id) % 10 === 0 && w.near(u.x, u.y, FEAR).some((o) => o.side !== u.side && o.kind !== 'villager')) u.flee = 50;
  const to = (b, speed = rule.speed) => rectDistance(u.x, u.y, b.x, b.y, BUILDINGS[b.kind].size) < REACH || (travel(w, u, w.goalOf(b), speed), false);
  if (u.flee > 0) { u.flee--; if (keep) to(keep, rule.speed * 1.25); return; }
  if (u.load) { if (keep && to(keep)) w.deliver(u); return; }
  if (u.enlist) { const b = w.building(u.enlist.at); if (b && (u.wait > 0 || to(b)) && ++u.wait >= RULES.trainTicks) w.enlist(u); return; }
  if (u.build) {
    const site = w.building(u.build); if (!site || site.done) return;
    if (to(site)) { u.act = 'work'; look(u, site); w.construct(site, slow); }
    return;
  }
  const place = u.job ? w.building(u.job) : null;
  if (!place) { if (keep) stroll(w, u, keep); return; }
  if (place.kind === 'lumber') chop(w, u, place, slow); else if (place.kind === 'garden') dig(w, u, place, slow);
}

function look(u, b) { const s = BUILDINGS[b.kind].size / 2, dx = b.x + s - u.x, dy = b.y + s - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1; u.lx = dx / d; u.ly = dy / d; }

/** Без дела житель держится у штаба. */
function stroll(w, u, keep) {
  if (w.grid.block[w.cellOf(u)]) leave(w.grid, u, 1);
  else if (rectDistance(u.x, u.y, keep.x, keep.y, BUILDINGS.keep.size) > 2.5) travel(w, u, w.goalOf(keep), UNITS.villager.speed * 0.7);
}

/** Лесоруб: дерево, рубка, груз. */
function chop(w, u, camp, slow) {
  const { grid } = w, n = grid.n;
  if (u.spot < 0 || grid.block[u.spot] !== BLOCK.tree) { u.wait = 0; u.spot = findTree(w, u, camp); if (u.spot < 0) { stroll(w, u, camp); return; } }
  const x = u.spot % n, y = Math.floor(u.spot / n), spot = u.spot;
  if (rectDistance(u.x, u.y, x, y, 1) >= REACH) { travel(w, u, { key: `t${spot}`, x, y, size: 1, cells: () => [spot] }, UNITS.villager.speed); return; }
  u.act = 'work'; u.lx = x + 0.5 - u.x; u.ly = y + 0.5 - u.y; u.wait += slow;
  if (u.wait >= JOBS.lumber.ticks) { u.wait = 0; u.load = { stock: 'wood', amount: w.cutTree(spot, JOBS.lumber.amount) }; }
}

/** Ближайшее к лагерю дерево, к которому можно подойти. Разным лесорубам достаются разные. */
function findTree(w, u, camp) {
  const { grid } = w, { n, block } = grid, r = BUILDINGS.lumber.near + 3, cx = camp.x + 1, cy = camp.y + 1, areas = w.areas(), home = areas[w.cellOf(u)];
  const taken = new Set(w.s.units.filter((o) => o !== u && o.job === camp.id).map((o) => o.spot)); let best = -1, low = Infinity;
  for (let y = Math.max(1, cy - r); y < Math.min(n - 1, cy + r); y++) for (let x = Math.max(1, cx - r); x < Math.min(n - 1, cx + r); x++) {
    const c = y * n + x; if (block[c] !== BLOCK.tree || taken.has(c)) continue;
    if (![c - 1, c + 1, c - n, c + n].some((t) => !block[t] && (!home || areas[t] === home))) continue;
    const d = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2; if (d < low) { low = d; best = c; }
  }
  return best;
}

/** Огородник: своя грядка, работа, груз. */
function dig(w, u, plot, slow) {
  const x = plot.x + 0.8 + (u.id % 3) * 0.7, y = plot.y + 1.2 + (Math.floor(u.id / 3) % 2) * 0.9;
  if ((u.x - x) ** 2 + (u.y - y) ** 2 > 0.12) { travel(w, u, { key: `p${Math.floor(x)},${Math.floor(y)}`, x, y, size: 0, cells: () => [Math.floor(y) * w.grid.n + Math.floor(x)] }, UNITS.villager.speed); return; }
  u.act = 'work'; u.lx = 1; u.ly = 0; u.wait += slow;
  if (u.wait >= JOBS.garden.ticks) { u.wait = 0; u.load = { stock: 'food', amount: JOBS.garden.amount }; }
}
