// Новогоднее дополнение «Лишняя чашка»: деревня Мисока, где семь лет не было ни одной беды. План истории — MISOKA.md. Попадают туда на санях от большого фонаря деревни Оноё.
// Здесь места, дела разговоров и всё, что двигает задания; слова — в text.js. Устройство мест — как в places.js.
// S.f.nm_* — какие имена Яоми узнала; S.f.misoka — чем кончилось: 'let' (ушёл Тоси), 'self' (ушла она), 'open' (мешок развязали). S.f.mask — что сделали с двенадцатой маской: 'off' или 'home'.
// tracks — следы, которые уже есть на снегу; cover — сколько снега на крышах и ветках; snowfall — густо ли он идёт.

/** Семеро, которых забыли: кто за каким словом прячется и кто его говорит. Порядок — в каком уходили. */
export const LOST = ['shino', 'kyubei', 'shinta', 'ryuhei', 'yasuti', 'yohei', 'toku'];
const knows = (S) => LOST.filter((k) => S.f['nm_' + k]).length, over = (S) => S.f.misoka, done = (S, id) => S.q(id) === -1, asked = (S) => S.q('cups') !== undefined;
/** Хозяин дома: знакомство, пара слов, вопрос о чашке, пока слово не узнано, и то, что стало с ним потом. */
const host = (id, nm) => (S) => (over(S) ? `${id}_${over(S)}` : !S.heard(id + '0') ? id + '0' : !asked(S) ? id + '1' : S.f['nm_' + nm] ? id + '2' : id + 'Cup');
/** Кого звали домой и кто теперь снова дома. */
const back = (S) => over(S) === 'open';
const EVE = (S) => !over(S);

