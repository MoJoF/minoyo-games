// Места истории: размеры, земля, постройки, жители, лагеря, находки и выходы. Север — это −z, восток — +x.
// Как выглядят постройки — scenery.js, как всё это оживает — story.js. S — состояние истории (см. tale.js).
import { clamp, makeRng, TAU } from './math.js';
import { SUMMER } from './festdraw.js';
import { solidOf } from './scenery.js';
import { PLACES2 } from './places2.js';
import { PLACES3, called } from './places3.js';
import { INN } from './inn.js';
import { NOON } from './noon.js';
import { WILDS } from './wilds.js';
import { FEST, VISIT } from './fest.js';
import { ENDS, FEAST, GUESTS, MISOKA, SNOWED, WHITE } from './misoka.js';
import { settleHomes, homesOf } from './homes.js';
import { ASKS, settleSpots } from './spots.js';
import { GONE, settleDusk } from './dusk.js';
import { TEXT } from './text.js';

/** О-Рин пришла на свет фонаря сама, а Яоми ещё не слышала как. */
const cameBack = (S) => S.q('crane') === GONE && !S.heard('mitsuLit');

/** Обычные разговоры Гэна: по тому, что Яоми уже узнала. За общим столом он продолжает их же. */
const genTalk = (S) => (S.q('ash') === undefined || S.q('ash') === 0 ? 'gen0' : S.q('ash') === 1 ? 'gen1' : S.q('ash') === 2 ? 'gen2' : S.q('diary') === 1 ? 'genDiary' : S.q('gate') === 1 ? 'genGate' : S.has('saya') && !S.heard('genSaya') ? 'genSaya' : S.lit('estate') && !S.heard('genLit') ? 'genLit' : S.heard('genIdle') ? 'genSpar' : 'genIdle');   // нового сказать нечего — зовёт размяться
/** Где место стоит на карте мира: столбец и строка. */
export const PLACES = {
  estate: {
    map: [0, 3], half: [27, 21], ground: 3, tint: [0.66, 0.58, 0.78, 0.6],
    grass: [0.3, 0.34, 0.26], bloom: [0.9, 0.5, 0.62], trail: [0.56, 0.5, 0.44], air: [0.62, 0.6, 0.6], airLit: [1, 0.6, 0.74], lantern: [-1, -9], start: [21, 1.5],
    exits: [{ to: 'village', side: 'e', at: 1, w: 5, lock: (S) => (S.q('ash') === -1 ? null : 'homeFirst') }, { to: 'theatre', side: 's', at: 17.6, w: 2.6, lock: (S) => (S.f.part2 ? null : 'backShut') }],
    land: { paths: [[[28, 1, 12, 1, 4, 1, -8, -1], 2.4], [[0, 0, -1, -9], 1.6], [[17, 1, 17.6, 23], 1.3]], bloom: [[-3, 11, 6]] },
    props: [
      ['wall', -8, -17, 34, 0], ['wall', -8, 17, 34, 0], ['wall', -25, 0, 34, 1], ['wall', 9, -10.5, 13, 1], ['wall', 9, 11.5, 11, 1], ['gate', 9, 1, 8.5, 1],
      ['ruin', -14, -3, 13, 9], ['shed', 4, -13, 6, 4], ['cherry', -3, 11], ['tomb', 5, 11.5], ['tomb', 2.8, 13],
      ['pine', 17, -11], ['pine', 22.4, 12], ['pine', 12.6, 15], ['rock', -20, 12, 1.4], ['rock', -18.4, 13.4, 0.9], ['rock', 22, -6, 1.1], ['lamp', 5.6, -3.4], ['lamp', 5.6, 5.4], ['lamp', 15, -2.8], ['cart', -6, 8, 0.5], ['jars', -0.2, -12.4], ['dead', -21, -13], ['dead', 24, 7],
    ],
    folk: [{ id: 'gen', look: 'gen', x: 2.4, z: 3.2, f: 1.2, when: (S) => !S.f.feastOn && !S.f.sparOn, talk: genTalk }, ...FEAST.folk, ...GUESTS, ...ENDS(genTalk)],
    camps: { loot: { x: -12, z: 4, foes: ['swordsman', 'swordsman', 'swordsman'], when: () => false, done: (S) => S.to('ash', 2) } },
    marks: [
      { id: 'clueBar', x: 8, z: -4.2, look: 'bar', talk: 'clueBar', when: (S) => S.q('gate') !== undefined, clue: true },
      { id: 'clueTrack', x: -1.5, z: 0.4, look: 'track', talk: 'clueTrack', when: (S) => S.q('gate') !== undefined, clue: true },
      { id: 'clueNote', x: -14.5, z: -3.4, look: 'hearth', talk: 'clueNote', when: (S) => S.q('gate') !== undefined, clue: true },
      { id: 'pageEstate', x: -21.5, z: -8, look: 'page', page: 'estate' },
      ...FEAST.marks,
    ],
  },
  village: {
    views: Object.fromEntries(['roofer0', 'roofer1', 'rooferEnd', 'roofer2'].map((k) => [k, [-10.2, -5.6, 16, 0.56]])),   // говорит Магоити: видно и крышу, и Яоми внизу
    map: [1, 3], half: [36, 28], ground: 4, tint: [0.42, 0.56, 1.0, 0.6],
    grass: [0.3, 0.44, 0.24], bloom: [1, 0.72, 0.3], trail: [0.6, 0.5, 0.36], air: [0.45, 0.5, 0.7], airLit: [1, 0.72, 0.35], lantern: [0, 0],
    exits: [{ to: 'estate', side: 'w', at: 2, w: 4 }, { to: 'plain', side: 'e', at: -2, w: 3.4 }, { to: 'garden', side: 'n', at: 4, w: 4 }],
    land: {
      paths: [[[-38, 2, -14, 2, 0, 0, 14, -1, 38, -2], 2.6], [[4, -30, 3, -14, 0, 0], 2.2], [[0, 0, -6, 9, -15, 15], 1.6], [[4, 2, 12.4, 4.4, 12.6, 11, 16, 16.4], 1.6]], round: [[0, 0, 7.5]],
      rivers: [[[27, -32, 25, -14, 26, 0, 24, 14, 27, 32], 2.6]], bridges: [[20, -2, 32, -2, 2]], fields: [[-26, -15, 7, 8], [12, 22, 9, 4]], bloom: [[-28, 12, 6], [16, -20, 5]],
    },
    props: [
      ['house', -12, -10, 8, 6], ['house', -19, 17, 8, 6], ['forge', 18, 12, 8, 6], ['house', 14, -13, 8, 6], ['house', -20, -3.6, 6, 5], ['house', 4, 14.6, 7, 5], ['shed', 9.4, 5.4, 4, 3],
      ['bridge', 26, -2, 9, 4.4, 1], ['well', -7, 9], ['bucket', -5.4, 10.6], ['bucket', -8.6, 8], ['bucket', -6.2, 7.2], ['torii', 4, -25, 0], ['fence', -26, -6.6, 13, 0], ['fence', -18.6, -15, 15, 1], ['hay', -29, -4.6], ['hay', -30.6, -6],
      ['cherry', -8, -17], ['pine', -31, 20], ['pine', 32, 18], ['pine', 32, -14], ['maple', 21, -22], ['willow', 21.4, 22], ['willow', 30.6, 8], ['maple', -33, -22], ['bamboo', -4, 24], ['bamboo', -32, 8], ['bamboo', 12, -24],
      ['lamp', -5.4, -5], ['lamp', 6, -5.4], ['lamp', -14, 4.8], ['lamp', 12, 2.2], ['lamp', 6.8, -17], ['cart', 9, -6, 2.4], ['jars', -14, 13.4], ['jars', -23.6, 14.4], ['cat', -15.4, 12.6], ['stall', -3, -8.4], ['rock', 32, 25, 1.4], ['rock', 21.6, 6, 0.8],
    ],
    folk: [
      { id: 'saburo', look: 'saburo', x: -6.4, z: -5.6, f: 0.6, talk: (S) => (S.q('lamp') === 4 ? 'saburo2' : S.q('lamp') === -1 ? (S.has('saya') ? 'saburo4' : 'saburo3') : S.q('lamp') > 0 ? 'saburo1' : 'saburo0') },
      { id: 'tsune', look: 'tsune', x: -16.6, z: 12.6, f: 2.6, talk: (S) => (S.has('catbell') ? 'tsuneBell' : S.lit('village') ? (S.heard('tsune2') ? 'tsune3' : 'tsune2') : S.q('lamp') > 1 ? 'tsune1' : 'tsune0') },
      { id: 'tetsu', look: 'tetsu', x: 15.2, z: 14.1, f: 1.75, job: 'smith', talk: (S) => S.by('steel', 'tetsu0', ['tetsu1', 'tetsu2', 'tetsu2w'], 'tetsu3') },
      { id: 'mitsu', look: 'mitsu', x: 9.6, z: -8.6, f: 0.2, talk: (S) => (S.q('crane') === undefined ? 'mitsu0' : S.q('crane') === 0 ? 'mitsu1' : S.q('crane') === 1 ? 'mitsu2' : cameBack(S) ? 'mitsuLit' : S.by('fox', 'mitsuFox', ['mitsuFox1', 'mitsuFox2'], 'mitsu3')) },
      { id: 'rin', look: 'rin', x: 11.4, z: -8.8, f: -0.3, when: (S) => S.f.rinHome, talk: (S) => (S.q('crane') === 1 ? 'mitsu2' : cameBack(S) ? 'mitsuLit' : 'rin2') },
      { id: 'haru', look: 'haru', x: -9, z: 10.2, f: 2, talk: (S) => (S.q('fox') === -1 ? 'oharu1' : 'oharu') },
      { id: 'natsu', look: 'natsu', x: -5, z: 8.4, f: -1.2, talk: (S) => (S.q('fox') === -1 ? 'onatsu1' : 'onatsu') },
      { id: 'aki', look: 'aki', x: -8.2, z: 7, f: 0.6, when: (S) => S.q('fox') !== -1, talk: () => 'oaki' },
      { id: 'fuyu', look: 'fuyu', x: -6, z: 11.4, f: 3, talk: (S) => (S.q('fox') === 0 && !S.f.well_fuyu ? (S.q('letter') === -1 ? 'ofuyuFox' : 'ofuyu') : S.has('letter') ? 'ofuyu0' : S.q('letter') === -1 ? 'ofuyu1' : 'ofuyu') },
      { id: 'kenta', look: 'man', x: -20, z: 0.6, f: 0.4, walk: [[-20, 0.6], [-12, 3.6], [2, 6]], when: (S) => S.lit('village'), talk: () => 'kenta' },
      { id: 'kid', look: 'kid', x: 3, z: 5, f: 0, walk: [[3, 5], [-4, 4], [-5, -3], [4, -5], [6, 1]], fast: true, when: (S) => S.lit('village'), talk: (S) => (!S.f.part1 ? 'kid' : S.by('kite', 'kite0', ['kite1', 'kite2', 'kite2w'], 'kite3')) },
      { id: 'toshi', look: 'toshi', x: 5.4, z: 6.8, f: -0.6, when: (S) => S.lit('village') && (S.q('sled') === 0 || S.q('sled') === 1), talk: (S) => (S.q('sled') === 0 ? 'toshi0' : 'sleighAsk') },
    ],
    marks: [{ id: 'pageVillage', x: 23.2, z: 17.4, look: 'page', page: 'village' }, { id: 'anvil', x: 16.4, z: 13.8, look: 'anvil', beat: true, when: (S) => S.q('steel') === 2 }, { id: 'sleigh', x: 2.6, z: 7.6, r: 2.9, look: 'sleigh', horse: true, solid: [[0, 0, 1.6, 0.75], [-3, 0, 1.1, 0.4]], when: (S) => S.lit('village') && S.q('sled') !== undefined, talk: (S) => (S.q('sled') === 0 ? 'toshi0' : 'sleighAsk') }],
    enter: (S) => { if (S.q('lamp') === undefined && S.q('ash') === -1) S.begin('lamp'); },
  },
  plain: {
    map: [2, 3], half: [44, 34], ground: 5, tint: [0.8, 0.74, 0.6, 0.52],
    grass: [0.5, 0.48, 0.28], bloom: [1, 0.24, 0.18], trail: [0.62, 0.53, 0.38], air: [0.8, 0.8, 0.85], airLit: [1, 0.86, 0.5], lantern: [-7, 3],
    exits: [{ to: 'village', side: 'w', at: 2, w: 4 }, { to: 'hollow', side: 'n', at: 20, w: 4 }, { to: 'swamp', side: 's', at: 14, w: 4 }],
    land: {
      paths: [[[-46, 2, -20, 1, -7, 5, 4, 4, 18, 3, 20, -14, 20, -36], 2.4], [[18, 3, 16, 18, 14, 36], 2], [[-20, 1, -26, -12], 1.4]],
      rivers: [[[2, -38, 5, -20, 3, -4, 5, 8, 3, 22, 6, 38], 3]], ponds: [[-34, -6, 4, 3]], bridges: [[-2, 4, 11, 4, 2]], fields: [[-17, 18, 9, 8], [-36, 14, 6, 6]], bloom: [[-30, 27, 9], [30, -6, 5], [-12, -24, 7]],
    },
    props: [
      ['bridge', 4.4, 4, 9.5, 4.6, 1], ['house', -27, -15, 8, 6], ['fence', -27, -9.6, 12, 0], ['hay', -20.6, -13], ['hay', -21.6, -15.4], ['lone', -37, -26], ['shrine', 34, 8], ['torii', 20, -29, 0],
      ['tent', 28, -22], ['tent', 34, -17], ['tent', 35, -25], ['campfire', 30.4, -18.6], ['jars', 33, -21.4], ['jars', 26.4, -25], ['banner', 25, -17], ['banner', 38, -20],
      ['straw', 24, 18], ['straw', 29, 17], ['straw', 34, 19], ['straw', 38, 23], ['straw', 24, 24], ['straw', 34, 26], ['straw', 38, 29], ['straw', 25, 29], ['straw', 32, 31], ['straw', 20, 21], ['straw', 40, 17], ['straw', 29, 27],
      ['pine', -40, -14], ['pine', 40, -31], ['pine', 10, -28], ['maple', -4, -26], ['maple', 40, 2], ['willow', -1.6, 14], ['willow', 9.4, -10], ['willow', 9, 26], ['rock', 12, -18, 1.6], ['rock', 13.8, -19.2, 1], ['rock', -14, -12, 1.2], ['rock', 28, 4, 1.4], ['rock', -40, 25, 1.5],
      ['lamp', -12, -1.6], ['lamp', -26, 4.6], ['lamp', 14, 0.6], ['lamp', 22.6, -10],
    ],
    scatter: [['tuft', 520], ['stalk', 90]],
    folk: [
      { id: 'old', look: 'old', x: -14, z: 1.6, f: 1.2, job: 'sweep', when: (S) => !(S.q('gatekeeper') === 2 || S.q('gatekeeper') === -1), talk: (S) => (S.q('broom') === undefined ? 'old0' : S.has('paper') && S.q('broom') !== -1 ? 'old2' : S.q('broom') === -1 && S.lit('plain') ? 'old3' : 'old1') },
      { id: 'rin', look: 'rin', x: -15.4, z: 16.6, f: 2.8, job: 'plant', when: (S) => !S.f.rinHome, talk: (S) => (S.has('crane') ? 'rin1' : 'rin0') },
      { id: 'goro', look: 'goro', x: -24.6, z: -10.8, f: 0.5, talk: (S) => (S.has('pipe') ? 'goroPipe' : S.by('straw', 'goro0', ['goro1', 'goro2'], 'goro3')) },
      { id: 'jiro', look: 'ronin', x: 13, z: 7.2, f: -1.6, when: (S) => S.campOf('jiro') !== 1 && !(S.q('duel') === -1 && called(S)), talk: (S) => (S.q('duel') === 1 ? 'jiro1' : S.q('duel') === -1 ? 'jiro2' : 'jiro0') },
    ],
    camps: {
      oil: { x: 30, z: -21, foes: ['ronin', 'spear', 'swordsman', 'archer'], once: true, done: (S) => { S.give('oil', 2); } },
      jiro: { x: 13, z: 7.2, foes: ['ronin'], k: 2, when: () => false, duel: true, once: true, done: (S) => { S.to('duel', 1); S.say('jiro1'); } },
      straw1: { x: 27, z: 21, foes: ['swordsman'], mask: 'straw', sight: 3.2, when: () => false, once: true }, straw2: { x: 36, z: 22, foes: ['assassin'], mask: 'straw', sight: 3.2, when: () => false, once: true }, straw3: { x: 30, z: 24, foes: ['ronin'], mask: 'straw', sight: 3.2, when: () => false, once: true },
      road: { x: 21, z: -4, foes: ['swordsman', 'swordsman'] }, east: { x: 35, z: -7, foes: ['spear', 'swordsman', 'swordsman'] }, north: { x: -12, z: -20, foes: ['assassin', 'swordsman'] },
    },
    marks: [
      { id: 'pagePlain', x: -35.6, z: -24.4, look: 'page', page: 'plain' }, { id: 'ironPlain', x: 32, z: 24, look: 'iron', item: 'iron' }, { id: 'poppy', x: -31, z: 27, look: 'poppy', item: 'poppy', calm: true }, { id: 'scrapPlain', x: -34.4, z: -23, look: 'scrap', talk: 'scrapPlain', clue: true, tone: [1, 0.4, 0.3], when: (S) => S.q('kite') === 0 },
      { id: 'broom', x: -14, z: 1.6, look: 'broom', talk: 'oldGone', when: (S) => S.q('gatekeeper') === 2 },
    ],
  },
  swamp: {
    map: [2, 4], half: [38, 36], ground: 6, tint: [0.3, 0.82, 0.66, 0.55],
    grass: [0.22, 0.42, 0.26], bloom: [0.85, 0.9, 0.7], trail: [0.44, 0.38, 0.26], air: [0.5, 0.9, 0.55], airLit: [0.75, 1, 0.5], lantern: [12, -9], flies: true, mist: [0.05, 0.1, 0.09, 0.022],
    exits: [{ to: 'plain', side: 'n', at: -8, w: 4 }, { to: 'harbor', side: 'w', at: -22, w: 2.4, lock: (S) => (S.f.part1 ? null : 'seaShut') }, { to: 'springs', side: 's', at: 4, w: 2 }],
    land: {
      flood: true, isles: [[-8, -32, 8, 6], [0, 3, 9, 7], [2, -15, 6, 5], [13, -9, 6, 5], [23, 4, 7, 6], [25, -21, 9, 7], [-14, -8, 6, 6], [-28, -22, 6, 5], [-19, 9, 6, 6], [-25, 24, 9, 7], [4, 28, 8, 5], [17, 17, 6, 5], [29, 27, 6, 6]],
      ways: [[-8, -32, -14, -8], [-8, -32, 2, -15], [2, -15, 0, 3], [2, -15, 13, -9], [13, -9, 25, -21], [13, -9, 23, 4], [0, 3, -14, -8], [0, 3, 23, 4], [-14, -8, -28, -22], [-14, -8, -19, 9], [-19, 9, -25, 24], [0, 3, 4, 28], [4, 28, -25, 24], [23, 4, 17, 17], [17, 17, 4, 28], [17, 17, 29, 27], [-28, -22, -42, -22], [4, 28, 4, 40]], wayW: 1.5,
    },
    props: [
      ['campfire', 1.6, 2], ['tentlow', -2.6, -0.6], ['hut', -28, 26.6, 7, 5], ['boat', -17.6, -4.4, 0.6], ['dock', -18.4, -8.6], ['lamp', -9.4, -26.4], ['lamp', -4.6, -26.8], ['shrine', 29.6, -24.6],
      ['twisted', -12, -33], ['twisted', -4, -34], ['twisted', 5, -18], ['twisted', 6.6, 5], ['twisted', -5.6, 6.6], ['twisted', 27.6, 7], ['twisted', -31, -24], ['twisted', -22.4, 12.6], ['willow', 32, 30], ['willow', 9, 31], ['twisted', -18, 27.6], ['twisted', 21, 19.6], ['twisted', 31, -17.4], ['willow', 17, -11.4],
      ['rock', -31.4, -19, 1.1], ['rock', 3, 7.4, 0.9], ['rock', 0.4, 31, 1.2], ['stump', 19.6, 1.4], ['stump', -16.8, 11.6], ['stump', 1.6, 25.4],
    ],
    scatter: [['reed', 420], ['pad', 120]],
    folk: [
      { id: 'luna', look: 'luna', x: 0, z: 0.6, f: 0.3, when: (S) => !S.party('luna'), talk: (S) => (S.q('bolts') === 1 ? 'luna1' : S.q('bolts') === 2 ? 'luna2' : 'luna0') },
      { id: 'roku', look: 'roku', x: -15.6, z: -6, f: -1.4, home: [-24.4, 22], when: (S) => !S.f.roku || S.f.roku !== 2, talk: (S) => S.by('ferry', 'roku0', ['roku1', 'roku2'], 'roku3') },
      { id: 'roku', look: 'roku', x: -24.4, z: 22, f: 0.4, when: (S) => S.f.roku === 2, talk: () => 'roku3' },
    ],
    camps: {
      knives: { x: -19, z: 10, foes: ['assassin', 'assassin'], once: true, when: (S) => S.q('ferry') !== -1 },
      east: { x: 23, z: 5, foes: ['archer', 'spear', 'swordsman'] }, south: { x: 7, z: 23, foes: ['swordsman', 'assassin', 'swordsman'] }, deep: { x: 28, z: 25, foes: ['caster', 'spear'] },
    },
    marks: [
      { id: 'bolt1', x: 3.4, z: -15.4, look: 'bolt', item: 'bolt', when: (S) => S.q('bolts') === 1 }, { id: 'bolt2', x: 25.4, z: 2.4, look: 'bolt', item: 'bolt', when: (S) => S.q('bolts') === 1 }, { id: 'bolt3', x: 6.6, z: 29.4, look: 'bolt', item: 'bolt', when: (S) => S.q('bolts') === 1 },
      { id: 'pageSwamp', x: 30.4, z: 25.4, look: 'page', page: 'swamp' }, { id: 'ironSwamp', x: -29.4, z: -20.6, look: 'iron', item: 'iron' }, { id: 'lotus', x: 14.4, z: 18.4, look: 'lotus', item: 'lotus', calm: true },
      { id: 'stone', x: 25, z: -17, look: 'stele', talk: 'stone0' },
      { id: 'grave0', x: 21, z: -22, look: 'grave', grave: 0 }, { id: 'grave2', x: 24, z: -24.4, look: 'grave', grave: 2 }, { id: 'grave1', x: 27, z: -22, look: 'grave', grave: 1 }, { id: 'grave3', x: 22.6, z: -19, look: 'grave', grave: 3 },
    ],
  },
  garden: {
    map: [1, 2], half: [36, 30], ground: 7, tint: [0.7, 0.46, 1.0, 0.55],
    grass: [0.24, 0.42, 0.3], bloom: [0.78, 0.52, 1], trail: [0.58, 0.56, 0.6], air: [0.62, 0.5, 0.8], airLit: [0.86, 0.6, 1], lantern: [0, 0],
    exits: [{ to: 'village', side: 's', at: -4, w: 4 }, { to: 'hollow', side: 'e', at: -8, w: 4 }, { to: 'pass', side: 'w', at: 15, w: 3, lock: (S) => (S.q('wind') === undefined ? 'passShut' : null) }, { to: 'inn', side: 'n', at: -3, w: 3, lock: (S) => (S.q('invite') === undefined || S.q('invite') === 0 ? 'innShut' : null) }],
    land: {
      paths: [[[0, 0, -3, -12, -3, -32], 1.4], [[-4, 32, -4, 14, 0, 0, 8, -3, 22, -7, 38, -8], 2.1], [[0, 0, -10, -8, -17, -12], 1.7], [[-4, 14, -12, 13, -24, 15, -38, 15], 1.5], [[0, 0, 12, 10, 24, 8], 1.7], [[-17, -12, -28, -22], 1.3]], round: [[0, 0, 5]],
      ponds: [[13, -15, 9, 6], [-22, 3, 6, 8]], rivers: [[[13, -15, 12, -8, 16, 0, 18, 18, 14, 34], 1.5]], bridges: [[9, -4, 20, -6.6, 1.9], [12, 10, 22, 8.6, 1.7]], bloom: [[-27, -21, 7], [-10, 13, 6], [6, 20, 6], [28, -20, 7]],
    },
    props: [
      ['arch', 14.4, -5.2, 7, 3.6, 1], ['arch', 17.4, 9.2, 6, 3.4, 1], ['pavilion', -19, -14, 5], ['wisteria', -27, -20], ['wisteria', -9, -20], ['wisteria', -4, 21], ['wisteria', 27, -21], ['cherry', 5, 7], ['maple', -30, 20], ['maple', 28, 20], ['maple', 5, -20], ['maple', 21, -24], ['cherry', -13, 23], ['pine', -33, -8], ['pine', 32, 2],
      ['hedge', -9, 6.4, 9, 0], ['hedge', 8, 15, 8, 0], ['hedge', -12, -3.4, 7, 1], ['hedge', 24, -14, 9, 0], ['hedge', 27, 14, 7, 1], ['stoneman', -11, 13.6], ['rock', 9.6, 24, 1.2], ['rock', -30, -3, 1.6], ['rock', 23, 24, 1], ['rock', 17.4, -22, 1.3],
      ['lamp', -5.4, 4.6], ['lamp', 5, -5.4], ['lamp', -14, -8.6], ['lamp', -7.4, 25], ['lamp', 27, -4.4], ['lamp', 26, 5], ['torii', -4, 27, 0], ['goose', -17.4, 17, 0.5], ['goose', -18.6, 18.4, 1.6], ['goose', -16, 18.8, 3], ['tent', 28, 9.6], ['campfire', 25.6, 8], ['jars', 30, 6.4], ['banner', 22.6, 12],
    ],
    scatter: [['flower', 260], ['pad', 50]],
    folk: [
      { id: 'hoshi', look: 'hoshi', x: -16.4, z: -11, f: 0.9, talk: (S) => (S.q('bolts') === -1 ? 'hoshi3' : S.party('luna') ? (S.lit('garden') ? 'hoshi2' : S.q('bolts') === 3 ? 'hoshi0' : 'hoshi1') : S.lit('garden') ? 'hoshiWait' : 'hoshiAlone') },
      { id: 'cho', look: 'cho', x: -5.2, z: -25, f: 0.4, when: (S) => S.q('invite') === 0, talk: () => 'cho0' },
      { id: 'kiku', look: 'kiku', x: -9.4, z: 12.2, f: -0.8, talk: (S) => S.by('flowers', 'kiku0', ['kiku1', 'kiku2'], 'kiku3') },
    ],
    camps: { patrol: { x: 25, z: 8, foes: ['ronin', 'spear', 'swordsman', 'archer'], once: true, done: (S) => { S.give('oil'); S.f.gardenOil = 1; } }, shadow: { x: 8, z: 22, foes: ['assassin', 'assassin'] }, north: { x: 28, z: -19, foes: ['archer', 'swordsman', 'assassin'] } },
    marks: [{ id: 'herbGarden', x: 32, z: 22, look: 'herb', item: 'herb', when: (S) => S.q('cure') === 0 }, { id: 'pageGarden', x: -28.6, z: -23, look: 'page', page: 'garden' }],
  },
  hollow: {
    map: [2, 2], half: [32, 40], ground: 8, tint: [0.5, 0.72, 0.82, 0.62],
    grass: [0.28, 0.36, 0.3], bloom: [0.45, 0.5, 1], trail: [0.46, 0.46, 0.44], air: [0.6, 0.64, 0.7], airLit: [0.6, 0.72, 1], lantern: [0, 9], mist: [0.13, 0.145, 0.17, 0.075],
    exits: [{ to: 'plain', side: 's', at: 0, w: 4 }, { to: 'garden', side: 'w', at: 22, w: 4 }, { to: 'temple', side: 'n', at: 0, w: 4 }],
    land: { paths: [[[0, 42, 1, 26, 0, 9, 3, -8, -2, -22, 0, -42], 2], [[-34, 22, -16, 24, 1, 26], 1.8], [[0, 9, -18, 6], 1.3], [[3, -8, 18, -7], 1.3]], rivers: [[[-34, -6, -22, -10, -14, -18, -18, -30, -34, -34], 1.8]], bloom: [[-22, -5, 5]] },
    props: [
      ['bell', -18, 6], ['bell', 18, -7], ['bell', -5, -25], ['crag', -27, 10, 4], ['crag', 27, 12, 5], ['crag', 25, -18, 4], ['crag', 10, -30, 4], ['crag', -10, 30, 3], ['crag', 12, 34, 3.4], ['crag', -28, -22, 4.4], ['crag', -12, -36, 3], ['crag', 27, -34, 5], ['crag', 29, 31, 3.4], ['crag', 28, -2, 4],
      ['pine', -9, 16], ['pine', 9, 18], ['pine', -12, -2], ['pine', 11, 0], ['pine', -7, -14], ['pine', 12, -19], ['pine', 20, 4], ['pine', -23, 16], ['pine', 6, -34], ['pine', -24, 34], ['pine', 18, 27], ['pine', 20, -28], ['dead', 6, 30], ['dead', -20, -1], ['dead', 8, -14], ['dead', -26, -14],
      ['rock', 14.6, 21, 1.2], ['rock', -4, 2, 0.9], ['rock', 5, -20, 1.1], ['rock', -14, 11, 1], ['lamp', 3.6, 30], ['lamp', -3, 18], ['lamp', 5.4, -3], ['lamp', 3, -32], ['torii', 0, -34, 0], ['torii', 0, -37, 0],
    ],
    scatter: [['fern', 260]],
    folk: [{ id: 'shinji', look: 'shinji', x: 13, z: 22.6, f: -0.6, job: 'sit', talk: (S) => (S.q('letter') === undefined ? 'shinji0' : 'shinji1') }],
    camps: { bellW: { x: -16, z: 4, foes: ['caster', 'ronin'] }, bellE: { x: 16, z: -5, foes: ['assassin', 'archer', 'assassin'] }, akagi: { x: -4, z: -20, foes: ['oni'], k: 0.42, once: true, sight: 10, done: (S) => S.boon('stone') }, south: { x: -6, z: 23, foes: ['swordsman', 'swordsman'] } },
    marks: [
      { id: 'herbHollow', x: -26, z: 18.6, look: 'herb', item: 'herb', when: (S) => S.q('cure') === 0 }, { id: 'pageHollow', x: 23.6, z: 28.6, look: 'page', page: 'hollow' }, { id: 'ironHollow', x: 21, z: -21.6, look: 'iron', item: 'iron' }, { id: 'iris', x: -23, z: -4.4, look: 'iris', item: 'iris', calm: true }, { id: 'oilHollow', x: -24, z: 29, look: 'oil', item: 'oil' },
      { id: 'bell0', x: -18, z: 6, look: '', bell: 0, r: 2.6 }, { id: 'bell1', x: 18, z: -7, look: '', bell: 1, r: 2.6 }, { id: 'bell2', x: -5, z: -25, look: '', bell: 2, r: 2.6 },
    ],
    // пока колокола молчат, на север не пройти: туман возвращает к началу тропы
    fog: (S) => S.q('bells') !== 2 && S.q('bells') !== -1, fogLine: -28, fogBack: [0, 33],
  },
  temple: {
    map: [2, 1], half: [24, 31], ground: 9, tint: [0.62, 0.6, 0.9, 0.42],
    grass: [0.28, 0.34, 0.3], bloom: [1, 0.55, 0.72], trail: [0.6, 0.56, 0.6], air: [0.9, 0.5, 0.6], airLit: [1, 0.55, 0.72], lantern: [0, -23],
    exits: [{ to: 'hollow', side: 's', at: 0, w: 4 }, { to: 'town', side: 'w', at: -9, w: 2.4, lock: (S) => (S.f.gate ? null : !S.f.part2 ? 'gateShut' : S.f.tomoe === 'alive' ? 'gateAsk' : 'gateHeavy') }, { to: 'swords', side: 'n', at: 17, w: 2.6, lock: (S) => (S.f.tomoe ? null : 'swordsShut') }],
    land: { paths: [[[0, 33, 0, 6], 2.6], [[0, 6, 0, -24], 3], [[0, -9, -26, -9], 1.8], [[10, -14, 17, -22, 17, -33], 1.5]], round: [[0, -8, 12]], bloom: [[-18, 14, 5], [18, 14, 5]] },
    props: [
      ['torii', 0, 27, 0], ['torii', 0, 22.6, 0], ['torii', 0, 18.2, 0], ['torii', 0, 13.8, 0], ['gate', 0, 7.4, 8.5, 0], ['wall', -13, 7.4, 17, 0], ['wall', 13, 7.4, 17, 0], ['wall', -21.6, -19.6, 14, 1], ['gate', -21.6, -9, 6.6, 1], ['wall', -21.6, 1, 12.8, 1], ['wall', 21.6, -9.6, 34, 1], ['hall', 0, -28.6, 22, 6],
      ['lamp', -5, 24.8], ['lamp', 5, 24.8], ['lamp', -5, 15.8], ['lamp', 5, 15.8], ['lamp', -13.6, 3.6], ['lamp', 13.6, 3.6], ['lamp', -13.6, -19.6], ['lamp', 13.6, -19.6], ['cherry', -18.4, -16], ['cherry', 18.4, -14], ['cherry', -16, 14], ['maple', 16, 15], ['pine', -20, 25], ['pine', 19, 26], ['rock', 18, -2, 1.4], ['rock', -18.6, -3, 1.1], ['banner', -4, 6], ['banner', 4, 6],
    ],
    folk: [{ id: 'tomoe', look: 'tomoe', x: 8, z: -19, f: -0.8, when: (S) => S.f.tomoe === 'alive' && !S.f.gate, talk: (S) => (S.q('gates') === 0 ? 'tomoeGate' : 'tomoe1') }],
    camps: { tomoe: { x: 0, z: -14, foes: ['tomoe'], once: true, arena: [0, -7.4, 13], line: 1.5, intro: (S) => (S.party('luna') ? 'tomoeIn' : 'tomoeInSolo'), outro: 'tomoeOut' }, noise: { x: -13, z: -4, foes: ['ronin', 'caster', 'spear'], once: true, when: () => false } },
    marks: [{ id: 'oilTemple', x: 11.6, z: -23.6, look: 'oil', item: 'oil', when: (S) => S.f.tomoe }, { id: 'gateBar', x: -20, z: -9, look: 'bar', talk: 'gateBar', r: 2.4, when: (S) => S.q('gates') === 0 && S.f.tomoe === 'dead' }],
    enter: (S) => { if (S.q('bells') === 2) S.end('bells', ['spirit']); if (S.q('gatekeeper') === undefined) S.begin('gatekeeper'); },
  },
};
/** Всё, что живёт рядом с главным путём: два крупных дополнения и новые уголки. У каждого свои места, дела и просьбы. */
export const EXTRA = [INN, NOON, WILDS, MISOKA, FEST];
Object.assign(PLACES, PLACES2, PLACES3, ...EXTRA.map((X) => X.places));
for (const id in VISIT) { const V = VISIT[id], P = PLACES[id]; P.folk.push(...(V.folk || [])); P.marks.push(...(V.marks || [])); P.camps = { ...P.camps, ...V.camps }; }   // что летнее дополнение ставит в старых местах
for (const id in PLACES) { settleHomes(id, PLACES[id], ASKS); settleSpots(id, PLACES[id]); settleDusk(id, PLACES[id]); }
// Названия мест, имена жителей и подписи находок — из text.js
for (const id in PLACES) {
  const P = PLACES[id], T = TEXT.places[id]; P.name = T.name; P.sub = T.sub; P.subLit = T.subLit;
  for (const o of P.folk) o.name = TEXT.people[o.nick || o.id]; for (const m of P.marks) { m.label = T.marks[m.id] || TEXT.marks[m.nick || m.id.replace(/(^loot|^jizo|^dig|^cat).*$/, '$1')] || ''; if (m.aims) m.face = m.aims.map((to) => { const o = P.marks.find((q) => q.id === to), [x, z] = o ? [o.x, o.z] : P.rays.ends[to]; return Math.atan2(x - m.x, z - m.z); }); }   // куда смотрит зеркало в каждом положении
}
/** Что написать под названием места: пока здесь темно — одно, когда люди вспомнили — другое. В Мисоке фонарь горит всегда, там всё меняет конец истории. */
export const signOf = (T, id) => [PLACES[id].name, (id === 'misoka' ? T.f.misoka : T.lit[id]) ? PLACES[id].subLit : PLACES[id].sub];
/** Тепло ли здесь: от этого зависит песня места. Обычно хватает большого фонаря, а в Мисоке, как и с подписью, всё решает конец истории.
 *  На острове вечер приходит и сам, когда солнце отпустили. После рассвета светло везде, кроме земель, где всегда ночь. А если утра не будет, в дальних покоях снова только спят. */
