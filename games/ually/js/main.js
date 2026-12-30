// Ually: запуск, главный цикл, разговоры, наушники, меню. Места и дела в них — story.js, слова — ../texts.js.
import { LANG, NAMES, TEXT, setLang } from '../texts.js';
import { createCardWindow } from '../../../card/window.js';
import { createInput, named } from './input.js';
import { near } from './iso.js';
import { figure } from './juna.js';
import { createCredits } from './credits.js';
import { createScreen } from './screen.js';
import { TRACKS, createSound, record } from './sound.js';
import { createUi } from './ui.js';
import { canFull, isFull, toggleFull } from './fullscreen.js';
import { createWorld } from './world.js';
import { ORDER, PLACES, opened } from './story.js';
import { begun, fresh, load, readSave, store, together } from './saves.js';
import { heft, width } from './font.js';

const $ = (id) => document.getElementById(id); let alive = false;   // alive — первый кадр нарисован
addEventListener('error', () => { if (alive) return; $('fail').textContent = TEXT.fail; $('fail').hidden = false; }); document.documentElement.lang = LANG === 'zh' ? 'zh-Hans' : LANG;
const canvas = $('game'), save = load(), scr = createScreen(canvas), ui = createUi(scr), inp = createInput(canvas), snd = createSound(save.set), calm = () => save.set.calm || matchMedia('(prefers-reduced-motion: reduce)').matches, roll = createCredits(scr, calm);
const RISE = 3.4, LETTERS = 40, PACE = 7;   // за сколько секунд проступает место; букв в секунду; точек пути на один кадр шага
let mode = 'title', world = null, view = null, part = 1, leaving = null, mix = null, talk = null, hint = null, menu = null, pad = null, source = null, rings = [], clock = 0, shown = 0, stepAt = 0, blink = 3, waited = {}, target = null, first = true, titleAt = 0, footer = 0, song = null, news = null, dial = null, ride = null, stopped = null, ask = null, lead = null;
const place = () => PLACES[save.place], st = () => save.st[save.place], side = () => (save.on ? 'heard' : 'silent');
const touch = () => inp.dev === 'touch', keep = () => { if (world) save.at = [world.x, world.y, world.z].map((v) => Math.round(v * 10) / 10); return store(save); };

// ---------------------------------------------------------------- разговоры
function say(lines, then, voice = null) { talk = { lines, i: 0, n: 0, wait: 0, then, voice }; line(); }
function line() {
  const [who, text] = talk.lines[talk.i]; talk.n = 0; talk.wait = 0; $('live').textContent = `${TEXT.who[who]}: ${text}`; if (who === 'juna') return; const v = talk.voice;
  if (v) source = v.path ? v.path[Math.min(v.path.length - 1, talk.i)] : v.at; const pan = source ? (scr.where(...source)[0] / scr.W - 0.5) * 1.4 : 0; snd.murmur(who, text, pan); talk.hum = Math.max(2, Math.round(heft(text) / 3.1)) * 0.15;
}
function advance() {
  if (ask) { const l = talk.lines[0][1]; if (talk.n < l.length) talk.n = l.length; else answer(ask.at); return; }
  const text = talk.lines[talk.i][1]; if (talk.n < text.length) { talk.n = text.length; return; } snd.hushVoice(); if (++talk.i < talk.lines.length) { line(); return; }
  const { then } = talk; talk = null; source = null; then?.(); keep();
}
function talking(dt) {
  if (!talk) return; const [who, text] = talk.lines[talk.i], was = talk.n; talk.n = Math.min(text.length, talk.n + dt * LETTERS * text.length / heft(text)); if (who === 'juna' && Math.floor(was / 4) !== Math.floor(talk.n / 4)) snd.play('ui');
  if (talk.hum > 0) { talk.hum -= dt; if (source && !aloud().clear && (talk.beat = (talk.beat || 0) - dt) <= 0) { talk.beat = 0.34; rings.push({ at: source, age: 0 }); } }
  if (talk.n >= text.length && !ask && (talk.wait += dt) > 2.2 + heft(text) * 0.055) advance();   // не нажали — реплика уйдёт сама, но прочитать успеешь
}
/** Юна ответила на вопрос. */
function answer(i) { const { act } = ask.answers[i]; ask = null; talk = null; source = null; snd.hushVoice(); act(); keep(); }
/** Что в месте слышно без наушников: loud — музыку, clear — голоса. */
const aloud = () => place().sound?.(st()) || {};
/** Голоса поблизости: сами звучат один раз, а до этого зовут кругами на полу. */
function voices(dt) {
  if (!(save.on || aloud().clear) || talk || mix || part < 1 || leaving) return;
  for (const v of place().voices(st())) {
    if (!v.when) continue; const near = Math.hypot(v.at[0] - world.x, v.at[1] - world.y) < (v.r || 999) && Math.abs(v.at[2] - world.z) < 26;
    if (near || !v.r) { waited.voice = (waited.voice || 0) + dt; if (waited.voice > 0.5) { waited.voice = 0; const s = st(); say(v.lines, () => { if (v.pop) g.change(v.after, v.pop); else { v.after?.(s, g); keep(); } }, v); } return; }
    if ((waited[v.id] = (waited[v.id] || 0) - dt) <= 0) { waited[v.id] = 1.4; rings.push({ at: v.at, age: 0 }); }
  }
}

