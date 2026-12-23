// Летнее дополнение «Все смотрят вверх»: Тёплый луг, где решили снова устроить праздник. Попадают туда на тележке Нацу от большого фонаря Серебряной равнины.
// Здесь места, дела разговоров и всё, что двигает задания; слова — в text.js, игры праздника — festplay.js и dango.js, салюты — sky.js, как луг выглядит — festdraw.js.
// S.f.gang — что стало с шайкой: 'in' (на лугу), 'out' (прогнали). S.f.fest — сейчас вечер праздника, S.f.festDone — салют уже был. S.f.lampTone, S.f.sign, S.f.ram — что выбрала игрок: цвет фонарей, вывеска, где стоит баран.
import { FULL, ROWS, STAND } from './festdraw.js';
import { BREAKS, FORMS, TINTS, shellOf, shellsOf } from './sky.js';
import { TEXT } from './text.js';
import { askDusk } from './dusk.js';

/** Фитиль: после салюта ночь на лугу и в лагере кончится, поэтому сначала вопрос. */
const fuse = (S) => askDusk(S, ['meadow', 'den'], 'salute', 'fuseAsk') || 'fuseAsk';

const done = (S, id) => S.q(id) === -1, past = (S, id, n = 0) => S.q(id) === -1 || S.q(id) >= n, eve = (S) => !!S.f.fest;
const SUMMER = { area: 'fest', skin: 'fest', grass: [0.3, 0.5, 0.3], bloom: [0.5, 0.62, 1], trail: [0.82, 0.68, 0.48], air: [0.6, 0.8, 0.7], airLit: [1, 0.86, 0.5], scatter: [['tuft', 460], ['stalk', 60]] };

// ---------------------------------------------------------------- луг, который растёт
/** Что на лугу уже есть — одной строкой: по ней комната собирается заново. d — домик открыт, s — лавки, t — башня, z — стол Дзэнкити, r12345 — сколько рядов фонарей горит, дальше цвет, вывеска и вечер. */
export function grown(S) {
  return ['m', S.f.dangoOpen ? 'd' : '', done(S, 'dango') ? 's' : '', past(S, 'drum', 1) ? 't' : '', past(S, 'sal', 2) ? 'z' : '', past(S, 'lamps', 1) ? 'l' + ROWS.map((_, i) => ((S.f['row' + i] || 0) >= FULL ? 1 : 0)).join('') + (S.f.lampTone || 'gold')[0] : '', S.f.sign ? 'g' + S.f.sign : '', eve(S) || S.f.festDone ? 'e' : ''].filter(Boolean).join('.');
}
/** Те же вещи — предметами: их рисует festdraw.js. */
function meadowProps(code) {
  const has = (k) => code.split('.').includes(k), L = /(?:^|\.)l(\d+)(\w)/.exec(code), G = /(?:^|\.)g(\w+)/.exec(code), out = [];
  out.push(has('d') ? ['dangohouse', ...STAND] : ['dangoshut', ...STAND], has('t') ? ['yagura', 0, -2.2] : ['podium', 0, 1.4]);
  if (has('d')) out.push(['festbench', 20.4, 3.4, 0], ['jars', 20.4, -4.4], ['hydrangea', 10.2, -1.6], ['hydrangea', 9.8, -3.4]);
  if (has('s')) out.push(['feststall', -14, -5, 'mask'], ['feststall', -14.6, 2.6, 'fish'], ['feststall', -14, 10.4, 'ring'], ['festbench', -9.2, 6.4, 1], ['festbench', 9.4, 9.6, 1], ['festflag', -4.8, 24.6], ['festflag', 4.8, 24.6], ['hydrangea', -18.4, -1.2], ['hydrangea', -18.8, 6.6]);
  if (has('z')) out.push(['zentable', -9.4, -15.4], ['mortars', 0, -26.6], ['jars', -12.4, -16.4]);
  if (L) for (let i = 0; i < ROWS.length; i++) out.push(['festlamps', ...ROWS[i], i, L[1][i] === '1', { g: 'gold', r: 'red', b: 'blue' }[L[2]]]);
  out.push(['festgate', 0, 22.4, G ? G[1] : '']); if (has('e')) out.push(['mats', -6.4, -17.6], ['mats', 6.6, -18.4], ['mats', 13.6, -17.4], ['mats', -15.4, -21]); return out;
}
/** Кто зовёт на праздник: гость, где он стоит, когда может прийти. Приходят только те, кого Яоми уже знает. */
const kin = (id, x, z, f, ok, o = {}) => ({ id, look: id, x, z, f, feast: true, when: (S) => eve(S) && ok(S), talk: () => 'gu_' + id, ...o });
export const KIN = [
  kin('saburo', 6.6, 13, -1.4, () => true), kin('tsune', 7.8, 14.8, -2.2, () => true), kin('goro', -4.4, 13.4, 1.2, (S) => S.heard('goro0')), kin('tetsu', -8.6, 9.8, 1.4, (S) => S.heard('tetsu0')), kin('mitsu', -10.6, 4.4, -1.6, (S) => S.heard('mitsu0')), kin('rin', -10.2, 6, -2.4, (S) => S.f.rinHome),
  kin('tomoe', 3, 19.4, 0.4, (S) => S.f.tomoe === 'alive' && done(S, 'gatekeeper')), kin('hoshi', 10.6, -12.4, 2.6, (S) => S.heard('hoshi0')), kin('kiku', 11, -1, 1.2, (S) => S.heard('kiku0')), kin('yume', -7.4, -12.6, 2.2, (S) => S.heard('yume0')), kin('gen', 9.8, 7.2, 1.6, () => true, { job: 'sit' }),
  kin('jiro', 15.4, 6.6, 3, (S) => done(S, 'duel'), { look: 'ronin' }), kin('den', -18.6, -13.6, 2.4, (S) => S.heard('den0')), kin('umizo', 19, 7, -2.6, (S) => S.heard('umizo0')), kin('sen', 20.4, 8.2, -2.2, (S) => S.heard('sen0')), kin('tami', 11.8, 2.6, 2.8, (S) => S.heard('tami0')), kin('ito', -19.6, -6, 1.2, (S) => S.f.ito === 'alive'),
];
const RAM = { gate: [-6.4, 21.4, 0.6], tower: [6.8, 0.2, -1.2], house: [21.6, -1.6, -0.8] };
/** Рядом с кем Яоми смотрит салют: эти люди уже ждут её у реки и сидят там до утра. */
const near = (S, k) => S.f.beside === k && (S.q('lookup') === 3 || (eve(S) && !!S.f.festDone));
const gang = (S) => S.f.gang === 'in' && done(S, 'dango') && !near(S, 'gang'), close = (id, x, z, f, o) => ({ id, look: id, x, z, f, when: (S) => near(S, 'gang'), talk: () => 'gangSky', ...o }), shy = (S) => S.f.gang === 'out' && done(S, 'drum');

