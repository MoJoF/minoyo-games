// Сборка: цикл игры, камера, эффекты. Логика — в sim.js, картинка — в gl.js и models.js.
import { createRenderer } from './gl.js';
import { createInput } from './input.js';
import { newWorld, step, STEP, isPlayer, HOOK, addHero, dropHero } from './sim.js';
import { HEROES, HERO_IDS } from './heroes.js';
import { botInput } from './bot.js';
import { buildLevel, roomOf } from './level.js';
import { FOES } from './foes.js';
import { lesson, nextLesson } from './school.js';
import { LAST, placeOf, lineOf } from './run.js';
import { createNet } from './net.js';
import { createHost, createGuest } from './coop.js';
import { SEAT } from './menu.js';
import { COATS, drawFighter, airOf } from './models.js';
import { newStory, joinStory, saveOf, readSave, leadOf, bearer, pal, bring, seen as inSight, shown, HEAT, burns, talkOf, galeOf, rayOf, tale, MATES } from './story.js';
import { PLACES, LAND, keepSurvey, placeRoom, signOf, warmAt } from './places.js';
import { drawShells, drawStars, glowOf, haloOf, programOf, watchAt } from './sky.js';
import { busy, startFest } from './festplay.js';
import { crowdOf, deedOf, drawGames, markOf, sticksOf, swarm, viewOf, wearMask } from './festlive.js';
import { order } from './forge.js';
import { ITEMS, QUESTS, TALKS, wordOf } from './tale.js';
import { nightly } from './dusk.js';
import { critter, drawMark, hen, drawThreads, goat, scarecrow, wagon, wickAt, ROOFER } from './scenery.js';
import { bookKeys, bookRoll } from './journal.js';
import { createTracks, TRACK } from './tracks.js';
import { BOONS } from './boons.js';
import { cuesAt, drawShow, wideAt } from './show.js';
import { createCast } from './cast.js';
import { createCine } from './cine.js';
import { drawHud, hungry } from './hud.js';
import { CUT } from './title.js';
import { play, step as stepSound, listen, prepare, startAudio, musicTick, nowPlaying, toggleMute, isMuted, setVolume, volume } from './audio.js';
import { underfoot } from './ground.js';
import { homeAt } from './homes.js';
import { clock, lampsOf } from './menu.js';
import { bossName } from './road.js';
import { dip } from './chores.js';
import { ROD } from './spots.js';
import { SLOTS, fromCode, slotKey, toCode } from './saves.js';
import { HEAVY, gameOf, makeCard, unseal } from './card.js';
import { openFeats, watch } from './feats.js';
import { POP_LIFE } from './medals.js';
import { TEXT } from './text.js';
import { BRANDS, hint } from './hints.js';
import { DEVS, bind, factory, isKeys, loadKeys, menuKeys, saveKeys, seatKeys, taken } from './keys.js';
import { ahead, awayOf, battle, createDodge, heading, lookOf } from './camera.js';
import { perspective, lookAt, mat4Mul, lerp, lerpAng, angDiff, clamp, norm, sub, cross, root } from './math.js';

