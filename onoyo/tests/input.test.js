// Кнопки на экране телефона: что считается зажатым. Запуск из папки onoyo: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';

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
