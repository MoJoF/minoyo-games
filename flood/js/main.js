// «Потоп»: меню, главный цикл, игра по сети и карта памяти. Правила — game.js, картинка — render.js, слова — ../texts.js.
//
// По сети каждый браузер считает только своего человечка, а хозяин комнаты ещё и воду. Сообщения:
//   { k: 'go', seed }                                  хозяин: начинаем забег
//   { k: 's', seed, p, c, w, over }                    оба, 20 раз в секунду: свой человечек, монеты; хозяин — вода и конец
import { TEXT } from '../texts.js';
import { createCardWindow } from '../../card/window.js';
import { COATS, createRenderer } from './render.js';
import { newRun, score, step } from './game.js';
import { createInput } from './input.js';
import { createNet } from './net.js';
import { load, readSave, store } from './saves.js';
import { createSound } from './sound.js';

const TICK = 1 / 120, SEND = 0.05;
const $ = (id) => document.getElementById(id);
const canvas = $('game'), box = $('menu'), pauseBtn = $('pause'), hud = $('hud'), note = $('note'), touch = $('touch');
const save = load(), view = createRenderer(canvas), inp = createInput(touch), snd = createSound(save.set);

let screen = 'title', mode = 'solo', run = null, inputs = [], camera = NaN, me = 0;
let last = 0, rest = 0, sendIn = 0, noteTill = 0, mateHere = true, result = null, back = title, cardWindow = null, trouble = '';

const el = (tag, text, onclick) => {
  const e = document.createElement(tag); e.textContent = text;
  if (tag === 'button') { e.type = 'button'; e.onclick = () => { snd.start(); snd.play('ui'); onclick(); }; }
  return e;
};
function panel(heading, ...rows) {
  const wrap = document.createElement('div'); wrap.append(el('h1', heading), ...rows.filter(Boolean)); box.replaceChildren(wrap); box.hidden = false;
  wrap.querySelector('button')?.focus(); $('live').textContent = heading;
}
const say = (text, seconds = 4) => { note.textContent = text; noteTill = performance.now() + seconds * 1000; };

// ---------------------------------------------------------------- экраны
function title() {
  screen = 'title'; run = null; net.leave();
  panel(TEXT.name, el('p', TEXT.menu.about), el('button', TEXT.menu.solo, () => begin('solo')), el('button', TEXT.menu.duo, () => begin('duo')),
    el('button', TEXT.menu.net, netScreen), el('button', TEXT.menu.settings, () => settings(title)), el('button', TEXT.menu.card, () => card(title)),
    el('p', TEXT.menu.record(save.best, save.duo)));
}
function begin(kind, seed = Math.floor(Math.random() * 2 ** 31)) {
  mode = kind; run = newRun(seed, kind === 'solo' ? 1 : 2); camera = NaN; rest = 0; inputs = [];
  if (kind !== 'net') me = 0;
  play();
  const how = inp.dev === 'pad' ? TEXT.hint.pad(TEXT.jumpButton[inp.brand]) : inp.dev === 'touch' ? TEXT.hint.touch : mode === 'duo' ? TEXT.hint.keysDuo : TEXT.hint.keys;
  say(mode === 'solo' ? how : `${how}. ${TEXT.hint.mate}`, 7);
}
function play() { screen = 'play'; box.hidden = true; inp.clear(); canvas.focus(); }
function pause(why) {
  screen = 'pause'; inp.clear();
  panel(TEXT.paused, why && el('p', why), mode === 'net' && el('p', TEXT.netGoes), el('button', TEXT.resume, play),
    el('button', TEXT.menu.settings, () => settings(() => pause(why))), el('button', TEXT.title, title));
}
function settings(from, focus = 0) {
  screen = 'settings'; back = from;
  const turn = (key, at) => () => { save.set[key] = (save.set[key] + 1) % 11; store(save); settings(from, at); };
  panel(TEXT.menu.settings, el('button', TEXT.sound(save.set.sound), turn('sound', 0)), el('button', TEXT.music(save.set.music), turn('music', 1)), el('button', TEXT.back, from));
  box.querySelectorAll('button')[focus].focus();
}
function card(from) {
  screen = 'card'; back = from;
  cardWindow ||= createCardWindow({
    game: 'FLOOD', look: { cover: 'icons/icon.svg', size: TEXT.card.size, stripe: COATS[0] }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 },
    read: () => (save.runs ? { text: JSON.stringify(save), lines: TEXT.card.lines(save.best, save.duo), tag: 'save' } : null),
    parse: readSave, about: (s) => TEXT.card.about(Math.max(s.best, s.duo)), write: (s) => { Object.assign(save.set, s.set); Object.assign(save, s, { set: save.set }); return store(save); },
  });
  panel(TEXT.menu.card, cardWindow.root, el('button', TEXT.back, from)); cardWindow.open();
}
function over() {
  screen = 'over';
  const got = score(run.top, run.coins.size), key = mode === 'solo' ? 'best' : 'duo', record = got.meters > save[key];
  if (record) save[key] = got.meters;
  save.coins += got.coins; save.runs++; store(save); snd.play('over');
  result = { record, got }; overScreen();
}
function overScreen() {
  screen = 'over';
  const { record, got } = result;
  // напарник ушёл — новый забег начинать не с кем, возвращаемся в комнату
  const again = mode !== 'net' ? el('button', TEXT.again, () => begin(mode)) : !net.isHost ? el('p', TEXT.over.wait)
    : mateHere ? el('button', TEXT.again, startNet) : el('button', TEXT.net.toRoom, () => { run = null; lobby(); });
  panel(TEXT.over.head, record && el('p', TEXT.over.record), el('p', TEXT.over.result(got.meters, got.coins, got.score)), again, el('button', TEXT.title, title));
}

