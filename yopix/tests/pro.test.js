import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EventBus } from '../js/bus.js';
import { loadCore } from '../js/core.js';
import { frameOf, handleAt, pullHandle } from '../js/handles.js';
import { ancestorsOf, dropLayer, isSeen, shownLayers, stepLayer } from '../js/layer-tree.js';
import { paletteActions } from '../js/palette-actions.js';
import { readPalette, sortColors, writeGpl } from '../js/palette-files.js';
import { PRESETS } from '../js/palettes.js';
import { Project } from '../js/project.js';
import { STILL } from '../js/shapes.js';
import { stampSize, toStamp } from '../js/stamps.js';
import { rampOf, wrapCell } from '../js/tools.js';
import { DITHERS } from '../js/ui/dialogs.js';
import { tileCorners } from '../js/view.js';
import { TEXTS } from '../texts.js';

const core = await loadCore(readFileSync(new URL('../core.wasm', import.meta.url)));
const open = (mode = 'rgba', palette = ['#ff0000', '#0000ff']) => new Project(core.create({ name: 'Проба', width: 8, height: 8, mode, palette, layer: 'a' }), new EventBus());

/** Слои сверху вниз с отступами. */
const tree = ({ info }) => info.layers.toReversed().map((layer) => '-'.repeat(ancestorsOf(info.layers, layer).length) + layer.name);

test('слой ходит по строкам, заходит в группы и выходит из них', () => {
  const project = open(), layer = (name) => project.info.layers.find((one) => one.name === name).id;
  project.run([...['b', 'c', 'd'].map((name) => ({ type: 'create_layer', name })), { type: 'group_layers', layers: [3, 4], name: 'G' }]);
  assert.deepEqual(tree(project), ['d', 'G', '-c', '-b', 'a']);
  const seen = [], walk = (id, step, folded = new Set()) => {
    for (let place = stepLayer(project.info.layers, id, step, folded); place; place = stepLayer(project.info.layers, id, step, folded)) {
      assert.ok(project.run([{ type: 'move_layer', layer: id, ...place }]));
      seen.push(tree(project).join(' '));
    }
  };
  walk(layer('a'), 1);
  assert.deepEqual(seen, ['d G -c -b -a', 'd G -c -a -b', 'd G -a -c -b', 'd a G -c -b', 'a d G -c -b']);
  walk(layer('a'), -1);
  assert.equal(tree(project).join(' '), 'd G -c -b a', 'и обратно той же дорогой');
  seen.length = 0;
  walk(layer('a'), 1, new Set([layer('G')]));
  assert.deepEqual(seen, ['d a G -c -b', 'a d G -c -b'], 'свёрнутую группу перешагивает');

  const drop = (name, over) => { const place = dropLayer(project.info.layers, layer(name), layer(over)); if (place) project.run([{ type: 'move_layer', layer: layer(name), ...place }]); return tree(project).join(' '); };
  assert.equal(drop('a', 'c'), 'd G -c -a -b');
  assert.equal(drop('b', 'c'), 'd G -b -c -a');
  assert.equal(drop('G', 'd'), 'G -b -c -a d');
  assert.equal(dropLayer(project.info.layers, layer('G'), layer('b')), null, 'в саму себя группу не положить');
  project.run([{ type: 'set_layer', layer: layer('G'), visible: false }]);
  assert.equal(isSeen(project.info.layers, project.info.layers.find((one) => one.name === 'c')), false);
  assert.deepEqual(shownLayers(project.info.layers, new Set([layer('G')])).map((one) => one.name), ['d', 'G']);
  project.select({ layer: layer('c') });
  project.fold(layer('G'));
  assert.equal(project.layer, layer('G'), 'выбранный слой не остаётся спрятанным');
});

test('ручки тянут размер и поворот, противоположный край стоит', () => {
  const rect = { x: 10, y: 10, width: 4, height: 2 };
  assert.deepEqual(frameOf(rect, STILL), { center: [12, 11], width: 4, height: 2, angle: 0 });
  assert.deepEqual([handleAt(frameOf(rect, STILL), [14, 12], 0.05), handleAt(frameOf(rect, STILL), [12, 11], 0.05), handleAt(frameOf(rect, STILL), [12, 10 - 1.3], 0.05)], [[1, 1], null, 'turn']);
  const { dx, dy, width, height } = pullHandle(rect, STILL, [1, 1], [18, 15], false);
  assert.deepEqual([dx, dy, width, height], [0, 0, 8, 5]);
  const left = pullHandle(rect, STILL, [-1, 0], [8, 0], false);
  assert.deepEqual([left.dx, left.dy, left.width, left.height], [-2, 0, 6, 2]);
  assert.deepEqual(((p) => [p.width, p.height])(pullHandle(rect, STILL, [1, 0], [18, 0], true)), [8, 4], 'с Shift пропорции те же');
  assert.equal(pullHandle(rect, STILL, [1, 1], [-50, -50], false).width, 1, 'меньше пикселя не бывает');
  assert.deepEqual([[12, 0], [30, 11], [12, 30], [0, 11]].map((point) => pullHandle(rect, STILL, 'turn', point, false).angle), [0, 90, -180, -90]);
  assert.equal(pullHandle(rect, STILL, 'turn', [20, 4], true).angle % 15, 0);
  // У повёрнутой рамки левый верхний угол остаётся там же, где был.
  const place = { ...STILL, angle: 90 }, pulled = pullHandle(rect, place, [1, 1], [8, 20], false), corner = (p) => { const f = frameOf(rect, p); return [f.center[0] + f.height / 2, f.center[1] - f.width / 2]; };
  assert.deepEqual(corner(pulled).map(Math.round), corner(place).map(Math.round));
});