const NOON = 1.7;   // полдень на острове ярче утра дома: выше единицы светлеет и земля
const CHAT = [0.42, 8.5], OVER = [0.28, 9.6], NEAR = 0.1, FAR = 0.96;   // OVER — собеседник далеко, смотрим из-за плеча; NEAR и FAR — куда, когда говорит героиня и когда он
// Свечение снарядов: цвет, размер, сила
const SHINE = { snow: [[0.7, 0.82, 1], 0.6, 0.16], fire: [[1, 0.5, 0.14], 1.7, 0.85], wisp: [[0.4, 0.75, 1], 1.5, 0.7], thunder: [[0.6, 0.75, 1], 2, 0.7], dark: [[0.6, 0.3, 1], 1.8, 0.5], petal: [[1, 0.4, 0.55], 1.6, 0.4], wind: [[1, 0.8, 0.4], 1.6, 0.35], arrow: [[1, 0.55, 0.3], 0.7, 0.35], shot: [[0.6, 0.75, 1], 0.8, 0.4] };
const FOV = 0.55, DETAIL = [['big', 1.4], ['middle', 1], ['small', 0.75], ['tiny', 0.5]], SIZES = TEXT.menu.settings.sizes, NEWS = TEXT.toast, POP = TEXT.pop;   // DETAIL: имя и во сколько раз символы крупнее средних
const canvas = document.getElementById('game');
const R = createRenderer(canvas);
const store = { get(k, d) { try { return localStorage.getItem('onoyo.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('onoyo.' + k, v); } catch { /* хранилище закрыто */ } } };

// Слова самой страницы — тоже из text.js: у полей это подсказка внутри, у холста — подпись для чтения вслух
for (const [id, s] of Object.entries(TEXT.page)) { const el = document.getElementById(id); if (el === canvas) el.setAttribute('aria-label', s); else if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.placeholder = s; else el.textContent = s; }
if (!R) { canvas.hidden = true; document.getElementById('fail').hidden = false; } else start();

function start() {
  const input = createInput(canvas);
  let detail = +store.get('detail', 1) | 0; if (!DETAIL[detail]) detail = 0;   // раньше были ещё «очень крупные» — вместо них просто крупные
  const g = {
    mode: 'title', world: newWorld(1, HERO_IDS), time: 0, titleT: 0, pick: clamp(HERO_IDS.indexOf(store.get('hero', 'yaomi')), 0, 3), fps: 60, best: +store.get('best', 0) || 0, numbers: [], hint: 0, pad: false,
    touch: false, stick: null, held: input.held, taps: [], canFull: !!document.fullscreenEnabled, full: false,
    kind: 'run', me: 0, mine: [0], seats: [], devs: ['kb'], names: [], flags: [{}, {}, {}, {}], choice: [0, 0, 0, 0], cur: 0, rows: [], room: null, host: false, solo: false, linking: false, note: '', noteT: 0, sign: null, signT: 0, pads: 0, fresh: false,
    rec: { depth: 0, wins: 0, time: 0, runs: 0, ...JSON.parse(store.get('run', '{}')) }, ping: () => net.rtt,
    feats: openFeats(store.get('feats', '')), feat: null, earned: [],   // достижения: запомненное, окошко на экране и очередь к нему
    page: 'home', lives: 5, anew: false, together: false, track: null, tab: 0, scroll: 0, ask: 0, toasts: [], saved: null, dawn: null, volume, trod: null,
    showFps: store.get('fps', '0') === '1', eco: store.get('eco', '0') === '1', showMap: store.get('map', '1') === '1', hideGoal: store.get('goal', '1') === '0', autoRun: store.get('autorun', '0') === '1', shake: store.get('shake', '1') === '1', canShake: () => input.pads.size > 0 || (input.touch && !!navigator.vibrate), view: [0, 0, 0], muted: false, brand: BRANDS.includes(store.get('pads', 'auto')) ? store.get('pads', 'auto') : 'auto', brands: input.brands, detailName: SIZES[DETAIL[detail][0]], project,
  };
  loadKeys(store.get('keys', ''));
  const dodge = createDodge(), steers = [{}, {}, {}, {}];   // steers — от какого угла каждый игрок считает шаг, пока держит направление
  const cam = { x: 0, z: 4, yaw: 0.5, dist: 15, fore: [0, 0], fight: { x: 0, z: 0, more: 0 }, shake: 0, vp: null, eye: null, aspect: 1 };
  const rings = [], glows = [], bolts = [];
  const parts = [], vis = new Map(), trail = new Float32Array(7 * 6 * 1900), flash = [0, 0, 0, 0];
  prepare(); order('lands', keepSurvey, () => {}); input.onFirst = startAudio; setVolume('sfx', +store.get('sfx', 0.8)); setVolume('music', +store.get('music', 0.8)); shelve();
  const cast = createCast(R), cine = createCine(cast, (type, n) => { if (g.mode === 'play') play({ type, n }); });
  let eye = {};   // что наблюдатель за достижениями помнит об этом бое
  let star = null;   // чья ульта сейчас на экране
  let kiteAt = null;   // где сейчас змей Дайки
  let host = null, guest = null;   // роль в игре по сети
  let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0, seen = '', done = false;
  let gaze = 0, sky = null;   // насколько все запрокинули головы; камера салюта на этот кадр: sky.js
  let show = null, fineNow = null, still = 0;   // сцена ульты на этот кадр, мелкие ли сейчас символы, время замершего мира

  // неподвижный мир комнаты: собирается заново, когда комната сменилась
  let built = null, stock = [], shownAt = null, shownAs = '';
  /** Дома, где сейчас свои героини: у них нет крыши и верха тех стен, что закрывают кадр. */
  let open = [];
  const bare = (H, k) => Math.cos((cam.look || 0) - H.rot - k * Math.PI / 2) > 0.2;
  const visible = (q) => { const p = q[4]; if (!p) return true; const h = open.find((o) => o.i === p.i); return p.k === 'h' ? !h : !!h && (p.k === 'r' || !bare(h.H, p.k)); };
  function build(room) {
    if (built !== room) { stock = []; shownAt = null; collect(room); built = room; if (room.land) R.setLand(room.land.map, LAND); if (snowy()) fallSnow(room); }
    open = inStory() && room.homes ? room.homes.filter((h) => g.world.ents.some((e) => isPlayer(e) && !e.friend && g.mine.includes(e.player) && homeAt(room, e.x, e.z) === h)) : []; const as = open.map((h) => h.i + ':' + [0, 1, 2, 3].filter((k) => bare(h.H, k)).join('')).join();
    // большое место: на видеокарту идёт только то, что рядом с камерой
    if (shownAt && as === shownAs && (!room.place || Math.hypot(cam.x - shownAt[0], cam.z - shownAt[1]) < 5)) return;
    shownAt = [cam.x, cam.z]; shownAs = as; const B = R.still.batch; B.clear();
    // ближние первыми: дальнее за ними видеокарта пропустит, а тени нужны только от того, что в 15 метрах (и ещё 5 на ход камеры)
    const near = []; for (const q of stock) { const m = q[1], d = Math.hypot(m[12] - cam.x, m[14] - cam.z); if (q[3] !== 2 && (!room.place || d < 47) && visible(q)) near.push([d - Math.max(Math.hypot(m[0], m[2]), Math.hypot(m[8], m[10])) * 0.6 - m[13] * 0.7, q]); } near.sort((p, q) => p[0] - q[0]);
    let shade = true; for (const [d, q] of near) { if (shade && room.place && d > 26) { shade = false; B.mark(); } B.push(...q); } if (shade) B.mark();
    for (const q of stock) if (q[3] === 2) B.push(...q);   // земля последней: см. SHAPES в gl.js; тени от неё не бывает
    R.still.upload();
  }
  /** Следы на снегу. Нетронутый он, только когда пришли сюда заново; готовые дорожки места — P.tracks. */
  const tracks = createTracks(), snowy = () => !!built?.place && (built.P.ground >= 28 || built.P.ground === 11 || built.P.ground === 12);
  function fallSnow(room) { if (tracks.place === room.place) return; tracks.reset(room.place, room.land.span); const list = room.P.tracks || []; for (const [k, ...pts] of typeof list === 'function' ? list(g.world.tale) : list) tracks.trail(k, pts); R.setTrace(tracks.map, TRACK, [0, 0, TRACK, TRACK]); tracks.flush(() => {}); }
  /** Борозды: рывок, падение и то, что ноги загребают между шагами. */
  function scuff(e, v) {
    const [x, z, st] = v.mark || [e.rx, e.rz, e.st], d = Math.hypot(e.rx - x, e.rz - z); if (d < 0.12 && st === e.st) return; v.mark = [e.rx, e.rz, e.st]; if (e.hid || e.airy || d > 2.5) return;
    if (e.st === 'dead' && st !== 'dead') tracks.dent(e.rx, e.rz, 0.95, 0.5, e.rf, 0.95); else if (airOf(e) < 0.05 && d >= 0.12) { if (e.st === 'dodge' || e.kick) tracks.groove(x, z, e.rx, e.rz, 0.3, 0.8); else if (Math.hypot(e.vx, e.vz) > 5.6) tracks.groove(x, z, e.rx, e.rz, 0.2, 0.2); }
  }
  const place3 = (x, y, z, sx, sy, sz, rot, tilt) => {
    const m = root(x, y, z, rot); if (tilt) m.set(mat4Mul(m, new Float32Array([Math.cos(tilt), -Math.sin(tilt), 0, 0, Math.sin(tilt), Math.cos(tilt), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])));
    for (let i = 0; i < 3; i++) { m[i] *= sx; m[4 + i] *= sy; m[8 + i] *= sz; } return m;
  };
  const putLive = (shape, x, y, z, sx, sy, sz, c, em, rot = 0, tilt = 0) => R.live.push(shape, place3(x, y, z, sx, sy, sz, rot, tilt), c, em);
  function collect(room) {
    const put = (shape, x, y, z, sx, sy, sz, c, em, rot = 0, tilt = 0) => { stock.push([shape, place3(x, y, z, sx, sy, sz, rot, tilt), c, put.part?.k === 'r' && room.P?.cover ? -1 - (em || 0) : em, put.part]); }; put.part = null; buildLevel(put, room);
  }

  // вблизи символы мельче: видны лицо и узоры
  g.bright = clamp(+store.get('bright', 0.7), 0, 1);   // яркость картинки, 0…1
  let morn = 0;   // сколько в мире утра, 0…1
  // Слабое устройство: soft — ступень облегчения, 0…3. Сначала проще тени, потом крупнее символы. Ступень помним неделю, потом пробуем картинку получше
  const EASE = [{ sharp: 1, shadow: 2048, every: 1, lights: 8 }, { sharp: 1, shadow: 1024, every: 2, lights: 6 }, { sharp: 0.84, shadow: 1024, every: 2, lights: 6 }, { sharp: 0.7, shadow: 1024, every: 3, lights: 5 }], WEEK = 6048e5;
  let [soft, since] = store.get('soft', '0,0').split(',').map(Number), slow = 0, warm = 0; if (!EASE[soft]) soft = 0; if (soft && Date.now() - since > WEEK) ease(soft - 1);
  function ease(n) { soft = n; slow = 0; store.set('soft', `${n},${Date.now()}`); }
  R.quality(EASE[soft]); g.soft = () => soft;
  const resize = (force = true) => { const f = g.mode === 'select' || !!(show && show.freeze); if (force === false && f === fineNow) return; fineNow = f; R.resize(DETAIL[detail][1], f, EASE[soft].sharp); };
  addEventListener('resize', () => resize()); resize();
  /** Пауза всегда открывает свою страницу: иначе на экране осталось бы прошлое меню, а его «продолжить» грузит сохранение. */
  const pause = () => { g.mode = 'pause'; g.page = 'pause'; g.cur = 0; };
  const halt = () => { keep(); if (g.mode === 'play' && !g.world.over && !g.room) pause(); };   // по сети бой без спроса не останавливается
  document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); keepAlive(document.hidden && !!host); }); addEventListener('blur', halt);
  // хозяин комнаты свернул игру: кадров нет, но бой у гостей идти должен
  let worker = null;
  function keepAlive(on) {
    if (worker) { worker.terminate(); worker = null; } if (!on) return;
    try { worker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' }))); } catch { return; }
    let was = performance.now(); worker.onmessage = () => { const now = performance.now(); if (host && live()) advance(Math.min(0.25, (now - was) / 1000)); was = now; last = now; };
  }

  function fresh(mode, world) {
    if (eye.dirty) store.set('feats', JSON.stringify(g.feats)); eye = {};
    g.world = world; g.mode = mode; g.numbers = []; vis.clear(); parts.length = rings.length = glows.length = bolts.length = embers.length = 0; acc = 0; drop(); cine.reset(); show = null; g.cur = 0; g.sign = null; seen = ''; done = false;
    g.flags = [{}, {}, {}, {}]; g.choice = [0, 0, 0, 0]; g.toasts = []; g.dawn = null; g.ask = 0; resize();
  }
  /** Заставка: четверо сражаются сами. */
  function toTitle(keep) { fresh(keep && g.mode !== 'play' ? g.mode : 'title', newWorld((Math.random() * 1e9) | 0, HERO_IDS)); if (!keep) g.titleT = 0; }
  function toMenu(page = 'home') { keep(); g.page = page; leaveRoom(); g.seats = []; input.split = false; g.me = 0; g.mine = [0]; g.names = []; fresh('menu', newWorld((Math.random() * 1e9) | 0, HERO_IDS)); }
  function toSelect() {
    fresh('select', newWorld(1, HERO_IDS)); g.mine = [g.me];
    g.world.ents.forEach((e) => { e.x = e.px = 0; e.z = e.pz = 3.4; e.f = e.pf = 0; e.show = true; });
    cam.yaw = 0; if (g.room) tellPick();
  }
  const enterPlay = (world) => { fresh('play', world); g.hint = 9; const h = world.ents.find((e) => e.player === g.me); if (h) { cam.x = h.x; cam.z = h.z; } settle(); };
  /** Поставить камеру сразу, без поворота: новое место или новый бой. */
  const settle = () => { const L = lookOf(g.world.tale?.place, cam.x, cam.z); dodge.reset(); cam.yaw = L.yaw; cam.dist = awayOf(inStory()) + L.more; cam.fore = [0, 0]; cam.fight = { x: 0, z: 0, more: 0 }; for (const s of steers) s.on = false; };
  const seed = () => (Math.random() * 1e9) | 0;
  // ---------------------------------------------------------------- история
  const inStory = () => g.world.mode === 'story';
  /** Начать историю: saved — откуда продолжить. */
  function toStory(saved = null, o = {}) { g.kind = 'story'; g.track = null; g.pin = undefined; const w = newStory(seed(), saved, { lives: g.lives, ...o }); enterPlay(w); g.hint = saved ? 0 : 16; for (const e of w.events) onEvent(e); w.events.length = 0; }
  function keep() { if (inStory() && !guest && (g.mode === 'play' || g.mode === 'pause' || g.mode === 'book')) { const s = saveOf(g.world); store.set(slotKey(g.slot), s); g.saved = g.shelf[g.slot] = readSave(s); } }
  /** Прочитать все места сохранений; i — какое выбрать. */
  function shelve(i = clamp(+store.get('slot', 0) | 0, 0, SLOTS - 1)) { g.slot = i; store.set('slot', i); g.shelf = Array.from({ length: SLOTS }, (_, k) => readSave(store.get(slotKey(k), ''))); g.saved = g.shelf[i]; }
  const toast = (text, c = [232, 222, 206], sub = '') => { g.toasts.push({ text, c, sub, t: 0 }); if (g.toasts.length > 4) g.toasts.shift(); };
  /** События истории: вывески, подсказки, свет. */
  function storyEvent(e) {
    const w = g.world, GOLD = [250, 200, 96], INK = [232, 222, 206], l = leadOf(w);
    switch (e.type) {
      case 'place': { const P = PLACES[e.id]; if (g.area !== P.area) { g.area = P.area; g.track = null; } g.sign = signOf(w.tale, e.id); g.signT = 3.4; cam.x = l.x; cam.z = l.z; settle(); g.numbers = []; parts.length = rings.length = glows.length = bolts.length = embers.length = 0; g.dawn = null; for (const p of petals) { p.x = cam.x + rnd(-14, 14); p.z = cam.z + rnd(-14, 14); } break; }
      case 'save': keep(); break;
      case 'item': toast(e.id === 'mon' ? NEWS.coins(e.n) : NEWS.item(ITEMS[e.id], e.n), e.id === 'mon' ? GOLD : INK); break;
      case 'spot': toast(NEWS.found, [150, 210, 255]); break;
      case 'quest': { const q = QUESTS[e.id], from = q.saga ? TEXT.journal.dlc(TEXT.journal.sagas[q.saga]) : ''; if (e.what === 'new') toast(NEWS[q.saga && q.main ? 'saga' : q.main ? 'main' : 'side'](q.name), GOLD, from || (nightly(tale(w), e.id) ? NEWS.night : '')); else if (e.what === 'done') toast(NEWS.done(q.name), [150, 235, 140], from); if (e.what === 'new') g.pin = undefined; if (e.what === 'done') g.track = null; else if (e.what !== 'new' || q.saga === PLACES[w.tale.place].area) g.track = e.id; break; }   // задание из чужих краёв не заслоняет здешнее
      case 'gift': { const b = BOONS[e.id]; toast(b.hero && b.hero !== 'yaomi' ? NEWS.boonOf(b.name, HEROES[b.hero].name) : NEWS.boon(b.name), [255, 190, 90], b.tale || b.text); break; }
      case 'join': toast(NEWS.join(HEROES[e.kind].name), HEROES[e.kind].color, () => hint(NEWS.swap, g, g.world.lead)); break;
      case 'jingle': toast(NEWS.jingle, [255, 150, 190]); for (const k of [1, 2]) ring(e.x, e.z, 3 * k, [1, 0.5, 0.7], 0.5 + k * 0.2, 40); cam.shake = 0.2; break;
      case 'creak': toast(NEWS.creak, [255, 200, 130]); for (const k of [1, 2, 3]) ring(e.x, e.z, 2.4 * k, [1, 0.75, 0.4], 0.4 + k * 0.2, 36); cam.shake = 0.15; break;
      case 'shine': if (e.final !== 'night') { flash.splice(0, 4, 1, 0.85, 0.5, 1); burst(l.x, 2.4, l.z, 90, [1, 0.8, 0.45], 8, 2.4, 0.12, 1); cam.shake = 0.3; } break;
      case 'note': toast(e.text, [255, 150, 190]); break;
      case 'lost': toast(NEWS.lost, [170, 180, 200]); break;
      case 'back': toast(NEWS.back, GOLD); break;
      case 'alarm': cam.shake = Math.max(cam.shake, 0.12); break;
      case 'rice': toast(NEWS.rice, INK); break;
      case 'lift': toast(NEWS.lift, [150, 235, 140]); burst(e.x, 0.8, e.z, 30, [1, 0.8, 0.5], 4, 0.9, 0.09, -1); break;
      case 'swap': ring(e.x, e.z, 1.6, TINT[e.kind], 0.4, 26); burst(e.x, 0.9, e.z, 18, TINT[e.kind], 3.5, 0.5, 0.08, 1); break;
      case 'again': toast(NEWS.again(bossName(e.foe), clock(e.n)), GOLD, e.best ? NEWS.notRecord(clock(e.best)) : NEWS.record); break;
      case 'rest': toast(NEWS.rest, GOLD); burst(e.x, 3.4, e.z, 40, [1, 0.75, 0.35], 4, 1.4, 0.1, 1); break;
      case 'kindle': burst(e.x, 0.6, e.z + 0.5, 26, [0.5, 0.85, 1], 2.6, 1, 0.08, -2); glow(e.x, e.z, [0.4, 0.7, 1], 0.8); break;
      case 'forge': burst(e.x, 1, e.z, e.good ? 44 : 16, SPARK, e.good ? 9 : 5, 0.6, 0.08, 9); glow(e.x, e.z, [1, 0.6, 0.25], e.good ? 1 : 0.4); cam.shake = e.good ? 0.22 : 0.1; break;
      case 'hen': burst(e.x, 0.5, e.z, e.got ? 22 : 8, [1, 0.96, 0.86], e.got ? 2.6 : 1.8, 1.1, 0.09, 1.2); break;   // перья
      case 'plop': case 'bite': ring(e.x, e.z, e.big || e.deep ? 1.7 : 0.7, [0.6, 0.85, 1], 0.5, 24); burst(e.x, 0.1, e.z, e.big ? 40 : e.deep ? 18 : 5, [0.6, 0.85, 1], e.big ? 4 : 2, 0.6, 0.08, 7); break;
      case 'turn': burst(e.x, 1.2, e.z, 16, [1, 0.85, 0.5], 2.2, 0.6, 0.07, 2); ring(e.x, e.z, 1.4, [1, 0.8, 0.5], 0.4, 24); break;
      case 'scorch': toast(NEWS.scorch, [255, 200, 110]); burst(e.x, 1.4, e.z, 26, [1, 0.8, 0.35], 3, 0.7, 0.09, -1); cam.shake = 0.15; break;
      case 'bell': for (const k of [1, 2, 3]) ring(e.x, e.z, 5 * k, [0.7, 0.8, 1], 0.7 + k * 0.35, 40 + k * 20); cam.shake = 0.25; break;
      case 'trail': if (snowy()) tracks.trail(e.kind, e.pts); break;
      case 'call': ring(e.x, e.z, 4.5, COATS[e.id], 0.9, 60); burst(e.x, 1.6, e.z, 70, COATS[e.id], 6, 1.2, 0.14, 1); glow(e.x, e.z, [1, 0.9, 0.7], 1); flash.splice(0, 4, 0.9, 0.95, 1, 0.45); cam.shake = 0.3; break;
      case 'lit': g.dawn = [e.x, e.z, 0.5]; flash.splice(0, 4, 1, 0.75, 0.35, 0.9); burst(e.x, 3.6, e.z, 90, [1, 0.75, 0.35], 9, 1.8, 0.13, 2); glow(e.x, e.z, [1, 0.7, 0.3], 1.6); cam.shake = 0.4; toast(NEWS.lit(PLACES[e.id].name), GOLD); g.sign = signOf(w.tale, e.id); g.signT = 4.2; break;
      default:
    }
  }
  // ---------------------------------------------------------------- достижения
  /** Окошки идут по одному и не лезут в разговоры и сцены ульт; если их накопилось много сразу — одно общее. */
  function medals(dt) {
    if (g.feat && (g.feat.t += dt) > POP_LIFE) g.feat = null; const w = g.world; if (g.feat || !g.earned.length || (g.mode === 'play' && (g.cine || w.phase === 'story' || w.phase === 'travel' || (w.mode === 'story' && busy(w))))) return;
    g.feat = g.earned.length > 3 ? { many: g.earned.splice(0).length, t: 0 } : { id: g.earned.shift(), t: 0 }; play({ type: 'feat' }); for (const i of g.mine) rumble(i, 0.25, 90);
  }
  // ---------------------------------------------------------------- обучение
  /** Урок у Гэна; after — после него сразу начнётся история. */
  function toSchool(after = false) { store.set('taught', '1'); g.kind = 'school'; g.after = after; g.seats = []; enterPlay(newWorld(seed(), ['yaomi'], 'school')); g.hint = 0; g.sign = TEXT.school.sign; g.signT = 3.2; }
  function leaveSchool() { if (g.after) { g.kind = 'story'; begin(); } else toMenu(); }
  /** Кто пришёл впервые: ни сохранений, ни рекордов, и об уроке ещё не спрашивали. */
  const novice = () => !store.get('taught', '') && !g.shelf.some(Boolean) && !g.rec.runs && !g.best;
  function begin() {
    const tale = g.kind === 'story', from = g.anew ? null : g.saved;
    if (g.seats.length) { g.mine = g.seats.map((s, i) => i); g.me = 0; if (tale) { toStory(from, { mates: g.seats.map((s, i) => (i ? HERO_IDS[s.hero] : null)), couch: true }); g.anew = false; return; } enterPlay(newWorld(seed(), g.seats.map((s) => HERO_IDS[s.hero]), g.kind)); return; }
    store.set('hero', HERO_IDS[g.pick]);
    if (!g.room) { if (tale) { toStory(from); g.anew = false; } else enterPlay(newWorld(seed(), [HERO_IDS[g.pick]], g.kind)); return; }
    if (!g.host) return;
    const heroes = []; for (const p of g.room.players) heroes[p.slot] = g.room.picks[p.slot] || null; for (let i = 0; i < heroes.length; i++) heroes[i] ||= null;
    host = createHost(); g.room.busy = true; guest = null; if (tale) { toStory(from, { lead: g.me, mates: heroes.map((k) => k && (MATES.includes(k) ? k : MATES[0])) }); g.anew = false; } else enterPlay(newWorld(seed(), heroes, g.kind)); net.say({ k: 'go', kind: g.kind, w: JSON.parse(JSON.stringify(g.world)) }); tellRoom();
  }

  // ---------------------------------------------------------------- игра по сети
  const form = document.getElementById('net'), field = (id) => document.getElementById('net-' + id);
  const say = (t) => { g.note = t; g.noteT = 4; field('text').textContent = t; };
  const linking = (on) => { g.linking = on; for (const b of form.querySelectorAll('button')) b.disabled = on && b.id !== 'net-back'; };
  function toOnline(code = '') { keep(); fresh('online', g.world.ents.length > 3 ? g.world : newWorld(seed(), HERO_IDS)); form.hidden = false; shield(form); field('name').value ||= store.get('name', ''); if (code) field('code').value = code; field('text').textContent = ''; if (!g.touch) field(field('name').value ? 'code' : 'name').focus(); }
  function enterRoom(code) { startAudio(); const name = field('name').value.trim(); store.set('name', name); linking(true); field('text').textContent = TEXT.net.linking; net.enter(name, code); }
  field('create').onclick = () => enterRoom('');
  form.onsubmit = (e) => { e.preventDefault(); const c = field('code').value.replace(/\s/g, '').toUpperCase(); if (c.length === 5) enterRoom(c); else field('text').textContent = TEXT.net.badCode; };
  field('back').onclick = () => { form.hidden = true; toMenu(); }; form.onkeydown = (e) => { if (e.key === 'Escape') field('back').onclick(); };
  /** Окно открылось под пальцем: тот же тап не должен нажать в нём кнопку. */
  const shield = (el) => { if (!g.touch) return; el.style.pointerEvents = 'none'; setTimeout(() => { el.style.pointerEvents = ''; }, 400); };
  // карта памяти: окно поверх меню, пока оно открыто, клавиши игры молчат
  const move = document.getElementById('move'), part = (id) => document.getElementById('move-' + id), told = (t) => { part('text').textContent = t; }, APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let card = null, link = '', spare = null;   // card — готовый файл карты, spare — прочитанное сохранение, которому нет свободного места
  function toMove() { g.mode = 'move'; move.hidden = false; shield(move); part('code').value = ''; part('old').open = false; told(g.saved ? '' : TEXT.move.none); print(); if (!g.touch) part(g.saved ? 'save' : 'pick').focus(); }
  function offMove() { move.hidden = true; g.mode = 'menu'; g.page = 'slots'; g.cur = g.slot; input.takeUi(); canvas.focus(); }
  /** Готовим карту заранее: айфон открывает окно «поделиться» только сразу по нажатию. */
  async function print() {
    const T = g.saved, n = g.slot, day = new Date(); spare = null; part('swap').hidden = true; card = null; URL.revokeObjectURL(link); part('pic').removeAttribute('src'); part('copy').disabled = !T; part('save').disabled = true; part('pic').hidden = !T; if (!T) return;
    const file = await makeCard(await toCode(store.get(slotKey(n), '')), [PLACES[T.place].name, TEXT.card.path(clock(T.time), lampsOf(T)), TEXT.card.day(n + 1, day.toLocaleDateString('ru-RU'))], `onoyo-${n + 1}-${T.place}-${[day.getFullYear(), day.getMonth() + 1, day.getDate()].map((k) => String(k).padStart(2, '0')).join('-')}.png`);
    if (g.saved !== T) return; card = file; link = URL.createObjectURL(file); part('pic').src = link; part('pic').alt = PLACES[T.place].name; part('save').disabled = false; if (g.mode === 'move' && !g.touch && document.activeElement === document.body) part('save').focus();
  }
  part('back').onclick = offMove; move.onkeydown = (e) => { if (e.key === 'Escape') offMove(); };
  part('save').onclick = async () => {
    if (!card) return; if (APPLE && navigator.canShare?.({ files: [card] })) { try { await navigator.share({ files: [card] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = link; a.download = card.name; a.click(); told(TEXT.move.saved);
  };
  function land(to, t) { store.set(slotKey(to), JSON.stringify(t)); shelve(to); part('code').value = ''; print(); told(g.shelf[to] ? TEXT.move.done(to + 1, PLACES[t.place].name) : TEXT.move.closed); }
  /** Прочитанное сохранение ложится на свободное место; если такого нет — спрашиваем, прежде чем затереть. */
  function take(t) { const free = g.saved ? g.shelf.findIndex((s) => !s) : g.slot; if (free >= 0) { land(free, t); return; } spare = t; part('swap').hidden = false; part('swap').textContent = TEXT.move.swap(g.slot + 1); told(TEXT.move.busy(g.slot + 1, PLACES[g.saved.place].name)); part('swap').focus(); }
  part('swap').onclick = () => { if (spare) land(g.slot, spare); };
  async function insert(file) { if (!file) return; spare = null; part('swap').hidden = true; const got = file.size > HEAVY ? { why: 'alien' } : unseal(new Uint8Array(await file.arrayBuffer())), t = got.code && await fromCode(got.code); if (t) take(t); else told(TEXT.move[got.why || (gameOf(got.code) === 'ONOYO' ? 'old' : 'other')]); }
  part('pick').onclick = () => part('file').click(); part('file').onchange = async () => { const f = part('file').files[0]; await insert(f); part('file').value = ''; };
  addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); if (g.mode === 'move') insert(e.dataTransfer.files[0]); });   // файл можно бросить в окно; мимо окна — страница не должна уйти
  part('copy').onclick = async () => { const code = await toCode(store.get(slotKey(g.slot), '')); part('code').value = code; try { await navigator.clipboard.writeText(code); told(TEXT.move.copied); } catch { part('code').focus(); part('code').select(); told(TEXT.move.byHand); } };
  move.onsubmit = async (e) => { e.preventDefault(); const t = await fromCode(part('code').value); if (t) take(t); else told(TEXT.move.bad); };
  function leaveRoom() { form.hidden = true; linking(false); net.leave(); g.room = null; g.host = g.solo = false; host = guest = null; keepAlive(false); }
  const tellRoom = (to) => net.say({ k: 'l', picks: g.room.picks, kind: g.kind, busy: g.room.busy && !g.world.over }, to);
  function tellPick(go = false) { const h = HERO_IDS[g.pick]; if (g.solo) return; g.room.picks[g.me] = h; if (g.host) tellRoom(); else net.say({ k: 'h', hero: h, go }); }
  /** Кого можно выбрать: историю ведёт Яоми, рядом идут попутчицы. */
  const may = (i) => g.kind !== 'story' || !g.room || (g.host ? HERO_IDS[i] === 'yaomi' : MATES.includes(HERO_IDS[i]));
  const seat = (id) => g.room.players.find((p) => p.id === id)?.slot;
  /** По сети всё замирает: своя связь пропала или хозяин молчит. '' — всё в порядке. */
  const frozen = () => (!g.room || g.solo ? '' : net.lost ? 'returning' : guest && performance.now() - heard > 1500 ? 'waiting' : ''); let heard = 0; g.frozen = frozen;
  /** Связь пропала или все ушли: бой продолжается без остальных. */
  function goSolo() { if (inStory() && !g.host) { toMenu(); say(TEXT.net.hostLeft); return; } g.solo = true; g.room.players = g.room.players.filter((p) => p.slot === g.me); for (const e of [...g.world.ents]) if (isPlayer(e) && e.player !== g.me) dropHero(g.world, e.player); host = guest = null; g.host = true; }
  const net = createNet({
    room(old, back) {
      const first = !g.room || g.room.code !== net.room, me = net.players.find((p) => p.id === net.you);
      const before = first ? net.players : g.room.players, news = net.players.find((p) => !before.some((q) => q.id === p.id)), quit = before.find((p) => !net.players.some((q) => q.id === p.id)), turn = net.players.find((p) => before.some((q) => q.id === p.id && !q.away !== !p.away));
      if (!first && !back) { if (turn) say(TEXT.net[turn.away ? 'gone' : 'again'](turn.name)); else if (quit) say(TEXT.net.left(quit.name)); else if (news) say(TEXT.net.came(news.name)); }
      g.room = { code: net.room, you: net.you, host: net.host, players: net.players, picks: first ? {} : g.room.picks, busy: first ? false : g.room.busy, rejoin: false }; g.me = me.slot; g.names = []; for (const p of net.players) g.names[p.slot] = p.name;
      const was = g.host; g.host = net.isHost; for (const i in g.room.picks) if (!net.players.some((p) => p.slot === +i)) delete g.room.picks[i];
      if (first) { form.hidden = true; canvas.focus(); linking(false); g.solo = false; g.seats = []; input.split = false; toSelect(); if (g.host) net.say({ k: 'back' }); return; }
      if (back && !g.host && live()) { heard = performance.now(); g.room.rejoin = true; g.pick = Math.max(0, HERO_IDS.indexOf(g.world.ents.find((e) => e.player === g.me)?.kind)); tellPick(true); return; }   // вернулись посреди игры: просим мир целиком
      if (!was && old !== net.host && live() && inStory()) { guest = null; g.room.busy = false; g.kind = 'run'; toSelect(); say(TEXT.net.hostLeftStory); }   // чужую историю без хозяина не продолжить
      else if (g.host && !was && old !== net.host) { say(TEXT.net.youLead); guest = null; if (live()) host = createHost(); else g.room.busy = false; }
      if (g.host) { if (host) for (let i = 0; i < 4; i++) if (!g.names[i]) { host.forget(i); if (g.world.ents.some((e) => e.player === i)) dropHero(g.world, i); } tellRoom(); } else if (g.mode === 'select') tellPick();
    },
    msg(from, d) {
      const i = seat(from); if (!g.room || !d || i === undefined) return;
      if (g.host) {
        if (d.k === 'i' && host) host.receive(i, d);
        if (d.k === 'h' && HERO_IDS.includes(d.hero)) {
          g.room.picks[i] = d.hero;
          if (d.go && host && live() && !g.world.over) { host.forget(i); if (g.world.ents.some((e) => e.player === i && !e.friend)) { /* вернулась на своё место */ } else if (inStory()) joinStory(g.world, i, d.hero); else addHero(g.world, i, d.hero, (i - 1.5) * 1.5); net.say({ k: 'go', kind: g.kind, w: JSON.parse(JSON.stringify(g.world)) }, from); }
          tellRoom();
        }
      } else if (from === net.host) {
        if (d.k === 'l') { g.room.picks = { ...d.picks }; g.room.busy = d.busy; g.kind = d.kind; if (g.room.rejoin && !d.busy && g.mode !== 'select') { guest = null; toSelect(); } if (g.mode === 'select' && !may(g.pick)) { g.pick = [0, 1, 2, 3].find(may); tellPick(); } }
        if (d.k === 'go' || d.k === 's') heard = performance.now();
        if (d.k === 'go' && d.w.ents.some((e) => e.player === g.me)) { g.room.rejoin = false; guest = createGuest(g.me); g.pin = undefined; g.kind = d.kind; g.mine = [g.me]; if (d.kind === 'story') Object.assign(d.w, { ghost: true, crumbs: [], live: {}, later: [], events: [] }); enterPlay(d.w); }
        if (d.k === 's' && guest && live()) for (const e of guest.apply(g.world, d)) onEvent(e);
        if (d.k === 'back' && g.mode !== 'select') { guest = null; g.room.busy = false; toSelect(); }
      }
    },
    lost() { /* frozen() остановит бой и покажет строку */ },
    close() { if (live()) { const own = !inStory() || g.host; goSolo(); say(own ? TEXT.net.lostSolo : TEXT.net.lostHost); } else { g.room = null; toMenu(); say(TEXT.net.lost); } },
    error(t) { linking(false); say(t); },
  });
  const live = () => g.mode === 'play' || ((g.mode === 'pause' || g.mode === 'book') && !!g.room);   // по сети пауза — только меню поверх боя

  // ---------------------------------------------------------------- частицы и события боя
  const rnd = (a, b) => a + Math.random() * (b - a);
  function burst(x, y, z, n, c, sp, life, size = 0.09, grav = 9) {
    for (let i = 0; i < n && parts.length < 420; i++) { const a = rnd(0, 6.28), u = rnd(-0.2, 1), s = rnd(0.3, 1) * sp; parts.push({ x, y, z, vx: Math.sin(a) * s, vy: u * s, vz: Math.cos(a) * s, c, life: life * rnd(0.6, 1), age: 0, size, grav }); }
  }
  const number = (e, s, c) => g.numbers.push({ x: e.x + rnd(-0.3, 0.3), z: e.z, s: String(s), c, age: 0, up: /^[-+]?\d+$/.test(s) ? 0 : 1 });   // слово встаёт строкой выше числа
  const SPARK = [1, 0.85, 0.45];
  /** Сталь о сталь: раскалённые искры снопом вбок от удара, отскакивают от земли; в точке удара — вспышка-звезда. a — куда шёл удар, power — от 0 до 1.5. */
  const embers = [], stars = [];
  function clash(x, y, z, a, power) {
    const dx = Math.sin(a), dz = Math.cos(a), n = Math.round(12 + 52 * power), lean = Math.random() < 0.5 ? 1 : -1;
    for (let i = 0; i < n && embers.length < 260; i++) {
      const side = (i % 5 ? lean : -lean) * rnd(0.25, 1), up = rnd(-0.25, 0.95), back = rnd(-0.55, 0.35), sp = (4 + 12 * Math.random() ** 1.4) * (0.55 + 0.45 * power), l = Math.hypot(side, up, back) || 1;
      embers.push({ x, y: y + rnd(-0.12, 0.12), z, vx: (dz * side + dx * back) / l * sp, vy: up / l * sp + 1.4, vz: (-dx * side + dz * back) / l * sp, age: -rnd(0, 0.03), life: rnd(0.22, 0.5) + (Math.random() < 0.3 ? rnd(0.2, 0.6) : 0), w: rnd(0.03, 0.06) * (0.8 + 0.4 * power) });
    }
    if (power > 0.5) stars.push({ x, y, z, age: 0, r: 0.7 + 0.8 * power, turn: rnd(0, 3.1), n: 7 }); glow(x, z, [1, 0.55, 0.2], 0.03 + 0.05 * power);
  }
  function drawClash(tri, dt) {
    const eye = cam.eye, hot = (k) => (k < 0.07 ? [1, 0.92, 0.72] : k < 0.5 ? [1, 0.7, 0.26] : k < 0.8 ? [1, 0.4, 0.1] : [0.7, 0.16, 0.05]);
    for (let i = embers.length - 1; i >= 0; i--) {
      const p = embers[i]; p.age += dt; if (p.age > p.life) { embers.splice(i, 1); continue; } const drag = Math.exp(-3.2 * dt); p.vx *= drag; p.vz *= drag; p.vy = p.vy * Math.exp(-1.6 * dt) - 15 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.vy < 0) { p.y = 0.05; p.vy *= -0.42; p.vx *= 0.7; p.vz *= 0.7; }
      const k = Math.max(0, p.age / p.life), t = 0.05 + 0.03 * (1 - k), q = [p.x - p.vx * t, p.y - p.vy * t, p.z - p.vz * t], v = [p.x - q[0], p.y - q[1], p.z - q[2]], s = norm(cross(v, sub(eye, q))), w = p.w * (1 - 0.6 * k), c = hot(k), A = [p.x + s[0] * w, p.y + s[1] * w, p.z + s[2] * w], B = [p.x - s[0] * w, p.y - s[1] * w, p.z - s[2] * w];
      tri(q, A, B, c, 1.7 - 0.8 * k); tri(A, B, [p.x + v[0] * 0.18, p.y + v[1] * 0.18, p.z + v[2] * 0.18], c, 1.7 - 0.8 * k);
    }
    for (let i = stars.length - 1; i >= 0; i--) {   // звезда: тонкие лучи из точки удара, живёт несколько кадров
      const p = stars[i]; p.age += dt; const k = p.age / 0.13; if (k > 1) { stars.splice(i, 1); continue; } const f = norm(sub(eye, [p.x, p.y, p.z])), r = norm(cross([0, 1, 0], f)), u = cross(f, r), at = (a, d) => [p.x + (r[0] * Math.cos(a) + u[0] * Math.sin(a)) * d + f[0] * 0.5, p.y + (r[1] * Math.cos(a) + u[1] * Math.sin(a)) * d + f[1] * 0.5, p.z + (r[2] * Math.cos(a) + u[2] * Math.sin(a)) * d + f[2] * 0.5];
      for (let j = 0; j < p.n; j++) { const a = p.turn + j / p.n * 6.283, d = p.r * (j % 2 ? 0.5 : 1) * (0.5 + 0.5 * k); tri(at(a, d), at(a + 1.45, 0.09 * (1 - k) + 0.02), at(a - 1.45, 0.09 * (1 - k) + 0.02), j % 2 ? [1, 0.72, 0.34] : [1, 0.92, 0.72], 1 - k * 0.7); }
    }
  }
  /** Звуки и вспышки номера на экране выбора. */
  function onCue(c, e, v) {
    const { x, z } = e, p = v.tip || [x, 1.4, z];
    if (c === 'cuts') play({ type: 'cut', n: 3 }); else if (c === 'petals') burst(x, 1.5, z - 1.2, 44, [1, 0.5, 0.62], 4.5, 1.3, 0.09, 1.2);
    else if (c === 'flash') { flash.splice(0, 4, 0.75, 0.85, 1, 0.3); burst(p[0], p[1], p[2], 8, [0.75, 0.85, 1], 3, 0.4, 0.03, 2); }
    else if (c === 'aurora') { burst(x - 0.45, 0.6, z, 30, [0.6, 1, 0.9], 4, 1.1, 0.08, -1); flash.splice(0, 4, 0.7, 0.5, 1, 0.22); }
    else if (c === 'sparks') { burst(x, 1.36, z - 0.5, 40, [0.4, 0.95, 1], 6, 0.8, 0.07, 5); }
    else if (c === 'land') { play({ type: 'dodge' }); burst(x, 0.5, z, 18, [0.55, 0.6, 0.75], 4, 0.6, 0.12, 1); }
    else if (c === 'smoke') { play({ type: 'smoke' }); for (const y of [0.9, 1.5, 2]) burst(x, y, z, 22, [0.42, 0.45, 0.62], 2.6, 0.9, 0.17, -0.5); }
    else { play({ type: c, n: 1, kind: 'bolt' }); if (c === 'click') burst(...v.mouth, 10, [1, 0.9, 0.7], 3, 0.35, 0.05, 3); if (c === 'draw') burst(...(v.mouth || p), 8, [1, 0.8, 0.6], 3, 0.3, 0.05, 3); if (c === 'shot') burst(...p, 9, [0.7, 0.85, 1], 3, 0.4, 0.06, 3); if (c === 'crack') cam.shake = 0.3; }
  }
  const ring = (x, z, r, c, life = 0.45, n = 44) => rings.push({ x, z, r, c, life, age: 0, n });
  const glow = (x, z, c, life) => glows.push({ x, z, c, life, age: 0 });
  const TINT = { yaomi: [1, 0.2, 0.28], luna: [0.65, 0.75, 1], aurora: [0.8, 0.45, 1], reya: [0.15, 0.85, 1] };
  /** Шаги: звук — в тот миг, когда нога в анимации касается земли, и такой, какая это земля. */
  const HEFT = { ronin: 1, oni: 1, shogun: 1 };
  function tread(e, v, loud) {
    const n = Math.floor(v.phase / Math.PI - 0.5), was = v.tread; v.tread = n; if (snowy()) scuff(e, v); if (was === undefined || n === was || g.mode !== 'play' || !(v.move > 0.45) || e.hid || e.st === 'dodge' || e.st === 'dead' || airOf(e) > 0.05) return;
    const speed = Math.hypot(e.vx, e.vz), run = speed > 5.6; if (snowy() && !e.airy) tracks.foot(e.rx, e.rz, e.rf, n % 2 ? 1 : -1, run, HEFT[e.kind] ? 1.35 : 1); if (Math.hypot(e.rx - cam.x, e.rz - cam.z) > 17) return; footfall(e, run, loud);
    if (run && FOES[e.kind] === undefined && Math.random() < 0.6) { const k = underfoot(built, e.rx, e.rz); if (['dirt', 'sand', 'gravel'].includes(k)) burst(e.rx, 0.08, e.rz, 2, [0.42, 0.38, 0.34], 1, 0.45, 0.08, 1); else if (k === 'snow') burst(e.rx, 0.1, e.rz, built.P.ground >= 28 ? 6 : 3, [0.8, 0.86, 1], 1.4, 0.5, 0.06, 2); }
  }
  function footfall(e, run, loud) {
    const k = underfoot(built, e.rx, e.rz); stepSound(k, { x: e.rx, z: e.rz, run, vol: loud, heavy: !!HEFT[e.kind] });
    if (k === 'water') { ring(e.rx, e.rz, run ? 1.1 : 0.7, [0.5, 0.75, 1], 0.55, 22); burst(e.rx, 0.1, e.rz, run ? 8 : 4, [0.6, 0.8, 1], run ? 2.6 : 1.5, 0.4, 0.05, 7); }
  }
  /** Дрожь в руках: геймпад того, кто играет на месте i, или телефон. power — сила от 0 до 1, ms — сколько длится. */
  function rumble(i, power, ms) {
    if (!g.shake || !g.mine.includes(i)) return; const dev = g.seats.length ? g.seats[i]?.dev : 'kb'; if (dev === undefined) return;
    if (isKeys(dev) && !input.pad) { if (input.touch && navigator.vibrate) navigator.vibrate(Math.round(ms * (0.3 + 0.7 * power))); return; }
    const pad = navigator.getGamepads && [...navigator.getGamepads()].find((p) => p && p.connected && (isKeys(dev) ? p.mapping === 'standard' : p.index === dev)), M = pad && pad.vibrationActuator; if (M && M.playEffect) M.playEffect('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: Math.min(1, power + 0.2) }).catch(() => {});
  }
  /** Чья героиня стоит в точке удара. */
  const struck = (e) => g.world.ents.filter((h) => isPlayer(h) && !h.friend).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]?.player;
  function onEvent(e) {
    if (g.mode === 'play') { if (e.type === 'parry') rumble(e.by, e.broke ? 1 : 0.8, e.broke ? 260 : 130); else if (e.type === 'block' && e.by >= 0) rumble(e.by, 0.35, 60); else if (e.type === 'hit' && e.hero && e.dmg) rumble(struck(e), 0.6, 180); }
    if (g.mode === 'play') play(e, e.by >= 0 ? g.world.ents.find((o) => o.player === e.by)?.kind : undefined); if (inStory()) storyEvent(e);
    switch (e.type) {
      case 'hit':
        if (e.soft) { number(e, e.dmg, [150, 235, 140]); burst(e.x, 1.1, e.z, 4, [0.6, 0.9, 0.5], 3, 0.3, 0.06); break; }
        if (e.guard) { number(e, POP.guard, [150, 150, 165]); clash(e.x, 1.25, e.z, e.a, 0.08); } if (e.crit) number(e, POP.crit, [255, 150, 60]);
        if (e.hero && inStory()) number(e, e.dmg ? `-${e.dmg}` : POP.stand, e.dmg ? [255, 80, 90] : [150, 235, 140]); else number(e, e.dmg, e.hero ? [255, 80, 90] : e.heavy ? [255, 205, 90] : [240, 235, 225]);
        burst(e.x, 1.1, e.z, e.heavy ? 16 : 9, e.hero ? [0.9, 0.1, 0.15] : [0.85, 0.16, 0.2], e.heavy ? 6 : 4.5, 0.5);
        cam.shake = Math.max(cam.shake, e.hero ? 0.28 : e.heavy ? 0.2 : 0.09);
        if (e.hero) flash.splice(0, 4, 0.8, 0.05, 0.1, 0.5);
        break;
      case 'parry': number(e, POP.parry, [255, 225, 130]); clash(e.x, 1.3, e.z, e.a, e.broke ? 1.5 : e.balk ? 1.2 : 0.9); cam.shake = e.balk ? 0.3 : 0.22; flash.splice(0, 4, 1, 0.9, 0.6, 0.28); break;
      case 'cue': number({ x: e.x, z: e.z }, POP.now, [255, 225, 130]); glow(e.x, e.z, [1, 0.85, 0.4], 0.2); break;
      case 'learnt': ring(e.x, e.z, 3, [0.6, 1, 0.55], 0.6, 40); burst(e.x, 0.6, e.z, 26, [0.7, 1, 0.55], 3.2, 0.8, 0.08, -1); rumble(g.me, 0.5, 120); break;
      case 'spar': { const h = leadOf(g.world) || g.world.ents.find(isPlayer); if (h) number(h, POP[e.how], e.how === 'early' ? [255, 170, 90] : [255, 110, 110]); break; }
      case 'block': clash(e.x, 1.25, e.z, e.a, 0.12); cam.shake = 0.1; break;
      case 'eat': burst(e.x, 1.3, e.z, 5, [0.95, 0.95, 0.9], 1.2, 0.5, 0.06, 4); break;
      case 'heal': number(e, `+${e.n}`, [150, 235, 140]); burst(e.x, 0.8, e.z, 26, [0.5, 1, 0.55], 2.6, 0.9, 0.08, -2); break;
      case 'evade': number(e, POP.evade, [150, 210, 255]); break;
      case 'dodge': { const h = g.mode === 'play' && built && g.world.ents.find((o) => o.player === e.by); if (h && h.rx !== undefined) footfall(h, true, 1); } burst(e.x, 0.15, e.z, 7, [0.45, 0.45, 0.52], 2.5, 0.5, 0.12, 1); break;
      case 'iai': burst(e.x, 1, e.z, 14, [0.6, 0.85, 1], 5, 0.4, 0.07, 2); cam.shake = 0.16; break;
      case 'finale': { const c = TINT[e.kind]; for (let i = 0; i < 3; i++) burst(e.x, 0.6 + i, e.z, 50, i ? c : [1, 0.95, 0.95], 13, 1.5, 0.12, 2); ring(e.x, e.z, 9, c, 0.9, 90); ring(e.x, e.z, 5, [1, 1, 1], 0.6, 60); glow(e.x, e.z, c, 1.2); cam.shake = 0.7; break; }
      case 'taiko': ring(e.x, e.z, e.good ? 3.4 : 1.6, e.good ? [1, 0.8, 0.4] : [0.7, 0.5, 0.45], 0.45, 44); burst(e.x, 1.5, e.z - 0.8, e.good ? 16 : 5, [1, 0.8, 0.45], 3.4, 0.5, 0.07, 3); cam.shake = e.good ? 0.09 : 0.04; break;
      case 'glow': burst(e.x, 1.1, e.z, 22, [0.8, 1, 0.42], 2.4, 0.9, 0.08, -0.6); break;
      case 'shy': burst(e.x, 1.1, e.z, 14, [0.62, 0.9, 0.35], 4.2, 0.7, 0.06, -0.4); break;
      case 'lamps': ring(e.x, e.z, e.full ? 4 : 2, [1, 0.8, 0.4], 0.7, 44); burst(e.x, 1.8, e.z, e.full ? 60 : 24, [1, 0.8, 0.42], e.full ? 5 : 3, 1.2, 0.09, -0.8); if (e.full) glow(e.x, e.z, [1, 0.75, 0.35], 0.9); break;
      case 'serve': if (e.x !== undefined) burst(e.x, 1.6, e.z, 16, [1, 0.72, 0.8], 2.2, 0.7, 0.07, 0.6); break;
      case 'knead': burst(e.x - 2.4, 1.5, e.z + 1.35, e.good ? 14 : 5, [0.98, 0.95, 0.88], 2, 0.45, 0.06, 5); break;
      case 'shoo': burst(e.x, 1.4, e.z, 10, [0.9, 0.92, 1], 3, 0.35, 0.07, 3); break;
      case 'rip': case 'thud': case 'clack': cam.shake = 0.06; break;
      case 'huff': burst(e.x, 1.7, e.z, 12, [0.8, 0.85, 0.95], 1.6, 0.9, 0.16, -0.8); break;
      case 'splat': burst(e.x, 0.9, e.z, 14, [0.86, 0.93, 1], 3.2, 0.45, 0.09, 6); if (snowy()) tracks.dent(e.x, e.z, 0.4, 0.4, 0, 0.6); break;
      case 'snowhit': burst(e.x, 1.1, e.z, 30, [0.92, 0.96, 1], 4.6, 0.6, 0.11, 6); if (e.hero) cam.shake = 0.12; break;
      case 'snowback': number(e, POP.back, [150, 210, 255]); burst(e.x, 1.2, e.z, 12, [0.8, 0.9, 1], 5, 0.35, 0.07, 4); break;
      case 'snowout': number(e, POP.out, e.hero ? [255, 150, 90] : [255, 225, 130]); burst(e.x, 0.4, e.z, 26, [0.9, 0.95, 1], 3.4, 0.8, 0.12, 5); if (snowy()) tracks.dent(e.x, e.z, 0.9, 0.9, 0, 0.85); break;
      case 'shot': if (e.kind !== 'snow') burst(e.x, 1.25, e.z, 3, [0.7, 0.8, 1], 2.5, 0.2, 0.05, 1); break;
      case 'chip': burst(e.x, 1.1, e.z, 4, SPARK, 3, 0.25, 0.05); break;
      case 'smoke': burst(e.x, 0.9, e.z, 46, [0.5, 0.45, 0.6], 4.5, 1, 0.2, -0.6); break;
      case 'lash': if (e.len) bolts.push({ a: [e.x, 1.1, e.z], b: [e.x + Math.sin(e.f) * e.len, 1.1, e.z + Math.cos(e.f) * e.len], age: -0.1, chain: true }); cam.shake = Math.max(cam.shake, 0.2); break;
      case 'bolt': for (const [q, k] of [[0.5, 0.6], [-0.4, 0]]) bolts.push({ a: [e.x + q, 11, e.z + k], b: [e.x, 0.1, e.z], age: -0.08 }); burst(e.x, 0.3, e.z, 26, [0.75, 0.85, 1], 8, 0.5, 0.1, 5); glow(e.x, e.z, [0.6, 0.75, 1], 0.4); ring(e.x, e.z, e.r, [0.7, 0.85, 1], 0.35, 30); cam.shake = Math.max(cam.shake, 0.3); break;
      case 'boom': if (snowy()) tracks.dent(e.x, e.z, 1.7, 1.7, 0, 0.75); burst(e.x, 0.9, e.z, 46, [1, 0.7, 0.35], 9, 0.7, 0.12, 5); ring(e.x, e.z, 2.6, [0.7, 0.8, 1]); glow(e.x, e.z, [1, 0.6, 0.3], 0.5); cam.shake = 0.3; break;
      case 'slam': { if (snowy()) tracks.dent(e.x, e.z, 1.5, 1.5, 0, 0.8); const c = e.foe ? [1, 0.4, 0.2] : TINT.aurora; burst(e.x, 0.2, e.z, 40, c, 8, 0.7, 0.11, 7); ring(e.x, e.z, 2.7, c); glow(e.x, e.z, c, 0.5); cam.shake = e.foe ? 0.5 : 0.34; break; }
      case 'burst': burst(e.x, 0.3, e.z, 22, [1, 0.55, 0.25], 7, 0.6, 0.12, 5); glow(e.x, e.z, [1, 0.5, 0.25], 0.35); cam.shake = Math.max(cam.shake, 0.16); break;
      case 'roar': cam.shake = Math.max(cam.shake, e.big ? 0.6 : 0.25); if (e.big) ring(e.x, e.z, 7, [1, 0.35, 0.3], 0.8, 70); break;
      case 'blink': burst(e.x, 1, e.z, 34, [0.4, 0.8, 1], 6, 0.7, 0.11, 1); break;
      case 'spark': bolts.push({ a: [e.x, 1.1, e.z], b: [e.tx, 1.1, e.tz], age: 0 }); break;
      case 'phoenix': number(e, POP.phoenix, [255, 190, 90]); burst(e.x, 0.8, e.z, 60, [1, 0.6, 0.2], 8, 1.2, 0.13, -2); ring(e.x, e.z, 4, [1, 0.6, 0.2], 0.8, 60); flash.splice(0, 4, 1, 0.6, 0.2, 0.5); break;
      case 'clear': ring(e.x ?? cam.x, e.z ?? cam.z, 11, [1, 0.8, 0.4], 1.1, 90); break;
      case 'won': flash.splice(0, 4, 1, 0.9, 0.7, 1); break;
      case 'execute': number(e, POP.execute, [255, 170, 80]); burst(e.x, 1.1, e.z, 30, [1, 0.3, 0.12], 8, 0.6); cam.shake = 0.3; flash.splice(0, 4, 1, 0.4, 0.15, 0.25); break;
      case 'die': burst(e.x, 0.9, e.z, 26, [0.5, 0.12, 0.2], 4, 1, 0.1, 3); break;
      case 'spawn': burst(e.x, 0.2, e.z, 18, [0.35, 0.3, 0.45], 3, 0.9, 0.16, -1); break;
      default:
    }
  }
  const petals = Array.from({ length: 300 }, () => ({ x: rnd(-14, 14), y: rnd(0, 7), z: rnd(-14, 14), s: rnd(0, 6.28) }));

  // ---------------------------------------------------------------- камера
  /** Сколько деталей построек и деревьев стоит между точками p и q. Смотрим на то, что нарисовано: крыша ворот ходить не мешает, а кадр закрывает. */
  function between(p, q) {
    const v = sub(q, p); let n = 0;
    for (const q of stock) {
      const m = q[1], part = q[4]; if (q[3] === 2 || (part && (part.k === 'h' ? !visible(q) : part.k !== 'r' || !visible(q)))) continue; let a = 0, b = 1;   // em 2 — земля
      for (let k = 0; k < 3 && a <= b; k++) { const half = (Math.abs(m[k]) + Math.abs(m[4 + k]) + Math.abs(m[8 + k])) / 2, lo = m[12 + k] - half - p[k], hi = m[12 + k] + half - p[k]; if (Math.abs(v[k]) < 1e-6) { if (lo > 0 || hi < 0) a = 2; } else { const s = lo / v[k], t = hi / v[k]; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } }
      if (a <= b) n++;
    }
    return n;
  }
  /** Откуда смотреть на разговор: сбоку, чтобы никто и ничто не закрывало обеих, и поближе к тому, как камера стояла. */
  function sideOf(h, o) {
    const a = Math.atan2(o.rx - h.rx, o.rz - h.rz), x = (h.rx + o.rx) / 2, z = (h.rz + o.rz) / 2, c = Math.cos(CHAT[0]) * CHAT[1], y = 0.8 + Math.sin(CHAT[0]) * CHAT[1];
    let best = a + 1.25, m = 1e9; for (const k of [1.25, 0.85, 1.7, 0.5, 2.2]) for (const s of [-1, 1]) { const p = a + s * k, eye = [x + Math.sin(p) * c, y, z + Math.cos(p) * c], shut = [h, o].reduce((n, e) => n + Math.min(4, between(eye, [e.rx, 1.4, e.rz])) + Math.min(4, between(eye, [e.rx, 0.5, e.rz])), 0), v = shut * 1.5 + Math.abs(Math.atan2(Math.sin(p - cam.yaw), Math.cos(p - cam.yaw))) + Math.abs(k - 1.25) * 1.5; if (v < m) { m = v; best = p; cam.shut = shut > 0; } } return best;   // shut — совсем свободного места нет: тогда помеха перед ними прозрачна
  }
  /** Собеседник далеко — босс на другом конце двора. Смотрим из-за плеча героини на него: сбоку от середины не видно ни одной. */
  function overOf(h, o) {
    const a = Math.atan2(h.rx - o.rx, h.rz - o.rz), c = Math.cos(OVER[0]) * OVER[1], y = 0.8 + Math.sin(OVER[0]) * OVER[1]; let best = a + 0.4, m = 1e9;
    for (const k of [0.4, 0.25, 0.12, 0.7, 1]) for (const s of [-1, 1]) { const p = a + s * k; let v = Math.abs(k - 0.4) * 1.5; for (const t of [NEAR, FAR]) { const x = lerp(h.rx, o.rx, t), z = lerp(h.rz, o.rz, t), eye = [x + Math.sin(p) * c, y, z + Math.cos(p) * c]; v += Math.min(4, between(eye, [o.rx, 1.2, o.rz])); if (t === NEAR) v += Math.min(4, between(eye, [h.rx, 1.2, h.rz])); }
      if (v < m) { m = v; best = p; } } cam.shut = m > 1; return best;   // чья бы ни была строка, видно должно быть обеих
  }
  /** С кем говорит героиня h: житель или босс, который участвует в разговоре и стоит рядом. У предмета собеседника нет. */
  function partner(h) {
    const w = g.world, says = new Set((TALKS[w.scene] || []).map((l) => (Array.isArray(l) ? l[0] : l.who || '').toLowerCase())), near = (o, r) => Math.hypot(o.rx - h.rx, o.rz - h.rz) < r;
    return w.folk.find((o) => (o.id === w.with || says.has(o.name.toLowerCase())) && near(o, 7)) || w.ents.find((e) => FOES[e.kind]?.boss && (w.arena || e.kneel || says.has(FOES[e.kind].name.split(',')[0].toLowerCase())) && near(e, 22));   // до боя и сразу после в кадре босс, даже если о нём говорит рассказчик
  }
  function updateCamera(dt) {
    const all = g.world.ents.filter(isPlayer), up = all.filter((e) => e.hp > 0), own = up.find((e) => e.player === g.me), couch = g.mine.length > 1 || g.mode === 'title' || g.mode === 'menu' || g.mode === 'online' || g.mode === 'couch';
    // общий экран — середина всех; иначе своя героиня, а если пала — та, что ещё сражается
    let k = 1 - Math.exp(-7 * dt), heroes = couch ? (up.length ? up : all) : [own || up[0] || all.find((e) => e.player === g.me) || all[0]], near = 0; if (!heroes[0]) return;
    const tale = inStory(), talk = g.world.phase === 'story' && (tale ? wordOf(g.world.scene, g.world.line) : lineOf(g.world.scene, g.world.line, 'yaomi')), boss = !tale && talk && talk.who && talk.who !== 'hero' && g.world.ents.find((e) => FOES[e.kind]?.boss);
    let mate = null, gap = 1e9; if (tale && talk) for (const h of heroes) { const o = partner(h), d = o ? Math.hypot(o.rx - h.rx, o.rz - h.rz) : 1e9; if (d < gap) { gap = d; mate = o; heroes = [h]; } }   // в кадре обе: собеседник и та, кто к нему ближе
    const alone = tale && talk && !mate && g.world.scene !== 'wake';   // осматривает предмет или думает вслух: камера остаётся, где стояла, и лишь немного приближается
    if (talk) { near = alone ? 0.4 : 1; if (boss) heroes = [boss]; } cam.near = lerp(cam.near || 0, near, 1 - Math.exp(-4 * dt)); cam.face = lerp(cam.face || 0, talk && !boss && !mate && !alone ? 1 : 0, 1 - Math.exp(-3 * dt));   // говорит героиня — смотрим ей в лицо
    let far = 0; if (g.mine.length > 1) for (const a of heroes) for (const b of heroes) far = Math.max(far, Math.hypot(a.rx - b.rx, a.rz - b.rz)); cam.far = lerp(cam.far || 0, far, 1 - Math.exp(-3 * dt));
    const rival = !talk && live() && g.world.snow ? g.world.ents.filter((e) => e.kind === 'snowkid') : [], mean = (k) => rival.reduce((s, e) => s + e[k], 0) / rival.length;
    const foe = rival.length ? { rx: mean('rx'), rz: mean('rz') } : !talk && live() && g.world.ents.find((e) => FOES[e.kind]?.boss && e.hp > 0 && !e.sleep), big = foe ? Math.min(14, Math.hypot(foe.rx - heroes[0].rx, foe.rz - heroes[0].rz)) : 0; cam.boss = lerp(cam.boss || 0, big, 1 - Math.exp(-3 * dt));   // босса держим в кадре
    if (mate) {
      const h = heroes[0], far = gap > 6, id = mate.id + (far ? 'f' : ''); if (cam.pairId !== id) { cam.side = far ? overOf(h, mate) : sideOf(h, mate); cam.lead = FAR; } cam.pairId = id; heroes = [h, mate];
      if (far) { const who = (talk.who || '').toLowerCase(), name = (mate.name || FOES[mate.kind].name).split(',')[0].toLowerCase(); if (who) cam.lead = who === name ? FAR : NEAR; heroes = [{ rx: lerp(h.rx, mate.rx, cam.lead), rz: lerp(h.rz, mate.rz, cam.lead) }]; k *= 0.35; }   // камера плавно едет к той, кто говорит
    } else if (!talk) cam.pairId = 0;
    cam.pair = lerp(cam.pair || 0, mate ? 1 : 0, 1 - Math.exp(-3 * dt)); if (talk) cam.over = lerp(cam.over || 0, mate && gap > 6 ? 1 : 0, 1 - Math.exp(-5 * dt)); const chat = CHAT.map((v, i) => lerp(v, OVER[i], cam.over || 0));
    const view = (tale && talk && built.P?.views?.[g.world.scene]) || (tale && busy(g.world) && viewOf(g.world, R.size.w < R.size.h)); if (view) { cam.view = view; heroes = [{ rx: view[0], rz: view[1] }]; k *= 0.3; } cam.show = lerp(cam.show || 0, view ? 1 : 0, 1 - Math.exp(-2.2 * dt));   // место показывает себя само: views в places*.js
    const x = heroes.reduce((s, e) => s + e.rx, 0) / heroes.length, z = heroes.reduce((s, e) => s + e.rz, 0) / heroes.length;
    const title = ['title', 'menu', 'online', 'couch', 'move'].includes(g.mode), base = inStory() ? 0.8 : 0.72;   // base — наклон
    if (g.mode === 'select') {
      cam.x = 0; cam.z = 3.4; cam.yaw = Math.sin(g.time * 0.5) * 0.06; cam.dist = 15;
    } else {
    // в пути смотрим чуть вперёд, в бою — ещё и на тех, кто рядом; пока место показывает себя или идёт разговор, ничего не сдвигаем
    const free = live() && !talk && !view && !title, mid = { x, z }, go = free && !foe ? ahead(heroes.reduce((s, e) => s + e.vx, 0) / heroes.length, heroes.reduce((s, e) => s + e.vz, 0) / heroes.length, cam.yaw) : [0, 0], F = free && !foe ? battle(g.world.ents.filter((e) => FOES[e.kind] && e.hp > 0 && !e.sleep && !e.kneel && !e.spar), mid) : { x: 0, z: 0, more: 0 }, q = 1 - Math.exp(-2.2 * dt);
    cam.fore = cam.fore.map((v, i) => lerp(v, go[i], q)); for (const a in F) cam.fight[a] = lerp(cam.fight[a], F[a], q);
    cam.x = lerp(cam.x, x + cam.fore[0] + cam.fight.x, k); cam.z = lerp(cam.z, z + cam.fore[1] + cam.fight.z, k);
    }
    if (foe && !couch) { cam.x = lerp(cam.x, lerp(x, foe.rx, 0.32), k); cam.z = lerp(cam.z, lerp(z, foe.rz, rival.length ? 0.5 : 0.32), k); }
    cam.in = lerp(cam.in || 0, open.length && !foe && heroes.every((h) => homeAt(built, h.rx, h.rz)) ? 1 : 0, 1 - Math.exp(-3.5 * dt)); cam.hall = lerp(cam.hall || 0, cam.in > 0.5 && open.some((h) => h.H.wide) ? 1 : 0, 1 - Math.exp(-3.5 * dt));   // под крышей камера ближе, а в большом доме ещё и ниже: видны дальняя стена и балки
    if (title) { cam.yaw += dt * 0.12; cam.dist = 15; }
    else if (live() && !talk && !view) {   // угол и даль — у места (camera.js), а если героиню что-то закрыло — ещё и в обход; в разговоре камера стоит сама
      const c = { x, z }, L = lookOf(g.world.tale?.place, c.x, c.z), tall = Math.sin(base) * cam.dist, wide = Math.cos(base) * cam.dist;
      if (inStory() && cam.in < 0.5) dodge.look((s) => { const a = L.yaw + s, h = heroes[0]; return Math.max(...heroes.map((e) => between([h.rx + Math.sin(a) * wide, 0.8 + tall, h.rz + Math.cos(a) * wide], [e.rx, 1.3, e.rz]))); }); else dodge.reset();
      const to = angDiff(cam.yaw, L.yaw + dodge.side), most = dt * 0.9; cam.yaw += clamp(to * (1 - Math.exp(-1.8 * dt)), -most, most); cam.dist = lerp(cam.dist, awayOf(inStory()) + L.more + cam.fight.more, 1 - Math.exp(-1.6 * dt));
    }
    cam.shake *= Math.exp(-9 * dt);
    const pick = g.mode === 'select';
    cam.aspect = R.size.w / R.size.h;
    // на высоком экране отдаляемся по ширине, чтобы было видно врагов по бокам
    const fov = cam.aspect < 1 ? 2 * Math.atan(Math.tan(FOV / 2) / Math.max(0.55, cam.aspect)) : FOV; cam.tan = Math.tan(fov / 2);
    // выбор: героиня во весь рост; карточка справа (широкий экран) или снизу — g.card говорит, какую долю занимают она и имена сверху
    const c = g.card || { x: 0, y: 0, t: 0 }, posed = pick && vis.get(g.world.ents.find((e) => e.player === g.pick)?.id), wide = posed ? wideAt(HERO_IDS[g.pick], posed.showT || 0) : 1; if (pick) cam.pull = lerp(cam.pull || wide, wide, 1 - Math.exp(-7 * dt)); else cam.pull = 0;
    const half = Math.max((pick ? 1.12 : 0.84) / (1 - c.y - c.t), 0.62 / cam.aspect) * (pick ? cam.pull : 1);
    const pitch = pick ? 0.08 : title ? 0.6 : lerp(base - 0.14 * (cam.hall || 0), chat[0], cam.near), d = pick ? half / cam.tan : title ? 17 : lerp(Math.max(cam.dist * (1 - 0.25 * cam.in), Math.min(38, 9 + cam.far * 1.35), 12 + cam.boss * 0.85), chat[1], cam.near), s = g.mode === 'pause' && !g.room ? 0 : title ? cam.shake * 0.3 : cam.shake;
    const seenOf = (v, i) => (cam.show > 0.005 && cam.view ? lerp(v, cam.view[i], cam.show) : v);
    let yaw = cam.face > 0.01 && !pick && !title && heroes[0] ? lerpAng(cam.yaw, heroes[0].rf + 0.5, cam.face) : cam.yaw; if (cam.pair > 0.01 && !pick && !title) yaw = lerpAng(yaw, cam.side, cam.pair); if (cam.show > 0.01 && !title) yaw = lerpAng(yaw, cam.view?.[4] || 0, cam.show);
    cam.look = yaw; const at = [cam.x + (pick ? c.x * half * cam.aspect : 0) + rnd(-s, s), (pick ? 1.08 - (c.y - c.t) * half : title ? 1.6 : 0.8) + rnd(-s, s), cam.z + rnd(-s, s)];
    const low = seenOf(pitch, 3), away = seenOf(d, 2); cam.eye = [at[0] + Math.sin(yaw) * Math.cos(low) * away, at[1] + Math.sin(low) * away, at[2] + Math.cos(yaw) * Math.cos(low) * away]; cam.at = at;
    let lens = fov; if (show && show.cam) { const j = show.shake || 0; cam.eye = show.cam.eye; cam.at = show.cam.at.map((v) => v + rnd(-j, j)); lens = show.cam.fov; cam.tan = Math.tan(lens / 2); }
    if (sky) { cam.eye = sky.eye; cam.at = sky.at; lens = sky.fov; cam.tan = Math.tan(lens / 2); if (sky.far) { cam.x = sky.at[0]; cam.z = sky.eye[2]; } }
    cam.vp = mat4Mul(perspective(lens, cam.aspect, show ? show.solo || 0.4 : 1, 90), lookAt(cam.eye, cam.at, [0, 1, 0]));
  }
  /** Точка мира → доля экрана [x, y] сверху-слева. */
  /** Сквозь что видно героинь этого экрана: [x, y, даль] каждой. */
  const peek = (own) => (g.mine.length > 1 ? g.world.ents.filter((e) => isPlayer(e) && !e.friend && g.mine.includes(e.player)) : [own]).map((e) => project([e.rx, 1, e.rz])).filter(Boolean).map((q) => [q[0] * 2 - 1, 1 - q[1] * 2, q[2]]);
  function project(p) {
    const m = cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null;
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5, 0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5, w];
  }
  /** Устройство по имени места: половина клавиатуры или геймпад. Кто играет один — у того вся клавиатура, касания и геймпад сразу. */
  const deviceAt = (dev) => (!isKeys(dev) ? input.pads.get(dev) : g.seats.length ? input.boards[DEVS.indexOf(dev)] : input);
  /** Команда игрока i на этот шаг: с его устройства плюс выбор на экранах. */
  function command(i) {
    const dev = g.seats.length ? g.seats[i].dev : 'kb', d = deviceAt(dev), f = g.flags[i]; g.flags[i] = {};
    const me = g.world.ents.find((e) => e.player === i), press = !d ? {} : !isKeys(dev) ? input.takePad(d, !!(me && me.hint)) : g.seats.length ? input.takeBoard(DEVS.indexOf(dev)) : input.takeOnce(), ph = g.world.phase;
    if (!d || g.mode !== 'play' || (ph !== 'fight' && ph !== 'clear')) return { mx: 0, mz: 0, aim: null, run: false, block: false, ...f };
    if (inStory() && busy(g.world)) return { mx: d.lx, mz: -d.ly, aim: null, run: d.run, block: false, ...f };   // за прилавком и у барабана кнопки значат другое: menuKeys
    const { lx, ly } = d, yaw = heading(steers[i], lx, ly, cam.yaw), s = Math.sin(yaw), c = Math.cos(yaw);
    return { mx: c * lx - s * ly, mz: -s * lx - c * ly, aim: null, run: d.run, block: d.block, ...press, ...f };
  }
  /** Один шаг боя: дома, хозяином или гостем. */
  function tick() {
    const w = g.world; let ev;
    if (guest) ev = guest.step(w, command(g.me), (m) => net.say(m));
    else if (host) { for (const p of g.room.players) if (p.away) { const e = w.ents.find((q) => q.player === p.slot); if (e) e.grace = 0.3; } const my = [g.me, command(g.me)]; ev = host.step(w, my); const m = host.snap(w, my); if (m) net.say(m); }
    else { const I = []; for (const i of g.mine) I[i] = command(i); step(w, I); ev = w.events.slice(); w.events.length = 0; }
    for (const e of ev) onEvent(e);
    { const won = watch(g.feats, eye, w, ev, g.mine); g.earned.push(...won); if (eye.dirty && (won.length || (eye.age = (eye.age || 0) + 1) > 600)) { eye.dirty = false; eye.age = 0; store.set('feats', JSON.stringify(g.feats)); } }
    // вывески и рекорды — по состоянию мира, чтобы у гостей они не терялись
    const key = `${w.depth}|${w.wave}|${w.phase}`;
    if (key !== seen && w.phase === 'fight' && w.mode !== 'story' && !w.school) { const p = w.mode === 'run' && placeOf(w.depth), old = seen.split('|'); g.signT = 2.2;
      if (!p) { g.sign = w.wave ? [TEXT.hud.wave(w.wave)] : null; if (w.wave > g.best) { g.best = w.wave; g.fresh = true; store.set('best', w.wave); } }
      else if (p.kind === 'elite' && w.wave === 1 && w.ents.some((e) => FOES[e.kind]?.boss)) g.sign = [FOES[p.chapter.guest].name, TEXT.hud.guest];
      else if (p.kind === 'boss') g.sign = [FOES[p.chapter.boss].name, p.chapter.name.toLowerCase()]; else if (old[0] !== String(w.depth) || old[2] === 'story') g.sign = [`${p.chapter.name.toUpperCase()}`, p.kind === 'elite' ? TEXT.hud.eliteRoom(w.depth) : TEXT.hud.room(w.depth, LAST)]; }
    seen = key;
    if (w.over && !done) { done = true; if (host) tellRoom(); if (w.mode === 'run') { const q = g.rec; g.fresh = w.won ? !q.wins || w.time < q.time : w.depth > q.depth; q.runs++; q.depth = Math.max(q.depth, w.depth); if (w.won) { q.wins++; q.time = q.time ? Math.min(q.time, w.time) : w.time; } store.set('run', JSON.stringify(q)); } }
  }
  function advance(dt) { if (frozen()) { acc = 0; return; } acc += dt; while (acc >= STEP) { acc -= STEP; tick(); if (!live()) { acc = 0; break; } } if (guest) guest.smooth(dt); }

  // ---------------------------------------------------------------- меню и клавиши
  const PREV = ['KeyA', 'ArrowLeft', 'KeyW', 'ArrowUp', 'Pad14', 'Pad12'], NEXT = ['KeyD', 'ArrowRight', 'KeyS', 'ArrowDown', 'Pad15', 'Pad13'], OK = ['Enter', 'Space', 'Pad0'];
  function settings(has) {
    if (has('KeyG')) { detail = (detail + 1) % DETAIL.length; ease(0); R.quality(EASE[0]); g.detailName = SIZES[DETAIL[detail][0]]; store.set('detail', detail); resize(); }
    if (has('KeyM')) toggleMute();
    if (has('KeyN')) { g.showMap = !g.showMap; store.set('map', g.showMap ? '1' : '0'); }
    if (has('Goal')) { g.hideGoal = !g.hideGoal; store.set('goal', g.hideGoal ? '0' : '1'); }
    if (has('AutoRun')) { g.autoRun = !g.autoRun; store.set('autorun', g.autoRun ? '1' : '0'); }
    if (has('Eco')) { g.eco = !g.eco; store.set('eco', g.eco ? '1' : '0'); }
    if (has('KeyV')) { g.showFps = !g.showFps; store.set('fps', g.showFps ? '1' : '0'); }
    if (has('Pads')) { g.brand = BRANDS[(BRANDS.indexOf(g.brand) + 1) % BRANDS.length]; store.set('pads', g.brand); }
    if (has('Shake')) { g.shake = !g.shake; store.set('shake', g.shake ? '1' : '0'); if (g.shake) rumble(g.me, 0.7, 160); }
    if (has('Full', 'KeyO') && g.canFull) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }
  }
  /** Ползунок громкости или яркости под выбором: влево и вправо, на телефоне — нажатием на края. */
  function slide(has, tapped) {
    const key = g.rows[g.cur], at = tapped ? /^(sfx|music|bright)([-+])$/.exec(tapped) : ['sfx', 'music', 'bright'].includes(key) && [0, key, has('KeyA', 'ArrowLeft', 'Pad14') ? '-' : has('KeyD', 'ArrowRight', 'Pad15') ? '+' : '']; if (!at || !at[2]) return;
    if (at[1] === 'bright') { g.bright = clamp(Math.round(g.bright * 10 + (at[2] === '+' ? 1 : -1)) / 10, 0, 1); store.set('bright', g.bright); play({ type: 'pick' }); return; }
    if (isMuted()) toggleMute(); setVolume(at[1], Math.round(volume(at[1]) * 10 + (at[2] === '+' ? 1 : -1)) / 10); store.set(at[1], volume(at[1])); play({ type: 'pick' });
  }
  const UP = { slots: 'home', story: 'home', fight: 'home', friends: 'home', settings: 'home', feats: 'home', keys: 'settings', bind: 'keys', anew: 'home', first: 'anew', tale: 'friends' }, HOME = ['story', 'fight', 'friends', 'feats', 'settings'];
  const page = (p) => { g.from = g.page; g.page = p; g.cur = 0; };
  /** Быстрые клавиши меню: M и O — на любом экране, остальные — только в настройках, где они написаны. Иначе удар на G менял бы символы. */
  const hot = (ui, tapped) => (...k) => k.some((x) => ui.has(x) && x !== tapped && (!/^Key/.test(x) || x === 'KeyM' || x === 'KeyO' || g.page === 'settings'));
  /** Ждём новую клавишу для действия g.wait. ESC — передумали. */
  function askKey(act) {
    g.wait = act; g.refused = false; const done = () => { g.wait = null; input.capture = null; input.takeUi(); drop(); play({ type: 'pick' }); };
    input.capture = act && ((code) => { if (code === 'Escape') done(); else if (bind(g.board, act, code)) { store.set('keys', saveKeys()); done(); } else g.refused = true; });
  }
  /** Экраны меню; settings и keys открываются и из паузы. */
  function menuPages(ui, has, tapped) {
    if (g.wait) { if (has('Pad1', 'Click')) askKey(null); return; }
    if (g.page === 'feats') {   // список листают, выбирать в нём нечего
      const by = has('KeyW', 'ArrowUp', 'Pad12') || tapped === 'Up' ? -3 : has('KeyS', 'ArrowDown', 'Pad13') || tapped === 'Down' ? 3 : has('PageUp') ? -(g.page0 || 12) : has('PageDown') ? g.page0 || 12 : 0;
      if (by) { g.scroll = clamp(g.scroll + by, 0, g.scrollMax || 0); return; } if (tapped === 'Bar') return;
    }
    slide(has, tapped); settings(hot(ui, tapped)); const key = choose(ui, has, tapped), back = key === 'Back' || has('Escape', 'Pad1');
    if (back) { if (g.page === 'home') toTitle(); else { const was = g.page; page(was === 'bind' ? 'keys' : g.mode === 'pause' && (was === 'settings' || was === 'party') ? 'pause' : was === 'anew' && g.together ? (g.saved ? 'tale' : 'friends') : was === 'slots' ? (g.saved ? 'story' : 'anew') : was === 'anew' && g.saved ? 'story' : UP[was]); g.cur = Math.max(0, HOME.indexOf(was)); } return; }
    if (!key) return;
    if (key === 'feats') { g.scroll = g.rest = input.swipe = 0; g.scrollMax = 0; }
    if (key.startsWith('Board:')) { g.board = +key.slice(6); page('bind'); return; } if (key.startsWith('Act:')) { askKey(key.slice(4)); return; } if (key === 'Factory') { factory(g.board); store.set('keys', saveKeys()); return; }
    if (['story', 'fight', 'friends', 'feats', 'settings', 'keys'].includes(key)) { g.together = false; page(key === 'story' && !g.saved ? 'anew' : key); return; }
    if (key.startsWith('With:')) { const k = key.slice(5), w = g.world, e = w.ents.find((q) => isPlayer(q) && q.kind === k); if (!e || e.friend || e.player === w.lead) { if (!bring(w, k, !e)) toast(NEWS.busy, [255, 150, 190]); } return; }   // отряд: позвать или попросить подождать
    if (key === 'Anew') { page('anew'); return; }
    if (key === 'Slots') { shelve(); page('slots'); g.cur = g.slot; return; } if (key.startsWith('Slot:')) { shelve(+key.slice(5)); page(g.saved ? 'story' : 'anew'); return; } if (key === 'Move') { toMove(); return; }
    if (key === 'Learn') { toSchool(g.page === 'first'); return; } if (key === 'Straight') { store.set('taught', '1'); begin(); return; }
    if (key === 'Go' || key === 'Five' || key === 'Three') {   // продолжить или начать: одному, за одним экраном или в комнате
      g.anew = key !== 'Go'; g.lives = key === 'Three' ? 3 : 5; g.kind = 'story'; if (g.together === 'couch') { g.mode = 'couch'; g.seats = []; } else if (g.together === 'online') toOnline(); else if (key !== 'Go' && novice()) page('first'); else begin(); return;
    }
    if (key === 'Run' || key === 'Waves') { g.kind = key === 'Run' ? 'run' : 'waves'; toSelect(); return; }
    if (key === 'CouchTale' || key === 'OnlineTale') { g.together = key === 'CouchTale' ? 'couch' : 'online'; if (g.saved) page('tale'); else page('anew'); return; }
    if (key === 'Couch') { g.kind = 'run'; g.mode = 'couch'; g.seats = []; return; }
    if (key === 'Online') { g.kind = 'run'; g.anew = false; toOnline(); return; }
    settings((...k) => k.includes(key));
  }
  /** Строка списка: стрелки, ENTER, A или нажатие. Возвращает её ключ. */
  function choose(ui, has, tapped) {
    const n = g.rows.length || 1; if (has('KeyW', 'ArrowUp', 'Pad12')) { g.cur = (g.cur + n - 1) % n; play({ type: 'pick' }); } if (has('KeyS', 'ArrowDown', 'Pad13')) { g.cur = (g.cur + 1) % n; play({ type: 'pick' }); }
    const key = tapped && g.rows.includes(tapped) ? tapped : has(...OK) ? g.rows[g.cur] : null; if (key) { ui.add(key); play({ type: 'pick' }); } return key;
  }
  /** Забыть нажатия, сделанные в паузе и журнале: иначе кнопка, которой их закрыли, сработает в бою. */
  const drop = () => { input.takeOnce(); for (const p of input.pads.values()) p.once.clear(); };
  function openBook() { g.mode = 'book'; g.scroll = g.rest = input.swipe = 0; g.cur = 0; g.task = null; g.seek = true; drop(); play({ type: 'page' }); }
  function couchKeys(ui) {   // общий стол: у каждого устройства свои нажатия
    const tale = g.kind === 'story', each = [...DEVS.map((d, n) => [d, seatKeys(ui, [n], true)]), ...[...input.pads].map(([i, p]) => [i, p.ui])];
    if (ui.has('Escape')) {   // ESC один на двоих: передумал тот, кто сел последним
      const mine = g.seats.filter((s) => isKeys(s.dev)), s = mine.findLast((q) => q.ready) || mine.at(-1); if (!s) { for (const p of input.pads.values()) p.ui.clear(); toMenu('friends'); return; } if (s.ready) s.ready = false; else g.seats.splice(g.seats.indexOf(s), 1);
    }
    for (const [dev, u] of each) {
      const has = (...k) => k.some((x) => u.has(x)), i = g.seats.findIndex((s) => s.dev === dev), s = g.seats[i], ok = has(...OK, 'Do:use', 'Pad9') || (dev === 'kb' && [0, 1, 2, 3].some((n) => u.has('Seat' + n)));
      if (has('Pad1')) { if (!s) { for (const p of input.pads.values()) p.ui.clear(); toMenu('friends'); return; } if (s.ready) s.ready = false; else g.seats.splice(i, 1); }
      else if (!s) { if (ok && g.seats.length < 4) g.seats.push({ dev, hero: tale ? (g.seats.length ? 1 + (g.seats.length % 2 ? 2 : 1) : 0) : (g.pick + g.seats.length) % 4, ready: false }); }
      else { const turn = has(...NEXT) ? 1 : has(...PREV) ? 3 : 0; if (!s.ready && turn && !(tale && i === 0)) do s.hero = (s.hero + turn) % 4; while (tale && !MATES.includes(HERO_IDS[s.hero])); if (ok) s.ready = !s.ready; }
      if (!isKeys(dev)) u.clear();
    }
    if (g.seats.length > 1 && g.seats.every((s) => s.ready)) { if ((g.allT = (g.allT || 0) + 1) > 30) { g.allT = 0; begin(); } } else g.allT = 0;
  }
  function listen() {
    const raw = input.takeUi(), spare = ['KeyM', 'KeyO', ...(g.page === 'settings' ? ['KeyG', 'KeyN', 'KeyV'] : []), ...(g.mode === 'select' ? ['KeyC', 'KeyX'] : [])];
    const ui = g.mode !== 'couch' && (g.mode !== 'play' || g.world.over || (g.world.school && !lesson(g.world))) ? menuKeys(raw, spare) : raw, has = (...k) => k.some((x) => ui.has(x)), split = g.seats.length > 0 || g.mode === 'couch'; let tapped = null; input.split = split;
    if (ui.has('Click') && input.tap) for (const z of g.taps) if (input.tap.x >= z.x && input.tap.x < z.x + z.w && input.tap.y >= z.y && input.tap.y < z.y + z.h) { ui.add(z.key); tapped = z.key; }
    if (g.mode === 'title') { if (has('Enter', 'Space', 'Click', 'Pad0', 'Pad9')) { g.mode = 'menu'; g.page = 'home'; g.cur = 0; } return; }
    if (g.mode === 'move') { if (has('Escape', 'Pad1')) offMove(); return; }
    if (g.mode === 'online') { if (has('Escape', 'Pad1')) toMenu('friends'); return; }
    if (g.mode === 'couch') { couchKeys(ui); return; }
    if (g.mode === 'menu') { menuPages(ui, has, tapped); return; }
    if (g.mode === 'book') { for (const s of g.seats) { const p = input.pads.get(s.dev); if (p) { for (const k of p.ui) ui.add(k); p.ui.clear(); } } const did = bookKeys(g, has, tapped); if (did === true) { g.mode = 'play'; drop(); } else if (did) { play({ type: 'pick' }); if (did === 'pin') keep(); } return; }
    if (g.mode === 'select') {
      const was = g.pick;
      if (has('KeyA', 'ArrowLeft', 'Pad14')) g.pick = (g.pick + 3) % 4;
      if (has('KeyD', 'ArrowRight', 'Pad15')) g.pick = (g.pick + 1) % 4;
      for (let i = 0; i < 4; i++) if (has('Pick' + i, 'Digit' + (i + 1))) g.pick = i;
      if (g.room && g.host && !g.room.busy && has('KeyX', 'Pad2')) { const M = ['story', 'run', 'waves']; g.kind = M[(M.indexOf(g.kind) + 1) % 3]; g.anew = false; if (!may(g.pick)) g.pick = [0, 1, 2, 3].find(may); tellPick(); play({ type: 'pick' }); }
      if (!may(g.pick)) { const d = g.pick === (was + 3) % 4 ? 3 : 1; for (let k = 0; k < 4 && !may(g.pick); k++) g.pick = (g.pick + d) % 4; }
      if (g.room && was !== g.pick) tellPick();
      if (g.room && has('KeyC', 'Pad3')) { (navigator.clipboard ? navigator.clipboard.writeText(g.room.code) : Promise.reject()).then(() => say(TEXT.net.copied), () => say(TEXT.net.code(g.room.code))); }
      if (has('Escape', 'Pad1')) toMenu(g.room ? 'friends' : 'fight'); else if (has('Enter', 'Space', 'Pad0', 'Pad9')) { if (g.room && !g.host) { if (g.room.busy) tellPick(true); } else begin(); }
      return;
    }
    // геймпады общего экрана: пауза с любого, остальное — каждому своё
    const twin = g.seats.filter((s) => isKeys(s.dev)).length > 1, mineUi = (i) => { const d = g.seats.length ? g.seats[i].dev : 'kb'; return isKeys(d) ? seatKeys(ui, twin ? [DEVS.indexOf(d)] : [0, 1], twin) : input.pads.get(d)?.ui || new Set(); };
    if (g.seats.length) for (const s of g.seats) { if (isKeys(s.dev)) continue; const p = input.pads.get(s.dev); if (!p) { if (g.mode === 'play' && !g.world.over) { pause(); say(TEXT.padLost); } continue; } if (p.ui.has('Pad9')) ui.add('Pad9'); if (g.mode === 'pause' || g.world.over) for (const k of p.ui) ui.add(k); }
    const clear = () => { for (const p of input.pads.values()) p.ui.clear(); }, w = g.world, leave = () => { if (g.room && g.host && !g.solo) { g.room.busy = false; host = null; net.say({ k: 'back' }); toSelect(); tellRoom(); } else if (g.room) toMenu(); else if (g.seats.length) { for (const s of g.seats) s.ready = false; fresh('couch', newWorld(seed(), HERO_IDS)); } else toSelect(); };
    if (w.school && !lesson(w) && g.mode === 'play') { const key = choose(ui, has, tapped); if (key === 'Enter' || has('Escape', 'Pad1')) leaveSchool(); else if (key === 'Restart') toSchool(g.after); clear(); drop(); return; }
    if (w.over && g.mode === 'play') {
      if (w.overT > 1) { const key = choose(ui, has, tapped); if (key === 'Quit' || has('Escape')) toMenu(); else if (g.room && !g.host) { /* решает хозяин */ } else if (key === 'KeyH' || has('Pad3')) leave(); else if (key === 'Enter' || has('Pad9')) { if (g.solo) toMenu(); else begin(); } }
      clear(); return;
    }
    if (g.mode === 'pause') {
      if (g.page !== 'pause') { menuPages(ui, has, tapped); drop(); clear(); return; }
      settings(hot(ui, tapped)); const key = choose(ui, has, tapped);
      if (key === 'Escape' || has('Escape', 'Pad9', 'Pad1')) g.mode = 'play'; else if (key === 'settings' || key === 'party') page(key); else if (inStory() && (key === 'Tab' || has('Tab', 'Pad8'))) openBook(); else if (key === 'Restart') begin(); else if (key === 'Skip') { w.school.skips = 1; nextLesson(w); g.mode = 'play'; } else if (key === 'Leave') leaveSchool(); else if (key === 'KeyH') { if (!g.room) leave(); } else if (key === 'Quit') toMenu(); else if (key) settings((...k) => k.includes(key));
      drop(); clear(); return;
    }
    if (w.mode === 'story' && w.phase === 'story') {
      const l = wordOf(w.scene, w.line), at = `${w.scene}|${w.line}`; if (g.asked !== at) { const was = /^(?:note|take|took):([a-z]+\d+)/.exec(g.asked || ''); const stay = l && l.fire && /^fire:/.test(g.asked || ''); g.asked = at; g.ask = stay ? Math.min(g.ask, l.ask.length - 1) : l && l.board && was ? Math.max(0, l.sheets.indexOf(was[1])) : 0; }   // вернулась к доске — на тот же листок
      for (const i of g.mine) {
        const u = mineUi(i), h = (...k) => k.some((x) => u.has(x)), n = l && l.ask ? l.ask.length : 0, cols = l && l.board ? g.cols || 1 : 1;
        if (n && l.board) { const to = (d) => { const k = clamp(g.ask + d, 0, n - 1); if (k !== g.ask) { g.ask = k; play({ type: 'pick' }); } }; if (h('KeyA', 'ArrowLeft', 'Pad14')) to(-1); if (h('KeyD', 'ArrowRight', 'Pad15')) to(1); if (h('KeyW', 'ArrowUp', 'Pad12')) to(-cols); if (h('KeyS', 'ArrowDown', 'Pad13')) to(cols); if (h('Escape', 'Pad1')) g.flags[i].pick = n; for (let k = 0; k < n; k++) if (h('Digit' + (k + 1), 'Ask' + k)) g.flags[i].pick = k + 1; if (h(...OK, 'Do:use')) g.flags[i].pick = g.ask + 1; }
        else if (n) { if (l.fire && h('Escape', 'Pad1')) g.flags[i].pick = 1; if (h('KeyW', 'ArrowUp', 'Pad12')) { g.ask = (g.ask + n - 1) % n; play({ type: 'pick' }); } if (h('KeyS', 'ArrowDown', 'Pad13')) { g.ask = (g.ask + 1) % n; play({ type: 'pick' }); } for (let k = 0; k < n; k++) if (h('Digit' + (k + 1), 'Ask' + k)) g.flags[i].pick = k + 1; if (h(...OK, 'Do:use')) g.flags[i].pick = g.ask + 1; } else if (h('Escape', 'Pad1')) g.flags[i].skip = true; else if (h(...OK, 'Do:use', 'Do:atk', 'Click')) g.flags[i].next = true;
      }
      clear(); return;
    }
    if (w.phase === 'story') { for (const i of g.mine) { const u = mineUi(i), h = (...k) => k.some((x) => u.has(x)); if (h('Escape', 'Pad1')) g.flags[i].skip = true; else if (h(...OK, 'Do:use', 'Do:atk', 'Click')) g.flags[i].next = true; } clear(); return; }
    if (inStory() && busy(w)) {   // игры праздника: удар, выбор из трёх и «уйти»
      for (const i of g.mine) { const u = mineUi(i), h = (...k) => k.some((x) => u.has(x)), f = g.flags[i]; second = twin && g.seats[i].dev === 'kb2'; for (const [k, pad, act] of [[1, 'Pad2', 'Do:dodge'], [2, 'Pad3', 'Do:atk'], [3, 'Pad1', 'Do:block']]) if (h('Digit' + k, 'Numpad' + k, pad) || (second && h(act)) || (i === g.mine[0] && has('Fest' + k))) f.pick = k; if (h('Do:heal', 'Pad4') || (i === g.mine[0] && has('Quit'))) f.skip = true; else if (h('Do:use', 'Click') || (!second && h(...OK, 'Do:atk'))) f.next = true; }   // цифры — у первого, поэтому второй выбирает уворотом, ударом и блоком
      clear(); if (has('Escape', 'Pad9')) { pause(); drop(); } return;
    }
    if (w.phase === 'boon') {
      for (const i of g.mine) {
        const e = w.ents.find((q) => q.player === i), u = mineUi(i), h = (...k) => k.some((x) => u.has(x)); if (!e || !e.offer) { g.choice[i] = 0; continue; } const n = e.offer.length;
        if (h(...PREV)) g.choice[i] = (g.choice[i] + n - 1) % n; if (h(...NEXT)) g.choice[i] = (g.choice[i] + 1) % n;
        for (let k = 0; k < n; k++) if (h('Digit' + (k + 1)) || (g.mine.length === 1 && h('Boon' + k))) { g.choice[i] = k; g.flags[i].pick = k + 1; }
        if (h(...OK, 'Do:use')) g.flags[i].pick = g.choice[i] + 1;
      }
      clear(); if (!has('Escape', 'Pad9')) return;
    }
    for (const s of g.seats) if (!isKeys(s.dev) && mineUi(g.seats.indexOf(s)).has('Pad8')) ui.add('Pad8');
    clear(); if (has('Escape', 'Pad9')) { pause(); drop(); return; }
    if (inStory() && has('Tab', 'Pad8')) { openBook(); return; }
    settings((...k) => k.some((x) => ['KeyM', 'KeyN', 'KeyV'].includes(x) && has(x) && !taken(x)));   // в пути работают только звук, компас и счётчик кадров — и то, если клавишу не заняли делом
  }

  /** Чья песня звучит и тепло ли здесь. За общим столом в усадьбе играют праздничную, из Мисоки. */
  const songAt = (T) => (T.f.feastOn && T.place === 'estate' ? ['misoka', true] : [T.place, warmAt(T, T.place)]);
  // ---------------------------------------------------------------- кадр
  function frame(now) {
    if (g.eco && now - last < 29) { requestAnimationFrame(frame); return; }   // не больше 30 кадров в секунду: меньше греется и дольше держит заряд
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    fpsT += dt; fpsN++; if (fpsT > 0.5) { g.fps = Math.round(fpsN / fpsT); fpsT = fpsN = 0; }
    input.poll(); g.pad = input.pad; g.touch = input.touch; g.stick = input.stick; g.finger = input.finger; g.full = !!document.fullscreenElement; if (g.mode === 'book' || (g.mode === 'menu' && g.page === 'feats')) bookRoll(g, input, dt); else input.swipes = false; listen(); const ph = g.world.phase; const game = inStory() && busy(g.world); input.playing = g.mode === 'play' && !g.world.over && !game && (ph === 'fight' || ph === 'clear'); input.glide = g.mode === 'play' && !!g.world.scoop && ph !== 'story'; input.auto = g.autoRun && !game; g.muted = isMuted(); g.pads = input.pads.size;
    { const at = g.seats.findIndex((s) => s.dev === 'kb'), h = g.world.ents.find((e) => e.player === (at < 0 ? g.me : at)); input.near = !!(h && h.hint && live()); input.rice = hungry(g.world, h); input.story = inStory(); input.mate = !!(h && h.player === g.world.lead && pal(g.world)); }
    listen(cam.x, cam.z, cam.yaw); if (g.seats.length) g.touch = false; const on = g.mode === 'play' || g.mode === 'pause' || g.mode === 'book';   // на паузе и в дневнике музыка играет дальше, а не заводится заново
    if (inStory() && on && (g.world.drum || g.world.show)) { /* барабан ведёт танец сам, а салют слушают в тишине */ } else if (inStory() && on) musicTick(g.world.phase !== 'fight' || g.world.snow || g.world.spar ? '' : g.world.arena ? 'boss' : g.world.quiet > 0 ? '' : 'battle', ...songAt(g.world.tale)); else musicTick(!on || g.world.over || g.world.school || ph !== 'fight' ? '' : g.world.ents.some((e) => FOES[e.kind]?.boss && e.hp > 0) ? 'boss' : g.world.ents.some((e) => FOES[e.kind] && e.hp > 0) ? 'battle' : '');
    if (g.noteT > 0 && (g.noteT -= dt) <= 0) g.note = '';
    medals(dt);
    if (g.mode === 'play' && !document.hidden && dt < 0.09 && (warm += dt) > 6) { slow = dt > (g.eco ? 0.042 : 0.026) ? slow + dt : Math.max(0, slow - dt * 2); if (slow > 3 && soft < EASE.length - 1) { ease(soft + 1); R.quality(EASE[soft]); resize(); } }   // не тянет — картинка проще. Первые секунды не в счёт: в фоне ещё лепятся фигуры и готовятся звуки
    const run = (g.mode === 'pause' || g.mode === 'book') && !g.room ? 0 : dt; g.time += run; for (const q of g.toasts) q.t += dt; g.toasts = g.toasts.filter((q) => q.t < 4.2);

    if (live()) {
      advance(dt);
    } else if (['title', 'menu', 'online', 'couch', 'move'].includes(g.mode)) {
      g.titleT += dt; acc += dt;
      if (g.mode === 'title' && g.titleT > CUT.at && g.titleT - dt <= CUT.at) { flash.splice(0, 4, 1, 1, 1, 0.75); cam.shake = 0.6; }
      while (acc >= STEP) { step(g.world, g.world.ents.filter(isPlayer).map((h) => botInput(g.world, h, false))); acc -= STEP; for (const e of g.world.events) onEvent(e); g.world.events.length = 0; }
      if (g.world.over || g.world.wave > 9) toTitle(true);
    } else if (g.mode === 'select') { acc = 0; for (const e of g.world.ents) { e.t += dt; e.f = e.pf = Math.sin(g.time * 0.7) * 0.22; } }
    const a = clamp(acc / STEP, 0, 1);
    for (const e of g.world.ents) { const o = guest && guest.off.get(e.id); e.rx = lerp(e.px, e.x, a) + (o ? o[0] : 0); e.rz = lerp(e.pz, e.z, a) + (o ? o[1] : 0); e.rf = lerpAng(e.pf, e.f, a); }
    if (inStory()) for (const e of g.world.folk) { e.rx = lerp(e.px, e.x, a); e.rz = lerp(e.pz, e.z, a); e.rf = lerpAng(e.pf, e.f, a); }
    const own = g.world.ents.find((e) => e.player === g.me) || g.world.ents.find(isPlayer) || g.world.ents[0], lead = g.world.ents.find((e) => isPlayer(e) && e.st === 'ult') || (star && g.world.ents.includes(star) ? star : own); star = lead; const W1 = g.world.show; sky = inStory() && W1 && own ? watchAt(W1, W1.t, { x: own.rx, z: own.rz }, R.size.w / R.size.h) : null; g.watch = sky; if (sky?.far && built?.place !== sky.far.place) { cam.x = sky.at[0]; cam.z = sky.at[2]; } build(sky?.far ? placeRoom(sky.far.place, 1) : roomOf(g.world.room));   // во время салюта камера бывает и в других местах
    show = live() && g.world.phase !== 'travel' ? cine.update(g.world, lead, vis.get(lead.id), R.size.w / R.size.h, project) : g.mode === 'pause' ? show && { ...show, snap: false } : null;
    g.cine = show && show.past < 0 ? show : null; resize(false);
    updateCamera(dt);
    const calm = show && show.freeze ? 0 : run; still += calm; cast.figs.length = 0;   // пока время стоит, мир не движется

    gaze = lerp(gaze, sky ? 0.6 : 0, 1 - Math.exp(-2.4 * dt)); if (gaze < 0.004) gaze = 0;
    const b = R.live; b.clear();
    const m = new Float32Array(16); m[15] = 1;
    const cube = (x, y, z, s, c, em) => { m[0] = m[5] = m[10] = s; m[12] = x; m[13] = y; m[14] = z; b.push('box', m, c, em); };
    const ids = new Set();
    let tn = 0;
    for (const e of g.world.ents) {
      ids.add(e.id); if (!vis.has(e.id)) vis.set(e.id, {});
      if (g.mode === 'select' && e.player !== g.pick) continue;   // на экране выбора видна одна
      if (sky?.far) continue; e.gaze = gaze;
      if (show && show.solo && e !== lead) continue;   // на крупном плане никто не загораживает героиню
      for (const [x, z, i] of e.fallen || []) { const c = Object.values(COATS)[i]; putLive('sph', x, 0.14, z, 1.5, 0.34, 1.1, c, 0.2, i); putLive('sph', x + 0.3, 0.26, z + 0.2, 0.7, 0.3, 0.6, c, 0.26, i * 2); putLive('box', x - 0.5, 0.12, z + 0.4, 0.9, 0.16, 0.34, c, 0.2, i + 0.6); }   // упавшие шубы
      if (e.mask || e.kind === 'straw') { const q = e.kind === 'straw' && e.st !== 'idle' ? Math.sin(e.t * 34) * 0.1 * Math.exp(-6 * e.t) : 0; scarecrow(putLive, e.rx + q, e.rz, e.rf + q); continue; }   // от удара чучело вздрагивает
      if (game) e.deed = deedOf(g.world, e); else if (e.deed) e.deed = null;
      const v = vis.get(e.id); { const own = e.st === 'ult' || !show || !show.freeze; drawFighter(b, e, v, e.rx, e.rz, e.rf, own ? run : 0, own ? g.time : still, cast, g.mode === 'select' || !!(show && e === lead)); tread(e, v, isPlayer(e) ? (e.player === g.me && !e.friend ? 1 : 0.6) : 0.5); }
      for (let i = 1; i < v.trail.length && tn < trail.length / 7 - 6; i++) {
        const p = v.trail[i - 1], q = v.trail[i], k = i / v.trail.length, c = v.trailColor;
        for (const [pt, al] of [[p.a, 0.1 * k], [p.b, k], [q.b, k], [p.a, 0.1 * k], [q.b, k], [q.a, 0.1 * k]]) { trail.set([pt[0], pt[1], pt[2], c[0], c[1], c[2], al * 0.8], tn * 7); tn++; }
      }
    }
    let ray = null;   // солнечный луч по зеркалам
    if (inStory() && !sky?.far && !(show && show.solo)) {   // жители и находки
      const w = g.world, l = w.phase === 'story' && wordOf(w.scene, w.line), under = (o) => { const h = homeAt(built, o.rx, o.rz); return h && !open.includes(h); };   // под чужой крышей никого не видно
      const crowd = crowdOf(w, g.time), away = new Set(crowd.map((o) => o.who));
      for (const o of crowd) { ids.add(o.key); if (!vis.has(o.key)) vis.set(o.key, {}); drawFighter(b, o, vis.get(o.key), o.rx, o.rz, o.rf, run, g.time, cast, false); }
      for (const o of w.folk) { ids.add(o.id); if (!vis.has(o.id)) vis.set(o.id, {}); if (away.has(o.who)) continue; if (Math.hypot(o.rx - cam.x, o.rz - cam.z) > 34 || under(o)) continue; if (o.kind === 'goat' || o.critter) {
          const sp = Math.hypot(o.vx, o.vz), rests = (w.tale.q.goat === 1 || w.tale.q.goat === -1) && !o.back && sp < 0.3; o.gait = (o.gait || 0) + run * sp * (o.critter ? 5 : 3); if (o.critter) { critter(putLive, o.kind, o.rx, o.rz, o.rf, o.gait, g.time); continue; }
          const v = vis.get(o.id); v.lie = v.lie === undefined ? (rests ? 1 : 0) : clamp(v.lie + (rests ? run : -run) * 1.4, 0, 1); goat(putLive, o.rx, o.rz, o.rf, o.gait, v.lie); continue;   // дошла до костра — ложится, а не проваливается
        }
        if (o.beast) critter(putLive, o.beast, o.rx - 2, o.rz - 0.5, 0.5, 0, g.time); o.gaze = gaze; o.talking = !!(l && w.with === o.id && l.who === o.name); drawFighter(b, o, vis.get(o.id), o.rx, o.rz, o.rf, run, g.time, cast, false); tread(o, vis.get(o.id), 0.4); }
      for (const q of PLACES[w.tale.place].marks) if ((inSight(w, q) || burns(w, q)) && !under({ rx: q.x, rz: q.z }) && !(q.look === 'roofer' && open.some((h) => homeAt(built, -12, -10) === h))) {
          drawMark(putLive, markOf(w, shown(w, q)), g.time, q.clue ? !!w.tale.f[q.id] : burns(w, q), own);
          if (q.look === 'roofer') { const o = { id: 5, kind: 'roofer', st: 'idle', t: g.time, vx: 0, vz: 0, hp: 1, maxHp: 1, folk: true, job: 'perch', up: ROOFER.at(ROOFER.q), talking: !!l && /^roofer/.test(w.scene) }; ids.add('roofer'); if (!vis.has('roofer')) vis.set('roofer', {}); drawFighter(b, o, vis.get('roofer'), ROOFER.x, ROOFER.q - 10, 0.12, run, g.time, cast, false); }
        }
      drawGames(putLive, w, g.time, goat); for (const e of w.ents) if (isPlayer(e) && w.carry?.[e.player]) swarm(putLive, e.rx, 1.5, e.rz, g.time + e.player, 1, 5 * w.carry[e.player]);
      if (w.cart) { const c = w.cart, v = vis.get('cart') || {}; if (v.x === undefined || Math.hypot(c.x - v.x, c.z - v.z) > 3) Object.assign(v, c); const k = 1 - Math.exp(-9 * run); v.x += (c.x - v.x) * k; v.z += (c.z - v.z) * k; v.step += (c.step - v.step) * k; v.f = lerpAng(v.f, c.f, k); vis.set('cart', v); ids.add('cart'); wagon(putLive, v.x, v.z, v.f, v.step, c.bags); }
      if (w.hens) for (const o of w.hens) { const id = 'hen' + o.i, v = vis.get(id) || { ...o }; ids.add(id); if (Math.hypot(o.x - v.x, o.z - v.z) > 3) Object.assign(v, o); const k = 1 - Math.exp(-14 * run); v.x += (o.x - v.x) * k; v.z += (o.z - v.z) * k; v.f = lerpAng(v.f, o.f, k); vis.set(id, v); hen(putLive, v.x, v.z, v.f, o.step, g.time, o.i, o.st); }
      const P = PLACES[w.tale.place]; if (P.threads && !built.lit) drawThreads(putLive, P.threads, g.time);
      ray = P.rays && P.rays.when(tale(w)) ? rayOf(w.tale, P).pts : null;
    }
    const tri = (p, q, r, c, k) => { if (tn < trail.length / 7 - 3) for (const z of [p, q, r]) { trail.set([z[0], z[1], z[2], c[0], c[1], c[2], k], tn * 7); tn++; } };
    if (show) {
      const fan = (p, q, r, s, c, k) => { if (tn < trail.length / 7 - 6) for (const [z, a] of [[p, k], [q, k], [r, 0], [p, k], [r, 0], [s, 0]]) { trail.set([z[0], z[1], z[2], c[0], c[1], c[2], a], tn * 7); tn++; } };
      const lump = (p, s, a, c) => { const M = root(p[0], p[1], p[2], a, a * 0.7); for (let i = 0; i < 3; i++) { M[i] *= s * 1.3; M[4 + i] *= s; M[8 + i] *= s * 0.8; } b.push('box', M, c, 0.55); };
      cine.draw(show, { tri, fan, lump, w: g.world, eye: cam.eye, time: g.time });
    }
    const seg = (p, q, w, c, em) => {   // тонкий брусок между точками: болты, трос, капли света
      const v = sub(q, p), l = Math.hypot(...v) || 0.001, y = [v[0] / l, v[1] / l, v[2] / l], sx = norm(cross(y, Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), sz = cross(sx, y);
      b.push('box', new Float32Array([sx[0] * w, sx[1] * w, sx[2] * w, 0, v[0], v[1], v[2], 0, sz[0] * w, sz[1] * w, sz[2] * w, 0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1]), c, em);
    };
    if (sky) {   // салют: заряды, звёзды и тот, кто смотрит на них издалека
      const S1 = g.world.show, P1 = programOf(S1); drawShells(P1.list.filter((q) => !!q.away === !!sky.far), S1.t, { seg, cube }, g.time, g.eco ? 0.7 : 1); if (sky.stars) drawStars({ cube }, cam.eye, g.time, sky.stars);
      if (sky.far) { const F = sky.far, id = 'far_' + F.id, o = { id: 7, kind: F.look, st: 'idle', t: g.time, vx: 0, vz: 0, hp: 1, maxHp: 1, folk: true, leg: 0, gaze: 0.6, rx: F.at[0], rz: F.at[1], rf: Math.PI - 0.3 }; ids.add(id); if (!vis.has(id)) vis.set(id, {}); drawFighter(b, o, vis.get(id), o.rx, o.rz, o.rf, run, g.time, cast, false); }
    }
    if (inStory() && !sky?.far && !(show && show.solo)) for (const e of g.world.ents) { const v = vis.get(e.id); if (e.deed?.k === 'drum') sticksOf(seg, v, e.rf); if (e.kind === 'yaomi' && e.hp > 0 && g.world.tale.f.wear && v?.head) wearMask(putLive, g.world.tale.f.wear, v.head, e.rf); }
    if (g.mode === 'select') { const e = g.world.ents.find((q) => q.player === g.pick), v = e && vis.get(e.id); if (v && v.showT !== undefined) { for (const c of cuesAt(e.kind, v.was, v.showT)) onCue(c, e, v); drawShow(e.kind, v.showT, v, [e.rx, e.rz], { tri, seg }, g.time); } }
    drawClash(tri, calm);
    const links2 = (p, q) => { let a0 = p; for (let i = 1; i <= 8; i++) { const k = i / 8, b0 = [lerp(p[0], q[0], k), lerp(p[1], q[1], k) - Math.sin(k * Math.PI) * 0.3, lerp(p[2], q[2], k)]; seg(a0, b0, 0.025, [0.9, 0.85, 0.75], 0.6); a0 = b0; } };   // бечёвка змея
    const links = (p, q, sag) => { const n = clamp(Math.ceil(Math.hypot(...sub(q, p)) / 0.32), 2, 60); let a0 = p; for (let i = 1; i <= n; i++) { const k = i / n, b0 = [lerp(p[0], q[0], k), lerp(p[1], q[1], k) - Math.sin(k * Math.PI) * sag, lerp(p[2], q[2], k)]; seg(a0, b0, i % 2 ? 0.07 : 0.045, i % 2 ? [1, 0.85, 0.7] : [0.75, 0.6, 0.65], 0.9); a0 = b0; } };
    if (ray) for (let i = 1; i < ray.length; i++) { const p = [ray[i - 1][0], 1.95, ray[i - 1][1]], q = [ray[i][0], 1.95, ray[i][1]], k = 0.12 + 0.03 * Math.sin(g.time * 6 + i); seg(p, q, k, [1, 0.92, 0.6], 1); const n = Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 3); for (let j = 0; j < n; j++) { const s = (j + g.time * 1.4 % 1) / n; cube(lerp(p[0], q[0], s), 1.95 + 0.1 * Math.sin(j * 2 + g.time * 5), lerp(p[2], q[2], s), 0.2, [1, 1, 0.85], 1); } }
    const flares = [], flare = (x, y, z, r, c, k = 0.5) => flares.push([x, y, z, r, c, k]);   // свечение вокруг огней: место, размер, цвет, сила
    if (inStory() && !sky) { const w = g.world; for (const o of w.flies || []) if (o.st === 'fly' && Math.hypot(o.x - cam.x, o.z - cam.z) < 26) flare(o.x, 1.1, o.z, 1.7, [0.7, 1, 0.4], 0.3 + 0.08 * Math.sin(g.time * 2 + o.i)); for (const e of w.ents) if (w.carry?.[e.player]) flare(e.rx, 1.5, e.rz, 1.3 + 0.4 * w.carry[e.player], [0.75, 1, 0.42], 0.32); }
    if (sky) for (const f of haloOf(programOf(g.world.show).list.filter((q) => !!q.away === !!sky.far), g.world.show.t)) flare(...f);
    for (const s of g.world.shots) {
      const x = lerp(s.px, s.x, a), z = lerp(s.pz, s.z, a), dx = Math.sin(s.f), dz = Math.cos(s.f), big = s.kind === 'blast', hot = SHINE[s.kind] || (big ? SHINE.fire : SHINE.shot); flare(x, 1.2, z, hot[1], hot[0], hot[2]); const q = (k, y = 1.28) => [x + dx * k, y, z + dz * k];
      if (s.kind === 'snow') { cube(x, 1.16, z, 0.24, [0.94, 0.97, 1], 0.5); m[0] = m[5] = m[10] = 0.32; b.push('sph', m, [0.94, 0.97, 1], 0.4); seg(q(-0.9, 1.16), q(-0.2, 1.16), 0.07, s.back ? [0.6, 0.85, 1] : [0.7, 0.78, 0.92], 0.35); }
      else if (s.kind === 'arrow') { seg(q(-0.7), q(0.2), 0.05, [0.8, 0.65, 0.4], 0.7); seg(q(0.2), q(0.45), 0.1, s.back ? [0.5, 0.9, 1] : [1, 0.5, 0.3], 1); seg(q(-1.6), q(-0.7), 0.03, s.back ? [0.4, 0.8, 1] : [0.9, 0.3, 0.2], 1); }
      else if (s.kind === 'fire' || s.kind === 'wisp') { const p = 0.3 + 0.06 * Math.sin(g.time * 30 + s.id), C = s.kind === 'fire' ? [[1, 0.75, 0.35], [1, 0.4, 0.15], [0.9, 0.2, 0.15]] : [[0.8, 0.95, 1], [0.35, 0.7, 1], [0.25, 0.4, 0.95]]; cube(x, 1.1, z, p, C[0], 1); cube(x - dx * 0.25, 1.15, z - dz * 0.25, p * 0.8, C[1], 1); cube(x - dx * 0.5, 1.2, z - dz * 0.5, p * 0.5, C[2], 1); }
      else if (s.kind === 'dough') { const y = 0.9 + 0.4 * Math.sin(Math.min(1, (2.6 - s.life) * 1.1) * 3.1), w = 0.05 * Math.sin(g.time * 14 + s.id), C = s.back ? [0.6, 1, 0.9] : [0.98, 0.94, 0.88]; putLive('sph', x, y, z, 0.62 + w, 0.52 - w, 0.62 + w, C, 0.6); putLive('sph', x - dx * 0.4, y + 0.05, z - dz * 0.4, 0.3, 0.26, 0.3, [1, 0.72, 0.78], 0.5); putLive('sph', x - dx * 0.75, y + 0.1, z - dz * 0.75, 0.16, 0.14, 0.16, C, 0.5); }   // ком теста
      else if (s.kind === 'thunder') { let p = q(-2.2, 1.9); for (let i = 1; i <= 7; i++) { const n = i === 7 ? q(0.5) : q(-2.2 + i * 0.38, 1.9 - i * 0.09 + rnd(-0.35, 0.35)); if (i < 7) { n[0] += rnd(-0.3, 0.3); n[2] += rnd(-0.3, 0.3); } seg(p, n, 0.13, s.back ? [0.5, 1, 1] : [0.8, 0.85, 1], 1); p = n; } cube(x, 1.28, z, 0.42 + rnd(0, 0.12), [1, 1, 0.85], 1); }
      else if (s.kind === 'dark' || s.kind === 'petal' || s.kind === 'wind') { const c = s.kind === 'dark' ? [0.72, 0.4, 1] : s.kind === 'wind' ? [1, 0.85, 0.45] : [1, 0.45, 0.55]; for (let i = -3; i < 3; i++) { const A = s.f + i * 0.36, B = A + 0.36, r = (s.r || 0.8) * 1.15; seg([x - dx * 0.5 + Math.sin(A) * r, 1.1, z - dz * 0.5 + Math.cos(A) * r], [x - dx * 0.5 + Math.sin(B) * r, 1.1, z - dz * 0.5 + Math.cos(B) * r], 0.16 - Math.abs(i + 0.5) * 0.035, c, 1); } }
      else {
        seg(q(-1.5), q(-0.4), 0.05, big ? [1, 0.5, 0.2] : [0.4, 0.5, 0.9], 1);
        seg(q(-0.4), q(0.35), big ? 0.17 : 0.09, big ? [1, 0.8, 0.4] : [0.85, 0.92, 1], 1);
      }
    }
    // опасные места: круг и полоса наливаются светом к мигу удара, кольцо бежит по земле
    let danger; const quad = (p, q, r, s, k) => { tri(p, q, r, danger, k); tri(p, r, s, danger, k); };
    for (const q of g.world.zones) {
      if (q.k === 'ring') { const n = Math.min(80, Math.ceil(q.r * 9)); for (let i = 0; i < n; i++) { const f = i / n * 6.283; cube(q.x + Math.sin(f) * q.r, 0.2 + 0.12 * Math.sin(i * 2.4 + g.time * 20), q.z + Math.cos(f) * q.r, 0.26, i % 3 ? [1, 0.4, 0.2] : [1, 0.8, 0.4], 1); } continue; }
      const k = clamp(q.t / q.at, 0, 1), now = q.at - q.t < 0.2, al = 0.16 + 0.1 * k + (k > 0.75 && !now ? 0.2 : 0); danger = now ? [0.95, 0.6, 0.24] : [1, 0.26, 0.14];   // янтарный — пора парировать
      if (q.k === 'blast') {
        const P = (r, i) => { const f = i / 24 * 6.283; return [q.x + Math.sin(f) * r, 0.07, q.z + Math.cos(f) * r]; }, c = [q.x, 0.07, q.z];
        if (q.show) { for (let i = 0; i < 24; i += 2) quad(P(q.r - 0.2, i), P(q.r, i), P(q.r, i + 1), P(q.r - 0.2, i + 1), 0.7); continue; }
        for (let i = 0; i < 24; i++) { tri(c, P(q.r, i), P(q.r, i + 1), danger, al); tri(c, P(q.r * k, i), P(q.r * k, i + 1), danger, 0.2); quad(P(q.r - 0.14, i), P(q.r, i), P(q.r, i + 1), P(q.r - 0.14, i + 1), 0.8); }
      } else if (q.k === 'band') { if (q.wick) { seg([q.x, 0, q.z], [q.x, 1, q.z], 0.14, [0.95, 0.86, 0.66], 0.5); cube(q.x, 1.25 + 0.06 * Math.sin(g.time * 11), q.z, 0.3, [1, 0.8, 0.4], 1); flare(q.x, 1.2, q.z, 2.6, [1, 0.75, 0.4], 0.9); }   // пояс: середина безопасна, свет бежит от внутреннего края к внешнему
        const P = (r, i) => { const f = i / 40 * 6.283; return [q.x + Math.sin(f) * r, 0.07, q.z + Math.cos(f) * r]; }, R1 = lerp(q.r0, q.r, k);
        for (let i = 0; i < 40; i++) { quad(P(q.r0, i), P(q.r, i), P(q.r, i + 1), P(q.r0, i + 1), al); quad(P(q.r0, i), P(R1, i), P(R1, i + 1), P(q.r0, i + 1), 0.18); for (const r of [q.r0, q.r - 0.14]) quad(P(r, i), P(r + 0.14, i), P(r + 0.14, i + 1), P(r, i + 1), 0.8); }
      } else {
        const F = [Math.sin(q.f), Math.cos(q.f)], P = (l, s) => [q.x + F[0] * l + F[1] * s, 0.07, q.z + F[1] * l - F[0] * s];
        quad(P(0, -q.w), P(0, q.w), P(q.len, q.w), P(q.len, -q.w), al); quad(P(0, -q.w), P(0, q.w), P(q.len * k, q.w), P(q.len * k, -q.w), 0.25); for (const s of [-1, 1]) quad(P(0, s * q.w), P(0, s * (q.w - 0.12)), P(q.len, s * (q.w - 0.12)), P(q.len, s * q.w), 0.8);
      }
    }
    if (inStory() && !show) {
      // «Последний удар»: жар кругом сходится к наковальне; перед сотым ударом он бледный
      const w = g.world, B = w.beat, band = (x, z, r, d, c, k) => { const P = (q, i) => { const f = i / 32 * 6.283; return [x + Math.sin(f) * q, 0.09, z + Math.cos(f) * q]; }; for (let i = 0; i < 32; i++) { tri(P(r, i), P(r + d, i), P(r + d, i + 1), c, k); tri(P(r, i), P(r + d, i + 1), P(r, i + 1), c, k); } };
      if (B) { const c = B.n > 2 ? [0.55, 0.7, 1] : Math.abs(B.t - HEAT) < 0.22 ? [1, 0.9, 0.55] : [1, 0.5, 0.2]; band(B.x, B.z, 0.95, 0.12, [1, 0.85, 0.6], 0.5); if (B.t < HEAT + 0.22) band(B.x, B.z, 0.95 + Math.max(0, 1 - B.t / HEAT) * 1.9, 0.2, c, 0.85); }
      // «Змей Дайки»: летит за той, что бежит, а потом живёт на верёвке у фонаря
      const done = w.tale.place === 'village' && w.tale.q.kite === -1, run1 = !done && w.kite > 0 && w.tale.q.kite === 2 && g.world.ents.find((e) => e.player === w.kiter);
      if (done || run1) {
        const k = w.kite, L = built.P.lantern, from = done ? [L[0], 3.4, L[1]] : [run1.rx + Math.sin(run1.rf) * 0.3, 1.3, run1.rz + Math.cos(run1.rf) * 0.3], sway = Math.sin(g.time * 1.7) * 0.5, to = done ? [L[0] + 4 + sway, 4.9 + 0.3 * Math.sin(g.time * 1.1), L[1] + 1.4 + sway * 0.6] : [run1.rx - Math.sin(run1.rf) * (1.2 + 2 * k) + sway * k, 0.5 + 4.6 * k, run1.rz - Math.cos(run1.rf) * (1.2 + 2 * k)];
        if (!kiteAt || done || Math.hypot(...sub(kiteAt, to)) > 12) kiteAt = to; else kiteAt = kiteAt.map((v, i) => lerp(v, to[i], 1 - Math.exp(-4 * run))); const q = kiteAt; links2(from, q);
        const s = 0.75, u = [q[0], q[1] + s, q[2]], n = [q[0], q[1] - s * 1.3, q[2]], l = [q[0] - s * 0.8, q[1], q[2] + 0.1], r = [q[0] + s * 0.8, q[1], q[2] + 0.1], tone3 = [[1, 0.35, 0.28], [0.35, 0.7, 1], [1, 0.84, 0.3]]; tri(u, l, q, tone3[0], 0.95); tri(u, q, r, tone3[1], 0.95); tri(n, q, l, tone3[2], 0.95); tri(n, r, q, tone3[0], 0.95);
        let p = n; for (let i = 1; i <= 5; i++) { const t = [n[0] + Math.sin(g.time * 4 + i) * 0.14 * i, n[1] - i * 0.24, n[2] - i * 0.1]; seg(p, t, 0.05, tone3[i % 3], 0.9); p = t; }
      } else kiteAt = null;
      // удочка на причале: леска от кончика и поплавок, который ныряет
      if (w.rod) { const [fx, fz] = ROD.float, a = Math.atan2(fx - ROD.x, fz - ROD.z), d = dip(w.rod), y = 0.1 + 0.04 * Math.sin(g.time * 2.6) - d * 0.34, tip = [ROD.x + Math.sin(a) * 1.7, 2.5 - d * 0.5, ROD.z + Math.cos(a) * 1.7]; seg(tip, [fx, y + 0.16, fz], 0.035, [0.85, 0.92, 1], 0.7); seg([fx, y - 0.1, fz], [fx, y + 0.06, fz], 0.2, [0.95, 0.95, 0.95], 0.8); seg([fx, y + 0.06, fz], [fx, y + 0.26, fz], 0.16, [1, 0.25, 0.2], 1); band(fx, fz, 0.3 + (g.time * 0.5 % 1) * 0.5, 0.05, [0.6, 0.85, 1], 0.5 * (1 - g.time * 0.5 % 1)); }
    }
    // свои метки под ногами, когда героинь несколько
    const team = g.world.ents.filter((e) => isPlayer(e) && !e.friend); if (team.length > 1 && live() && !show) for (const e of team) { const c = SEAT[e.player].map((v) => v / 255); for (let i = 0; i < 16; i++) { const f = i / 16 * 6.283, h = f + 0.25; tri([e.rx + Math.sin(f) * 0.62, 0.06, e.rz + Math.cos(f) * 0.62], [e.rx + Math.sin(h) * 0.62, 0.06, e.rz + Math.cos(h) * 0.62], [e.rx + Math.sin(f + 0.12) * 0.46, 0.06, e.rz + Math.cos(f + 0.12) * 0.46], c, 0.9); } }
    for (let i = bolts.length - 1; i >= 0; i--) { const q = bolts[i]; if ((q.age += calm) > 0.16) { bolts.splice(i, 1); continue; } if (q.chain) { links(q.a, q.b, 0); continue; } let p = q.a; for (let k = 1; k <= 5; k++) { const n = k === 5 ? q.b : [lerp(q.a[0], q.b[0], k / 5) + rnd(-0.3, 0.3), 1.1 + rnd(-0.3, 0.3), lerp(q.a[2], q.b[2], k / 5) + rnd(-0.3, 0.3)]; seg(p, n, 0.07, [0.7, 0.9, 1], 1); p = n; } }
    // кусаригама: у пояса гиря покачивается, в приёмах летит по прямой или кружит над головой
    for (const e of g.world.ents) {
      const c = e.kind === 'ito' && e.hp > 0 && !e.hid && vis.get(e.id)?.chain; if (!c) continue; const t = e.t, act = e.st === 'act' ? e.act : '', fx = Math.sin(e.rf), fz = Math.cos(e.rf); let q, sag = 0.25;
      if (act === 'chain' && t > 0.7 && e.cl > 0.4) { q = [e.rx + fx * e.cl, 1.15, e.rz + fz * e.cl]; sag = 0; const o = e.grab && g.world.ents.find((h) => h.id === e.grab); if (o) q = [o.rx, 1.1, o.rz]; }
      else if (act === 'wheel' && t < 1.5) { const r = t < 0.9 ? 1 + t * 1.4 : lerp(5.4, 1, clamp((t - 1.15) / 0.35, 0, 1)), f = t * t * 9 + t * 8; q = [e.rx + Math.sin(f) * r, 1.5, e.rz + Math.cos(f) * r]; sag = 0; }
      else if (act === 'chain' && t < 0.7) { const f = t * 24; q = [c[0] + Math.sin(f) * 1.1, c[1] + 0.12, c[2] + Math.cos(f) * 1.1]; sag = 0; }
      else { const f = g.time * 5; q = [c[0] + Math.sin(f) * 0.3, c[1] - 0.55 + 0.1 * Math.cos(f), c[2] + Math.cos(f) * 0.3]; sag = 0.05; }
      links(c, q, sag); cube(q[0], q[1], q[2], 0.24, [1, 0.8, 0.5], 1);
    }
    for (const e of g.world.ents) if (e.st === 'hook' && !e.done && vis.get(e.id).left) {
      const k = Math.min(1, e.t / HOOK.throw), l = vis.get(e.id).left, q = [lerp(l[0], e.hx, k), lerp(l[1], 1.2, k), lerp(l[2], e.hz, k)]; seg(l, q, 0.045, [0.3, 0.85, 1], 0.9); cube(q[0], q[1], q[2], 0.2, [0.5, 1, 1], 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const p = rings[i]; p.age += calm; if (p.age > p.life) { rings.splice(i, 1); continue; }
      const k = p.age / p.life, r = p.r * (1 - (1 - k) ** 3); for (let j = 0; j < p.n; j++) { const f = j / p.n * 6.283; cube(p.x + Math.sin(f) * r, 0.12 + Math.sin(k * 3.1) * 0.25, p.z + Math.cos(f) * r, 0.2 * (1 - k) + 0.05, p.c, 1); }
    }
    for (let i = glows.length - 1; i >= 0; i--) if ((glows[i].age += calm) > glows[i].life) glows.splice(i, 1);
    for (const id of vis.keys()) if (!ids.has(id)) vis.delete(id);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += calm; if (p.age > p.life) { parts.splice(i, 1); continue; }
      p.vy -= p.grav * calm; p.x += p.vx * calm; p.y = Math.max(0.05, p.y + p.vy * calm); p.z += p.vz * calm; const k = Math.exp(-2.5 * calm); p.vx *= k; p.vz *= k;
      cube(p.x, p.y, p.z, p.size * (1 - p.age / p.life * 0.6), p.c, 0.8);
    }
    const G = inStory() && live() ? galeOf(g.world) : null; g.wind = lerp(g.wind || 0, G ? (G.blow ? 15 : G.warn ? 5 : 0.6) : 0, 1 - Math.exp(-6 * dt)); if (G && G.blow && !g.blew) play({ type: 'gale' }); g.blew = !!(G && G.blow); if (g.wind > 3) for (let i = 0; i < 26; i++) { const s = i * 7.31, x = cam.x + ((s * 3.7) % 30) - 15, z = cam.z + (g.time * (13 + i % 5) + s * 5) % 34 - 17; seg([x, 0.5 + (s % 1.9), z], [x + 0.2, 0.5 + (s % 1.9), z + 0.16 * g.wind], 0.07, [0.8, 0.9, 1], 0.8); }   // порыв: снег летит на юг
    const flakes = built.P?.snowfall ? Math.min(petals.length, Math.round(70 + 160 * built.P.snowfall)) : 70; for (let i = 0; i < flakes; i++) { const p = petals[i];
      if (g.wind > 0.1) { p.z += calm * g.wind * (0.8 + (p.s % 1) * 0.5); p.y -= calm * g.wind * 0.03; }
      p.y -= calm * 0.55; p.x += calm * (0.5 + Math.sin(g.time * 1.3 + p.s) * 0.7); p.z += calm * Math.cos(g.time + p.s) * 0.5;
      if (built.place) { for (const k of ['x', 'z']) { if (p[k] < cam[k] - 15) p[k] += 30; else if (p[k] > cam[k] + 15) p[k] -= 30; } if (built.P.flies && p.s > 2) { const on = Math.sin(g.time * 2.2 + p.s * 9); if (on > 0) cube(p.x + Math.sin(g.time * 0.7 + p.s) * 0.6, 0.6 + (p.s % 1) * 1.4 + 0.3 * Math.sin(g.time + p.s * 3), p.z, 0.07 + 0.05 * on, [0.7, 1, 0.45], 1); if (p.y < 0.03) p.y = rnd(4, 7); continue; } }
      if (p.y < 0.03) { p.y = rnd(4, 7); p.x = rnd(-14, 12) + (built.place ? cam.x : 0); p.z = rnd(-14, 14) + (built.place ? cam.z : 0); }
      if (g.mode !== 'select' || p.z < 1) cube(p.x, p.y, p.z, i > 69 ? 0.05 + (p.s % 1) * 0.04 : 0.085, built.T.petal, 0.55);   // у самой камеры лепесток закрыл бы экран
    }
    for (let i = g.numbers.length - 1; i >= 0; i--) if ((g.numbers[i].age += calm) > 0.8) g.numbers.splice(i, 1);
    g.signT -= run; g.hint -= run; flash[3] *= Math.exp(-7 * dt);

    const hero = own, solid = g.mode === 'select' || !!sky || (show && show.cam) || (cam.pair > 0.4 && !cam.shut), fl = 0.92 + 0.08 * Math.sin(g.time * 9) * Math.sin(g.time * 5.3);
    g.view = [cam.x, cam.z, cam.yaw]; drawHud(R, g);
    const P0 = built.P, W0 = g.world, lights = glows.slice(-2).map((q) => { const k = 3 * (1 - q.age / q.life); return [q.x, 1.6, q.z, q.c[0] * k, q.c[1] * k, q.c[2] * k]; });
    for (const s of g.world.shots) if (s.kind === 'fire' || s.kind === 'thunder' || s.kind === 'blast') { const c = (SHINE[s.kind] || SHINE.fire)[0]; lights.push([lerp(s.px, s.x, a), 1.1, lerp(s.pz, s.z, a), c[0] * 1.6, c[1] * 1.6, c[2] * 1.6]); }
    for (const q of glows) flare(q.x, 1.2, q.z, 2.6, q.c, 0.7 * (1 - q.age / q.life)); for (const l of built.lights) if (Math.hypot(l[0] - cam.x, l[2] - cam.z) < 26) { const s = Math.hypot(l[3], l[4], l[5]); if (s > 0.5) flare(l[0], l[1], l[2], 1 + s * 0.55, [l[3] / s, l[4] / s, l[5] / s], 0.5 * fl); }
    if (g.mode === 'select') { const c = HEROES[HERO_IDS[g.pick]].color; lights.push([-1.6, 2.4, 4.4, c[0] / 420, c[1] / 420, c[2] / 420]); }
    for (const l of built.lights) lights.push([l[0], l[1], l[2], l[3] * fl, l[4] * fl, l[5] * fl]);
    const wicks = P0 && W0.tale && P0.marks.find((q) => q.look === 'wicks'); if (wicks) { const on = burns(W0, wicks), many = on > 4; for (let i = 0; i < on; i += many ? 3 : 1) { const [x, z, y] = wickAt(i, wicks.x, wicks.z, wicks.h); flare(x, y + 0.7, z, 1.1, many ? [1, 0.7, 0.35] : [0.4, 0.7, 1], 0.5); } }   // зал ста свечей
    if (P0 && P0.candle && W0.ember > 0) { const c = bearer(W0) || hero; lights.push([c.rx, 2.2, c.rz, 9 * fl, 6.2 * fl, 3 * fl]); flare(c.rx, 1.3, c.rz, 2.6, [1, 0.75, 0.4], 0.5 * fl); }   // свеча в руке
    for (const h of open) { const k = (built.lit ? 1.5 : 2.3) * fl; lights.push([h.fire[0], 2, h.fire[1], k, k * 0.68, k * 0.4]); flare(h.fire[0], 0.6, h.fire[1], 1.6, [1, 0.65, 0.3], 0.45 * fl); for (const q of h.lamps) lights.push([q[0], 1.4, q[1], 1.5 * fl, 1.05 * fl, 0.6 * fl]); }   // очаг, а в большом доме и лампы
    if (built.place) lights.sort((p, q) => Math.hypot(p[0] - cam.x, p[2] - cam.z) - Math.hypot(q[0] - cam.x, q[2] - cam.z));
    const near = g.mode === 'select' || !!(show && show.fine), W = g.world, P = built.P, land = built.place ? { span: built.land.span, grass: P.grass, bloom: P.bloom, trail: P.trail, cover: P.cover } : null;
    if (g.dawn && (g.dawn[2] += run * (6 + g.dawn[2] * 0.7)) > 90) g.dawn = null;   // свет расходится от фонаря всё быстрее
    { const F = inStory() && W.tale.f, A = P && P.area, up = !F || A === 'inn' || A === 'misoka' ? 0 : A === 'noon' && (!F.noon || F.noon === 'keep') ? 1 : ['keeper', 'four'].includes(F.final) ? 1 : 0; morn = clamp(morn + Math.sign(up - morn) * dt * (W.phase === 'story' ? 0.22 : 0.9), 0, 1); if (Math.abs(up - morn) < 0.02) morn = up; }   // солнце поднимается не сразу
    const dawn = !built.place ? null : morn > 0 && !g.dawn ? [cam.x, cam.z, built.lit || morn >= 1 ? 999 : 0] : g.dawn || [cam.x, cam.z, built.lit ? 999 : 0], fog = P && P.mist ? [P.mist[0], P.mist[1], P.mist[2], P.mist[3] * (built.lit ? 0.35 : P.candle && W.ember > 0 ? 0.4 : 1)] : null;
    let veil = 0; if (built.place) { if (W.phase === 'travel') veil = W.phaseT < 0.55 ? W.phaseT / 0.55 : 1 - (W.phaseT - 0.55) / 0.6; else if (W.down > 2) veil = clamp((W.down - 2) / 1.1, 0, 1); else if (W.phase === 'fight' && W.phaseT < 0.4 && W.time < 1) veil = 1 - W.phaseT / 0.4; }
    { const [x, z, yaw] = g.view, was = cam.was || g.view, v = (Math.hypot(x - was[0], z - was[1]) + Math.abs(yaw - was[2]) * 9) / Math.max(dt, 0.004), k = clamp((v - 0.7) / 2.8, 0, 1); cam.was = g.view; cam.rush = lerp(cam.rush || 0, k, 1 - Math.exp(-(k > (cam.rush || 0) ? 14 : 4) * dt)); }   // быстро ли едет камера, 0…1
    if (snowy()) { tracks.snow(run); tracks.flush((map, box) => R.setTrace(map, TRACK, box)); }
    R.render({ burst: sky ? glowOf(programOf(W.show).list, W.show.t) : null, flares, rush: near ? 0 : cam.rush * 0.76, bright: 0.35 + g.bright * 0.85, close: near ? Math.hypot(...sub(cam.eye, cam.at)) : 0, world: show ? show.world : g.mode === 'select' ? [0.45, 0.42, 0.75, 0.5] : built.T.tint, theme: built.place ? P.ground : ['yard', 'grove', 'castle'].indexOf(built.theme), land, dawn, fog, morn: built.place ? morn * (P.area === 'noon' ? NOON : 1) : 0, stones: built.place ? null : built.colliders.map((c) => [c.x, c.z, c.r]), focus: near ? cam.at : null, calm: g.mode === 'select' ? [0.2, 0.2] : show && show.freeze ? [0.3, 0.3] : null, snap: !!(show && show.snap), over: show && show.over, vp: cam.vp, eye: cam.eye, target: [cam.x, 0, cam.z], holes: solid ? [] : peek(hero), aspect: cam.aspect, lights, trail, trailN: tn, flash: veil > 0.02 ? [0.004, 0.004, 0.012, veil * veil * 4] : show && show.flash ? show.flash : flash, time: g.time });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // видеокарта сбросила картинку (сон, обновление драйвера): открываем страницу заново, путь уже сохранён
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); keep(); try { sessionStorage.setItem('onoyo:redrawn', '1'); } catch { /* память закрыта */ } setTimeout(() => location.reload(), 600); });
  const code = new URLSearchParams(location.search).get('room'), old = net.back();
  if (old && (!code || code.toUpperCase() === old.room)) { toOnline(old.room); field('name').value = old.name; linking(true); field('text').textContent = TEXT.net.returning; net.enter(old.name, old.room, old.key); }   // страницу обновили посреди игры
  else if (code) toOnline(code.toUpperCase().slice(0, 5));   // старые ссылки на комнату ещё открываются
  try { if (sessionStorage.getItem('onoyo:redrawn')) { sessionStorage.removeItem('onoyo:redrawn'); if (g.mode === 'title') toMenu(); say(TEXT.redrawn); } } catch { /* память закрыта */ }
  window.__onoyo = { R, g, cam, input, toTitle, toMenu, enterPlay, newWorld, newStory, toStory, cast, net, nowPlaying, sideOf, between, startFest: (w, ...a) => startFest(w, tale(w), ...a) };   // для проверок
}
