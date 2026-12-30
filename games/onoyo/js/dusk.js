// Ночные и дневные просьбы: у каждого места одна ждёт, пока темно, а другая появляется, когда стало светло. Здесь — где кто стоит и что надо сделать; слова — раздел «НОЧЬ И ДЕНЬ» в text.js.
// Чаще всего ночь кончает большой фонарь. Там, где он горит не по воле игрока (TURN), ночь кончается вместе с историей этого края. Перед концом ночи игра спрашивает, точно ли пора (askDusk).
import { TEXT } from './text.js';

const STEP = 1 / 60, NEAR = 24, MISOKA = (S) => !!S.f.misoka, SALUTE = (S) => !!S.f.festDone;
/** Когда в месте кончается ночь, если не с большим фонарём: Мисока и перевал провожают Старый Год, луг и лагерь ждут салюта. */
const TURN = { misoka: MISOKA, peak: (S) => S.lit('peak') || MISOKA(S), meadow: SALUTE, den: SALUTE };
export const turned = (S, place) => (TURN[place] ? TURN[place](S) : S.lit(place));

/**
 * n_место — ночная, d_место — дневная. at — [x, z, поворот] того, кто просит; look и job — как у жителей в places.js. mon и gift — награда: монеты и первый дар из списка, который ещё есть куда взять.
 * do — шаги, после них надо вернуться к тому, кто просил:
 *   find  вид, точки        — найти всё, в любом порядке. У вида может быть { shy } — прячется от топота, { leave } — что останется на этом месте, { size } — размеры
 *   order вид, точки        — тронуть в нужном порядке: тот, в котором они здесь записаны
 *   meet  люди              — поговорить с каждым: [вид, x, z, поворот, занятие]
 *   still секунды, точки    — постоять в круге и не шевелиться
 *   fight x, z, враги       — прогнать
 *   rush  точки, вид        — обежать все по очереди, пока не вышло время. Только первым шагом
 *   lead  x, z              — довести того, кто просил. Только первым шагом; если шаг один, разговор end начнётся там
 * gone — выполнил и ушёл. open — с какого времени может появиться. miss — какие ответы в конце неверные: после них можно ответить ещё раз. look — чья фигура, наряд у каждого свой.
 */