export const places = {
  // ---------------------------------------------------------------- Тёплый луг: сначала трава и тёмный помост, в конце — весь праздник
  meadow: {
    ...SUMMER, map: [3, 2], half: [38, 34], ground: 5, tint: [0.62, 0.86, 0.86, 0.46], lantern: [9, 17], start: [0, 26.4],
    exits: [{ to: 'den', side: 'w', at: 14, w: 3, lock: (S) => (past(S, 'hauls', 1) ? null : 'denShut') }],
    land: { paths: [[[0, 36, 0, 22, 0, 9], 2.4], [[0, 9, 9, 4, 15, 2.6], 1.8], [[0, 9, -9, 12, -24, 14, -40, 14], 1.8], [[-4, 7, -10, 2, -10, -4], 1.5], [[0, -6, 0, -22], 1.6]], round: [[0, 3, 8]], rivers: [[[-42, -29, -20, -27.6, 0, -30, 20, -28.4, 42, -30], 2.6]], bloom: [[-25, 22, 6], [26, 20, 6], [-26, -12, 5], [26, -14, 6], [30, 4, 4]] },
    props: [
      ['pine', -34, 27], ['pine', 35, 28], ['maple', 32, -20], ['willow', -33, -24], ['willow', 27, -25], ['willow', -14, -25], ['cherry', 22, 14.6], ['cherry', -21, 19], ['rock', -30, 3, 1.4], ['rock', 33, 8.6, 1.2], ['rock', 17, -22, 1.3], ['rock', -22, 28, 1.1], ['lone', 26, 27],
      ['shrine', 33, -6], ['hydrangea', -27, 11], ['hydrangea', 27, 9], ['hydrangea', -10, 27], ['hydrangea', 12, 23.4], ['hydrangea', 23, -8], ['hydrangea', -21, -9],
    ],
    grow: grown, build: meadowProps,
    folk: [
      { id: 'nacu', look: 'nacu', x: 2.8, z: 10.6, f: 0.2, when: (S) => !(S.q('lookup') >= 2 || eve(S) && S.f.festDone), talk: nacuTalk }, { id: 'nacu', look: 'nacu', x: 2.4, z: -20.6, f: 3, when: (S) => S.q('lookup') >= 2 || (eve(S) && !!S.f.festDone), talk: nacuTalk },
      { id: 'toyo', look: 'toyo', x: 19.6, z: 1.6, f: -0.5, job: 'sit', when: (S) => done(S, 'hauls') && !near(S, 'toyo'), talk: toyoTalk }, { id: 'toyo', look: 'toyo', x: 3.6, z: -17.4, f: 3.1, job: 'sit', when: (S) => near(S, 'toyo'), talk: () => 'toyoSky' },
      close('gombei', -3.9, -17, 3), close('gonta', -5.8, -17.8, 3, { job: 'sit' }), close('teppei', -5, -15.8, 2.9), close('shizo', -7.2, -17.4, 2.8),
      { id: 'sota', look: 'sota', x: -10.8, z: 1.2, f: -1.4, when: (S) => done(S, 'dango'), talk: (S) => (S.q('koi') === undefined ? 'sota0' : done(S, 'koi') ? 'sota2' : 'sota1') },
      { id: 'genta', look: 'genta', x: -4.6, z: 17, f: 0.8, when: (S) => done(S, 'dango'), talk: (S) => (S.q('wishes') === 0 && !S.f.wish0 ? 'gentaJoke' : S.f.wish0 ? 'genta2' : 'genta0') },
      { id: 'ei', look: 'ei', x: 24.6, z: 5.6, f: -1.4, job: 'sweep', when: (S) => done(S, 'dango'), talk: (S) => (S.q('wishes') === 0 && !S.f.wish2 ? 'eiName' : S.f.wish2 ? 'ei2' : 'ei0') },
      { id: 'goro', look: 'goro', x: 22.6, z: 0.6, f: -0.8, when: (S) => S.q('dango') === 0, talk: () => 'goroRam' }, { id: 'goro', look: 'goro', x: 4.6, z: 6.8, f: -0.8, when: (S) => S.q('drum') === 0, talk: () => 'goroRam' },
      ...Object.entries(RAM).map(([k, [x, z, f]]) => ({ id: 'ram', look: 'ram', critter: true, x, z, f, when: (S) => S.f.ram === k, talk: () => 'ram_' + k })), { id: 'ram', look: 'ram', critter: true, x: 6.6, z: 8, f: -0.9, when: (S) => S.q('drum') === 0, talk: () => 'ram0' }, { id: 'ram', look: 'ram', critter: true, x: 21.8, z: -1.6, f: -0.6, when: (S) => past(S, 'dango') && !past(S, 'drum'), talk: () => 'ram0' },
      { id: 'zenkichi', look: 'zenkichi', x: -9.4, z: -13.2, f: 0.3, when: (S) => past(S, 'sal', 2) && S.q('lookup') !== 3, talk: (S) => (S.q('sal') === 2 ? 'zenTable0' : S.q('sal') === 3 ? 'zenTable1' : S.f.festDone ? 'zenAfter' : 'zenReady') },
      { id: 'zenkichi', look: 'zenkichi', x: 1.8, z: -24.2, f: 0, when: (S) => S.q('lookup') === 3, talk: fuse },
      // шайка: если позвали — за лавкой с кольцами, если прогнали — у изгороди, «просто мимо»
      { id: 'gombei', look: 'gombei', x: -16.2, z: 10.4, f: 1.5, when: gang, talk: ringTalk }, { id: 'gonta', look: 'gonta', x: -16.6, z: 13.2, f: 1.2, when: gang, talk: () => 'gontaIn' }, { id: 'teppei', look: 'teppei', x: -20.6, z: 4.6, f: 0.6, when: gang, talk: () => 'teppeiIn' }, { id: 'shizo', look: 'shizo', x: 12.8, z: -9.4, f: 0.4, when: gang, talk: () => 'shizoIn' },
      { id: 'gombei', look: 'gombei', x: -30.6, z: 19.6, f: 1.4, when: shy, talk: () => 'gangShy' }, { id: 'gonta', look: 'gonta', x: -32, z: 21, f: 1.4, when: shy, talk: () => 'gangShy' }, { id: 'teppei', look: 'teppei', x: -32.2, z: 18.2, f: 1.4, when: shy, talk: () => 'gangShy' },
      { id: 'goat', look: 'goat', x: 13.4, z: 9.8, f: 2.4, walk: [[13.4, 9.8], [22.4, 6.6], [17, 12], [10, 5.6]], when: (S) => done(S, 'dango') && S.f.fmGoat, talk: () => 'cloud2' }, { id: 'goat', look: 'goat', x: 28.6, z: -4.6, f: -1.2, when: (S) => done(S, 'dango') && !S.f.fmGoat, talk: (S) => (S.q('fmasks') === 0 ? 'cloudMask' : 'cloud0') },
      ...KIN,
    ],
    marks: [
      { id: 'festCart', x: -3.6, z: 29, r: 2.8, look: 'festcart', turn4: 0, solid: [[0, 0, 0.9, 1.3]], talk: (S) => (eve(S) && !S.f.festDone ? 'cartStay' : 'cartBack') },
      { id: 'fsPodium', x: 0, z: 3.4, r: 2.6, look: '', talk: 'fsPodium', clue: true, when: (S) => S.q('list') === 2 || S.q('list') === 3 }, { id: 'fsPole', x: -4.2, z: 16, r: 2, look: 'pole', solid: [[0, 0, 0.2, 0.2]], talk: 'fsPole', clue: true, when: (S) => S.q('list') === 2 || S.q('list') === 3 },
      { id: 'fsHouse', x: 15, z: 0.4, r: 2.6, look: '', talk: 'fsHouse', clue: true, when: (S) => S.q('list') === 2 || S.q('list') === 3 },
      { id: 'lard', x: 0, z: 3.2, r: 2, look: 'lard', solid: [[0, 0, 0.6, 0.6]], talk: 'lard', when: (S) => done(S, 'list') && !past(S, 'drum', 1) }, { id: 'lard2', x: 6.8, z: -5.8, r: 2, look: 'lard', solid: [[0, 0, 0.6, 0.6]], talk: 'lard2', when: (S) => past(S, 'drum', 1) },
      { id: 'counter', x: 15, z: -0.6, r: 2.2, look: '', talk: toyoTalk, when: (S) => !!S.f.dangoOpen },
      { id: 'bigDrum', x: 0, z: 3, r: 2.6, look: 'bigdrum', solid: [[0, 0, 0.9, 0.6]], talk: (S) => (S.q('drum') === 1 ? 'drumAsk' : 'drumMore'), when: (S) => past(S, 'drum', 1) },
      ...ROWS.map(([x, z], i) => ({ id: 'rowPost' + i, nick: 'rowPost', x, z, r: -1, look: 'rowpost', n: i, when: (S) => S.q('lamps') === 1 && (S.f['row' + i] || 0) < FULL })),
      { id: 'maskStall', x: -11.6, z: -5, r: 2.2, look: 'maskrack', talk: maskTalk, when: (S) => done(S, 'dango') }, { id: 'fishTub', x: -12.4, z: 3.4, r: 2, look: 'fishtub', solid: [[0, 0, 0.9, 0.7]], talk: (S) => (S.q('koi') === undefined ? 'tubLook' : 'koiAsk'), when: (S) => done(S, 'dango') },
      { id: 'ringStall', x: -11.4, z: 10.4, r: 2, look: 'pegs', talk: ringTalk, when: (S) => done(S, 'dango') },
      { id: 'rgRing', x: -11.8, z: 12.6, r: 1.5, look: 'ringpile', talk: 'rgRing', clue: true, when: (S) => S.q('rings') === 1 }, { id: 'rgPeg', x: -12, z: 8.2, r: 1.5, look: 'thickpeg', talk: 'rgPeg', clue: true, when: (S) => S.q('rings') === 1 }, { id: 'rgPrize', x: -16.8, z: 7.8, r: 1.7, look: 'prize', talk: 'rgPrize', clue: true, when: (S) => S.q('rings') === 1 },
      { id: 'bamboo', x: 9.4, z: -9.6, r: 2.4, look: 'wishes', solid: [[0, 0, 0.4, 0.4]], talk: (S) => (S.q('wishes') === undefined ? 'wishRead' : done(S, 'wishes') ? 'wishAfter' : 'wishMore'), when: (S) => done(S, 'dango') },
      { id: 'zenTable', x: -9.4, z: -16.8, r: 2.2, look: '', talk: (S) => tableOf(S), when: (S) => past(S, 'sal', 3) },
      { id: 'fuse', x: 0, z: -24.6, r: 2.4, look: 'fuse', talk: (S) => (S.q('lookup') === 3 ? fuse(S) : S.f.festDone ? 'fuseMore' : 'fuseLook'), when: (S) => past(S, 'sal', 2) },
      // маски, которые унёс ветер
      { id: 'fmFox', x: 32.6, z: -4, r: 1.8, look: 'festmask', face: 'fox', talk: 'fmFox', when: (S) => S.q('fmasks') === 0 && !S.f.fmFox }, { id: 'fmOni', x: -19, z: -24.6, r: 2, look: 'festmask', face: 'oni', talk: 'fmOni', when: (S) => S.q('fmasks') === 0 && !S.f.fmOni },
      // обрывки списка: идти по следам козы, один ведёт к другому
      { id: 'scrap0', nick: 'scrapF', x: 24.8, z: 16.4, r: 1.8, look: 'listscrap', talk: 'scrap0', when: (S) => past(S, 'sal', 1) && !S.f.scrap0 }, { id: 'scrap1', nick: 'scrapF', x: 27.4, z: -16.4, r: 1.8, look: 'listscrap', talk: 'scrap1', when: (S) => S.f.scrap0 && !S.f.scrap1 }, { id: 'scrap2', nick: 'scrapF', x: -29.4, z: -19.6, r: 1.8, look: 'listscrap', talk: 'scrap2', when: (S) => S.f.scrap1 && !S.f.scrap2 },
      { id: 'cushion', x: 18.2, z: 2.6, r: -1, look: 'cushion', when: (S) => S.f.wish1 },
    ],
    enter: (S) => { if (S.q('list') === 1) S.to('list', 2); if (!S.heard('festIn')) S.say('festIn'); else if (S.f.gang && done(S, 'hauls') && !S.heard('backWith_' + S.f.gang)) S.say('backWith_' + S.f.gang); },
    views: { festIn: [0, 8, 24, 0.62] },
  },

  // ---------------------------------------------------------------- лагерь шайки: здесь тоже хотели праздник, только не умели
  den: {
    ...SUMMER, map: [2, 2], half: [27, 23], ground: 6, tint: [0.86, 0.72, 0.56, 0.5], lantern: [20, 1.6], start: [22, 8],
    exits: [{ to: 'meadow', side: 'e', at: 8, w: 3 }],
    land: { paths: [[[30, 8, 18, 8, 8, 5, 0, -1], 2]], round: [[-4, -7, 9]], ponds: [[-20, 15, 5, 3.4]], bloom: [[14, 16, 5]] },
    props: [
      ['tent', 14, 15.6], ['tent', 6.6, 17.4], ['tent', -8, 16.4], ['campfire', 9.8, 11.4], ['festbench', 7, 10.6, 1], ['jars', 17.4, 14.8], ['jars', -11.4, 13.6], ['cart', 22.4, -9, 0.4], ['cart', 18.6, -13, 1.2], ['hay', 23, -14.6], ['crookstage', -4, -19.4], ['badlamps', -13.4, -14, 9], ['badlamps', 5.6, -14.4, 8], ['badlamps', 11, 4.4, 7],
      ['pine', -23, -17], ['pine', 23.6, -20], ['pine', -23, 5], ['maple', 24, 17], ['pine', -14, 20], ['rock', -18, -3, 1.5], ['rock', 14, -4.6, 1.3], ['rock', -17, 8, 1.2], ['crag', -25, -9, 3], ['stump', 3, 13], ['stump', 12.8, 8.4],
    ],
    folk: [
      { id: 'gonta', look: 'gonta', x: 7.4, z: 8.6, f: 0.6, job: 'sit', when: (S) => !S.f.gang, talk: () => 'gontaDen' }, { id: 'teppei', look: 'teppei', x: 11.8, z: 13, f: 2.6, when: (S) => !S.f.gang, talk: () => 'teppeiDen' }, { id: 'shizo', look: 'shizo', x: 15.6, z: 4.8, f: 1.4, when: (S) => !S.f.gang, talk: () => 'shizoDen' },
    ],
    camps: { gombei: { x: -4, z: -11, foes: ['gombei'], once: true, when: () => false, arena: [-4, -7, 9.6], line: 1.4, intro: () => 'gomIn', outro: 'gomOut' } },
    marks: [
      { id: 'denLamps', x: 11, z: 3.6, r: 2.2, look: '', talk: 'denLamps' }, { id: 'denPoster', x: 18.2, z: 11.4, r: 1.8, look: 'poster', talk: 'denPoster' }, { id: 'denStage', x: -4, z: -16.6, r: 2.8, look: '', talk: 'denStage', when: (S) => !!S.f.gang },
      { id: 'fmCat', x: 5.2, z: 14.6, r: 1.8, look: 'festmask', face: 'cat', talk: 'fmCat', when: (S) => S.q('fmasks') === 0 && !S.f.fmCat }, { id: 'pillow', x: 13.8, z: 12.2, r: 1.8, look: 'cushion', talk: 'pillow', when: (S) => S.q('wishes') === 0 && !S.f.pillow },
      { id: 'scrap3', nick: 'scrapF', x: -19.6, z: 10.4, r: 1.8, look: 'listscrap', talk: 'scrap3', when: (S) => S.f.scrap2 && !S.f.scrap3 },
    ],
    enter: (S) => { if (S.q('hauls') === 1 && S.campOf('gombei') !== 2) { S.T.camps.gombei = 1; if (!S.heard('denIn')) S.say('denIn'); } },
  },
};

