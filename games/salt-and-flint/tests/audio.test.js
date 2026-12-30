import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAudio, cueOf, earAt } from '../js/audio/audio.js';
import { HEAT, cool, createHeat, songOf, stoke } from '../js/audio/heat.js';
import { renderSound } from '../js/audio/studio/dsp.js';
import { soundOf, vary } from '../js/audio/studio/sounds.js';
import { CHATTER, LOOPS, TABLE } from '../js/audio/table.js';
import { EventBus } from '../js/core/event-bus.js';

const PANEL = ['ui', 'select', 'order', 'refuse', 'place', 'built', 'ready', 'message', 'alarm', 'coin', 'win', 'lose', 'fell'];
const who = { me: 0, friend: (side) => side === 0 };
const recipeOf = (rule) => (typeof rule.use === 'string' ? soundOf(rule.use) : rule.use);

test('в таблице есть все имена договора и только существующие рецепты', () => {
  for (const name of [...PANEL, ...LOOPS, ...CHATTER]) assert.ok(TABLE[name], name);
  for (const rule of Object.values(TABLE)) assert.ok(recipeOf(rule).layers.length);
});

test('каждый звук не выходит за единицу и кончается без щелчка', () => {
  for (const [name, rule] of Object.entries(TABLE)) for (let k = 0; k < (rule.many ?? 1); k++) {
    const r = recipeOf(rule), out = renderSound(k ? vary(r, `${name}${k}`) : r, 22050);
    let peak = 0, step = 0; for (let i = 0; i < out.length; i++) { assert.ok(Number.isFinite(out[i]), name); peak = Math.max(peak, Math.abs(out[i])); if (i) step = Math.max(step, Math.abs(out[i] - out[i - 1])); }
    assert.ok(peak > 0.05 && peak * (rule.vol ?? 1) <= 1, `${name}: пик ${peak}`);
    if (r.loop) assert.ok(Math.abs(out.at(-1) - out[0]) <= step, `${name}: шов кольца`); else assert.ok(Math.abs(out.at(-1)) < 0.01, `${name}: щелчок ${out.at(-1)}`);
  }
});

/** Гоняет накал: rate событий в секунду с весом 0.25, пока shooting(t) истинно. */
function run(seconds, shooting, rate = 4, state = createHeat(), lengths = {}) {
  const dt = 0.05, log = []; let s = state, due = 0;
  for (let i = 1; i <= seconds / dt; i++) {
    const t = i * dt; if (shooting(t)) { due += rate * dt; while (due >= 1) { s = stoke(s, 0.25); due--; } }
    const was = s; s = cool(s, dt, lengths);
    if (was.mode !== s.mode || was.layer !== s.layer || songOf(was) !== songOf(s)) log.push({ t, mode: s.mode, layer: s.layer, song: songOf(s) });
  }
  return { s, log };
}

test('бой включается примерно через три секунды стрельбы', () => {
  const at = run(10, () => true).log.find((l) => l.mode === 'battle').t;
  assert.ok(at > 2 && at < 4.5, `включился на ${at}`);
});

test('один залп бой не включает', () => {
  assert.equal(run(30, (t) => t < 1.2, 5).s.mode, 'calm');
});

test('бой отпускает не раньше чем через 12 секунд тишины и не позже 20', () => {
  const end = 30, off = run(70, (t) => t < end).log.find((l) => l.mode === 'calm' && l.t > end);
  assert.ok(off.t - end >= 12 && off.t - end <= 20, `отпустил через ${off.t - end}`);
});

test('рваная стрельба не заставляет песни и слои мигать', () => {
  for (const [on, off] of [[1, 1], [5, 8], [3, 11], [2, 4]]) {
    const { log } = run(180, (t) => t % (on + off) < on);
    const turns = log.filter((l, i) => l.mode !== (log[i - 1]?.mode ?? 'calm'));
    for (let i = 1; i < log.length; i++) if (log[i].layer !== log[i - 1].layer && log[i].mode === log[i - 1].mode) assert.ok(log[i].t - log[i - 1].t >= HEAT.layerFor / 2 - 0.1, `${on}/${off}: слой`);
    for (let i = 1; i < turns.length; i++) assert.ok(turns[i].t - turns[i - 1].t >= HEAT.calmFor - 0.1, `${on}/${off}: ${turns[i].t - turns[i - 1].t}`);
  }
});

test('в тишине слой 1, иногда 0; calm и night меняются через паузу', () => {
  const { log } = run(600, () => false, 0, createHeat(), { calm: 200, night: 40 });
  assert.deepEqual([...new Set(log.map((l) => l.layer))].sort(), [0, 1]);
  const changes = log.filter((l, i) => l.song !== (i ? log[i - 1].song : 'calm'));
  assert.deepEqual(changes.slice(0, 4).map((l) => l.song), [null, 'night', null, 'calm']);
  const [gap, night] = changes;
  assert.ok(Math.abs(gap.t - 200) < 0.2 && Math.abs(night.t - gap.t - HEAT.gap) < 0.2);
});

