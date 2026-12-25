// Трейлер из меню: файл на месте и не слишком велик, закрыть можно в любой момент, звук и надписи не путаются.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { T } from '../texts.js';
import { createTrailer } from '../js/trailer.js';

const FILE = new URL('../trailer.mp4', import.meta.url), wait = () => new Promise((r) => setTimeout(r, 5));

/** Блок с видео вместо настоящей страницы. bans — браузер не даёт включить звук без касания. */
function stage({ bans = false, fetching } = {}) {
  const on = {}, ear = (o) => { const l = {}; o.addEventListener = (k, f) => { (l[k] ||= []).push(f); }; o.fire = (k, e = {}) => (l[k] || []).forEach((f) => f(e)); return o; };
  const film = ear({ paused: true, currentTime: 0, duration: 106, src: '', plays: 0, bans, play() { this.plays++; if (this.bans) return Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' })); this.paused = false; return Promise.resolve(); }, pause() { if (this.paused) return; this.paused = true; setTimeout(() => this.fire('pause')); }, removeAttribute() { this.src = ''; }, load() {} }), note = { hidden: true, textContent: '' }, x = { setAttribute() {}, contains: (t) => t === x };
  const box = ear({ hidden: true, focus() {}, querySelector: (q) => ({ video: film, p: note, button: x })[q] }); let shut = 0; globalThis.fetch = fetching || (async () => new Response(new Uint8Array(1000), { headers: { 'content-length': '1000' } }));
  return Object.assign(on, { box, film, note, x, t: createTrailer(box, () => { shut++; }), shut: () => shut, text: () => (note.hidden ? '' : note.textContent) });
}

test('файл трейлера лежит в игре, это видео, и сайт его опубликует', () => { const n = statSync(FILE).size; assert.ok(n > 5e6 && n < 25 * 1024 * 1024, `${n} байт`); const head = readFileSync(FILE).subarray(0, 4096).toString('latin1'); assert.match(head, /ftyp/); assert.match(head, /moov/, 'оглавление должно стоять в начале'); });

test('нажал — смотришь, досмотрел — вернулся в меню', async () => { const s = stage(); s.t.open(0.8); assert.ok(s.t.on); assert.match(s.text(), new RegExp(T.trailer.wait)); await wait(); assert.equal(s.film.paused, false); assert.equal(s.film.volume, 0.8); assert.equal(s.text(), ''); s.film.fire('ended'); assert.equal(s.t.on, false); assert.equal(s.shut(), 1); });

test('закрыли посреди загрузки — видео потом само не заиграет', async () => {
  let give; const s = stage({ fetching: () => new Promise((r) => { give = r; }) }); s.t.open(1); s.t.key('back'); assert.equal(s.t.on, false); give(new Response(new Uint8Array(10))); await wait(); assert.equal(s.film.plays, 0); assert.equal(s.shut(), 1);
});

test('браузер не включил звук сам — просим коснуться, касание включает', async () => { const s = stage({ bans: true }); s.t.open(1); await wait(); assert.equal(s.text(), T.trailer.tap); s.film.bans = false; s.box.fire('click', { target: s.film }); await wait(); assert.equal(s.film.paused, false); assert.equal(s.text(), ''); });

test('пауза, перемотка и крестик', async () => {
  const s = stage(); s.t.open(1); await wait(); s.t.key('use'); await wait(); assert.equal(s.film.paused, true); assert.equal(s.text(), T.trailer.pause); s.t.key('use'); await wait(); assert.equal(s.film.paused, false); s.film.currentTime = 50; s.t.key('left'); assert.equal(s.film.currentTime, 45); s.film.currentTime = 105; s.t.key('right'); assert.ok(s.film.currentTime < 106); s.box.fire('click', { target: s.x }); assert.equal(s.t.on, false);
});

test('нет сети — говорим об этом, а не молчим', async () => { const s = stage({ fetching: async () => { throw new TypeError(); } }); s.t.open(1); await wait(); assert.equal(s.text(), T.trailer.fail); s.t.key('use'); assert.equal(s.film.plays, 0); s.t.key('menu'); assert.equal(s.t.on, false); });

test('спрятали вкладку — трейлер встаёт на паузу и ждёт касания', async () => { const s = stage(); s.t.open(1); await wait(); s.t.away(); await wait(); assert.equal(s.film.paused, true); assert.equal(s.text(), T.trailer.tap); });

test('маты выключены — кнопка предупреждает, что в трейлере ругаются', () => { assert.notEqual(T.menu.trailer, T.menu.trailerRude); assert.match(readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), /save\.set\.rude \? M\.trailer : M\.trailerRude/); });
