// Крупное дополнение «Сотая свеча»: постоялый двор за северной калиткой садов. Открывается после первой части.
// Здесь места, дела разговоров и всё, что двигает задания; слова — в text.js. Устройство мест — как в places.js.
// S.f.inn — чем всё кончилось: 'tell' (история досказана), 'blow' (свеча задута), 'stay' (хозяин остался хозяином).
// candle — в этом месте темно: сколько секунд горит свеча в руке; order — что открывают по порядку (marks с turn); beds — сухие русла.

const over = (S) => !!S.f.inn, done = (S, id) => S.q(id) === -1;
/** Мальчик прячется, пока его ищут. */
const hiding = (S) => S.q('hide') === 0;
const spot = (id, x, z) => ({ id, x, z, look: 'glimmer', talk: id, clue: true, when: hiding });

const places = {
  inn: {
    area: 'inn', skin: 'inn', map: [1, 1], half: [28, 30], ground: 17, tint: [0.5, 0.6, 1.0, 0.56],
    grass: [0.24, 0.3, 0.32], bloom: [0.5, 0.76, 1], trail: [0.5, 0.5, 0.54], air: [0.5, 0.7, 0.95], airLit: [1, 0.8, 0.5], lantern: [0, 13], start: [0, 22],
    exits: [{ to: 'garden', side: 's', at: 0, w: 3.4 }, { to: 'mill', side: 'w', at: 7, w: 3, lock: (S) => (S.q('hundred') === undefined ? 'innFirst' : null) }, { to: 'bride', side: 'e', at: 7, w: 3, lock: (S) => (S.q('hundred') === undefined ? 'innFirst' : null) }, { to: 'cross', side: 'n', at: -21, w: 3, lock: (S) => (S.q('hundred') === undefined ? 'innFirst' : null) }],
    land: { paths: [[[0, 32, 0, 13, 1, 2, 2, -5], 2.2], [[0, 8, -14, 8, -30, 7], 1.7], [[0, 8, 14, 8, 30, 7], 1.7], [[-14, 8, -21, 0, -21, -32], 1.6]], round: [[0, 12, 5.4], [2, -14, 11]], bloom: [[-26, 24, 4], [24, 25, 4], [-16, -6, 4]] },
    props: [
      ['wicks', 2, -14, 10.5], ['hall', 2, -30, 22, 3], ['screen', -12.6, -14, 22, 1], ['screen', 16.6, -14, 22, 1],
      ['house', -20, 17.4, 8, 6], ['house', 21, 17.4, 8, 6], ['house', 23, -3, 7, 6], ['shed', 23, -18.6, 6, 4], ['hay', 26, -14.4], ['well', -11.6, 13], ['bucket', -10, 14.4],
      ['parasol', 9.4, 12.4], ['bench', 9.4, 13.6, 3], ['bench', -7.4, 20.6, 3], ['bench', 6.6, 21, 3], ['garland', 0, 24.6, 8, 0], ['garland', -5.6, 3.4, 7, 0], ['garland', 8.4, 3.4, 7, 0], ['jars', 15.4, 15.6], ['jars', -14.6, 21], ['cart', -25, 11.4, 0.4], ['crate', 26.4, 11.6, 2],
      ['pine', -26, -10], ['pine', -16, -22], ['pine', -26, -27], ['pine', 26, 26], ['pine', -25, 26.4], ['maple', 14, 26], ['maple', -13, 27], ['dead', 25.6, -26], ['bamboo', -26, 1.4], ['bamboo', 20.6, -11], ['rock', -16.4, 1.6, 0.9], ['rock', 20, 27, 1.1],
      ['lamp', -3, 28], ['lamp', 3, 28], ['lamp', -4.6, 6], ['lamp', 6, 5.6], ['lamp', -18, 9.6], ['lamp', 18, 9.6], ['lamp', -18.6, -12], ['lamp', -23.4, -20], ['lamp', 19.6, -7.6],
    ],
    scatter: [['fern', 90], ['flower', 60]],
    folk: [
      { id: 'aoya', look: 'aoya', x: 2, z: -1.4, f: 0, when: (S) => S.campOf('ao') !== 1 && !over(S), talk: (S) => (S.q('invite') === 2 ? 'aoya0' : S.q('hundred') === 2 ? 'aoReady' : S.q('hundred') === 1 ? 'aoya2' : 'aoya1') },
      { id: 'aoya', look: 'aoyaSees', x: 4.8, z: 12.6, f: -0.6, when: (S) => S.f.inn === 'tell', talk: (S) => (S.heard('aoyaTell') ? 'aoyaTell1' : 'aoyaTell') },
      { id: 'aoya', look: 'aoya', x: 2, z: -1.4, f: 0, when: (S) => S.f.inn === 'stay', talk: (S) => (S.heard('aoyaStay') ? 'aoyaStay1' : 'aoyaStay') },
      { id: 'cho', look: 'cho', x: 4.4, z: 18.4, f: -0.8, when: (S) => S.q('invite') === -1 && !hiding(S) && !done(S, 'hide') && !over(S), talk: (S) => (S.q('hide') === 1 ? 'cho3' : 'cho1') },
      { id: 'cho', look: 'cho', x: 20.6, z: -15, f: 2.4, when: (S) => done(S, 'hide') && !over(S), talk: () => 'cho4' },
      { id: 'cho', look: 'cho', x: 6.6, z: 14, f: -1.4, walk: [[6.6, 14.6], [-3, 17], [0, 8], [5, 7]], fast: true, when: (S) => S.f.inn === 'tell', talk: (S) => (S.heard('choTell') ? 'choTell1' : 'choTell') },
      { id: 'cho', look: 'cho', x: 4.4, z: 18.4, f: -0.8, when: (S) => S.f.inn === 'stay', talk: () => 'choStay' },
      { id: 'kinue', look: 'kinue', x: 15.6, z: 12.6, f: -1.2, job: 'sweep', talk: (S) => (over(S) ? { tell: 'kinueTell', blow: 'kinueBlow', stay: 'kinueStay' }[S.f.inn] : S.q('stubs') === 1 ? 'kinueStubs' : S.q('hundred') === 1 ? 'kinue2' : S.q('hundred') === 2 ? (done(S, 'hide') ? 'kinue4' : 'kinue3') : S.heard('kinue0') ? 'kinue1' : 'kinue0') },
      { id: 'soske', look: 'soske', x: -7.4, z: 18.8, f: 0.3, when: (S) => !done(S, 'miller'), talk: (S) => S.by('miller', 'soske9', ['soske0', 'soske1', 'soske1', 'soske2'], 'soske1') },
      { id: 'onayo', look: 'onayo', x: 8.4, z: 11.4, f: -0.5, when: (S) => !done(S, 'bride'), talk: (S) => S.by('bride', 'onayo9', ['onayo0', 'onayo1', 'onayo1', 'onayo1', 'onayo2'], 'onayo1') },
      { id: 'toda', look: 'toda', x: -9.4, z: 12.4, f: 0.9, when: (S) => !done(S, 'hangman'), talk: (S) => S.by('hangman', 'toda9', ['toda0', 'toda1', 'toda2'], 'toda1') },
      { id: 'lodger1', look: 'man', x: -6.4, z: 18.8, f: 0.4, when: (S) => S.f.inn === 'tell', talk: () => 'lodger1' },
      { id: 'lodger2', look: 'haru', x: 8.2, z: 19.4, f: -0.6, when: (S) => S.f.inn === 'tell', talk: () => 'lodger2' },
    ],
    camps: { ao: { x: 2, z: -18, foes: ['ao'], once: true, when: () => false, arena: [2, -14, 10.5], line: -4.4, streets: true, intro: () => 'aoIn', outro: 'aoOut' } },
    marks: [{ id: 'oilInn', x: -21, z: -17, look: 'oil', item: 'oil' },
      { id: 'wicks', x: 2, z: -14, h: 10.5, look: 'wicks', r: -1, glow: (S) => ({ tell: 100, blow: 0, stay: 1 })[S.f.inn] ?? 4 - S.count('hundred') },
      { id: 'register', x: -4.6, z: 1.4, look: 'stele', talk: 'register', r: 2 },
      { id: 'stub1', x: -24.6, z: -14.6, look: 'stub', page: 'stub1' }, { id: 'stub5', x: 25.8, z: -22.4, look: 'stub', page: 'stub5' },
    ],
    enter: (S) => { if (S.q('invite') === 1) S.to('invite', 2); if (!S.heard('innIn')) S.say('innIn'); },
  },

  // ---------------------------------------------------------------- мельник: заслонки по считалке
  mill: {
    area: 'inn', skin: 'inn', map: [0, 1], half: [30, 26], ground: 18, tint: [0.62, 0.62, 0.86, 0.54],
    grass: [0.32, 0.34, 0.26], bloom: [0.6, 0.8, 1], trail: [0.5, 0.46, 0.4], air: [0.62, 0.66, 0.74], airLit: [1, 0.82, 0.56], lantern: [13, 7],
    exits: [{ to: 'inn', side: 'e', at: 2, w: 3 }],
    land: { paths: [[[32, 2, 14, 3, 5, 1, -2, 2, -10, 5], 1.8], [[14, 3, 9, -10, 5, -17], 1.4], [[13, 5, 9, 13, 5, 17], 1.4]], beds: [[[-2, -30, -5, -14, -6, 0, -5, 14, -10, 30], 4]], bloom: [[-22, 18, 5], [24, 20, 4]] },
    order: { flag: 'sluice', n: 4, wrong: 'sluiceWrong', done: 'sluiceDone' },
    props: [
      ['mill', -14.6, -1], ['shed', 19, -5.4, 6, 4], ['house', 20.6, 15, 8, 6], ['hay', 14.6, -5], ['hay', 23.4, -8.6], ['cart', 9.6, -1.4, 0.5], ['boat', -6.4, 19, 0.7], ['crate', 15, 12.4, 2], ['jars', -9.6, 6.4], ['fence', 24, 6.4, 8, 0], ['fence', -22, 6.4, 10, 0],
      ['willow', 2.4, 10], ['willow', 1.6, -9.4], ['willow', -13, 17], ['dead', -13.6, -17], ['dead', 9, 22], ['pine', -26, -18], ['pine', 26, -20], ['pine', -26, 20], ['maple', 27, 21], ['bamboo', -26, 0],
      ['rock', -4.6, 9.4, 0.9], ['rock', -7.6, -8.6, 1.1], ['rock', -3.4, -20, 1], ['rock', -9, 23.6, 0.8], ['rock', 16, -21, 1.3], ['stump', 11.4, 11.6], ['lamp', 22, 4.6], ['lamp', 8, 4], ['lamp', -18.6, 4.6], ['lamp', 6.6, -14], ['tomb', -21, 14],
    ],
    scatter: [['tuft', 240], ['reed', 60]],
    folk: [
      { id: 'riichi', look: 'riichi', x: -5.4, z: 6, f: 0.8, job: 'sit', when: (S) => !S.f.water, talk: (S) => (S.heard('riichi0') ? 'riichi1' : 'riichi0') },
      { id: 'soske', look: 'soske', x: -8.6, z: 8, f: 1, when: (S) => done(S, 'miller'), talk: () => 'soske4' },
    ],
    camps: { dry: { x: 7, z: -19, foes: ['swordsman', 'caster', 'swordsman'] }, dam: { x: -19, z: -13, foes: ['ronin', 'archer'], once: true, done: (S) => S.give('oil') }, low: { x: 5, z: 20, foes: ['archer', 'swordsman'] } },
    marks: [
      { id: 'sluice0', x: 6.4, z: 13.4, look: 'sluice', turn: 0 }, { id: 'sluice1', x: -17, z: 12.4, look: 'sluice', turn: 1 }, { id: 'sluice2', x: 3.6, z: -13.4, look: 'sluice', turn: 2 }, { id: 'sluice3', x: -15.4, z: -11, look: 'sluice', turn: 3 },
      { id: 'stream', x: -6, z: 0, look: 'stream', r: -1, w: 6.4, to: [-2, -30, -5, -14, -6, 0, -5, 14, -10, 30], when: (S) => S.f.water },
      spot('hideMill', -21.4, 1.4), { id: 'stub2', x: 24.6, z: -14.4, look: 'stub', page: 'stub2' },
    ],
    enter: (S) => { if (!S.heard('millIn')) S.say('millIn'); },
  },

  // ---------------------------------------------------------------- невеста: лабиринт ширм, где видно только со свечой
  bride: {
    area: 'inn', skin: 'inn', map: [2, 1], half: [26, 28], ground: 19, tint: [0.56, 0.58, 0.96, 0.5], candle: 18, mist: [0.02, 0.024, 0.05, 0.13],
    grass: [0.4, 0.42, 0.5], bloom: [1, 0.6, 0.72], trail: [0.5, 0.5, 0.56], air: [0.8, 0.8, 0.95], airLit: [1, 0.76, 0.7], lantern: [-13, 20],
    exits: [{ to: 'inn', side: 'w', at: 15, w: 3 }],
    land: { paths: [[[-28, 15, -10, 15, 0, 13, 0, 5], 1.7], [[-10, 15, -13, 20], 1.2]], round: [[0, 13, 3]], bloom: [[16, 20, 6], [-20, 24, 3]] },
    props: [
      ['gate', 0, 8, 6, 0], ['wall', -13.4, 8, 20.4, 0], ['wall', 13.4, 8, 20.4, 0], ['wall', -23.6, -8.4, 33, 1], ['wall', 23.6, -8.4, 33, 1], ['hall', 0, -26.6, 30, 3],
      ['screen', -6, 2, 18, 0], ['screen', 18, 2, 10, 0], ['screen', 9, -4, 28, 0], ['screen', -9, -10, 28, 0], ['screen', 6, -16, 28, 0], ['screen', 10, 5, 5, 1], ['screen', -12, -13, 5, 1], ['screen', 14, -1, 5, 1],
      ['rock', 8, 17, 1.2], ['rock', 10.4, 18.4, 0.8], ['rock', 19, 14, 1], ['cherry', 15, 21], ['cherry', -22, 12.4], ['bamboo', 22, 25], ['pine', -23, 25], ['stoneman', 5, 21], ['lamp', -6, 17.4], ['lamp', -20, 17.4], ['lamp', 5, 11], ['lamp', -5, 11],
    ],
    folk: [{ id: 'onayo', look: 'onayo', x: 3.6, z: 15.4, f: -0.8, when: (S) => done(S, 'bride'), talk: () => 'onayo4' }],
    camps: { maids: { x: 9, z: -13, foes: ['assassin', 'caster'] }, porch: { x: 14, z: 24, foes: ['ronin', 'archer'], once: true, done: (S) => S.give('oil') }, alarm: { x: 0, z: 0, foes: ['assassin', 'swordsman'], when: () => false } },
    marks: [
      { id: 'candleStand', x: 2.4, z: 11.6, look: 'candle', ember: 18, when: (S) => !S.lit('bride') || !S.f.dress },
      { id: 'veil0', x: -19.6, z: -1, look: 'veil', hearth: 3, talk: 'veil0' }, { id: 'veil1', x: 19.6, z: -7, look: 'veil', hearth: 4, talk: 'veil1' }, { id: 'veil2', x: -19.6, z: -13, look: 'veil', hearth: 5, talk: 'veil2' },
      { id: 'dress', x: 14, z: -20.4, look: 'dress', talk: 'dressDark', when: (S) => !S.full('bride') && !S.f.dress }, { id: 'dressOpen', x: 14, z: -20.4, look: 'dress', talk: 'dress0', when: (S) => S.full('bride') && !S.f.dress },
      spot('hideBride', -20.6, -20), { id: 'stub3', x: 21.4, z: -20.6, look: 'stub', page: 'stub3' },
    ],
    enter: (S) => { if (!S.heard('brideIn')) S.say('brideIn'); if (S.q('bride') === 1) S.to('bride', 2); },
  },

  // ---------------------------------------------------------------- палач: трое под ивой
  cross: {
    area: 'inn', skin: 'inn', map: [1, 0], half: [26, 25], ground: 20, tint: [0.46, 0.66, 0.8, 0.58], mist: [0.09, 0.11, 0.14, 0.05],
    grass: [0.26, 0.34, 0.3], bloom: [0.5, 0.8, 1], trail: [0.44, 0.44, 0.42], air: [0.56, 0.74, 0.8], airLit: [0.8, 0.95, 0.7], lantern: [6, 6],
    exits: [{ to: 'inn', side: 's', at: 0, w: 3 }],
    land: { paths: [[[0, 27, 0, 6, 0, -2, 1, -27], 2], [[-28, 1, -8, -1, 0, -2, 10, -1, 28, 2], 1.8]], round: [[0, -2, 5]], bloom: [[-18, 14, 5], [17, -15, 5]] },
    props: [
      ['lone', -3.6, -7], ['willow', -14, -9], ['willow', 13, -13], ['willow', 17, 11], ['willow', -17, 9], ['dead', 8, -19], ['dead', -22, -3], ['tomb', -11.4, -2.4], ['tomb', 9.6, -8.6], ['tomb', 14, 4.6], ['stoneman', 3.4, 1.2], ['stoneman', -2.6, 3], ['torii', 0, 17, 0],
      ['rock', -7, 15, 1.2], ['rock', 21, -4, 1.4], ['rock', -20, -14.6, 1.6], ['cairn', 5, -14], ['cairn', -8, -15], ['crag', -24, 22, 3], ['crag', 24, 21, 3], ['lamp', -3, 11.6], ['lamp', 3, 21], ['lamp', -4.6, -13], ['lamp', 18, -1.4], ['lamp', -17, 1.6],
    ],
    scatter: [['tuft', 200], ['fern', 120]],
    folk: [
      { id: 'sabu', look: 'sabu', x: -10, z: -4, f: 0.7, when: (S) => !done(S, 'hangman'), talk: (S) => (!S.q('hangman') ? 'shades' : 'sabu0') },
      { id: 'monk', look: 'monk', x: 8, z: -9.4, f: 0.2, job: 'sit', talk: (S) => (done(S, 'hangman') ? 'monk1' : !S.q('hangman') ? 'shades' : 'monk0') },
      { id: 'widow', look: 'widow', x: 12.4, z: 3.6, f: -0.9, when: (S) => !done(S, 'hangman'), talk: (S) => (!S.q('hangman') ? 'shades' : 'widow0') },
      { id: 'toda', look: 'toda', x: 6.6, z: -7.6, f: 2.6, job: 'sit', when: (S) => done(S, 'hangman'), talk: () => 'toda4' },
    ],
    camps: { crows: { x: -2, z: -18, foes: ['ronin', 'caster', 'spear'], once: true, done: (S) => S.give('oil') }, west: { x: -17, z: -14.6, foes: ['swordsman', 'swordsman'] } },
    marks: [spot('hideCross', 20.6, -19), { id: 'stub4', x: -21, z: 15.6, look: 'stub', page: 'stub4' }],
    enter: (S) => { if (!S.heard('crossIn')) S.say('crossIn'); },
  },
};

