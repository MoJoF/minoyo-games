// Игра по сети без сервера: хозяин и гость в одном процессе, между ними — задержка
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, isPlayer } from '../js/sim.js';
import { createHost, createGuest, pack, unpack, snapshot } from '../js/coop.js';
import { botInput } from '../js/bot.js';

const at = (w, i) => w.ents.find((e) => e.player === i);
/** lag — задержка в одну сторону, в шагах. */
function play(mode, lag, steps, eachStep = () => {}) {
  const hw = newWorld(9, ['yaomi', 'luna'], mode), gw = JSON.parse(JSON.stringify(hw)), host = createHost(), guest = createGuest(1), up = [], down = [], r = { gap: 0, n: 0, big: 0, evH: [], evG: [], far: 0 };
  for (let i = 0; i < steps && !hw.over; i++) {
    while (up.length && up[0][0] <= i) host.receive(1, JSON.parse(up.shift()[1]));
    while (down.length && down[0][0] <= i) { const s = down.shift()[1]; r.big = Math.max(r.big, s.length); const own = at(gw, 1), x = own.x, z = own.z, d = gw.depth; r.evG.push(...guest.apply(gw, JSON.parse(s))); if (d === gw.depth) { const q = Math.hypot(own.x - x, own.z - z); r.gap += q; r.n++; if (q > 0.5) r.far++; } }
    const my = [0, unpack(pack(botInput(hw, at(hw, 0))))]; r.evH.push(...host.step(hw, my)); const m = host.snap(hw, my); if (m) down.push([i + lag, JSON.stringify(m)]);
    if (at(gw, 1)) r.evG.push(...guest.step(gw, botInput(gw, at(gw, 1)), (d) => up.push([i + lag, JSON.stringify(d)])));
    for (const w of [hw, gw]) for (const e of w.ents) if (isPlayer(e)) e.hp = e.maxHp;
    eachStep(i, hw, gw);
  }
  return { hw, gw, ...r };
}
test('команда переживает упаковку, чужие числа не ломают мир', () => {
  const c = unpack(pack({ mx: 0.6, mz: -0.8, aim: 1.234, run: true, block: false, atk: true, dodge: false, skill: false, ult: true, next: false, skip: false, pick: 2 }));
  assert.deepEqual([c.mx, c.mz, c.aim, c.run, c.atk, c.ult, c.block, c.pick], [0.6, -0.8, 1.234, true, true, true, false, 2]);
  for (const bad of [null, 'x', [1e9, NaN, 'q', {}, 99], [null, undefined]]) { const b = unpack(bad); assert.ok(Math.hypot(b.mx, b.mz) <= 1.0001 && b.pick <= 6); }
  const h = createHost(); for (const d of [{}, { s: 1 }, { s: 'a', c: [] }, { s: 1, c: 'zz' }, { s: 1, c: [null, 5, {}] }]) h.receive(1, d); const w = newWorld(1, ['yaomi', 'luna']); for (let i = 0; i < 10; i++) h.step(w, [0, unpack([])]);
});
test('гость с задержкой 130 мс видит тот же бой, свою героиню почти не дёргает', () => {
  const r = play('waves', 4, 60 * 40); assert.ok(r.n > 400); assert.ok(r.gap / r.n < 0.06, `средний сдвиг ${r.gap / r.n}`); assert.ok(r.far / r.n < 0.03, `рывков ${r.far} из ${r.n}`); assert.ok(r.big < 60000, `снимок ${r.big} байт`);
  assert.ok(r.hw.kills > 5); assert.ok(Math.abs(r.hw.wave - r.gw.wave) <= 1);
  const own = (ev, i, t) => ev.filter((e) => e.type === t && e.by === i).length, a = own(r.evH, 0, 'hit'), b = own(r.evG, 0, 'hit'); assert.ok(Math.abs(a - b) <= Math.max(2, a * 0.05), `чужие удары у гостя: ${b} из ${a}`);
  const c = own(r.evH, 1, 'hit'), d = own(r.evG, 1, 'hit'); assert.ok(Math.abs(c - d) <= Math.max(4, c * 0.25), `свои удары: ${d} у себя, ${c} у хозяина`);
});
test('забег по сети: разговоры, дары и комнаты совпадают', () => { const r = play('run', 5, 60 * 150); assert.ok(r.hw.depth >= 3, `глубина ${r.hw.depth}`); assert.ok(Math.abs(r.hw.depth - r.gw.depth) <= 1); assert.ok(r.big < 60000); });
test('хозяин ушёл — гость ведёт бой дальше со своей копии', () => {
  const { gw } = play('waves', 4, 60 * 15), host = createHost(), w = JSON.parse(snapshot(gw)); w.events = []; w.ents = w.ents.filter((e) => e.player !== 0); const k = w.kills;
  for (let i = 0; i < 60 * 40 && !w.over; i++) { host.step(w, [1, botInput(w, at(w, 1))]); at(w, 1).hp = 80; } assert.ok(w.kills > k);
});
