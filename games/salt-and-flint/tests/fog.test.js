import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overDark } from '../js/view/lids.js';
import { BAYER, FULL, SIDE, chart, chunkPixels, limitAt, paintMask } from '../js/view/fog.js';
import { HEIGHT, WIDTH, cellColor, miniSpot, miniWorld } from '../js/view/minimap.js';
import { createRelief } from '../js/view/relief.js';
import { SIGHT } from '../js/view/eyes.js';
import { buildTerrain, GROUND, LAND } from '../js/sim/terrain.js';
import { MAPS } from '../js/data/maps.js';
import { BUILDINGS } from '../js/data/rules.js';

test('узор и порог тумана лежат в своих границах', () => {
  assert.deepEqual([...BAYER].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
  for (let y = 0; y < 40; y++) for (let x = 0; x < 200; x++) {
    const t = limitAt(x, y, ((x * 7 + y) % 11) / 11 - 0.5);
    assert.ok(t > 0 && t <= FULL);                       // невиданное (0) закрыто всегда, открытое (FULL) чисто всегда
    assert.ok([0, 1, 2].includes(chart(x, y)));
  }
});

for (const [name, map] of Object.entries(MAPS)) test(`куски тумана на карте ${name} не налезают друг на друга и не оставляют дыр`, () => {
  const terrain = buildTerrain(map), relief = createRelief(terrain), n = terrain.size, wide = Math.ceil(n / SIDE), owned = new Set(), key = (x, y) => (y + 100) * 10000 + x + 5000;
  for (let cy = 0; cy < wide; cy++) for (let cx = 0; cx < wide; cx++) {
    const { left, top, w, at } = chunkPixels(relief, cx, cy);
    for (const k of at) { const id = key(left / 2 + (k % w), top / 2 + Math.floor(k / w)); assert.ok(!owned.has(id), 'пиксель у двух кусков'); owned.add(id); }
  }
  // Каждая точка поверхности клетки принадлежит какому-то куску
  for (let y = 0; y < n; y += 0.37) for (let x = 0; x < n; x += 0.37) {
    const [px, py] = relief.point(x, y);
    assert.ok(owned.has(key(Math.floor(px / 2), Math.floor(py / 2))), `дыра у клетки ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
});

test('маска: невиданное чёрное, память притушена, видимое чистое, видимая клетка у границы темнеет меньше чем наполовину', () => {
  const n = 8, row = n + 2, relief = createRelief({ size: n, high: new Uint8Array(n * n) }), chunk = chunkPixels(relief, 0, 0), out = new Uint32Array(chunk.w * chunk.h);
  const field = (of) => Uint8Array.from({ length: row * row }, (_, i) => of((i % row) - 1));
  const at = (x, y) => { const px = (x - y) * 32, py = (x + y) * 16; return out[Math.floor((py - chunk.top) / 2) * chunk.w + Math.floor((px - chunk.left) / 2)]; };
  // Слева от x = 4 видно, правее память
  paintMask(chunk, field(() => FULL), field((x) => (x < 4 ? FULL : 0)), row, out);
  for (let y = 1; y < 7; y += 0.25) {
    assert.equal(at(3.5, y), 0, 'середина видимой клетки чиста');
    assert.equal(at(4.6, y) >>> 24, 122, 'за переходом память');
  }
  paintMask(chunk, field((x) => (x < 4 ? FULL : 0)), field((x) => (x < 4 ? FULL : 0)), row, out);
  for (let y = 1; y < 7; y += 0.25) { assert.equal(at(3.5, y), 0); assert.equal(at(4.6, y) >>> 24, 255, 'за переходом чернота'); }
});

test('перекрашиваются только пиксели у клеток, где что-то менялось', () => {
  const n = 8, row = n + 2, relief = createRelief({ size: n, high: new Uint8Array(n * n) }), chunk = chunkPixels(relief, 0, 0);
  const known = new Uint8Array(row * row), seen = new Uint8Array(row * row), changed = new Uint32Array(row * row), out = new Uint32Array(chunk.w * chunk.h), whole = out.slice();
  paintMask(chunk, known, seen, row, out);
  for (const c of [33, 34, 44]) { known[c] = seen[c] = FULL; changed[c] = 2; }
  paintMask(chunk, known, seen, row, out, changed, 1); paintMask(chunk, known, seen, row, whole);
  assert.deepEqual(out, whole);
});

test('мини-карта: перевод точек туда и обратно, нажатие на штаб даёт клетку штаба', () => {
  for (const map of Object.values(MAPS)) for (const { x, y } of map.starts) {
    const half = BUILDINGS.keep.size / 2, [px, py] = miniSpot(x + half, y + half, map.size), [wx, wy] = miniWorld(px / WIDTH, py / HEIGHT, map.size);
    assert.ok(Math.abs(wx - x - half) < 1e-9 && Math.abs(wy - y - half) < 1e-9);
  }
  assert.deepEqual(miniSpot(0, 0, 64), [WIDTH / 2, 0]); assert.deepEqual(miniSpot(64, 64, 64), [WIDTH / 2, HEIGHT]);
});

test('цвет клетки мини-карты: память темнее, высокое светлее, склон направо темнее', () => {
  const cell = { ground: GROUND.grass, land: LAND.grass, tree: false, road: false, high: 0, fall: 0, sight: SIGHT.now }, sum = (more) => cellColor({ ...cell, ...more }).reduce((a, b) => a + b);
  assert.ok(sum({ sight: SIGHT.never }) < sum({ sight: SIGHT.once }) && sum({ sight: SIGHT.once }) < sum({}));
  assert.ok(sum({ high: 3 }) > sum({})); assert.ok(sum({ fall: 1 }) < sum({})); assert.ok(sum({ fall: -1 }) > sum({}));
  assert.deepEqual(cellColor({ ...cell, sight: SIGHT.never, road: true }), cellColor({ ...cell, sight: SIGHT.never }));
});

test('здание рисуется над туманом, только если закрывает клетки, которых никто не видел', () => {
  const n = 40, levels = new Uint8Array(n * n).fill(1), place = { x: 24, y: 24, size: 2, h: 128 };
  assert.equal(overDark(levels, n, place, 0), false);
  levels[2 * n + 2] = 0; assert.equal(overDark(levels, n, place, 0), false);      // далеко за зданием
  levels[21 * n + 21] = 0; assert.equal(overDark(levels, n, place, 0), true);     // прямо за крышей
});
