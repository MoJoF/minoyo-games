// Командиры: строят, нанимают, не подглядывают и одинаково продолжают матч из сохранения.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fresh, readSave } from '../js/core/saves.js';
import { createBots } from '../js/sim/bots/bots.macro.js';
import { freshBrain, readBrain } from '../js/sim/bots/brain.js';
import { createMatch, newMatch } from '../js/sim/match.macro.js';

const bots = (a, b) => [{ who: a, team: 0 }, { who: b, team: 1 }];
/** Матч с командирами; говорит, что сказано и какие приказы отданы. */
function start(s) {
  const says = [], orders = [], think = createBots();
  const m = createMatch(s, (event, data) => { if (event === 'bot:says') says.push({ ...data, tick: s.tick }); }, (w, side, hands) => think(w, side, { place: hands.place, command: (o) => { const r = hands.command(o); orders.push([w.s.tick, side, o, r.ok]); return r; } }));
  return { s, m, says, orders, think };
}
const run = (m, n) => { for (let i = 0; i < n && !m.state.over; i++) m.step(); };
const copy = (o) => JSON.parse(JSON.stringify(o));

test('каждый командир ставит хозяйство и казарму, нанимает и здоровается один раз', () => {
  const { s, m, says, orders } = start(newMatch('quarries', 3, [{ who: 'tis', team: 0 }, { who: 'brann', team: 1 }, { who: 'gorn', team: 2 }], 'normal')); run(m, 7200);
  for (let side = 0; side < 3; side++) {
    const own = s.buildings.filter((b) => b.side === side), has = (kind) => own.some((b) => b.kind === kind && b.done);
    for (const kind of ['lumber', 'garden', 'house', 'barracks']) assert.ok(has(kind), `${s.sides[side].who}: нет ${kind}`);
    assert.ok(orders.some(([, who, o, ok]) => who === side && o.t === 'hire' && ok), `${s.sides[side].who} не нанял`);
    assert.equal(says.filter((o) => o.side === side && o.key === 'hello').length, 1);
    const times = says.filter((o) => o.side === side).map((o) => o.tick); assert.ok(times.every((t, i) => !i || t - times[i - 1] >= 400), 'реплики чаще раза в 20 секунд');
  }
});

test('одни и те же матчи идут одинаково, а сохранение в середине их не меняет', () => {
  const go = (reload) => {
    let game = start(newMatch('plain', 5, bots('gorn', 'brann'))); run(game.m, 3001);
    if (reload) { const save = readSave(JSON.stringify({ ...fresh(), match: game.s })); assert.ok(save); assert.deepEqual(save.match.sides.map((o) => o.brain), copy(game.s.sides.map((o) => o.brain))); game = start(save.match); }
    run(game.m, 3000); return copy(game.s);                                     // порядок ключей после чтения другой, сравниваем по содержимому
  };
  const whole = go(false); assert.deepStrictEqual(go(false), whole); assert.deepStrictEqual(go(true), whole);
});

test('испорченная память отбрасывает сохранение, пустая читается', () => {
  const { s, m } = start(newMatch('ford', 2, bots(null, 'tis'))); run(m, 600);
  const good = JSON.stringify({ ...fresh(), match: s }), spoil = (fn) => { const o = JSON.parse(good); fn(o.match.sides[1]); return JSON.stringify(o); };
  assert.ok(readSave(good)); assert.ok(readSave(spoil((side) => { side.brain = null; })));
  for (const fn of [(a) => { a.brain = 7; }, (a) => { a.brain = []; }, (a) => { a.brain.v = 2; }, (a) => { a.brain.phase = 'fly'; }, (a) => { a.brain.wave = [-1]; }, (a) => { a.brain.fail = { constructor: 1 }; }, (a) => { a.brain.seek = { kind: 'nope', at: 0 }; }, (a) => { a.brain.want = { gold: 1 }; }, (a) => { delete a.brain.quiet; }]) assert.equal(readSave(spoil(fn)), null, String(fn));
  const limits = { id: 100, tick: 100 }; assert.deepEqual(readBrain(freshBrain(), limits), freshBrain()); assert.equal(readBrain({ ...freshBrain(), extra: 1 }, limits).extra, undefined);
});

test('командир не знает того, чего не видит его команда', () => {
  const game = start(newMatch('ford', 4, bots(null, 'brann'))); run(game.m, 4800); const base = copy(game.s);
  /** Приказы и память после десяти секунд одних только решений, без хода самого матча. */
  const decide = (change) => {
    const s = copy(base); change(s); const { m, orders, think } = start(s);
    for (let i = 0; i < 960; i += 6) { s.tick = base.tick + i; think(m.world, 1, { command: (o) => { const r = m.command(1, o); orders.push([o, r.ok]); return r; }, place: (kind, x, y) => m.place(kind, x, y, 1) }); }
    return JSON.stringify([orders, s.sides[1].brain]);
  };
  const same = decide(() => {});
  const { m } = start(copy(base)), now = m.view(1).now; assert.ok(base.units.filter((u) => u.side === 0).every((u) => !now[m.world.cellOf(u)]), 'игрок стоит в тумане');
  const hidden = decide((s) => {
    for (const u of s.units) if (u.side === 0) { u.x += 1; u.hp = 1; }
    s.sides[0].stock.coins = 9999; s.sides[0].stock.wood = 0;
    s.buildings.push({ ...copy(s.buildings.find((b) => b.side === 0)), id: s.nextId++, kind: 'tower', x: 2, y: 40, hp: 900 });
  });
  assert.equal(hidden, same);
  // А увиденного врага у своего штаба он замечает: значит, сравнение не пустое
  const keep = base.buildings.find((b) => b.side === 1 && b.kind === 'keep');
  assert.notEqual(decide((s) => { for (const u of s.units) if (u.side === 0 && u.kind === 'spearman') { u.x = keep.x - 2; u.y = keep.y + 2; } }), same);
});
