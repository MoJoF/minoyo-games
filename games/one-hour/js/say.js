// Кто что говорит: события для звука, разговоры, облачка над головами.
import { T } from '../texts.js';
import { homeward, level } from './levels.js';

export const emit = (s, k, more) => { s.ev.push({ n: ++s.n, k, ...more }); if (s.ev.length > 24) s.ev.shift(); };
/** Разговор: только один за раз, каждый — однажды. one — сказать одну строку из списка, сколько угодно раз.
 * NOW — слова о том, что случилось сию секунду: если кто-то уже говорит, в очередь они не встают, иначе прозвучат, когда всё давно прошло. */
const NOW = new Set(['slid', 'luck', 'over', 'sled', 'woke', 'yardBed', 'hostOver']);
export function chat(s, key, one = -1) {
  if (one < 0 && s.f['said_' + key]) return; if ((one >= 0 || NOW.has(key)) && s.talk.length) return; if (one < 0) s.f['said_' + key] = 1;
  const lines = one < 0 ? T.talk[key].map((_, i) => i) : [one]; for (const i of lines) s.talk.push({ key, i, t: 0, who: s.men.length ? s.men[(s.n + i) % s.men.length].id : 0 });
}
export const lineOf = (t) => T.talk[t.key][t.i];
/** Слова разговора: с матами, если они включены и этот человек вообще ругается. */
export const spoken = (q, rude) => (rude && q.r) || q.s;
export const lasts = (t) => { const q = lineOf(t); return 2.4 + Math.max(q.s.length, q.r?.length || 0) * 0.075; };

/** Облачко над головой: k — раздел в T.mutter, i — какая строка с матами, j — какая без них (у каждого играющего своя настройка), b — кого винят, l — раздел без матов, если он другой, who — кто говорит,
 * p — каким прозвищем зовут рояль, если зовут: [с матами, без них], re — на какую реплику это ответ и какая это часть разговора (n), no — у кого ответа нет: [с матами, без них].
 * Строки идут по кругу через STRIDE: ни одна не вернётся, пока не прозвучат остальные. С чего начать, решает случай, а дальше счёт хранится в сохранении. Винить некого — строки с именем пропускаем. */
