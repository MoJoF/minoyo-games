// Beyond the Void: запуск, главный цикл и экраны. Правила — flight/, картинка — render/, слова — ../texts.js.
import { TEXT as CARD } from '../../../card/text.js';
import { createCardWindow } from '../../../card/window.js';
import { TEXT } from '../texts.js';
import { createSound } from './audio/sound.js';
import { advance, STEP } from './core/clock.js';
import { createEventBus } from './core/event-bus.js';
import { across, clamp, cross, dot, mix, unit } from './core/vector.js';
import { BODIES } from './data/bodies.js';
import { CAMP } from './data/camp.js';
import { between, gaze, look, start, speedOf, step } from './flight/drift.js';
import { ACTIONS, defaults, PAD, rebind } from './input/bindings.js';
import { createInput } from './input/input.js';
import { makeCamera, tallFor } from './render/camera.js';
import { parseGlb } from './render/glb.js';
import { route, summary } from './render/measure.js';
import { createPlanetRenderer } from './render/planet.js';
import { settle } from './render/quality.js';
import { fresh, load, readSave, store } from './saves/saves.js';
import { height } from './terrain/surface.js';
import { createHud } from './ui/hud.js';
import { createMenu } from './ui/menu.js';

const $ = (id) => document.getElementById(id), canvas = $('view'), T = TEXT;
const save = load(), bus = createEventBus(), sound = createSound(save.set), menu = createMenu($('menu'), $('live'), sound, T.menu.paused), input = createInput(canvas, save.set, bus);
const hud = createHud($('hud'), T, { pause: () => pause(), hold: input.hold });
const view = createPlanetRenderer(canvas, { lost: () => hud.tell(T.trouble.lost, 0, true), back: () => hud.tell('', 0), broken: (m) => hud.tell(T.trouble.broken(m), 0, true) });
const SUN = unit([0.62, -0.72, 0.42]), NIGHT = 0.12;      // свет в полёте; яркость звёзд рядом с освещённой планетой
let screen = 'title', last = 0, rest = 0, was = save.at, stored = 0, auto = input.kind === 'touch' ? 'mid' : 'high', frames = [], test = null, card = null;

const keep = () => { if (!store(save)) bus.emit('save:failed'); };
bus.on('save:failed', () => hud.tell(T.trouble.save, performance.now()));
const setQuality = () => { frames = []; view.setQuality(save.set.quality === 'auto' ? auto : save.set.quality); };

