// Фигуры: объёмные тела из частей листа. Герои шагают без скольжения, шаг звучит вовремя, стоящие построены целиком и на полу.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, bones, calm, FOOT, MEN, PACE } from '../js/rig.js';
import { BODIES, pack, PAGES, pageOf, SIZES, STILL, WHERE } from '../js/sprites.js';
import { PARTS } from '../js/art/index.js';
import { flesh } from '../js/flesh.js';
import { FOLK, still } from '../js/folk.js';
import { clay, EACH } from '../js/solid.js';
import { sprites } from '../js/scene.js';
import { heading, turn } from '../js/math.js';
import { createWorld, mapOf } from '../js/sim.js';
import { LEVELS } from '../js/levels/index.js';

const DT = 1 / 60;
/** Кукла после нескольких секунд движения: v — метров в секунду вперёд. */
function moving(kind, v, o = {}, seconds = 2) { const q = calm(kind); let steps = 0; for (let i = 0; i < seconds * 60; i++) if (advance(q, o, DT, 0, -v * DT, 0, 0)) steps++; return { q, steps }; }
const STATES = [[0, {}], [2.4, {}], [4.4, { run: 1 }], [1, { low: 1 }], [0, { low: 1 }], [2.4, { li: 1, pi: 0.5 }], [0, { call: 1 }]];
/** Части листа без рисунка: края — овал внутри рамки. Холста в тестах нет, а тело строится по этим краям. */
const cellsOf = (kind, view) => Object.fromEntries(PARTS[kind](view).map((p) => { const [x0, y0, x1, y1] = p.box, oval = (a, b) => Array.from({ length: 72 }, (_, i) => { const k = 0.6 + 0.4 * Math.sqrt(1 - ((i + 0.5) / 36 - 1) ** 2), c = (a + b) / 2, h = (b - a) / 2 * k; return [c - h, c + h]; }); return [p.id, { box: p.box, uv: [0, 0, 1, 1], rows: oval(x0, x1), cols: oval(y0, y1) }]; }));
const CELLS = new Map(), page = (kind, view) => { const k = kind + view; if (!CELLS.has(k)) CELLS.set(k, cellsOf(kind, view)); return CELLS.get(k); };
/** Герой в глине. Если тело просит часть, которой на листе нет, — ошибка с её именем. */
const dress = (q) => { const who = MEN[q.kind].as || q.kind, strict = (C, v) => new Proxy(C, { get(t, id) { assert.ok(id in t, `${who}, сторона ${v}: нет части ${String(id)}`); return t[id]; } }), M = clay(48000); flesh(M, q, { cells: [0, 1, 2].map((v) => strict(page(who, v), v)), layers: [0, 1, 2], coat: q.coat ? { cells: page(...WHERE.coat), layer: 3 } : null }); return M; };
/** Проверяет глину: числа обычные, нормали единичные, треугольники на своих вершинах. Возвращает низ, верх и размах. */
function solid(M, name) {
  assert.ok(M.v > 0 && M.i > 0 && M.i % 3 === 0 && M.v <= M.V.length && M.i <= M.I.length, name); let low = 9, high = -9, wide = 0; for (let o = 0; o < M.v; o += EACH) { for (let k = 0; k < EACH; k++) assert.ok(Number.isFinite(M.V[o + k]), `${name}: не число`); const l = Math.hypot(M.V[o + 3], M.V[o + 4], M.V[o + 5]); assert.ok(Math.abs(l - 1) < 0.02, `${name}: нормаль ${l}`); low = Math.min(low, M.V[o + 1]); high = Math.max(high, M.V[o + 1]); wide = Math.max(wide, Math.hypot(M.V[o], M.V[o + 2])); }
  const n = M.v / EACH; for (let k = 0; k < M.i; k++) assert.ok(M.I[k] < n, `${name}: треугольник мимо`); return { low, high, wide, n };
}