test('события говорят, чьё это', () => {
  const name = (event, data) => cueOf(event, data, who)?.name;
  assert.equal(name('battle:shot', { side: 0, kind: 'archer' }), 'shot');
  assert.equal(name('battle:shot', { side: 1, kind: 'archer' }), 'foeShot');
  assert.equal(name('battle:shot', { side: 0, kind: 'crossbow', heavy: true }), 'plasma');
  assert.equal(name('battle:shot', { side: 1, kind: 'iskra' }), 'foeTwin');
  assert.equal(name('battle:shot', { side: 0 }), 'turret');
  assert.equal(name('battle:shot', { side: 1, kind: 'trebuchet', stone: true }), 'foeMortar');
  assert.equal(name('battle:death', { side: 0 }), 'lost');
  assert.equal(name('battle:death', { side: 1 }), 'down');
  assert.equal(name('building:done', { side: 0, kind: 'house' }), 'built');
  assert.equal(name('building:done', { side: 0, kind: 'wall' }), undefined);
  assert.equal(name('building:hurt', { side: 1 }), undefined);
  assert.equal(name('building:lost', { side: 0, kind: 'road' }), undefined);
  for (const event of ['battle:hit', 'battle:deflect', 'battle:blast', 'battle:crash', 'people:came', 'people:left', 'economy:hunger', 'side:fell', 'bot:says', 'ui:refused']) assert.ok(TABLE[name(event, { side: 0 })], event);
});

test('слух по месту на экране', () => {
  assert.deepEqual(earAt(500, 300, 1000, 600), { vol: 1, pan: 0 });
  assert.ok(earAt(0, 300, 1000, 600).pan < 0);
  assert.ok(earAt(1400, 300, 1000, 600).vol < 1);
  assert.equal(earAt(5000, 300, 1000, 600), null);
});

test('без AudioContext всё молчит и не падает, предупреждение одно', (t) => {
  const warn = t.mock.method(console, 'warn', () => {}), bus = new EventBus(), audio = createAudio({ sound: 8, music: 8 }, {});
  audio.scene('match'); audio.play('ui'); audio.start(); audio.start(); audio.apply();
  const off = audio.listen(bus, { me: 0, ear: () => ({ vol: 1, pan: 0 }) });
  bus.emit('battle:shot', { x: 1, y: 1, side: 0, kind: 'archer' }); audio.beat(0.016); audio.beat(NaN); audio.sleep(true); audio.sleep(false); audio.scene('win'); off();
  assert.equal(warn.mock.callCount(), 1);
});

/** Подделка Web Audio: хватает для звуков, считает запуски. */
function fakeContext(t) {
  const made = { starts: 0 }, param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (more) => ({ connect: (to) => to, disconnect() {}, ...more });
  class Fake {
    constructor() { this.state = 'running'; this.sampleRate = 8000; this.currentTime = 1; this.destination = node(); }
    createGain() { return node({ gain: param() }); }
    createStereoPanner() { return node({ pan: param() }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
    createBufferSource() { return node({ start: () => { made.starts++; }, stop() {} }); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  globalThis.AudioContext = Fake; t.after(() => delete globalThis.AudioContext); t.mock.timers.enable({ apis: ['setTimeout'] });
  return made;
}

test('события звучат только там, где их слышно; тревога не частит', (t) => {
  const made = fakeContext(t), bus = new EventBus(), set = { sound: 8, music: 0 }, audio = createAudio(set, {});
  audio.start(); let heard = null; audio.listen(bus, { me: 0, ear: () => heard });
  const after = (event, data) => { const was = made.starts; bus.emit(event, data); return made.starts - was; };
  assert.equal(after('battle:shot', { x: 1, y: 1, side: 1, kind: 'archer' }), 0);
  assert.equal(after('building:lost', { x: 1, y: 1, side: 0, kind: 'house' }), 1);
  heard = { vol: 1, pan: 0.5 };
  assert.equal(after('battle:deflect', { x: 1, y: 1, side: 0 }), 1);
  assert.equal(after('building:hurt', { side: 0 }), 1);
  assert.equal(after('building:hurt', { side: 0 }), 0);
  set.sound = 0; audio.apply();
  assert.equal(after('battle:blast', { x: 1, y: 1, side: 0 }), 0);
});

test('шум места идёт только в матче', (t) => {
  const made = fakeContext(t), audio = createAudio({ sound: 8, music: 8 }, {});
  audio.scene('match'); audio.start(); for (let i = 0; i < 80; i++) t.mock.timers.tick(20);
  assert.equal(made.starts, LOOPS.length);
});
