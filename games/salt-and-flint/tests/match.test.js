// Матч целиком, без экрана.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, readSave } from '../js/core/saves.js';
import { MAPS } from '../js/data/maps.js';
import { RAIDS, RULES, UNITS } from '../js/data/rules.js';
import { nextAdvice } from '../js/play/advice.js';
import { nearestOpen } from '../js/sim/grid.js';
import { createMatch, newMatch } from '../js/sim/match.macro.js';

const start = (emit) => { const s = newMatch('ford', 1); return { s, m: createMatch(s, emit) }; };
const run = (m, n) => { for (let i = 0; i < n; i++) m.step(); };
/** Ближайшее место для здания. */
function spot(m, kind, cx, cy) { let best = null, low = Infinity; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < low && !m.place(kind, x, y, 0)) { low = d; best = [x, y]; } } return best; }
const build = (m, kind, x, y) => m.command(0, { t: 'build', kind, cells: [spot(m, kind, x, y)] });
const army = (s) => s.squads.filter((q) => q.side === 0).map((q) => q.id);

test('хозяйство: лагерь и огород приносят запасы, дом даёт жителей', () => {
  const { s, m } = start(); assert.ok(build(m, 'lumber', 7, 36).ok); assert.ok(build(m, 'garden', 17, 46).ok); assert.ok(build(m, 'house', 8, 50).ok); run(m, 2400);
  assert.ok(s.buildings.filter((b) => b.side === 0).every((b) => b.done)); assert.ok(s.sides[0].made.wood > 40 && s.sides[0].made.food > 30); assert.ok(s.units.filter((u) => u.kind === 'villager').length > 8);
});
test('найм: жители уходят в отряд, деньги списаны, отмена возвращает', () => {
  const { s, m } = start(); s.sides[0].stock = { wood: 200, food: 500, coins: 100 }; build(m, 'barracks', 17, 40); run(m, 700); const b = s.buildings.find((o) => o.kind === 'barracks'); assert.ok(b.done);
  const before = s.sides[0].stock.coins; assert.ok(m.command(0, { t: 'hire', building: b.id, kind: 'archer' }).ok); assert.ok(s.sides[0].stock.coins < before); assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.equal(s.sides[0].stock.coins, before);
  m.command(0, { t: 'hire', building: b.id, kind: 'archer' }); run(m, 2200); assert.equal(s.units.filter((u) => u.side === 0 && u.kind === 'archer').length, RULES.squadSize);
});
/** Матч с готовой казармой и запасами. */
function withBarracks() { const { s, m } = start(); s.sides[0].stock = { wood: 200, food: 500, coins: 200 }; s.raid.next = 1e7; build(m, 'barracks', 17, 40); while (!s.buildings.at(-1).done) m.step(); return { s, m, b: s.buildings.at(-1) }; }
test('отмена набора и разбор казармы возвращают деньги за всех, кто ещё не боец', () => {
  for (const t of ['unhire', 'raze']) {
    const { s, m, b } = withBarracks(), men = () => s.units.filter((u) => u.side === 0 && u.kind === 'spearman').length, had = men(), total = () => s.sides[0].stock.coins; let paid = 0;
    assert.ok(m.command(0, { t: 'hire', building: b.id, kind: 'spearman' }).ok); run(m, 45); assert.ok(s.units.some((u) => u.enlist)); paid = total(); const trained = men() - had;
    assert.ok(m.command(0, { t, building: b.id }).ok); assert.equal(total() - paid, UNITS.spearman.cost.coins * (RULES.squadSize - trained)); assert.ok(!s.units.some((u) => u.enlist)); run(m, 600); assert.equal(men(), had + trained, t);
  }
});
test('отмена снимает только последний отряд, а пустую отменить нельзя', () => {
  const { s, m, b } = withBarracks(); m.command(0, { t: 'hire', building: b.id, kind: 'spearman' }); m.command(0, { t: 'hire', building: b.id, kind: 'archer' }); assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.deepEqual(b.queue.map((o) => o.kind), ['spearman']);
  assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.equal(m.command(0, { t: 'unhire', building: b.id }).ok, false); assert.equal(s.sides[0].stock.coins >= 200, true);
});
test('охрана лагеря пополняется к набегу, шатёр отстреливается', () => {
  const { s, m } = start(), guards = () => s.units.filter((u) => s.squads.some((q) => q.id === u.squad && q.role === 'guard')).length, full = Object.values(RAIDS.guard(1)).reduce((a, b) => a + b); s.units = s.units.filter((u) => u.side === 0 || u.id % 2); run(m, RAIDS.first + 1); assert.equal(guards(), full);
  const b = start(), tent = b.s.buildings[1], foe = b.s.units.find((u) => u.kind === 'villager'); b.s.units = b.s.units.filter((u) => u.side === 0); Object.assign(foe, { x: tent.x + 1, y: tent.y + 5 }); run(b.m, 60); assert.ok(foe.hp < UNITS.villager.hp);
});
test('советы идут за делами игрока', () => {
  const { s } = start(), add = (kind) => s.buildings.push({ kind, side: 0, done: true }); assert.deepEqual(nextAdvice(s, 0), ['lumber']); add('lumber'); assert.deepEqual(nextAdvice(s, 0), ['garden']); add('garden'); s.sides[0].stock.food = 500; assert.deepEqual(nextAdvice(s, 0), ['barracks']); add('barracks'); assert.deepEqual(nextAdvice(s, 0), ['hire']);
  const man = s.units.find((u) => u.side === 0 && u.kind === 'spearman'); for (let i = 0; i < 6; i++) s.units.push({ ...man }); assert.deepEqual(nextAdvice(s, 0), ['army', 12, RAIDS.storm]); for (let i = 0; i < 30; i++) s.units.push({ ...man }); assert.deepEqual(nextAdvice(s, 0), ['storm']); s.sides[0].stock.food = 0; assert.deepEqual(nextAdvice(s, 0), ['garden']);
});
test('приказ: отряд доходит, на тот берег идёт бродом, в воду не лезет', () => {
  const { s, m } = start(), [q] = army(s); s.raid.next = 1e7; assert.ok(m.command(0, { t: 'move', squads: [q], x: 46, y: 40 }).ok); run(m, 1400); for (const u of m.members(q)) { assert.ok(Math.abs(u.x - 46) < 4 && Math.abs(u.y - 40) < 4, `${u.x} ${u.y}`); assert.equal(m.grid.block[m.world.cellOf(u)], 0); } assert.equal(m.squad(q).order.t, 'hold');
});
test('запертый отряд говорит, что пути нет', () => { const { s, m } = start(), [q] = army(s), u = m.members(q)[0], cx = Math.floor(u.x), cy = Math.floor(u.y); for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === 5) m.grid.block[y * 64 + x] = 1; m.grid.version++; const r = m.command(0, { t: 'move', squads: [q], x: 40, y: 40 }); assert.equal(r.why, 'noWay'); run(m, 200); assert.ok(nearestOpen(m.grid, u.x, u.y) >= 0); });
test('чужие и битые команды не проходят', () => {
  const { s, m } = start(), enemy = s.squads.find((q) => q.side === 1).id, before = JSON.stringify(s);
  for (const c of [null, {}, { t: 'toString' }, { t: 'move', squads: [enemy], x: 5, y: 5 }, { t: 'move', squads: army(s), x: NaN, y: 5 }, { t: 'build', kind: 'keep', cells: [[20, 40]] }, { t: 'build', kind: 'house', cells: [[1.5, 2]] }, { t: 'build', kind: 'house', cells: [[-1, 0]] }, { t: 'raze', building: 1 }, { t: 'attack', squads: army(s), building: 1 }, { t: 'hire', building: 1, kind: 'archer' }]) assert.equal(m.command(0, c).ok, false, JSON.stringify(c));
  assert.equal(JSON.stringify(s), before);
});
test('без защиты набеги рано или поздно побеждают, со штурмом побеждает игрок', () => {
  const a = start(); for (const id of army(a.s)) a.s.units = a.s.units.filter((u) => u.squad !== id); run(a.m, 24000); assert.equal(a.s.over?.winner, 1);
  const b = start(), camp = b.s.buildings[1]; for (let i = 0; i < 6; i++) b.m.world.muster(b.s.buildings[0], i % 2 ? 'archer' : 'spearman', 6, 'army'); assert.ok(b.m.command(0, { t: 'attack', squads: army(b.s), building: camp.id }).ok); run(b.m, 4000); assert.equal(b.s.over?.winner, 0);
});
test('частокол на пути ломают', () => { const lost = [], { s, m } = start((e, p) => e === 'building:lost' && lost.push(p.kind)); s.sides[0].stock.wood = 1000; const k = MAPS.ford.start, ring = []; for (let i = -3; i <= 6; i++) for (let j = -3; j <= 6; j++) if (i === -3 || j === -3 || i === 6 || j === 6) ring.push([k.x + i, k.y + j]); s.units = s.units.filter((u) => u.side === 1 || u.kind === 'villager'); assert.ok(m.command(0, { t: 'build', kind: 'palisade', cells: ring }).placed > 25); run(m, 15000); assert.ok(lost.includes('palisade')); });
test('одинаковые матчи идут одинаково, сохранение их не меняет', () => {
  const go = (reload) => { let { s, m } = start(); build(m, 'lumber', 7, 36); run(m, 1000); if (reload) { const save = readSave(JSON.stringify({ ...fresh(), match: s })); assert.ok(save); s = save.match; m = createMatch(s); } run(m, 3500); return JSON.stringify(s); };
  const a = go(false); assert.equal(go(false), a); assert.equal(go(true), a);
});
test('испорченное сохранение отбрасывается, а не ломает игру', () => {
  const { s, m } = start(); run(m, 50); const good = JSON.stringify({ ...fresh(), match: s }), spoil = (fn) => { const o = JSON.parse(good); fn(o); return JSON.stringify(o); }; assert.ok(readSave(good)); assert.deepEqual(readSave(JSON.stringify(fresh())), fresh());
  for (const bad of ['', '{', 'null', '[]', '{"v":2}', good.slice(0, 500), spoil((o) => { o.match.map = 'constructor'; }), spoil((o) => { o.match.units[0].x = 1e9; }), spoil((o) => { o.match.units[0].kind = 'dragon'; }), spoil((o) => { o.match.units[1].id = o.match.units[0].id; }), spoil((o) => { o.match.buildings = []; }), spoil((o) => { o.match.sides.pop(); }), spoil((o) => { delete o.match.raid; }), spoil((o) => { o.match.trees = { '-5': 3 }; })]) assert.equal(readSave(bad), null);
});
test('480 бойцов считаются быстрее, чем идёт время', () => { const { s, m } = start(); for (let i = 0; i < 40; i++) for (const b of s.buildings.slice(0, 2)) m.world.muster(b, i % 2 ? 'archer' : 'spearman', 6, 'army'); m.command(0, { t: 'attack', squads: army(s), building: 2 }); const t = performance.now(); run(m, 400); const ms = (performance.now() - t) / 400; assert.ok(ms < 25, `${ms.toFixed(1)} мс на шаг`); console.log(`бойцов ${s.units.length}, ${ms.toFixed(2)} мс на шаг`); });
