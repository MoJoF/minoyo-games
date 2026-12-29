// Тайлы и области: расчёты без браузера и картинки сверяются с ядром.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EventBus } from '../js/bus.js';
import { loadCore } from '../js/core.js';
import { placeAbove } from '../js/layer-tree.js';
import { Project } from '../js/project.js';
import { centerFrom, grabSlice, marginsFrom, pullSlice } from '../js/slices.js';
import { cellsBetween, cellUnder, gridOf, patternFrom, placeOf, placing, readCell, strokeRows, turnCell, turnRows } from '../js/tiles.js';

const core = await loadCore(readFileSync(new URL('../core.wasm', import.meta.url)));
/** Рисунок с набором 2×2 и картой. Четыре пикселя первого тайла разные: любой поворот заметен. */
function open() {
  const project = new Project(core.create({ name: 'Проба', width: 6, height: 4, mode: 'rgba', palette: ['#ff0000', '#00ff00', '#0000ff', '#ffffff'], layer: 'Слой' }), new EventBus());
  project.run([{ type: 'create_tileset', name: 'Т', width: 2, height: 2, as: '$t' }, { type: 'add_tile', tileset: '$t', rows: ['ab', 'cd'], legend: { a: 0, b: 1, c: 2, d: 3 } },
    { type: 'add_tile', tileset: '$t', rows: ['aa', 'aa'], legend: { a: 1 } }, { type: 'create_layer', name: 'Карта', kind: 'tilemap', tileset: '$t' }]);
  project.select({ layer: project.info.layers.at(-1).id });
  const place = (fields) => project.run([{ type: 'place_tiles', layer: project.layer, frame: 1, ...fields }]);
  const colors = (rect) => { const bytes = project.compose(1, rect); return Array.from({ length: bytes.length / 4 }, (_, i) => bytes.slice(i * 4, i * 4 + 3).join()); };
  return { project, place, colors };
}

test('поворот клетки совпадает с поворотом картинки', () => {
  const { place, colors } = open(), rect = { x: 0, y: 0, width: 2, height: 2 };
  const moved = { flipX: [1, 0, 3, 2], flipY: [2, 3, 0, 1], turnRight: [2, 0, 3, 1], turnLeft: [1, 3, 0, 2] };
  let cell = 1;
  place({ x: 0, y: 0, rows: [[cell]] });
  for (const how of ['turnRight', 'flipX', 'turnLeft', 'flipY', 'turnRight', 'turnRight', 'flipX', 'turnLeft', 'turnLeft']) {
    const before = colors(rect);
    cell = turnCell(cell, how);
    place({ x: 0, y: 0, rows: [[cell]] });
    assert.deepEqual(colors(rect), moved[how].map((at) => before[at]), how);
  }
  assert.equal(turnCell(turnCell(1, 'flipX'), 'flipX'), 1, 'без поворота это просто номер');
  assert.equal(turnCell(0, 'flipX'), 0);
});

test('узор поворачивается вместе с местами', () => {
  const tiles = (rows) => rows.map((row) => row.map((cell) => cell.tile ?? cell));
  assert.deepEqual(tiles(turnRows([[1, 2, 3]], 'turnRight')), [[1], [2], [3]]);
  assert.deepEqual(tiles(turnRows([[1, 2, 3]], 'turnLeft')), [[3], [2], [1]]);
  assert.deepEqual(tiles(turnRows([[1, 2], [3, 4]], 'flipX')), [[2, 1], [4, 3]]);
  assert.deepEqual(turnRows(turnRows([[1, 2], [3, 0]], 'turnLeft'), 'turnRight'), [[1, 2], [3, 0]]);
});

test('мазок узором продолжает сам себя', () => {
  assert.deepEqual(cellsBetween([0, 0], [3, 1]), [[0, 0], [1, 0], [2, 1], [3, 1]]);
  assert.deepEqual(cellsBetween([2, 2], [2, 2]), [[2, 2]]);
  assert.deepEqual(strokeRows([[1, 2]], [[5, 5], [6, 5], [7, 5]]), { x: 5, y: 5, rows: [[1, 2, 1, 2]] });
  assert.deepEqual(strokeRows([[1, 2]], [[5, 5], [4, 5]]), { x: 4, y: 5, rows: [[2, 1, 2]] });
  assert.deepEqual(strokeRows([[1]], [[0, 0], [1, 1]]).rows, [[1, null], [null, 1]]);
  assert.deepEqual(placing('rectangle', [[1]], [[3, 3], [1, 2]]), { x: 1, y: 2, rows: [[1]], width: 3, height: 2 });
  assert.deepEqual(placing('flood', [[1]], [[3, 3], [1, 2]]), { x: 1, y: 2, rows: [[1]], flood: true });
});

