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
export const lasts = (t) => 2.4 + lineOf(t).s.length * 0.075;

/** Облачко над головой: k — раздел в T.mutter, i — какая строка с матами, j — какая без них (у каждого играющего своя настройка), b — кого винят, l — раздел без матов, если он другой.
 * Строки идут по кругу через STRIDE: ни одна не вернётся, пока не прозвучат остальные. С чего начать, решает случай, а дальше счёт хранится в сохранении. Винить некого — строки с именем пропускаем. */
const READ = 2;   // раньше этого облачко не перебить даже ударом: не успеть прочесть
const STRIDE = 37, WHO = '{кто}', PAUSE = 1.7;
/** Свои строки этого этажа: yard → onYard. */
const cap = (pre, k) => pre + k[0].toUpperCase() + k.slice(1), here = (s) => cap('on', s.place), RUDE = T.mutter.rude, woman = (look) => T.women.includes(look);
export function mutter(s, m, k, sure = false, l = '') {
  if (sure && m?.say && m.say.t < READ && k !== 'fall' && k !== 'slip') m = s.men.find((o) => !o.say && !(o.down > 0)); if (!m || (m.say && (!sure || m.say.t < READ))) return; const answering = k === 'back' || k === 'me', quiet = level(s.place).quiet, common = k === 'pull' || k === 'stairs'; if (quiet) { k = 'hush'; l = ''; } else if (common && homeward(s.place) && s.n % 3 === 0) k = 'down'; else if (common && RUDE[here(s)] && (s.n + m.look) % 4 === 0) k = here(s);
  if (sure && k !== 'fall' && k !== 'slip' && m.look === s.blame) m = s.men.find((o) => o !== m && o.down === 0 && !(o.say && o.say.t < READ)) || m;   // виновник сам себя не стыдит
  if (woman(m.look)) { const own = (q) => (RUDE[cap('she', q)] && !((m.words || 0) % 2) ? cap('she', q) : q); l = own(l || k); k = own(k); }   // половину слов Марго говорит только она
  const b = s.blame === m.look ? -1 : s.blame, next = (list, kind, q) => { const was = s.lines[kind] ||= [s.seed % 97, s.seed % 89]; do was[q]++; while (b < 0 && list[(was[q] * STRIDE) % list.length].includes(WHO)); return was[q] * STRIDE; };
  const soft = T.mutter.soft[l || k], say = { k, i: next(RUDE[k], k, 0), j: next(soft, l || k, 1), t: 0, b }; if (l && l !== k) say.l = l; if (woman(m.look)) say.she = 1; say.d = 3.2 + Math.max(...[true, false].map((q) => words(say, q).length)) * 0.065; m.words = (m.words || 0) + 1; m.say = say; m.quiet = 4 + ((s.n * 7 + m.look * 11 + m.words * 3) % 5); emit(s, 'say', { id: m.id });
  if (!quiet && !answering && s.men.length > 1) answer(s, m, b, [RUDE[k][say.i % RUDE[k].length], soft[say.j % soft.length]].map((q) => q.includes(WHO)));
}
/** Кто-то ответит: названный по имени оправдывается (me), остальные поддакивают или спорят (back). На остальное отвечают через раз. */
function answer(s, m, b, named) {
  const other = s.men.filter((o) => o !== m && !(o.down > 0)), guilty = named.includes(true) && other.find((o) => o.look === b), who = guilty || other[s.n % Math.max(1, other.length)]; if (!who || (guilty ? s.n % 5 === 0 : (m.words + m.look) % 2)) return;
  const [k, l] = named.map((q) => (q && guilty ? 'me' : 'back')); s.reply = { id: who.id, k, l, t: 0 };
}
/** Очередь ответа: через PAUSE секунд, если за это время не начался разговор с соседями. */
export function reply(s, dt) { const r = s.reply; if (!r || (r.t += dt) < PAUSE) return; s.reply = null; const m = s.men.find((o) => o.id === r.id); if (m && !(m.down > 0) && !s.talk.length) mutter(s, m, r.k, false, r.l); }
/** Подставить имя и род: {ый|ая} — о говорящем, [ый|ая] — о том, кого назвали. */
export const fill = (line, name = '', she = false, her = false) => line.replace(WHO, name).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, a, b) => (she ? b : a)).replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, a, b) => (her ? b : a));
/** Сама реплика. Если винить некого, а строка всё же с именем, берём ближайшую без имени. */
export function words(say, rude) { const list = rude ? RUDE[say.k] : T.mutter.soft[say.l || say.k], name = (rude ? T.heroes : T.polite)[say.b]; let at = (rude ? say.i : say.j ?? say.i) % list.length; while (!name && list[at].includes(WHO)) at = (at + 1) % list.length; return fill(list[at], name, !!say.she, woman(say.b)); }
export const anyone = (s, from = 0) => s.men[(s.n + from) % Math.max(1, s.men.length)];
/** Поставить следующей реплику, даже если кто-то говорит. */
export function cry(s, key, i) { s.talk = [{ key, i, t: 0, who: 0 }]; }
/** Раз в жизни этого места. */
export function once(s, k) { if (s.f[k]) return false; s.f[k] = 1; return true; }
export const song = (s, i) => emit(s, 'song', { id: level(s.place).songs[i] });
