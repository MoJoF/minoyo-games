// Кнопки на экране телефона и клавиатура: что считается зажатым, что нажатым. Запуск из папки onoyo: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTORY } from '../js/keys.js';

const on = { win: {}, cv: {} }, listen = (o) => (t, f) => { (o[t] ||= []).push(f); };
let now = 0;
Object.assign(globalThis, { addEventListener: listen(on.win), matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ getPropertyValue: () => '0' }), document: { documentElement: {} } });
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true }); Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
const { createInput, touchLayout } = await import('../js/input.js');
const inp = createInput({ clientWidth: 800, clientHeight: 400, addEventListener: listen(on.cv), focus() {} }), spot = (id) => touchLayout(800, 400, { story: true }).buttons.find((b) => b.id === id);
const down = (id, finger = 1) => { const b = spot(id); for (const f of on.cv.pointerdown) f({ pointerType: 'touch', pointerId: finger, clientX: b.x, clientY: b.y, preventDefault() {} }); };
const up = (finger = 1, type = 'pointerup') => { for (const f of on.win[type]) f({ type, pointerType: 'touch', pointerId: finger, clientX: 0, clientY: 0 }); };
const step = (ms = 400) => { now += ms; inp.poll(); return inp.takeOnce(); };
inp.playing = inp.story = true;

test('поговорили кнопкой удара — удар не остаётся зажатым', () => {
  inp.near = true; down('atk'); let c = inp.takeOnce(); assert.ok(c.use && !c.atk);
  inp.near = false; inp.playing = false; up(); inp.playing = true; assert.equal(inp.held.size, 0);
  for (let i = 0; i < 5; i++) { c = step(); assert.ok(!c.atk && !c.use); }
});

test('палец всё ещё на кнопке после разговора — ударов нет, пока не нажать заново', () => {
  inp.near = true; down('atk'); step(0); inp.near = false; assert.ok(!step().atk); up(); down('atk'); assert.ok(step(0).atk, 'новое нажатие'); assert.ok(step().atk, 'удержание продолжает серию'); up(); assert.ok(!step().atk);
});

test('два пальца на кнопках: отпустили один — второй держит', () => {
  down('block', 1); down('atk', 2); step(0); up(2); assert.deepEqual([...inp.held], ['block']); down('block', 3); up(1); inp.poll(); assert.ok(inp.block); up(3, 'pointercancel'); inp.poll(); assert.ok(!inp.block);
});

test('стик стоит на месте: палец уходит далеко, а основание не едет следом', () => {
  const S = touchLayout(800, 400, { story: true }).stick, go = (list, type, x, y) => { for (const f of list) f({ type, pointerType: 'touch', pointerId: 7, clientX: x, clientY: y, preventDefault() {} }); };
  go(on.cv.pointerdown, 'pointerdown', S.x + 10, S.y); assert.ok(inp.stick.x === S.x && inp.stick.y === S.y, 'основание не под пальцем, а на своём месте');
  go(on.cv.pointermove, 'pointermove', S.x + 200, S.y); inp.poll(); assert.ok(inp.stick.x === S.x && inp.lx > 0.99 && inp.run, 'вправо до упора — бег');
  go(on.cv.pointermove, 'pointermove', S.x - 30, S.y); inp.poll(); assert.ok(inp.lx < -0.5 && !inp.run, 'назад через середину — сразу влево, шагом');
  go(on.cv.pointermove, 'pointermove', S.x, S.y); inp.poll(); assert.equal(inp.lx, 0); go(on.win.pointerup, 'pointerup', S.x, S.y); assert.equal(inp.stick, null);
});