// ---------------------------------------------------------------- сеть
const net = createNet({
  room(oldHost, returned) {
    me = net.players.find((p) => p.id === net.you)?.slot ?? 0;
    const mate = net.players.find((p) => p.id !== net.you && !p.away);
    if (run && mode === 'net') {
      if (!mate && mateHere) { say(TEXT.net.mateGone); run.players[1 - me].gone = true; }
      else if (mate && !mateHere) { say(TEXT.net.mateBack); if (net.isHost && !run.over) net.say({ k: 'go', seed: run.seed }); }
      else if (returned) say(TEXT.net.mateBack);
      mateHere = !!mate;
      if (screen === 'over') overScreen();
    } else lobby();
  },
  msg(from, d) {
    if (!d || typeof d !== 'object') return;
    if (d.k === 'go' && !net.isHost && Number.isInteger(d.seed) && run?.seed !== d.seed) { mateHere = true; begin('net', d.seed); }
    else if (d.k === 's' && run && mode === 'net' && d.seed === run.seed) hear(d);
  },
  lost: () => say(TEXT.net.lost, 18),
  close: () => { trouble = TEXT.net.closed; run = null; netScreen(); },
  error: (text) => { trouble = text; netScreen(); },
});
/** Пришло состояние напарника. Всё из сети проверяем: чужие числа не должны сломать забег. */
function hear({ p, c, w, over: ended }) {
  const mate = run.players[1 - me];
  if (p && [p.x, p.y, p.vx, p.vy].every(Number.isFinite)) {
    Object.assign(mate, { x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face < 0 ? -1 : 1, bubble: p.bubble === true, on: p.on ? 'net' : null, gone: false });
    run.top = Math.max(run.top, mate.bubble ? 0 : mate.y);
  }
  if (Array.isArray(c)) for (const id of c) if (Number.isInteger(id)) run.coins.add(id);
  if (net.isHost) return;
  if (Number.isFinite(w)) run.water = w;
  if (ended === true && !run.over) { run.over = true; over(); }
}
function tell() {
  const p = run.players[me];
  net.say({ k: 's', seed: run.seed, p: { x: p.x, y: p.y, vx: p.vx, vy: p.vy, face: p.face, bubble: p.bubble, on: !!p.on }, c: [...run.coins].slice(-20), ...(net.isHost ? { w: run.water, over: run.over } : {}) });
}
function startNet() { const seed = Math.floor(Math.random() * 2 ** 31); net.say({ k: 'go', seed }); mateHere = true; begin('net', seed); }
function netScreen() {
  screen = 'net'; back = title; net.leave();
  const code = document.createElement('input');
  Object.assign(code, { maxLength: 5, placeholder: TEXT.net.code, autocapitalize: 'characters', autocomplete: 'off', spellcheck: false });
  code.setAttribute('aria-label', TEXT.net.code);
  const join = () => { const c = code.value.trim().toUpperCase(); if (/^[A-Z0-9]{5}$/.test(c)) connect(c); else { trouble = TEXT.net.badCode; netScreen(); } };
  code.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); join(); } };
  panel(TEXT.net.head, trouble && el('p', trouble), el('button', TEXT.net.create, () => connect('')), code, el('button', TEXT.net.join, join), el('button', TEXT.back, title));
  trouble = '';
}
function connect(code) { screen = 'lobby'; panel(TEXT.net.head, el('p', TEXT.net.connecting), el('button', TEXT.back, netScreen)); net.enter('', code); }
function lobby() {
  screen = 'lobby'; back = netScreen;
  const two = net.players.filter((p) => !p.away).length > 1;
  panel(TEXT.net.room(net.room), el('p', !two ? TEXT.net.waiting : TEXT.net.ready),
    two && (net.isHost ? el('button', TEXT.net.start, startNet) : el('p', TEXT.net.wait)), el('button', TEXT.net.leave, netScreen));
}

