// Главный цикл: меню, бригада, предыстория, игра, сеть, карта памяти.
// Игру считает один — хозяин комнаты или этот же экран, если играют рядом. Остальным приходит готовое состояние.
import { T } from '../texts.js';
import { createCardWindow } from '../../../card/window.js';
import { LOOKS, cast, person } from './actors.js';
import { CARDS, LAST, drawCredits, nextCard } from './credits.js';
import { CUES, LONG, drawCut } from './cut.js';
import { glow, lay, outline, paint, rgb, scene, shadows, shine, view } from './draw.js';
import { LINE, width, wrap } from './font.js';
import { aim, createInput } from './input.js';
import { PLACES, ground as groundAt, level } from './levels.js';
import { createNet } from './net.js';
import { flagsOf, fresh, load, readSave, store } from './saves.js';
import { above, after, begin, clockOf, crew, helpers, lineOf, momAt, offer, replace, sofaAt, spoken, step, task, tuned, words } from './sim.js';
import { SONGS, createSound, record } from './sound.js';
import { createTrailer } from './trailer.js';
import { DIM, GOLD, INK, PAPER, RUST, bright, bubble, disc, dusk, menu, middle, panel, rect, text, tuneBar } from './ui.js';

const $ = (id) => document.getElementById(id), canvas = $('game'), c2d = canvas.getContext('2d', { alpha: false }), DT = 1 / 60;
const save = load(), inp = createInput(canvas), snd = createSound(save.set); snd.state(0, save.hits);
let V = view(320, 240), scale = 2, image = null, safe = [0, 0, 0, 0];
let mode = 'menu', S = null, cut = 0, cueAt = 0, stack = [{ id: 'title', at: 0 }], hits = [], buttons = [], time = 0, toast = null, heard = 0, typed = '', dialing = false, busy = '', ready = null, wipe = 0;
const seats = new Map();        // устройство → номер игрока (на одном экране); по сети устройство одно
const count = new Map(), inputs = {}; let far = null, sentAt = 0, savedAt = 0, cam = null, rolled = 0; const walked = new Map();

// ---------------------------------------------------------------- экран
function resize() {
  const d = devicePixelRatio || 1, W = Math.round(innerWidth * d), H = Math.round(innerHeight * d), s = Math.max(1, Math.round(Math.min(W, H) / 255)); scale = s; V = view(Math.ceil(W / s), Math.ceil(H / s)); canvas.width = V.w; canvas.height = V.h; canvas.style.width = `${(V.w * s) / d}px`; canvas.style.height = `${(V.h * s) / d}px`; image = new ImageData(new Uint8ClampedArray(V.col.buffer), V.w, V.h); const p = getComputedStyle($('safe')); safe = ['Top', 'Right', 'Bottom', 'Left'].map((k) => Math.ceil(((parseFloat(p[`padding${k}`]) || 0) * d) / s)); if (safe[3] < 1 && document.documentElement.classList.contains('shelf')) safe[0] = Math.max(safe[0], Math.ceil((44 * d) / s)); cam = null;
}
const spotOf = (x, y) => { const d = devicePixelRatio || 1; return [(x * d) / scale, (y * d) / scale]; };

// ---------------------------------------------------------------- игра: кто играет и что нажато
const net = createNet({
  room() {
    dialing = false; if (net.isHost && far) { S = far.to; far = null; mode = 'play'; }   // хозяин ушёл — продолжаем с того, что видели
    if (mode === 'menu') { stack = [{ id: 'title', at: 0 }, { id: 'room', at: 0 }]; } if (S && net.isHost) crew(S, team());
  },
  msg(from, d) {
    if (!d || typeof d !== 'object') return; if (net.isHost) { if (Array.isArray(d.i)) { const [x, y, l, n] = d.i.map(Number); if ([x, y, l, n].every(Number.isFinite)) inputs[from] = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), l, n }; } if (d.skip && mode === 'cut') skip(); return; }
    if (typeof d.c === 'number') { if (mode !== 'cut') { mode = 'cut'; cueAt = CUES.filter((q) => q[0] < d.c).length; stack = []; snd.place(['easy']); } cut = Math.max(cut - 0.3, d.c); looks = Array.isArray(d.l) ? d.l : [0]; }
    if (d.s?.piano && PLACES.includes(d.s.place) && mode !== 'credits') { if (mode !== 'play' || S?.place !== d.s.place) enter(d.s, true); far = { from: far ? blend() : d.s, to: d.s, at: performance.now(), n: 0 }; }
  },
  lost() { say(T.hud.lost); }, close() { home(); say(T.net.closed); }, error(t) { dialing = false; say(t); if (stack.at(-1)?.id === 'room') stack.pop(); },
});
const online = () => !!net.room;
let looks = [0];
/** Бригада: люди и, если человек один, два помощника. */
function team() {
  const people = online() ? net.players.map((p) => ({ id: p.id, look: p.slot })) : [...new Set(seats.values())].map((id) => ({ id, look: id - 1 })), out = people.slice(0, 4), free = [0, 1, 2, 3].filter((l) => !out.some((p) => p.look === l)), n = helpers(out.length, save.set.bots); for (let i = 0; i < n; i++) out.push({ id: -1 - i, look: free[i], bot: 1 }); return out;
}
const mine = () => (online() ? [net.you] : [...new Set(seats.values())]);
function seat(dev) {
  if (seats.has(dev)) return; const lost = dev.startsWith('pad') && [...seats].find(([d]) => inp.devs.get(d)?.live === false); if (lost) { seats.delete(lost[0]); seats.set(dev, lost[1]); snd.play('ok'); return; }   // тот же геймпад вернулся под другим номером — он за своего героя
  const used = new Set(seats.values()), id = [1, 2, 3, 4].find((i) => !used.has(i)); if (!id) return; seats.set(dev, id); if (S && mode === 'play') crew(S, team()); snd.play('ok'); }