const X = 'misoka', NIGHT = { area: X, skin: X, cover: 0.92, grass: [0.74, 0.82, 1], bloom: [1, 0.86, 0.6], trail: [0.62, 0.68, 0.84], air: [0.86, 0.92, 1], airLit: [1, 0.96, 0.9] };
const places = {
  misoka: {
    ...NIGHT, map: [1, 2], half: [38, 32], ground: 28, snowfall: 0.8, tint: [1.0, 0.86, 0.72, 0.3], trail: [0.72, 0.68, 0.7], lantern: [7.4, 6.6], start: [0, 20.6],
    exits: [{ to: 'slope', side: 'w', at: 0, w: 3.2 }, { to: 'stairs', side: 'n', at: 0, w: 3.2 }],
    land: { paths: [[[0, 32, 0, 18, 0, 0, 0, -34], 2.5], [[-40, 0, -20, 1, 0, 0], 2.2], [[0, 0, 14, 1, 24, -4], 1.7], [[0, 13, -10, 12, -22, 11], 1.6], [[0, 13, 10, 13, 24, 10], 1.6], [[0, -11, -13, -11.6], 1.6], [[0, -11, 13, -10.6], 1.6]], round: [[0, 0, 9]], bloom: [[0, -2, 8], [-16, 6, 5], [18, 3, 5]] },
    tracks: [['sled', 0.6, 34, 0.4, 27, 4.6, 22.4], ['walk', 0, 19, -3, 11, -9, 5, -13, -9], ['walk', 4, 19, 6, 12, 12, 14, 20, 11], ['run', -4, 7, 5, 9, 8, 1, 3, -8, -6, -7, -9, 1, -4, 7], ['walk', -10, 11, -20, 8, -30, 2, -37, 1], ['walk', 3, -11, 1, -22, 0, -33], ['walk', 26, 2, 20, 4, 12, 3]],
    props: [
      ['fir', 0, -2.6, 10], ['gifts', 1.8, -0.2, 5], ['gifts', -1.9, -0.4, 6], ['gifts', 0.1, 0.4, 3], ['campfire', -6.6, 4.6], ['bench', -8.8, 3.6, 2.4], ['bench', -4.8, 6.8, 2.4],
      ['lights', 0, 15.4, 10, 0], ['lights', 0, 9.8, 9, 0], ['lights', 0, -12.6, 9, 0], ['lights', 0, -20, 9, 0], ['lights', -13, 1.2, 8, 1], ['lights', 13.6, 1, 8, 1], ['lights', -21, 0.6, 8, 1],
      ['fir', -8.6, -7.4, 4.2], ['fir', 8.8, -6.8, 4.6], ['fir', -17, 7.4, 3.8], ['fir', 16.6, 7.6, 4.2], ['fir', -5.8, 20.6, 4.4], ['fir', 6.8, 16.2, 3.6], ['fir', 32.6, 6.4, 4.8], ['fir', -33, 9.6, 5],
      ['gifts', -8, -6, 3], ['gifts', 9.8, -5.6, 3], ['gifts', -5, 21.6, 2], ['gifts', 15.8, 8.6, 3], ['snowman', -3.4, 12.6, 0.4], ['snowman', 11.4, 4.4, -0.7], ['snowman', 20.6, -11.6, 0.2], ['snowman', -31.6, -1.6, 1.2], ['kamakura', -13.6, 5.4, 0.9], ['kamakura', 19.6, 4, -0.9], ['kamakura', -4.6, -17.4, 0.6],
      ['icelamp', -2.6, 17.6], ['icelamp', 2.6, 17.6], ['icelamp', -2.6, -15.6], ['icelamp', 2.6, -15.6], ['icelamp', -2.6, -24], ['icelamp', 2.6, -24], ['icelamp', -26, 2.8], ['icelamp', -26, -1.8], ['icelamp', -12, 7.6], ['icelamp', 18, 5.6],
      ['bank', -4, 24.6, 9, 1], ['bank', 4.2, 28.6, 6, 1], ['bank', -4, -23, 11, 1], ['bank', 4, -23, 11, 1], ['bank', -30, 3.6, 9, 0], ['bank', -31.6, -3, 7, 0], ['bank', 30, 12.6, 6, 0], ['bank', -15, 25.6, 10, 0],
      ['stall', 6.4, -10.8], ['well', -13.8, -4.4], ['block', -31.6, -12.6], ['sled', 28.6, 3.4], ['jars', 19.2, -10.6], ['hay', 8.8, 25.6], ['shrine', 32.6, -17.6], ['torii', 0, -28, 0], ['notice', -5.4, 9.4, 0.5],
      ['barrel', 20.4, -16.6], ['barrel', 22, -17.4], ['barrel', 21.4, -15.2],
      ['spruce', -34, -24], ['spruce', -27, -26], ['spruce', 34, -26], ['spruce', 26, -24], ['spruce', 34, 24], ['spruce', -35, 25], ['spruce', 33, -10], ['spruce', -6, -26], ['spruce', 7.4, -27], ['lamp', -5, 14.4], ['lamp', 5, 12.6], ['lamp', -10.4, -10.4], ['lamp', 10, -9], ['lamp', -18, -2], ['lamp', 21.6, 1], ['lamp', -16.6, 10.6], ['lamp', 17, 11.6],
    ],
    folk: [
      { id: 'toshi', look: 'toshi', x: 3.4, z: 4.6, f: 0.3, when: (S) => !(S.q('bean') >= 1 || done(S, 'bean')) || (over(S) && over(S) !== 'let'), talk: (S) => (over(S) ? 'toshi_' + over(S) : S.q('sled') === 2 ? 'toshi2' : S.q('sled') === 3 ? 'toshi3' : S.q('cups') !== undefined && !S.f.nm_toku ? 'toshiCup' : S.q('mask12') === 0 ? 'toshiMask0' : S.q('mask12') >= 1 ? 'toshiMask1' : S.q('bean') === 0 ? 'toshiBean' : 'toshi4') },
      { id: 'sudzu', look: 'sudzu', x: -3.2, z: 5.4, f: 0.6, when: (S) => !S.q('snowball') || S.q('snowball') !== 1, talk: (S) => (over(S) ? 'sudzu_' + over(S) : S.q('bean') === 0 ? 'sudzuBean' : S.q('bean') !== undefined ? 'sudzuWait' : !S.heard('sudzu0') ? 'sudzu0' : S.q('mask12') === 1 ? 'sudzuMask' : asked(S) && !S.heard('sudzuCups') ? 'sudzuCups' : 'sudzu1') },
      { id: 'horse', look: 'horse', critter: true, x: 5.4, z: 26.2, f: 3, talk: (S) => (over(S) === 'let' ? 'horse_let' : S.heard('horse0') ? 'horse1' : 'horse0') },
      { id: 'zenpati', look: 'zenpati', x: 8.6, z: 19.4, f: -1.4, talk: (S) => (S.q('barrel') === undefined ? 'zenpati0' : S.q('barrel') === 0 ? 'zenpati1' : S.q('barrel') === 1 ? 'zenpati2' : 'zenpati_' + S.f.barrel) },
      // обход: семеро в масках ходят по улице, и один из них не оставляет следов
      ...[[[-14, 2], [-24, 3], [-14, 8], [-6, 9]], [[12, 3], [22, 1], [16, 12], [6, 11]], [[-3, -14], [-9, -9.4], [3, -17], [4, -10]], [[2, 12], [-2, 20], [-8, 13], [4, 8]], [[24, 9], [14, 13], [26, 2], [18, 0]], [[-20, 9], [-28, 6], [-16, 13], [-8, 12]]].map((walk, i) => ({ id: 'maskman', look: 'maskman' + i, x: walk[0][0], z: walk[0][1], f: i, walk, when: (S) => S.q('mask12') === 1, talk: (S) => (S.heard('mk' + i) ? 'mkAgain' : 'mk' + i) })),
      { id: 'maskman', look: 'maskman6', airy: true, x: 10, z: -12, f: 0, walk: [[10, -12], [4, -9], [9, 8.6], [14, 14], [9, 10], [6, -13]], when: (S) => S.q('mask12') === 1, talk: () => 'mkT' },
      { id: 'yohei', look: 'maskman6', airy: true, x: 21.6, z: 9.8, f: 0.4, when: (S) => S.q('mask12') === 2, talk: () => 'maskDoor' },
      // те, кого вернули
      { id: 'ryuhei', look: 'ryuhei', x: 21.4, z: -7.6, f: -1.2, when: back, talk: () => 'ryuhei' }, { id: 'yasuti', look: 'yasuti', x: -21.6, z: 11.2, f: 2.6, when: back, talk: () => 'yasuti' },
    ],
    marks: [
      { id: 'sleigh', x: 4.6, z: 21.8, r: 2.8, look: 'sleigh', talk: 'sleighHome' },
      { id: 'cupsTable', x: -6.6, z: 7.6, look: 'cups', talk: (S) => (asked(S) ? 'cupsLook2' : 'cupsLook'), r: 1.9 },
      { id: 'fortune', x: 30.6, z: -15.4, look: 'omikuji', talk: (S) => (S.f.bad ? 'fortuneTie' : S.f.fortune ? 'fortuneWait' : S.q('fortune') === undefined ? 'fortune0' : 'fortuneDraw'), r: 2.4 },
      { id: 'omiPine', x: 6.4, z: -25.2, look: 'omipine', talk: (S) => (S.f.bad ? 'pineTie' : 'pineLook'), r: 2.6 },
      { id: 'debtBarrel', x: 21.4, z: -14, look: '', talk: (S) => (S.q('barrel') === 0 ? 'barrel0' : S.q('barrel') === 1 ? 'barrel1' : 'barrel2'), r: 2.2, when: (S) => S.q('barrel') !== undefined },
      ...[[-9.4, -5.6], [10.6, -4.4], [-5, 18.8], [14.6, 9.4], [-31.4, 10.6], [31.4, 7.8]].map(([x, z], i) => ({ id: 'gift' + i, x, z, look: 'gift', hue: i, talk: 'gift' + i, r: 1.9, when: (S) => !S.f['gift' + i] })),
    ],
    enter: (S) => {
      S.T.lit.misoka = 1; S.f.fortune = 0; if (S.q('sled') === 1) S.to('sled', 2); if (!S.heard('misokaIn')) S.say('misokaIn');
      if (over(S) && !S.heard('misokaAfter_' + over(S))) S.say('misokaAfter_' + over(S));
    },
  },

  // ---------------------------------------------------------------- кедровый склон: сарай с масками и следы, которые обрываются
  slope: {
    ...NIGHT, map: [0, 2], half: [34, 32], ground: 29, snowfall: 1, tint: [0.6, 0.72, 1.0, 0.5], lantern: [-3, 12],
    exits: [{ to: 'misoka', side: 'e', at: 2, w: 3.2 }],
    land: { paths: [[[36, 2, 20, 4, 6, 8, -4, 9, -12, 2, -10, -10], 1.7], [[-4, 9, -14, 18, -24, 22], 1.4]], round: [[-3, 9, 4.6]], ponds: [[22, 21, 7, 4.4]], bloom: [[-24, 22, 4]] },
    // одиннадцать ушли в деревню, двенадцатый — на поляну, и там его следы кончаются
    tracks: [...[0, 1, 2, 3, 4].map((i) => ['walk', -9 + i * 0.7, -9, -10 + i * 0.7, 2, -4 + i * 0.4, 8 + i * 0.5, 6, 7.4 + i * 0.5, 20, 3 + i * 0.6, 33, 1.4 + i * 0.5]), ['walk', -7, -11, 0, -13, 8, -16, 13.4, -19], ['run', -24, 21, -18, 12, -21, 2, -17, -6]],
    props: [
      ['shed', -9, -13.6, 6, 4.4], ['campfire', -3, 5.6], ['block', -15, -10], ['sled', -14.6, -14.4], ['torii', 27.6, 3, 1], ['stoneman', 24, 6.4], ['stoneman', 24, -0.6], ['shrine', -26, 24], ['rock', 14, 12, 1.4], ['rock', -20, 8, 1.2], ['rock', 4, -4, 1.5], ['rock', 24, -14, 1.7], ['crag', -30, -26, 3.6], ['crag', 29, -27, 3.4], ['crag', -31, 3, 3],
      ['bank', 14, 7.6, 8, 0], ['bank', -16.6, 5, 7, 1], ['snowman', 9.6, 3.6, 0.6], ['icelamp', 19, 6.4], ['icelamp', 19, 1.4], ['icelamp', 7, 10.6], ['icelamp', -8, 11.4], ['fir', -7.6, 14.4, 4.2], ['gifts', -6.4, 15.4, 2],
      ...[[-22, -4], [-24, -14], [-18, -22], [-9, -24], [0, -22], [2, -11], [8, -26], [17, -25], [22, -20], [20, -8], [13, -8], [28, -9], [30, 12], [26, 16], [14, 19], [12, 27], [2, 22], [3, 28], [-8, 24], [-13, 28], [-20, 28], [-30, 16], [-28, 12], [-26, -8], [6, 15.6], [-13, 11], [-19, 15], [30, 26], [-31, -10]].map(([x, z]) => ['spruce', x, z]),
      ['lamp', 12, 4.4], ['lamp', -13, 7.6], ['lamp', -6, -8], ['lamp', 28, 7.4],
    ],
    folk: [{ id: 'monjiro', look: 'monjiro', x: -20.6, z: 19.4, f: 0.8, job: 'sit', when: (S) => S.f.barrel === 'hush', talk: () => 'monjiroFree' }],
    camps: { grudge: { x: 19, z: 13, foes: ['swordsman', 'spear', 'archer'] }, grove: { x: -22, z: -18, foes: ['ronin', 'assassin'], once: true, done: (S) => S.give('oil') }, pond: { x: 24, z: -3, foes: ['caster', 'swordsman'], when: (S) => S.q('mask12') !== undefined } },
    marks: [
      { id: 'clHooks', x: -9, z: -10.6, look: 'hooks', talk: 'clHooks', clue: true, r: 2.6 }, { id: 'clTrail', x: 13.6, z: -19.4, look: 'lasttrack', talk: 'clTrail', clue: true, r: 2.4 },
      { id: 'giftS', x: -5.4, z: 16, look: 'gift', hue: 2, talk: 'giftS', r: 1.9, when: (S) => !S.f.giftS }, { id: 'saplings', x: -24, z: 21.4, look: 'marker7', talk: 'saplings', r: 2.6 },
    ],
    enter: (S) => { if (!S.heard('slopeIn')) S.say('slopeIn'); },
  },

  // ---------------------------------------------------------------- лестница колокола: каждый удар стирает, если его не отбить
  stairs: {
    ...NIGHT, map: [1, 1], half: [15, 46], ground: 30, snowfall: 1, tint: [0.62, 0.7, 1.0, 0.46], lantern: [-5.4, -29],
    exits: [{ to: 'misoka', side: 's', at: 0, w: 3 }, { to: 'peak', side: 'n', at: 0, w: 3, lock: (S) => (S.q('bean') >= 2 || done(S, 'bean') ? null : 'peakShut') }],
    land: { paths: [[[0, 48, 0, 20, 0, -24, 0, -48], 3]], round: [[0, -32, 6.6]], bloom: [[0, -32, 8]] },
    tracks: (T) => (T.q.bean >= 1 && T.q.bean !== -1 ? [['run', 0.8, 45, 1.4, 30, -0.6, 12, 0.8, -6, -1.4, -22, -2.4, -34, -1, -46]] : [['walk', 0.6, 45, -0.8, 22, 0.8, 0, 0, -24]]),
    props: [
      ['steps', 0, 38, 5.6, 9], ['steps', 0, 26, 5.6, 9], ['steps', 0, 14, 5.6, 9], ['steps', 0, 2, 5.6, 9], ['steps', 0, -10, 5.6, 9], ['bigbell', 0, -36], ['torii', 0, 41, 0], ['torii', 0, -22, 0],
      ...[34, 22, 10, -2, -14].flatMap((z) => [['stoneman', -4, z], ['stoneman', 4, z], ['icelamp', -3.6, z - 6], ['icelamp', 3.6, z - 6]]), ['rock', -2, 31.6, 0.8], ['rock', 2.1, 19.6, 0.85], ['rock', -1.8, 7.6, 0.8], ['rock', 1.9, -4.4, 0.85], ['rock', -2, -16.4, 0.8],
      ['hut', 8.4, -31, 5, 4], ['campfire', 4.4, -28], ['bench', 4.4, -26.4, 2.4], ['fir', -8.4, -34, 5], ['gifts', -7.2, -32.8, 3], ['lights', 0, -27.6, 9, 0],
      ...[[-9, 40], [9, 37], [-10, 28], [10, 25], [-8, 17], [9, 13], [-10, 5], [8, 1], [-9, -7], [10, -11], [-8.6, -19], [9, -21], [-12, 34], [12, 31], [-12, 11], [12.6, 6], [-12.6, -13], [12, -39], [-11, -41]].map(([x, z]) => ['spruce', x, z]),
    ],
    folk: [
      { id: 'megen', look: 'megen', x: 3.2, z: -33.6, f: 0.2, talk: (S) => (over(S) ? (S.f['meg_' + over(S)] ? 'megenBell' : 'megen_' + over(S)) : S.q('bean') === 1 ? 'megenRun' : done(S, 'bean') ? 'megenUp' : S.q('cups') === 1 ? 'megen1' : done(S, 'cups') ? 'megenBell' : S.heard('megen0') ? 'megen0w' : 'megen0') },
      { id: 'shino', look: 'shino', x: 6.2, z: -34.8, f: -0.6, when: (S) => back(S) && !S.heard('shinoHome'), talk: () => 'shinoHome' },
    ],
    marks: [{ id: 'bellRope', x: 0, z: -33.6, look: '', talk: (S) => (S.q('bells108') === undefined ? 'bellLook' : 'megenBell'), r: 2 }],
    enter: (S) => { if (S.q('bean') === 1) S.say('stairsRun'); else if (!S.heard('stairsIn')) S.say('stairsIn'); },
    /** Шаг места: волны от колокола. toll — счёт игры «Сто восемь ударов», иначе колокол бьёт, только пока Яоми бежит за Тоси. */
    step(S, w, us, { zone, emit, STEP }) { bellStep(S, w, us, zone, emit, STEP); },
  },

  // ---------------------------------------------------------------- перевал: семь примятых мест и восьмое
  peak: {
    ...NIGHT, map: [1, 0], half: [26, 28], ground: 31, snowfall: 1.4, tint: [0.7, 0.76, 1.0, 0.42], bare: 'n', lantern: [9, 17], start: [0, 22],
    exits: [{ to: 'stairs', side: 's', at: 0, w: 3 }],
    land: { paths: [[[0, 30, 0, 14], 2.2]], bloom: [[0, -8, 10]] },
    tracks: (T) => [...[0, 1, 2, 3, 4, 5, 6].map((i) => ['seat', -9 + i * 2.6, -13.4]), ...(T.f.misoka ? [] : [['seat', 9.2, -13.4], ['run', 0, 27, 1, 14, 5, 2, 8.4, -11]])],
    props: [
      ['torii', 0, 19, 0], ['menhir', -17, -10, 1.3], ['menhir', 17.4, -11, 1.4], ['menhir', -14, -22, 1.2], ['menhir', 14, -22, 1.2], ['crag', -22, 6, 3], ['crag', 22, 4, 3.2], ['crag', -21, -22, 3.4], ['crag', 21.6, -22, 3.2], ['cairn', -6, 16], ['cairn', 6, 20.4], ['rock', -12, 10, 1.3], ['rock', 13, 11, 1.1],
      ['icelamp', -2.6, 16], ['icelamp', 2.6, 16], ['icelamp', -2.6, 23], ['icelamp', 2.6, 23], ['spruce', -17, 20], ['spruce', 18, 21], ['spruce', -12, 25], ['spruce', 13, 25],
    ],
    folk: [
      { id: 'toshi', look: 'toshi', x: 8.6, z: -11.6, f: -0.5, job: 'sit', when: (S) => EVE(S) && S.campOf('year') !== 1 && S.campOf('year') !== 2, talk: (S) => (S.q('oldyear') === 0 ? 'toshiPeak' : 'toshiPeak2') },
    ],
    camps: { year: { x: 0, z: -14, foes: ['year'], once: true, when: () => false, arena: [0, -7, 12], line: 4.4, intro: () => 'yearIn', outro: 'yearOut' } },
    marks: [{ id: 'seats', x: -1.2, z: -11.6, look: '', talk: (S) => (over(S) ? 'seats_' + over(S) : 'seats'), r: 2.4, when: (S) => over(S) || S.campOf('year') === 0 }],
    enter: (S) => { if (S.q('bean') !== undefined && !done(S, 'bean')) { S.end('bean', ['wind']); S.begin('oldyear'); } if (!S.heard('peakIn')) S.say('peakIn'); },
  },
};

