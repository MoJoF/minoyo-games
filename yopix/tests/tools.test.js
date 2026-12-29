import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EventBus } from '../js/bus.js';
import { Clipboard, placeFor, toBase64 } from '../js/clipboard.js';
import { fromHsv, parseHex, toHex, toHsv } from '../js/color.js';
import { loadCore } from '../js/core.js';
import { SHAPES } from '../js/icons.js';
import { Project } from '../js/project.js';
import { Session } from '../js/session.js';
import { boundsOf, boxOf, flipPlace, inRuns, outlineOf, STILL, toSquare, toStraight } from '../js/shapes.js';
import { collectPoint, modeCommands, rampOf, TOOLS, wrapCell } from '../js/tools.js';
import { TEXTS } from '../texts.js';

const core = await loadCore(readFileSync(new URL('../core.wasm', import.meta.url)));

function open() {
  const bus = new EventBus(), toasts = [];
  bus.on('toast:show', (toast) => toasts.push(toast.code));
  const project = new Project(core.create({ name: 'Проба', width: 6, height: 4, mode: 'rgba', palette: ['#ff0000', '#0000ff'], layer: 'Слой' }), bus);
  const picture = () => {
    const bytes = project.compose(project.frame, project.canvas), letters = { '0,0,0,0': '.', '255,0,0,255': 'r', '0,0,255,255': 'b' };
    return Array.from({ length: 4 }, (_, y) => Array.from({ length: 6 }, (_, x) => letters[bytes.slice((y * 6 + x) * 4, (y * 6 + x + 1) * 4)] ?? '?').join(''));
  };
  const rows = (...lines) => project.run([{ type: 'draw_rows', layer: 2, frame: 1, rows: lines, legend: { r: 0, b: 1 } }]);
  return { project, picture, rows, toasts };
}
const box = (x, y, width, height) => ({ shape: 'rectangle', x, y, width, height });

test('каждый инструмент выполняется ядром, у каждого есть название и значок', () => {
  const options = new Session(new EventBus(), null).options, busy = { mirrorX: true, turns: 4, tileX: true, dither: 'bayer4', ditherBack: true };
  for (const [name, tool] of Object.entries(TOOLS)) {
    assert.ok(TEXTS.ru.tools[name] && SHAPES[name], name);
    const { project, toasts } = open(), context = { layer: 2, frame: 1, color: '#ff0000', options: { ...options, ...busy }, ramp: null, palette: ['#ff0000', '#0000ff'], second: false };
    if (tool.map) {
      project.run([{ type: 'create_tileset', name: 'Т', width: 2, height: 2, as: '$t' }, { type: 'add_tile', tileset: '$t', rows: ['a'], legend: { a: 0 } }, { type: 'create_layer', name: 'К', kind: 'tilemap', tileset: '$t' }]);
      project.select({ layer: project.info.layers.at(-1).id });
      Object.assign(context, { layer: project.layer, grid: project.tiles.grid, pattern: project.tiles.pattern });
    }
    const points = [[1, 1], [4, 1], [4, 3]].reduce((list, point) => collectPoint(list, point, tool.collect), []);
    if (tool.does === 'draw') assert.ok(project.draw([...modeCommands({ ...options, ...busy }, project.canvas, tool.options), ...tool.commands(context, points)]), name);
    if (tool.does === 'select') assert.ok(project.selection.peek(tool.area(context, points), 'replace').length, name);
    assert.deepEqual(toasts, [], name);
  }
  assert.equal(new Set(Object.values(TOOLS).map((tool) => tool.key)).size, Object.keys(TOOLS).length, 'клавиши не повторяются');
});

test('рамки и ровные линии', () => {
  assert.deepEqual(boxOf([5, 1], [2, 3]), { x: 2, y: 1, width: 4, height: 3 });
  assert.deepEqual(toSquare([2, 2], [5, 1]), [5, -1]);
  assert.deepEqual([toStraight([0, 0], [9, 2]), toStraight([0, 0], [9, -7]), toStraight([0, 0], [1, 8]), toStraight([3, 3], [3, 3])], [[9, 0], [9, -9], [0, 8], [3, 3]]);
});

test('граница выделения обходит дырки', () => {
  assert.deepEqual(outlineOf([]), []);
  const sort = (lines) => lines.map(String).sort();
  assert.deepEqual(sort(outlineOf([[2, 1, 3]])), sort([[2, 1, 5, 1], [2, 2, 5, 2], [2, 1, 2, 2], [5, 1, 5, 2]]));
  const ring = [[0, 0, 3], [0, 1, 1], [2, 1, 1], [0, 2, 3]];
  assert.equal(outlineOf(ring).length, 8);
  assert.deepEqual(boundsOf(ring), { x: 0, y: 0, width: 3, height: 3 });
  assert.deepEqual([inRuns(ring, [1, 1]), inRuns(ring, [2, 1])], [false, true]);
});