// ---------------------------------------------------------------- перемены
/** Старый вид сменяется новым кругом из точки at за slow секунд. */
function change(at, make, then, slow = 0.7) { const from = view; make(); view = world.view(side()); const [x, y] = scr.where(...at); if (calm()) { mix = null; then?.(); return; } mix = { from, slide: stopped, x, y, t: 0, r: 0, far: Math.hypot(scr.W, scr.H * 1.5), slow, then }; }
function phones() {
  if (!save.st.room.phones || ask || mix || part < 1 || leaving || ride?.kind === 'out' || st().shut) return; const s = st(); if (s.off) { g.once('flat', place().flat); return; } if (talk?.voice?.obey && talk.i === talk.lines.length - 1) s.dead = 1; if (s.dead) { goodbye(s); return; } if (talk?.voice) { talk = null; source = null; snd.hushVoice(); } snd.play('phones'); change([world.x, world.y, world.z + 18], () => { save.on = !save.on; }); snd.phones(save.on); if (hint?.id === 'phones') heard('phones'); keep();
}
/** Наушники сели, и Юна снимает их в последний раз. Комната меняется медленно, и дальше голоса слышно и без них. */
function goodbye(s) { talk = null; source = null; hint = null; snd.hushVoice(); snd.play('phones'); change([world.x, world.y, world.z + 18], () => { save.on = false; s.off = 1; world.rebuild(); }, keep, 2.6); snd.phones(false); liven(); keep(); }
const heard = (id) => { hint = null; if (!save.hints.includes(id)) save.hints.push(id); };
const g = {
  get phones() { return save.on; }, say, play: snd.play, tune: snd.tune,
  change(f, at, then) { const had = opened(save); change(at, () => { f(st()); world.rebuild(); world.unstick(); }, () => { liven(); keep(); const id = opened(save).find((o) => !had.includes(o)); if (id) news = { id, t: 0 }; then?.(); }); },
  hint(id) { if (!save.hints.includes(id)) hint = { id, t: 0 }; },
  once(id, lines) { if (!talk && clock > (waited[id] || 0)) { waited[id] = clock + 6; say(lines); } },
  listen(id) { const v = place().voices(st()).find((o) => o.id === id); say(v.lines, null, v); },
  keypad(code, good, bad) { pad = { code: '', at: 4, want: code, good, bad, wrong: 0 }; mode = 'pad'; inp.clear(); },
  /** Подвести стрелки: from — сколько показывают, want — сколько надо, в минутах от двенадцати. */
  dial(o) { dial = { ...o, m: o.from }; mode = 'dial'; inp.clear(); },
  /** Вопрос с ответами на выбор: q — кто и что спросил, answers — [{ text, act }]. */
  ask(q, answers, voice) { say([q], null, voice); ask = { answers, at: 0 }; },
  /** Зверь идёт по точкам path, then — когда дошёл. */
  lead(path, then) { if (calm()) { then?.(); return; } lead = { path, then, i: 0, x: path[0][0], y: path[0][1], z: path[0][2], gone: 0, left: false }; },
  /** Поезд: 'in' — приезжает, и then — когда встал; 'out' — уезжает вместе с Юной, и then — когда тронулся. */
  roll(kind, then) { if (calm()) { then?.(); return; } ride = { kind, then, t: 0, dx: kind === 'in' ? -place().MOVER.far : 0 }; snd.play(kind === 'in' ? 'train' : 'depart'); if (kind === 'out') view = world.bare(side()); },
  go(to) { leaving = { to, t: 0 }; talk = null; },
};
/** Какая песня играет: её название всё время под часами, пока Юна в наушниках. */
const playing = () => (TRACKS[save.place].includes(song) ? song : snd.track);
/** «Открылась песня»: видно и во время разговора, но время идёт только без него — прочитать успеешь. */
const NEWS = 10;
function announce(dt) {
  if (!news || hint || place().hush?.(st())) return; if (!news.on) { news.on = true; snd.play('song'); const live = $('live'), t = Z.news(TEXT.songs[news.id]); live.textContent = talk ? `${live.textContent} ${t}` : t; } if (!talk && !mix && (news.t += dt) > NEWS) news = null;
}
/** Что сейчас едет через место. */
const slide = (r = ride) => r && { of: world.mover, dx: r.dx, span: place().MOVER.span };
const STOP = 3.8;   // за сколько секунд поезд доезжает до остановки
function rolling(dt) {
  if (!ride) return; ride.t += dt; const { far } = place().MOVER, was = ride.dx, even = (v) => Math.round(v / 2) * 2;   // сдвиг чётный: на экране это целые точки
  if (ride.kind === 'in') { const u = Math.min(1, ride.t / STOP); ride.dx = even(-far * (1 - u) ** 2); if (u >= 1 && !mix) { const { then } = ride; stopped = slide({ dx: 0 }); ride = null; then?.(); stopped = null; } return; }
  ride.dx = even(19 * ride.t ** 2); world.x += ride.dx - was; if (ride.t > 1 && ride.then) { const { then } = ride; ride.then = null; then(); }
}
/** Зверь идёт: в секунду — PAWS точек, следы остаются кругами. */
const PAWS = 34;
function leading(dt) {
  if (!lead) return; const to = lead.path[lead.i + 1]; if (!to) { if (mix || talk) return; const { then } = lead; then?.(); lead = null; return; }
  const dx = to[0] - lead.x, dy = to[1] - lead.y, l = Math.hypot(dx, dy), k = Math.min(1, PAWS * dt / (l || 1)); lead.x += dx * k; lead.y += dy * k; lead.z += (to[2] - lead.z) * k; if (Math.abs(dx - dy) > 1) lead.left = dx - dy < 0; const was = Math.floor(lead.gone / 11); lead.gone += l * k; if (Math.floor(lead.gone / 11) !== was) { snd.play('hoof', was); rings.push({ at: [lead.x, lead.y, lead.z], age: 0.35 }); } if (k >= 1) lead.i++;
}
function turnDial(d) { dial.m = (dial.m + d * 5 + 720) % 720; snd.play('tick'); }
function setDial() { const o = dial; dial = null; mode = 'play'; if (o.m === o.want) o.good(); else { snd.play('nope'); o.bad(); } }
/** Музыка и шум места — по тому, что в нём сейчас. */
function liven() { snd.alive(place().alive(st())); snd.rush(place().rush?.(st()) || 0); snd.choose(place().tracks?.(st()) || TRACKS[save.place]); snd.room({ ...aloud(), power: place().power?.(st()) }); }
function enter(at) {
  ride = null; stopped = null; ask = null; lead = null;
  world = createWorld(place(), st(), at || place().start); if (world.floor(world.x, world.y) === null || !world.unstick()) [world.x, world.y, world.z] = place().start; view = world.view(side()); part = calm() ? 1 : 0; shown = 0; waited = {}; rings = []; mix = null; source = null; first = true; cam.S = null; footer = 0;
  if (part < 1) snd.play('draw'); snd.place(save.place); liven(); snd.phones(save.on); colors(); keep(); $('live').textContent = `${TEXT.places[save.place].name}, ${TEXT.places[save.place].time}`;
  setTimeout(() => world?.view(save.on ? 'silent' : 'heard'), 60);   // второй мир готовим заранее, чтобы наушники переключались без заминки
  if (place().MOVER && !st().train) { const w = world; [side(), save.on ? 'silent' : 'heard'].forEach((m, i) => setTimeout(() => { if (world === w) w.mover(m); }, 300 + i * 400)); }   // и поезд тоже
}
function arrived() { if (save.place === 'room' && !st().awake) say(TEXT.room.wake); else place().enter?.(st(), g); }
function colors(pal = place().pal) { const [a, b] = pal, r = document.documentElement.style; r.setProperty('--dark', a); r.setProperty('--light', b); document.querySelector('meta[name=theme-color]').content = b; }