test('кисть из картинки рисует то же самое', () => {
  const project = open();
  project.run([{ type: 'draw_rows', layer: 2, frame: 1, rows: ['r.', 'xb'], legend: { r: 0, b: 1, x: '#12345678' } }]);
  const stamp = toStamp(project.copy(2));
  assert.deepEqual(stampSize(stamp), [2, 2]);
  project.run([{ type: 'draw_brush', layer: 2, frame: 1, points: [[5, 5]], ...stamp, spacing: 0 }]);
  const at = (x, y) => project.compose(1, { x, y, width: 2, height: 2 });
  assert.deepEqual(at(4, 4), at(0, 0));
  assert.equal(toStamp({ rect: { width: 65, height: 1 }, pixels: new Uint8ClampedArray(260) }), null);
});

test('палитры читаются из файлов и пишутся обратно', () => {
  assert.deepEqual(readPalette(writeGpl('Жаба', ['#ff0000', '#0a141e'])), ['#ff0000', '#0a141e']);
  assert.deepEqual(readPalette('\uFEFFff0000\r\n00FF00\r\nff0000\r\n'), ['#ff0000', '#00ff00']);
  assert.deepEqual(readPalette('JASC-PAL\n0100\n2\n255 0 0\n0 0 255\n'), ['#ff0000', '#0000ff']);
  for (const bad of ['', 'привет', 'ff0000\nне цвет', 'GIMP Palette\nName: x\n']) assert.equal(readPalette(bad), null, bad);
  assert.deepEqual(sortColors(['#0000ff', '#ffffff', '#ff0000', '#000000', '#800000']), ['#000000', '#ffffff', '#800000', '#ff0000', '#0000ff']);
  for (const [name, colors] of Object.entries(PRESETS)) {
    assert.ok(TEXTS.ru.palette.presets[name] && TEXTS.en.palette.presets[name], name);
    assert.ok(new Set(colors).size === colors.length && colors.every((color) => /^#[0-9a-f]{6}$/.test(color)), name);
  }
  assert.ok(DITHERS.every((name) => TEXTS.ru.dither[name]));
});

test('действия палитры в обоих режимах', () => {
  for (const mode of ['rgba', { indexed: { transparent: 0 } }]) {
    const project = open(mode, mode === 'rgba' ? ['#ff0000', '#0000ff'] : ['#00000000', '#ff0000', '#0000ff']), values = { front: '#00ff00', back: '#ff0000' };
    const actions = paletteActions({ bus: new EventBus(), session: { get: (key) => values[key] }, current: () => project });
    project.run([{ type: 'draw_rows', layer: 2, frame: 1, rows: ['ab'], legend: { a: '#ff0000', b: '#0000ff' } }]);
    actions.recolor.run();
    assert.equal(project.colorAt([0, 0]).join(), '0,255,0,255');
    assert.deepEqual(project.info.palette.filter((color) => color !== '#00000000'), ['#00ff00', '#0000ff']);
    actions.paletteSort.run();
    assert.equal(project.colorAt([1, 0]).join(), '0,0,255,255', 'перестановка цветов рисунок не меняет');
  }
});

test('ряд цветов и копии без шва', () => {
  assert.deepEqual([rampOf(['#a', '#b'], ['#a', '#b', '#c']), rampOf(['#a'], ['#a']), rampOf(['#a', '#z'], ['#a'])], [['#a', '#b'], null, null]);
  assert.deepEqual(wrapCell([-1, 9], { width: 8, height: 8 }, { tileX: true, tileY: false }), [7, 9]);
  const view = { x: 100, y: 100, zoom: 10 }, screen = { width: 300, height: 300 }, canvas = { width: 8, height: 8 };
  assert.deepEqual(tileCorners(view, screen, canvas, { tileX: false, tileY: false }), []);
  assert.deepEqual(tileCorners(view, screen, canvas, { tileX: true, tileY: false }), [[-16, 0], [-8, 0], [8, 0], [16, 0]]);
  assert.equal(tileCorners(view, screen, canvas, { tileX: true, tileY: true }).length, 24);
  assert.deepEqual(tileCorners({ ...view, zoom: 0.5 }, screen, canvas, { tileX: true, tileY: true }), [], 'крошечный рисунок не повторяется тысячи раз');
});