export const DUSK = {
  // ---------- своя земля
  n_estate: { at: [16, 5, -1.2], look: 'gohei', open: (S) => S.q('ash') === -1, do: [['order', 'clap', [[14, 0], [5, -7], [-5, 13]]]], mon: 8, gift: ['calm', 'heart'] },
  d_estate: { at: [-12, 0, 0.6], look: 'joiner', do: [['find', 'nail', [[-23, 0], [-17, -9], [15, -11], [12, 13]]]], mon: 12 },
  n_village: { at: [9, 9, -0.6], look: 'tise', do: [['find', 'paws', [[-2, 16], [-14, 20], [-18, 6]]], ['still', 7, [[-31, 0]]]], mon: 10, gift: ['spirit', 'heart'] },
  n_plain: { at: [9, 8, -1.4], look: 'honjo', do: [['still', 5, [[8, -11], [-10, -2], [-5, 17]]]], mon: 12, gift: ['crit', 'heart'] },
  n_swamp: { at: [5, 6, -2.4], look: 'momo', do: [['find', 'fly', [[8, -12], [17, -2], [-4, -3], [-1, -21]], { shy: true }]], mon: 8, gift: ['echo', 'heart'] },
  d_swamp: { at: [8, -12, 0.4], look: 'mosuke', do: [['order', 'frog', [[5, 6], [-13, -15], [17, -2], [-1, -21]], { size: [1.7, 1.25, 0.9, 0.55] }]], mon: 14 },
  n_garden: { at: [-5, 2, 0.8], look: 'painter', do: [['find', 'paint', [[10, -8], [-3, -15], [10, 11]]], ['still', 7, [[-16, 7]], 'bloom']], mon: 12, gift: ['leech', 'heart'] },
  d_garden: { at: [-3, 14, 0.6], look: 'gohei', do: [['meet', [['ume', 10, -8, -0.8]]]], mon: 14 },
  n_hollow: { at: [-13, -7, 0.8], look: 'sakichi', do: [['lead', -5, 9]], mon: 12 },
  d_hollow: { at: [-5, 9, 0.6], look: 'tomezo', do: [['find', 'hat', [[-18, 11], [16, 18], [10, -1]], { size: [1, 1, 1] }]], mon: 14 },
  n_temple: { at: [9, 15, -0.6], look: 'hisa', do: [['rush', [[1, 11], [-15, 1], [15, 4]], 'lampoff']], mon: 12, gift: ['stone', 'heart'] },
  d_temple: { at: [-11, 20, 0.6], look: 'ranset', do: [['meet', [['pilgrim', 1, 11, 0.4], ['riddler', 8, 24, -0.8]]]], mon: 14 },
  n_harbor: { at: [11, 3, -0.8], look: 'nami', do: [['rush', [[22, 9], [5, 15], [-6, 7]], 'lampoff']], mon: 12, gift: ['wind', 'heart'] },
  n_pass: { at: [10, 12, -0.6], look: 'peddler', do: [['find', 'ring', [[-7, 16], [-18, 19], [25, 20]]], ['fight', 25, 6, ['swordsman', 'spear']]], mon: 16 },
  d_pass: { at: [8, 27, -0.4], look: 'sakichi', do: [['rush', [[-7, 16], [2, 3], [10, 12]], 'postbox']], mon: 14, gift: ['haste', 'heart'] },
  n_snow: { at: [1, 12, 0.4], look: 'boyB', do: [['lead', 31, 15], ['still', 7, [[31, 15]]]], mon: 10, gift: ['spirit', 'heart'] },
  d_snow: { at: [-8, 0, 0.8], look: 'girlA', do: [['find', ['carrot', 'bucket', 'buttons'], [[-14, 15], [22, 2], [1, 12]]]], mon: 14 },
  n_theatre: { at: [11, 7, -1], look: 'maskman5', do: [['find', ['fan', 'wig', 'moustache'], [[-21, 5], [18, 19], [-5, 21]]], ['still', 7, [[0, 10]]]], mon: 14, gift: ['fury', 'heart'] },
  d_theatre: { at: [7, 22, -0.8], look: 'boyA', do: [['find', 'board', [[18, 19], [22, 0], [-10, 2], [-23, 17]], { leave: 'boardon' }]], mon: 14 },
  n_town: { at: [0, -9, 0.4], look: 'kyubei', do: [['rush', [[-22, -2], [-20, 11], [-2, 8]], 'bowlhot']], mon: 14, gift: ['haste', 'heart'] },
  d_town: { at: [13, 6, -0.8], look: 'harue', do: [['find', ['keygold', 'keysmall', 'keyrust'], [[0, -9], [-22, -2], [-2, 8]]]], miss: 'ab', mon: 14 },
  n_castle: { at: [0, 28, 0.2], look: 'naoki', do: [['find', 'corner', [[-9, 38], [13, 38], [29, 38]]], ['fight', 25, 37, ['assassin', 'assassin']]], mon: 18 },
  d_castle: { at: [-8, 15, 0.4], look: 'cook', do: [['find', 'pan', [[-17, 27], [0, 28], [13, 38]]]], mon: 16 },
  n_rooms: { at: [-2.5, 10, 0.6], look: 'densi', do: [['find', ['dollwar', 'dolleye', 'hare'], [[-12.5, 13], [15.5, -1], [-13.5, 0]]]], mon: 12, gift: ['calm', 'heart'] },
  d_rooms: { at: [-8.5, 9, 0.6], look: 'goro', do: [['find', 'lily', [[2.5, 14], [15.5, -1], [-15.5, 7]], { shy: true }]], mon: 14 },
  n_springs: { at: [-3, 4, 0.8], look: 'kima', do: [['still', 6, [[-16, 1]]], ['meet', [['bosun', -19, 15, 0.8, 'sit']]]], mon: 14, gift: ['leech', 'heart'] },
  d_springs: { at: [-3, 4, 0.8], look: 'seki', do: [['find', 'toad', [[6, -3], [9, 10], [-11, 10]], { shy: true }]], mon: 14 },
  n_swords: { at: [1, 2, 0.6], look: 'toda', gone: true, do: [['order', ['horn', 'drumlet', 'flagon'], [[-12, -2], [15, 4], [-5, 13]]]], mon: 14, gift: ['blade', 'heart'] },
  d_swords: { at: [1, 2, 0.6], look: 'kihei', do: [['find', 'shard', [[14, -14], [15, 4], [-18, 15]]]], mon: 14 },
  // ---------- «Сотая свеча»: до фонаря и при свете
  n_inn: { at: [0, 19, 0.4], look: 'omaki', do: [['find', ['ledger', 'cuptray', 'beads'], [[13, 4], [-2, -2], [-15, 16]]]], miss: 'ab', mon: 12, gift: ['spirit', 'heart'] },
  d_inn: { at: [13, 4, -0.8], look: 'omine', do: [['order', ['bucket', 'radish', 'saltbag'], [[-15, 16], [13, 18], [-2, -2]]]], mon: 14 },
  n_mill: { at: [-1, 3, 0.6], look: 'saku', do: [['find', 'grain', [[8, 7], [17, 1], [-6, 11]]], ['still', 7, [[-16, 3]]]], mon: 14, gift: ['stone', 'heart'] },
  d_mill: { at: [8, 7, -0.6], look: 'patron', do: [['fight', -4, 23, ['swordsman', 'ronin']], ['find', 'sack', [[-6, 24], [3, 17], [-6, 11]]]], mon: 18 },
  n_bride: { at: [-4, 15, -0.4], look: 'hisa', do: [['find', 'pin', [[-10, 6], [7, 10], [-8, 26]]]], mon: 12, gift: ['mirror', 'heart'] },
  d_bride: { at: [-4, 15, -0.4], look: 'hisa', do: [['meet', [['kimi', -10, 6, 0.4], ['harue', 7, 10, -0.6], ['widow', -8, 26, 0.6]]]], mon: 14 },
  n_cross: { at: [8, 18, -0.6], look: 'noshade', gone: true, do: [['lead', -10, 2]], mon: 14, gift: ['wind', 'heart'] },
  d_cross: { at: [1, 6, 0.8], look: 'tokuzo', do: [['find', 'plank', [[14, 7], [-4, 14], [6, -3]]]], mon: 14 },
  // ---------- «Остров, где не садится солнце»: до вечернего фонаря и вечером
  n_quay: { at: [-7, 4, 0.4], look: 'yume', do: [['rush', [[-18, -3], [-5, -9], [5, 12]], 'cupcold']], mon: 12, gift: ['haste', 'heart'] },
  d_quay: { at: [-7, 4, 0.4], look: 'sota', do: [['lead', 5, 12], ['still', 7, [[5, 12]]]], mon: 14 },
  n_tea: { at: [-11, -2, 0.6], look: 'mats', do: [['find', 'quail', [[4, -7], [14, 1], [-16, 12]], { shy: true, leave: 'quailhid' }]], mon: 12, gift: ['calm', 'heart'] },
  d_tea: { at: [-11, -2, 0.6], look: 'waiter', do: [['find', ['mint', 'jasmine', 'honey'], [[14, 1], [17, 13], [-16, 12]]]], mon: 14 },
  n_salt: { at: [-25, 13, 0.8], look: 'takuma', do: [['find', 'mirage', [[-7, 13], [-34, 2], [-16, 27]]]], mon: 14, gift: ['thorn', 'heart'] },
  d_salt: { at: [-25, 13, 0.8], look: 'momo', do: [['still', 7, [[-7, 13]]]], mon: 14 },
  n_palace: { at: [-5, 12, -0.4], look: 'patronB', do: [['fight', 24, 3, ['swordsman', 'assassin']], ['find', ['bowlhot', 'spoon', 'napkin'], [[26, 0], [13, 15], [8, -1]]]], mon: 18 },
  d_palace: { at: [-5, 12, -0.4], look: 'gin', do: [['find', 'shade', [[13, 15], [-18, 4], [8, -1]]]], mon: 14 },
  n_cape: { at: [4, 12, 0.8], look: 'isao', do: [['find', 'bottle', [[22, 14], [-4, 20], [-16, 6]]]], mon: 14 },
  d_cape: { at: [4, 12, 0.8], look: 'chiyo', do: [['still', 9, [[11, 26]]]], mon: 14, gift: ['spirit', 'heart'] },
  // ---------- «Лишняя чашка»: в Мисоке и на перевале — до Нового года и после, на склоне и у лестницы — как везде
  n_misoka: { at: [6, 11, -0.4], look: 'boyB', do: [['find', 'mitten', [[-5, -5], [19, 7], [-12, 12]]]], mon: 12 },
  d_misoka: { at: [6, 11, -0.4], look: 'haru', do: [['meet', [['fumio', -12, 12, 0.6], ['sen', 19, 7, -0.8], ['torvin', -5, -5, 0.4]]]], mon: 16 },
  n_slope: { at: [-7, 9, 0.8], look: 'tokuzo', do: [['find', 'paws', [[8, 7], [-14, 19]]], ['meet', [['pup', -18, 0, 0.6, '', true]]]], mon: 14, gift: ['hunter', 'heart'] },
  d_slope: { at: [8, 7, -1.2], look: 'waiter', do: [['find', ['firbent', 'firwide', 'firtiny'], [[-14, 19], [5, -7], [20, 29]]]], mon: 14 },
  n_stairs: { at: [-5, 17, 0.8], look: 'bunta', do: [['find', 'plate', [[0, 40], [3, 11], [0, -16]]]], miss: 'ab', mon: 14, gift: ['crit', 'heart'] },
  d_stairs: { at: [3, 11, -0.4], look: 'tatsuo', slow: true, do: [['lead', -1, -30]], mon: 16 },
  n_peak: { at: [9, 7, 0.4], look: 'ingrid', do: [['rush', [[18, 13], [-4, 16], [-16, 8]], 'lampoff']], mon: 14, gift: ['stone', 'heart'] },
  d_peak: { at: [9, 7, 0.4], look: 'kiku', do: [['still', 9, [[14, -2]]]], mon: 16 },
  // ---------- «Все смотрят вверх»: до салюта и после
  n_meadow: { at: [22, 13, -0.8], look: 'una', do: [['find', 'ring', [[-6, -26], [-25, 3], [-10, 18]]]], mon: 14, gift: ['spirit', 'heart'] },
  d_meadow: { at: [22, 13, -0.8], look: 'heizo', do: [['find', 'shellcase', [[14, -25], [-14, -8], [-10, 18], [0, -15]]]], mon: 14 },
  n_den: { at: [1, 13, 0.4], look: 'boyA', do: [['find', 'mound', [[-14, 9], [15, 1], [8, -13]]]], mon: 14, gift: ['crit', 'heart'] },
  d_den: { at: [1, 13, 0.4], look: 'ingrid', do: [['find', 'cat', [[-14, 9], [8, -13], [21, 6]], { shy: true, cats: [0, 1, 4] }]], mon: 14 },
};
for (const id in DUSK) { const [when, place] = id.split('_'); Object.assign(DUSK[id], { id, place, night: when === 'n' }); }
const ALL = Object.values(DUSK), here = (place) => ALL.filter((D) => D.place === place);
/** Просьба не дождалась: ночь кончилась раньше. */
export const GONE = -2;

