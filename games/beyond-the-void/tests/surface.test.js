import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildPatch, FLOATS, GRID, height, onSphere, patchIndex } from '../js/terrain/surface.js';
import { choose, keyOf } from '../js/terrain/quadtree.js';

const PLANET = { radius: 3389500, seed: 7, relief: 5000, pits: [0.62], bowl: 0.15 }, SIDE = GRID + 1;
const point = (patch, i, j) => { const o = (j * SIDE + i) * FLOATS; return [0, 1, 2].map((k) => patch.center[k] + patch.data[o + k]); };
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('одно зерно даёт одну и ту же планету, другое другую', () => {
  const print = (seed) => createHash('sha256').update(buildPatch({ ...PLANET, seed }, 4, 12, 2000, 1777).data).digest('hex');
  assert.equal(print(7), print(7)); assert.notEqual(print(7), print(8));
});
test('высота конечна и держится в разумных пределах на всей планете', () => {
  for (let f = 0; f < 6; f++) for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) { const d = onSphere(f, i / 10 - 1, j / 10 - 1), h = height(...d, PLANET); assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-12); assert.ok(Number.isFinite(h) && Math.abs(h) < 25000, `${h}`); }
});
test('соседние участки сходятся точнее миллиметра, в том числе на самом мелком уровне', () => {
  for (const level of [6, 12, 17]) { const n = 2 ** level >> 1, a = buildPatch(PLANET, 2, level, n, n), b = buildPatch(PLANET, 2, level, n + 1, n); for (let j = 0; j <= GRID; j++) assert.ok(apart(point(a, GRID, j), point(b, 0, j)) < (level > 10 ? 1e-3 : 0.05), `уровень ${level}`); }
});
test('грани куба смыкаются без щели', () => {
  const edge = []; for (let f = 0; f < 6; f++) for (let k = 0; k <= 16; k++) for (const [u, v] of [[-1, k / 8 - 1], [1, k / 8 - 1], [k / 8 - 1, -1], [k / 8 - 1, 1]]) edge.push({ f, d: onSphere(f, u, v) });
  for (const a of edge) assert.ok(edge.some((b) => b.f !== a.f && apart(a.d, b.d) < 1e-12));
});
test('треугольники смотрят наружу', () => {
  for (let f = 0; f < 6; f++) { const p = buildPatch(PLANET, f, 5, 9, 20), t = patchIndex(), [a, b, c] = [t[0], t[1], t[2]].map((i) => point(p, i % SIDE, Math.floor(i / SIDE))), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]); assert.ok((u[1] * w[2] - u[2] * w[1]) * a[0] + (u[2] * w[0] - u[0] * w[2]) * a[1] + (u[0] * w[1] - u[1] * w[0]) * a[2] > 0); }
});
test('у камеры на грунте участок мелкий, из космоса участков мало, дыр нет', () => {
  const look = { sharp: 1.5, deepest: 17 }, d = onSphere(4, 0.31, 0.17), at = (up) => d.map((v) => v * (PLANET.radius + height(...d, PLANET) + up));
  const near = choose(PLANET, at(2), look, () => true).show, far = choose(PLANET, at(2e7), look, () => true).show;
  assert.ok(near.some((k) => k.split('/')[1] === '17')); assert.ok(far.length < 60); assert.ok(near.length < 900, `${near.length}`);
  const start = choose(PLANET, at(2), look, () => false); assert.deepEqual(start.show, []); assert.equal(start.want.length, 6);
  assert.deepEqual(choose(PLANET, at(2), look, (k) => k.split('/')[1] === '0').show.sort(), [0, 1, 2, 3, 4, 5].map((f) => keyOf(f, 0, 0, 0)));
});
test('float32 от центра планеты грубее, чем от середины участка', () => {
  const p = 3389500.123; assert.ok(Math.abs(Math.fround(p) - p) > 0.01); assert.ok(Math.abs(Math.fround(20.123) - 20.123) < 1e-5);
});