export const INN = {
  places, main: ['invite', 'miller', 'bride', 'hangman', 'hundred'], side: ['hide', 'stubs'],
  need: { bride: 3, hangman: 3, hundred: 3, hide: 3, stubs: 5 },
  count: {
    bride: (T, sum) => sum(['hearth3', 'hearth4', 'hearth5']), hangman: (T, sum) => sum(['wit_sabu', 'wit_monk', 'wit_widow']), hundred: (T) => ['miller', 'bride', 'hangman'].filter((id) => T.q[id] === -1).length,
    hide: (T, sum) => sum(['hideMill', 'hideBride', 'hideCross']), stubs: (T) => T.pages.filter((p) => p.startsWith('stub')).length,
  },
  /** Что двигается само. Приглашение приходит, когда дорога в сады уже знакома. */
  auto(S) {
    if (S.due('invite')) S.begin('invite'); if (S.q('miller') === 1 && S.heard('riichi0')) S.to('miller', 2); if (S.f.water && (S.q('miller') === 1 || S.q('miller') === 2)) S.to('miller', 3);
    if (S.q('bride') === 2 && S.full('bride')) S.to('bride', 3); if (S.f.dress && S.q('bride') >= 1) S.to('bride', 4);
    for (const [id, step] of [['hangman', 1], ['hundred', 0], ['hide', 0], ['stubs', 0]]) if (S.q(id) === step && S.full(id)) S.to(id, step + 1);
  },
  deeds: {
    cho0: (S) => S.to('invite', 1),
    aoya0: (S) => { S.end('invite'); for (const id of ['miller', 'bride', 'hangman', 'hundred']) S.begin(id); },
    kinue2: (S) => S.to('hundred', 2),
    kinueStubs: (S) => S.end('stubs', ['yarn']),
    cho1: (S) => S.begin('hide'),
    cho3: (S) => { S.f.choTrue = 1; S.end('hide', ['spirit']); },
    // мельник
    soske0: (S) => S.to('miller', 1),
    riichi0: (S) => { if (S.q('miller') === 1) S.to('miller', 2); },
    sluiceDone: (S) => { S.f.water = 1; },
    soskeHard: () => 'soskeEnd', soskeSoft: () => 'soskeEnd',
    soskeEnd: (S) => S.end('miller', ['river']),
    // невеста
    onayo0: (S) => S.to('bride', 1),
    dress0: (S) => { S.f.dress = 1; },
    onayoHard: () => 'onayoEnd', onayoSoft: () => 'onayoEnd',
    onayoEnd: (S) => S.end('bride', ['veil']),
    // палач
    toda0: (S) => S.to('hangman', 1),
    sabu0: (S) => { S.f.wit_sabu = 1; }, monk0: (S) => { S.f.wit_monk = 1; }, widow0: (S) => { S.f.wit_widow = 1; },
    todaHard: () => 'todaEnd', todaSoft: () => 'todaEnd',
    todaEnd: (S) => S.end('hangman', ['verdict']),
    // сотая история
    aoStart: (S) => S.camp('ao'),
    aoOut: (S) => (S.f.choTrue ? 'aoChoose3' : 'aoChoose2'),
    aoTell: (S) => { S.f.inn = 'tell'; S.fell(false); S.end('hundred', ['candle']); },
    aoBlow: (S) => { S.f.inn = 'blow'; S.fell(false); S.end('hundred', ['candle']); },
    aoStay: (S) => { S.f.inn = 'stay'; S.fell(false); S.end('hundred', ['candle']); },
  },
};