// ---------------------------------------------------------------- кадр
function menuKey(k) {
  snd.start();
  if (screen === 'play') { if (k === 'menu') pause(); return; }
  if (k === 'menu' || k === 'back') { if (screen === 'pause') play(); else if (screen === 'over') title(); else if (screen !== 'title') back(); return; }
  const all = [...box.querySelectorAll('button, input, textarea')].filter((b) => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement);
  if (k === 'up' || k === 'down') { all[(i + (k === 'down' ? 1 : all.length - 1) + all.length) % all.length]?.focus(); snd.play('ui'); }
  else if (k === 'ok') (all[i] || all[0])?.click();
}
/** Идёт ли забег: по сети он не стоит, пока открыто меню. */
const going = () => run && !run.over && (screen === 'play' || (mode === 'net' && (screen === 'pause' || screen === 'settings')));
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  const got = inp.poll(mode === 'duo' && screen === 'play');
  for (const k of inp.take()) menuKey(k);
  if (going()) {
    const mine = screen === 'play' ? got : [];
    inputs = mode === 'net' ? Object.assign([], { [me]: mine[0] }) : mine;
    const own = mode === 'net' ? [me] : run.players.map((_, i) => i);
    const rules = { own, shared: mode === 'duo', water: mode !== 'net' || net.isHost };
    for (rest += dt; rest >= TICK && !run.over; rest -= TICK) for (const e of step(run, inputs, TICK, rules)) if (e.type !== 'over' && (mode !== 'net' || e.i === me)) snd.play(e.type);
    snd.music();
    if (run.over) over();
  }
  // по сети состояние шлём и после конца: напарнику нужно узнать, что забег закончен
  if (mode === 'net' && run && net.open && (sendIn -= dt) <= 0) { sendIn = SEND; tell(); }
  show(now);
  requestAnimationFrame(frame);
}
function show(now) {
  const playing = screen === 'play', touching = playing && inp.dev === 'touch';
  pauseBtn.hidden = !playing; hud.hidden = !run; touch.hidden = !touching; touch.classList.toggle('duo', mode === 'duo');
  note.hidden = now > noteTill || !run;
  view.size(inp.dev === 'touch');
  if (!run) { view.draw({ seed: 7, time: now / 1000, water: 60, players: [], coins: new Set(), crumble: new Map() }, -40, -1); return; }
  camera = mode === 'duo' ? run.camera : view.follow(camera, run.players[me].y);
  view.draw(run, camera, mode === 'net' ? me : -1);
  hud.textContent = TEXT.hud(Math.floor(run.top / 10), run.coins.size, mode === 'solo' ? save.best : save.duo);
}

document.title = `${TEXT.name} — Minoyo Project`;
canvas.setAttribute('aria-label', TEXT.name);
pauseBtn.textContent = TEXT.pause; pauseBtn.setAttribute('aria-label', TEXT.pauseLabel);
pauseBtn.onclick = () => { pauseBtn.blur(); pause(); };
for (const b of touch.querySelectorAll('[data-k]')) b.setAttribute('aria-label', TEXT.touch[b.dataset.k](Number(b.dataset.p) + 1));
inp.onFirst = () => snd.start();
inp.onLost = () => { if (screen === 'play') pause(TEXT.padLost); };
addEventListener('keyup', (e) => { if (e.code === 'Space' && !e.target.matches?.('input, textarea')) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play' && mode !== 'net') pause(); });
title(); requestAnimationFrame(frame);
