// Фигуры: плоские, собраны из частей листа, шагают без скольжения, шаг звучит вовремя.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, calm, figure, GROUND, MEN, PACE, POINT, skin } from '../js/rig.js';
import { BODIES, pack, PAGES, pageOf, SIZES, STILL, THINGS } from '../js/sprites.js';
import { PARTS } from '../js/art/index.js';

const DT = 1 / 60, SIDES = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
/** Кукла после нескольких секунд движения: v — метров в секунду вперёд. */
function moving(kind, v, o = {}, seconds = 2) { const q = calm(kind); let steps = 0; for (let i = 0; i < seconds * 60; i++) if (advance(q, o, DT, 0, -v * DT, 0, 0)) steps++; return { q, steps }; }
const STATES = [[0, {}], [2.4, {}], [4.4, { run: 1 }], [1, { low: 1 }], [0, { low: 1 }], [2.4, { li: 1, pi: 0.5 }], [0, { st: 'heard' }], [3.6, { st: 'go' }], [0, { call: 1 }]];
/** Состояния, какие у него бывают: фонарик, присед и зов — у героев, слух и погоня — у жильца. */
const statesOf = (kind) => STATES.filter(([, o]) => (kind === 'tenant' ? !o.li && !o.low && !o.call && !o.run : !o.st));
const cellsOf = (kind, view) => Object.fromEntries(PARTS[kind](view).map((p) => [p.id, { box: p.box, uv: [0, 0, 1, 1] }]));

test('каждая часть фигуры нарисована на листе своей стороны', () => {
  for (const kind of BODIES) for (const [v, o] of statesOf(kind)) { const { q } = moving(kind, v, o, 1); if (o.call) q.call = 0.5; for (const r of SIDES) { const F = figure(q, r), cells = cellsOf(kind, F.view); assert.ok(F.strips.length > 6); for (const s of F.strips) assert.ok(cells[s.cell], `${kind}, сторона ${F.view}: нет части ${s.cell}`); } }
  for (const t of THINGS) assert.ok(cellsOf('things', 0)[STILL[t].strips[0].cell] && SIZES[t] > 0, t);
});
test('листы помещаются в свой размер на компьютере и на телефоне, части не накладываются', () => {
  for (const [i, [kind, view]] of PAGES.entries()) { assert.equal(pageOf(kind, view), i); for (const [size, least] of [[1024, 1.5], [768, 1.1]]) { const { k, places: L } = pack(PARTS[kind](view), size); assert.ok(k >= least, `${kind} ${view}: чёткость ${k.toFixed(2)}`); L.forEach((a, n) => { assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= size && a.y + a.h <= size, a.p.id); for (const b of L.slice(n + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.p.id} и ${b.p.id}`); }); } }
});
test('фигура плоская: внутри одной стороны от угла не меняется, сторон ровно три', () => {
  for (const kind of BODIES) { const { q } = moving(kind, 2.4), seen = new Set(), shape = (r) => { q.view = -1; const F = figure(q, r); seen.add(F.view); return JSON.stringify(F.strips); }; assert.equal(shape(0), shape(0.6)); assert.equal(shape(0), shape(-0.6)); assert.equal(shape(1.2), shape(1.9)); assert.equal(shape(2.8), shape(-2.8)); assert.notEqual(shape(1.5), shape(-1.5)); assert.deepEqual([...seen].sort(), [0, 1, 2]); }
});
test('все точки — обычные числа, ноги не уходят в пол, рост похож на настоящий', () => {
  const V = new Float32Array(9000 * POINT), I = new Uint16Array(30000);
  for (const kind of BODIES) for (const [v, o] of statesOf(kind)) for (const r of SIDES) { const { q } = moving(kind, v, o, 1.3), F = figure(q, r), [nv, ni] = skin(F.strips, cellsOf(kind, F.view), MEN[kind].unit, V, I); assert.ok(nv > 0 && ni % 3 === 0); let low = 9, high = -9; for (let k = 0; k < nv; k++) assert.ok(Number.isFinite(V[k]), kind); for (let k = 1; k < nv; k += POINT) { low = Math.min(low, V[k]); high = Math.max(high, V[k]); } assert.ok(low > -0.09, `${kind}, сторона ${F.view}: ниже пола на ${-low}`); assert.ok(high > (o.low && kind !== 'tenant' ? 1 : 1.5) && high < 2.7, `${kind}: рост ${high}`); for (let k = 0; k < ni; k++) assert.ok(I[k] < nv / POINT); }
});
test('шаг звучит, когда нога касается пола: два раза за полный шаг', () => {
  for (const [kind, v, o, pace] of [['richard', 2.4, {}, PACE.walk], ['aurora', 4.4, { run: 1 }, PACE.run], ['tenant', 1.5, { st: 'roam' }, PACE.beast]]) { const { steps } = moving(kind, v, o, 10), want = v * 10 / pace * 2; assert.ok(Math.abs(steps - want) <= 3, `${kind}: ${steps} вместо ${want.toFixed(1)}`); }
  assert.equal(moving('rachel', 0, {}, 5).steps, 0);
});
test('нога на полу не скользит: стоит на месте, пока тело проходит над ней', () => {
  for (const kind of ['aurora', 'richard', 'rachel']) { const { q } = moving(kind, 2.2, {}, 3), u = MEN[kind].unit; let slid = 0, n = 0, last = null, x = 0; for (let i = 0; i < 240; i++) { advance(q, {}, DT, 0, -2.2 * DT, 0, 0); x += 2.2 * DT; const f = figure(q, Math.PI / 2).strips.filter((s) => s.cell === 'foot').map((s) => s.pts[0]).filter((p) => GROUND - p[1] < 27).map((p) => p[0] * u + x); if (last !== null && f.length === 1) { const d = Math.min(...last.map((l) => Math.abs(l - f[0]))); slid += d; n++; } last = f.length ? f : null; } assert.ok(n > 30 && slid / n < 2.2 * DT * 0.45, `${kind}: ${(slid / n / DT).toFixed(2)} м/с`); }
});