test('герой целиком из своих частей: в любой позе числа обычные, ноги не в полу, рост настоящий', () => {
  for (const kind of Object.keys(MEN)) for (const [v, o] of STATES) { const { q } = moving(kind, v, o, 1.3); if (o.call) q.call = 0.5; const { low, high, wide, n } = solid(dress(q), kind), k = MEN[kind].unit / (2 / 640); assert.ok(low > -0.09, `${kind}: ниже пола на ${-low}`); assert.ok(high > (o.low ? 1 : 1.4) * k && high < 2.7 * k, `${kind}: рост ${high}`); assert.ok(wide < 1.3, `${kind}: размах ${wide}`); assert.ok(n < 9000, `${kind}: вершин ${n}, четверо друзей и двое из истории не поместятся`); }
  const g = calm('girl'), bare = solid(dress(g), 'girl').n; g.coat = true; assert.ok(solid(dress(g), 'girl в куртке').n > bare);
});
test('прохожие, стулья, камера и телефон строятся целиком и стоят на полу', () => {
  for (const kind of Object.keys(FOLK)) { if (kind === 'coat') continue; const { low, high, wide } = solid(still(kind, page(...FOLK[kind]), 5), kind); assert.ok(low > -0.04 && low < 0.05, `${kind}: низ ${low}`); assert.ok(high > 0.5 && high < 3.2 && wide < 1.2, `${kind}: верх ${high}, размах ${wide}`);
    const near = still(kind, page(...FOLK[kind]), 5), far = still(kind, page(...FOLK[kind]), 5, true), R = solid(far, `${kind} вдали`); assert.ok(far.i < near.i * 0.42 && Math.abs(R.high - high) < 0.06 && Math.abs(R.wide - wide) < 0.08, `${kind} вдали: граней ${far.i / 3} из ${near.i / 3}, верх ${R.high} вместо ${high}, размах ${R.wide} вместо ${wide}`); }
});
test('каждая вещь лежит на своём листе', () => { for (const [t, [kind, view]] of Object.entries(WHERE)) { assert.ok(pageOf(kind, view) >= 0 && SIZES[t] > 0, t); if (!FOLK[t]) assert.ok(page(kind, view)[STILL[t].strips[0].cell], t); } });
// на листах вещей лежат деревья: они большие, и вплотную на них не смотрят
test('листы помещаются в свой размер на компьютере и на телефоне, части не накладываются', () => {
  for (const [i, [kind, view]] of PAGES.entries()) { assert.equal(pageOf(kind, view), i); for (const [size, least] of BODIES.includes(kind) ? [[1024, 1.5], [768, 1.1]] : kind === 'gear' ? [[1024, 1.15], [768, 0.85]] : [[1024, 1.35], [768, 0.98]]) { const { k, places: L } = pack(PARTS[kind](view), size); assert.ok(k >= least, `${kind} ${view}: чёткость ${k.toFixed(2)}`); L.forEach((a, n) => { assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= size && a.y + a.h <= size, a.p.id); for (const b of L.slice(n + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.p.id} и ${b.p.id}`); }); } }
});
test('прохожие не показывают лица, откуда ни подойди, а место, где они стоят, не меняется', () => {
  const lv = LEVELS.findIndex((L) => L.id === 'road'), w = createWorld(lv, 7, [{ id: 1, hero: 'aurora' }]), m = mapOf(lv, 7), men = m.props.filter((p) => /^(back|pion)/.test(p.kind)); assert.ok(men.length > 3);
  for (const p of men) for (let k = 0; k < 40; k++) { const b = k * 0.31, cam = { x: p.x + Math.sin(b) * (0.7 + k % 5), z: p.z - Math.cos(b) * (0.7 + k % 5) }, f = sprites(w, m, cam, (i, q) => q, 0, 0, 40).find((s) => s.solid === p.kind && Math.hypot(s.x - p.x, s.z - p.z) < 0.01); assert.ok(f && Math.abs(turn(f.a, heading(cam.x - p.x, cam.z - p.z))) > 2, p.kind); }
});
test('шаг звучит, когда нога касается пола: два раза за полный шаг', () => {
  for (const [kind, v, o, pace] of [['richard', 2.4, {}, PACE.walk], ['aurora', 4.4, { run: 1 }, PACE.run]]) { const { steps } = moving(kind, v, o, 10), want = v * 10 / pace * 2; assert.ok(Math.abs(steps - want) <= 3, `${kind}: ${steps} вместо ${want.toFixed(1)}`); }
  assert.equal(moving('rachel', 0, {}, 5).steps, 0);
});
test('нога на полу не скользит: стоит на месте, пока тело проходит над ней', () => {
  for (const kind of ['aurora', 'richard', 'rachel']) { const { q } = moving(kind, 2.2, {}, 3), u = MEN[kind].unit; let slid = 0, n = 0, last = null, x = 0; for (let i = 0; i < 240; i++) { advance(q, {}, DT, 0, -2.2 * DT, 0, 0); x += 2.2 * DT; const f = bones(q).legs.map((g) => g.ankle).filter((p) => p[2] < FOOT + 3).map((p) => p[0] * u + x); if (last !== null && f.length === 1) { slid += Math.min(...last.map((l) => Math.abs(l - f[0]))); n++; } last = f.length ? f : null; } assert.ok(n > 30 && slid / n < 2.2 * DT * 0.45, `${kind}: ${(slid / n / DT).toFixed(2)} м/с`); }
});