// ---------------------------------------------------------------- экраны
function title() {
  screen = 'title'; input.playing = false; hud.show(false);
  menu.show({ brand: T.name, home: true, items: [save.begun && { text: T.menu.resume, act: play }, { text: T.menu.begin, act: () => (save.begun ? again() : begin()) }, { text: T.menu.settings, act: () => settings(title) }, { text: T.menu.card, act: () => memory(title) }].filter(Boolean) });
}
function again() { screen = 'again'; menu.show({ title: T.again.title, text: T.again.text, back: title, items: [{ text: T.again.no, act: title }, { text: T.again.yes, act: begin, warn: true }] }); }
function begin() { const { set } = save; Object.assign(save, fresh(), { set, begun: true }); play(); }
function play() { screen = 'play'; menu.hide(); hud.show(true); input.playing = true; input.grab(); was = save.at; rest = 0; frames = []; teach(); keep(); }
function pause(why = '') {
  if (screen !== 'play') return; screen = 'pause'; input.playing = false; hud.show(false); keep();
  menu.show({ title: T.menu.paused, text: why, back: play, items: [{ text: T.menu.resume, act: play }, { text: T.menu.settings, act: () => settings(pauseAgain) }, { text: T.menu.card, act: () => memory(pauseAgain) }, { text: T.menu.title, act: title }] });
}
const pauseAgain = () => { screen = 'play'; pause(); };
const cycle = (list, now, way) => list[(list.indexOf(now) + way + list.length) % list.length];
function settings(from, at = 0) {
  screen = 'settings'; const { set } = save, change = (i, key, next) => ({ act: () => { set[key] = next(1); done(i, key); }, turn: (way) => { set[key] = next(way); done(i, key); } });
  const done = (i, key) => { if (key === 'quality') setQuality(); bus.emit('settings:changed', { key }); keep(); settings(from, i); }, back = () => from();
  menu.show({ title: T.set.title, at, back, items: [
    { text: T.set.sound(set.sound), ...change(0, 'sound', (w) => (set.sound + w + 11) % 11) }, { text: T.set.sens(set.sens), ...change(1, 'sens', (w) => (set.sens - 1 + w + 10) % 10 + 1) },
    { text: T.set.invert(set.invert), ...change(2, 'invert', () => !set.invert) }, { text: T.set.lefty(set.lefty), ...change(3, 'lefty', () => !set.lefty) },
    { text: T.set.quality(set.quality), ...change(4, 'quality', (w) => cycle(['auto', 'low', 'mid', 'high'], set.quality, w)) },
    { text: T.set.keys, act: () => buttons('keys', () => settings(from, 5)) }, { text: T.set.pad, act: () => buttons('pad', () => settings(from, 6)) },
    { text: T.set.measure, act: () => measure(() => settings(from, 7)) }, { text: T.menu.back, act: back }] });
}
const keyName = (code) => T.key[code] ?? (/^Numpad\d$/.test(code) ? T.numpad(code.at(-1)) : code.replace(/^(Key|Digit)/, '')), named = (device) => Object.fromEntries((device === 'pad' ? Object.keys(PAD) : ACTIONS).map((a) => [a, device === 'pad' ? T.pads[input.brand][save.set.bind.pad[a]] : keyName(save.set.bind.keys[a][0])]));
function buttons(device, back, at = 0, waiting = '', text = '') {
  screen = 'buttons'; const names = named(device), list = Object.keys(names), leave = () => { input.listen(device, null); back(); };
  const ask = (a, i) => { buttons(device, back, i, a, device === 'pad' && !input.padded ? T.bind.noPad : ''); input.listen(device, (code) => { const next = code === null ? save.set.bind : rebind(save.set.bind, device, a, code); if (next) { save.set.bind = next; keep(); } buttons(device, back, i, '', next ? '' : T.bind.refused); }); };
  menu.show({ title: T.bind[device], text, at, back: leave, items: [...list.map((a, i) => ({ text: T.bind.row(T.action[a], waiting === a ? T.bind.wait : names[a]), act: () => ask(a, i) })), { text: T.bind.reset, act: () => { input.listen(device, null); save.set.bind = { ...save.set.bind, [device]: defaults()[device] }; keep(); buttons(device, back, list.length); } }, { text: T.menu.back, act: leave }] });
}
function memory(from) {
  screen = 'card';
  card ||= createCardWindow({
    game: 'BEYONDTHEVOID', words: { ...CARD, hand: T.card.hand }, look: { cover: 'icons/icon.svg', size: T.card.size, stripe: '#5fb3d9' }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 },
    read: () => (save.begun ? { text: JSON.stringify(save), lines: T.card.lines(save), tag: 'save' } : null), parse: readSave, about: T.card.about,
    write: (s) => { Object.assign(save.set, s.set); Object.assign(save, s, { set: save.set }); was = save.at; setQuality(); return store(save); },
  });
  menu.show({ title: T.menu.card, body: card.root, back: from, items: [{ text: T.menu.back, act: from }] }); card.open();
}
function measure(back, text = T.measure.about) {
  screen = 'measure'; menu.show({ title: T.measure.title, text, back, items: [{ text: T.measure.go, act: () => { screen = 'test'; menu.hide(); const at = start(); test = { from: performance.now(), frames: [], at: { ...at, pitch: 0 }, back }; } }, { text: T.menu.back, act: back }] });
}
function stop() { const { back } = test; test = null; measure(back, T.measure.none); }
function teach() { const { kind } = input; hud.teach(kind === 'touch' ? T.hint.touch(save.set.lefty) : T.hint[kind](named(kind)), performance.now()); }
bus.on('input:device', () => { if (screen === 'play') teach(); });

// ---------------------------------------------------------------- картинка
const groundAt = (body, up) => body.terrain.radius + height(up[0], up[1], up[2], body.terrain);
/** Корабль на стоянке: низ на среднем грунте под четырьмя опорами, нос повёрнут к месту, откуда начинается полёт. */
const parked = (() => {
  const body = BODIES[CAMP.body], { up } = CAMP, front = across(mix(start().ahead, -1, up, 0), up), side = cross(up, front), z = unit(mix(front, 0.82, side, -0.57)), x = cross(up, z), { radius } = body.terrain;
  const feet = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => groundAt(body, unit(mix(mix(up, 1, x, a * 4.7 / radius), 1, z, b * 4.7 / radius)))), r = feet.reduce((a, b) => a + b) / 4;
  return [{ name: 'ship', at: up.map((v) => v * r), turn: { x, y: up, z } }];
})();
async function loadShip() {
  try { const answer = await fetch('assets/models/ship.glb'); if (!answer.ok) throw new Error(`ответ ${answer.status}`); await view.models.add('ship', parseGlb(await answer.arrayBuffer())); }
  catch (error) { console.error(error); hud.tell(T.trouble.ship(error.message), performance.now()); }
}
/** Вид наблюдателя. down — смотреть чуть ниже горизонта на любой высоте: так идёт замер. */
function follow(body, s, down = false) {
  const land = groundAt(body, s.up), r = land + s.high, aspect = view.aspect(); return makeCamera(s.up.map((v) => v * r), gaze(down ? { ...s, pitch: -0.03 } : s, body.terrain.radius), s.up, tallFor(aspect), aspect);
}
/** Главное меню: Луна справа, на стоячем экране сверху; граница дня и ночи медленно ползёт. */
function orbit(now) {
  const aspect = view.aspect(), wide = aspect > 1, tall = wide ? 0.17 : 0.34, eye = [0, 0, wide ? 1.02e7 : 1.12e7], a = 0.35 + now / 240000, side = wide ? -tall * aspect * 0.42 : 0, low = wide ? 0 : -tall * 0.42, ahead = unit([side, low, -1]);   // издалека и с узким углом: иначе перспектива тянет шар в яйцо
  return { scene: { body: BODIES.moon, sun: unit([Math.cos(a), 0.18, Math.sin(a) * 0.45]), bright: 1.25, stars: NIGHT, sharp: 60, even: 4 }, cameras: [makeCamera(eye, ahead, [0, 1, 0], tall, aspect)] };
}
/** Экспозиция: на ночной стороне камера светлеет, звёзды проступают, и видно слабый отсвет грунта. */
const flying = (body, camera, sun = SUN) => { const dark = clamp(-0.1 - dot(unit(camera.eye), sun) * 3, 0, 1); return { scene: { body, sun, bright: body.look.bright * (1 + 5 * dark), stars: NIGHT * (3 + 4 * dark), models: body.id === CAMP.body ? parked : undefined }, cameras: [camera] }; };

