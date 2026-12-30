// Salt & Flint: запуск, экраны, главный цикл. Правила — js/sim, картинка — js/view, панели — js/ui, слова — texts.js.
import { TEXT, named } from '../texts.js';
import { createCardWindow } from '../../../card/window.js';
import { MAPS } from './data/maps.js';
import { BUILDINGS, FOODS, FORMS, TICKS, UNITS } from './data/rules.js';
import { EventBus } from './core/event-bus.js';
import { load, readSave, store } from './core/saves.js';
import { createSound } from './core/sound.js';
import { createGamepad } from './input/gamepad.js';
import { createKeyboard } from './input/keyboard.js';
import { createPointer } from './input/pointer.js';
import { createSession } from './play/session.js';
import { createMatch, newMatch } from './sim/match.macro.js';
import { createHud } from './ui/hud.js';
import { el } from './ui/dom.js';
import { createCamera } from './view/camera.js';
import { createEffects } from './view/effects.js';
import { createEyes } from './view/eyes.js';
import { createMinimap } from './view/minimap.js';
import { createRelief } from './view/relief.js';
import { createRenderer } from './view/renderer.js';
import { loadSprites } from './view/sprites.js';

const $ = (id) => document.getElementById(id), FIRST = Object.keys(MAPS)[0], canvas = $('game'), box = $('menu'), hudRoot = $('hud'), ME = 0, STEP = 1000 / TICKS, SPEEDS = [1, 2, 3], MAX_RATIO = 3;
const { save, broken } = load(), sound = createSound(save.set), pad = createGamepad();
let sprites = null, scene = null, screen = 'loading', back = null, cardWindow = null, last = 0, debt = 0, rate = 1, stopped = false, savedAt = 0, hudAt = 0, spoiled = broken, dev = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', brand = 'xbox';
const mouse = { x: 0, y: 0, inside: false }, cursor = { x: 0, y: 0 }, portrait = matchMedia('(orientation: portrait) and (max-width: 760px)');
const ratio = () => Math.min(MAX_RATIO, devicePixelRatio || 1);