// ---------------------------------------------------------------- кто что говорит
function nacuTalk(S) {
  const by = (id, ...steps) => steps[Math.min(S.q(id), steps.length - 1)]; if (eve(S) && S.f.festDone) return 'nacuParty';
  if (S.q('list') >= 0) return S.q('list') === 3 ? 'nacu3' : 'nacu2'; if (S.q('scraps') === 1) return 'nacuScraps'; if (S.q('hauls') >= 0) return by('hauls', 'nacuHaul0', 'nacuHaul1'); if (S.q('dango') >= 0) return by('dango', 'nacuDango0', 'nacuDango1', 'nacuDango2');
  if (S.q('lamps') >= 0) return by('lamps', 'lampTone', 'nacuLamps', 'lampsDone'); if (S.q('drum') >= 0) return by('drum', 'ramWhere', 'nacuDrum'); if (S.q('sal') >= 0) return by('sal', 'nacuSal0', 'nacuSal1', 'nacuSal2', 'nacuSal3'); if (S.q('lookup') >= 0) return by('lookup', 'eve0', 'nacuEve', 'eveWhere', 'nacuWait'); return 'nacuAgain';
}
function toyoTalk(S) { return S.q('wishes') === 0 && S.f.pillow && !S.f.wish1 ? 'toyoPillow' : S.q('dango') === 0 ? (S.heard('toyo0') ? 'toyo0b' : 'toyo0') : S.q('dango') === 1 ? 'toyo1' : S.q('dango') === 2 ? 'toyo2' : S.f.festDone && !S.heard('toyoAfter') ? 'toyoAfter' : 'toyoFree'; }
function ringTalk(S) { return S.f.gang === 'out' ? 'ringEmpty' : S.q('rings') === undefined ? 'rings0' : S.q('rings') === 0 ? 'ringsAsk' : S.q('rings') === 1 ? 'ringsOdd' : S.q('rings') === 2 ? 'ringsTell' : 'ringsMore'; }
const FACES = ['fox', 'cat', 'oni', 'goat', 'zen'], KEY = { fox: 'fmFox', cat: 'fmCat', oni: 'fmOni', goat: 'fmGoat', zen: 'fmZen' };
function maskTalk(S) { return S.q('fmasks') === undefined ? 'masks5' : S.q('fmasks') === 0 ? 'masks5b' : S.q('fmasks') === 1 ? 'masksBack' : 'mask:'; }