// ---------------------------------------------------------------- колокол
/** Волна идёт от колокола вниз по лестнице. Отбила — цела; нет — теряешь жизнь и съезжаешь на десяток ступеней. */
const BELL = [0, -36], WAVE = 9.5, FAR = 86;
/** Сколько секунд до следующего удара: чем дальше счёт, тем чаще. */
export const beatOf = (n) => Math.max(0.62, 2.3 * Math.pow(0.984, n));
export const TOLL = { need: 30, all: 108, miss: 3 };
function bellStep(S, w, us, zone, emit, STEP) {
  const run = S.q('bean') === 1, G = w.toll; if (!run && !G) return;
  const ring = (v, max) => { zone(w, 'ring', BELL[0], BELL[1], { v, max, r: 0, dmg: 1, push: run ? 9 : 2, toll: true }); emit(w, 'bell', { x: BELL[0], z: BELL[1], n: 1 }); };
  if (run) { w.tollT = (w.tollT ?? 1.6) - STEP; if (w.tollT <= 0) { w.tollT = 3.4; ring(WAVE, FAR); } if (us.some((h) => h.z < -24)) { S.to('bean', 2); w.zones = w.zones.filter((q) => !q.toll); S.say('megenRun'); } return; }
  G.t -= STEP; if (G.t <= 0 && G.sent < TOLL.all) { G.sent++; G.t = beatOf(G.sent); ring(10.5, 16); }
}
/** Удар колокола отбит или пропущен: счёт «Ста восьми». Зовёт story.js. */
export function tolled(S, w, ok) {
  const G = w.toll; if (!G) return; if (ok) { G.n++; if (G.n < TOLL.all) return; } else if (++G.miss < TOLL.miss) return;
  w.toll = null; w.zones = w.zones.filter((q) => !q.toll); S.f.tollLast = G.n; const best = G.n > (S.f.toll || 0); if (best) S.f.toll = G.n; S.say(G.n >= TOLL.all ? 'toll108' : S.q('bells108') === 0 && G.n >= TOLL.need ? 'tollWon' : best ? 'tollBest' : 'tollLost');
}