// ---------------------------------------------------------------- меню
/** Полный экран. Браузер даёт его только в ответ на нажатие, а касание считается нажатием, когда палец подняли. Кнопки геймпада он нажатием не считает — тогда звучит отказ. */
function fullscreen() { const go = () => toggleFull().then((ok) => { if (!ok) snd.play('nope'); }); if (inp.dev === 'touch') addEventListener('pointerup', go, { once: true }); else go(); }
const fullButton = () => (canFull() ? { on: isFull(), act: fullscreen } : null);
const bar = (v) => `${Math.round(v * 10)} / 10`, turn = (v, d) => { const n = Math.round(v * 10) + d; return (n > 10 ? 0 : n < 0 ? 10 : n) / 10; }, M = TEXT.menu;
function items() {
  if (menu.ask) return [{ text: M.no, act: () => { menu.ask = false; menu.at = 0; } }, { text: M.yes, act: restart }];
  if (menu.tapes) return tapeItems();
  if (menu.about) return [{ text: M.exit, act: leaveAbout }];
  if (menu.lang) return [...Object.entries(NAMES).map(([id, text]) => ({ text, act: () => { if (id === LANG) leaveLang(); else { if (world) keep(); setLang(id); } } })), { text: M.exit, act: leaveLang }];
  return [
    // с заставки первый пункт сразу начинает игру, а не возвращает на неподвижную заставку
    { text: menu0 === 'title' && !begun(save) ? M.begin : M.back, act: () => { menu = null; if (menu0 === 'title') begin(); else mode = menu0; } },
    (save.on || aloud().loud) && world && { text: M.track, value: TEXT.songs[snd.track], act: (d) => { snd.turn(d || 1); song = snd.track; } },
    { text: M.music, value: bar(save.set.music), act: (d) => { save.set.music = turn(save.set.music, d || 1); snd.volume(); } },
    { text: M.sfx, value: bar(save.set.sfx), act: (d) => { save.set.sfx = turn(save.set.sfx, d || 1); snd.volume(); } },
    { text: M.calm, value: save.set.calm ? M.yes : M.no, act: () => { save.set.calm = !save.set.calm; } },
    canFull() && { text: M.full, value: isFull() ? M.yes : M.no, once: true, act: fullscreen },
    { text: M.tapes, act: () => { menu.tapes = shelf().at(-1); menu.side = 0; menu.at = opened(save).includes(TRACKS[menu.tapes][0]) ? 1 : 0; } }, { text: M.card, act: () => openCard() }, { text: M.lang, value: NAMES[LANG], once: true, act: () => { menu.lang = true; menu.at = Object.keys(NAMES).indexOf(LANG); } }, { text: M.about, act: () => { menu.about = true; menu.at = 0; $('live').textContent = M.made.join(' '); } }, begun(save) && { text: M.again, act: () => { menu.ask = true; menu.at = 0; } },
  ].filter(Boolean);
}
// ---------------------------------------------------------------- музыка из игры
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), tapes = {}, Z = TEXT.tapes;
/** Места, до которых Юна уже дошла. */
const shelf = () => (save.done ? ORDER : ORDER.slice(0, ORDER.indexOf(save.place) + 1));
function tapeItems() {
  const all = shelf(), have = opened(save);
  return [
    { text: Z.place, value: TEXT.places[menu.tapes].name, act: (d) => { menu.tapes = all[(all.indexOf(menu.tapes) + (d || 1) + all.length) % all.length]; } },
    ...TRACKS[menu.tapes].map((id) => (have.includes(id) ? { text: TEXT.songs[id], play: snd.demoing?.id === id ? snd.demoing.part : -1, value: Z[tapes[id]?.state || 'get'], two: true, once: true, act: () => demo(snd.demoing?.id === id ? '' : id), more: () => tape(id) } : { text: Z.shut, value: Z.locked, once: true, act: () => snd.play('nope') })),
    { text: M.exit, act: leaveTapes },
  ];
}
/** Послушать песню прямо в меню. Доиграла — включается следующая открытая, а после последней тишина. */
function demo(id) { snd.start(); snd.demo(id); if (id) $('live').textContent = Z.now(TEXT.songs[id]); }
snd.onOver((id) => { const have = opened(save), next = have[have.indexOf(id) + 1] || '', where = (o) => ORDER.find((p) => TRACKS[p].includes(o)); if (next && menu?.tapes === where(id)) menu.tapes = where(next); demo(next); });
function leaveTapes() { demo(''); menu.tapes = ''; menu.at = Math.max(0, items().findIndex((i) => i.text === M.tapes)); }
function leaveLang() { menu.lang = false; menu.at = items().findIndex((i) => i.text === M.lang); }
function leaveAbout() { menu.about = false; menu.at = items().findIndex((i) => i.text === M.about); }
/** Собирает песню и отдаёт её файлом. Готовый файл держим один, последний: они тяжёлые. */
async function tape(id) {
  if (tapes[id]?.file) { give(id); return; } if (Object.values(tapes).some((o) => o.state === 'work')) return; for (const o of Object.values(tapes)) o.file = null; tapes[id] = { state: 'work', file: null }; $('live').textContent = Z.work;
  try { await new Promise((r) => setTimeout(r, 60)); const file = new File([await record(id)], Z.file(TEXT.songs[id]), { type: 'audio/wav' }); tapes[id] = { state: 'ready', file }; if (!APPLE) give(id); else $('live').textContent = Z.ready; } catch { tapes[id] = { state: 'fail', file: null }; }
}
/** На айфоне и айпаде файл отдаёт только окно «Поделиться», а оно открывается лишь сразу после касания: поэтому там нажимают второй раз. */
async function give(id) {
  const { file } = tapes[id]; if (APPLE && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); tapes[id].state = 'saved'; return; } catch (e) { if (e.name === 'AbortError') return; /* передумали; а если окно запрещено, скачиваем как обычно */ } }
  const a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); tapes[id].state = 'saved'; $('live').textContent = Z.saved;
}
let menu0 = 'title';
function pause() { if (mode === 'menu') return;   // второе меню поверх первого запомнило бы «вернуться в меню»
  menu0 = mode; mode = 'menu'; menu = { at: 0, ask: false, side: 0 }; inp.clear(); snd.play('ui'); }
