// Кто что говорит: события для звука, разговоры, облачка над головами.
import { T } from '../texts.js';
import { homeward, level } from './levels.js';

export const emit = (s, k, more) => { s.ev.push({ n: ++s.n, k, ...more }); if (s.ev.length > 24) s.ev.shift(); };
/** Разговор: только один за раз, каждый — однажды. one — сказать одну строку из списка, сколько угодно раз. */
export function chat(s, key, one = -1) {
  if (one < 0 && s.f['said_' + key]) return; if (one >= 0 && s.talk.length) return; if (one < 0) s.f['said_' + key] = 1;
  const lines = one < 0 ? T.talk[key].map((_, i) => i) : [one]; for (const i of lines) s.talk.push({ key, i, t: 0, who: s.men.length ? s.men[(s.n + i) % s.men.length].id : 0 });
}
export const lineOf = (t) => T.talk[t.key][t.i];
export const lasts = (t) => 1.5 + lineOf(t).s.length * 0.055;

/** Облачко над головой: k — раздел в T.mutter, i — какая строка (список у каждого свой: с матами или без), b — кого винят. */
export function mutter(s, m, k, sure = false) {
  if (!m || (m.say && m.say.t < 2.2 && !sure)) return; if (level(s.place).quiet) k = 'hush'; else if (homeward(s.place) && s.n % 3 === 0 && (k === 'pull' || k === 'stairs')) k = 'down'; if (sure && k !== 'fall' && k !== 'slip' && m.look === s.blame) m = s.men.find((o) => o !== m && o.down === 0) || m;   // виновник сам себя не стыдит
  m.words = (m.words || 0) + 1; m.say = { k, i: m.words * 5 + m.look * 3 + s.n, t: 0, b: s.blame === m.look ? -1 : s.blame }; m.quiet = 4 + ((s.n * 7 + m.look * 11 + m.words * 3) % 5); emit(s, 'say', { id: m.id });
}
/** Сама реплика. Винить некого — берём строку без имени. */
export function words(say, rude) { const all = T.mutter[rude ? 'rude' : 'soft'][say.k], name = (rude ? T.heroes : T.polite)[say.b], list = name ? all : all.filter((l) => !l.includes('{кто}')); return list[say.i % list.length].replace('{кто}', name); }
export const anyone = (s, from = 0) => s.men[(s.n + from) % Math.max(1, s.men.length)];
/** Поставить следующей реплику, даже если кто-то говорит. */
export function cry(s, key, i) { s.talk = [{ key, i, t: 0, who: 0 }]; }
/** Раз в жизни этого места. */
export function once(s, k) { if (s.f[k]) return false; s.f[k] = 1; return true; }
export const song = (s, i) => emit(s, 'song', { id: level(s.place).songs[i] });
