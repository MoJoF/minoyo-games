// Пульт студии: слушать песни игры и пробы, глушить дорожки, менять напряжение, сочинять новое и забирать партитуру.
import { compose, printSong } from '../lib/compose.js';
import { createMaster } from '../lib/mixer.js';
import { createPlayer } from '../lib/player.js';
import { renderSong, toWav } from '../lib/render.js';
import { checkSong, compileSong } from '../lib/score.js';
import { createSounds, SOUNDS } from '../lib/sounds.js';
import { STYLES } from '../lib/styles.js';
import { drawRoll, HUES } from './roll.js';
import { TEXT } from './texts.js';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (text, name, act, cls = '') => { const b = el('button', cls, text); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.onclick = act; return b; };
const field = (label, input) => { const l = el('label', 'field', label); l.append(input); return l; };
const range = (min, max, step, value, act, name) => { const i = el('input'); Object.assign(i, { type: 'range', min, max, step, value }); i.setAttribute('aria-label', name); i.oninput = () => act(Number(i.value)); return i; };
const select = (list, act) => { const s = el('select'); for (const [v, t] of list) { const o = el('option', '', t); o.value = v; s.append(o); } s.onchange = () => act?.(s.value); return s; };

const root = document.getElementById('desk'), head = el('header'), name = el('h1', '', TEXT.title), about = el('p', 'about'), roll = el('canvas', 'roll'), parts = el('div', 'parts'), strips = el('div', 'strips'), side = el('aside'), note = el('p', 'note');
let ctx = null, player = null, fader = null, sounds = null, song = null, built = null, tension = 3; const off = new Set(), levels = {}; let solo = null;
const heard = (t) => (solo ? solo === t : !off.has(t)) && (built.tracks[t].layer ?? 0) < tension + 1;

/** Звук разрешён только после щелчка, поэтому контекст создаётся здесь. */
function wake() {
  if (!ctx) { ctx = new AudioContext(); fader = ctx.createGain(); fader.gain.value = 1.4; const master = createMaster(ctx); fader.connect(master.input); player = createPlayer(ctx, fader); const table = Object.fromEntries(Object.entries(SOUNDS).flatMap(([g, l]) => Object.keys(l).map((n) => [`${g}.${n}`, { use: `${g}.${n}`, many: 4, vol: 0.5 }]))); sounds = createSounds(ctx, master.input, table); }
  if (ctx.state !== 'running') ctx.resume();
}
function apply() { if (!player?.playing) return; for (const t of Object.keys(built.tracks)) { player.mute(t, solo ? solo !== t : off.has(t)); if (levels[t] !== undefined) player.level(t, levels[t]); } }
function start(at = 0) { if (!song) return; wake(); player.stop(0.05); player.tension(tension, 0.1); player.play(song, { fade: 0.1 }); if (at) player.seek(at); apply(); go.textContent = '■'; go.title = TEXT.stop; go.setAttribute('aria-label', TEXT.stop); }
function stop() { player?.stop(0.3); go.textContent = '▶'; go.title = TEXT.play; go.setAttribute('aria-label', TEXT.play); }
const go = button('▶', TEXT.play, () => (player?.playing ? stop() : start()), 'go');

