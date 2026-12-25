// Сохранение: какое место, где рояль, что сделано, песни, сказанные реплики и настройки. Лежит в браузере; на другое устройство переносится картой памяти.
import { T } from '../texts.js';
import { PLACES } from './levels.js';
import { fits } from './sim.js';
import { SONGS } from './sound.js';

const KEY = 'one-hour:save', FLAGS = { yard: ['down', 'round', 'over', 'propped'], stairs: ['sled', 'first', 'near', 'talked', 'top', 'lift'], pram: ['met', 'gone', 'tease'], ded: ['met', 'played'], flood: ['rise', 'cat', 'valve'], sofa: ['passed'], party: ['met', 'danced'], hush: ['met', 'half'], top: ['met', 'shoes', 'placed', 'turn'],
  hush2: ['met', 'asleep'], party2: ['met'], sofa2: ['met', 'passed'], flood2: ['met'], ded2: ['met', 'played'], pram2: ['met', 'gone'], stairs2: ['met', 'ride'], yard2: ['met', 'found'] };
export const fresh = () => ({ v: 1, place: '', at: null, f: {}, hits: 0, slides: 0, flips: 0, clock: 0, work: [0, 0, 0, 0], songs: [], lines: {}, done: false, set: { music: 0.7, sfx: 0.8, calm: false, rude: true, rumble: true, bots: null } });
const num = (v, d, max = 1) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : d);
/** Только то, что можно хранить: остальное (дверь закрывается, рояль едет) начнётся заново. */
export function flagsOf(place, f = {}) { const out = {}; for (const k of [...(FLAGS[place] || []), ...Object.keys(T.talk).map((q) => `said_${q}`)]) if (f[k]) out[k] = 1; return out; }
/** Разбирает сохранение и отбрасывает лишнее; null — это не оно. */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; } if (!o || typeof o !== 'object' || o.v !== 1 || (o.place !== '' && !PLACES.includes(o.place))) return null;
  const s = fresh(), set = o.set || {}; s.place = o.place; if (s.place) { s.f = flagsOf(s.place, { ...o.f, sled: o.f?.sled || o.f?.pram });   // раньше на дороге стояли не санки, а коляска
    const a = o.at; if (a && [a.x, a.y, a.a].every(Number.isFinite) && fits(s.place, a)) s.at = { x: a.x, y: a.y, a: a.a }; if (s.f.placed && !s.f.turn && !s.at) delete s.f.placed; }
  s.hits = Math.floor(num(o.hits, 0, 9999)); s.slides = Math.floor(num(o.slides, 0, 9999)); s.flips = Math.floor(num(o.flips, 0, 9999)); s.clock = num(o.clock, 0, 1e5); s.work = [0, 1, 2, 3].map((i) => Math.round(num(o.work?.[i], 0, 1e7))); s.songs = Object.keys(SONGS).filter((k) => Array.isArray(o.songs) && o.songs.includes(k)); s.done = o.done === true;
  for (const k of Object.keys(T.mutter.rude)) { const q = o.lines?.[k]; if (Array.isArray(q) && q.length === 2 && q.every((n) => Number.isInteger(n) && n >= 0 && n < 1e6)) s.lines[k] = [...q]; }   // что уже говорили: новая игра продолжит с нового
  s.set.music = Math.round(num(set.music, 0.7) * 10) / 10; s.set.sfx = Math.round(num(set.sfx, 0.8) * 10) / 10; s.set.calm = set.calm === true; s.set.rude = set.rude !== false; s.set.rumble = set.rumble !== false; s.set.bots = [0, 1, 2, 3].includes(set.bots) ? set.bots : null; return s;
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