const READ = 2;   // раньше этого облачко не перебить даже ударом: не успеть прочесть
const STRIDE = 37, WHO = '{кто}', PIANO = '{рояль}', PAUSE = 1.7, ANSWER = ' // ';
const cap = (pre, k) => pre + k[0].toUpperCase() + k.slice(1), RUDE = T.mutter.rude, woman = (look) => T.women.includes(look);
/** До какого события верны свои строки этажа: лифт ещё не проверили, соседа ещё не встретили. Нет в списке — верны всё время. */
const TILL = { stairs: 'lift', pram: 'met', ded: 'met', flood: 'valve', sofa: 'met' };
/** Беда. На восьмом о ней шепчут особо, и на неё не отвечают болтовнёй. */
const TROUBLE = new Set(['hit', 'wall', 'bump', 'tip', 'topple', 'over', 'slide', 'slip', 'fall']);
/** На что можно отозваться чем угодно (back): люди просто ворчат. */
const SMALL = (k) => ['pull', 'stairs', 'down', 'free', 'idle', 'stuck', 'kerb', 'ded', 'wet', 'sofa'].includes(k) || k.startsWith('on');
const hushed = (s) => level(s.place).quiet && !(s.place === 'hush2' && !s.f.asleep);   // пока Славик не спит, шептать незачем
/** О чём ворчать здесь и сейчас. Общие строки (pull, stairs, free, idle) уступают тому, что происходит вокруг. */
function topic(s, m, k) {
  const f = s.f, some = (n) => (s.n + m.look) % n === 0; if (hushed(s)) return TROUBLE.has(k) ? 'hushBang' : 'hush'; if (!['pull', 'stairs', 'free', 'idle'].includes(k)) return k;
  if (s.npc.some((q) => q.id === 'ded' && q.play)) return 'ded'; if (s.sofa?.st === 'rest') return 'sofa';
  if ((s.place === 'pram' && f.met && !f.gone) || (s.place === 'pram2' && s.mom)) return k === 'stairs' || some(2) ? 'onMom' : k;   // коляске уступают дорогу, и рояль едет не туда, куда обычно
  if (k === 'stairs' && (homeward(s.place) || f.turn)) return 'down'; if (k !== 'pull' && k !== 'stairs') return k;
  const own = cap('on', s.place); return RUDE[own] && !f[TILL[s.place]] && some(4) ? own : k;
}
/** Следующая строка списка. Винить некого (b < 0) — строки с именем пропускаем. */
function next(s, list, kind, q, b = 0) { const was = s.lines[kind] ||= [s.seed % 97, s.seed % 89]; do was[q]++; while (b < 0 && list[(was[q] * STRIDE) % list.length].split(ANSWER)[0].includes(WHO)); return was[q] * STRIDE; }
/** Рояль обзывают каждый раз по-новому: прозвища идут по кругу, как и строки. Счёт сдвигаем, только когда прозвище и правда звучит. */
function nick(s, say) { const [p, q] = [true, false].map((rude) => (line(say, rude).toLowerCase().includes(PIANO) ? next(s, T.mutter[rude ? 'rude' : 'soft'].piano, 'piano', rude ? 0 : 1) : 0)); if (p || q) say.p = [p, q]; else delete say.p; }
export function mutter(s, m, k, sure = false, l = '') {
  if (sure && m?.say && m.say.t < READ && k !== 'fall' && k !== 'slip') m = s.men.find((o) => !o.say && !(o.down > 0)); if (!m || (m.say && (!sure || m.say.t < READ))) return null;
  const answering = k === 'back' || k === 'me'; if (!answering) { k = topic(s, m, k); s.reply = null; }   // заговорили о другом — старый ответ уже невпопад
  if (sure && k !== 'fall' && k !== 'slip' && m.look === s.blame) m = s.men.find((o) => o !== m && o.down === 0 && !(o.say && o.say.t < READ)) || m;   // виновник сам себя не стыдит
  const base = k; if (woman(m.look)) { const own = (q) => (RUDE[cap('she', q)] && !((m.words || 0) % 2) ? cap('she', q) : q); l = own(l || k); k = own(k); }   // половину слов Марго говорит только она
  const b = s.blame === m.look || !s.men.some((o) => o.look === s.blame) ? -1 : s.blame;
  const say = { k, i: next(s, RUDE[k], k, 0, b), j: next(s, T.mutter.soft[l || k], l || k, 1, b), t: 0, b, who: m.look }; if (l && l !== k) say.l = l; if (woman(m.look)) say.she = 1; if (!answering) nick(s, say); say.d = lengthOf(say); m.words = (m.words || 0) + 1; m.say = say; m.quiet = 4 + ((s.n * 7 + m.look * 11 + m.words * 3) % 5); emit(s, 'say', { id: m.id });
  if (!answering && !hushed(s) && s.men.length > 1) answer(s, m, base); return say;
}
const lengthOf = (say) => 3.2 + Math.max(...[true, false].map((q) => words(say, q).length)) * 0.065;
/** Кто-то ответит. У строки свой ответ (после « // ») — прозвучит он. Иначе названный по имени оправдывается (me), а на ворчание поддакивают или спорят (back), но через раз. На беду просто так не отвечают. */
function answer(s, m, k) {
  const say = m.say, other = s.men.filter((o) => o !== m && !(o.down > 0)), guilty = other.find((o) => o.look === say.b); if (!other.length) return;
  const kinds = [true, false].map((rude) => { const [line, own] = raw(say, rude), named = line.includes(WHO); return named && !guilty ? '' : own ? 'own' : named ? 'me' : SMALL(k) ? 'back' : ''; }), named = [true, false].some((rude) => raw(say, rude)[0].includes(WHO)) && guilty;
  if (!kinds[0] && !kinds[1]) return; if (!kinds.includes('own') && (named ? s.n % 5 === 0 : (m.words + m.look) % 2)) return;
  const [rude, soft] = kinds.map((q) => (q === 'me' ? 'me' : 'back')); s.reply = { id: (named || other[s.n % other.length]).id, k: rude, l: soft, no: kinds.map((q) => (q ? 0 : 1)), re: { k: say.k, i: say.i, j: say.j, b: say.b, who: say.who, n: 1, ...(say.l && { l: say.l }) }, t: 0 };
}
/** Очередь ответа: через PAUSE секунд, если за это время не начался разговор с соседями. */
export function reply(s, dt) {
  const r = s.reply; if (!r || (r.t += dt) < PAUSE) return; s.reply = null; const m = s.men.find((o) => o.id === r.id), { re } = r; if (!m || m.down > 0 || s.talk.length) return; if (re.n > 1) m.say = null;
  const say = mutter(s, m, r.k, false, r.l); if (!say) return; say.re = re; if (r.no.includes(1)) say.no = r.no; nick(s, say); say.d = lengthOf(say);
  const more = [true, false].map((rude) => (raw(re, rude)[re.n + 1] ? 0 : 1));
  const next = s.men.find((o) => (re.n % 2 ? o.look === re.who : o.id === re.by));   // отвечают по очереди: тот, кто начал, и тот, кто отозвался
  if (more.includes(0) && next) s.reply = { id: next.id, k: 'back', l: 'back', no: more, re: { ...re, n: re.n + 1, by: re.by ?? m.id }, t: 0 };
}
/** Прозвище рояля вместо {рояль} и {Рояль}. Кончается на «…, блядь», а фраза идёт дальше — нужна ещё запятая. */
const big = (w) => w[0].toUpperCase() + w.slice(1), PIANO_BIG = '{' + big(PIANO.slice(1));
function call(l, piano) { const tail = /, \p{Ll}+$/u.test(piano); for (const [mark, w] of [[PIANO, piano], [PIANO_BIG, big(piano)]]) l = l.split(mark).reduce((a, b) => a + w + (tail && /^ \p{Ll}/u.test(b) ? ',' : '') + b); return l; }
/** Подставить имя и род: {ый|ая} — о говорящем, [ый|ая] — о том, кого назвали. */
export const fill = (l, name = '', she = false, her = false, piano = '-') => call(l, piano).replace(WHO, name).replace(/\{([^|}]*)\|([^}]*)\}/g, (_, a, b) => (she ? b : a)).replace(/\[([^|\]]*)\|([^\]]*)\]/g, (_, a, b) => (her ? b : a));
const names = (rude) => (rude ? T.heroes : T.polite);
/** Строка как в texts.js: [реплика, её собственный ответ]. Если винить некого, а строка всё же с именем, берём ближайшую без имени. */
function raw(say, rude) { const list = rude ? RUDE[say.k] : T.mutter.soft[say.l || say.k]; let at = (rude ? say.i : say.j ?? say.i) % list.length; while (!names(rude)[say.b] && list[at].split(ANSWER)[0].includes(WHO)) at = (at + 1) % list.length; return list[at].split(ANSWER); }
/** Строка, которая прозвучит, ещё без подстановок: свой ответ из чужой строки или сама реплика. */
const line = (say, rude) => (say.re && raw(say.re, rude)[say.re.n || 1]) || raw(say, rude)[0];
/** Как рояль зовут в этом облачке. */
export const nickOf = (say, rude) => { const list = T.mutter[rude ? 'rude' : 'soft'].piano; return list[(say.p?.[rude ? 0 : 1] ?? 0) % list.length]; };
/** Сама реплика. Пусто — этому играющему отвечать не на что. В собственном ответе {кто} — тот, кому отвечают. */
export function words(say, rude) {
  if (say.no?.[rude ? 0 : 1]) return ''; const own = say.re && raw(say.re, rude)[say.re.n || 1], who = own ? say.re.who : say.b;
  return fill(line(say, rude), names(rude)[who], !!say.she, woman(who), nickOf(say, rude));
}
export const anyone = (s, from = 0) => s.men[(s.n + from) % Math.max(1, s.men.length)];
/** Поставить следующей реплику, даже если кто-то говорит. */
export function cry(s, key, i) { s.talk = [{ key, i, t: 0, who: 0 }]; }
/** Раз в жизни этого места. */
export function once(s, k) { if (s.f[k]) return false; s.f[k] = 1; return true; }
export const song = (s, i) => emit(s, 'song', { id: level(s.place).songs[i] });