export function warmAt(T, id) {
  const { misoka, noon, final } = T.f, { area } = PLACES[id]; if (id === 'misoka') return !!misoka; if (id === 'rooms' && final === 'night') return false;
  return !!T.lit[id] || (area === 'noon' ? noon === 'set' || noon === 'bye' : area !== 'inn' && area !== 'misoka' && (final === 'keeper' || final === 'four'));
}
export const BACK = { e: 'w', w: 'e', n: 's', s: 'n' };

// ---------------------------------------------------------------- земля
// Четыре слоя — тропа, вода, поле, цветы. В каждом — расстояние до края слоя: внутри больше нуля. По ним рисует шейдер и ходят бойцы.
export const LAND = 192, REACH = 4;
const WADE = 0.8;   // мелководье: на столько метров от берега можно зайти в воду
const segment = (x, z, a, b, c, d) => { const u = c - a, v = d - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1); return Math.hypot(x - a - u * t, z - b - v * t); };
const line = (x, z, pts) => { let m = 99; for (let i = 0; i + 3 < pts.length; i += 2) m = Math.min(m, segment(x, z, pts[i], pts[i + 1], pts[i + 2], pts[i + 3])); return m; };
const oval = (x, z, [a, b, rx, rz]) => (1 - Math.hypot((x - a) / rx, (z - b) / rz)) * Math.min(rx, rz);
function layers(L, x, z) {
  const wob = Math.sin(x * 0.55 + Math.sin(z * 0.37) * 1.7) * 0.32 + Math.sin(z * 0.83 + x * 0.21) * 0.24; let p = -99, w = -99, f = -99, b = -99;   // берега неровные
  for (const [pts, h] of L.paths || []) p = Math.max(p, h - line(x, z, pts) + wob * 0.6);
  for (const [a, c, r] of L.round || []) p = Math.max(p, r - Math.hypot(x - a, z - c) + wob * 0.5);
  if (L.flood) { let isle = -99; for (const o of L.isles) isle = Math.max(isle, oval(x, z, o)); for (const s of L.ways) { const d = L.wayW - segment(x, z, ...s); isle = Math.max(isle, d); p = Math.max(p, d - 0.45); } w = -isle - wob; }
  for (const o of L.ponds || []) w = Math.max(w, oval(x, z, o) + wob);
  for (const [pts, h] of L.rivers || []) w = Math.max(w, h - line(x, z, pts) + wob);
  const shore = w;   // до берега без мостов: рядом с мостом глубоко, хоть он и близко
  for (const [x1, z1, x2, z2, h] of L.bridges || []) { const d = h - segment(x, z, x1, z1, x2, z2); w = Math.min(w, -d); }
  for (const [a, c, hx, hz] of L.fields || []) f = Math.max(f, Math.min(hx - Math.abs(x - a), hz - Math.abs(z - c)));
  for (const [pts, h] of L.beds || []) f = Math.max(f, h - line(x, z, pts) + wob);
  for (const [a, c, r] of L.bloom || []) b = Math.max(b, r - Math.hypot(x - a, z - c) + wob * 2);
  return [p, w, f, b, shore];
}
const spanOf = (P) => Math.max(...P.half) + 16;
/** Обмер земли места: байты для видеокарты, глубина воды и расстояние до берега. Это до 100 мс счёта, поэтому обычно всё готовит фоновый поток. */
export function survey(id) {
  const P = PLACES[id], span = spanOf(P), map = new Uint8Array(LAND * LAND * 4), wetAt = new Float32Array(LAND * LAND), shoreAt = new Float32Array(LAND * LAND);
  for (let j = 0; j < LAND; j++) for (let i = 0; i < LAND; i++) {
    const q = layers(P.land, ((i + 0.5) / LAND * 2 - 1) * span, ((j + 0.5) / LAND * 2 - 1) * span), o = j * LAND + i; wetAt[o] = clamp(q[1], -REACH, REACH); shoreAt[o] = clamp(q[4], -REACH, REACH);
    for (let k = 0; k < 4; k++) map[o * 4 + k] = Math.round(clamp(q[k] / REACH * 0.5 + 0.5, 0, 1) * 255);
  }
  return { map, wetAt, shoreAt };
}
const surveys = new Map();
/** Принимает обмер из фонового потока. */
export const keepSurvey = (id, s) => { surveys.set(id, s); };
/** Карта земли места и быстрый вопрос «здесь вода?». */
function landOf(id) {
  const span = spanOf(PLACES[id]), { map, wetAt, shoreAt } = surveys.get(id) || survey(id); surveys.delete(id);
  const smoothly = (at) => (x, z) => {   // между точками карты — плавно
    const u = clamp((x / span + 1) / 2 * LAND - 0.5, 0, LAND - 1.001), v = clamp((z / span + 1) / 2 * LAND - 0.5, 0, LAND - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * LAND + i;
    return (at[o] * (1 - a) + at[o + 1] * a) * (1 - b) + (at[o + LAND] * (1 - a) + at[o + LAND + 1] * a) * b;
  };
  return { span, map, deep: smoothly(wetAt), shore: smoothly(shoreAt) };
}

/** Комната-место: границы, препятствия, свет. lit — горит ли большой фонарь. */
const ready = new Map(), ground = new Map();
/** white — место засыпало снегом (WHITE в misoka.js): земля та же, а вещей больше. grow — что уже построили (P.grow): Тёплый луг растёт по ходу истории. */
export function placeRoom(id, lit, white = false, grow = '') {
  const mark = (white ? '*' : '') + (grow ? '/' + grow : ''), key = id + mark + (lit ? '+' : ''); if (ready.has(key)) return ready.get(key);
  const other = ready.get(id + mark + (lit ? '' : '+')), P = other ? other.P : white ? { ...PLACES[id], ...SNOWED, props: [...PLACES[id].props, ...WHITE[id]] } : grow ? { ...PLACES[id], props: [...PLACES[id].props, ...PLACES[id].build(grow)] } : PLACES[id], same = other || ready.get(id) || ready.get(id + '+') || (grow && ground.get(id)), [hx, hz] = P.half, land = same ? same.land || same : landOf(id), colliders = [], boxes = [], props = [...P.props, ['beacon', ...P.lantern]];
  for (const p of props) for (const c of solidOf(p)) (c.r ? colliders : boxes).push(c);
  // трава, камыш и цветы — на своих местах при каждом входе
  const rnd = makeRng(11 + id.length * 77), scatter = other ? other.scatter : [];
  if (!other) for (const [k, n] of P.scatter || []) for (let i = 0; i < n; i++) {
    const x = (rnd() * 2 - 1) * (hx + 10), z = (rnd() * 2 - 1) * (hz + 10), [p, w, f] = layers(P.land, x, z), wet = land.deep(x, z), s = 0.7 + rnd() * 0.6, a = rnd() * TAU;
    if (p > -0.5 || f > 0 || [...colliders, ...boxes].some((c) => (c.r ? Math.hypot(c.x - x, c.z - z) < c.r + 0.5 : Math.abs(c.x - x) < c.hx + 0.5 && Math.abs(c.z - z) < c.hz + 0.5))) continue;
    if (k === 'pad' ? wet > 0.6 && wet < 3.6 : k === 'reed' ? wet > -0.5 && wet < 1.4 : wet < -0.4) scatter.push([k, x, z, s, a]);
  }
  const lights = [];
  for (const [k, x, z] of props) {
    if (k === 'beacon' && lit) lights.push([x, 3.4, z, 2.6, 1.7, 0.75]); else if (k === 'campfire' || k === 'forge') lights.push([k === 'forge' ? x - 2.2 : x, 1, z + (k === 'forge' ? 0.6 : 0), 1.3, 0.6, 0.2]); else if (k === 'lamp') lights.push(lit ? [x, 1.5, z, 1.1, 0.72, 0.34] : [x, 1.5, z, 0.16, 0.18, 0.3]);
  }
  for (const p of props) lights.push(...SUMMER.light(...p));
  const r = { place: id, theme: id, P, lit: !!lit, s: 0, half: [hx, hz], b: { x0: -hx, x1: hx, z0: -hz, z1: hz }, colliders, boxes, props, homes: homesOf(props), scatter, land, wet: (x, z) => land.deep(x, z) > 0 && land.shore(x, z) > WADE, lights, T: { petal: lit ? P.airLit : P.air, tint: P.tint } };
  if (grow) { ground.set(id, land); for (const k of ready.keys()) if (k.startsWith(id + '/') && k !== id + mark && k !== id + mark + '+') ready.delete(k); }   // прежние ступени луга больше не понадобятся
  ready.set(key, r); return r;
}
