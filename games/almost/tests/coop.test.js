// Сеть: хозяин и гости видят одно и то же, свои шаги гостя не ждут сети, хозяин может смениться.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cast, hear, pack, roll, SNAP, TELL, tell, unpack } from '../js/coop.js';
import { act, createWorld, DT, mapOf, step, target, walk } from '../js/sim.js';
import { createBot } from './bot.js';

const wire = (d) => JSON.parse(JSON.stringify(d));
/** Комната: у каждого своя копия мира, письма идут с задержкой lag шагов. */
function room(n, seed, lag = 6) {
  const w = createWorld(0, seed, ['aurora', 'richard', 'rachel'].slice(0, n).map((hero, i) => ({ id: i + 1, hero }))), m = mapOf(0, seed), S = { w, m, host: 1, t: 0, post: [], bots: [1, 2, 3].map((i) => createBot(i)), views: { 1: w }, out: [], sizes: [], still: false };
  const first = wire(pack(w, [])); for (let i = 2; i <= n; i++) S.views[i] = unpack(null, wire(first), i);
  S.step = () => {
    S.t++; for (const q of S.post.filter((q) => q.at <= S.t)) q.go(); S.post = S.post.filter((q) => q.at > S.t); const H = S.views[S.host];
    for (const [id, v] of Object.entries(S.views)) { const me = +id, p = v.pl.find((q) => q.id === me); if (!p) continue; let used = null; const c = S.still ? { mx: 0, mz: 0, a: p.a, pi: 0, run: 0, low: 0, li: 0 } : S.bots[me - 1](v, m, p); if (v !== H) { const t = target(v, m, p); if (S.t % 20 === 0 && t && t.kind !== 'door') used = t; } walk(v, m, p, c);
      if (v !== H) { v.t += DT; for (const d of v.dr) d.k = Math.max(0, Math.min(1, d.k + (d.o ? DT : -DT) * 2.6)); if (S.t % TELL === 0) { const d = wire(tell(p)); S.post.push({ at: S.t + lag, go: () => hear(S.views[S.host], m, me, d) }); } if (used) { const d = wire({ k: 'use', t: used }); S.post.push({ at: S.t + lag, go: () => hear(S.views[S.host], m, me, d) }); } } }
    step(H, m); S.out.push(...H.ev); H.ev = []; if (S.t % SNAP === 0) { const s = JSON.stringify(pack(H, S.out)); S.out = []; S.sizes.push(s.length); for (const id of Object.keys(S.views)) if (+id !== S.host) S.post.push({ at: S.t + lag, go: () => { if (S.views[id]) S.views[id] = unpack(S.views[id], JSON.parse(s), +id); } }); }
  }; return S;
}
test('трое играют по сети с задержкой и проходят уровень; снимок небольшой', () => {
  const S = room(3, 93); let n = 0; while (!S.w.done && n++ < 60 * 60 * 12) S.step(); assert.ok(S.w.done, 'дошли'); assert.ok(Math.max(...S.sizes) < 8000, `снимок до ${Math.max(...S.sizes)} знаков`); console.log('снимок в среднем', Math.round(S.sizes.reduce((a, b) => a + b) / S.sizes.length), 'знаков, минут', (n / 3600).toFixed(1));
  for (let i = 0; i < 40; i++) S.step(); for (const i of [2, 3]) { assert.deepEqual(S.views[i].it.map((q) => [q.by, q.on]), S.w.it.map((q) => [q.by, q.on])); assert.equal(S.views[i].task.power, 1); }
});
test('гость и хозяин одинаково знают, кто где стоит', () => { const S = room(3, 31); for (let i = 0; i < 900; i++) S.step(); S.still = true; for (let i = 0; i < 60; i++) S.step(); for (const i of [2, 3]) for (const p of S.views[i].pl) { const q = S.w.pl.find((x) => x.id === p.id); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.02, `${i} видит ${p.id} на ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)} м в стороне`); } });
test('свои шаги гостя снимок не дёргает, а перенос принимает', () => {
  const w = createWorld(0, 31, [{ id: 1, hero: 'aurora' }, { id: 2, hero: 'richard' }]), m = mapOf(0, 31); let v = unpack(null, wire(pack(w, [])), 2); const p = v.pl[1], x = p.x + 0.4; p.x = x; v = unpack(v, wire(pack(w, [])), 2); assert.equal(v.pl[1].x, x);
  const late = wire(tell(v.pl[1])); w.pl[1].tp++; [w.pl[1].x, w.pl[1].z] = m.spots.exit.out; hear(w, m, 2, late); assert.notEqual(w.pl[1].x, late.x, 'письмо со старого места не принято'); v = unpack(v, wire(pack(w, [])), 2); assert.ok(Math.abs(v.pl[1].x - w.pl[1].x) < 0.01);
});
test('хозяин ушёл: следующий продолжает с того же места', () => {
  const S = room(3, 62); for (let i = 0; i < 1500; i++) S.step(); delete S.views[1]; S.host = 2; const w = S.views[2]; const news = roll(w, [{ id: 2 }, { id: 3 }], { 2: 'richard', 3: 'rachel' }); assert.deepEqual(news, [['left', 'aurora']]); assert.equal(w.pl.length, 2); assert.ok(w.it.every((i) => i.by !== 1)); S.post = []; let n = 0; while (!w.done && n++ < 60 * 60 * 12) S.step(); assert.ok(w.done, 'дошли без прежнего хозяина');
});
test('чужие письма не ломают мир', () => { const w = createWorld(0, 31, [{ id: 1, hero: 'aurora' }, { id: 2, hero: 'richard' }]), m = mapOf(0, 31), was = JSON.stringify(w.pl); for (const d of [null, {}, { k: 'p' }, { k: 'p', tp: w.pl[1].tp, x: 'a', z: NaN, a: 0, mv: 1 }, { k: 'use' }, { k: 'use', t: { kind: 'item', id: 'x' } }, { k: 'use', t: { kind: 'door', id: 999 } }, { k: 'use', t: { kind: '__proto__', id: 0 } }, { k: 'zzz' }]) hear(w, m, 2, d); hear(w, m, 99, { k: 'call' }); assert.equal(JSON.stringify(w.pl), was); hear(w, m, 2, { k: 'p', tp: w.pl[1].tp, x: 1e9, z: -5, a: 1, pi: 9, mv: 99, f: 7 }); assert.ok(w.pl[1].x <= m.w / 2 && w.pl[1].z >= 0 && w.pl[1].mv <= 6); });
test('герои: у каждого свой, занятого не взять', () => { const P = [{ id: 5 }, { id: 7 }, { id: 9 }]; let h = cast({}, P.slice(0, 1), { 5: 'rachel' }); assert.equal(h[5], 'rachel'); h = cast(h, P, { 7: 'rachel', 9: 'aurora' }); assert.equal(h[5], 'rachel'); assert.equal(new Set(Object.values(h)).size, 3); h = cast(h, P.slice(1), {}); assert.equal(h[5], undefined); assert.equal(cast(h, P.slice(1), { 7: 'rachel' })[7], 'rachel'); });
test('кто пришёл посреди уровня, встаёт рядом; у кого пропала связь, тот не мешает', () => { const { w } = room(1, 31), m = mapOf(0, 31); const news = roll(w, [{ id: 1 }, { id: 2 }], { 1: 'aurora', 2: 'rachel' }); assert.deepEqual(news, [['came', 'rachel']]); assert.ok(Math.hypot(w.pl[0].x - w.pl[1].x, w.pl[0].z - w.pl[1].z) < 2); roll(w, [{ id: 1 }, { id: 2, away: true }], {}); assert.equal(w.pl[1].away, 1); w.open = 1; w.pl[0].x = m.spots.exit.out[0]; w.pl[0].z = m.spots.exit.out[1]; act(w, m, 1, 'use', { kind: 'exit', id: 0 }); assert.ok(w.done > 0, 'одного не держим из-за пропавшего'); });
test('друзья видят, что игрок занят своей историей, а снимок её не сбивает', () => { const w = createWorld(0, 31, [{ id: 1, hero: 'aurora' }, { id: 2, hero: 'rachel' }]), m = mapOf(0, 31), g = w.pl[1]; hear(w, m, 2, tell({ ...g, tl: 1 })); assert.equal(g.tl, 1); const seen = unpack(null, pack(w, []), 1); assert.equal(seen.pl[1].tl, 1); hear(w, m, 2, tell({ ...g, tl: 0 })); assert.equal(g.tl, 0); const own = unpack(null, pack(w, []), 2); own.pl[1].tl = 1; assert.equal(unpack(own, pack(w, []), 2).pl[1].tl, 1); });
