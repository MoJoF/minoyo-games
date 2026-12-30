// Чистые функции картинки предметов: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STOCKS, UNITS } from '../js/data/rules.js';
import { GROUND, LAND } from '../js/sim/terrain.js';
import { depthOf } from '../js/view/iso.js';
import { createRelief } from '../js/view/relief.js';
import { decorAt, rockAt, treeAt, visibleRange } from '../js/view/scenery.js';
import { builtShape, plinthEdges, sectionAt } from '../js/view/houses.js';
import { LOADS, bannerShape, bannerWidth, facing, frameOf } from '../js/view/people.js';
import { circlePoints, flight } from '../js/view/marks.js';
import { frameOf as fromRenderer } from '../js/view/renderer.js';

const man = (kind, extra = {}) => ({ id: 1, kind, act: 'idle', cool: 0, ready: 0, flee: 0, ...extra });

test('кадры людей остаются в своих отрезках и доступны из renderer.js', () => {
  assert.equal(fromRenderer, frameOf);
  for (let time = 0; time < 2000; time += 37) {
    assert.ok(frameOf(man('spearman'), time) <= 1);
    const step = frameOf(man('villager', { act: 'walk', flee: 5 }), time); assert.ok(step >= 2 && step <= 7);
    const work = frameOf(man('villager', { act: 'work' }), time); assert.ok(work >= 8 && work <= 11);
  }
  assert.deepEqual(facing(1, 1), { back: 0, left: 0 });
  assert.deepEqual(facing(-1, 0), { back: 1, left: 1 });
});

test('машины: стоят, едут, бьют своими кадрами', () => {
  assert.equal(frameOf(man('ram'), 0), 0);
  for (let time = 0; time < 2000; time += 57) { const ride = frameOf(man('ram', { act: 'walk' }), time); assert.ok(ride >= 1 && ride <= 4); }
  assert.equal(frameOf(man('ram', { act: 'fight', cool: UNITS.ram.cool }), 0), 6);
  const { setup, cool } = UNITS.trebuchet, wind = [0, setup * 0.4, setup * 0.8].map((ready) => frameOf(man('trebuchet', { act: 'fight', ready }), 0));
  assert.deepEqual(wind, [3, 4, 5]);
  assert.equal(frameOf(man('trebuchet', { act: 'fight', ready: setup, cool }), 0), 6);
  assert.equal(frameOf(man('trebuchet', { act: 'fight', ready: setup, cool: 1 }), 0), 5);
});

test('флажки: у четырёх сторон четыре разные формы, свой прямой', () => {
  for (let me = 0; me < 4; me++) {
    const shapes = [0, 1, 2, 3].map((side) => bannerShape(side, me));
    assert.equal(shapes[me], 0); assert.deepEqual([...shapes].sort(), [0, 1, 2, 3]);
  }
  const outlines = [0, 1, 2, 3].map((shape) => Array.from({ length: 15 }, (_, row) => bannerWidth(shape, row, 19, 15)));
  assert.equal(new Set(outlines.map(String)).size, 4);
  for (const rows of outlines) for (const width of rows) assert.ok(width >= 3 && width <= 19);
});

test('груз: есть рисунок на всё, что носят, и строки ровные', () => {
  for (const stock of STOCKS) if (stock !== 'wood' && stock !== 'coins') { assert.ok(LOADS[stock], stock); assert.equal(new Set(LOADS[stock].map((row) => row.length)).size, 1, stock); }
});

test('деревья и скалы выбираются по краю и не меняются', () => {
  for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) {
    assert.equal(treeAt(LAND.sand, x, y, false).sheet, 'palm'); assert.equal(treeAt(LAND.steppe, x, y, true).sheet, 'oak');
    assert.ok(['spruce', 'oak'].includes(treeAt(LAND.grass, x, y, true).sheet)); assert.deepEqual(treeAt(LAND.grass, x, y, true), treeAt(LAND.grass, x, y, true)); assert.ok(['palm', 'oak'].includes(treeAt(LAND.grass, x, y, true, true).sheet));
  }
  assert.equal(rockAt(GROUND.rock, LAND.sand, 0.9).sheet, 'sandrock');
  assert.equal(rockAt(GROUND.rock, LAND.steppe, 0.1).sheet, 'rock');
  assert.equal(rockAt(GROUND.iron, LAND.sand, 0.1).sheet, 'ironrock');
  assert.equal(rockAt(GROUND.grass, LAND.grass, 0.1), null);
});

