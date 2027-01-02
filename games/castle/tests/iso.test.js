import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depth, project, unproject } from '../tools/iso.js';
import { createCamera } from '../tools/camera.js';

test('центры и внутренние точки ромбов 32×16 выбирают исходную клетку', () => {
  assert.deepEqual(project(1, 0), [16, 8]);
  assert.deepEqual(project(0, 1), [-16, 8]);
  for (let x = -24; x < 24; x++) for (let y = -24; y < 24; y++) {
    const [u, v] = project(x, y);
    for (const [dx, dy] of [[0, 0], [-15, 0], [15, 0], [0, 7], [0, -7]]) {
      assert.deepEqual(unproject(u + dx, v + dy), [x, y]);
    }
  }
});

test('на границе выбирается больший индекс, включая границы отрицательных клеток', () => {
  assert.deepEqual(unproject(8, 4), [1, 0]);
  assert.deepEqual(unproject(-8, -4), [0, 0]);
  assert.deepEqual(unproject(-16, 0), [0, 1]);
  assert.deepEqual(unproject(0, 8), [1, 1]);
});

test('между рабочими по обе стороны замка сначала рисуется дальний', () => {
  const castle = depth(2, 2, 3);
  assert.ok(depth(1, 3) < castle);
  assert.ok(depth(5, 3) > castle);
  assert.equal(castle, depth(3, 3));
});

/** Эмулирует холст со смещением от начала окна и с двойным разрешением.
 * @returns {object} Камера, указатели, клавиатура и переключатели панели. */
function stand() {
  const win = new EventTarget(), canvas = new EventTarget();
  win.navigator = {};
  const ownerDocument = { defaultView: win, querySelector: () => canvas.dialog };
  Object.assign(canvas, {
    width: 800, height: 400, clientWidth: 400, clientHeight: 200, style: {}, ownerDocument,
    getBoundingClientRect: () => ({ left: 50, top: 20, width: 400, height: 200 }),
    setPointerCapture() {},
  });
  const emit = (target, type, data) => target.dispatchEvent(Object.assign(new Event(type), data));
  const pointer = (type, pointerId, clientX, clientY, deltaY) =>
    emit(canvas, type, { pointerId, clientX, clientY, button: 0, deltaY });
  const key = (code, type = 'keydown') => emit(win, type, { code });
  return { canvas, win, camera: createCamera(canvas), pointer, key };
}

test('центр холста, пределы, колесо под курсором, перенос и сброс', () => {
  const { camera, pointer } = stand();
  assert.deepEqual(camera.screen(0, 0), [200, 100]);
  pointer('wheel', 1, 350, 170, -1);
  assert.deepEqual(camera.screen(50, 25), [300, 150]);
  assert.equal(camera.zoom, 2.5);
  camera.setZoom(10);
  assert.equal(camera.zoom, 4);
  camera.setZoom(0);
  assert.equal(camera.zoom, 0.5);
  camera.reset();
  pointer('pointerdown', 1, 250, 120);
  pointer('pointermove', 1, 280, 100);
  pointer('pointercancel', 1);
  pointer('pointermove', 1, 350, 100);
  assert.deepEqual(camera.screen(0, 0), [230, 80]);
  camera.destroy();
  pointer('wheel', 1, 250, 120, -1);
  assert.equal(camera.zoom, 2);
});

test('два пальца сохраняют привязку к середине жеста, один продолжает перенос', () => {
  const { pointer, camera } = stand();
  pointer('pointerdown', 1, 250, 120);
  pointer('pointerdown', 2, 300, 120);
  pointer('pointermove', 2, 350, 120);
  assert.equal(camera.zoom, 4);
  assert.deepEqual(camera.screen(12.5, 0), [250, 100]);
  pointer('pointerup', 1);
  pointer('pointermove', 2, 370, 145);
  assert.deepEqual(camera.screen(12.5, 0), [270, 125]);
  camera.destroy();
});

test('запасная клавиша, сброс при потере фокуса, скрытый холст и диалог', () => {
  const { canvas, win, key, camera, pointer } = stand();
  key('ArrowRight');
  key('KeyD');
  key('KeyD', 'keyup');
  camera.update(0.1);
  assert.equal(camera.x, 20);
  win.dispatchEvent(new Event('blur'));
  camera.update(0.1);
  assert.equal(camera.x, 20);
  for (const field of ['dialog', 'hidden']) {
    canvas[field] = true;
    key('KeyS');
    pointer('wheel', 0, 200, 120, -1);
    canvas[field] = false;
    camera.update(0.1);
    assert.equal(camera.y, 0);
    assert.equal(camera.zoom, 2);
  }
  camera.destroy();
});

test('правый стик и триггеры, отключение и повторное подключение', () => {
  const { camera, win } = stand();
  const pad = { mapping: 'standard', connected: true, axes: [1, 1, 0.01, -1], buttons: [] };
  pad.buttons[6] = { value: 0 };
  pad.buttons[7] = { value: 1 };
  win.navigator.getGamepads = () => [null, pad];
  camera.update(0.5);
  assert.deepEqual([camera.x, camera.y, camera.zoom], [0, -100, 4]);
  pad.connected = false;
  camera.update(0.5);
  assert.equal(camera.y, -100);
  pad.connected = true;
  pad.buttons[6] = { value: 1 };
  pad.buttons[7] = { value: 0 };
  camera.update(0.5);
  assert.equal(camera.zoom, 2);
  camera.destroy();
});