/** Кем управляет устройство. Пока человек один или игра по сети, это всегда он: можно начать пальцем и взять геймпад. Второго зовут на экране бригады. */
function whose(dev) { if (online()) return net.you; if (seats.has(dev)) return seats.get(dev); if (dev === 'arrows' && seats.has('wasd')) return seats.get('wasd'); if (dev === 'wasd' && seats.has('arrows')) return seats.get('arrows'); const ids = new Set(seats.values()); return ids.size === 1 ? [...ids][0] : 0; }
/** Чем человек играет прямо сейчас. */
const toolOf = (id) => (online() || new Set(seats.values()).size === 1 ? inp.last : [...seats].find((e) => e[1] === id)?.[0] || inp.last);
const unplugged = new Set();   // про какие отключённые геймпады уже сказали паузой
/** Состав поменяли посреди игры. */
function crewed() { for (const d of [...seats.keys()]) if (inp.devs.get(d)?.live === false && seats.size > 1) seats.delete(d); crew(S, team()); stack = []; inp.clear(); }
const SHAKE = { hit: [0.5, 140], crash: [0.8, 180], over: [1, 420], fall: [0.7, 260], slide: [0.35, 500], done: [0.3, 250] };
function shake(k) { const q = SHAKE[k]; if (q && save.set.rumble) for (const id of mine()) inp.rumble(toolOf(id), ...q); }
function gather() { const out = {}; for (const [id, d] of inp.devs) { const who = whose(id); if (!who) continue; const [x, y] = aim(d.x, d.y), o = (out[who] ||= { x: 0, y: 0, l: 0, n: count.get(who) || 0 }); if (Math.hypot(x, y) > Math.hypot(o.x, o.y)) { o.x = x; o.y = y; } if (d.lift) o.l = 1; } return out; }

/** Больше или меньше ботов. */
function bots(d) { const people = online() ? net.players.length : new Set(seats.values()).size; if (!people) return; save.set.bots = helpers(people, Math.max(0, helpers(people, save.set.bots) + d)); store(save); snd.play('ui'); }
const botLine = () => { const n = online() ? net.players.length : new Set(seats.values()).size; return `– ${helpers(Math.max(1, n), save.set.bots)} +`; };

// ---------------------------------------------------------------- переходы
const say = (s, t = 7) => { toast = { s, t }; $('live').textContent = s; };
function home() { net.leave(); far = null; S = null; mode = 'menu'; stack = [{ id: 'title', at: 0 }]; seats.clear(); cam = null; snd.pause(false); snd.place(['easy'], ''); snd.state(2, save.hits); }
function openCrew(dev) { seats.clear(); seat(dev); stack.push({ id: 'crew', at: 0 }); }
/** Начать: с предыстории, если это первый раз, или с сохранённого места. */
function start() {
  looks = team().filter((m) => !m.bot).map((m) => m.look); stack = []; cam = null; if (!save.place) { mode = 'cut'; cut = 0; cueAt = 0; snd.place(['easy']); snd.state(0, 0); } else enter(begin(save.place, team(), save));
}
const skip = () => { if (net.room && !net.isHost) { net.say({ skip: 1 }); return; } cut = LONG; };
function enter(s, guest = false) {
  S = s; mode = 'play'; stack = []; cam = null; wipe = save.set.calm ? 0 : 1; heard = s.n; walked.clear(); if (!guest) { far = null; s.seed = 1 + Math.floor(Math.random() * 2e9); s.clock = s.clock || save.clock || 0; if (save.at) save.at = null; keep(); } const L = level(s.place); snd.place(L.songs, L.air); say(T.places[s.place].name, 4.5);
}
function next() { const to = after(S.place); if (!to) { finish(); return; } const { hits: h, slides, flips, work } = S; save.place = to; save.f = {}; save.clock = 0; enter(begin(to, team(), { hits: h, slides, flips, work, lines: S.lines })); }
/** Довезли: титры. Дальше игра начинается с начала, а песни и настройки остаются. У гостя по сети своя игра не трогается. */
function finish() { const guest = !!far; mode = 'credits'; cut = 0; far = null; stack = []; wipe = save.set.calm ? 0 : 1; if (!save.songs.includes('hour')) save.songs.push('hour'); const { songs, lines, set } = save; Object.assign(save, guest ? {} : fresh(), { songs, lines, set, done: true }); store(save); snd.place(['hour']); snd.state(4, 0); }
/** Записать, где мы. Гость по сети хранит только свои песни. */
function keep() { if (S && !far && mode === 'play') { const { x, y, a } = S.piano; Object.assign(save, { place: S.place, at: { x, y, a: Math.atan2(Math.sin(a), Math.cos(a)) }, f: flagsOf(S.place, S.f), hits: S.hits, slides: S.slides, flips: S.flips, clock: S.clock, work: S.work.map(Math.round), lines: S.lines }); } store(save); }