test('рисование внутри выделения', () => {
  const { project, picture } = open(), dot = (x, y) => ({ type: 'draw_path', layer: 2, frame: 1, points: [[x, y]], color: 0 });
  project.selection.select(box(0, 0, 2, 2));
  project.draw([dot(0, 0), dot(5, 0)]);
  assert.equal(picture()[0], 'r.....');
  project.selection.select(box(4, 0, 2, 1), 'add');
  project.draw([dot(5, 0)]);
  assert.equal(picture()[0], 'r....r');
  project.selection.clear();
  assert.equal(project.selection.runs, null);
});

test('поднятые пиксели это один шаг отмены', () => {
  const { project, picture, rows } = open(), { selection } = project;
  rows('rb', 'b');
  selection.select(box(0, 0, 2, 1));
  assert.ok(selection.lift());
  selection.adjust((place) => ({ ...place, dx: 2 }));
  selection.adjust((place) => ({ ...flipPlace(place, 'flip_x'), dy: 1 }));
  assert.deepEqual(selection.bounds, { x: 2, y: 1, width: 2, height: 1 });
  assert.deepEqual(picture().slice(0, 2), ['rb....', 'b.....'], 'документ пока прежний');
  selection.commit();
  assert.deepEqual([picture().slice(0, 2), project.info.undo], [['......', 'b.br..'], 2]);
  selection.lift();
  selection.adjust((place) => ({ ...place, dx: 1 }));
  project.undo();
  assert.deepEqual([picture()[1], project.info.undo], ['b.br..', 2], 'первая отмена возвращает поднятое');
  project.undo();
  assert.equal(picture()[0], 'rb....');
  selection.lift();
  selection.commit();
  assert.equal(project.info.redo, 1, 'подняли и отпустили: ничего не изменилось');
});

test('весь слой двигают без выделения, и оно не появляется', () => {
  const { project, picture, rows } = open();
  rows('r');
  project.selection.lift();
  project.selection.adjust((place) => ({ ...place, dx: 3, dy: 3 }));
  project.selection.commit();
  assert.deepEqual([picture()[3], project.selection.runs], ['...r..', null]);
});

test('на заблокированном слое ничего не поднимается', () => {
  const { project, rows, toasts } = open();
  rows('r');
  project.run([{ type: 'set_layer', layer: 2, locked: true }]);
  assert.equal(project.selection.lift(), false);
  assert.deepEqual(toasts, ['layer_locked']);
});

test('буфер: копия, вставка, вставка в другой рисунок', () => {
  const { project, picture, rows } = open(), clipboard = new Clipboard();
  assert.equal(clipboard.copy(project), false);
  rows('rb');
  project.selection.select(box(1, 0, 3, 3));
  assert.ok(clipboard.copy(project));
  clipboard.paste(project);
  project.selection.adjust((place) => ({ ...place, dx: 3, dy: 2 }));
  project.selection.commit();
  assert.deepEqual(picture(), ['rb....', '......', '....b.', '......']);
  assert.deepEqual(project.selection.runs, [[4, 2, 1]]);
  const other = open();
  clipboard.paste(other.project);
  other.project.selection.commit();
  assert.equal(other.picture()[0], '.b....');
  assert.deepEqual(placeFor({ x: 9, y: 0, width: 2, height: 2 }, { width: 6, height: 4 }), { x: 2, y: 1 });
  assert.equal(toBase64(new Uint8Array(100000)).length, 133336);
});

test('после обрезки выделения нет', () => {
  const { project } = open();
  project.selection.select(box(1, 1, 2, 2));
  project.run([{ type: 'resize_canvas', width: 3, height: 3 }]);
  assert.equal(project.selection.runs, null);
});

test('цвета: строка и ползунки', () => {
  assert.deepEqual([parseHex('#F80'), parseHex('ff800040'), parseHex('#12345'), parseHex('red')], [[255, 136, 0, 255], [255, 128, 0, 64], null, null]);
  assert.deepEqual([toHex([255, 128, 0]), toHex([255, 128, 0, 64])], ['#ff8000', '#ff800040']);
  for (const color of [[0, 0, 0], [255, 255, 255], [18, 52, 86], [200, 10, 90], [7, 250, 249]]) assert.deepEqual(fromHsv(toHsv(color)), color);
});

test('отражение повёрнутого меняет знак угла', () => {
  assert.deepEqual(flipPlace({ ...STILL, angle: 90 }, 'flip_y'), { ...STILL, angle: -90, flip_y: true });
});
