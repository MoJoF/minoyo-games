// Два набора клавиш: смена, сохранение, имена в подсказках и нажатия двоих за одной клавиатурой
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, FACTORY, actOf, allowed, bind, changed, factory, keyOf, loadKeys, menuKeys, saveKeys, seatKeys } from '../js/keys.js';
import { button, buttons, deviceOf, devices, hint } from '../js/hints.js';
import { keysOf, menuPage } from '../js/menu.js';
import { TEXT } from '../js/text.js';

const all = () => [0, 1].flatMap((n) => ACTS.map((a) => keyOf(n, a))), back = () => { factory(0); factory(1); };
const two = { seats: [{ dev: 'kb' }, { dev: 'kb2' }] };

test('по умолчанию клавиши не повторяются; удар — G, блок — H, уворот — ПРОБЕЛ', () => {
  assert.equal(new Set(all()).size, ACTS.length * 2); assert.ok(all().every(allowed)); assert.deepEqual(['atk', 'block', 'dodge'].map((a) => FACTORY[0][a]), ['KeyG', 'KeyH', 'Space']); assert.deepEqual(Object.keys(TEXT.menu.keys.acts), ACTS);
});
test('занятая клавиша меняется местами, и без клавиши не остаётся ничего', () => {
  assert.ok(bind(0, 'atk', 'KeyH')); assert.equal(keyOf(0, 'atk'), 'KeyH'); assert.equal(keyOf(0, 'block'), 'KeyG'); assert.ok(bind(0, 'use', 'Enter')); assert.equal(keyOf(1, 'use'), 'KeyE', 'и между игроками тоже');
  assert.ok(bind(0, 'heal', 'KeyZ')); assert.equal(actOf(0, 'KeyQ'), undefined); assert.equal(new Set(all()).size, ACTS.length * 2); assert.ok(changed(0) && changed(1)); for (const c of ['Escape', 'Tab', 'ControlLeft', 'F5', 'MetaLeft', '']) assert.ok(!bind(0, 'atk', c), c); assert.equal(keyOf(0, 'atk'), 'KeyH');
  factory(0); assert.ok(!changed(0)); assert.equal(new Set(all()).size, ACTS.length * 2); back(); assert.ok(!changed(0) && !changed(1));
});
test('клавиши сохраняются, а испорченная запись не ломает управление', () => {
  bind(1, 'atk', 'Slash'); const s = saveKeys(); back(); assert.ok(loadKeys(s)); assert.equal(keyOf(1, 'atk'), 'Slash'); back();
  const twice = JSON.parse(saveKeys()); twice[0].atk = twice[0].block; for (const bad of ['', '{', '[]', '[{},{}]', 'null', '[null,null]', JSON.stringify(twice), JSON.stringify([{ ...FACTORY[0], atk: 'Escape' }, FACTORY[1]])]) { assert.ok(!loadKeys(bad), bad); assert.ok(!changed(0) && !changed(1)); }
});
test('подсказки называют ту клавишу, что выбрана сейчас, а двоим — обе', () => {
  const solo = { seats: [] }; assert.equal(hint(TEXT.school.how.go, solo), 'WASD — идти'); assert.equal(hint(TEXT.school.how.hit, solo), 'G, три раза'); bind(0, 'atk', 'KeyV'); assert.equal(hint(TEXT.school.how.hit, solo), 'V, три раза'); bind(0, 'up', 'KeyZ'); assert.equal(hint(TEXT.school.how.go, solo), 'ZASD — идти'); back();
  assert.equal(devices(two), 'keyboard'); assert.equal(deviceOf(two, 1), 'keyboard'); assert.equal(hint(TEXT.words.ask, two), 'E / ENTER или цифра — ответить'); assert.equal(hint(TEXT.couch.choose, two, 1), 'ENTER — готова'); assert.equal(hint(TEXT.boonPick, two, 1), 'СТРЕЛКИ — выбор, ENTER — взять');
  assert.equal(buttons('use', two, [0, 1]), 'E / ENTER'); assert.equal(buttons('use', two, [1]), 'ENTER'); assert.equal(button('ult', 'keyboard', 'xbox', [1]), 'O'); assert.equal(hint(TEXT.fest.dango.jobs.pick[1], two), '1, 2, 3 или J, K, L'); assert.equal(hint(TEXT.fest.dango.jobs.pick[1], solo), '1, 2, 3 — как просит гость');
  for (const g of [solo, two, { seats: [{ dev: 'kb2' }, { dev: 0 }] }]) (function walk(o) { if (!o || typeof o !== 'object') return; if (o.keyboard && o.pad) assert.ok(!/\{\d?:?[a-zA-Z]+\}/.test(JSON.stringify(typeof o.keyboard === 'function' ? '' : hint(o, g))), JSON.stringify(o.keyboard)); for (const k in o) walk(o[k]); })({ ...TEXT, talks: 0 });
});
test('список управления и страница смены клавиш: у каждого действия строка, и всё влезает', () => {
  const L = keysOf('keyboard', 'xbox'); assert.ok(L.some((s) => /удар .*G .*K/.test(s)) && L.some((s) => /бежать .*левый SHIFT +правый SHIFT/.test(s)), L.join('\n')); for (const d of ['keyboard', 'both', 'pad', 'touch']) for (const s of keysOf(d, 'ps5')) assert.ok(s.trimEnd().length <= 56, s);
  for (const board of [0, 1]) { const P = menuPage({ page: 'bind', board, wait: null, seats: [], rec: {} }); assert.equal(P.rows.length, ACTS.length + 1); for (const [, , s] of P.rows) assert.ok(s.length <= 48, s); }
  bind(0, 'atk', 'KeyV'); const P = menuPage({ page: 'bind', board: 0, wait: 'atk', seats: [], rec: {} }); assert.ok(P.rows.some(([k]) => k === 'Factory')); assert.ok(P.rows.find(([k]) => k === 'Act:atk')[2].endsWith(TEXT.menu.keys.press)); back();
});
test('с автобегом подсказки меняются: клавиша бега теперь замедляет', () => {
  const g = { seats: [], rec: {}, volume: () => 1, canShake: () => false }, row = (o) => menuPage({ ...g, page: 'settings', ...o }).rows.find(([k]) => k === 'AutoRun')[2]; assert.equal(row({}), 'автобег: нет'); assert.equal(row({ autoRun: true }), 'автобег: да, SHIFT — шаг');
  for (const more of [{ pad: true }, { touch: true }, { seats: [{ dev: 'kb' }, { dev: 0 }] }]) assert.match(row({ autoRun: true, ...more }), /^автобег: да, .*шаг$/);
  for (const d of ['keyboard', 'both']) { const L = keysOf(d, 'ps5', true); assert.ok(L.some((s) => /идти шагом .*SHIFT/.test(s)) && !L.some((s) => /бежать/.test(s)), d); for (const s of L) assert.ok(s.trimEnd().length <= 56, s); }
  const P = (autoRun) => menuPage({ page: 'bind', board: 0, wait: null, autoRun, ...g }).rows.find(([k]) => k === 'Act:run')[2]; assert.match(P(false), /^бежать/); assert.match(P(true), /^идти шагом/); assert.equal(P(true).length, P(false).length);
});
test('в разговоре и за выбором у каждой половины клавиатуры свои нажатия', () => {
  const raw = new Set(['KeyW', 'KeyG', 'Space', 'ArrowDown', 'Enter', 'KeyK', 'Escape', 'Digit2']), a = seatKeys(raw, [0], true), b = seatKeys(raw, [1], true);
  assert.deepEqual([...a].sort(), ['ArrowUp', 'Digit2', 'Do:atk', 'Do:dodge', 'Escape', 'Space']); assert.deepEqual([...b].sort(), ['ArrowDown', 'Do:atk', 'Do:use', 'Enter']);
  const one = seatKeys(raw, [0, 1]); for (const k of ['ArrowUp', 'ArrowDown', 'Do:atk', 'Do:use', 'Enter', 'Space', 'Escape', 'Digit2']) assert.ok(one.has(k), k); assert.ok(seatKeys(new Set(['Ask1', 'Click']), [0, 1]).has('Ask1'), 'касания доходят');
  bind(1, 'use', 'Slash'); assert.ok(seatKeys(new Set(['Enter']), [1], true).has('Enter'), 'ENTER без хозяина — второму'); assert.ok(!seatKeys(new Set(['Enter']), [0], true).size); back();
});
test('меню слушает обе половины клавиатуры, даже переназначенные', () => {
  assert.ok(menuKeys(new Set(['KeyE'])).has('Enter') && menuKeys(new Set(['KeyS'])).has('ArrowDown')); assert.deepEqual([...menuKeys(new Set(['KeyG', 'Escape', 'Pick1']))], ['KeyG', 'Escape', 'Pick1']); assert.ok(!menuKeys(new Set(['KeyE']), ['KeyE']).has('Enter'), 'у буквы на этом экране своё дело');
  bind(0, 'down', 'KeyX'); bind(0, 'use', 'KeyF'); assert.ok(menuKeys(new Set(['KeyX'])).has('ArrowDown') && menuKeys(new Set(['KeyF'])).has('Enter')); bind(1, 'left', 'ArrowRight'); assert.deepEqual([...menuKeys(new Set(['ArrowRight']))], ['ArrowRight'], 'стрелки в меню — всегда стрелки'); back();
});
