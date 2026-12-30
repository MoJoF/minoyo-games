// Матч целиком, без экрана.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, readSave } from '../js/core/saves.js';
import { MAPS } from '../js/data/maps.js';
import { BUILDINGS, RULES, SUPPLY, UNITS } from '../js/data/rules.js';
import { nearestOpen, setBlock } from '../js/sim/grid.js';
import { createSession } from '../js/play/session.js';
import { gateAxis } from '../js/sim/placement.js';
import { createMatch, duel, newMatch } from '../js/sim/match.macro.js';

const start = (emit, map = 'ford', slots = duel()) => { const s = newMatch(map, 1, slots); return { s, m: createMatch(s, emit) }; };
const run = (m, n) => { for (let i = 0; i < n; i++) m.step(); };
/** Ближайшее место для здания. */
function spot(m, kind, cx, cy) { let best = null, low = Infinity; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) { const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < low && !m.place(kind, x, y, 0)) { low = d; best = [x, y]; } } return best; }
const build = (m, kind, x, y) => m.command(0, { t: 'build', kind, cells: [spot(m, kind, x, y)] });
const army = (s) => s.squads.filter((q) => q.side === 0).map((q) => q.id);

test('хозяйство: лагерь и огород приносят запасы, дом даёт жителей', () => {
  const { s, m } = start(); assert.ok(build(m, 'lumber', 7, 36).ok); assert.ok(build(m, 'garden', 17, 46).ok); assert.ok(build(m, 'house', 8, 50).ok); run(m, 2400);
  assert.ok(s.buildings.filter((b) => b.side === 0).every((b) => b.done)); assert.ok(s.sides[0].made.wood > 40 && s.sides[0].made.veg > 30); assert.ok(s.units.filter((u) => u.kind === 'villager').length > 8);
});
test('найм: жители уходят в отряд, деньги списаны, отмена возвращает', () => {
  const { s, m } = start(); s.sides[0].tax = 0; s.sides[0].stock = { ...RULES.start, wood: 200, veg: 200, coins: 100 }; build(m, 'barracks', 17, 40); run(m, 700); const b = s.buildings.find((o) => o.kind === 'barracks'); assert.ok(b.done);
  const before = s.sides[0].stock.coins; assert.ok(m.command(0, { t: 'hire', building: b.id, kind: 'archer' }).ok); assert.ok(s.sides[0].stock.coins < before); assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.equal(s.sides[0].stock.coins, before);
  m.command(0, { t: 'hire', building: b.id, kind: 'archer' }); run(m, 2200); assert.equal(s.units.filter((u) => u.side === 0 && u.kind === 'archer').length, RULES.squadSize);
});
/** Матч с готовой казармой и запасами. */
function withBarracks() { const { s, m } = start(); s.sides[0].stock = { ...RULES.start, wood: 200, veg: 200, coins: 200 }; build(m, 'barracks', 17, 40); while (!s.buildings.at(-1).done) m.step(); return { s, m, b: s.buildings.at(-1) }; }
test('отмена набора и разбор казармы возвращают деньги за всех, кто ещё не боец', () => {
  for (const t of ['unhire', 'raze']) {
    const { s, m, b } = withBarracks(); s.sides[0].tax = 0; const men = () => s.units.filter((u) => u.side === 0 && u.kind === 'spearman').length, had = men(), total = () => s.sides[0].stock.coins; let paid = 0;
    assert.ok(m.command(0, { t: 'hire', building: b.id, kind: 'spearman' }).ok); run(m, 45); assert.ok(s.units.some((u) => u.enlist)); paid = total(); const trained = men() - had;
    assert.ok(m.command(0, { t, building: b.id }).ok); assert.equal(total() - paid, UNITS.spearman.cost.coins * (RULES.squadSize - trained)); assert.ok(!s.units.some((u) => u.enlist)); run(m, 600); assert.equal(men(), had + trained, t);
  }
});
test('отмена снимает только последний отряд, а пустую отменить нельзя', () => {
  const { s, m, b } = withBarracks(); m.command(0, { t: 'hire', building: b.id, kind: 'spearman' }); m.command(0, { t: 'hire', building: b.id, kind: 'archer' }); assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.deepEqual(b.queue.map((o) => o.kind), ['spearman']);
  assert.ok(m.command(0, { t: 'unhire', building: b.id }).ok); assert.equal(m.command(0, { t: 'unhire', building: b.id }).ok, false); assert.equal(s.sides[0].stock.coins >= 200, true);
});
test('приказ: отряд доходит, на тот берег идёт бродом, в воду не лезет', () => {
  const { s, m } = start(), [q] = army(s); assert.ok(m.command(0, { t: 'move', squads: [q], x: 46, y: 40 }).ok); run(m, 1400); for (const u of m.members(q)) { assert.ok(Math.abs(u.x - 46) < 4 && Math.abs(u.y - 40) < 4, `${u.x} ${u.y}`); assert.equal(m.grid.block[m.world.cellOf(u)], 0); } assert.equal(m.squad(q).order.t, 'hold');
});
test('запертый отряд говорит, что пути нет', () => { const { s, m } = start(), [q] = army(s), u = m.members(q)[0], cx = Math.floor(u.x), cy = Math.floor(u.y); for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === 5) setBlock(m.grid, y * 64 + x, 1); m.grid.version++; const r = m.command(0, { t: 'move', squads: [q], x: 40, y: 40 }); assert.equal(r.why, 'noWay'); run(m, 200); assert.ok(nearestOpen(m.view(0).grid, u.x, u.y) >= 0); });
test('чужие и битые команды не проходят', () => {
  const { s, m } = start(), enemy = s.squads.find((q) => q.side === 1).id, before = JSON.stringify(s);
  for (const c of [null, {}, { t: 'toString' }, { t: 'move', squads: [enemy], x: 5, y: 5 }, { t: 'move', squads: army(s), x: NaN, y: 5 }, { t: 'build', kind: 'keep', cells: [[20, 40]] }, { t: 'build', kind: 'house', cells: [[1.5, 2]] }, { t: 'build', kind: 'house', cells: [[-1, 0]] }, { t: 'raze', building: 1 }, { t: 'attack', squads: army(s), building: 1 }, { t: 'hire', building: 1, kind: 'archer' }]) assert.equal(m.command(0, c).ok, false, JSON.stringify(c));
  assert.equal(JSON.stringify(s), before);
});
test('одинаковые матчи идут одинаково, сохранение их не меняет', () => {
  const go = (reload) => { let { s, m } = start(); build(m, 'lumber', 7, 36); run(m, 1000); if (reload) { const save = readSave(JSON.stringify({ ...fresh(), match: s })); assert.ok(save); s = save.match; m = createMatch(s); } run(m, 3500); return JSON.stringify(s); };
  const a = go(false); assert.equal(go(false), a); assert.equal(go(true), a);
});
test('испорченное сохранение отбрасывается, а не ломает игру', () => {
  const { s, m } = start(); run(m, 50); const good = JSON.stringify({ ...fresh(), match: s }), spoil = (fn) => { const o = JSON.parse(good); fn(o); return JSON.stringify(o); }; assert.ok(readSave(good)); assert.deepEqual(readSave(JSON.stringify(fresh())), fresh());
  for (const bad of ['', '{', 'null', '[]', '{"v":3}', good.slice(0, 500), spoil((o) => { o.match.map = 'constructor'; }), spoil((o) => { o.match.units[0].x = 1e9; }), spoil((o) => { o.match.units[0].kind = 'dragon'; }), spoil((o) => { o.match.units[1].id = o.match.units[0].id; }), spoil((o) => { o.match.buildings = []; }), spoil((o) => { o.match.sides.pop(); }), spoil((o) => { o.match.sides[0].team = 5; }), spoil((o) => { delete o.match.teams; }), spoil((o) => { o.match.teams[0].seen.pop(); }), spoil((o) => { o.match.sides[1].who = 'constructor'; }), spoil((o) => { o.match.sides[0].stock.salt = -1; }), spoil((o) => { o.match.trees = { '-5': 3 }; })]) assert.equal(readSave(bad), null);
});
test('первая версия сохранения: победы и настройки остаются, матч уходит', () => { const s = readSave(JSON.stringify({ v: 1, match: { raid: {} }, won: 3, lost: 1, set: { sound: 4, edge: false, seen: true } })); assert.deepEqual(s, { ...fresh(), won: 3, lost: 1, set: { sound: 4, edge: false, seen: true } }); });
const muster = (m, s, side, list) => list.map((kind) => m.world.muster(s.buildings[side], kind, UNITS[kind].squad).id);
test('штаб берут тараном, матч кончается победой команды', () => {
  const { s, m } = start(), ids = muster(m, s, 0, ['swordsman', 'swordsman', 'swordsman', 'swordsman', 'archer', 'archer', 'ram', 'ram']), keep = s.buildings[1]; assert.equal(m.command(0, { t: 'attack', squads: ids, building: keep.id }).why, 'noTarget', 'невидимое не атакуют');
  m.command(0, { t: 'assault', squads: ids, x: keep.x + 1, y: keep.y + 7 }); run(m, 1400); assert.ok(m.command(0, { t: 'attack', squads: ids, building: keep.id }).ok); run(m, 3000); assert.equal(s.over?.winner, 0); assert.ok(s.sides[1].out); assert.ok(!s.units.some((u) => u.side === 1));
});
test('союзники побеждают вместе, выбывший один не кончает матч', () => { const slots = [0, 0, 1, 2].map((team) => ({ who: null, team })), { s, m } = start(undefined, 'oasis', slots); m.step(); m.building(s.buildings[2].id).hp = 0; run(m, 2); assert.equal(s.over, null); assert.ok(s.sides[2].out); s.buildings.find((b) => b.side === 3 && b.kind === 'keep').hp = 0; run(m, 2); assert.equal(s.over?.winner, 0); });
test('камень без тарана почти не поддаётся, через свои ворота проходят, чужие закрыты', () => {
  const { s, m } = start(); s.sides[0].stock = { ...s.sides[0].stock, wood: 200, stone: 200 }; const [x, y] = spot(m, 'gatex', 20, 40); assert.ok(m.command(0, { t: 'build', kind: 'gatex', cells: [[x, y]] }).ok); const c = y * m.grid.n + x; assert.equal(m.view(0).grid.block[c], 0); assert.notEqual(m.view(1).grid.block[c], 0);
  const hit = (breaker) => { const b = s.buildings.at(-1); b.hp = 500; m.world.hurt(b, 50, 1, { breaker }); return 500 - b.hp; }; assert.ok(hit(true) > hit(false) * 3);
});
/** Ближайшая к штабу поляна: на reach клеток вокруг нет ни домов, ни скал. Деревья на ней убираются. */
function meadow(m, reach) {
  const { n, block } = m.grid, home = m.world.keep(0), around = (x, y) => { const cells = []; for (let j = -reach; j <= reach + 1; j++) for (let i = -reach; i <= reach + 1; i++) cells.push((y + j) * n + x + i); return cells; };
  let best = null, low = Infinity;
  for (let y = reach; y < n - reach - 1; y++) for (let x = reach; x < n - reach - 1; x++) { const d = (x - home.x) ** 2 + (y - home.y) ** 2; if (d < low && !around(x, y).some((c) => block[c] === 1 || block[c] === 3)) { low = d; best = [x, y]; } }
  for (const c of around(...best)) if (block[c]) setBlock(m.grid, c, 0);
  m.grid.version++; return best;
}
for (const [kind, turned] of [['gatex', false], ['gatey', true]]) test(`${kind}: свои проходят только через проём, сквозь кладку никто`, () => {
  const { s, m } = start(); s.sides[0].stock = { ...s.sides[0].stock, wood: 200, stone: 200 }; const n = m.grid.n, [x, y] = meadow(m, 5); s.teams[0].seen.fill(-1);
  assert.ok(m.command(0, { t: 'build', kind, cells: [[x, y]] }).ok); m.world.construct(s.buildings.at(-1), 1e5);
  const inside = (u) => Math.floor(u.x) >= x && Math.floor(u.x) < x + 2 && Math.floor(u.y) >= y && Math.floor(u.y) < y + 2, ids = muster(m, s, 0, ['spearman', 'spearman']); let through = 0;
  // Вдоль проёма, поперёк и наискосок, туда и обратно
  for (const [tx, ty] of [[-3, 1], [5, 1], [-3, 1], [1, -3], [1, 5], [1, -3], [-2, -2], [4, 4]]) {
    m.command(0, { t: 'move', squads: ids, x: x + tx, y: y + ty });
    for (let i = 0; i < 500; i++) {
      const before = s.units.map((u) => [u.id, Math.floor(u.x), Math.floor(u.y), inside(u)]); m.step();
      for (const [id, ox, oy, was] of before) { const u = s.units.find((o) => o.id === id); if (!u || inside(u) === was) continue; through++; const cx = Math.floor(u.x), cy = Math.floor(u.y), row = (v, from) => v >= from && v < from + 2;
        // По обе стороны порога боец стоит напротив проёма
        assert.ok(turned ? row(ox, x) && row(cx, x) && cy !== oy : row(oy, y) && row(cy, y) && cx !== ox, `${kind}: вошли сбоку, шаг ${ox},${oy} → ${u.x},${u.y}, ворота ${x},${y}`); }
    }
    const men = ids.flatMap((id) => m.members(id)); assert.ok(men.every((u) => Math.hypot(u.x - x - tx, u.y - y - ty) < 6), `${kind}: отряд не дошёл до ${tx}, ${ty}`);
  }
  assert.ok(through > 8, `прошли всего ${through}`); assert.equal(m.grid.gate[y * n + x], turned ? 2 : 1);
});
test('туман: чужое не видно, увиденная постройка запоминается, на неразведанном не строят', () => {
  const { s, m } = start(), foe = s.buildings[1], v = m.view(0); assert.ok(!v.now[foe.y * 64 + foe.x]); assert.equal(v.memory.known.length, 0); assert.equal(m.place('house', foe.x, foe.y + 8, 0), 'unseen');
  const u = s.units.find((o) => o.side === 0 && o.squad); Object.assign(u, { x: foe.x + 1, y: foe.y + 6 }); run(m, 6); assert.equal(v.memory.known[0]?.id, foe.id); s.units.splice(s.units.indexOf(u), 1); run(m, 12); assert.equal(v.memory.known.length, 1); assert.ok(!v.now[foe.y * 64 + foe.x]);
});
test('в песках ничего не растёт, на склоне не строят', () => { const { s, m } = start(undefined, 'oasis', [0, 1].map((team) => ({ who: null, team }))), { n, land, high, block } = m.grid; s.teams[0].seen.fill(-1); let sand = 0, slope = 0; for (let y = 1; y < n - 3; y++) for (let x = 1; x < n - 3; x++) { const why = m.place('farm', x, y, 0), c = y * n + x, cells = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => c + j * n + i)); if (why) { if (why === 'noSoil') sand++; if (why === 'slope') slope++; continue; } assert.ok(cells.every((k) => land[k] !== 2 && high[k] === high[c] && !block[k])); } assert.ok(sand > 500 && slope > 100); });
test('приказы: патруль ходит туда и обратно, охрана держится своих, отступление ведёт к штабу', () => {
  const { s, m } = start(), [q] = army(s), at = () => m.world.middle(m.members(q)), k = MAPS.ford.starts[0]; assert.ok(m.command(0, { t: 'patrol', squads: [q], x: 20, y: 52 }).ok); const legs = new Set(); for (let i = 0; i < 1500; i++) { m.step(); legs.add(m.squad(q).order.leg); } assert.equal(legs.size, 2);
  const [other] = muster(m, s, 0, ['archer']); assert.ok(m.command(0, { t: 'guard', squads: [q], squad: other }).ok); m.command(0, { t: 'move', squads: [other], x: 8, y: 55 }); run(m, 700); const [x, y] = at(), [ox, oy] = m.world.middle(m.members(other)); assert.ok((x - ox) ** 2 + (y - oy) ** 2 < 16);
  assert.ok(m.command(0, { t: 'retreat', squads: [q] }).ok); run(m, 700); const [rx, ry] = at(); assert.ok(Math.hypot(rx - k.x - 2, ry - k.y - 6) < 4); assert.equal(m.command(0, { t: 'guard', squads: [q], squad: q }).ok, false);
});
test('без снабжения отряд устаёт, у штаба отдыхает', () => { const { s, m } = start(), [q] = army(s), squad = m.squad(q); s.sides[0].stock.veg = 2000; m.command(0, { t: 'move', squads: [q], x: 30, y: 60 }); squad.food = 0; m.step(); for (const u of m.members(q)) Object.assign(u, { x: u.x + 34, y: 60, gx: u.x + 34, gy: 60 }); run(m, 600); assert.ok(squad.grit < 100 - 20); const low = squad.grit; m.command(0, { t: 'retreat', squads: [q] }); run(m, 1600); assert.ok(squad.grit > low); assert.ok(squad.food > 0 && squad.food <= SUPPLY.carried); });
test('починка стоит запасов и возвращает прочность', () => { const { s, m } = start(); s.sides[0].stock.wood = 200; build(m, 'house', 8, 50); run(m, 700); const b = s.buildings.find((o) => o.kind === 'house'); assert.ok(b.done); assert.equal(m.command(0, { t: 'mend', building: b.id }).ok, false); b.hp = 50; const had = s.sides[0].stock.wood; assert.ok(m.command(0, { t: 'mend', building: b.id }).ok); assert.ok(s.sides[0].stock.wood < had); run(m, 900); assert.equal(b.hp, BUILDINGS.house.hp); assert.equal(b.mend, false); });
test('480 бойцов считаются быстрее, чем идёт время', () => { const { s, m } = start(); for (let i = 0; i < 40; i++) for (const b of s.buildings.slice(0, 2)) m.world.muster(b, i % 2 ? 'archer' : 'spearman', 6); m.command(0, { t: 'attack', squads: army(s), building: 2 }); const t = performance.now(); run(m, 400); const ms = (performance.now() - t) / 400; assert.ok(ms < 25, `${ms.toFixed(1)} мс на шаг`); console.log(`бойцов ${s.units.length}, ${ms.toFixed(2)} мс на шаг`); });

