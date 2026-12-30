// Рельеф на экране и то, что игрок видит. Запуск: node --test tests/relief.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../js/data/maps.js';
import { createMatch, newMatch } from '../js/sim/match.macro.js';
import { buildTerrain, isSolid } from '../js/sim/terrain.js';
import { SIGHT, createEyes } from '../js/view/eyes.js';
import { LIFT, cornerHeights, createRelief, heightIn, wallsOf } from '../js/view/relief.js';

const grid = (n, fn) => Uint8Array.from({ length: n * n }, (_, i) => fn(i % n, Math.floor(i / n)));

test('ровная земля остаётся ровной, склон в одну ступень делят соседи', () => {
  assert.ok(cornerHeights(grid(4, () => 3), 4).every((v) => v === 3));
  const c = cornerHeights(grid(4, (x) => (x < 2 ? 1 : 0)), 4), left = (1 * 4 + 1) * 4, right = (1 * 4 + 2) * 4;
  assert.equal(c[left + 1], 0.5); assert.equal(c[right], 0.5); assert.equal(c[left + 3], c[right + 2]);
});

test('у обрыва к зрителю две высоты, задний склон сплошной', () => {
  const front = cornerHeights(grid(8, (x) => (x < 2 ? 5 : 0)), 8); assert.equal(front[(8 + 1) * 4 + 1], 5); assert.equal(front[(8 + 2) * 4], 0);
  const back = cornerHeights(grid(4, (x) => (x < 2 ? 0 : 2)), 4); assert.equal(back[(4 + 1) * 4 + 1], 1); assert.equal(back[(4 + 2) * 4], 1);
});

test('короткий обрывок стены становится склоном', () => {
  const high = grid(8, (x, y) => (x < 2 && y > 2 && y < 5 ? 5 : 0)); assert.equal(wallsOf(high, 8).size, 0);
  const c = cornerHeights(high, 8); assert.equal(c[(3 * 8 + 1) * 4 + 3], c[(3 * 8 + 2) * 4 + 2]);
});

test('высота внутри клетки идёт плавно между углами', () => {
  const c = new Float32Array([0, 2, 0, 2]); assert.equal(heightIn(c, 0, 0, 0.5), 0); assert.equal(heightIn(c, 0, 0.5, 0.5), 1); assert.equal(heightIn(c, 0, 1, 0), 2);
});

for (const id of Object.keys(MAPS)) {
  const terrain = buildTerrain(MAPS[id]), relief = createRelief(terrain), n = relief.n, walk = (c) => !isSolid(terrain.ground[c]);
  test(`${id}: между проходимыми клетками земля без скачков`, () => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = y * n + x; if (!walk(c)) continue;
      if (x + 1 < n && walk(c + 1)) assert.ok(Math.abs(relief.corners[c * 4 + 1] - relief.corners[c * 4 + 4]) < 1e-6 && Math.abs(relief.corners[c * 4 + 3] - relief.corners[c * 4 + 6]) < 1e-6, `шов у ${x}, ${y}`);
      if (y + 1 < n && walk(c + n)) assert.ok(Math.abs(relief.corners[c * 4 + 2] - relief.corners[(c + n) * 4]) < 1e-6 && Math.abs(relief.corners[c * 4 + 3] - relief.corners[(c + n) * 4 + 1]) < 1e-6, `шов у ${x}, ${y}`);
    }
  });
  test(`${id}: щелчок попадает в ту клетку, в которую целились`, () => {
    for (let c = 0; c < n * n; c++) { if (!walk(c)) continue; const x = (c % n) + 0.5, y = Math.floor(c / n) + 0.5, [px, py] = relief.pick(...relief.point(x, y)); assert.ok(Math.abs(px - x) < 0.2 && Math.abs(py - y) < 0.2, `${x}, ${y} стало ${px}, ${py}`); }
  });
}

test('высота на экране считается ступенями по LIFT', () => { const r = createRelief({ size: 3, high: grid(3, () => 2) }); assert.equal(r.lift(1.5, 1.5), 2 * LIFT); assert.equal(r.most, 2 * LIFT); assert.equal(r.lift(-5, 9), 2 * LIFT); });

test('чужое видно только на виду, потом остаётся в памяти', () => {
  const s = newMatch('ford', 1), match = createMatch(s), eyes = createEyes(match, 0), foe = s.buildings[1], cell = foe.y * eyes.n + foe.x;
  assert.deepEqual(eyes.buildings.map((b) => b.side), [0]); assert.equal(eyes.levels[cell], SIGHT.never); assert.equal(eyes.shows(s.units.find((u) => u.side === 1)), false);
  const scout = s.units.find((u) => u.side === 0 && u.squad), home = [scout.x, scout.y]; scout.x = foe.x - 2; scout.y = foe.y; match.world.look(); s.tick++; eyes.refresh();
  assert.equal(eyes.levels[cell], SIGHT.now); assert.equal(eyes.buildings.length, 2); assert.ok(!eyes.buildings[1].old);
  [scout.x, scout.y] = home; match.world.look(); s.tick++; eyes.refresh();
  assert.equal(eyes.levels[cell], SIGHT.once); assert.equal(eyes.buildings.find((b) => b.id === foe.id).old, true);
});