/** Всё новое, что случилось: звуки, песни, сообщения. */
function events() {
  for (const e of S.ev) { if (e.n <= heard) continue; heard = e.n; if (e.k === 'song') { if (!save.songs.includes(e.id)) { save.songs.push(e.id); say(T.hud.song + T.songs[e.id], 8); snd.play('song'); } if (!far) keep(); } else if (e.k === 'say') { const m = S.men.find((o) => o.id === e.id); const len = m?.say ? words(m.say, save.set.rude).length : 0; if (len) snd.play('voice', { who: m.look, len, soft: /hush/i.test(m.say.k) ? 1 : 0 }); } else { snd.play(e.k, e); shake(e.k); } }
  const l = S.talk[0]; const key = l && `${l.key}${l.i}`; if (key && key !== events.last) { const q = lineOf(l), who = q.w === 'any' ? S.men.find((m) => m.id === l.who)?.look ?? 0 : q.w; snd.play('voice', { who, len: spoken(q, save.set.rude).length }); $('live').textContent = spoken(q, save.set.rude); } events.last = key;
  for (const m of S.men) { const w = walked.get(m.id) || 0; if (m.step - w > 13) { walked.set(m.id, m.step); if (w) snd.play('step'); } } const v = Math.hypot(S.piano.vx, S.piano.vy); if (v > 7 && time - rolled > 0.17) { rolled = time; snd.play('roll'); } snd.state(S.men.filter((m) => m.slot >= 0).length, S.hits);
}
const mix = (a, b, u) => a + (b - a) * u, turnTo = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
/** Гость видит плавное движение между двумя присланными состояниями. */
function blend() { const { from, to, at } = far, u = Math.min(1.25, (performance.now() - at) / 70), out = { ...to, piano: { ...to.piano, x: mix(from.piano.x, to.piano.x, u), y: mix(from.piano.y, to.piano.y, u), a: turnTo(from.piano.a, to.piano.a, u), z: mix(from.piano.z, to.piano.z, u), tip: Math.abs(to.piano.tip - from.piano.tip) > 1.2 ? to.piano.tip : mix(from.piano.tip, to.piano.tip, u) } }; const move = (list, old) => list.map((m) => { const o = old.find((q) => q.id === m.id); return o ? { ...m, x: mix(o.x, m.x, u), y: mix(o.y, m.y, u), a: turnTo(o.a, m.a, u), step: mix(o.step || 0, m.step || 0, u) } : m; }); out.men = move(to.men, from.men); out.items = move(to.items, from.items); out.npc = move(to.npc || [], from.npc || []); if (to.sofa && from.sofa) out.sofa = move([{ id: 0, ...to.sofa }], [{ id: 0, ...from.sofa }])[0]; if (to.mom && from.mom) out.mom = move([{ id: 0, ...to.mom }], [{ id: 0, ...from.mom }])[0]; return out; }
const HOME = ['lines', 'reply'], slim = (k, v) => (HOME.includes(k) ? undefined : typeof v === 'number' ? Math.round(v * 100) / 100 : v);   // HOME нужно только хозяину комнаты

