// Кнопки на экране телефона: что считается зажатым. Запуск из папки onoyo: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEXT } from '../js/text.js';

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

/** Мышь: кнопки приходят разом, как в браузере, — 1 левая, 2 правая, 4 колесо. */
const mouse = (type, buttons, x = 0, y = 0) => { for (const f of (type === 'pointerup' ? on.win : on.cv)[type]) f({ type, pointerType: 'mouse', pointerId: 9, button: buttons & 2 ? 2 : 0, buttons, clientX: x, clientY: y, preventDefault() {} }); };
test('правая кнопка мыши крутит камеру, а рядом с врагом ещё и держит блок', () => {
  inp.war = false; inp.drag = inp.lift = 0; mouse('pointerdown', 2, 100, 100); inp.poll(); assert.ok(!inp.block, 'врагов нет — блок ни к чему'); mouse('pointermove', 2, 103, 100); assert.equal(inp.drag, 0, 'дрогнула рука — ещё не поворот');
  mouse('pointermove', 2, 160, 100); assert.equal(inp.drag, 60); assert.ok(inp.mouse.swing); mouse('pointermove', 2, 160, 140); assert.equal(inp.lift, 40, 'вверх и вниз — наклон');
  inp.war = true; inp.poll(); assert.ok(inp.block, 'враг близко — та же кнопка держит блок'); mouse('pointerup', 0); inp.poll(); assert.ok(!inp.block && !inp.mouse.swing); mouse('pointermove', 0, 300, 100); assert.equal(inp.drag, 60, 'отпустили — камера стоит');
});
test('правая зажата — левая всё равно бьёт, и наоборот', () => {
  inp.takeOnce(); mouse('pointerdown', 2, 10, 10); mouse('pointermove', 3, 10, 10); assert.ok(inp.takeOnce().atk, 'удар при зажатой правой'); mouse('pointermove', 2, 10, 10); assert.ok(!inp.takeOnce().atk); inp.poll(); assert.ok(inp.block); mouse('pointerup', 0);
  mouse('pointerdown', 1); assert.ok(inp.takeOnce().atk); mouse('pointermove', 3); inp.poll(); assert.ok(inp.block, 'блок при зажатой левой'); mouse('pointerup', 0); inp.poll(); assert.ok(!inp.block);
});
test('Q — ульта, E — поговорить; камеру клавиши не крутят', () => {
  const key = (code) => { for (const f of on.win.keydown) f({ code, target: { tagName: 'CANVAS' }, preventDefault() {} }); }; inp.takeOnce();
  key('KeyQ'); inp.poll(); assert.ok(inp.takeOnce().ult); assert.equal(inp.turn, 0); key('KeyE'); inp.poll(); assert.ok(inp.takeOnce().use); assert.equal(inp.turn, 0); assert.equal(TEXT.buttons.ult[0], 'Q');
});
