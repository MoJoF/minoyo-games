// Доски объявлений: какие листки на них висят сейчас. Слова и условия — в text.js (TEXT.boards), где стоят доски — в spots.js, что делают задания с досок — в road.js и chores.js.
// Имя листка — место и номер: village3, а у тех, что приносит ветер, — wind12. Прочитан: T.heard['note:village3'], взят: T.heard['took:village3'].
import { TEXT } from './text.js';
import { SPOTS } from './spots.js';

/** Сколько листков помещается на доске и после скольких заданий ветер приносит новые. */
export const ROOM = 8, GUST = 4;
const B = TEXT.boards, order = Object.keys(B.list), clues = Object.fromEntries(Object.entries(SPOTS).filter(([, s]) => s[3] === 'dig').map(([id, s]) => [s[4].note.slice(5), id]));   // листки, где написано, куда копать
/** Листок по имени: [заголовок, текст, кто, задание, когда]. */
export const sheetOf = (key) => { const [, at, n] = /^([a-z]+)(\d+)$/.exec(key); return (at === 'wind' ? B.wind : B.list[at].notes)[n]; };
export const known = (T, key) => !!(T.heard['note:' + key] || T.heard['took:' + key]);
/** Повесили ли листок. Ответ на прочитанное появляется не при тебе, а когда зайдёшь в это место снова: w.read — что прочитали за этот раз. */
function posted(w, place, after) {
  const T = w.tale; if (!after) return true; if (after === 'fire') return !!T.lit[place]; if (after === 'dawn') return T.f.final === 'keeper' || T.f.final === 'four';
  return after.startsWith('note:') ? known(T, after.slice(5)) && !w.read?.[after.slice(5)] : T.q[after] === -1;
}
/** Какой листок ветер принёс на эту доску. У каждой доски свои листки от ветра: прочитанный здесь не повиснет больше нигде. */
const blown = (T, place) => { const n = order.length, turn = Math.floor(T.mem.length / GUST) % Math.floor(B.wind.length / n); return 'wind' + (order.indexOf(place) + turn * n); };
/** Листки на доске, по порядку. Не помещаются — уходят сделанные, потом давно прочитанные, старые раньше. */
export function sheets(w, place) {
  const T = w.tale, all = [...B.list[place].notes.flatMap((s, i) => (posted(w, place, s[4]?.after) && !(s[4]?.before === 'fire' && w.tale.lit[place]) ? [place + i] : [])), blown(T, place)];
  const rank = (k) => { const q = sheetOf(k)[3]; if (q) return T.q[q] === -1 ? 0 : 9; return known(T, k) && !w.read?.[k] ? (clues[k] && T.poi[clues[k]] !== 2 ? 3 : 1) : clues[k] ? 8 : 4; }, spare = all.map((k, i) => [rank(k), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, Math.max(0, all.length - ROOM)).map(([, i]) => i);
  return all.filter((k, i) => !spare.includes(i));
}
/** Есть ли на доске листок, который ещё не читали. */
export const unread = (w, place) => sheets(w, place).some((k) => !known(w.tale, k));

/** Разговоры доски для TALKS. board:деревня смотрит, что висит, и открывает sheets:деревня:… — в этом имени сказано, какие листки видны, поэтому гостья сети видит то же самое. */
export function boardTalks() {
  const out = { 'board:here': [(S) => 'board:' + S.T.place] }, back = (to) => [[B.back, to]];
  const sheet = (key, home) => {
    const [name, text, who, quest] = sheetOf(key), page = { who, text, note: name }; if (!quest) { out['note:' + key] = [{ ...page, ask: back(home) }]; return; }
    out['note:' + key] = [(S) => (S.q(quest) !== undefined ? 'took:' + key : null), { ...page, ask: [[B.take, 'take:' + key], ...back(home)] }]; out['took:' + key] = [{ ...page, ask: back(home) }]; out['take:' + key] = [(S) => { S.begin(quest); return home; }];
  };
  for (const place of order) { out['board:' + place] = [(S) => S.readBoard(place), (S) => `sheets:${place}:${S.sheets(place).join('.')}`]; B.list[place].notes.forEach((_, i) => sheet(place + i, 'board:' + place)); }
  B.wind.forEach((_, i) => sheet('wind' + i, 'board:here')); return out;
}
/** Сама доска: sheets:village:village0.village1.wind3. */
export function sheetsTalk(id) { const [, place, list] = id.split(':'), keys = list.split('.'); return [{ who: '', text: B.list[place].title, board: place, sheets: keys, ask: [...keys.map((k) => [sheetOf(k)[0], 'note:' + k]), [B.leave, null]] }]; }