/** Показывает песню: дорожки, разделы, ноты. */
function open(next, play = true) {
  const r = checkSong(next); name.textContent = next.title; if (r.errors.length) { about.textContent = TEXT.broken(r.errors[0]); return; } song = next; built = compileSong(next); off.clear(); solo = null; for (const k of Object.keys(levels)) delete levels[k]; about.textContent = TEXT.about(next, r.facts); note.textContent = [...r.warnings].join('. ');
  parts.replaceChildren(...built.marks.map((m) => button(m.part, TEXT.part(m.part), () => start(m.t))));
  strips.replaceChildren(...Object.entries(built.tracks).map(([id, t], i) => {
    const s = el('div', 'strip'), mute = button('M', TEXT.mute(id), () => { off.has(id) ? off.delete(id) : off.add(id); refresh(); }), one = button('S', TEXT.solo(id), () => { solo = solo === id ? null : id; refresh(); }); s.style.setProperty('--hue', HUES[i % HUES.length]); s.dataset.id = id;
    s.append(el('b', '', id), el('small', '', t.play ?? t.kit), mute, one, range(0, 1.5, 0.01, t.vol ?? 1, (v) => { levels[id] = v; player?.level(id, v); }, TEXT.level(id))); return s;
  })); refresh(); for (const b of side.querySelectorAll('[data-title]')) b.classList.toggle('on', b.dataset.title === next.title); if (play) start();
}
function refresh() { for (const s of strips.children) { const [m, o] = s.querySelectorAll('button'); m.classList.toggle('on', off.has(s.dataset.id)); o.classList.toggle('on', solo === s.dataset.id); s.classList.toggle('quiet', !heard(s.dataset.id)); } apply(); }
function save(bytes, file) { const a = el('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

const tools = el('div', 'tools'); tools.append(go, field(TEXT.tension, range(0, 3, 0.1, 3, (v) => { tension = v; player?.tension(v, 0.6); refresh(); }, TEXT.tensionInfo)), field(TEXT.volume, range(0, 3, 0.05, 1.4, (v) => { if (fader) fader.gain.value = v; }, TEXT.volume)),
  button(TEXT.wav, TEXT.wav, async (e) => { if (!song) return; const b = e.currentTarget, was = b.textContent; b.textContent = TEXT.drawing; b.disabled = true; try { const B = await renderSong(song); save(toWav([B.getChannelData(0), B.getChannelData(1)], 44100), `${song.title}.wav`); } finally { b.textContent = was; b.disabled = false; } }),
  button(TEXT.copy, TEXT.copy, async (e) => { if (!song) return; const b = e.currentTarget; await navigator.clipboard.writeText(printSong('song', song)); b.textContent = TEXT.copied; setTimeout(() => { b.textContent = TEXT.copy; }, 1500); }));
head.append(name, about); const stage = el('section', 'stage'); stage.append(head, roll, parts, tools, strips, note); root.append(stage, side);
roll.onclick = (e) => { if (!built) return; const k = e.offsetX / roll.clientWidth, t = player?.time ?? 0, from = Math.max(0, Math.min(built.seconds - 14, t - 4.2)); start(from + k * 14); };

// ---------------------------------------------------------------- сбоку: песни, сочинение, звуки
const block = (title, ...inside) => { const b = el('section', 'block'); b.append(el('h2', '', title), ...inside); return b; }, listOf = (songs) => { const l = el('div', 'list'); for (const s of songs) { const b = button(s.title, s.title, () => open(s)); b.dataset.title = s.title; l.append(b); } return l; };
const style = select(Object.entries(STYLES).map(([k, s]) => [k, s.title]), () => { hint.textContent = STYLES[style.value].about; }), key = select([['', TEXT.any], ...['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map((k) => [k, k])]), seed = Object.assign(el('input'), { type: 'number', value: 1, min: 1 }), hint = el('p', 'about', STYLES.synthwave.about);
const make = () => open(compose({ style: style.value, seed: Number(seed.value), ...(key.value ? { key: key.value } : {}) }));
const pads = el('div', 'pads'); for (const [g, l] of Object.entries(SOUNDS)) { const row = el('div', 'list row'); row.append(el('small', '', TEXT.group[g])); for (const n of Object.keys(l)) row.append(button(n, n, () => { wake(); sounds.play(`${g}.${n}`); })); pads.append(row); }

const at = new URLSearchParams(location.search).get('songs'), collect = (m) => Object.values(m).filter((s) => s?.tracks && s?.parts), demo = collect(await import('./demo.js')); let own = [];
if (at) try { own = collect(await import(new URL(at, location.origin).href)); if (!own.length) note.textContent = TEXT.noSongs; } catch (error) { note.textContent = TEXT.broken(error.message); }
if (own.length) side.append(block(TEXT.songs, listOf(own)));
side.append(block(TEXT.compose, field(TEXT.style, style), hint, field(TEXT.key, key), field(TEXT.seed, seed), button(TEXT.make, TEXT.make, make, 'main'), button(TEXT.another, TEXT.another, () => { seed.value = Number(seed.value) + 1; make(); })), block(TEXT.demo, listOf(demo)), block(TEXT.sounds, pads));
open(own[0] ?? demo.at(-1), false);
(function frame() { if (built) drawRoll(roll, built, player?.time ?? 0, heard); requestAnimationFrame(frame); })();