/** Стереть всё, кроме настроек; done — игра пройдена, и это тоже запомним. */
function wipe(done) { news = null; ride = null; ask = null; lead = null; mix = null; menu = null; talk = null; source = null; hint = null; leaving = null; Object.assign(save, fresh(), { set: save.set, done }); snd.rush(0); store(save); }
function restart() { wipe(save.done); world = null; snd.phones(false); toTitle(); }
let cardWindow = null;
function openCard() {
  const box = $('card'); if (!cardWindow) {
    const about = (s) => TEXT.card.about(TEXT.places[s.place].name, TEXT.places[s.place].time), T = TEXT.places;
    cardWindow = createCardWindow({ game: 'UALLY', words: TEXT.card.window, locale: LANG, look: { cover: 'icons/cover.webp', size: TEXT.card.size, stripe: '#3b3a4a' }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 }, read: () => (begun(save) || save.done ? { text: JSON.stringify(save), lines: TEXT.card.lines(T[save.place].name, T[save.place].time), tag: save.place } : null), parse: readSave, about, write: (s) => { Object.assign(save, s); world = null; return store(save); } });
    const wrap = document.createElement('div'), h = document.createElement('h2'), b = document.createElement('button'); h.textContent = M.card; b.type = 'button'; b.textContent = M.exit; b.onclick = closeCard; wrap.append(h, cardWindow.root, b); box.append(wrap);
  }
  if (world) keep(); box.hidden = false; mode = 'card'; cardWindow.open(); box.querySelector('button:not([hidden]):not(:disabled)')?.focus();
}
function closeCard() { $('card').hidden = true; mode = 'menu'; canvas.focus(); if (!world && menu0 !== 'end' && begun(save)) { menu = null; talk = null; hint = null; mode = 'title'; titleAt = clock; colors(); } inp.clear(); }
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
  if (mode === 'card') { cardKey(k); return; } if (k === 'full') { if (canFull()) fullscreen(); return; } if (again && mode !== 'menu' && mode !== 'dial') return;
  if (mode === 'title') { if (k === 'menu') pause(); else if (!tilt) begin(); return; }
  if (mode === 'end') { if (k === 'menu') pause(); else if (!tilt) { if (roll.next()) toTitle(); else $('live').textContent = roll.said(); } return; }
  if (mode === 'menu') { const L = items(), n = L.length; if (k === 'up') menu.at = (menu.at + n - 1) % n; else if (k === 'down') menu.at = (menu.at + 1) % n; else if (k === 'left' || k === 'right') { if (L[menu.at].two) menu.side = k === 'right' ? 1 : 0; else if (L[menu.at].value && !L[menu.at].once) L[menu.at].act(k === 'left' ? -1 : 1); } else if (k === 'use') { if (L[menu.at].two && menu.side) L[menu.at].more(); else L[menu.at].act(); } else if (k === 'menu' || k === 'back') { if (menu.ask) menu.ask = false; else if (menu.tapes) leaveTapes(); else if (menu.about) leaveAbout(); else if (menu.lang) leaveLang(); else { menu = null; mode = menu0; } } snd.play('ui'); store(save); return; }
  if (mode === 'pad') { const c = pad.at % 3, r = Math.floor(pad.at / 3); if (k === 'digit') padKey(ui.keys.indexOf(digit)); else if (k === 'use') padKey(pad.at); else if (k === 'menu') padKey(11); else if (k === 'back') padKey(pad.code ? 9 : 11); else if (k === 'left' || k === 'right') pad.at = r * 3 + (c + (k === 'left' ? 2 : 1)) % 3; else if (k === 'up' || k === 'down') pad.at = ((r + (k === 'up' ? 3 : 1)) % 4) * 3 + c; return; }
  if (mode === 'dial') { if (k === 'left' || k === 'down') turnDial(-1); else if (k === 'right' || k === 'up') turnDial(1); else if (k === 'use' && !again) setDial(); else if (k === 'menu' || k === 'back') { dial = null; mode = 'play'; } return; }
  if (k === 'menu') { pause(); return; } if (part < 1) { if (k === 'use' && part > 0.12) part = 1; return; } if (leaving) return;
  if (ask && (k === 'left' || k === 'right' || k === 'up' || k === 'down')) { const n = ask.answers.length; ask.at = (ask.at + (k === 'left' || k === 'up' ? n - 1 : 1)) % n; snd.play('ui'); return; }
  if (k === 'phones') phones(); else if (k === 'use' || k === 'back') { if (talk) advance(); else if (k === 'use' && target && !mix) target.act(); }
}
snd.onTrack((id) => { song = id; }); inp.onFirst = () => snd.start(); inp.busy = (e) => mode === 'card' && !(e.code === 'Escape' || (['ArrowUp', 'ArrowDown'].includes(e.code) && e.target.tagName !== 'TEXTAREA'));
inp.onTap = (x, y) => { const [X, Y] = scr.at(x, y); if (ui.tap(X, Y)) return true; if (mode === 'title' || mode === 'end') { key({ k: 'use' }); return true; } if (mode === 'play' && part < 1) { key({ k: 'use' }); return true; } return mode !== 'play'; };