// ---------------------------------------------------------------- стол Дзэнкити и прилавок с масками: меню, имя которых говорит, что в них сейчас
/** shell:0:g:willow.gold.1/ring.green.2/heart.blue.1 — какой заряд на столе, открыта ли коза, все три кода. shut:… — оставить как есть. mask: — меню масок, wear:fox — надеть. whom:gt — с кем смотреть салют: g — шайка здесь, t — есть подруги. */
export const tableOf = (S, i = 0) => `shell:${i}:${S.f.goatForm ? 'g' : ''}:${shellsOf(S.T).join('/')}`;
export function festTalk(id) {
  const F = TEXT.fest.table, M = TEXT.fest.masks, [kind, a, b, c] = id.split(':');
  if (kind === 'shut') return [(S) => { S.f.shells = a; if (S.q('sal') === 3) { S.end('sal', ['spark']); S.begin('lookup'); return 'zenDone'; } return null; }];
  if (kind === 'whom') { const W = TEXT.fest.whom; return [{ who: TEXT.people.nacu, text: W.text, ask: ['nacu', 'toyo', ...(a.includes('g') ? ['gang'] : []), ...(a.includes('t') ? ['team'] : []), 'alone'].map((k) => [W[k], 'with_' + k]) }]; }
  if (kind === 'wear') return [(S) => { S.f.wear = a; }];
  if (kind === 'mask') return [{ who: '', text: M.text, board: false, ask: [...FACES.map((k) => [M.names[k], 'wear:' + k]), [M.off, 'wear:'], [M.leave, null]] }];
  if (kind !== 'shell') return null; const L = c.split('/'), i = +a, q = shellOf(L[i]), forms = FORMS.filter((k) => k !== 'goat' || b), next = (A, v) => A[(A.indexOf(v) + 1) % A.length], page = (form, tint, n, j = i) => { const N = [...L]; N[i] = `${form}.${tint}.${n}`; return `shell:${j}:${b}:${N.join('/')}`; };
  return [{ who: F.title(i + 1), text: F.text(F.forms[q.form], F.tints[q.tint]), shell: L[i], ask: [[F.form(F.forms[q.form]), page(next(forms, q.form), q.tint, q.n)], [F.tint(F.tints[q.tint]), page(q.form, next(TINTS, q.tint), q.n)], [F.times(q.n), page(q.form, q.tint, q.n % BREAKS + 1)], [F.other((i + 1) % 3 + 1), page(q.form, q.tint, q.n, (i + 1) % 3)], [F.done, 'shut:' + c]] }];
}
export const isFest = (id) => /^(shell|shut|mask|wear|whom):/.test(id || '');

