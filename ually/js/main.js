// Ually: запуск, главный цикл, разговоры, наушники, меню. Места и дела в них — story.js, слова — ../texts.js.
import { TEXT } from '../texts.js';
import { createCardWindow } from '../../card/window.js';
import { createInput, named } from './input.js';
import { near } from './iso.js';
import { figure } from './juna.js';
import { createScreen } from './screen.js';
import { TRACKS, createSound, record } from './sound.js';
import { createUi } from './ui.js';
import { createWorld } from './world.js';
import { ORDER, PLACES, opened } from './story.js';
import { begun, fresh, load, readSave, store } from './saves.js';
import { width } from './font.js';

const $ = (id) => document.getElementById(id), canvas = $('game'), save = load(), scr = createScreen(canvas), ui = createUi(scr), inp = createInput(canvas), snd = createSound(save.set);
const RISE = 3.4, LETTERS = 40, PACE = 7;   // за сколько секунд проступает место; букв в секунду; точек пути на один кадр шага
let mode = 'title', world = null, view = null, part = 1, leaving = null, mix = null, talk = null, hint = null, menu = null, pad = null, source = null, rings = [], clock = 0, shown = 0, stepAt = 0, blink = 3, waited = {}, target = null, first = true, titleAt = 0, footer = 0, song = null, news = null;
const place = () => PLACES[save.place], st = () => save.st[save.place], calm = () => save.set.calm || matchMedia('(prefers-reduced-motion: reduce)').matches, side = () => (save.on ? 'heard' : 'silent');
const touch = () => inp.dev === 'touch', keep = () => { if (world) save.at = [world.x, world.y, world.z].map((v) => Math.round(v * 10) / 10); return store(save); };

// ---------------------------------------------------------------- разговоры
function say(lines, then, voice = null) { talk = { lines, i: 0, n: 0, wait: 0, then, voice }; line(); }
function line() {
  const [who, text] = talk.lines[talk.i]; talk.n = 0; talk.wait = 0; $('live').textContent = `${TEXT.who[who]}: ${text}`; if (who === 'juna') return; const v = talk.voice;
  if (v) source = v.path ? v.path[Math.min(v.path.length - 1, talk.i)] : v.at; const pan = source ? (scr.where(...source)[0] / scr.W - 0.5) * 1.4 : 0; snd.murmur(who, text, pan); talk.hum = Math.max(2, Math.round(text.length / 3.1)) * 0.15;
}
function advance() {
  const text = talk.lines[talk.i][1]; if (talk.n < text.length) { talk.n = text.length; return; } snd.hushVoice(); if (++talk.i < talk.lines.length) { line(); return; }
  const { then } = talk; talk = null; source = null; then?.(); keep();
}
function talking(dt) {
  if (!talk) return; const [who, text] = talk.lines[talk.i], was = talk.n; talk.n = Math.min(text.length, talk.n + dt * LETTERS); if (who === 'juna' && Math.floor(was / 4) !== Math.floor(talk.n / 4)) snd.play('ui');
  if (talk.hum > 0) { talk.hum -= dt; if (source && (talk.beat = (talk.beat || 0) - dt) <= 0) { talk.beat = 0.34; rings.push({ at: source, age: 0 }); } }
  if (talk.n >= text.length && (talk.wait += dt) > 2.2 + text.length * 0.055) advance();   // не нажали — реплика уйдёт сама, но прочитать успеешь
}
/** Голоса поблизости: сами звучат один раз, а до этого зовут кругами на полу. */
function voices(dt) {
  if (!save.on || talk || mix || part < 1 || leaving) return;
  for (const v of place().voices(st())) {
    if (!v.when) continue; const near = Math.hypot(v.at[0] - world.x, v.at[1] - world.y) < (v.r || 999) && Math.abs(v.at[2] - world.z) < 26;
    if (near || !v.r) { waited.voice = (waited.voice || 0) + dt; if (waited.voice > 0.5) { waited.voice = 0; const s = st(); say(v.lines, () => { if (v.pop) g.change(v.after, v.pop); else { v.after?.(s); keep(); } }, v); } return; }
    if ((waited[v.id] = (waited[v.id] || 0) - dt) <= 0) { waited[v.id] = 1.4; rings.push({ at: v.at, age: 0 }); }
  }
}