test('мелочи: не на обрывах и воде, у воды камыш и папирус, кадры в листе', () => {
  for (const ground of [GROUND.cliff, GROUND.water, GROUND.shallow, GROUND.rock]) assert.equal(decorAt(ground, LAND.grass, false, 0, 0.5), null);
  for (const pick of [0, 0.3, 0.7, 0.999]) {
    for (const land of Object.values(LAND)) { const { frame } = decorAt(GROUND.grass, land, false, 0, pick); assert.ok(frame >= 0 && frame < 14); }
    assert.ok(decorAt(GROUND.grass, LAND.grass, true, 0, pick).frame >= 14); assert.ok(decorAt(GROUND.grass, LAND.sand, true, 0, pick).frame >= 14);
  }
  assert.equal(decorAt(GROUND.grass, LAND.grass, false, 0.5, 0.5), null);
});

test('отбор диагоналей не выходит за карту', () => {
  const [first, last] = visibleRange(88, [-5000, -5000, 5000, 5000], 100);
  assert.equal(first, 0); assert.equal(last, 174);
});

test('порядок по глубине: кто дальше по одной оси и перекрывается по другой, тот рисуется раньше', () => {
  const squares = []; for (let size = 1; size <= 4; size++) for (let x = 0; x < 9; x++) for (let y = 0; y < 9; y++) squares.push({ x, y, size });
  const overlap = (a, b, k) => a[k] < b[k] + b.size && b[k] < a[k] + a.size;
  for (const a of squares) for (const b of squares) if ((a.x + a.size <= b.x && overlap(a, b, 'y')) || (a.y + a.size <= b.y && overlap(a, b, 'x'))) assert.ok(depthOf(a.x, a.y, a.size) < depthOf(b.x, b.y, b.size), `${JSON.stringify(a)} ${JSON.stringify(b)}`);
});

test('секции стены: соседи по сторонам разные', () => {
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { assert.notEqual(sectionAt('wall', x, y), sectionAt('wall', x + 1, y)); assert.notEqual(sectionAt('palisade', x, y), sectionAt('palisade', x, y + 1)); }
  assert.equal(sectionAt('house', 5, 7), 0);
});

test('цоколь: на ровном его нет, у склона есть и не выше спуска', () => {
  const n = 10, high = new Uint8Array(n * n).fill(2);
  assert.equal(plinthEdges(createRelief({ size: n, high }), 3, 3, 2), null);
  for (let y = 0; y < n; y++) for (let x = 5; x < n; x++) high[y * n + x] = 1;
  const faces = plinthEdges(createRelief({ size: n, high }), 3, 3, 2);
  assert.equal(faces.length, 2);
  for (const [, top, ground] of faces.flat()) assert.ok(ground >= top && ground - top <= 6);
});

test('стройка растёт снизу: чем больше сделано, тем выше срез', () => {
  const top = (part) => builtShape(128, 128, 100, part)[1][1];
  assert.equal(top(0), 128); assert.equal(top(1), 28); assert.ok(top(0.3) > top(0.6)); assert.equal(top(2), 28);
});

test('круг зоны прерывается за краем карты, снаряд летит от 0 до 1', () => {
  assert.ok(circlePoints(10, 10, 5, 40).every(Boolean));
  const clipped = circlePoints(1, 1, 5, 40); assert.ok(clipped.includes(null) && clipped.some(Boolean));
  assert.equal(flight({ left: 12, time: 12 }, 0), 0); assert.equal(flight({ left: 0, time: 12 }, 1), 1);
});