// ---------------------------------------------------------------- дела
const HAULS = ['haul1', 'haul2', 'haul3'], COLOURS = ['salGold', 'salGreen', 'salBlue'], WISHES = ['wish0', 'wish1', 'wish2'], gave = (S, k) => { S.f[k] = 1; }, scrap = (i) => (S) => { S.begin('scraps'); S.f['scrap' + i] = 1; };
const wishDone = (S) => { if (S.q('wishes') === 0 && WISHES.every((k) => S.f[k])) S.end('wishes', ['wish']); };
/** Что стоит в чужих местах: повозка Нацу на равнине, обозы, три цвета для салюта и маска Дзэнкити. Дописывает places.js. */
const haul = (n, x, z, foes) => ({ x, z, foes, when: () => false, once: true, done: (S) => { S.f['haul' + n] = 1; S.say('haulBack' + n); } });
export const VISIT = {
  plain: {
    folk: [{ id: 'nacu', look: 'nacu', x: -10.8, z: 8.4, f: 0.5, when: (S) => S.q('list') === 0 || S.q('list') === 1, talk: (S) => (S.q('list') === 0 ? 'nacu0' : 'cartGo') }], camps: { haul1: haul(1, -24, -27, ['swordsman', 'archer', 'swordsman']) },
    marks: [{ id: 'festCart', x: -14, z: 10.4, r: 2.8, look: 'festcart', turn4: 0, solid: [[0, 0, 0.9, 1.3]], talk: (S) => (S.q('list') === 0 ? 'nacu0' : 'cartGo'), when: (S) => S.q('list') !== undefined }, { id: 'haulCart1', nick: 'haulCart', x: -25.6, z: -29.6, r: -1, look: 'haulcart', when: (S) => S.q('hauls') === 0 && S.campOf('haul1') !== 2 }],
  },
  hollow: { camps: { haul2: haul(2, 18, 13.6, ['spear', 'swordsman', 'caster']) }, marks: [{ id: 'haulCart2', nick: 'haulCart', x: 20.4, z: 12, r: -1, look: 'haulcart', when: (S) => S.q('hauls') === 0 && S.campOf('haul2') !== 2 }] },
  swamp: { camps: { haul3: haul(3, -11, -24.6, ['ronin', 'archer', 'swordsman']) }, marks: [{ id: 'haulCart3', nick: 'haulCart', x: -9.4, z: -22.6, r: -1, look: 'haulcart', when: (S) => S.q('hauls') === 0 && S.campOf('haul3') !== 2 }, { id: 'salGreen', x: -24.4, z: -21.4, r: 2.2, look: 'copper', talk: 'salGreen', when: (S) => S.q('sal') === 1 && !S.f.salGreen }] },
  springs: { marks: [{ id: 'salBlue', x: -9.6, z: -2.4, r: 2.2, look: 'sulphur', talk: 'salBlue', when: (S) => S.q('sal') === 1 && !S.f.salBlue }, { id: 'fmZen', x: 16.2, z: 12.6, r: 1.6, look: 'festmask', face: 'zen', talk: 'fmZen', when: (S) => S.q('fmasks') === 0 && !S.f.fmZen && past(S, 'sal', 2) }] },
};