// ---------------------------------------------------------------- перемены
/** Старый вид сменяется новым кругом из точки at. */
function change(at, make, then) { const from = view; make(); view = world.view(side()); const [x, y] = scr.where(...at); if (calm()) { mix = null; then?.(); return; } mix = { from, x, y, t: 0, r: 0, far: Math.hypot(scr.W, scr.H * 1.5), then }; }
function phones() {
  if (!save.st.room.phones || mix || part < 1 || leaving) return; if (talk?.voice) { talk = null; source = null; snd.hushVoice(); } snd.play('phones'); change([world.x, world.y, world.z + 18], () => { save.on = !save.on; }); snd.phones(save.on); if (hint?.id === 'phones') heard('phones'); keep();
}
const heard = (id) => { hint = null; if (!save.hints.includes(id)) save.hints.push(id); };
const g = {
  get phones() { return save.on; }, say, play: snd.play,
  change(f, at, then) { const had = opened(save); change(at, () => { f(st()); world.rebuild(); }, () => { snd.alive(place().alive(st())); keep(); const id = opened(save).find((o) => !had.includes(o)); if (id) news = { id, t: 0 }; then?.(); }); },
  hint(id) { if (!save.hints.includes(id)) hint = { id, t: 0 }; },
  once(id, lines) { if (!talk && clock > (waited[id] || 0)) { waited[id] = clock + 6; say(lines); } },
  listen(id) { const v = place().voices(st()).find((o) => o.id === id); say(v.lines, null, v); },
  keypad(code, good, bad) { pad = { code: '', at: 4, want: code, good, bad, wrong: 0 }; mode = 'pad'; inp.clear(); },
  go(to) { leaving = { to, t: 0 }; talk = null; },
};
function enter(at) {
  world = createWorld(place(), st(), at || place().start); if (world.floor(world.x, world.y) === null) [world.x, world.y, world.z] = place().start; view = world.view(side()); part = calm() ? 1 : 0; shown = 0; waited = {}; rings = []; mix = null; source = null; first = true; cam.S = null; footer = 0;
  if (part < 1) snd.play('draw'); snd.place(save.place); snd.alive(place().alive(st())); snd.phones(save.on); colors(); keep(); $('live').textContent = `${TEXT.places[save.place].name}, ${TEXT.places[save.place].time}`;
  setTimeout(() => world?.view(save.on ? 'silent' : 'heard'), 60);   // второй мир готовим заранее, чтобы наушники переключались без заминки
}
function arrived() { if (save.place === 'room' && !st().awake) say(TEXT.room.wake); else place().enter?.(st(), g); }
function colors() { const [a, b] = place().pal, r = document.documentElement.style; r.setProperty('--dark', a); r.setProperty('--light', b); document.querySelector('meta[name=theme-color]').content = b; }

