import assert from 'node:assert/strict';
import test from 'node:test';
import { cellAt, checkSize, fitView, keepVisible, nextZoom, snapZoom, visibleCells, zoomAt, ZOOMS } from '../js/view.js';

const screen = { width: 800, height: 600 }, canvas = { width: 64, height: 32 };

test('пиксель под курсором, и за левым краем тоже', () => {
  const view = { x: 100, y: 50, zoom: 10 };
  assert.deepEqual(cellAt(view, 100, 50), [0, 0]);
  assert.deepEqual(cellAt(view, 119.9, 59.9), [1, 0]);
  assert.deepEqual(cellAt(view, 99, 49), [-1, -1]);
});

test('приближение не сдвигает место под курсором', () => {
  const view = { x: 13, y: 27, zoom: 4 }, at = [301, 255];
  const near = zoomAt(view, 16, ...at);
  assert.deepEqual(cellAt(near, ...at), cellAt(view, ...at));
  assert.equal(zoomAt(view, 1e6, 0, 0).zoom, ZOOMS.at(-1));
  assert.equal(zoomAt(view, 0, 0, 0).zoom, ZOOMS[0]);
});

test('ступени приближения', () => {
  assert.deepEqual([nextZoom(1, 1), nextZoom(1, -1), nextZoom(7, 1), nextZoom(7, -1)], [2, 0.5, 8, 6]);
  assert.deepEqual([nextZoom(ZOOMS.at(-1), 1), nextZoom(ZOOMS[0], -1)], [ZOOMS.at(-1), ZOOMS[0]]);
  assert.equal(snapZoom(7.9), 6);
});

test('рисунок целиком влезает и стоит по центру', () => {
  assert.deepEqual(fitView(screen, canvas, 20), { x: 80, y: 140, zoom: 10 });
  assert.equal(fitView({ width: 0, height: 0 }, canvas, 20).zoom, ZOOMS[0], 'холст ещё не измерен');
});

test('рисунок нельзя потерять за краем', () => {
  assert.deepEqual(keepVisible({ x: 9999, y: -9999, zoom: 1 }, screen, canvas, 40), { x: 760, y: 8, zoom: 1 });
});

test('видимая часть', () => {
  assert.deepEqual(visibleCells({ x: -100, y: 0, zoom: 10 }, { width: 200, height: 100 }, canvas), { x: 10, y: 0, width: 20, height: 10 });
  assert.equal(visibleCells({ x: 900, y: 0, zoom: 10 }, screen, canvas), null);
});

test('клетки фона кратны пикселю рисунка и не мельчат', () => {
  for (const zoom of ZOOMS) for (const dpr of [1, 2, 3]) assert.ok(checkSize(zoom, dpr) >= 24 * dpr);
  assert.equal(checkSize(10, 1), 40);
});
