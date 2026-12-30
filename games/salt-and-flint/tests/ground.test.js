// Картинка земли: чистые расчёты материала, света, стен обрывов и берега.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../js/data/maps.js';
import { GROUND, LAND, buildTerrain } from '../js/sim/terrain.js';
import { FACE, wallOf } from '../js/view/cliffs.js';
import { createRelief } from '../js/view/relief.js';
import { SHORE, shoreTile, smooth, wetness } from '../js/view/shore.js';
import { MAT, SCREE, TILE, grain, landAt, patchAt, patchOf, roadAt, screeNoise, slopeLight, tileOf, wobble } from '../js/view/surface.js';

const lands = Object.values(MAPS).map((map) => ({ map, terrain: buildTerrain(map) }));
/** Уровень воды клетки: 0 суша, 1 мель, 2 глубоко; за краем карты то же, что у края. */
const levelOf = ({ size: n, ground }) => (x, y) => { const c = ground[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))]; return c === GROUND.water ? 2 : c === GROUND.shallow ? 1 : 0; };

test('край земли: в середине клетки свой, между песком и лугом степь', () => {
  const split = (x) => (x < 5 ? LAND.grass : LAND.sand);
  assert.equal(landAt(split, 2.5, 2.5, 0), LAND.grass); assert.equal(landAt(split, 7.5, 2.5, 0), LAND.sand); assert.equal(landAt(split, 5, 2.5, 0), LAND.steppe);
  assert.equal(landAt(split, 4.7, 2.5, 1), LAND.sand);                       // островок соседнего края у границы
});

test('пятно держит свою клетку и не выходит дальше соседней', () => {
  const one = (x, y) => (x === 3 && y === 3 ? MAT.salt : 0);
  assert.equal(patchAt(one, 3.5, 3.5), MAT.salt); assert.equal(patchAt(one, 4.6, 3.5), 0); assert.equal(patchOf(GROUND.grass), 0); assert.equal(patchOf(GROUND.iron), MAT.iron);
});

test('дорога идёт лентой, в том числе наискось', () => {
  const cells = new Set(['1,1', '2,2']), isRoad = (x, y) => cells.has(`${x},${y}`);
  assert.deepEqual(roadAt(isRoad, 1.5, 1.5), [1, 1]); assert.ok(roadAt(isRoad, 2, 2)); assert.equal(roadAt(isRoad, 3.5, 1.5), null); assert.equal(roadAt(isRoad, 1.5, 2.9), null);
});

test('свет на склоне: ровное без тени, спуск к +x темнее, задний скат светлее', () => {
  assert.equal(slopeLight(0, 0), 2); assert.ok(slopeLight(-1, 0) < 2); assert.ok(slopeLight(0, -1) > 2); assert.equal(slopeLight(2, 0), 4); assert.equal(slopeLight(-2, 0), 0);
});

test('плитки и шум в своих пределах', () => {
  for (const noise of [0, 0.5, 0.94, 0.999]) for (let mat = 0; mat < MAT.road; mat++) for (const sandy of [false, true]) { const tile = tileOf(mat, noise, sandy); assert.ok(tile >= 0 && tile <= TILE.sandstone && Number.isInteger(tile)); }
  for (let k = 0; k < 200; k++) { const g = grain(k * 0.37, -k * 0.11, k % 9, 0.4); assert.ok(g >= 0 && g <= 1); assert.ok(Math.abs(wobble(k * 0.3, k * 0.7, 71)) <= 0.45); }
});

test('осыпь занимает 60–75% непроходимого склона, куда бы он ни смотрел', () => {
  for (const [gx, gy] of [[2, 0], [0, -2], [1.5, 1.5], [-1, 0.5]]) {
    let stone = 0, all = 0; for (let x = 0; x < 40; x += 0.17) for (let y = 0; y < 40; y += 0.19) { all++; if (screeNoise(x, y, gx, gy) < SCREE) stone++; }
    assert.ok(stone / all > 0.6 && stone / all < 0.75, `${gx},${gy}: ${(stone / all).toFixed(2)}`);
  }
});

test('стены стоят только там, где верхняя клетка выше, и сходятся в общих концах', () => {
  for (const { terrain } of lands) {
    const n = terrain.size, { corners } = createRelief(terrain); let walls = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const face of [FACE.east, FACE.south]) {
      const wall = wallOf(corners, n, x, y, face); if (!wall) continue; walls++;
      assert.ok(wall[0] >= wall[2] && wall[1] >= wall[3], `низ выше верха у клетки ${x},${y}`);
    }
    assert.ok(walls > 0);
  }
  assert.equal(wallOf(new Float32Array(16), 2, 1, 0, FACE.east), null);
});

test('вода всегда внизу: у клеток воды нет высоких углов', () => {
  for (const { terrain } of lands) {
    const level = levelOf(terrain), { corners } = createRelief(terrain), n = terrain.size;
    for (let c = 0; c < n * n; c++) if (level(c % n, Math.floor(c / n))) assert.ok(Math.max(...corners.subarray(c * 4, c * 4 + 4)) <= 0.5);
  }
});

test('берег не меняет природу середины клетки: суша сухая, мель мелкая, глубина глубокая', () => {
  for (const { map, terrain } of lands) {
    const n = terrain.size, level = levelOf(terrain), wet = (x, y) => (level(x, y) ? 1 : 0), deep = (x, y) => (level(x, y) === 2 ? 1 : 0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let mixed = false; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) if (level(x + i, y + j) !== level(x, y)) mixed = true; if (!mixed) continue;
      const tile = shoreTile(wet, deep, x, y), middle = [14, 15, 16, 17].flatMap((j) => [30, 32].map((i) => tile[j * 64 + i])), where = `${map.seed}: клетка ${x},${y}`;
      if (!level(x, y)) assert.ok(middle.every((c) => c === SHORE.dry), `суша залита, ${where}`);
      else assert.ok(middle.every((c) => c !== SHORE.dry), `вода высохла, ${where}`);
      if (level(x, y) === 1) assert.ok(middle.filter((c) => c === SHORE.deep).length <= 2, `мель выглядит глубиной, ${where}`);
    }
  }
});

test('река после сглаживания не уже прежней больше чем на четверть клетки', () => {
  const { map, terrain } = lands.find((l) => l.map.river), level = levelOf(terrain), wet = (x, y) => (level(Math.floor(x), Math.floor(y)) ? 1 : 0), whole = (x, y) => (level(x, y) ? 1 : 0);
  let before = 0, after = 0, count = 0;
  for (let k = 1; k < map.river.points.length; k++) {
    const [ax, ay] = map.river.points[k - 1], [bx, by] = map.river.points[k], long = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / long, ny = (bx - ax) / long;
    for (let t = 0.05; t < 1; t += 0.05) {
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if (x < 3 || y < 3 || x > terrain.size - 3 || y > terrain.size - 3 || !wet(x, y)) continue; count++;
      for (let s = -4; s <= 4; s += 0.05) { if (smooth(whole, x + nx * s, y + ny * s) > 0.5) before += 0.05; if (wetness(whole, x + nx * s, y + ny * s) > 0.5) after += 0.05; }
    }
  }
  assert.ok(count > 100); assert.ok(after / count >= before / count - 0.25, `было ${(before / count).toFixed(2)}, стало ${(after / count).toFixed(2)}`);
});
