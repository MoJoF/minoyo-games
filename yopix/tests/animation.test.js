import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { between, framesOf, onionFrames, playOrder } from '../js/animation.js';
import { EventBus } from '../js/bus.js';
import { loadCore } from '../js/core.js';
import { Player } from '../js/player.js';
import { Project } from '../js/project.js';

const core = await loadCore(readFileSync(new URL('../core.wasm', import.meta.url)));

function open() {
  const bus = new EventBus();
  return { bus, project: new Project(core.create({ name: 'Проба', width: 2, height: 1, mode: 'rgba', palette: [], layer: 'Слой' }), bus) };
}

test('порядок кадров', () => {
  assert.deepEqual(playOrder([1, 2, 3], 'forward'), [1, 2, 3]);
  assert.deepEqual(playOrder([1, 2, 3], 'reverse'), [3, 2, 1]);
  assert.deepEqual(playOrder([1, 2, 3, 4], 'ping_pong'), [1, 2, 3, 4, 3, 2]);
  assert.deepEqual(playOrder([1, 2], 'ping_pong'), [1, 2]);
  assert.deepEqual(playOrder([1], 'ping_pong'), [1]);
  const frames = [5, 3, 8, 1].map((id) => ({ id }));
  assert.deepEqual(framesOf(frames, null), [5, 3, 8, 1]);
  assert.deepEqual(framesOf(frames, { from: 3, to: 8 }), [3, 8]);
  assert.deepEqual(between([5, 3, 8, 1], 8, 5), [5, 3, 8]);
});

test('соседние кадры: дальние первыми, за края не выходят', () => {
  const near = onionFrames([5, 3, 8, 1], 3, 2, 2).map(({ id, side, distance }) => [id, side, distance]);
  assert.deepEqual(near, [[1, 'after', 2], [5, 'before', 1], [8, 'after', 1]]);
  assert.deepEqual(onionFrames([5], 5, 3, 3), []);
});

test('отрезок таймлайна тянется от места, где начат', () => {
  const { project } = open();
  project.run([{ type: 'create_frame' }, { type: 'create_frame' }, { type: 'create_layer', name: 'Верх' }]);
  const [a, b, c] = project.info.frames.map((frame) => frame.id), [low, high] = project.info.layers.map((layer) => layer.id);
  project.select({ frame: b, layer: high });
  project.select({ frame: a, layer: low, extend: true });
  assert.deepEqual(project.cells, { layers: [low, high], frames: [a, b] });
  project.select({ frame: c, extend: true });
  assert.deepEqual(project.cells, { layers: [low, high], frames: [b, c] });
  project.select({ frame: c });
  assert.deepEqual(project.cells, { layers: [low], frames: [c] });
});

test('проигрывание: порядок, длительность, повторы и остановка', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { bus, project } = open(), shown = [];
  project.run([{ type: 'create_frame', duration_ms: 50 }, { type: 'create_frame', duration_ms: 30 }]);
  const [a, b, c] = project.info.frames.map((frame) => frame.id);
  const { created: [tag] } = project.run([{ type: 'create_tag', name: 'Шаг', from: b, to: c, repeat: 2 }]);
  const player = new Player({ bus, session: { get: () => 'forward' }, renderer: { film: (picture) => shown.push(picture) }, pictures: { get: (frame) => frame }, current: () => project });
  const pass = (ms) => { now += ms; t.mock.timers.tick(ms); };
  player.play();
  pass(100); pass(50); pass(30);
  assert.deepEqual(shown, [a, b, c, a]);
  player.toggle();
  pass(500);
  assert.deepEqual(shown.splice(0), [a, b, c, a, null]);
  project.playTag = tag.id;
  player.play();
  pass(50); pass(30); pass(50); pass(30);
  assert.deepEqual(shown.splice(0), [b, c, b, c, null], 'повторы кончились');
  assert.equal(player.playing, false);
  player.play();
  bus.emit('pointer:pressed');
  assert.equal(player.playing, false, 'начали рисовать');
});