// ---------------------------------------------------------------- кадр
function update(dt) {
  clock += dt; for (const e of inp.take()) key(e); if (mode === 'pad' && pad?.wrong > 0 && (pad.wrong -= dt) <= 0) { const p = pad; p.code = ''; p.wrong = 0; if (!p.told) { p.told = true; pad = null; mode = 'play'; p.bad(); } } if (mode === 'end' && roll.tick(dt)) $('live').textContent = roll.said(); if (mode !== 'play' || !world) return;
  if (part < 1) { part = Math.min(1, part + dt / (first ? RISE : 1.4)); if (part < 1) return; } if (first) { first = false; arrived(); } shown += dt; rolling(dt); leading(dt);
  if (leaving) { leaving.t += dt / 1.1; if (leaving.t >= 1 || calm()) { const { to } = leaving; leaving = null; ride = null; if (to === 'end') finish(); else { save.place = to; save.at = null; enter(); } } return; }
  if (mix) { mix.t += dt / mix.slow; mix.r = mix.far * mix.t ** 1.5; if (mix.t >= 1) { const { then } = mix; mix = null; then?.(); } }
  talking(dt); voices(dt); for (const r of rings) r.age += dt / 1.3; rings = rings.filter((r) => r.age < 1); if ((blink -= dt) < 0) blink = 2 + Math.random() * 4;
  if (hint && (hint.t += dt) > 14 && hint.id !== 'off') heard(hint.id); announce(dt);
  const awake = save.place !== 'room' || st().awake, aboard = ride?.kind === 'out' || st().shut || st().sat; if (awake && !aboard && !ask) { world.walk(inp.mx, inp.my, dt, place().gate?.(st(), g)); if (world.moving && hint?.id === 'walk' && hint.t > 1.5) heard('walk'); if (world.moving && Math.floor(world.walked / PACE / 2) !== stepAt) { stepAt = Math.floor(world.walked / PACE / 2); snd.play('step', stepAt); if (save.on) rings.push({ at: [world.x, world.y, world.z], age: 0.5 }); } } world.settle(dt);
  target = null; if (talk || mix || aboard || lead || (hint?.id === 'phones' && !save.on && hint.t < 0.5)) return; let best = 1;
  for (const s of place().spots(st(), g)) { const d = Math.hypot(s.near[0] - world.x, s.near[1] - world.y) / s.r; if (d < best && (s.r > 50 || Math.abs(s.near[2] - world.z) < 12)) { best = d; target = s; } }
}
/** Камера: место целиком, если влезает, иначе следует за Юной. Окно реплики её не закрывает. */
const cam = { S: null, x: 0, y: 0 };
function camera(dt) {
  const { S } = world, px = world.x - world.y, feet = (world.x + world.y) / 2 - world.z, want = (size, from, room, me, pad) => (size + pad * 2 <= room ? from - (room - size) / 2 : Math.max(from - pad, Math.min(from + size + pad - room, me - room / 2)));
  const x = want(S.w, S.ox, scr.W, px, 14), y = Math.max(want(S.h, S.oy, scr.H, feet - 12, 18), feet - (scr.H - footer - 14)), k = cam.S ? 1 - Math.exp(-dt * 5) : 1; cam.S = S; cam.x += (x - cam.x) * k; cam.y += (y - cam.y) * k; scr.camX = Math.round(cam.x); scr.camY = Math.round(cam.y);
}
/** Фонтан: из чаши at поднимается столбик, и струи дугами падают в воду вокруг. */
const spray = (at) => ({ show, line, back }) => {
  const [X, Y] = scr.where(...at), D = near(...at) + 12, put = (x, y, v) => show(X + x, Y + y, D - y, v), tall = 13 + Math.round(Math.sin(clock * 5)); for (let y = 0; y < tall; y++) { put(-1, -y, back); put(1, -y, back); put(0, -y, (y + Math.floor(clock * 22)) % 4 ? line : back); }
  for (let j = 0; j < 10; j++) { const a = (j + 0.5) / 10 * Math.PI * 2, r = 17, far = 11 + Math.sin(a) * r / 2; let was = ''; for (let i = 0; i <= 40; i++) { const u = i / 40, x = Math.round(Math.cos(a) * r * u), y = Math.round(far * u * u - tall * (1 + 1.6 * u * (1 - u)) * (1 - u * u)), key = `${x},${y}`; if (key === was) continue; was = key; put(x, y + 1, back); put(x, y, (i + j * 3 + 400 - Math.floor(clock * 26) % 400) % 7 < 5 ? line : back); } }
};
/** Костёр: языки пламени и искры. */
const flame = (at) => ({ day, show, line, back }) => {
  if (day) glow(at[0], at[1], at[2] - 3, 30, 4, 1.1)({ day, show });
  const [X, Y] = scr.where(...at), D = near(...at) + 8, t = calm() ? 0 : clock, fire = new Set(), put = (x, y, v) => show(X + x, Y + y, D - y, v);
  for (const [cx, h, w, p] of [[-4.5, 10, 2.6, 1.3], [4.5, 12, 2.8, 4.1], [0, 21, 5.4, 0]]) { const tall = h + Math.sin(t * 9 + p) * 2 + Math.sin(t * 5.3 + p * 2); for (let y = 0; y < tall; y++) { const u = y / tall, half = w * Math.sin(Math.PI * Math.min(1, 0.2 + u * 0.8)) * (1.15 - u * 0.45), sway = Math.sin(t * 7 + y * 0.45 + p) * u * 2.4; for (let x = Math.round(cx + sway - half); x <= Math.round(cx + sway + half); x++) fire.add(`${x},${-y}`); } }
  for (const s of fire) { const [x, y] = s.split(',').map(Number); let edge = false; for (const [a, b] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) if (!fire.has(`${x + a},${y + b}`)) { edge = true; if (b < 1) put(x + a, y + b, back); } put(x, y, day && edge ? 0 : 1); } const tip = 7 + Math.sin(t * 8); for (let y = 0; y < tip; y++) { const half = 2.1 * Math.sin(Math.PI * ((y + 0.6) / (tip + 0.6)) ** 0.7), sway = Math.sin(t * 7 + y * 0.5) * y / 9; for (let x = -2; x <= 2; x++) if (Math.abs(x - sway) < half) put(x, -y - 2, 0); }
  for (let i = 0; i < 6; i++) { const u = (t * 0.5 + i / 6) % 1; put(Math.round(Math.sin(i * 2.4 + u * 5) * (3 + u * 7)), -16 - Math.round(u * 26), line); }
};
/** Сияние: вокруг ночь гуще, и от этого сам предмет светится. R — докуда, up — на сколько выше земли середина. */
const glow = (x, y, z, R = 27, up = 13, thick = 2.1) => ({ day, show }) => { const [X, Y] = scr.where(x, y, z); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j * 1.1) / R; if (d < 1 && DOTS[(((Y + j) & 3) << 2) | ((X + i) & 3)] < (1 - d) * thick) show(X + i, Y - up + j, near(x, y, z) + 2 * Math.max(0, j - up) + 1.5, 0); } };
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Олень: где он и что делает, решает место; пока он идёт, его ведёт lead. */
function beast() { const P = place(), o = P.beast?.(st(), { x: world.x, y: world.y, on: save.on }); if (!o) return []; const go = lead?.path[lead.i + 1], [x, y, z] = lead ? [lead.x, lead.y, lead.z] : o.at; return [glow(x, y, z), scr.person(P.drawBeast(go ? 'side' : o.pose, go ? 1 + Math.floor(lead.gone / 7) % 2 : 0), x, y, z, go ? lead.left : o.left, true)]; }
/** Ноты над проигрывателем: поднимаются и покачиваются. */
const NOTE = ['  ##', '  # ', '  # ', '### ', '### '], notes = (at) => ({ show, line, back }) => { const [X, Y] = scr.where(...at); for (let i = 0; i < 3; i++) { const t = (clock * 0.28 + i / 3) % 1, x = X - 2 + i * 5 - 5 + Math.round(Math.sin(t * 6 + i * 2) * 3), y = Y - 8 - Math.round(t * 24); if (t > 0.92) continue; NOTE.forEach((r, b) => [...r].forEach((c, a) => { if (c === '#') { show(x + a + 1, y + b, near(...at) + 30, back); show(x + a, y + b + 1, near(...at) + 30, back); } })); NOTE.forEach((r, b) => [...r].forEach((c, a) => { if (c === '#') show(x + a, y + b, near(...at) + 30, line); })); } };
const steam = (at) => ({ show, line }) => { const [X, Y] = scr.where(...at); for (let i = 0; i < 5; i++) { const t = (clock * 0.42 + i / 5) % 1; show(X - 1 + Math.round(Math.sin(t * 7 + i) * 2), Y - Math.round(t * 15), near(...at) + 14, line); } };
function draw(dt) {
  ui.hits = []; const ink = () => (scr.day ? 0 : 1);
  if (mode === 'title' || (menu && menu0 === 'title' && !world)) { roll.title(clock - titleAt, begun(save) ? TEXT.resume : TEXT.start, together(save), !!menu); if (!menu) ui.buttons({ touch: false, act: pause, full: fullButton() }); } else if (mode === 'end' || (menu && menu0 === 'end')) { roll.draw(!!menu); if (!menu) ui.buttons({ touch: false, act: pause, full: fullButton() }); } else if (world) {
    camera(dt); const awake = (save.place !== 'room' || st().awake) && !st().sat, L = [], w = world, phonesOn = save.st.room.phones ? (save.on ? 'on' : 'neck') : '';
    if (!save.on && part >= 1 && !mix) for (const p of place().steam?.(st()) || []) L.push(steam(p)); if (part >= 1 && !calm()) for (const p of place().spray?.(st()) || []) L.push(spray(p)); if (part >= 1 && !mix && !calm()) for (const p of place().notes?.(st()) || []) L.push(notes(p)); for (const r of rings) L.push(scr.ring(r.at[0], r.at[1], r.at[2], 4 + r.age * 30, r.age));
    if (part > 0.9 && !(leaving?.t > 0.15)) { for (const p of place().fire?.(st()) || []) L.push(flame(p)); L.push(...beast()); }
    if (awake && part > 0.9 && !(leaving?.t > 0.15)) L.push(scr.person(figure({ face: w.face, step: w.moving ? 1 + Math.floor(w.walked / PACE) % 4 : 0, phones: phonesOn, blink: blink < 0.13 }), w.x, w.y, w.z, w.left));
    const thing = awake && part > 0.9 && !leaving && w.face !== 'back' && place().held?.(st()); if (thing) L.push(scr.held(thing, w.x, w.y, w.z, w.left));
    scr.time = calm() ? 0 : clock + 1; scr.haze = leaving ? Math.max(0, 1 - leaving.t * 3) : part < 1 ? 0 : calm() ? 1 : Math.min(1, shown / 1.6); scr.world(view, leaving ? 1 - leaving.t : part, L, mix, slide()); footer = 0;
    if (mode === 'play') {
      const T = TEXT.places[save.place]; ui.clock(place().time?.(st()) || T.time, shown < 4.5 ? T.name : '', (save.on ? st().dead : !aloud().loud) ? '' : `♪ ${TEXT.songs[playing()]}`, save.on ? place().power?.(st()) : undefined); ui.buttons({ touch: touch(), use: !!(target || talk), phones: !!save.st.room.phones, on: save.on, act: (k) => inp.press(k), full: fullButton() }); if (inp.stick && !inp.stick.mouse) ui.stick(inp.stick);
      if (talk) { const [who, text] = talk.lines[talk.i]; footer = ui.talk({ who: TEXT.who[who], text, n: Math.floor(talk.n), voice: who !== 'juna' && !aloud().clear, full: talk.n >= text.length && !ask, touch: touch() }, () => { if (!ask || talk.n < text.length) inp.press('use'); }); if (ask && talk.n >= text.length) ui.choice(ask.answers.map((a) => a.text), ask.at, footer, touch(), answer); }
      else if (target && part >= 1 && !leaving) { const [X, Y] = scr.where(...target.at), K = inp.dev === 'pad' ? TEXT.pads[inp.brand] : TEXT.keys; ui.prompt(touch() ? '' : K.use, TEXT[save.place].do[target.id], X, Y, () => inp.press('use'), scr.H - ui.foot(touch()) - 6); }
      if (hint && !talk && !mix) ui.hint(named(TEXT.hints[hint.id][inp.dev], inp, TEXT)); else if (news?.on && !place().hush?.(st())) ui.hint(Z.news(TEXT.songs[news.id]));
    }
    if (dial) ui.dial(TEXT[save.place], dial.m, turnDial, setDial, () => { dial = null; mode = 'play'; });
    if (pad) ui.pad(TEXT.stairs.code, pad.code, touch() ? -1 : pad.at, pad.wrong > 0, padKey, () => padKey(11));
  }
  if (menu) { const L = items(), run = (i, more) => { menu.at = i; if (L[i].two) menu.side = more; if (more) L[i].more(); else L[i].act(1); snd.play('ui'); store(save); }; if (menu.ask) ui.list(M.again, [{ ...L[0] }, { ...L[1] }], menu.at, touch(), run, (x, y, w) => { const t = M.sure, W = width(t) + 12; scr.box(Math.round(scr.W / 2 - W / 2), y - 18, W, 15, ink(), ink()); scr.text(t, Math.round(scr.W / 2 - W / 2) + 6, y - 14, 1 - ink()); }); else if (menu.tapes) ui.list(Z.title, L, menu.at, touch(), run, (x, y, w, h) => { const n = opened(save).length, all = ORDER.flatMap((id) => TRACKS[id]).length, t = `${n} / ${all}`; scr.text(t, x + w - 12 - width(t), y + 12, ink()); ui.note(n < all ? Z.how : Z.full, y, h); }, menu.side); else if (menu.lang) ui.list(M.lang, L, menu.at, touch(), run); else if (menu.about) ui.page(M.about, M.made, L[0].text, touch(), () => run(0)); else ui.list(M.pause, L, menu.at, touch(), run, (x, y, w) => scr.art(figure({ phones: save.st.room.phones ? 'neck' : '' }), x + w - 18, y + 25, ink())); }
  scr.flush(world ? place().pal : mode === 'end' || (menu && menu0 === 'end') ? PLACES.home.pal : PLACES.room.pal);
}
/** Конец: сохранение начинается заново, но песни остаются открытыми, а название — целым. */
function finish() { wipe(true); save.met = true; store(save); mode = 'end'; world = null; roll.start(); snd.phones(false); snd.place('home', ''); snd.choose(PLACES.home.tracks({ record: 1 })); snd.room({ loud: true }); colors(PLACES.home.pal); $('live').textContent = roll.said(); }
function toTitle() { mode = 'title'; titleAt = clock; snd.room(); snd.place(''); colors(); }

let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; const me = world ? scr.where(world.x, world.y, world.z + 10).map((v) => v * scr.scale / scr.dpr) : [0, 0]; inp.poll(me); update(dt); if (mode !== 'card') draw(dt); alive = true;
}
addEventListener('resize', () => { if (scr.fit()) cam.S = null; }); document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); if (document.hidden && world && mode === 'play') keep(); }); addEventListener('pagehide', () => { if (world && mode !== 'title') keep(); });
onward(); colors(); requestAnimationFrame(frame);
// для проверок в браузере
window.ually = { save, roll, scr, ui, inp, snd, tapes, get menu() { return menu && { ...menu, items: items().map((i) => [i.text, i.value]) }; }, get world() { return world; }, get mode() { return mode; }, get talk() { return talk; }, get target() { return target; }, get part() { return part; }, get busy() { return !!(mix || leaving || ride || lead || part < 1); }, get ride() { return ride; }, get dial() { return dial; }, get ask() { return ask; }, get lead() { return lead; }, get news() { return news; }, press: (k) => inp.press(k), teleport(x, y, z) { Object.assign(world, { x, y, z }); } };