// ---------------------------------------------------------------- меню
const bar = (v) => String(Math.round(v * 10));
const M = T.menu, go = (id) => () => { stack.push({ id, at: 0 }); if (id === 'music') busy = ''; };
const vol = (k, s) => ({ text: s, value: `– ${bar(save.set[k])} +`, turn: (d) => { save.set[k] = Math.round(Math.max(0, Math.min(1, save.set[k] + d * 0.1)) * 10) / 10; snd.volume(); store(save); } }), flip = (k, s) => ({ text: s, value: save.set[k] ? M.on : M.off, turn: () => { save.set[k] = !save.set[k]; store(save); }, act: () => { save.set[k] = !save.set[k]; store(save); } });
const back = { text: M.back, act: () => leave() }, codes = [...'ABCDEFGHJKMNPQRSTUVWXYZ23456789'];
const SCREENS = {
  title: () => ({ left: V.w > V.h, low: true, wide: 160, items: [save.place && { text: M.go, act: (d) => openCrew(d) }, !save.place && { text: M.play, act: (d) => openCrew(d) }, { text: M.net, act: go('net') }, save.place && { text: M.fresh, act: go('sure') }, { text: save.set.rude ? M.trailer : M.trailerRude, act: () => { snd.sleep(true); film.open(Math.max(save.set.music, save.set.sfx)); } }, { text: M.music, act: go('music') }, { text: M.set, act: go('set') }, { text: M.card, act: () => openCard() }, { text: M.about, act: go('about') }].filter(Boolean) }),
  sure: () => ({ notes: [M.sure], items: [{ text: M.yes, act: (d) => { Object.assign(save, fresh(), { songs: save.songs, lines: save.lines, set: save.set, done: save.done }); store(save); stack = [{ id: 'title', at: 0 }]; openCrew(d); } }, { text: M.no, act: () => leave() }] }),
  set: () => ({ title: M.set, items: [vol('music', M.tune), vol('sfx', M.sound), flip('rude', M.rude), flip('calm', M.calm), flip('rumble', M.rumble), { text: M.keys, act: go('help') }, back] }),
  help: () => ({ title: M.keys, notes: T.menu.help.map((s) => inp.named(s)), items: [back] }),
  about: () => ({ title: T.title.join(' '), notes: M.made, items: [back] }),
  music: () => ({ title: M.music, wide: 214, items: [...Object.keys(SONGS).map((id) => (save.songs.includes(id) || id === 'easy' ? { text: (snd.playing === id ? '♪ ' : '▶ ') + T.songs[id], act: () => { snd.start(); snd.demo(snd.playing === id ? '' : id); }, side: { text: busy === id ? M.busy : ready?.id === id ? '✓' : '↓', act: () => tape(id) } } : { text: M.locked, off: true })), back], notes: ready ? [M.again] : [] }),
  net: () => ({ title: M.net, notes: dialing ? [M.dial] : [], items: [{ text: M.make, act: () => { dialing = true; net.enter('', ''); } }, { text: M.enter, act: () => { typed = ''; stack.push({ id: 'code', at: 0 }); } }, back] }),
  room: () => ({ title: `${M.code}: ${net.room || ''}`, notes: [...net.players.map((p) => `${T.heroes[p.slot]}${p.id === net.you ? ' ✓' : ''}${p.away ? ' …' : ''}`), ...(net.isHost ? (net.players.length === 1 ? [M.alone] : []) : [M.wait])], items: [net.isHost && { text: M.start, act: start }, net.isHost && { text: M.bots, value: botLine(), turn: bots }, { text: M.leave, act: home }].filter(Boolean) }),
  pause: () => ({ title: M.pause, items: [{ text: M.resume, act: () => leave() }, !online() && { text: M.who, act: (d) => { if (seats.size === 1 && !seats.has(d)) { const id = [...seats.values()][0]; seats.clear(); seats.set(d, id); } stack.push({ id: 'crew', at: 0, mid: true }); } }, !far && { text: M.replace, act: () => { replace(S); stack = []; cam = null; } }, { text: M.music, act: go('music') }, { text: M.set, act: go('set') }, { text: M.quit, act: () => { keep(); home(); } }].filter(Boolean) }),
  end: () => { const best = S ? S.work.indexOf(Math.max(...S.work)) : 0; return { title: T.end.title, notes: [T.end.text, T.end.hits + S.hits, T.end.slides + S.slides, T.end.flips + S.flips, T.end.hard + T.heroes[best]], items: [{ text: T.end.ok, act: home }] }; },
};
function leave() { const t = stack.at(-1); if (!t) return; if (t.id === 'title' || t.id === 'end') return; if (t.id === 'room') { home(); return; } if (t.id === 'music') { snd.demo(''); ready = null; } stack.pop(); snd.play('ui'); }
/** Собрать песню файлом. На айфоне окно «Поделиться» открывается только сразу после касания, поэтому там нажимают дважды. */
async function tape(id) {
  if (busy) return; if (ready?.id === id) { const f = ready.file; ready = null; if (navigator.canShare?.({ files: [f] })) { navigator.share({ files: [f] }).catch(() => {}); } return; } busy = id; snd.demo('');
  try { const f = new File([await record(id)], `${T.songs[id]}.wav`, { type: 'audio/wav' }); if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) ready = { id, file: f }; else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); } } finally { busy = ''; }
}
let cardWindow = null;
function openCard() {
  const box = $('card'); if (!cardWindow) { cardWindow = createCardWindow({ game: 'ONEHOUR', look: { cover: 'icons/cover.webp', size: T.card.size, stripe: '#c69a4c' }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 }, read: () => (save.place || save.songs.length ? { text: JSON.stringify(save), lines: T.card.lines(T.places[save.place || 'yard'].name, tuned(save.hits)), tag: save.place || 'yard' } : null), parse: readSave, about: (s) => T.card.about(T.places[s.place || 'yard'].name), write: (s) => { Object.assign(save, s); return store(save); } }); const d = document.createElement('div'), h = document.createElement('h2'), b = document.createElement('button'); h.textContent = M.card; b.textContent = M.back; b.className = 'side'; b.onclick = closeCard; d.append(h, cardWindow.root, b); box.append(d); } cardWindow.open(); box.hidden = false; box.querySelector('button:not([hidden]):not(:disabled)')?.focus();
}
function closeCard() { $('card').hidden = true; inp.clear(); canvas.focus(); }
const carding = () => !$('card').hidden;
/** Карта памяти — обычные кнопки: с геймпада ходим по ним и нажимаем. Клавиатура ходит сама. */
function cardKey(k, dev) { if (k === 'back' || k === 'menu') { closeCard(); return; } if (!dev?.startsWith('pad')) return; const all = [...$('card').querySelectorAll('button, textarea')].filter((b) => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement); if (k === 'up' || k === 'down') all[(i + (k === 'down' ? 1 : all.length - (i < 0 ? 0 : 1))) % all.length]?.focus(); else if (k === 'use') document.activeElement?.click(); }

const film = createTrailer($('trailer'), () => { snd.sleep(document.hidden); inp.clear(); canvas.focus(); });