// ---------------------------------------------------------------- меню
const bar = (v) => `${Math.round(v * 10)} / 10`, turn = (v, d) => { const n = Math.round(v * 10) + d; return (n > 10 ? 0 : n < 0 ? 10 : n) / 10; }, M = TEXT.menu;
function items() {
  if (menu.ask) return [{ text: M.no, act: () => { menu.ask = false; menu.at = 0; } }, { text: M.yes, act: restart }];
  if (menu.tapes) return tapeItems();
  return [
    { text: M.back, act: () => { menu = null; mode = menu0; } },
    save.on && world && { text: M.track, value: TEXT.songs[snd.track], act: (d) => { snd.turn(d || 1); song = { id: snd.track, t: clock }; } },
    { text: M.music, value: bar(save.set.music), act: (d) => { save.set.music = turn(save.set.music, d || 1); snd.volume(); } },
    { text: M.sfx, value: bar(save.set.sfx), act: (d) => { save.set.sfx = turn(save.set.sfx, d || 1); snd.volume(); } },
    { text: M.calm, value: save.set.calm ? M.yes : M.no, act: () => { save.set.calm = !save.set.calm; } },
    { text: M.tapes, act: () => { menu.tapes = shelf().at(-1); menu.at = 0; } }, { text: M.card, act: () => openCard() }, begun(save) && { text: M.again, act: () => { menu.ask = true; menu.at = 0; } },
  ].filter(Boolean);
}
// ---------------------------------------------------------------- музыка из игры
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), tapes = {}, Z = TEXT.tapes;
/** Места, до которых Юна уже дошла. */
const shelf = () => ORDER.slice(0, ORDER.indexOf(save.place) + 1);
function tapeItems() {
  const all = shelf(), have = opened(save);
  return [
    { text: Z.place, value: TEXT.places[menu.tapes].name, act: (d) => { menu.tapes = all[(all.indexOf(menu.tapes) + (d || 1) + all.length) % all.length]; } },
    ...TRACKS[menu.tapes].map((id) => (have.includes(id) ? { text: TEXT.songs[id], value: Z[tapes[id]?.state || 'get'], once: true, act: () => tape(id) } : { text: Z.shut, value: Z.locked, once: true, act: () => snd.play('nope') })),
    { text: M.exit, act: leaveTapes },
  ];
}
function leaveTapes() { menu.tapes = ''; menu.at = Math.max(0, items().findIndex((i) => i.text === M.tapes)); }
/** Собирает песню и отдаёт её файлом. Готовый файл держим один, последний: они тяжёлые. */
async function tape(id) {
  if (tapes[id]?.file) { give(id); return; } if (Object.values(tapes).some((o) => o.state === 'work')) return; for (const o of Object.values(tapes)) o.file = null; tapes[id] = { state: 'work', file: null }; $('live').textContent = Z.work;
  try { await new Promise((r) => setTimeout(r, 60)); const file = new File([await record(id)], Z.file(TEXT.songs[id]), { type: 'audio/wav' }); tapes[id] = { state: 'ready', file }; if (!APPLE) give(id); else $('live').textContent = Z.ready; } catch { tapes[id] = { state: 'fail', file: null }; }
}
/** На айфоне и айпаде файл отдаёт только окно «Поделиться», а оно открывается лишь сразу после касания: поэтому там нажимают второй раз. */
async function give(id) {
  const { file } = tapes[id]; if (APPLE && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); tapes[id].state = 'saved'; } catch { /* передумали */ } return; }
  const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); tapes[id].state = 'saved'; $('live').textContent = Z.saved;
}
let menu0 = 'title';
function pause() { menu0 = mode; mode = 'menu'; menu = { at: 0, ask: false }; inp.clear(); snd.play('ui'); }
function restart() { news = null; const { set } = save; Object.assign(save, fresh(), { set }); menu = null; talk = null; hint = null; leaving = null; mode = 'title'; titleAt = clock; world = null; snd.phones(false); snd.place(''); colors(); store(save); }
let cardWindow = null;
function openCard() {
  const box = $('card'); if (!cardWindow) {
    const about = (s) => TEXT.card.about(TEXT.places[s.place].name.toLowerCase(), TEXT.places[s.place].time), T = TEXT.places;
    cardWindow = createCardWindow({ game: 'UALLY', look: { cover: 'icons/cover.webp', size: TEXT.card.size, stripe: '#3b3a4a' }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 }, read: () => (begun(save) ? { text: JSON.stringify(save), lines: TEXT.card.lines(T[save.place].name, T[save.place].time), tag: save.place } : null), parse: readSave, about, write: (s) => { Object.assign(save, s); world = null; return store(save); } });
    const wrap = document.createElement('div'), h = document.createElement('h2'), b = document.createElement('button'); h.textContent = M.card; b.type = 'button'; b.textContent = M.exit; b.onclick = closeCard; wrap.append(h, cardWindow.root, b); box.append(wrap);
  }
  if (world) keep(); box.hidden = false; mode = 'card'; cardWindow.open(); box.querySelector('button:not([hidden]):not(:disabled)')?.focus();
}
function closeCard() { $('card').hidden = true; mode = 'menu'; canvas.focus(); if (!world && begun(save)) { menu = null; talk = null; hint = null; mode = 'title'; titleAt = clock; colors(); } inp.clear(); }
/** По карте памяти ходим крестовиной: от кнопки к кнопке. */
function cardKey(k) { const all = [...$('card').querySelectorAll('button, textarea')].filter((b) => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement); if (k === 'back' || k === 'menu') closeCard(); else if (k === 'up' || k === 'down') all[(i + (k === 'down' ? 1 : all.length - 1)) % all.length]?.focus(); else if (k === 'use' && inp.dev === 'pad') document.activeElement?.click(); }
function padKey(i) {
  const k = ui.keys[i]; pad.at = i; if (k === '×') { pad = null; mode = 'play'; return; } if (pad.wrong > 0) return; if (k === '←') { pad.code = pad.code.slice(0, -1); snd.play('ui'); return; } if (pad.code.length > 2) return; pad.code += k; snd.play('beep', Number(k)); if (pad.code.length < 3) return;
  if (pad.code === pad.want) { const p = pad; setTimeout(() => { pad = null; mode = 'play'; p.good(); }, 300); } else { pad.wrong = 1; snd.play('nope'); }
}

