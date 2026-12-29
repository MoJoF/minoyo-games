// core.wasm рисует так же, как ядро на сервере: образцы общие, server/yopix/core/tests/golden.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CoreError, loadCore } from '../js/core.js';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const core = await loadCore(read('../core.wasm'));
const cases = JSON.parse(read('../../server/yopix/core/tests/golden.json'));

/** Отпечаток FNV-1a, как в golden.rs. */
const print = (bytes) => bytes.reduce((hash, byte) => Math.imul(hash ^ byte, 0x01000193) >>> 0, 0x811c9dc5).toString(16).padStart(8, '0');

const create = (extra = {}) => core.create({ name: 'Проба', width: 8, height: 6, mode: 'rgba', palette: ['#ff0000'], layer: 'Слой', ...extra });
const dot = (x, y, color = '#ff0000') => ({ type: 'draw_path', layer: 2, frame: 1, points: [[x, y]], color });

for (const sample of cases) {
  test(`образец: ${sample.name}`, () => {
    const doc = create(sample.document);
    for (const batch of sample.batches) doc.apply(batch);
    const { width, height, frames } = doc.info();
    assert.deepEqual(frames.map((frame) => print(doc.compose(frame.id, { x: 0, y: 0, width, height }))), sample.frames);
    doc.close();
  });
}

test('первый слой нельзя отменить, остальное можно', () => {
  const doc = create();
  assert.deepEqual([doc.info().layers.length, doc.info().undo], [1, 0]);
  const outcome = doc.apply([dot(1, 2)]);
  assert.deepEqual(outcome.areas, [{ frame: 1, rect: { x: 1, y: 2, width: 1, height: 1 } }]);
  doc.undo();
  assert.equal(doc.info().cels.length, 0);
  doc.redo();
  assert.deepEqual([...doc.compose(1, { x: 1, y: 2, width: 1, height: 1 })], [255, 0, 0, 255]);
});

test('просмотр мазка ничего не меняет', () => {
  const doc = create(), before = doc.info();
  const { rect, pixels } = doc.preview(1, [dot(3, 3), dot(5, 3)]);
  assert.deepEqual([rect, [...pixels.slice(0, 8)]], [{ x: 3, y: 3, width: 3, height: 1 }, [255, 0, 0, 255, 0, 0, 0, 0]]);
  assert.equal(doc.preview(1, [dot(50, 50)]), null);
  assert.deepEqual(doc.info(), before);
});

test('отказ приходит с кодом и номером команды', () => {
  const doc = create();
  assert.throws(() => doc.apply([dot(0, 0), { type: 'delete_layer', layer: 77 }]), (e) => e instanceof CoreError && e.code === 'unknown_layer' && e.command === 1);
  assert.throws(() => doc.apply([{ type: 'fly' }]), { code: 'bad_request' });
  assert.throws(() => create({ width: 0 }), { code: 'bad_size' });
  doc.close();
  assert.throws(() => doc.info(), { code: 'bad_request' }, 'закрытый документ');
});

test('документы не мешают друг другу, место закрытого занимает новый', () => {
  const a = create(), b = create({ name: 'Второй' });
  a.apply([dot(0, 0)]);
  assert.deepEqual([a.info().cels.length, b.info().cels.length], [1, 0]);
  a.close();
  assert.equal(create({ name: 'Третий' }).info().name, 'Третий');
  assert.equal(b.info().name, 'Второй');
});

test('файлы: туда и обратно, битое не открывается', () => {
  const doc = core.create({ name: 'Жаба', width: 6, height: 4, mode: 'rgba', palette: ['#ff0000'], layer: 'Слой' });
  doc.apply([{ type: 'draw_path', layer: 2, frame: 1, points: [[1, 1], [4, 2]], color: 1 - 1 }, { type: 'create_frame', duration_ms: 70 }]);
  const canvas = { x: 0, y: 0, width: 6, height: 4 }, options = { name: 'имя.png', layer: 'Слой', cut: null };
  const back = core.open(doc.save(), options);
  assert.deepEqual({ ...back.info(), undo: 0 }, { ...doc.info(), undo: 0 });
  assert.deepEqual(back.compose(1, canvas), doc.compose(1, canvas));
  const png = doc.export({ format: 'png', scale: 2 });
  assert.deepEqual([png.name, png.mime], ['Жаба.png', 'image/png']);
  assert.deepEqual([core.open(png.bytes, options).info()].map(({ name, width }) => [name, width]), [['имя', 12]]);
  assert.equal(core.open(png.bytes, { ...options, cut: { width: 6, height: 4 } }).info().frames.length, 4);
  assert.equal(doc.export({ format: 'sheet' }).name, 'Жаба.zip');
  assert.throws(() => core.open(new Uint8Array([1, 2, 3]), options), { code: 'unknown_format' });
  assert.throws(() => core.open(doc.save().subarray(0, 90), options), { code: 'broken_file' });
  assert.throws(() => doc.export({ format: 'png', scale: 99 }), { code: 'limit' });
});

test('файл Aseprite открывается вместе со слоями, а потерянное названо', () => {
  const sample = (name) => core.open(read(`../../server/yopix/files/tests/aseprite/${name}.aseprite`), { name: `${name}.aseprite`, layer: 'Слой', cut: null });
  const groups = sample('groups3abc'), { layers } = groups.info();
  assert.deepEqual([groups.info().name, layers.length, layers.filter((layer) => layer.kind === 'group').length, groups.lost], ['groups3abc', 12, 3, []]);
  assert.deepEqual(sample('slices-moving').lost, ['user_data', 'moving_slices']);
  const { name, bytes } = groups.export({ format: 'aseprite' }), again = core.open(bytes, { name, layer: '', cut: null });
  const { width, height, frames } = groups.info(), all = { x: 0, y: 0, width, height };
  assert.equal(name, 'groups3abc.aseprite');
  assert.deepEqual(again.compose(again.info().frames[0].id, all), groups.compose(frames[0].id, all));
});