const key = (D, s, i) => `${D.id}_${s}${i}`, lead = (D) => D.do[0][0] === 'lead';
const pts = ([kind, a, b, c]) => (kind === 'find' || kind === 'order' ? b : kind === 'still' ? b : kind === 'rush' ? a : kind === 'meet' ? a.map((m) => [m[1], m[2]]) : [[a, b]]);
const count = (T, D) => { const s = T.q[D.id], st = D.do[s]; return st ? pts(st).filter((_, i) => T.f[key(D, s, i)]).length : 0; };
const ready = (S, D, s) => { const st = D.do[s]; return !!st && (st[0] === 'fight' ? S.campOf(D.id) === 2 : st[0] !== 'lead' && count(S.T, D) >= pts(st).length); };
/** Эта просьба сейчас возможна: ночная — пока темно, дневная — когда светло. */
const now = (S, D) => turned(S, D.place) !== D.night && (!D.open || D.open(S)) && S.q(D.id) !== GONE;
/** Обычные задания, которые можно взять и начать только в темноте: стоят в places.js, а с ночью уходят, как ночные просьбы. safe — с этого шага свет им уже не помеха, gone — что стало без Яоми: О-Рин увидела свет и пришла домой сама. */
const DARK = { crane: { id: 'crane', place: 'village', night: true, safe: 1, gone: (S) => { S.f.rinHome = 1; } } };
/** Эту ночь ещё можно потерять: дело не сделано, а место в темноте. */
const waits = (S, D) => { const q = S.q(D.id); return D.night && !turned(S, D.place) && (!D.open || D.open(S)) && q !== -1 && q !== GONE && !(q >= D.safe); };
/** Задание пропадёт, когда здесь станет светло: для подписи «пока темно». */
export const nightly = (S, id) => !!(DUSK[id]?.night || (DARK[id] && waits(S, DARK[id])));
/** Фонарь только что загорелся: начатое в темноте уходит. В старых сохранениях, где свет уже горел, начатое можно закончить. */
export function lapse(S, place) { for (const D of Object.values(DARK)) if (D.place === place && S.q(D.id) >= 0 && S.q(D.id) < D.safe) { S.f[D.id + 'Late'] = 1; S.drop(D.id, GONE); } }
/** Ещё не взята, и о ней уже можно узнать. */
export const offered = (S, D) => now(S, D) && S.q(D.id) === undefined;

// ---------------------------------------------------------------- кто и что стоит в местах
/** Расставляет просьбы места: дописывает places.js. */
export function settleDusk(place, P) {
  P.camps ||= {};
  for (const D of here(place)) {
    const { id } = D, [x, z, f = 0] = D.at, q = (S) => S.q(id), walks = lead(D), one = D.do.length === 1;
    const talk = (S) => { const s = q(S); return s === undefined ? id + '_ask' : s === -1 ? (S.f[id] && TEXT.talks[`${id}_after${S.f[id]}`] ? `${id}_after${S.f[id]}` : id + '_after') : s >= D.do.length ? id + '_end' : id + '_wait'; };
    const giver = (at, when) => P.folk.push({ id, look: 'q:' + id, job: D.job, x: at[0], z: at[1], f: at[2] ?? f, when: (S) => now(S, D) && when(S), talk });
    if (walks) { giver([x, z], (S) => q(S) === undefined || (q(S) === 0 && S.T.tail !== id)); giver([D.do[0][1] + (one ? 0 : 1.6), D.do[0][2]], (S) => (q(S) > 0 || (q(S) === -1 && !D.gone))); } else giver([x, z], (S) => !(D.gone && q(S) === -1));   // отстал по дороге — ждёт там, откуда его повели
    D.do.forEach((st, s) => {
      const [kind, a] = st, o = st[3] || {}, on = (S) => now(S, D) && q(S) === s;
      if (kind === 'fight') { P.camps[id] = { x: a, z: st[2], foes: st[3], when: () => false, ...(TEXT.talks[key(D, s, 0)] ? { done: (S) => S.say(key(D, s, 0)) } : {}) }; return; }
      if (kind === 'lead') return;
      if (kind === 'meet') { a.forEach(([look, mx, mz, mf = 0, job, critter], i) => P.folk.push({ id: key(D, s, i), look: critter ? look : 'q:' + key(D, s, i), x: mx, z: mz, f: mf, ...(job ? { job } : {}), ...(critter ? { critter } : {}), when: (S) => now(S, D) && (q(S) >= s || q(S) === -1), talk: () => key(D, s, i) })); return; }
      const look = kind === 'still' ? st[3] || 'ring' : kind === 'rush' ? st[2] : a, touch = kind === 'find' || kind === 'order';
      pts(st).forEach(([mx, mz], i) => {
        const k = key(D, s, i), L = Array.isArray(look) ? look[i] : look, more = { dusk: true, x: mx, z: mz, n: i, ...(o.size ? { size: o.size[i] } : {}), ...(o.cats ? { coat: o.cats[i] } : {}) };
        P.marks.push({ id: k, nick: TEXT.marks[`${id}_${i}`] ? `${id}_${i}` : id, look: L, ...more, ...(touch ? { r: 2.1, talk: kind === 'order' ? (S) => (count(S.T, D) === i ? k : id + '_wrong') : k } : { r: -1 }), ...(o.shy ? { calm: true, shy: true } : {}), when: (S) => on(S) && !S.f[k] });
        const stay = kind === 'rush' ? (look === 'lampoff' ? 'lampon' : '') : kind === 'order' ? (L === 'frog' ? 'frogon' : '') : o.leave; if (stay) P.marks.push({ id: k + 'x', look: stay, ...more, r: -1, when: (S) => now(S, D) && !!S.f[k] && (q(S) >= s || q(S) === -1) });
      });
    });
  }
}
/** Как одеты те, кто просит и кого ищут: [имя облика, чья фигура, номер наряда]. Краски подбирает models.js. */
export const coats = ALL.flatMap((D, n) => [['q:' + D.id, D.look, n], ...D.do.flatMap((st, s) => (st[0] === 'meet' ? st[1].map((m, i) => (m[5] ? null : ['q:' + key(D, s, i), m[0], n * 3 + i + 7])) : []))]).filter(Boolean);
/** Тех, кого ведут, видно в каждом месте, пока они идут следом. */
export const followers = ALL.filter(lead).map((D) => ({ id: D.id, look: 'q:' + D.id, x: 0, z: 0, tail: true, when: (S) => S.T.tail === D.id, talk: () => D.id + '_way' }));
/** Куда их ведут и что они там скажут: [место, x, z, разговор]. */
export const homes = Object.fromEntries(ALL.filter(lead).map((D) => [D.id, [D.place, D.do[0][1], D.do[0][2], D.id + (D.do.length === 1 ? '_end' : '_there')]]));
export const slow = (id) => !!DUSK[id]?.slow;