test('сетка сдвинутой карты', () => {
  const { project, place } = open();
  place({ x: 0, y: 0, rows: [[1, 2]] });
  assert.deepEqual(project.tiles.grid, { x: 0, y: 0, width: 2, height: 2 });
  project.run([{ type: 'set_cel', layer: project.layer, frame: 1, x: 1, y: -1 }]);
  const { grid, map } = project.tiles;
  assert.deepEqual(['1,0', '3,0', '0,0'].map((at) => readCell(map, cellUnder(grid, at.split(',').map(Number)))), [1, 2, 0]);
  const [column, row] = cellUnder(grid, [3, 0]), box = placeOf(grid, [column, row]);
  assert.deepEqual([box.x, box.y], [3, -1]);
  assert.deepEqual(gridOf({ x: -3, y: 1, column: -1, row: 0 }, { width: 4, height: 4 }), { x: 1, y: 1, width: 4, height: 4 });
});

test('узор из набора и память о нём', () => {
  assert.deepEqual(patternFrom([7, 8, 9], 2, 1, 2), [[0, 7], [8, 9]], 'рамку можно тянуть с любого угла');
  assert.deepEqual(patternFrom([7], 4, 0, 6), [[0, 7, 0], [0, 0, 0]]);
  const { project } = open(), { tiles } = project;
  assert.deepEqual([tiles.pattern, tiles.tile], [[[1]], 1]);
  tiles.pattern = [[1, 2]];
  assert.equal(tiles.tile, null);
  project.run([{ type: 'delete_tile', tileset: tiles.set.id, tile: 2 }]);
  assert.deepEqual(tiles.pattern, [[1]], 'узор из удалённого тайла забыт');
  project.select({ layer: 2 });
  assert.deepEqual([tiles.map, tiles.grid, tiles.set.name], [null, null, 'Т']);
});

test('картинки тайлов и проверка набора', () => {
  const { project } = open(), set = project.tiles.set.id, { rect, pixels } = project.tilePictures(set);
  assert.deepEqual([rect.width, rect.height, [...pixels.slice(0, 4)]], [2, 4, [255, 0, 0, 255]]);
  project.run([{ type: 'add_tile', tileset: set, like: turnCell(1, 'turnLeft') }]);
  const { repeats, seams } = project.checkTiles(set);
  assert.deepEqual([repeats.length, repeats[0][0], seams.length], [1, 3, 3]);
  project.run([{ type: 'create_tileset', name: 'Пусто', width: 4, height: 4 }]);
  assert.equal(project.tilePictures(project.info.tilesets.at(-1).id), null);
});

test('области: за что взялись и куда потянули', () => {
  const big = { id: 1, x: 0, y: 0, width: 40, height: 40 }, small = { id: 2, x: 10, y: 10, width: 20, height: 20 };
  assert.deepEqual(grabSlice([big, small], null, [15, 15], 0.1), { slice: small, handle: null });
  assert.deepEqual(grabSlice([big, small], 1, [20, 20], 0.1), { slice: big, handle: null }, 'выбранная важнее вложенной');
  assert.deepEqual(grabSlice([big, small], 2, [30.2, 30.1], 0.1), { slice: small, handle: [1, 1] });
  assert.equal(grabSlice([small], null, [2, 2], 0.1), null);
  assert.deepEqual(pullSlice({ slice: small, handle: null }, [12, 12], [15.2, 9.9]), { x: 13, y: 8, width: 20, height: 20 });
  assert.deepEqual(pullSlice({ slice: small, handle: [-1, 0] }, [10, 20], [4, 25]), { x: 4, y: 10, width: 26, height: 20 });
  assert.deepEqual(centerFrom(small, [3, 4, 5, 6]), [3, 4, 12, 10]);
  assert.deepEqual(marginsFrom(small, [3, 4, 12, 10]), [3, 4, 5, 6]);
});

test('новый слой встаёт над выбранным в той же группе', () => {
  const layers = [{ id: 1, parent: 3 }, { id: 2, parent: 3 }, { id: 3 }, { id: 4 }];
  assert.deepEqual([placeAbove(layers, layers[0]), placeAbove(layers, layers[2]), placeAbove(layers, undefined)], [{ index: 1, parent: 3 }, { index: 1, parent: 0 }, {}]);
});