/** Узнать имя: слово из речи, которое оказалось человеком. */
const name = (id, next) => (S) => { S.f['nm_' + id] = 1; S.note2?.(id); return next; };
const met = (id) => (S) => { S.f['met_' + id] = 1; };
const finish = (S, how) => { S.f.misoka = how; S.end('oldyear', [how === 'let' ? 'luckyear' : how === 'self' ? 'ownname' : 'fullhouse']); S.T.lit.peak = 1; };

export const MISOKA = {
  places, main: ['sled', 'cups', 'mask12', 'bean', 'oldyear'], side: ['names7', 'bells108', 'fortune', 'barrel'],
  need: { sled: 3, cups: 3, mask12: 2, names7: 7 },
  count: { sled: (T, sum) => sum(['met_densi', 'met_kima', 'met_tokuzo', 'met_tise', 'met_kama', 'met_sawa']), cups: (T, sum) => sum(LOST.map((k) => 'nm_' + k)), names7: (T, sum) => sum(LOST.map((k) => 'nm_' + k)), mask12: (T, sum) => sum(['clHooks', 'clTrail']) },
  auto(S) {
    if (S.lit('village')) S.begin('sled'); if (S.q('sled') === 2 && S.full('sled')) S.to('sled', 3);
    if (S.q('cups') === 0 && S.full('cups')) S.to('cups', 1); if (S.q('mask12') === 0 && S.full('mask12')) S.to('mask12', 1);
    if (S.q('names7') === 0 && S.full('names7')) S.end('names7', ['memory']);
  },
  deeds: {
    toshi0: (S) => S.to('sled', 1),
    sleighGo: (S) => S.sail('misoka', [0, 20.6], 'n'), sleighBack: (S) => S.sail('village', [6.4, 9.4], 's'),
    toshi3: (S) => { S.end('sled', ['heart']); S.begin('cups'); S.begin('names7'); },
    densi0: met('densi'), kima0: met('kima'), tokuzo0: met('tokuzo'), tise0: met('tise'), kama0: met('kama'), sawa0: met('sawa'),
    densiYes: name('shino'), kimaYes: name('kyubei'), tokuzoYes: name('shinta'), tiseYes: name('ryuhei'), kamaYes: name('yasuti'), sawaYes: name('yohei'), toshiYes: name('toku'),
    megen1: (S) => { S.end('cups', ['spirit']); S.begin('mask12'); },
    // двенадцатая маска
    mkT2: (S) => { S.f.nm_yohei = 1; },
    maskOff: (S) => { S.f.mask = 'off'; S.end('mask12', ['hunter']); S.begin('bean'); }, maskHome: (S) => { S.f.mask = 'home'; S.to('mask12', 2); },
    maskDoor: (S) => { S.end('mask12', ['hunter']); S.begin('bean'); },
    sudzuBean: (S) => { S.to('bean', 1); S.trail('run', 3.4, 3, 1, -9, -0.6, -20, 0.6, -33); },
    // Старый Год
    toshiPeak: (S) => { S.to('oldyear', 1); S.camp('year'); },
    yearOut: (S) => { S.to('oldyear', 2); return knows(S) >= LOST.length ? 'yearAsk7' : 'yearAsk'; },
    yearLet: (S) => { S.fell(false); finish(S, 'let'); S.sail('misoka', [0, 12], 's'); },
    yearSelf: (S) => { S.fell(false); finish(S, 'self'); S.sail('misoka', [0, 12], 's'); },
    yearOpen: (S) => { S.fell(true); finish(S, 'open'); S.sail('misoka', [0, 12], 's'); },
    megen_let: (S) => { S.f.meg_let = 1; }, megen_self: (S) => { S.f.meg_self = 1; }, megen_open: (S) => { S.f.meg_open = 1; },
    // просьбы
    bellLook: (S) => (S.heard('megen0') ? 'megenBell' : null), megenBell: (S) => S.begin('bells108'), tollGo: (S) => S.toll(),
    tollWon: (S) => S.end('bells108', ['calmbell']), toll108: (S) => { if (S.q('bells108') === 0) S.end('bells108', ['calmbell']); if (!S.f.toll108) { S.f.toll108 = 1; S.coin(108); } },
    fortune0: (S) => { S.begin('fortune'); S.f.bad = 1; S.f.fortune = 1; },
    pineTie: (S) => { S.f.bad = 0; if (S.q('fortune') === 0) S.end('fortune', ['luck']); },
    fortuneDraw: (S) => { S.f.fortune = 1; const n = Math.floor(S.roll() * 8); return 'fate' + n; },
    fate0: (S) => { S.coin(8); }, fate1: (S) => { S.heal(); }, fate2: (S) => { S.f.bad = 1; }, fate3: (S) => { S.coin(3); }, fate4: (S) => { S.f.bad = 1; }, fate5: (S) => { S.give('oil'); }, fate6: (S) => { S.heal(); }, fate7: (S) => { S.coin(1); },
    zenpati0: (S) => S.begin('barrel'), barrel0: (S) => S.to('barrel', 1),
    barrelTell: (S) => { S.f.barrel = 'tell'; S.coin(12); S.end('barrel', []); }, barrelHush: (S) => { S.f.barrel = 'hush'; S.end('barrel', ['debtfree']); },
    barrelPay: (S) => { if (!S.pay(15)) return 'barrelPoor'; S.f.barrel = 'pay'; S.end('barrel', ['debtfree']); return 'barrelPaid'; },
    // подарки под ёлками
    gift0: (S) => { S.f.gift0 = 1; S.coin(5); }, gift1: (S) => { S.f.gift1 = 1; S.heal(); }, gift2: (S) => { S.f.gift2 = 1; S.give('oil'); }, gift3: (S) => { S.f.gift3 = 1; S.coin(9); }, gift4: (S) => { S.f.gift4 = 1; S.coin(1); }, gift5: (S) => { S.f.gift5 = 1; S.boon('mitten'); }, giftS: (S) => { S.f.giftS = 1; S.coin(7); },
  },
};