// ---------------------------------------------------------------- где что делать: для where.js
export const duskWhere = Object.fromEntries(ALL.map((D) => [D.id, Array(D.do.length + (lead(D) && D.do.length === 1 ? 0 : 1)).fill(D.place)]));
export const duskAim = Object.fromEntries(ALL.map((D) => [D.id, [...D.do.map((st, s) => {
  const [kind] = st, P = pts(st); return kind === 'fight' ? '@' + D.id : kind === 'lead' ? `${st[1]},${st[2]}` : kind === 'rush' ? D.id : kind === 'still' ? P.map(([x, z], i) => `${x},${z}?${key(D, s, i)}`).join(' ') : P.map((_, i) => key(D, s, i) + (kind === 'meet' ? '?' + key(D, s, i) : '')).join(' ');
}), ...(lead(D) && D.do.length === 1 ? [] : [D.id])]]));
/** Куда вести прямо сейчас, если это зависит не только от шага: бегом — к следующему, отставшего — найти там, где он ждёт. */
export function duskTo(w, id) { const D = DUSK[id], T = w.tale; return !D || T.place !== D.place ? null : w.rush?.id === id ? [rushTo(w)] : lead(D) && T.q[id] === 0 && T.tail !== id ? [[D.at[0], D.at[1]]] : null; }
/** Знаки на карте: у кого здесь можно взять просьбу. */
export const duskPins = (S) => here(S.T.place).filter((D) => offered(S, D) && S.T.poi[D.id]).map((D) => [D.at[0], D.at[1], '?', D.id]);
/** Сколько таких просьб в месте ещё не взято, если о них уже известно. */
export const duskAsks = (T, place) => { const S = { T, f: T.f, lit: (id) => !!T.lit[id], q: (id) => T.q[id] }; return here(place).filter((D) => offered(S, D) && T.poi[D.id]).length; };

// ---------------------------------------------------------------- дела
/** Шаг начинается: выходят враги, бежит время, кто-то пошёл следом. */
function start(S, D, s) {
  const st = D.do[s]; if (!st) return;
  if (st[0] === 'fight') S.camp(D.id); else if (st[0] === 'lead') S.tail(D.id); else if (st[0] === 'rush') S.hurry(D.id);
}
const finish = (D, how) => (S) => { if (how) S.f[D.id] = how; if (lead(D) && S.T.tail === D.id) S.tail(''); S.end(D.id, []); if (D.mon) S.coin(D.mon); if (D.gift) S.gift(...D.gift); };
const deeds = {};
for (const D of ALL) {
  const { id } = D, talks = TEXT.talks, asks = talks[id + '_end']?.at(-1)?.ask;
  deeds[id + '_ask'] = (S) => { if (lead(D) && S.T.tail) return 'tailBusy'; S.begin(id); start(S, D, 0); return null; };
  if (D.do[0][0] === 'rush') deeds[id + '_wait'] = (S) => { if (S.q(id) === 0) S.hurry(id); };
  if (lead(D)) deeds[id + '_wait'] = (S) => { if (S.q(id) !== 0) return null; if (S.T.tail) return 'tailBusy'; S.tail(id); return null; };
  if (lead(D) && D.do.length > 1) deeds[id + '_there'] = (S) => { S.tail(''); S.to(id, 1); start(S, D, 1); };
  D.do.forEach((st, s) => { if (['find', 'order', 'meet'].includes(st[0])) pts(st).forEach((_, i) => { deeds[key(D, s, i)] = (S) => { if (S.q(id) === s) S.f[key(D, s, i)] = 1; }; }); if (st[0] === 'order') deeds[id + '_wrong'] = (S) => { pts(st).forEach((_, i) => { S.f[key(D, s, i)] = 0; }); }; });
  if (asks) { for (const [, to] of asks) if (!(D.miss || '').includes(to.slice(-1))) deeds[to] = finish(D, to.slice(-1)); } else deeds[id + '_end'] = finish(D);
}
/** Набор для tale.js и story.js: что считать, что происходит само. */
export const DUSKS = {
  need: {}, count: Object.fromEntries(ALL.map((D) => [D.id, (T) => count(T, D)])), deeds,
  auto(S) {
    for (const D of Object.values(DARK)) { if (S.q(D.id) === undefined && turned(S, D.place)) S.drop(D.id, GONE); if (S.q(D.id) === GONE) D.gone(S); }
    for (const D of ALL) {
      const s = S.q(D.id); if (s === -1 || s === GONE) continue;
      if (D.night && turned(S, D.place)) { S.drop(D.id, GONE); continue; }
      if (!D.night && s === undefined && offered(S, D) && !S.T.poi[D.id]) { S.T.poi[D.id] = 1; if (S.T.place === D.place) S.note('dayAsk'); }
      if (s >= 0 && ready(S, D, s)) { S.to(D.id, s + 1); start(S, D, s + 1); }
    }
  },
};

