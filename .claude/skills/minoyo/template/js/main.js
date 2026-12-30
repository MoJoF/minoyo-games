// __NAME__: запуск, главный цикл, меню, карта памяти. Правила — game.js, картинка — render.js, слова — ../texts.js.
import { TEXT } from '../texts.js';
import { createCardWindow } from '../../../card/window.js';
import { createGame } from './game.js';
import { createInput, named } from './input.js';
import { createRenderer } from './render.js';
import { fresh, load, readSave, store } from './saves.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game'), box = $('menu'), pauseBtn = $('pause'), actBtn = $('act');
const save = load(), view = createRenderer(canvas), inp = createInput(canvas), snd = createSound(save.set), game = createGame(save);
let screen = 'title', last = 0, saved = 0, cardWindow = null;

const el = (tag, text, onclick) => { const e = document.createElement(tag); e.textContent = text; if (tag === 'button') { e.type = 'button'; e.onclick = () => { snd.start(); snd.ui(); onclick(); }; } return e; };
function panel(heading, ...rows) {
  const wrap = document.createElement('div'); wrap.append(el('h1', heading), ...rows.filter(Boolean)); box.replaceChildren(wrap); box.hidden = false;
  wrap.querySelector('button')?.focus(); $('live').textContent = heading;
}

// ---------------------------------------------------------------- экраны
function title() { screen = 'title'; panel(TEXT.name, save.begun && el('button', TEXT.resume, play), el('button', TEXT.begin, restart), el('button', TEXT.settings, () => settings(title)), el('button', TEXT.card, () => card(title))); }
function play() { screen = 'play'; save.begun = true; box.hidden = true; inp.clear(); canvas.focus(); store(save); }
function restart() { Object.assign(save, fresh(), { set: save.set }); play(); }
function pause() { screen = 'pause'; store(save); inp.clear(); panel(TEXT.paused, el('button', TEXT.resume, play), el('button', TEXT.settings, () => settings(pause)), el('button', TEXT.card, () => card(pause)), el('button', TEXT.title, title)); }
let back = title;
function settings(from, focus = 0) {
  screen = 'settings'; back = from;
  panel(TEXT.settings, el('button', TEXT.sound(save.set.sound), () => { save.set.sound = (save.set.sound + 1) % 11; store(save); settings(from); }), el('button', TEXT.back, from));
  box.querySelectorAll('button')[focus].focus();
}
function card(from) {
  screen = 'card'; back = from;
  cardWindow ||= createCardWindow({
    game: '__MARK__', look: { cover: 'icons/icon.svg', size: TEXT.size, stripe: '#f5d76e' }, main: 'main', side: 'side', limits: { longest: 2e4, heaviest: 2e5 },
    read: () => (save.begun ? { text: JSON.stringify(save), lines: TEXT.lines(save.steps), tag: 'save' } : null),
    parse: readSave, about: (s) => TEXT.about(s.steps), write: (s) => { Object.assign(save.set, s.set); Object.assign(save, s, { set: save.set }); return store(save); },
  });
  panel(TEXT.card, cardWindow.root, el('button', TEXT.back, from)); cardWindow.open();
}

// ---------------------------------------------------------------- нажатия и кадр
/** По меню ходим стрелками и крестовиной: от кнопки к кнопке. */
function key({ k }) {
  snd.start();
  if (screen === 'play') { if (k === 'menu') pause(); else if (k === 'use') snd.use(); return; }
  if (k === 'menu' || k === 'back') { if (screen === 'pause') play(); else if (screen !== 'title') back(); return; }
  const all = [...box.querySelectorAll('button, textarea')].filter((b) => !b.disabled && b.getClientRects().length), i = all.indexOf(document.activeElement);
  if (k === 'up' || k === 'down') { all[(i + (k === 'down' ? 1 : all.length - 1) + all.length) % all.length]?.focus(); snd.ui(); }
  else if (k === 'use') (all[i] || all[0])?.click();
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  inp.poll(view.where(save.x, save.y)); for (const press of inp.take()) key(press);
  if (screen === 'play') {
    if (game.update(dt, inp.mx, inp.my)) snd.step();
    if (now - saved > 2000) { saved = now; store(save); }
  }
  const playing = screen === 'play', touch = inp.dev === 'touch';
  pauseBtn.hidden = !playing; actBtn.hidden = !(playing && touch);
  view.draw(save, playing ? named(TEXT.hint[inp.dev === 'keys' ? 'move' : inp.dev], inp, TEXT) : '');
  requestAnimationFrame(frame);
}

pauseBtn.textContent = TEXT.pause; pauseBtn.setAttribute('aria-label', TEXT.pauseLabel);
pauseBtn.onclick = () => { pauseBtn.blur(); pause(); };
actBtn.textContent = TEXT.act; actBtn.setAttribute('aria-label', TEXT.actLabel);
actBtn.onclick = () => { snd.start(); snd.use(); };
inp.onFirst = () => snd.start();
addEventListener('keyup', (e) => { if (e.code === 'Space') e.preventDefault(); });
addEventListener('resize', view.resize);
addEventListener('pagehide', () => store(save));
view.resize(); title(); requestAnimationFrame(frame);