const key = (type, code, more = {}) => { for (const f of on.win[type]) f({ code, target: { tagName: 'CANVAS' }, preventDefault() {}, ...more }); }, press = (code) => key('keydown', code), free = (code) => key('keyup', code);
test('мышь в игре не делает ничего', () => {
  inp.takeOnce(); inp.takeUi(); const e = { pointerType: 'mouse', pointerId: 9, button: 0, buttons: 3, clientX: 400, clientY: 200, preventDefault() {} };
  for (const f of on.cv.pointerdown) f({ ...e, type: 'pointerdown' }); for (const f of on.cv.pointermove) f({ ...e, type: 'pointermove', clientX: 700 }); inp.poll(); assert.ok(!inp.block && !inp.lx && !inp.ly); for (const f of on.win.pointerup) f({ ...e, type: 'pointerup', buttons: 0 });
  assert.ok(!Object.values(inp.takeOnce()).some(Boolean)); assert.equal(inp.takeUi().size, 0); assert.ok(!on.cv.wheel, 'и колесо тоже');
});
test('один играет любой половиной клавиатуры', () => {
  for (const K of FACTORY) {
    press(K.up); press(K.run); press(K.block); inp.poll(); assert.ok(inp.ly === 1 && inp.run && inp.block); for (const a of ['up', 'run', 'block']) free(K[a]); inp.poll(); assert.ok(!inp.ly && !inp.run && !inp.block);
    for (const a of ['atk', 'dodge', 'skill', 'ult', 'use', 'heal', 'swap']) { press(K[a]); free(K[a]); const c = inp.takeOnce(); assert.deepEqual(Object.keys(c).filter((k) => c[k]), [a], K[a]); }
  }
});
test('автобег: бежим сразу, SHIFT замедляет до шага, а стик слегка — это по-прежнему шаг', () => {
  const [A, B] = FACTORY, go = (run, why) => { inp.poll(); assert.equal(inp.run, run, why); }, stick = (d) => { inp.stick = { dx: d, dy: 0 }; };
  press(A.up); go(false, 'по умолчанию шаг'); stick(0.7); go(false, 'и на стике'); inp.stick = null;
  inp.auto = true; go(true, 'бежит сама'); for (const K of [A, B]) { press(K.run); go(false, 'SHIFT — шаг'); free(K.run); go(true); } stick(0.7); go(true); stick(0.4); go(false, 'стик слегка'); inp.stick = null; free(A.up);
  inp.split = true; press(B.run); inp.poll(); assert.ok(inp.boards[0].run && !inp.boards[1].run, 'за общим столом каждый замедляет себя'); free(B.run); inp.split = false;
  navigator.getGamepads = () => [{ index: 0, id: '', connected: true, mapping: 'standard', axes: [tilt, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }]; let tilt = 0;
  for (const [t, auto, run] of [[0.72, false, false], [1, false, true], [0.72, true, true], [0.45, true, false]]) { tilt = t; inp.auto = auto; go(run, `геймпад ${t}`); assert.equal(inp.pads.get(0).run, run); } delete navigator.getGamepads; inp.auto = false; inp.poll(); assert.ok(!inp.run && !inp.boards[0].run);
});
test('двое за одной клавиатурой друг другу не мешают', () => {
  const [A, B] = FACTORY; inp.split = true; press(A.right); press(A.atk); press(B.left); press(B.block); press(B.skill); inp.poll();
  assert.equal(inp.boards[0].lx, 1); assert.equal(inp.boards[1].lx, -1); assert.ok(!inp.boards[0].block && inp.boards[1].block);
  const a = inp.takeBoard(0), b = inp.takeBoard(1); assert.ok(a.atk && !a.skill && !b.atk && b.skill); assert.ok(!inp.takeBoard(0).atk, 'нажатие срабатывает один раз');
  for (const c of [A.right, A.atk, B.left, B.block, B.skill]) free(c); inp.poll(); assert.ok(!inp.boards[0].lx && !inp.boards[1].lx); inp.split = false;
});
test('SHIFT не залипает, если система не сказала, что его отпустили', () => {
  press('ShiftLeft'); press('ShiftRight'); inp.poll(); assert.ok(inp.boards[0].run && inp.boards[1].run); free('ShiftRight'); key('keydown', 'KeyW', { shiftKey: false }); inp.poll(); assert.ok(!inp.boards[0].run); free('KeyW');
});
test('пока ждём новую клавишу, нажатие уходит только туда', () => {
  inp.takeOnce(); inp.takeUi(); const got = []; inp.capture = (c) => got.push(c); press('KeyG'); press('Escape'); inp.capture = null; assert.deepEqual(got, ['KeyG', 'Escape']); assert.ok(!inp.takeOnce().atk); assert.equal(inp.takeUi().size, 0);
});