// ---------------------------------------------------------------- круги, где надо постоять, и дела на время
/** Сколько времени ещё есть на бег и сколько уже простояла: от 0 до 1. */
export const haste = (w) => w.rush.t / w.rush.len, poise = (w) => w.sit.t / w.sit.len;
/** Время пошло: на бег его хватает, на шаг — нет. */
export function hurry(w, S, id) {
  const D = DUSK[id], P = pts(D.do[0]); let len = 0, at = D.at; for (const p of P) { len += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } P.forEach((_, i) => { S.f[key(D, 0, i)] = 0; });
  w.rush = { id, i: 0, t: 0, len: len / 6.4 * 1.75 + 2 }; w.rush.t = w.rush.len;
}
export const rushTo = (w) => { const { id, i } = w.rush; return pts(DUSK[id].do[0])[i]; };
/** Каждый шаг у хозяина истории. us — живые героини. */
export function stepDusk(w, S, us, emit) {
  for (const D of here(S.T.place)) if (offered(S, D) && !S.T.poi[D.id] && us.some((h) => Math.hypot(h.x - D.at[0], h.z - D.at[1]) < NEAR)) S.T.poi[D.id] = 1;
  const r = w.rush; if (r && S.q(r.id) !== 0) w.rush = null; else if (r) {
    r.t -= STEP; const D = DUSK[r.id], all = pts(D.do[0]), [x, z] = all[r.i];
    if (us.some((h) => Math.hypot(h.x - x, h.z - z) < 2)) { S.f[key(D, 0, r.i)] = 1; r.i++; emit(w, 'kindle', { x, z }); if (r.i >= all.length) { w.rush = null; S.note('rushDone'); } else S.note('rushLeft', all.length - r.i); }
    else if (r.t <= 0) { w.rush = null; all.forEach((_, i) => { S.f[key(D, 0, i)] = 0; }); S.note('rushLate'); }
  }
  let sits = null; for (const D of here(S.T.place)) { const s = S.q(D.id), st = D.do[s]; if (!st || st[0] !== 'still' || !now(S, D)) continue; pts(st).forEach(([x, z], i) => { if (S.f[key(D, s, i)] || sits) return; const h = us.find((q) => Math.hypot(q.x - x, q.z - z) < 1.9); if (h) sits = { k: key(D, s, i), h, len: st[1] }; }); }
  if (!sits || !(w.quiet > 0.7)) { w.sit = null; return; }
  const { k, h, len } = sits; if (w.sit?.k !== k) w.sit = { k, t: 0, len };
  if (h.st !== 'idle' || Math.hypot(h.vx, h.vz) > 0.4) { if (w.sit.t > 1.2) S.note('sitFail'); w.sit.t = 0; return; }
  w.sit.t += STEP; if (w.sit.t >= len) { S.f[k] = 1; w.sit = null; S.say(k); }
}

// ---------------------------------------------------------------- «Точно пора?»
/** Ночь вот-вот кончится, а здесь ещё ждут. Возвращает имя разговора или null, если терять нечего. how — чем кончится ночь: lamp, salute, year; next — какой разговор идёт дальше. В имени сказано всё, поэтому гостья сети видит то же самое. */
export function askDusk(S, places, how, next) {
  const left = [...ALL, ...Object.values(DARK)].filter((D) => places.includes(D.place) && waits(S, D)); return left.length ? `dusk:${how}:${next}:${left.map((D) => D.id + (S.q(D.id) >= 0 ? '+' : '')).join('.')}` : null;
}
export const isDusk = (id) => /^dusk:/.test(id || '');
export function duskTalk(id) {
  if (id === 'dusk:light') return [(S) => S.light()]; const [, how, next, list] = id.split(':'), D = TEXT.dusk, L = list.split('.'), took = L.filter((k) => k.endsWith('+')).map((k) => TEXT.quests[k.slice(0, -1)].name), more = L.length - took.length;
  return [{ who: D.who[how], text: [D.text[how], took.length ? D.took(took.map((s) => `«${s}»`).join(', ')) : '', more ? D.more(more, took.length > 0) : ''].filter(Boolean).join(' '), dusk: true, ask: [[D.wait[how], null], [D.go[how], next === 'light' ? 'dusk:light' : next]] }];
}