// ---------------------------------------------------------------- нажатия
function begin() { mode = 'play'; snd.start(); onward(); enter(save.at); }
/** Сохранение с конца готовой части: если дальше уже что-то построили, идём туда. */
function onward() { if (!save.end) return; save.end = false; save.at = null; save.place = ORDER[ORDER.indexOf(save.place) + 1] || save.place; }
function key({ k, digit, again, tilt }) {
  if (mode === 'card') { cardKey(k); return; } if (again && mode !== 'menu') return;
  if (mode === 'title') { if (k === 'menu') pause(); else if (!tilt) begin(); return; }
  if (mode === 'end') { if (k === 'menu') pause(); else if (k === 'use' && clock - titleAt > 1) restart(); return; }
  if (mode === 'menu') { const L = items(), n = L.length; if (k === 'up') menu.at = (menu.at + n - 1) % n; else if (k === 'down') menu.at = (menu.at + 1) % n; else if (k === 'left' || k === 'right') { if (L[menu.at].value && !L[menu.at].once) L[menu.at].act(k === 'left' ? -1 : 1); } else if (k === 'use') L[menu.at].act(); else if (k === 'menu' || k === 'back') { if (menu.ask) menu.ask = false; else if (menu.tapes) leaveTapes(); else { menu = null; mode = menu0; } } snd.play('ui'); store(save); return; }
  if (mode === 'pad') { const c = pad.at % 3, r = Math.floor(pad.at / 3); if (k === 'digit') padKey(ui.keys.indexOf(digit)); else if (k === 'use') padKey(pad.at); else if (k === 'menu') padKey(11); else if (k === 'back') padKey(pad.code ? 9 : 11); else if (k === 'left' || k === 'right') pad.at = r * 3 + (c + (k === 'left' ? 2 : 1)) % 3; else if (k === 'up' || k === 'down') pad.at = ((r + (k === 'up' ? 3 : 1)) % 4) * 3 + c; return; }
  if (k === 'menu') { pause(); return; } if (part < 1) { if (k === 'use' && part > 0.12) part = 1; return; } if (leaving) return;
  if (k === 'phones') phones(); else if (k === 'use' || k === 'back') { if (talk) advance(); else if (k === 'use' && target && !mix) target.act(); }
}
snd.onTrack((id) => { song = { id, t: clock }; }); inp.onFirst = () => snd.start(); inp.busy = (e) => mode === 'card' && !(e.code === 'Escape' || (['ArrowUp', 'ArrowDown'].includes(e.code) && e.target.tagName !== 'TEXTAREA'));
inp.onTap = (x, y) => { const [X, Y] = scr.at(x, y); if (ui.tap(X, Y)) return true; if (mode === 'title' || mode === 'end') { key({ k: 'use' }); return true; } if (mode === 'play' && part < 1) { key({ k: 'use' }); return true; } return mode !== 'play'; };

