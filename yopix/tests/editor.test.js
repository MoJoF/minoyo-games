import assert from 'node:assert/strict';
import test from 'node:test';
import { Actions, comboOf } from '../js/actions.js';
import { EventBus } from '../js/bus.js';
import { lookup, pickLanguage } from '../js/i18n.js';
import { SHAPES, parseShape } from '../js/icons.js';
import { readPrefs, Session } from '../js/session.js';
import { collectPoint } from '../js/tools.js';
import { TEXTS } from '../texts.js';

/** Все ключи словаря через точку. */
const keysOf = (words, path = '') => Object.entries(words).flatMap(([key, value]) => (typeof value === 'string' ? [path + key] : keysOf(value, `${path}${key}.`)));
const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

test('русские и английские тексты совпадают по ключам и подстановкам', () => {
  assert.deepEqual(keysOf(TEXTS.ru), keysOf(TEXTS.en));
  for (const key of keysOf(TEXTS.ru)) assert.deepEqual(holes(lookup(TEXTS.ru, key)), holes(lookup(TEXTS.en, key)), key);
});

test('язык: выбор человека, потом браузер, потом английский', () => {
  assert.equal(pickLanguage('en', ['ru-RU']), 'en');
  assert.equal(pickLanguage(null, ['de-DE', 'ru-RU']), 'ru');
  assert.equal(pickLanguage(null, ['de']), 'en');
  assert.equal(pickLanguage('toString', []), 'en');
  assert.equal(lookup({ a: { b: 'Слой {n} из {m}' } }, 'a.b', { n: 2 }), 'Слой 2 из {m}');
});

test('значки нарисованы целиком', () => {
  for (const [name, shape] of Object.entries(SHAPES)) {
    const rows = parseShape(shape);
    assert.ok(rows.length === 12 && rows.every((row) => /^[#o.-]{12}$/.test(row)), name);
  }
});

test('испорченные настройки не мешают запуску', () => {
  const usual = { tool: 'pencil', grid: true, list: [] };
  assert.deepEqual(readPrefs(null, usual), usual);
  assert.deepEqual(readPrefs('{oops', usual), usual);
  assert.deepEqual(readPrefs('[]', usual), usual);
  assert.deepEqual(readPrefs('{"tool":5,"grid":false,"list":{},"extra":1}', usual), { ...usual, grid: false });
});

test('настройки сообщают только о настоящих переменах', () => {
  const bus = new EventBus(), seen = [], session = new Session(bus, null);
  const off = bus.on('session:changed', ({ keys }) => seen.push(keys));
  session.set({ tool: session.get('tool') });
  session.set({ front: '#123456', grid: session.get('grid') });
  off();
  session.set({ front: '#654321' });
  assert.deepEqual(seen, [['front']]);
});

test('сочетания клавиш не зависят от раскладки', () => {
  const press = (code, mods = {}) => comboOf({ code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
  assert.equal(press('KeyZ', { ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+Z');
  assert.equal(press('KeyZ', { metaKey: true }), 'Ctrl+Z');
  assert.deepEqual([press('Digit0'), press('Numpad0'), press('ArrowLeft')], ['0', '0', 'Left']);
  const actions = new Actions();
  let ran = 0;
  actions.add({ redo: { key: 'Ctrl+Shift+Z Ctrl+Y', run: () => ran++ }, off: { key: 'Q', run: () => ran++, ready: () => false } });
  assert.deepEqual([actions.find('Ctrl+Y'), actions.find('Y')], ['redo', undefined]);
  assert.deepEqual([actions.run('redo'), actions.run('off'), ran], [true, false, 1]);
});

test('мазок помнит все точки, фигура только начало и конец', () => {
  const walk = (collect) => [[0, 0], [0, 0], [1, 0], [2, 0]].reduce((points, point) => collectPoint(points, point, collect), []);
  assert.deepEqual(walk('path'), [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(walk('drag'), [[0, 0], [2, 0]]);
  assert.deepEqual(collectPoint([], [4, 4], 'drag'), [[4, 4], [4, 4]]);
});