function press({ k, dev }) {
  if (film.on) { film.key(k); return; }
  if (carding()) { cardKey(k, dev); return; } const top = stack.at(-1);
  if (mode === 'cut') { if (k === 'menu' || k === 'back') skip(); return; } if (mode === 'credits' && !top) { if (k === 'use') cut = nextCard(cut); else if (k === 'menu' || k === 'back') cut = nextCard(1e-6) * CARDS; return; }
  if (!top) { const who = whose(dev); if (k === 'menu') { stack.push({ id: 'pause', at: 0 }); inp.clear(); snd.play('ui'); } else if (k === 'use') { if (who) count.set(who, (count.get(who) || 0) + 1); else if (!online()) seat(dev); } return; }
  if (top.id === 'crew') { if (k === 'back' && !seats.has(dev) && dev === 'wasd' && seats.has('arrows')) dev = 'arrows'; if (k === 'use') { if (seats.has(dev)) { snd.play('ok'); if (top.mid) crewed(); else start(); } else if (!top.mid && dev.startsWith('pad') && seats.size === 1 && seats.has('touch')) { seats.set(dev, seats.get('touch')); seats.delete('touch'); snd.play('ok'); } else seat(dev); } else if (top.mid && (k === 'menu' || (k === 'back' && (seats.size < 2 || !seats.has(dev))))) crewed(); else if (k === 'left' || k === 'right') bots(k === 'left' ? -1 : 1); else if (k === 'back' || k === 'menu') { seats.delete(dev); if (!seats.size || k === 'menu') leave(); } return; }
  if (top.id === 'code') { const n = codes.length + 2, col = grid().cols; if (k === 'back' || k === 'menu') { leave(); return; } if (k === 'left') top.at = (top.at + n - 1) % n; if (k === 'right') top.at = (top.at + 1) % n; if (k === 'up') top.at = Math.max(0, top.at - col); if (k === 'down') top.at = Math.min(n - 1, top.at + col); if (k === 'use') letter(top.at); snd.play('ui'); return; }
  const m = SCREENS[top.id](), n = m.items.length, it = m.items[top.at = Math.min(top.at, n - 1)]; if (k === 'up') { top.at = (top.at + n - 1) % n; snd.play('ui'); } if (k === 'down') { top.at = (top.at + 1) % n; snd.play('ui'); } if (k === 'left' || k === 'right') { if (it.turn) { it.turn(k === 'left' ? -1 : 1); snd.play('ui'); } else if (it.side) top.side = k === 'right' ? 1 : 0; }
  if (k === 'use' && !it.off) { snd.play('ok'); if (top.side && it.side) it.side.act(); else if (it.act) it.act(dev); else it.turn?.(1); } if (k === 'back' || k === 'menu') leave();
}
function letter(i) { if (i === codes.length) typed = typed.slice(0, -1); else if (i === codes.length + 1) leave(); else if (typed.length < 5) { typed += codes[i]; if (typed.length === 5) { dialing = true; stack.pop(); net.enter('', typed); } } }
inp.onType = (e) => { if (stack.at(-1)?.id !== 'code' || e.key.length !== 1 && e.key !== 'Backspace') return false; const c = e.key.toUpperCase(); if (e.key === 'Backspace') { letter(codes.length); return true; } if (codes.includes(c)) { letter(codes.indexOf(c)); return true; } return false; };
inp.busy = () => carding(); inp.onFirst = () => { if (!film.on) snd.start(); };
inp.onTap = (cx, cy, kind) => {
  const [x, y] = spotOf(cx, cy), dev = kind === 'mouse' ? 'wasd' : 'touch'; for (const b of buttons) if ((x - b.x) ** 2 + (y - b.y) ** 2 < (b.r + 5) ** 2) { if (b.k === 'lift') return 'lift'; inp.press(b.k, dev); return true; }
  const top = stack.at(-1), hit = hits.find((h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h); if (hit) { if (hit.k) { inp.press(hit.k, hit.dev || dev); return true; } if (top.id === 'code') { letter(hit.i); snd.play('ui'); return true; } top.at = hit.i; top.side = hit.side; const it = SCREENS[top.id]().items[hit.i]; if (it.turn && !it.act) { it.turn(x < hit.x + hit.w - 22 ? -1 : 1); snd.play('ui'); } else inp.press('use', dev); return true; }
  if (mode === 'credits' && !top) { inp.press('use', dev); return true; } return !!top;
};

// ---------------------------------------------------------------- рисование
const grid = () => { const cols = V.w > V.h ? 11 : 7; return { cols, w: 24, h: 18 }; };
function drawCode(at) {
  const { cols, w, h } = grid(), rows = Math.ceil((codes.length + 2) / cols) + 1, W = cols * w + 14, H = rows * h + 48, x = (V.w - W) >> 1, y = Math.max(3, (V.h - H) >> 1); panel(V, x, y, W, H); middle(V, M.code, y + 9, RUST); for (let i = 0; i < 5; i++) { const q = (V.w >> 1) - 50 + i * 20; rect(V, q, y + 36, 16, 2, INK); if (typed[i]) text(V, typed[i], q + 3, y + 21, INK, 2); } hits = [];
  codes.forEach((c, i) => { const q = x + 7 + (i % cols) * w, r = y + 45 + Math.floor(i / cols) * h, on = i === at; if (on) rect(V, q + 1, r - 4, w - 2, h - 2, INK); text(V, c, q + 9, r, on ? PAPER : INK); hits.push({ x: q, y: r - 5, w, h, i }); }); let q = x + 9; for (const [n, s] of [[0, M.erase], [1, M.back]]) { const i = codes.length + n, on = i === at, r = y + 45 + (rows - 1) * h - 4, l = width(s) + 10; rect(V, q, r - 4, l, h - 2, on ? INK : rgb('#d2c6ad')); text(V, s, q + 5, r, on ? PAPER : INK); hits.push({ x: q, y: r - 5, w: l, h, i }); q += l + 6; }
}
function drawCrew() {
  const who0 = [...seats.values()], open = [1, 2, 3, 4].filter((q) => !who0.includes(q));
  const cols = V.w > 330 ? 4 : 2, cw = Math.min(100, Math.floor((V.w - 16) / cols)), ch = 66, rows = 4 / cols, W = cols * cw + 10, notes = [inp.last === 'touch' ? M.phones : inp.named(M.join), who0.length > 1 && inp.last !== 'touch' && inp.named(M.out)].filter(Boolean).flatMap((q) => wrap(q, W - 20)), H = 28 + rows * ch + notes.length * LINE + 58, x = (V.w - W) >> 1, y = Math.max(3, (V.h - H) >> 1), nb = who0.length ? helpers(new Set(seats.values()).size, save.set.bots) : 0, who = [...seats.entries()]; panel(V, x, y, W, H); middle(V, M.crew, y + 9, RUST); hits = [];
  for (let i = 0; i < 4; i++) { const q = x + 5 + (i % cols) * cw, r = y + 24 + Math.floor(i / cols) * ch, s = who.find((e) => e[1] === i + 1), bot = !s && open.indexOf(i + 1) < nb; panel(V, q + 2, r, cw - 4, ch - 4, s ? rgb(LOOKS[i].tone) : rgb('#d2c6ad')); const K = { w: cw - 6, y: r + 40 }, name = T.heroes[i], sub = s ? T.dev[s[0].startsWith('pad') ? 'pad' : s[0]] : bot ? T.hud.helper : M.empty; if (s || bot) faces.push([i, q + cw / 2, r + 36]); middle(V, name, K.y, INK, 1, q + cw / 2); middle(V, width(sub) > K.w ? '…' : sub, K.y + 9, s ? INK : DIM, 1, q + cw / 2); }
  let r = y + 28 + rows * ch; for (const l of notes) { middle(V, l, r, INK); r += LINE; } r += 3; if (seats.size) { const q = `${M.bots}  ${botLine()}`, l = width(q), a = (V.w - l) >> 1; text(V, q, a, r, RUST); hits.push({ x: a + l - 32, y: r - 6, w: 16, h: 18, k: 'left' }, { x: a + l - 14, y: r - 6, w: 26, h: 18, k: 'right' }); } r += 14; const label = seats.size ? (stack.at(-1).mid ? M.resume : M.start) : inp.names().use, l = width(label) + 40, bx = (V.w - l) >> 1; rect(V, bx, r, l, 17, INK); middle(V, label, r + 5, PAPER); hits.push({ x: bx - 6, y: r - 4, w: l + 12, h: 26, k: 'use', dev: who[0]?.[0] });
}
const faces = [];
function drawFaces() { faces.forEach(([look, x, y], i) => { const X = x + V.ox, Y = y + V.oy, z = 3000, px = Y + z + X / 2, py = Y + z - X / 2; const P = person(look, px, py, z, 0.785, { still: true, blink: (time + i) % 3 < 0.1 }, 1); paint(V, P, 200 + i); outline(V, P, 200 + i); }); faces.length = 0; }

/** Сцена с камерой. at — куда смотрим, в точках мира. */
function stage(s, X, Y, opts) { lay(V, scene(s.place), Math.round(X - V.w / 2), Math.round(Y - V.h / 2)); const C = cast(s, time, opts); if (s.wet) shine(V, s.wet, time); shadows(V, C.flatMap((c) => c.solid)); for (const c of C) paint(V, c.parts, c.id); for (const c of C) outline(V, c.parts, c.id); const L = level(s.place); if (L.light) glow(V, s.ring?.off <= 0 && !save.set.calm ? L.light.map((v, i) => v + Math.sin(time * 2.6 + i * 2.1) * 0.1) : L.light); }
let show = null;
function drawTitle() { show ||= begin('yard', []); const k = V.w > V.h, sway = save.set.calm ? 0 : Math.sin(time * 0.15) * 14; stage(show, k ? -205 + sway : -140 + sway, k ? 165 : 215, {}); }

const headOf = (m) => { const L = level(S.place); const z = groundAt(L, m.x, m.y) + (m.kind === 'sofa' && S.sofa?.go ? above(S, m.x, m.y) : 0); return [m.x - m.y - V.ox, (m.x + m.y) / 2 - z - 31 - V.oy]; };
function drawPlay(s) {
  const p = s.piano, me = s.men.filter((m) => mine().includes(m.id)), tall = V.w < 300; let X = p.x - p.y, Y = (p.x + p.y) / 2 - p.z; if (me.length) { const L = level(s.place), k = tall ? 0.55 : 0.4, a = me.map((m) => [m.x - m.y, (m.x + m.y) / 2 - groundAt(L, m.x, m.y)]), mx = a.reduce((q, v) => q + v[0], 0) / a.length, my = a.reduce((q, v) => q + v[1], 0) / a.length; X = mix(X, mx, k); Y = mix(Y, my, k); } Y -= 8;
  if (!cam) cam = [X, Y]; else { const u = 0.08; cam[0] = mix(cam[0], X, u); cam[1] = mix(cam[1], Y, u); } const shake = !save.set.calm && s.bang > 0.4 ? Math.round(Math.sin(time * 90) * 1.6) : 0; stage(s, cam[0] + shake, cam[1]);
  const top = safe[0] + 4, left = safe[3] + 5, right = V.w - safe[1] - 5, taken = [], touch = inp.last === 'touch' && me.length > 0;
  // метки игроков и подсказки, что сделает кнопка
  const tags = [], many = s.men.filter((m) => !m.bot).length > 1; for (const m of s.men) { const [x, y] = headOf(m), own = me.includes(m); if (many && !m.bot && !m.say) for (let i = 0; i < 3; i++) rect(V, x - 3 + i, y - 1 + i, 7 - i * 2, 1, rgb(LOOKS[m.look].tone)); if (!own || stack.length) continue; const o = offer(s, m); if (!o || o.k === 'drop' && s.t > 60) continue; const dev = toolOf(m.id); if (dev !== 'touch' && !m.say && o.k !== 'drop') { const q = `${inp.names(dev).use} ${T.do[o.k]}`, w = width(q) + 8; let Y = y - 14; for (const t of tags) if (Math.abs(t[0] - x) < (t[2] + w) / 2 && Math.abs(t[1] - Y) < 14) Y = t[1] + 14; tags.push([x, Y, w]); panel(V, x - w / 2, Y, w, 13, PAPER); text(V, q, x - w / 2 + 4, Y + 3, INK); } }
  // облачка: сначала общий разговор, потом кто что бормочет
  const todo = wrap(inp.named(T.task[task(s)]), V.w - 24), keepTop = top + 16 + todo.length * LINE + (level(s.place).quiet ? 14 : 0), l = s.talk[0]; if (l) { const q = lineOf(l), L = level(s.place), man = q.w === 'any' ? s.men.find((m) => m.id === l.who) || s.men[0] : null; if (man) taken.push(bubble(V, spoken(q, save.set.rude), ...headOf(man), { who: T.heroes[man.look], tone: rgb(LOOKS[man.look].tone), keep: keepTop, taken })); else { const who = q.w === 'guest' ? s.npc.find((n) => n.id.startsWith('guest')) : s.npc.find((n) => n.id === q.w), pair = q.w === 'sofa1' ? 4 : q.w === 'sofa2' ? 0 : -1; const at = who ? headOf(who) : s.sofa && pair >= 0 ? headOf(sofaAt(s.sofa)[pair]) : q.w === 'kid' && L.nan ? [L.nan.door[0] - V.ox, L.nan.door[0] / 2 - 50 - 34 - V.oy] : q.w === 'gran' && L.gran ? [L.gran[0] - L.gran[1] - V.ox, (L.gran[0] + L.gran[1]) / 2 - 28 - V.oy] : q.w === 'near' ? [132 - 9 - V.ox, 70 - 132 - V.oy] : q.w === 'mom' && s.mom ? headOf(momAt(s.mom)[1]) : [V.w / 2, keepTop]; taken.push(bubble(V, spoken(q, save.set.rude), ...at, { who: T.who[q.w], keep: keepTop, max: 150, taken })); } }
  for (const m of s.men) { const q = m.say && m.id !== l?.who && words(m.say, save.set.rude); if (q) taken.push(bubble(V, q, ...headOf(m), { think: true, max: 112, keep: keepTop, taken })); }
  // часы, место, строй рояля, что делать
  const c = clockOf(s), clock = `${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`; panel(V, left, top, width(clock) + 9, 13, INK, INK); text(V, clock, left + 5, top + 3, GOLD); if (V.w > 330) bright(V, T.places[s.place].name, left + width(clock) + 14, top + 3);
  const mx = touch ? right - 24 : right; tuneBar(V, mx - 51, top + 1, tuned(s.hits) / 100); if (V.w > 330) bright(V, T.hud.tune, mx - 55 - width(T.hud.tune), top + 3); todo.forEach((q, i) => bright(V, q, (V.w - width(q)) / 2, top + 16 + i * LINE, PAPER));
  if (level(s.place).quiet) { const w = 70, l = width(T.hud.noise), x = Math.round((V.w - w - l - 6) / 2), y = top + 17 + todo.length * LINE, n = Math.min(1, s.noise || 0); bright(V, T.hud.noise, x, y + 1); rect(V, x + l + 5, y - 1, w + 2, 11, PAPER); rect(V, x + l + 6, y, w, 9, INK); rect(V, x + l + 8, y + 2, (w - 4) * n, 5, n > 0.7 ? RUST : n > 0.4 ? GOLD : rgb('#7fae9a')); }
  if (snd.song && save.set.music > 0 && !toast) { const q = `♪ ${T.songs[snd.song]}`; bright(V, q, left, V.h - safe[2] - 12, rgb('#cfc4ae')); }
  buttons = []; if (touch && !stack.length) { const o = offer(s, me[0]), by = V.h - safe[2] - 34, bx = right - 26; disc(V, bx, by, 23, o ? PAPER : rgb('#8f8a8c')); const w = wrap(o ? T.do[o.k] : '…', 40); w.forEach((q, i) => middle(V, q, by - 3 - (w.length - 1) * 5 + i * 10, INK, 1, bx)); buttons.push({ x: bx, y: by, r: 23, k: 'use' }); if (me[0].slot >= 0) { const lx = bx - 50, ly = by + 6, on = inp.devs.get('touch').lift; disc(V, lx, ly, 18, on ? GOLD : PAPER); text(V, '↑', lx - 4, ly - 6, INK, 2); buttons.push({ x: lx, y: ly, r: 18, k: 'lift' }); } disc(V, right - 9, top + 8, 9, PAPER); text(V, '☰', right - 11, top + 5, INK); buttons.push({ x: right - 9, y: top + 8, r: 9, k: 'menu' }); }
  if (inp.stick && touch) { const [a, b] = spotOf(inp.stick.x, inp.stick.y), [q, r] = spotOf(inp.stick.cx, inp.stick.cy), d = Math.hypot(q - a, r - b) || 1, k = Math.min(1, 16 / d); for (let i = 0; i < 40; i++) { const u = (i / 40) * 6.283; rect(V, a + Math.cos(u) * 20, b + Math.sin(u) * 20, 1, 1, PAPER); } disc(V, a + (q - a) * k, b + (r - b) * k, 7, PAPER); }
}
/** Место открывается полосами. */
function curtain() { if (wipe <= 0) return; const n = 12, h = V.h / n; for (let i = 0; i < n; i++) { const u = Math.max(0, Math.min(1, wipe * 1.6 - i * 0.05)); rect(V, i % 2 ? V.w * (1 - u) : 0, Math.floor(i * h), Math.ceil(V.w * u), Math.ceil(h) + 1, rgb('#2c2a3a')); } }

function draw() {
  hits = []; buttons = []; const top = stack.at(-1); if (mode === 'cut') { const can = drawCut(V, cut, looks, save.set.calm, save.set.rude); if (can) { const q = inp.last === 'touch' ? T.intro.skip.replace('{menu}', '▶') : inp.named(T.intro.skip); bright(V, q, V.w - width(q) - 6 - safe[1], V.h - 12 - safe[2]); hits.push({ x: V.w - width(q) - 20, y: V.h - 34, w: 300, h: 60, k: 'menu' }); } } else if (mode === 'play') drawPlay(far ? blend() : S); else if (mode === 'credits') drawCredits(V, cut, save.set.calm); else drawTitle();
  if (top) { buttons = []; hits = []; if (mode !== 'menu' || top.id !== 'title') dusk(V); if (top.id === 'crew') drawCrew(); else if (top.id === 'code') drawCode(top.at); else { const m = SCREENS[top.id](); top.at = Math.min(top.at, m.items.length - 1); if (top.id === 'title') logoAt(m); hits = menu(V, m, top.at, top.side); } if (faces.length) drawFaces(); }
  if (toast) { const L = wrap(toast.s, V.w - 40), w = Math.max(...L.map(width)) + 14, y = V.h - safe[2] - 14 - L.length * LINE - (buttons.length && V.w < 330 ? 58 : 0); panel(V, (V.w - w) / 2, y, w, L.length * LINE + 7, INK, INK); L.forEach((s, i) => middle(V, s, y + 5 + i * LINE, GOLD)); }
  curtain(); c2d.putImageData(image, 0, 0);
}
function logoAt(m) { const k = 3, left = V.w > V.h, x = left ? Math.min(14, V.w * 0.04) + safe[3] : 0, y = safe[0] + (left ? 10 : 22); T.title.forEach((s, i) => { const q = left ? x + 2 : (V.w - width(s) * k) / 2, Y = y + i * 31; for (const [a, b] of [[2, 2], [-1, 0], [1, 0], [0, -1], [0, 1]]) text(V, s, q + a, Y + b, INK, k); text(V, s, q, Y, i ? GOLD : PAPER, k); }); }

// ---------------------------------------------------------------- цикл
let was = 0, spare = 0;
function frame(ms) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (ms - was) / 1000 || 0); was = ms; time += dt; inp.poll(); for (const q of inp.take()) press(q); if (film.on) return; if (toast && (toast.t -= dt) < 0) toast = null; wipe = Math.max(0, wipe - dt * 1.5); const paused = stack.length && !online();
  if (mode === 'cut') { cut += dt; while (cueAt < CUES.length && CUES[cueAt][0] < cut) { if (cut - CUES[cueAt][0] < 0.5) snd.play(CUES[cueAt][1], CUES[cueAt][2]); cueAt++; } snd.state(cut > 6.5 ? 1 : 0, 0); if (!net.room || net.isHost) { if (online() && ms - sentAt > 200) { sentAt = ms; net.say({ c: cut, l: looks }); } if (cut >= LONG) enter(begin('yard', team(), { hits: 0, lines: save.lines })); } }
  else if (mode === 'play') {
    const my = stack.length ? {} : gather(); if (far) { if (ms - sentAt > 33) { sentAt = ms; const q = my[net.you] || { x: 0, y: 0, l: 0, n: count.get(net.you) || 0 }; net.say({ i: [slim('', q.x), slim('', q.y), q.l, q.n] }); } S = far.to; events(); if (S.end > 1.4 && !after(S.place)) finish(); }
    else if (!paused) {
      for (const id of mine()) inputs[id] = my[id] || { x: 0, y: 0, l: 0, n: count.get(id) || 0 }; spare = Math.min(0.1, spare + dt); while (spare >= DT) { step(S, inputs, DT); spare -= DT; } events(); if (S.end > 1.4 && !stack.some((q) => q.id === 'end')) { if (online()) net.say({ s: JSON.parse(JSON.stringify(S, slim)) }); next(); }
      if (online() && ms - sentAt > 66) { sentAt = ms; net.say({ s: JSON.parse(JSON.stringify(S, slim)) }); } if (ms - savedAt > 3000) { savedAt = ms; keep(); }
    }
    for (const [d] of seats) { const off = inp.devs.get(d)?.live === false; if (off && !unplugged.has(d) && !stack.length && !online()) { stack.push({ id: 'pause', at: 0 }); say(T.hud.unplugged); } if (off) unplugged.add(d); else unplugged.delete(d); }
  }
  else if (mode === 'credits' && !stack.length) { cut += dt; if (cut > LAST) stack = [{ id: 'end', at: 0 }]; }
  snd.pause(mode === 'play' && (!!paused || !!S?.mute)); snd.tick(); draw();
}
snd.onOver((id) => { const open = Object.keys(SONGS).filter((k) => k === 'easy' || save.songs.includes(k)); if (stack.at(-1)?.id === 'music') snd.demo(open[(open.indexOf(id) + 1) % open.length]); });
addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden || film.on); if (document.hidden) { film.away(); if (mode === 'play') keep(); inp.clear(); if (mode === 'play' && !stack.length && !online()) stack.push({ id: 'pause', at: 0 }); } }); addEventListener('pagehide', () => { if (mode === 'play') keep(); });
try { resize(); snd.place(['easy']); snd.state(2, save.hits); const b = net.back(); if (b) { dialing = true; net.enter(b.name || '', b.room, b.key); } requestAnimationFrame(frame); } catch (e) { $('fail').textContent = T.fail; $('fail').hidden = false; throw e; }
/** Ручка для проверок в браузере. Игроку она не мешает. */
window.onehour = { get mode() { return mode; }, get S() { return S; }, get stack() { return stack; }, get net() { return net; }, get save() { return save; }, get view() { return V; }, get scale() { return scale; }, get cut() { return cut; }, set cut(v) { cut = v; }, finish, press: (k, d) => inp.press(k, d), seats, sound: snd };