// ---------------------------------------------------------------- главный цикл
function fly(dt, now) {
  const [yaw, pitch] = input.turned(); if (yaw || pitch) { save.at = { ...save.at, ...look(save.at, yaw, pitch, BODIES[save.at.body].terrain.radius) }; was = { ...was, ahead: save.at.ahead, pitch: save.at.pitch }; }
  const due = advance(rest, dt); rest = due.rest; for (let i = 0; i < due.steps; i++) { was = save.at; save.at = step(save.at, input.wish, BODIES[save.at.body].terrain.radius, STEP); save.seconds += STEP; }
  const at = between(was, save.at, due.blend); if (now - stored > 5000) { stored = now; keep(); }
  hud.draw({ high: at.high, speed: speedOf(at, input.wish.fast), kind: input.kind, lefty: save.set.lefty, stick: input.stick });
  return flying(BODIES[at.body], follow(BODIES[at.body], at));
}
function trial(dt, now) {
  const t = (now - test.from) / 1000, { high, pace, over } = route(t), { at } = test, turn = pace * dt / BODIES.mars.terrain.radius, side = cross(at.ahead, at.up);
  test.at = { ...at, high, up: unit(mix(at.up, 1, at.ahead, turn)), ahead: unit(cross(at.up, side)) }; if (dt && t > 0.3) test.frames.push(dt * 1000);
  const shot = flying(BODIES.mars, follow(BODIES.mars, test.at, true), unit(mix(mix(at.up, 0.45, at.ahead, 0.35), 1, side, -0.8))); if (!over) return shot;
  const { back } = test, s = view.stats, result = { ...summary(test.frames), cost: +view.cost(shot.scene, shot.cameras).toFixed(1), size: s.size, memory: Math.round(s.memory), gpu: s.gpu }; test = null; measure(back, T.measure.done(result)); return shot;
}
function frame(now) {
  requestAnimationFrame(frame); if (screen !== 'play' && !test && !view.waiting && now - last < 30) return;   // в меню хватает 30 кадров в секунду, пока ничего не строится
  const real = (now - last) / 1000 || 0, dt = Math.min(0.1, real); last = now; input.poll(dt); hud.tick(now);
  for (const k of input.take()) { if (test) { if (/menu|back|unplugged/.test(k)) stop(); } else if (screen === 'play') { if (k === 'menu' || k === 'unplugged') { pause(k === 'menu' ? '' : T.trouble.unplugged); break; } } else if (k === 'pause') { if (screen === 'pause') { play(); break; } } else menu.nav(k === 'menu' ? 'back' : k); }
  const shot = test ? trial(real, now) : screen === 'play' ? fly(dt, now) : screen === 'title' || !save.begun ? orbit(now) : flying(BODIES[save.at.body], follow(BODIES[save.at.body], save.at));
  view.draw(shot.scene, shot.cameras);
  if (screen === 'play' && save.set.quality === 'auto') { frames.push(real * 1000); if (frames.length >= 120) { const next = settle(auto, frames); frames = []; if (next !== auto) { auto = next; setQuality(); } } }
}

addEventListener('pointerdown', () => sound.start()); addEventListener('pagehide', () => { if (save.begun) keep(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (test) stop(); else pause(); } }); canvas.addEventListener('click', () => { if (test) stop(); });
if (view) { setQuality(); title(); loadShip(); requestAnimationFrame(frame); } else menu.show({ title: T.name, text: T.trouble.noGl, items: [] });