export const FEST = {
  places, main: ['list', 'hauls', 'dango', 'lamps', 'drum', 'sal', 'lookup'], side: ['fmasks', 'wishes', 'koi', 'rings', 'scraps'],
  need: { list: 3, hauls: 3, lamps: 5, sal: 3, lookup: 3, fmasks: 5, wishes: 3, rings: 3, scraps: 4 },
  count: {
    list: (T, sum) => sum(['fsPodium', 'fsPole', 'fsHouse']), hauls: (T) => HAULS.filter((k) => T.camps[k] === 2).length, lamps: (T) => ROWS.filter((_, i) => (T.f['row' + i] || 0) >= FULL).length, sal: (T, sum) => sum(COLOURS), lookup: (T) => Math.min(3, Object.keys(T.f).filter((k) => k.startsWith('gu_')).length),
    fmasks: (T, sum) => sum(Object.values(KEY)), wishes: (T, sum) => sum(WISHES), rings: (T, sum) => sum(['rgRing', 'rgPeg', 'rgPrize']), scraps: (T, sum) => sum(['scrap0', 'scrap1', 'scrap2', 'scrap3']),
  },
  auto(S) {
    if (S.due('list')) S.begin('list'); if (S.q('list') === 2 && S.full('list')) S.to('list', 3); if (S.q('hauls') === 0 && S.full('hauls')) S.to('hauls', 1); if (S.q('lamps') === 1 && S.full('lamps')) S.to('lamps', 2); if (S.q('sal') === 1 && S.full('sal')) S.to('sal', 2);
    if (S.q('lookup') === 1 && S.full('lookup')) S.to('lookup', 2); if (S.q('fmasks') === 0 && S.full('fmasks')) S.to('fmasks', 1); if (S.q('rings') === 1 && S.full('rings')) S.to('rings', 2); if (S.q('scraps') === 0 && S.full('scraps')) S.to('scraps', 1);
    if (S.f.festDone && S.f.fest && !['meadow', 'den'].includes(S.T.place)) S.f.fest = 0;   // гости расходятся, когда хозяйка уезжает
  },
  deeds: {
    nacu0: (S) => S.to('list', 1), festGo: (S) => S.sail('meadow', [0, 26.4], 'n'), festBack: (S) => S.sail('plain', [-11.4, 6.6], 'n'),
    nacu3: (S) => { S.end('list', ['heart']); S.T.lit.meadow = 1; S.begin('hauls'); for (const k of HAULS) S.camp(k); },
    gomOut: () => 'gangAsk', gangCall: (S) => { S.fell(false); S.f.gang = 'in'; S.T.lit.den = 1; S.end('hauls', ['stone']); S.begin('dango'); }, gangAway: (S) => { S.fell(false); S.f.gang = 'out'; S.T.lit.den = 1; S.end('hauls', ['stone']); S.begin('dango'); }, gangIn: (S) => { S.f.gang = 'in'; },
    shift1: (S) => { S.f.dangoOpen = 1; S.play('dango', 1); }, shift2: (S) => S.play('dango', 2), shift3: (S) => S.play('dango', 3), stallFree: (S) => S.play('dango', 'free'),
    shiftEnd1: (S) => S.to('dango', 1), shiftEnd2: (S) => S.to('dango', 2), shiftEnd3: (S) => { S.end('dango', ['sweet']); S.begin('lamps'); },
    lampGold: (S) => { S.f.lampTone = 'gold'; S.to('lamps', 1); }, lampRed: (S) => { S.f.lampTone = 'red'; S.to('lamps', 1); }, lampBlue: (S) => { S.f.lampTone = 'blue'; S.to('lamps', 1); },
    lampsDone: () => 'signAsk', signFox: (S) => signed(S, 'fox'), signMoon: (S) => signed(S, 'moon'), signGoat: (S) => signed(S, 'goat'), ramGate: (S) => rammed(S, 'gate'), ramTower: (S) => rammed(S, 'tower'), ramHouse: (S) => rammed(S, 'house'),
    drumGo: (S) => S.play('drum'), drumWon: (S) => { S.end('drum', ['haste']); S.begin('sal'); }, zenSal: (S) => S.to('sal', 1), tetsuGold: (S) => gave(S, 'salGold'), salGreen: (S) => gave(S, 'salGreen'), salBlue: (S) => gave(S, 'salBlue'), zenTable0: (S) => { S.to('sal', 3); S.f.shells ||= shellsOf(S.T).join('/'); },
    eve0: (S) => { S.f.fest = 1; S.to('lookup', 1); }, ...Object.fromEntries(['nacu', 'toyo', 'gang', 'team', 'alone'].map((k) => ['with_' + k, (S) => { S.f.beside = k; S.to('lookup', 3); }])), fuseGo: (S) => S.play('show', 'final'), fuseOwn: (S) => S.play('show', 'own'), fuseAll: (S) => S.play('show', 'final'), eveWhere: (S) => 'whom:' + (S.f.gang === 'in' ? 'g' : '') + (S.T.party.length > 1 ? 't' : ''),
    afterShow: (S) => { const first = !S.f.festDone; S.f.festDone = 1; S.f.shows = (S.f.shows || 0) + 1; if (!first) return 'afterAgain'; S.end('lookup', ['summer']); return 'after_' + (S.f.beside || 'alone'); }, ...Object.fromEntries(['nacu', 'toyo', 'gang', 'team', 'alone'].map((k) => ['after_' + k, () => 'listBack'])), festAgain: (S) => { S.f.fest = 1; },
    ...Object.fromEntries(KIN.map((o) => ['gu_' + o.id, (S) => { S.f['gu_' + o.id] = 1; }])),
    // просьбы
    masks5: (S) => S.begin('fmasks'), fmFox: (S) => gave(S, 'fmFox'), fmOni: (S) => gave(S, 'fmOni'), fmCat: (S) => gave(S, 'fmCat'), fmZen: (S) => gave(S, 'fmZen'), cloudMask: (S) => gave(S, 'fmGoat'), masksBack: (S) => { S.end('fmasks', ['hooks']); return 'mask:'; },
    wishRead: (S) => S.begin('wishes'), jokeRight: (S) => { gave(S, 'wish0'); wishDone(S); }, pillow: (S) => gave(S, 'pillow'), toyoPillow: (S) => { gave(S, 'wish1'); wishDone(S); }, eiName: (S) => { gave(S, 'wish2'); wishDone(S); },
    sota0: (S) => S.begin('koi'), koiGo: (S) => S.play('scoop'), koiWon: (S) => { S.f.koi = 1; S.end('koi', ['goldfish']); }, koiMore: (S) => S.coin(5), rings0: (S) => S.begin('rings'), ringsGo: (S) => S.play('toss'), tossOdd: (S) => S.to('rings', 1), ringRight: (S) => { S.f.prize = 1; S.end('rings', ['hunter']); },
    scrap0: scrap(0), scrap1: scrap(1), scrap2: scrap(2), scrap3: scrap(3), nacuScraps: (S) => { S.f.goatForm = 1; S.end('scraps', ['goatpath']); },
  },
};
function signed(S, k) { S.f.sign = k; S.end('lamps', ['spirit']); S.begin('drum'); }
function rammed(S, k) { S.f.ram = k; S.to('drum', 1); }