// ---------------------------------------------------------------- кадр
function update(dt) {
  clock += dt; for (const e of inp.take()) key(e); if (mode === 'pad' && pad?.wrong > 0 && (pad.wrong -= dt) <= 0) { const p = pad; p.code = ''; p.wrong = 0; if (!p.told) { p.told = true; pad = null; mode = 'play'; p.bad(); } } if (mode !== 'play' || !world) return;
  if (part < 1) { part = Math.min(1, part + dt / (first ? RISE : 1.4)); if (part < 1) return; } if (first) { first = false; arrived(); } shown += dt;
  if (leaving) { leaving.t += dt / 1.1; if (leaving.t >= 1 || calm()) { const { to } = leaving; leaving = null; if (to === 'end') { save.end = true; keep(); mode = 'end'; titleAt = clock; snd.place(''); snd.phones(false); } else { save.place = to; save.at = null; enter(); } } return; }
  if (mix) { mix.t += dt / 0.7; mix.r = mix.far * mix.t ** 1.5; if (mix.t >= 1) { const { then } = mix; mix = null; then?.(); } }
  talking(dt); voices(dt); for (const r of rings) r.age += dt / 1.3; rings = rings.filter((r) => r.age < 1); if ((blink -= dt) < 0) blink = 2 + Math.random() * 4;
  if (hint && (hint.t += dt) > 14) heard(hint.id); if (news && !hint && !talk && !mix) { if (!news.t) { snd.play('song'); $('live').textContent = Z.news(TEXT.songs[news.id]); } if ((news.t += dt) > 6) news = null; }
  const awake = save.place !== 'room' || st().awake; if (awake) { world.walk(inp.mx, inp.my, dt, place().gate?.(st(), g)); if (world.moving && hint?.id === 'walk' && hint.t > 1.5) heard('walk'); if (world.moving && Math.floor(world.walked / PACE / 2) !== stepAt) { stepAt = Math.floor(world.walked / PACE / 2); snd.play('step', stepAt); if (save.on) rings.push({ at: [world.x, world.y, world.z], age: 0.5 }); } } world.settle(dt);
  target = null; if (talk || mix || (hint?.id === 'phones' && !save.on && hint.t < 0.5)) return; let best = 1;
  for (const s of place().spots(st(), g)) { const d = Math.hypot(s.near[0] - world.x, s.near[1] - world.y) / s.r; if (d < best && (s.r > 50 || Math.abs(s.near[2] - world.z) < 12)) { best = d; target = s; } }
}
/** Камера: место целиком, если влезает, иначе следует за Юной. Окно реплики её не закрывает. */
const cam = { S: null, x: 0, y: 0 };
function camera(dt) {
  const { S } = world, px = world.x - world.y, feet = (world.x + world.y) / 2 - world.z, want = (size, from, room, me, pad) => (size + pad * 2 <= room ? from - (room - size) / 2 : Math.max(from - pad, Math.min(from + size + pad - room, me - room / 2)));
  const x = want(S.w, S.ox, scr.W, px, 14), y = Math.max(want(S.h, S.oy, scr.H, feet - 12, 18), feet - (scr.H - footer - 14)), k = cam.S ? 1 - Math.exp(-dt * 5) : 1; cam.S = S; cam.x += (x - cam.x) * k; cam.y += (y - cam.y) * k; scr.camX = Math.round(cam.x); scr.camY = Math.round(cam.y);
}
const steam = (at) => ({ show, line }) => { const [X, Y] = scr.where(...at); for (let i = 0; i < 5; i++) { const t = (clock * 0.42 + i / 5) % 1; show(X - 1 + Math.round(Math.sin(t * 7 + i) * 2), Y - Math.round(t * 15), near(...at) + 14, line); } };
function draw(dt) {
  ui.hits = []; const ink = () => (scr.day ? 0 : 1);
  if (mode === 'title' || (menu && menu0 === 'title' && !world)) title(); else if (mode === 'end' || (menu && menu0 === 'end')) ending(); else if (world) {
    camera(dt); const awake = save.place !== 'room' || st().awake, L = [], w = world, phonesOn = save.st.room.phones ? (save.on ? 'on' : 'neck') : '';
    if (!save.on && part >= 1 && !mix) for (const p of place().steam?.(st()) || []) L.push(steam(p)); for (const r of rings) L.push(scr.ring(r.at[0], r.at[1], r.at[2], 4 + r.age * 30, r.age));
    if (awake && part > 0.9 && !(leaving?.t > 0.15)) L.push(scr.person(figure({ face: w.face, step: w.moving ? 1 + Math.floor(w.walked / PACE) % 4 : 0, phones: phonesOn, blink: blink < 0.13 }), w.x, w.y, w.z, w.left));
    const thing = awake && part > 0.9 && !leaving && w.face !== 'back' && place().held?.(st()); if (thing) L.push(scr.held(thing, w.x, w.y, w.z, w.left));
    scr.world(view, leaving ? 1 - leaving.t : part, L, mix); footer = 0;
    if (mode === 'play') {
      const T = TEXT.places[save.place]; ui.clock(T.time, shown < 4.5 ? T.name : '', song && save.on && clock - song.t < 6 && !hint && !news ? `♪ ${TEXT.songs[song.id]}` : ''); ui.buttons({ touch: touch(), use: !!(target || talk), phones: !!save.st.room.phones, on: save.on, act: (k) => inp.press(k) }); if (inp.stick && !inp.stick.mouse) ui.stick(inp.stick);
      if (talk) { const [who, text] = talk.lines[talk.i]; footer = ui.talk({ who: TEXT.who[who], text, n: Math.floor(talk.n), voice: who !== 'juna', full: talk.n >= text.length, touch: touch() }, () => inp.press('use')); }
      else if (target && part >= 1 && !leaving) { const [X, Y] = scr.where(...target.at), K = inp.dev === 'pad' ? TEXT.pads[inp.brand] : TEXT.keys; ui.prompt(touch() ? '' : K.use, TEXT[save.place].do[target.id], X, Y, () => inp.press('use'), scr.H - ui.foot(touch()) - 6); }
      if (hint && !talk && !mix) ui.hint(named(TEXT.hints[hint.id][inp.dev], inp, TEXT)); else if (news && !talk && !mix) ui.hint(Z.news(TEXT.songs[news.id]));
    }
    if (pad) ui.pad(TEXT.stairs.code, pad.code, touch() ? -1 : pad.at, pad.wrong > 0, padKey, () => padKey(11));
  }
  if (menu) { const L = items(), run = (i) => { menu.at = i; L[i].act(1); snd.play('ui'); store(save); }; if (menu.ask) ui.list(M.again, [{ ...L[0] }, { ...L[1] }], menu.at, touch(), run, (x, y, w) => { const t = M.sure, W = width(t) + 12; scr.box(Math.round(scr.W / 2 - W / 2), y - 18, W, 15, ink(), ink()); scr.text(t, Math.round(scr.W / 2 - W / 2) + 6, y - 14, 1 - ink()); }); else if (menu.tapes) ui.list(Z.title, L, menu.at, touch(), run, (x, y, w, h) => { const t = `${opened(save).length} / ${ORDER.flatMap((id) => TRACKS[id]).length}`; scr.text(t, x + w - 12 - width(t), y + 12, ink()); ui.note(Z.how, y, h); }); else ui.list(M.pause, L, menu.at, touch(), run, (x, y, w) => scr.art(figure({ phones: save.st.room.phones ? 'neck' : '' }), x + w - 18, y + 25, ink())); }
  scr.flush(world || mode !== 'title' ? place().pal : PLACES.room.pal);
}
/** Название: из «usually» пропадает «us», и на его месте остаётся одна Юна. */
function title() {
  scr.blank(true); const t = clock - titleAt, k = Math.max(2, Math.min(7, Math.floor(scr.W * 0.78 / width('usually')))), w = width('usually') * k, x = Math.round((scr.W - w) / 2), y = Math.round(scr.H * 0.4 - 4 * k), us = (width('us') + 1) * k, still = calm();
  scr.text('usually', x, y, 0, k); const gone = still ? 1.1 : Math.max(0, Math.min(1.1, (t - 1.6) / 1.5)); scr.melt(x - 1, y - 2, us, 10 * k, gone, 1);
  if (gone >= 1) { const base = y + 7 * k; scr.art(figure({ phones: 'on', blink: t % 4 > 3.85 }), x + Math.round(us / 2) - 1, base - 1, 0); }
  if (still || t > 3.4) { scr.rect(x, y + 7 * k + 1, w, 1, 0); const s = begun(save) ? TEXT.resume : TEXT.start; if (t % 1.5 < 1.05 || still) scr.text(s, Math.round((scr.W - width(s)) / 2), Math.round(scr.H * 0.72), 0); }
  ui.buttons({ touch: false, act: () => pause() });
}
function ending() { scr.blank(false); TEXT.end.forEach((s, i) => scr.text(s, Math.round((scr.W - width(s)) / 2), Math.round(scr.H * 0.4) + i * 14, 1)); scr.art(figure({ phones: 'neck' }), scr.W >> 1, Math.round(scr.H * 0.4) - 12, 1); const s = TEXT.endMore; if ((clock - titleAt) % 1.5 < 1.05) scr.text(s, Math.round((scr.W - width(s)) / 2), Math.round(scr.H * 0.72), 1); ui.buttons({ touch: false, act: () => pause() }); }

let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; const me = world ? scr.where(world.x, world.y, world.z + 10).map((v) => v * scr.scale / scr.dpr) : [0, 0]; inp.poll(me); update(dt); if (mode !== 'card') draw(dt);
}
addEventListener('resize', () => { if (scr.fit()) cam.S = null; }); document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); if (document.hidden && world && mode === 'play') keep(); }); addEventListener('pagehide', () => { if (world && mode !== 'title') keep(); });
onward(); colors(); requestAnimationFrame(frame);
// для проверок в браузере
window.ually = { save, scr, inp, snd, tapes, get menu() { return menu && { ...menu, items: items().map((i) => [i.text, i.value]) }; }, get world() { return world; }, get mode() { return mode; }, get talk() { return talk; }, get target() { return target; }, get part() { return part; }, get busy() { return !!(mix || leaving || part < 1); }, press: (k) => inp.press(k), teleport(x, y, z) { Object.assign(world, { x, y, z }); } };