// ---------------------------------------------------------------- как выглядят находки
const G = [1, 0.8, 0.36], W = [0.42, 0.28, 0.18], P = [0.96, 0.93, 0.84], R = [0.86, 0.2, 0.16], I = [0.5, 0.52, 0.6], N = [0.36, 0.62, 0.3], K = [0.1, 0.09, 0.12];
/** Из чего сложена находка: [фигура, x, y, z, ширина, высота, глубина, цвет, свет, поворот, наклон]. */
const BITS = {
  clap: [['cyl', 0, 0.5, 0, 0.14, 1, 0.14, W], ['box', -0.12, 1.1, 0, 0.16, 0.5, 0.12, [0.7, 0.48, 0.28], 0.25, 0, 0.3], ['box', 0.14, 1.1, 0, 0.16, 0.5, 0.12, [0.7, 0.48, 0.28], 0.25, 0, -0.3], ['sph', 0, 1.42, 0, 0.12, 0.12, 0.12, R, 0.5]],
  nail: [['cyl', 0, 0.34, 0, 0.09, 0.62, 0.09, I, 0.5, 0, 0.5], ['cyl', -0.15, 0.62, 0, 0.26, 0.07, 0.26, [0.72, 0.76, 0.86], 0.7, 0, 0.5], ['sph', 0.2, 0.05, 0, 0.7, 0.12, 0.5, K]],
  paws: [0, 1, 2, 3].flatMap((i) => [['sph', i * 0.5 - 0.8, 0.03, i % 2 ? 0.18 : -0.18, 0.24, 0.05, 0.2, [0.24, 0.17, 0.12], 0.2], ...[-1, 0, 1].map((k) => ['sph', i * 0.5 - 0.62, 0.03, (i % 2 ? 0.18 : -0.18) + k * 0.09, 0.09, 0.05, 0.07, [0.3, 0.2, 0.14], 0.3])]),
  paint: [['cyl', 0, 0.2, 0, 0.5, 0.36, 0.5, [0.72, 0.68, 0.62]], ['cyl', 0, 0.4, 0, 0.4, 0.04, 0.4, [0.2, 0.26, 0.66], 0.6], ['cyl', 0.2, 0.62, 0, 0.05, 0.6, 0.05, W, 0.1, 0, -0.5], ['cone', 0.36, 0.92, 0, 0.12, 0.2, 0.12, P, 0.4]],
  hat: [['cone', 0, 0.42, 0, 1.1, 0.5, 1.1, [0.86, 0.68, 0.36], 0.2], ['cyl', 0, 0.2, 0, 1.16, 0.05, 1.16, [0.7, 0.52, 0.28], 0.1], ['cyl', 0, 0.4, 0, 0.66, 0.06, 0.66, R, 0.3]],
  postbox: [['cyl', 0, 0.6, 0, 0.16, 1.2, 0.16, W], ['box', 0, 1.36, 0, 0.62, 0.52, 0.42, R, 0.35], ['box', 0, 1.44, 0.22, 0.4, 0.06, 0.03, K], ['tap', 0, 1.7, 0, 0.8, 0.2, 0.6, W]],
  carrot: [['cone', 0, 0.36, 0, 0.26, -0.7, 0.26, [1, 0.5, 0.14], 0.5], ['cone', 0, 0.86, 0, 0.24, 0.36, 0.24, N, 0.3]],
  bucket: [['tap', 0, 0.32, 0, 0.62, -0.62, 0.62, W, 0.05], ['cyl', 0, 0.62, 0, 0.56, 0.04, 0.56, [0.4, 0.66, 0.9], 0.6], ['cyl', 0, 0.2, 0, 0.6, 0.06, 0.6, I, 0.2]],
  buttons: [['cyl', -0.22, 0.06, 0, 0.3, 0.08, 0.3, R, 0.5], ['cyl', 0.16, 0.06, 0.2, 0.3, 0.08, 0.3, G, 0.6], ['cyl', 0.2, 0.06, -0.24, 0.3, 0.08, 0.3, [0.3, 0.5, 0.9], 0.5]],
  fan: [-2, -1, 0, 1, 2].map((k) => ['box', k * 0.17, 0.66 - Math.abs(k) * 0.05, 0, 0.2, 0.7, 0.03, k % 2 ? P : R, 0.4, 0, -k * 0.3]),
  wig: [['sph', 0, 0.42, 0, 0.62, 0.56, 0.62, K, 0.05], ['sph', 0, 0.8, -0.1, 0.3, 0.3, 0.42, K, 0.05], ['box', 0, 0.72, 0.1, 0.5, 0.07, 0.1, G, 0.7], ['cyl', 0, 0.1, 0, 0.3, 0.2, 0.3, W]],
  moustache: [['cyl', 0, 0.4, 0, 0.12, 0.8, 0.12, W], ['sph', -0.2, 0.86, 0, 0.42, 0.16, 0.12, K, 0.1, 0, 0.3], ['sph', 0.2, 0.86, 0, 0.42, 0.16, 0.12, K, 0.1, 0, -0.3]],
  board: [['cyl', -0.6, 0.9, 0, 0.12, 1.8, 0.12, W], ['cyl', 0.6, 0.9, 0, 0.12, 1.8, 0.12, W], ['box', 0, 1.3, 0, 1.4, 1, 0.08, [0.5, 0.36, 0.24], 0.1]],
  boardon: [['cyl', -0.6, 0.9, 0, 0.12, 1.8, 0.12, W], ['cyl', 0.6, 0.9, 0, 0.12, 1.8, 0.12, W], ['box', 0, 1.3, 0, 1.4, 1, 0.08, [0.5, 0.36, 0.24], 0.1], ['box', 0, 1.32, 0.07, 0.8, 0.86, 0.03, P, 0.45], ['sph', 0, 1.46, 0.1, 0.34, 0.34, 0.03, R, 0.5], ['box', 0, 1.04, 0.1, 0.5, 0.07, 0.03, K]],
  bowlhot: [['tap', 0, 0.56, 0, 0.56, -0.34, 0.56, R, 0.25], ['cyl', 0, 0.74, 0, 0.5, 0.04, 0.5, [1, 0.82, 0.5], 0.7], ['box', 0, 0.2, 0, 0.7, 0.4, 0.7, W]],
  cupcold: [['cyl', 0, 0.62, 0, 0.36, 0.44, 0.36, [0.6, 0.84, 0.95], 0.5], ['box', 0.04, 0.86, 0, 0.16, 0.14, 0.16, [0.95, 0.98, 1], 0.7, 0.4], ['box', 0, 0.2, 0, 0.7, 0.4, 0.7, W]],
  keygold: [['cyl', 0, 0.5, 0, 0.08, 0.7, 0.08, G, 0.7], ['cyl', 0, 0.94, 0, 0.3, 0.08, 0.3, G, 0.8, 0, 1.57], ['box', 0.12, 0.24, 0, 0.18, 0.08, 0.06, G, 0.7], ['sph', -0.12, 0.8, 0.06, 0.2, 0.14, 0.08, R, 0.5], ['sph', 0.12, 0.8, 0.06, 0.2, 0.14, 0.08, R, 0.5]],
  keysmall: [['cyl', 0, 0.4, 0, 0.05, 0.42, 0.05, [0.8, 0.86, 0.95], 0.6], ['cyl', 0, 0.66, 0, 0.18, 0.06, 0.18, [0.8, 0.86, 0.95], 0.7, 0, 1.57], ['box', 0.07, 0.24, 0, 0.1, 0.05, 0.04, [0.8, 0.86, 0.95], 0.6]],
  keyrust: [['cyl', 0, 0.5, 0, 0.12, 0.8, 0.12, [0.62, 0.34, 0.18], 0.35], ['cyl', 0, 1, 0, 0.4, 0.12, 0.4, [0.62, 0.34, 0.18], 0.35, 0, 1.57], ['box', 0.2, 0.2, 0, 0.3, 0.14, 0.1, [0.7, 0.4, 0.2], 0.4]],
  corner: [['sph', 0, 0.1, 0, 1.6, 0.2, 1.4, K], ['sph', 0, 0.6, 0, 0.9, 1.1, 0.8, [0.05, 0.04, 0.08]], ['sph', -0.14, 0.86, 0.36, 0.1, 0.07, 0.06, [0.5, 1, 0.5], 1], ['sph', 0.14, 0.86, 0.36, 0.1, 0.07, 0.06, [0.5, 1, 0.5], 1]],
  pan: [['cyl', 0, 0.5, 0, 0.8, 0.1, 0.8, [0.9, 0.5, 0.24], 0.45, 0, 1.2], ['cyl', 0.5, 0.26, 0, 0.08, 0.6, 0.08, W, 0.05, 0, 0.9]],
  dollwar: [['sph', 0, 0.7, 0, 0.3, 0.3, 0.28, [0.98, 0.86, 0.78], 0.3], ['tap', 0, 0.34, 0, 0.46, 0.5, 0.36, [0.24, 0.34, 0.7], 0.2], ['cone', 0, 0.94, 0, 0.36, 0.2, 0.36, G, 0.5], ['box', 0.28, 0.6, 0, 0.04, 0.7, 0.04, P, 0.4]],
  dolleye: [['sph', 0, 0.7, 0, 0.32, 0.32, 0.28, [0.98, 0.86, 0.78], 0.3], ['tap', 0, 0.34, 0, 0.5, 0.5, 0.4, [0.92, 0.4, 0.5], 0.25], ['sph', 0, 0.86, -0.04, 0.34, 0.16, 0.3, K], ['sph', 0.07, 0.72, 0.14, 0.07, 0.07, 0.04, K]],
  hare: [['sph', 0, 0.32, 0, 0.42, 0.5, 0.36, [0.9, 0.86, 0.8], 0.25], ['sph', 0, 0.68, 0.02, 0.32, 0.3, 0.28, [0.9, 0.86, 0.8], 0.25], ['sph', -0.1, 1, 0, 0.1, 0.4, 0.08, [0.95, 0.76, 0.76], 0.25, 0, 0.3], ['sph', 0.1, 1, 0, 0.1, 0.4, 0.08, [0.95, 0.76, 0.76], 0.25, 0, -0.3], ['sph', 0, 1.02, 0, 0.12, 0.12, 0.1, R, 0.4]],
  horn: [['cone', 0, 0.8, 0, 0.42, 1, 0.42, [0.9, 0.84, 0.68], 0.35, 0, 2], ['cyl', 0, 0.3, 0, 0.12, 0.6, 0.12, W], ['cyl', 0.2, 0.86, 0, 0.3, 0.08, 0.3, G, 0.6, 0, 2]],
  drumlet: [['cyl', 0, 0.62, 0, 0.9, 0.7, 0.9, R, 0.15], ['cyl', 0, 0.99, 0, 0.8, 0.04, 0.8, P, 0.4], ['box', -0.3, 0.14, 0, 0.12, 0.3, 0.6, W], ['box', 0.3, 0.14, 0, 0.12, 0.3, 0.6, W]],
  flagon: [['cyl', 0, 1.4, 0, 0.09, 2.8, 0.09, W], ['box', 0.42, 2.2, 0, 0.8, 1, 0.04, [0.3, 0.42, 0.8], 0.25], ['sph', 0.42, 2.24, 0.04, 0.34, 0.34, 0.03, P, 0.5]],
  shard: [['box', 0, 0.36, 0, 0.14, 0.72, 0.05, [0.76, 0.84, 0.95], 0.6, 0.4, 0.3], ['box', 0.3, 0.05, 0.1, 0.5, 0.04, 0.12, [0.76, 0.84, 0.95], 0.5, 0.8]],
  ledger: [['box', 0, 0.3, 0, 0.9, 0.6, 0.6, W], ['box', -0.2, 0.64, 0, 0.42, 0.05, 0.5, P, 0.5, 0, 0.1], ['box', 0.2, 0.64, 0, 0.42, 0.05, 0.5, P, 0.5, 0, -0.1], ['cyl', 0.3, 0.8, 0.1, 0.03, 0.36, 0.03, K, 0.1, 0, 0.5]],
  cuptray: [['box', 0, 0.3, 0, 1.1, 0.08, 0.6, [0.5, 0.16, 0.14], 0.1], ...[-0.34, 0, 0.34].map((x) => ['cyl', x, 0.46, 0, 0.22, 0.24, 0.22, x > 0.1 ? [0.5, 0.5, 0.48] : P, x > 0.1 ? 0.1 : 0.45])],
  beads: [['cyl', 0, 0.8, 0, 0.1, 1.6, 0.1, W], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['sph', 0.05 + Math.sin(i * 0.785) * 0.28, 1.16 + Math.cos(i * 0.785) * 0.34, 0.08, 0.14, 0.14, 0.14, [0.7, 0.36, 0.2], 0.4])],
  radish: [['cone', 0, 0.42, 0, 0.36, -0.8, 0.36, [0.98, 0.98, 0.95], 0.45], ['cone', -0.1, 1, 0, 0.16, 0.44, 0.16, N, 0.3, 0, 0.3], ['cone', 0.1, 1, 0, 0.16, 0.44, 0.16, N, 0.3, 0, -0.3]],
  saltbag: [['sph', 0, 0.34, 0, 0.7, 0.66, 0.6, [0.86, 0.82, 0.74], 0.15], ['cyl', 0, 0.72, 0, 0.24, 0.16, 0.24, R, 0.3], ['sph', 0.34, 0.06, 0.2, 0.3, 0.1, 0.24, [1, 1, 1], 0.6]],
  grain: [0, 1, 2, 3, 4, 5, 6].map((i) => ['sph', Math.sin(i * 2.4) * 0.24, 0.08 + (i % 3) * 0.06, Math.cos(i * 2.4) * 0.2, 0.14, 0.1, 0.1, [1, 0.8, 0.4], 0.6]),
  sack: [['sph', 0, 0.4, 0, 0.84, 0.8, 0.7, [0.8, 0.72, 0.56], 0.12], ['cone', 0, 0.86, 0, 0.36, 0.26, 0.36, [0.8, 0.72, 0.56], 0.12], ['cyl', 0, 0.76, 0, 0.3, 0.07, 0.3, R, 0.3]],
  pin: [['cyl', 0, 0.4, 0, 0.04, 0.8, 0.04, G, 0.8, 0, 0.4], ['sph', -0.16, 0.8, 0, 0.2, 0.2, 0.2, R, 0.6], ['sph', -0.28, 0.66, 0, 0.1, 0.1, 0.1, [1, 0.96, 0.9], 0.7]],
  plank: [['box', 0, 0.1, 0, 1.3, 0.08, 0.34, [0.62, 0.44, 0.28], 0.2, 0.4], ['box', 0.1, 0.16, 0, 0.7, 0.03, 0.08, P, 0.5, 0.4]],
  mint: [0, 1, 2, 3, 4].map((i) => ['sph', Math.sin(i * 1.26) * 0.2, 0.3 + (i % 2) * 0.2, Math.cos(i * 1.26) * 0.2, 0.26, 0.12, 0.22, [0.4, 0.9, 0.5], 0.4]),
  jasmine: [['sph', 0, 0.36, 0, 0.7, 0.6, 0.7, [0.2, 0.44, 0.24], 0.1], ...[0, 1, 2, 3, 4, 5].map((i) => ['sph', Math.sin(i) * 0.3, 0.44 + (i % 3) * 0.14, Math.cos(i) * 0.3, 0.14, 0.14, 0.14, [1, 1, 0.92], 0.8])],
  honey: [['cyl', 0, 0.34, 0, 0.5, 0.56, 0.5, [1, 0.66, 0.16], 0.6], ['cyl', 0, 0.68, 0, 0.56, 0.12, 0.56, P, 0.2], ['cyl', 0.16, 0.94, 0, 0.05, 0.5, 0.05, W, 0.05, 0, -0.3]],
  spoon: [['cyl', 0, 0.44, 0, 0.05, 0.7, 0.05, G, 0.7, 0, 0.4], ['sph', -0.2, 0.84, 0, 0.24, 0.3, 0.1, G, 0.8, 0, 0.4]],
  napkin: [['cone', 0, 0.3, 0, 0.6, 0.56, 0.2, [1, 1, 1], 0.5], ['cone', -0.24, 0.24, 0, 0.3, 0.44, 0.14, [1, 0.94, 0.9], 0.45, 0, 0.5], ['cone', 0.24, 0.24, 0, 0.3, 0.44, 0.14, [1, 0.94, 0.9], 0.45, 0, -0.5]],
  bottle: [['cyl', 0, 0.34, 0, 0.32, 0.6, 0.32, [0.36, 0.72, 0.6], 0.4, 0, 0.3], ['cyl', -0.16, 0.76, 0, 0.13, 0.3, 0.13, [0.36, 0.72, 0.6], 0.4, 0, 0.3], ['cyl', 0, 0.34, 0.06, 0.12, 0.4, 0.26, P, 0.7, 0, 0.3]],
  mitten: [['sph', 0, 0.5, 0, 0.42, 0.56, 0.2, R, 0.4], ['sph', 0.24, 0.46, 0, 0.18, 0.3, 0.16, R, 0.4, 0, -0.5], ['cyl', 0, 0.2, 0, 0.36, 0.2, 0.22, [1, 1, 1], 0.45]],
  firbent: [['cyl', 0.1, 0.4, 0, 0.16, 0.8, 0.16, W, 0, 0, 0.2], ['cone', -0.02, 1, 0, 1.2, 1, 1.2, [0.18, 0.42, 0.28], 0.12, 0, 0.2], ['cone', -0.3, 1.7, 0, 0.9, 1, 0.9, [0.2, 0.48, 0.3], 0.14, 0, 0.45], ['sph', -0.62, 2.2, 0, 0.14, 0.14, 0.14, [0.9, 0.96, 1], 0.5]],
  firwide: [['cyl', 0, 0.3, 0, 0.24, 0.6, 0.24, W], ['cone', 0, 1, 0, 2.2, 1.2, 2.2, [0.16, 0.42, 0.26], 0.12], ['cone', 0, 1.8, 0, 1.6, 1.2, 1.6, [0.2, 0.5, 0.3], 0.14], ['cone', 0, 2.6, 0, 1, 1.1, 1, [0.24, 0.56, 0.34], 0.16]],
  firtiny: [['cyl', 0, 0.12, 0, 0.1, 0.24, 0.1, W], ['cone', 0, 0.44, 0, 0.56, 0.5, 0.56, [0.24, 0.6, 0.34], 0.25], ['cone', 0, 0.74, 0, 0.36, 0.4, 0.36, [0.3, 0.7, 0.4], 0.3]],
  plate: [['box', 0, 0.5, 0, 0.12, 1, 0.12, [0.5, 0.5, 0.54]], ['box', 0, 1.1, 0, 0.9, 0.5, 0.1, [0.62, 0.62, 0.66], 0.1], ['box', 0, 1.18, 0.06, 0.6, 0.06, 0.03, G, 0.8], ['box', 0, 1.02, 0.06, 0.4, 0.06, 0.03, G, 0.8]],
  shellcase: [['cyl', 0, 0.2, 0, 0.36, 0.7, 0.36, [0.8, 0.3, 0.26], 0.2, 0.6, 1.57], ['cyl', 0.34, 0.2, 0, 0.3, 0.04, 0.3, K, 0, 0, 1.57], ['cyl', -0.1, 0.2, 0, 0.38, 0.1, 0.38, G, 0.6, 0.6, 1.57]],
  lampoff: [['cyl', 0, 0.5, 0, 0.3, 1, 0.3, [0.42, 0.42, 0.48]], ['box', 0, 1.24, 0, 0.62, 0.5, 0.62, [0.2, 0.2, 0.26]], ['tap', 0, 1.62, 0, 0.9, 0.28, 0.9, [0.42, 0.42, 0.48]]],
  lampon: [['cyl', 0, 0.5, 0, 0.3, 1, 0.3, [0.42, 0.42, 0.48]], ['box', 0, 1.24, 0, 0.62, 0.5, 0.62, [1, 0.74, 0.36], 1], ['tap', 0, 1.62, 0, 0.9, 0.28, 0.9, [0.42, 0.42, 0.48], 0.2]],
};
const frog = (put, x, z, k, up, c) => { put('sph', x, 0.22 * k, z, 0.7 * k, 0.44 * k, 0.8 * k, c, 0.2); put('sph', x, 0.26 * k + up, z + 0.26 * k, 0.6 * k, 0.4 * k, 0.4 * k, c, 0.25); for (const s of [-1, 1]) { put('sph', x + s * 0.18 * k, 0.52 * k + up, z + 0.24 * k, 0.17 * k, 0.18 * k, 0.17 * k, [1, 0.92, 0.5], 0.7); put('sph', x + s * 0.18 * k, 0.54 * k + up, z + 0.33 * k, 0.07 * k, 0.1 * k, 0.05 * k, K); put('sph', x + s * 0.36 * k, 0.12 * k, z - 0.16 * k, 0.24 * k, 0.24 * k, 0.5 * k, c, 0.15); } };
/** Рисует находку ночной или дневной просьбы. false — такого вида здесь нет. */
export function drawDusk(put, m, time, up, glint) {
  const { x, z } = m, hid = m.shut || 0, B = BITS[m.look];
  if (B) { const y = ['nail', 'pin', 'keygold', 'keysmall', 'keyrust', 'mitten', 'spoon'].includes(m.look) ? 0.1 + Math.max(0, up) : 0, q = m.size || 1; for (const [s, a, b, c, w, h, d, col, em = 0, ry = 0, rx = 0] of B) put(s, x + a * q, y + b * q, z + c * q, w * q, h * q, d * q, col, em + (em > 0.3 ? glint * 0.25 : 0), ry, rx); return true; }
  switch (m.look) {
    case 'ring': for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + time * 0.3; put('sph', x + Math.sin(a) * 1.3, 0.05, z + Math.cos(a) * 1.3, 0.2, 0.05, 0.2, [1, 0.86, 0.5], 0.5 + 0.4 * Math.sin(time * 2 + i)); } return true;
    case 'bloom': { put('cyl', x, 0.4, z, 0.06, 0.8, 0.06, N, 0.1); for (const s of [-1, 1]) put('sph', x + s * 0.24, 0.24, z, 0.44, 0.08, 0.2, [0.2, 0.4, 0.24], 0.1, 0, s * 0.4); put('sph', x, 0.94, z, 0.24, 0.42, 0.24, [0.9, 0.95, 0.9], 0.5); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; put('sph', x + Math.sin(a) * 1.3, 0.04, z + Math.cos(a) * 1.3, 0.16, 0.05, 0.16, [0.8, 0.9, 1], 0.4 + 0.3 * Math.sin(time * 2 + i)); } return true; }
    case 'fly': for (let i = 0; i < 5; i++) { const a = time * (0.9 + i * 0.13) + i * 1.7, r = 0.3 + 0.2 * Math.sin(time + i); put('sph', x + Math.sin(a) * r, 0.7 + 0.35 * Math.sin(time * 1.3 + i * 2), z + Math.cos(a) * r, 0.11, 0.11, 0.11, [0.8, 1, 0.4], (1 - hid) * (0.6 + 0.4 * Math.sin(time * 4 + i * 2)) + 0.04); } return true;
    case 'frog': case 'frogon': case 'toad': frog(put, x, z, (m.size || 0.8) * (1 - hid * 0.5), m.look === 'frogon' ? 0.05 * Math.sin(time * 5 + x) : 0, m.look === 'toad' ? [0.56, 0.46, 0.3] : m.look === 'frogon' ? [0.5, 0.95, 0.4] : [0.3, 0.6, 0.3]); return true;
    case 'lily': { const k = 1 - hid * 0.75; put('cyl', x, 0.4, z, 0.07, 0.8, 0.07, N, 0.1); for (let i = 0; i < 6; i++) { const a = i * 1.047; put('sph', x + Math.sin(a) * 0.26 * k, 0.9, z + Math.cos(a) * 0.26 * k, 0.24, 0.16, 0.24, [1, 0.6, 0.76], 0.45 + glint * 0.2); } put('sph', x, 0.94, z, 0.18, 0.18, 0.18, G, 0.8); return true; }
    case 'quail': case 'quailhid': { const b = 0.02 * Math.sin(time * 2 + x), c = [0.66, 0.5, 0.34]; if (m.look === 'quailhid') { put('sph', x, 0.28 + b, z, 0.9, 0.56, 0.9, [0.3, 0.42, 0.76], 0.15); return true; } put('sph', x, 0.26 + b - hid * 0.16, z, 0.5, 0.44, 0.66, c, 0.2); put('sph', x, 0.52 + b - hid * 0.3, z + 0.26, 0.26, 0.26, 0.26, c, 0.22); put('cone', x, 0.5 + b - hid * 0.3, z + 0.44, 0.08, 0.14, 0.08, G, 0.5, 0, 1.57); return true; }
    case 'mirage': for (let i = 0; i < 7; i++) { const q = (time * 0.3 + i / 7) % 1; put('sph', x + Math.sin(i * 2.4 + time) * 0.9, 0.2 + q * 1.8, z + Math.cos(i * 1.7) * 0.7, 0.9 * (1 - q), 0.08, 0.5, [0.7, 0.9, 1], 0.6 * (1 - q)); } return true;
    default: return false;
  }
}