test('ворота смотрят проёмом поперёк стены', () => {
  const at = (...cells) => (x, y) => cells.some(([i, j]) => i === x && j === y), rowX = [3, 4, 5, 6, 7, 8].map((i) => [i, 5]), rowY = rowX.map(([i, j]) => [j, i]);
  assert.equal(gateAxis(at(...rowX), 5, 5), 'y'); assert.equal(gateAxis(at(...rowX), 5, 4), 'y'); assert.equal(gateAxis(at(...rowY), 5, 5), 'x');
  assert.equal(gateAxis(at([4, 5]), 5, 5), 'y', 'конец стены'); assert.equal(gateAxis(at([5, 5], [6, 5]), 5, 5), 'y', 'короткая стена целиком под воротами');
  assert.equal(gateAxis(at(), 5, 5), null); assert.equal(gateAxis(at([4, 5], [5, 7]), 5, 5), null, 'угол');
});
test('стройка сама поворачивает ворота к стене, рука сильнее', () => {
  const { s, m } = start(); s.sides[0].stock = { ...s.sides[0].stock, wood: 300, stone: 300 }; const [x, y] = meadow(m, 5); s.teams[0].seen.fill(-1);
  assert.ok(m.command(0, { t: 'build', kind: 'wall', cells: [-4, -3, -2, -1, 0, 1, 2, 3].map((i) => [x + i, y]) }).ok);
  const me = createSession(m, { world: () => [x + 1, y + 1] }, {}, () => {}), kind = () => me.plan.kind;
  me.startPlan('gatex', 0, 0); assert.equal(kind(), 'gatey'); assert.equal(me.plan.cells[0].why, null);
  me.turn(); assert.equal(kind(), 'gatex'); me.refresh(); assert.equal(kind(), 'gatex', 'повёрнутое рукой не сбивается');
  me.aim(x, y + 4); me.aim(x, y); assert.equal(kind(), 'gatex', 'и когда вернулись к стене');
  me.cancel(); me.startPlan('gatex', 0, 0); assert.equal(kind(), 'gatey');
  assert.ok(me.commit()); assert.equal(s.buildings.at(-1).kind, 'gatey');
});