// ---------------------------------------------------------------- сцена: матч и всё, что его показывает
function openScene(state) {
  scene?.effects.destroy(); scene?.bus.clear();
  const bus = new EventBus(), match = createMatch(state, (e, p) => bus.emit(e, p)), relief = createRelief(match.terrain), eyes = createEyes(match, ME), seen = { sprites, relief, eyes }, camera = createCamera(relief), effects = createEffects(bus, relief, eyes), session = createSession(match, camera, seen, (e, p) => bus.emit(e, p));
  const hud = createHud(hudRoot, { match, session, sprites, novice: !save.won, act: { menu: pause, pause: () => halt(!stopped), speed: turnSpeed, plan, lookAt: camera.lookAt, focus: () => canvas.focus(), ui: sound.ui } });
  scene = { bus, match, camera, eyes, effects, session, hud, view: createRenderer(canvas, camera, match, { ...seen, effects }), map: createMinimap(hud.map, match, camera, relief, eyes) };
  camera.resize(canvas.width, canvas.height, ratio()); camera.zoomTo((innerHeight < 480 ? 0.75 : 1) * ratio()); const keep = match.world.keep(ME); if (keep) camera.lookAt(keep.x + 3, keep.y + 3);
  bindMap(hud.map, camera); listen(bus, match, hud, effects, eyes); debt = 0; stopped = false; hud.clock(rate, stopped); hud.update(); scene.map.draw();
}
/** Кто на какие события матча откликается: звук, лента, метки. */
function listen(bus, match, hud, effects, eyes) {
  const mine = (e) => e.side === ME, near = (e) => eyes.sees(e.x, e.y), name = (e) => TEXT.building[e.kind];
  bus.on('battle:hit', (e) => { if (near(e)) { if (e.building) sound.thud(); else if (e.melee) sound.hit(); } }); bus.on('battle:shot', (e) => near(e) && sound.shot()); bus.on('battle:death', (e) => near(e) && sound.fall()); bus.on('battle:crash', (e) => near(e) && sound.crash());
  bus.on('building:placed', (e) => mine(e) && sound.place()); bus.on('building:done', (e) => { if (mine(e) && !BUILDINGS[e.kind].line) { sound.built(); const b = match.building(e.id); hud.tell(TEXT.feed.done(name(e)), 'good', [b.x, b.y]); } });
  bus.on('building:lost', (e) => { if (e.kind !== 'road' && (mine(e) || near(e))) { sound.crash(); if (mine(e) && !e.razed) hud.tell(TEXT.feed.lost(name(e)), 'bad', [e.x, e.y]); } });
  bus.on('building:hurt', (e) => { if (mine(e)) { const b = match.building(e.id); hud.tell(TEXT.feed.hurt(name(e)), 'bad', b && [b.x, b.y]); } });
  bus.on('economy:hunger', (e) => mine(e) && hud.tell(TEXT.feed.hunger, 'bad'));
  bus.on('people:enlisted', (e) => { if (mine(e) && match.members(e.squad).length === UNITS[e.kind].squad) { sound.select(); hud.tell(TEXT.feed.ready(TEXT.unit[e.kind]), 'good', [match.squad(e.squad).order.x, match.squad(e.squad).order.y]); } });
  bus.on('people:unhappy', (e) => mine(e) && hud.tell(TEXT.feed.unhappy, 'bad')); bus.on('people:left', (e) => mine(e) && hud.tell(TEXT.feed.left, 'bad')); bus.on('army:tired', (e) => mine(e) && hud.tell(TEXT.feed.tired, 'bad', [e.x, e.y])); bus.on('side:fell', () => sound.horn());
  bus.on('match:over', (e) => finish(e.winner));
  bus.on('ui:refused', (e) => { sound.refuse(); hud.tell(TEXT.why[e.why] ?? TEXT.why.unknown, 'bad'); }); bus.on('ui:ordered', (e) => { sound.order(); effects.mark(e.x, e.y, e.kind); }); bus.on('ui:selected', sound.select);
}
function bindMap(node, camera) {
  const go = (e) => { const r = node.getBoundingClientRect(); camera.lookAt(...scene.map.at((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)); };
  node.onpointerdown = (e) => { e.preventDefault(); node.setPointerCapture(e.pointerId); go(e); }; node.onpointermove = (e) => { if (node.hasPointerCapture(e.pointerId)) go(e); };
}
function resize() { const k = ratio(); canvas.width = Math.max(1, Math.round(innerWidth * k)); canvas.height = Math.max(1, Math.round(innerHeight * k)); scene?.camera.resize(canvas.width, canvas.height, k); cursor.x = canvas.width / 2; cursor.y = canvas.height / 2; }

// ---------------------------------------------------------------- экраны меню
function item(text, onclick, name = '') { const b = el('button', name, text); b.type = 'button'; b.onclick = () => { sound.start(); sound.ui(); onclick(); }; return b; }
function panel(heading, ...rows) { const wrap = el('div'); wrap.append(el('h1', '', heading), ...rows.filter(Boolean)); box.replaceChildren(wrap); box.hidden = false; box.scrollTop = 0; hudRoot.hidden = true; (wrap.querySelector('.main') ?? wrap.querySelector('button'))?.focus({ preventScroll: true }); $('live').textContent = heading; return wrap; }
function title() {
  screen = 'title'; box.className = 'title'; const live = save.match && !save.match.over, emblem = el('img', 'emblem'); emblem.src = 'assets/emblem.png'; emblem.alt = ''; emblem.width = 128; emblem.height = 128;
  const wrap = panel(TEXT.name, el('p', 'lead', TEXT.menu.about), spoiled && el('p', 'lead warn', TEXT.menu.broken), live && item(TEXT.menu.resume, () => resume(), 'main'), item(TEXT.menu.begin, live ? askNew : chooseMap, live ? '' : 'main'), item(TEXT.menu.help, () => help(title)), item(TEXT.menu.settings, () => settings(title)), item(TEXT.menu.card, () => card(title))); wrap.prepend(emblem);
}
function askNew() { screen = 'ask'; back = title; panel(TEXT.menu.replace, item(TEXT.menu.back, title, 'main'), item(TEXT.menu.yes, chooseMap)); }
/** Выбор карты перед матчем. */
function chooseMap() { screen = 'map'; back = title; box.className = ''; panel(TEXT.menu.map, ...Object.keys(MAPS).map((id, i) => item(TEXT.maps[id], () => begin(id), i ? '' : 'main')), item(TEXT.menu.back, title)); }
function begin(map) { spoiled = false; save.match = newMatch(map, (Math.random() * 2 ** 31) | 0); openScene(save.match); rate = 1; if (save.set.seen) play(); else { save.set.seen = true; help(play); } store(save); }
function resume() { if (scene.match.state !== save.match) openScene(save.match); play(); }
function play() { screen = 'play'; box.hidden = true; hudRoot.hidden = false; pointer.clear(); keyboard.clear(); canvas.focus(); scene.hud.clock(rate, stopped); scene.hud.update(); }
function pause() { if (screen !== 'play') return; screen = 'pause'; box.className = ''; keep(); panel(TEXT.menu.paused, item(TEXT.menu.resume, play, 'main'), item(TEXT.menu.help, () => help(pauseAgain)), item(TEXT.menu.settings, () => settings(pauseAgain)), item(TEXT.menu.card, () => card(pauseAgain)), item(TEXT.menu.title, title)); }
function pauseAgain() { screen = 'play'; pause(); }
function help(from) { screen = 'help'; back = from; const { help: h } = TEXT; panel(h.title, ...[h.goal, h.economy, h.army, dev === 'touch' ? h.touch : h.keys, dev === 'pad' ? named(h.pad, TEXT.pads[brand]) : ''].filter(Boolean).map((t) => el('p', '', t)), item(from === play ? TEXT.hud.go : TEXT.menu.back, from, 'main')); }
function settings(from, focus = 0) {
  screen = 'settings'; back = from; const again = (i) => { store(save); settings(from, i); };
  const wrap = panel(TEXT.menu.settings, item(TEXT.settings.sound(save.set.sound), () => { save.set.sound = (save.set.sound + 1) % 11; again(0); }), item(TEXT.settings.edge(save.set.edge), () => { save.set.edge = !save.set.edge; again(1); }), item(TEXT.menu.back, from)); wrap.querySelectorAll('button')[focus].focus();
}
function card(from) {
  screen = 'card'; back = from;
  cardWindow ||= createCardWindow({
    game: 'SALTANDFLINT', look: { cover: 'assets/emblem.png', size: TEXT.card.size, stripe: '#d19a4e' }, main: 'main', side: 'side', limits: { longest: 4e5, heaviest: 4e6 },
    read: () => (save.match || save.won || save.lost ? { text: JSON.stringify(save), lines: TEXT.card.lines(save), tag: 'save' } : null), parse: readSave, about: TEXT.card.about,
    write: (s) => { Object.assign(save.set, s.set); Object.assign(save, s, { set: save.set }); openScene(save.match ?? newMatch(FIRST, 1)); back = title; return store(save); },
  });
  panel(TEXT.menu.card, cardWindow.root, item(TEXT.menu.back, () => back())); cardWindow.open(); holdFocus();
}
function finish(winner) {
  const { state } = scene.match, me = state.sides[ME], win = winner === me.team; if (win) { save.won++; sound.win(); } else { save.lost++; sound.lose(); } save.match = null; store(save);
  screen = 'result'; back = title; box.className = ''; const rows = [[TEXT.result.time, TEXT.clock(state.tick / TICKS)], [TEXT.result.made, `${me.made.wood ?? 0} / ${FOODS.reduce((sum, k) => sum + (me.made[k] ?? 0), 0)}`], [TEXT.result.killed, me.killed], [TEXT.result.fell, me.lost]], table = el('dl');
  for (const [k, v] of rows) table.append(el('dt', '', k), el('dd', '', String(v)));
  panel(win ? TEXT.result.win : winner < 0 ? TEXT.result.draw : TEXT.result.lose, el('p', 'lead', win ? TEXT.result.winWhy : TEXT.result.loseWhy), table, item(TEXT.menu.again, () => begin(state.map), 'main'), item(TEXT.menu.title, title));
}
const keep = () => { savedAt = performance.now(); return store(save); };

// ---------------------------------------------------------------- действия во время матча
function halt(on) { stopped = on; scene.hud.clock(rate, stopped); if (on) keep(); }
function turnSpeed(step) { const i = SPEEDS.indexOf(rate) + step; rate = step > 0 ? SPEEDS[i % SPEEDS.length] : SPEEDS[Math.max(0, i)]; scene.hud.clock(rate, stopped); }
function plan(kind) { const [x, y] = dev === 'pad' ? [cursor.x, cursor.y] : dev === 'keys' && mouse.inside ? [mouse.x, mouse.y] : [canvas.width / 2, canvas.height / 2]; scene.session.startPlan(kind, x, y); canvas.focus(); scene.hud.update(); }
function cancel() { if (!scene.hud.closeBuild() && !scene.session.cancel()) return false; scene.hud.update(); return true; }
function place(more) { const { session } = scene, line = BUILDINGS[session.plan.kind].line; if (line && !session.plan.from) session.startLine(); else session.commit(line || more); }
const zoom = (step, x, y) => scene.camera.step(step, x, y);
const DO = {
  cancel: () => { if (!cancel()) pause(); }, build: () => scene.hud.toggleBuild(), next: () => scene.session.cycle(1), army: () => scene.session.selectArmy(), stop: () => scene.session.stop(), pause: () => halt(!stopped), slower: () => rate > 1 && turnSpeed(-1), faster: () => rate < 3 && turnSpeed(1), card: (a) => { const kind = scene.hud.cardAt(a.index); if (kind) plan(kind); }, tab: () => scene.hud.turnTab(),
  home: () => { const b = scene.match.world.keep(ME); if (b) scene.camera.lookAt(b.x + 2, b.y + 2); }, zoomIn: () => zoom(1), zoomOut: () => zoom(-1), confirm: () => { if (scene.session.plan) place(false); else if (scene.session.wish) scene.session.give(scene.session.wish); },
  form: () => { const q = scene.match.squad([...scene.session.squads][0]); if (q) scene.session.form(FORMS[(FORMS.indexOf(q.form) + 1) % FORMS.length]); }, raze: () => scene.hud.raze(), turn: () => scene.session.turn(),
};
/** Кнопка под выбором могла погаснуть или спрятаться: тогда выбор переходит на первую рабочую, иначе геймпаду нечего нажимать. */
function holdFocus() { const now = document.activeElement; if (box.contains(now) && !now.disabled && now.getClientRects().length) return; [...box.querySelectorAll('button')].find((b) => !b.disabled && b.getClientRects().length)?.focus({ preventScroll: true }); }
/** Ходьба по меню стрелками и крестовиной. */
function menuStep(way) { const all = [...box.querySelectorAll('button, textarea')].filter((b) => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement), down = way === 'down' || way === 'right'; all[i < 0 ? 0 : (i + (down ? 1 : all.length - 1)) % all.length]?.focus(); }
function leaveMenu() { if (screen === 'pause') play(); else if (['help', 'settings', 'card', 'ask', 'map'].includes(screen)) back(); }

const keyboard = createKeyboard((action, e) => {
  sound.start(); dev = 'keys';
  if (screen !== 'play') { if (action.do === 'way') menuStep(action.way); else if (action.do === 'cancel') leaveMenu(); else return false; return true; }
  if (action.do === 'way') return action.arrow && !hudRoot.contains(document.activeElement); if (action.do === 'confirm' && document.activeElement?.tagName === 'BUTTON') return false;
  if (action.do === 'tab' && !scene.hud.open) return false;
  if (action.do === 'pause' && e.target?.tagName === 'BUTTON') canvas.focus(); DO[action.do]?.(action); scene.hud.update(); return true;
});
const playing = () => screen === 'play' && scene;
const pointer = createPointer(canvas, ratio, {
  any(type) { sound.start(); dev = type; }, tap(x, y) { if (playing()) { if (!scene.hud.closeBuild()) scene.session.tap(x, y); scene.hud.update(); } },
  press(x, y) { if (!playing()) return; const { session } = scene; if (session.plan) { session.aimAt(x, y); session.startLine(); } },
  drag(x0, y0, x, y) { if (!playing()) return; const { session } = scene; if (session.plan) session.aimAt(x, y); else session.box = [x0, y0, x, y]; },
  drop(x, y, e, moved, cancelled) { if (!playing()) return; const { session } = scene; if (cancelled) { session.box = null; return; } scene.hud.closeBuild(); if (session.plan) session.commit(BUILDINGS[session.plan.kind].line || e.shiftKey); else if (session.box) session.selectBox(e.shiftKey); else if (!moved) session.select(x, y, { add: e.shiftKey }); scene.hud.update(); },
  order(x, y) { if (!playing()) return; const { session } = scene; if (session.plan || !session.squads.size) cancel(); else session.give(session.orderAt(x, y)); scene.hud.update(); },
  hover(x, y) { mouse.x = x; mouse.y = y; mouse.inside = true; if (playing() && scene.session.plan && dev === 'keys') scene.session.aimAt(x, y); }, leave() { mouse.inside = false; },
  pan(dx, dy) { if (playing()) scene.camera.pan(dx, dy); }, wheel(dir, x, y) { if (playing()) zoom(dir, x, y); },
  zoom(k, x, y) { if (!playing()) return; const step = k > 1.3 ? 1 : k < 0.77 ? -1 : 0; if (step) { zoom(step, x, y); pointer.rebase(); } },
  fingerDrags: () => !!(playing() && scene.session.plan), fingerMove(x, y) { scene.session.aimAt(x, y); },
});

function gamepad(ms) {
  const g = pad.poll(); if (!g) return; if (g.gone) { if (dev === 'pad') dev = 'keys'; if (screen === 'play') { halt(true); scene.hud.tell(TEXT.feed.padGone, 'bad'); } return; }
  if (g.active) { dev = 'pad'; brand = g.brand; } if (g.pressed.length) sound.start(); const ways = g.pressed.filter((k) => ['up', 'down', 'left', 'right'].includes(k));
  if (screen !== 'play') { if (document.activeElement?.tagName === 'BUTTON' && g.pressed.includes('a')) document.activeElement.click(); else if (g.pressed.includes('b')) leaveMenu(); else if (g.pressed.includes('menu') && screen === 'pause') play(); else if (ways.length) menuStep(ways[0]); stick(g, ms); return; }
  const { session, camera, hud } = scene, onButton = hudRoot.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON';
  if (g.move.some(Boolean)) { if (onButton) canvas.focus(); const v = 0.75 * ratio() * ms, x = cursor.x + g.move[0] * v, y = cursor.y + g.move[1] * v; cursor.x = Math.max(0, Math.min(canvas.width, x)); cursor.y = Math.max(0, Math.min(canvas.height, y)); camera.pan(x - cursor.x, y - cursor.y); }
  if (g.look.some(Boolean)) camera.pan(g.look[0] * ratio() * ms, g.look[1] * ratio() * ms); if (session.plan && (g.move.some(Boolean) || g.look.some(Boolean))) session.aimAt(cursor.x, cursor.y);
  for (const k of g.pressed) {
    if (screen !== 'play') break;
    if (k === 'a') { if (onButton) document.activeElement.click(); else if (session.plan) place(false); else session.select(cursor.x, cursor.y, { touch: true }); } else if (k === 'b') { canvas.focus(); cancel(); } else if (k === 'x') { if (session.plan) session.turn(); else if (session.squads.size) session.give(session.orderAt(cursor.x, cursor.y, true)); }
    else if (k === 'y') { hud.toggleBuild(); if (hud.open) hud.focusPanel(); else canvas.focus(); } else if (k === 'lb') session.cycle(-1); else if (k === 'rb') session.cycle(1); else if (k === 'lt') zoom(-1, cursor.x, cursor.y); else if (k === 'rt') zoom(1, cursor.x, cursor.y); else if (k === 'view') halt(!stopped); else if (k === 'menu') pause(); else if (ways.includes(k)) hud.step(k);
  }
  if (g.pressed.length && screen === 'play') hud.update();
}
let tilt = '';
/** Стиком тоже можно ходить по меню: одно отклонение — один шаг. */
function stick(g) { const [, y] = g.move, way = y < -0.6 ? 'up' : y > 0.6 ? 'down' : ''; if (way && way !== tilt) menuStep(way); tilt = way; }

// ---------------------------------------------------------------- кадр
function scroll(ms) {
  const { camera } = scene; let [x, y] = keyboard.axis(); if (hudRoot.contains(document.activeElement) && dev === 'pad') { x = 0; y = 0; }
  if (save.set.edge && dev === 'keys' && mouse.inside && !scene.session.box) { const m = 6 * ratio(); if (mouse.x < m) x = -1; if (mouse.x > canvas.width - m) x = 1; if (mouse.y < m) y = -1; if (mouse.y > canvas.height - m) y = 1; }
  if (!x && !y) return; camera.pan(x * 0.9 * ratio() * ms, y * 0.9 * ratio() * ms); if (scene.session.plan && dev === 'keys' && mouse.inside) scene.session.aimAt(mouse.x, mouse.y);
}
function frame(now) {
  requestAnimationFrame(frame); const ms = Math.min(100, now - last || 0); last = now; gamepad(ms); if (!scene) return;
  const run = screen === 'play' && !stopped && !portrait.matches;
  if (screen === 'play') scroll(ms);
  if (run) { debt = Math.min(debt + ms * rate, STEP * 8); while (debt >= STEP && screen === 'play') { scene.match.step(); debt -= STEP; } }
  const { session, hud } = scene; scene.effects.update(run ? ms * rate : 0, ms);
  if (now - hudAt > 160) { hudAt = now; session.refresh(); if (screen === 'play') { hud.update(); hud.pad(dev === 'pad' ? TEXT.pads[brand] : null); scene.map.draw(); } else holdFocus(); }
  if (run && now - savedAt > 10000) keep();
  scene.eyes.refresh(); scene.view.draw(run ? debt / STEP : 1, now, { playing: run, squads: session.squads, building: session.building, focus: session.focus, plan: session.plan, wish: session.wish, box: session.box, cursor: dev === 'pad' && screen === 'play' ? [cursor.x, cursor.y] : null });
}

// ---------------------------------------------------------------- запуск
async function boot() {
  screen = 'loading'; box.className = 'title'; panel(TEXT.name, el('p', 'lead', TEXT.menu.loading));
  try { sprites = await loadSprites(); } catch (error) { console.error('Salt & Flint:', error); panel(TEXT.name, el('p', 'lead', TEXT.menu.failed), item(TEXT.menu.retry, boot, 'main')); return; }
  openScene(save.match && !save.match.over ? save.match : newMatch(FIRST, 1)); title();
}
$('turn').textContent = TEXT.menu.turn; addEventListener('resize', resize); addEventListener('pagehide', () => { if (scene && save.match) keep(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') pause(); });
resize(); boot(); requestAnimationFrame(frame);
