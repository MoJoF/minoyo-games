// Места третьей части истории: замковый город, чёрный замок, дальние покои. Устройство то же, что в places.js, — он их и подключает.
// floors — соловьиные полы [x0, z0, x1, z1]: под бегом поют и зовут стражу, шагом молчат. bare — с какой стороны нет деревьев за краем.
/** Кто пришёл на помощь: они в замке, пока всё не решится, а потом возвращаются домой. */
export const called = (S) => !!S.f.gate && !S.f.final;
const here = (S, ok) => called(S) && !!ok && !S.lit('rooms'), day = (S) => S.f.final === 'keeper' || S.f.final === 'four';
/** Сидзуку встала: в общем рассвете — сама, у хранительницы — если помог отвар. */
const awake = (S) => S.f.final === 'four' || (S.f.final === 'keeper' && !!S.f.cure);

export const PLACES3 = {
  town: {
    map: [1, 1], half: [40, 30], ground: 14, tint: [0.92, 0.66, 0.9, 0.5],
    grass: [0.42, 0.4, 0.46], bloom: [1, 0.62, 0.42], trail: [0.62, 0.54, 0.5], air: [0.72, 0.6, 0.8], airLit: [1, 0.8, 0.5], lantern: [2, 5],
    exits: [{ to: 'temple', side: 'e', at: 14, w: 3.4 }, { to: 'castle', side: 'n', at: -4, w: 3, lock: (S) => (S.q('city') === -1 ? null : 'bridgeShut') }],
    land: {
      paths: [[[42, 14, 26, 14, 14, 9, 2, 9, -4, 2, -4, -32], 2.6], [[2, 9, -14, 9, -27, 5], 2.1], [[2, 9, 2, 20, 8, 27], 1.8], [[14, 9, 20, -4, 26, -7], 1.8]], round: [[2, 7, 6]],
      rivers: [[[-58, -20, 58, -20], 3.2]], bridges: [[-4, -26, -4, -14, 2.4]], bloom: [[-34, 24, 4], [34, -10, 4], [-33, -11, 4]],
    },
    props: [
      ['bridge', -4, -20, 8.4, 5, 0], ['gate', -4, -26.4, 7, 0], ['wall', -23.6, -26.4, 32, 0], ['wall', 19.6, -26.4, 40, 0],
      ['house', -14, 1.6, 8, 6], ['house', -27, 12, 8, 6], ['house', -30, -3, 7, 6], ['house', 13, 1.4, 8, 6], ['house', 24, 5.6, 7, 6], ['house', -8, 17.6, 8, 6], ['house', 13, 18, 8, 6], ['house', 28, 22, 8, 6], ['house', -21, 23.4, 8, 6], ['store', 32, -7, 7, 7], ['house', 9, -9.6, 8, 5], ['house', -18, -9, 7, 5],
      ['stall', 7.4, 12.6], ['stall', -21, 5], ['stall', 22.6, 11], ['crate', 35, 9, 3], ['crate', -35, 6, 2], ['crate', 20.6, 24, 2], ['jars', -8, 11.6], ['jars', 18.6, -8], ['cart', -24, 17, 0.6], ['cart', 29.6, 1, 2],
      ['net', 14, -14.4, 6, 0], ['garland', 2, 13.4, 9, 0], ['garland', -10, 7.6, 7, 1], ['garland', 20, 11, 7, 1], ['banner', -8, -14.6], ['banner', 0.4, -14.6], ['poster', -2.8, 11.4], ['well', 34, 16.4],
      ['pine', -36, 18], ['pine', 37, -14], ['maple', -36, -13], ['maple', 37, 24], ['cherry', -1.6, 24.4], ['cherry', 19, -14], ['bamboo', -36, 27], ['bamboo', 21, 27.4], ['willow', -27, -14.6], ['rock', -12, -15, 1],
      ['lamp', -7.4, -12], ['lamp', -0.4, -12], ['lamp', 6.8, 5.6], ['lamp', -20.6, 8.8], ['lamp', 17.6, 8], ['lamp', 30, 11.6], ['lamp', 5, 21.6], ['lamp', 22.6, -2.6],
    ],
    folk: [
      { id: 'seiji', look: 'seiji', x: -2.6, z: -13, f: 0.3, talk: (S) => (S.f.final ? 'cap4' : S.q('city') === -1 ? 'cap3' : S.q('city') === 2 ? 'cap2' : S.q('city') === 1 ? 'cap1' : 'cap0') },
      { id: 'yasu', look: 'yasu', x: 15, z: -5.4, f: -0.4, talk: (S) => (S.f.pw_bird ? 'yasu1' : 'yasu0') },
      { id: 'mon', look: 'mon', x: 14, z: -12.8, f: 0.2, talk: (S) => (S.f.pw_air ? 'mon1' : 'mon0') },
      { id: 'riku', look: 'riku', x: -24.6, z: 7, f: 0.9, talk: (S) => (day(S) ? 'riku3' : !S.f.pw_call ? 'riku0' : S.has('dango') ? 'riku1' : 'riku2') },
      { id: 'tami', look: 'tami', x: 7.4, z: 14.2, f: 2.8, talk: (S) => (S.q('evening') === undefined ? 'tami0' : S.q('evening') === 2 ? 'tami2' : S.q('evening') === -1 ? 'tami3' : 'tami1') },
      { id: 'heizo', look: 'heizo', x: 27, z: 12.4, f: -1.2, when: (S) => !S.f.heizo, talk: (S) => (S.has('ladder') ? 'heizo1' : 'heizo0') },
      { id: 'heizo', look: 'heizo', x: 10, z: 13, f: -1.6, when: (S) => S.f.heizo, talk: (S) => (S.q('evening') === -1 ? 'heizo3' : 'heizo2') },
      { id: 'gem', look: 'gem', x: 27.4, z: 17.4, f: -0.4, talk: (S) => S.by('cure', 'gem0', ['gem1', 'gem2', 'gem3'], 'gem3') },
      { id: 'bunta', look: 'bunta', x: -12.6, z: 6.4, f: 0.8, job: 'sit', talk: (S) => (S.has('scrolls') ? 'bunta2' : S.by('names', 'bunta0', ['bunta1', 'bunta2'], 'bunta3')) },
      { id: 'old', look: 'old', x: -6.8, z: -5.4, f: 1, job: 'sweep', when: (S) => S.f.part2 && !S.lit('rooms') && !S.f.final, talk: (S) => (S.heard('oldC') ? 'oldC1' : 'oldC') },
    ],
    camps: {
      post: { x: 28, z: -4.6, foes: ['ronin', 'caster', 'spear', 'assassin'], once: true, done: (S) => S.give('oil') },
      west: { x: -31, z: 18, foes: ['spear', 'spear', 'archer'] }, south: { x: 14, z: 25, foes: ['assassin', 'assassin', 'ronin'] },
    },
    marks: [{ id: 'mapTown', x: -2.8, z: 12.6, look: '', talk: 'mapTown', r: 2 }],
    enter: (S) => { if (!S.heard('cityIn')) S.say('cityIn'); S.begin('city'); },
  },
  castle: {
    map: [1, 0], half: [31, 40], ground: 15, tint: [0.76, 0.54, 0.96, 0.5], bare: 'n',
    grass: [0.36, 0.34, 0.44], bloom: [0.9, 0.5, 0.9], trail: [0.56, 0.5, 0.6], air: [0.62, 0.46, 0.8], airLit: [1, 0.76, 0.6], lantern: [-9, 0],
    exits: [{ to: 'town', side: 's', at: 0, w: 3.4 }, { to: 'rooms', side: 'w', at: -24, w: 3, lock: (S) => (S.has('dawn') ? null : 'roomsShut') }],
    land: { paths: [[[0, 42, 0, 14], 2.7], [[0, 28, 14, 26, 22, 26], 1.7], [[0, 28, -14, 27, -22, 22], 1.7], [[0, 14, 0, -14], 2.7], [[0, -14, 0, -36], 3], [[0, -24, -33, -24], 2]], round: [[0, -25, 11]], bloom: [[-26, 34, 4], [26, 35, 4], [24, -30, 5]] },
    floors: [[-30, 4.4, 30, 10.4], [-30, -10.4, 30, -4.4]],
    props: [
      ['keep', 0, -51, 26, 12], ['wall', -17.4, 13, 26, 0], ['wall', 17.4, 13, 26, 0], ['gate', 0, 13, 8.4, 0], ['wall', -17.4, -13, 26, 0], ['wall', 17.4, -13, 26, 0], ['gate', 0, -13, 8.4, 0], ['boards', 0, 7.4, 60, 6], ['boards', 0, -7.4, 60, 6],
      ['store', 25, 21, 8, 7], ['store', -25, 32, 7, 7], ['shed', 24, 34, 6, 4], ['crate', 17.6, 18, 3], ['crate', -13, 35.4, 2], ['crate', -28, 23.6, 3], ['boat', -17.6, 34, 0.4], ['cart', 9.6, 34, 1.2], ['jars', 19.4, 31.6], ['hay', -20.4, 17.6],
      ['menhir', -20, -1, 0.9], ['menhir', 21, 1, 1.1], ['screen', 14, -2.4, 8, 0], ['screen', -22, 2.4, 8, 0], ['drum', 27, -1], ['drum', -27.6, -2],
      ['hall', 19.4, -33, 12, 6], ['cherry', -18, -33], ['pine', -26, -34], ['pine', 26, -19], ['maple', -25, -17.4], ['rock', 17, -19, 1.2],
      ['banner', -5.4, 15], ['banner', 5.4, 15], ['banner', -5.4, -11.4], ['banner', 5.4, -11.4], ['banner', -10, -36.6], ['banner', 10, -36.6],
      ['lamp', -4.6, 34], ['lamp', 4.6, 34], ['lamp', -4.6, 21], ['lamp', 4.6, 21], ['lamp', 6, 0], ['lamp', 25, -4], ['lamp', -14.4, -15.6], ['lamp', 14.4, -15.6], ['lamp', -14.4, -28], ['lamp', 14.4, -28], ['lamp', -24, -27.4],
    ],
    folk: [
      { id: 'tomoe', look: 'tomoe', x: 6.4, z: 17, f: 0.4, when: (S) => here(S, S.f.tomoe === 'alive'), talk: () => 'tomoeC' },
      { id: 'jiro', look: 'ronin', x: -5, z: 25, f: 0.8, when: (S) => here(S, S.q('duel') === -1), talk: () => 'jiroC' },
      { id: 'bosun', look: 'bosun', x: -16, z: 31, f: 0.9, when: (S) => here(S, S.q('crew') === -1), talk: () => 'bosunC' },
      { id: 'cabin', look: 'cabin', x: -14, z: 32.4, f: 1.4, when: (S) => here(S, S.q('crew') === -1), talk: () => 'cabinC' },
      { id: 'ito', look: 'ito', x: 16, z: 0.6, f: -0.9, when: (S) => here(S, S.f.ito === 'alive'), talk: () => 'itoC' },
    ],
    // каждый, кому помогли, снимает один лагерь
    camps: {
      front: { x: -9, z: 24, foes: ['ronin', 'spear', 'spear'], when: (S) => S.q('duel') !== -1 }, gatehouse: { x: 8.4, z: 18, foes: ['ronin', 'ronin'], when: (S) => S.f.tomoe !== 'alive' },
      archers: { x: -19, z: 21.6, foes: ['archer', 'archer', 'archer'], when: (S) => S.q('straw') !== -1 }, water: { x: -16, z: 31, foes: ['swordsman', 'assassin', 'swordsman'], when: (S) => S.q('crew') !== -1 },
      hall: { x: 16, z: 0.4, foes: ['assassin', 'ronin', 'assassin'], when: (S) => S.f.ito !== 'alive' }, treasury: { x: 20, z: 26.4, foes: ['ronin', 'caster', 'spear', 'swordsman'], once: true },
      inner: { x: -20, z: -1.4, foes: ['ronin', 'assassin', 'caster'] }, alarm: { x: 0, z: 0, foes: ['swordsman', 'assassin'], when: () => false },
      kuro: { x: 0, z: -31, foes: ['shogun'], once: true, arena: [0, -25.4, 11.8], line: -14.6, k: 0.7, intro: () => 'kuroIn', outro: 'kuroOut' },
    },
    marks: [
      { id: 'chest', x: 25, z: 26, look: 'chest', talk: 'chest0', when: (S) => !S.f.kuroPaper }, { id: 'oilCastle', x: 25, z: 0.6, look: 'oil', item: 'oil' },
      { id: 'straw0', x: -19, z: 21.6, look: 'straw', talk: 'goroC', when: (S) => here(S, S.q('straw') === -1) }, { id: 'straw4', x: -21.4, z: 20, look: 'straw', r: -1, when: (S) => here(S, S.q('straw') === -1) }, { id: 'straw5', x: -17, z: 19.6, look: 'straw', r: -1, when: (S) => here(S, S.q('straw') === -1) },
    ],
    enter: (S) => { if (!S.heard('castleIn')) S.say('castleIn'); },
  },
  rooms: {
    map: [0, 0], half: [18.5, 20], ground: 16, tint: [0.7, 0.72, 1.0, 0.46],
    grass: [0.3, 0.42, 0.34], bloom: [1, 0.7, 0.8], trail: [0.58, 0.54, 0.56], air: [0.7, 0.7, 0.9], airLit: [1, 0.8, 0.62], lantern: [7, 7],
    exits: [{ to: 'castle', side: 'e', at: 3, w: 3 }],
    land: { paths: [[[25, 3, 12, 2.6, 4, 2.2, 0, 1], 1.8], [[7.4, 2.4, 7, 7], 1.3], [[0, 2, -8, 3, -12, 1], 1]], ponds: [[13.4, -11.8, 3.8, 3]], fields: [[0, -6, 9, 7]], bloom: [[-14, 12, 5], [15, 14, 5], [4, -14, 4], [-3, 14, 4]] },
    props: [
      ['wall', 0, -18.6, 36, 0], ['wall', -17.4, 3, 42, 1],
      ['cherry', -15, 11.4], ['cherry', 14.4, 13.6], ['wisteria', 6, -15.6], ['wisteria', -13.6, -16.4], ['maple', 16.4, -16], ['pine', -14.6, 16.8], ['bamboo', 15.6, 17], ['rock', 10.4, -15, 1], ['rock', 15.6, -5.4, 0.8], ['stoneman', -3, 12], ['hedge', -9, 16.6, 8, 0], ['torii', 15.4, 3, 1],
      ['lamp', 3, 4.8], ['well', -14.4, -3], ['bench', -11.6, 2.4, 2.4], ['maple', -13.8, -10.4], ['stoneman', 11, -1], ['lamp', 12.6, 5.6], ['lamp', -5.4, 8], ['lamp', 13, 10.6],
    ],
    scatter: [['flower', 150], ['tuft', 90], ['pad', 30]],
    folk: [
      { id: 'mats', look: 'mats', x: 1.9, z: -8.8, f: -1.4, talk: (S) => (S.has('potion') ? 'matsCure' : day(S) ? 'mats2' : S.f.final ? 'mats3' : S.f.matsu ? 'mats1' : 'mats0') },
      { id: 'kuro', look: 'shogun', x: -2.2, z: -8.6, f: 1.4, job: 'sit', talk: (S) => (S.f.final === 'four' ? 'kuroFour' : S.f.final === 'keeper' ? 'kuroKeep' : S.f.final ? 'kuroNight' : S.heard('kuroR') ? 'kuroR1' : 'kuroR') },
      { id: 'old', look: 'old', x: 3.6, z: 1.6, f: -1, job: 'sweep', when: (S) => S.lit('rooms'), talk: (S) => (S.heard('oldR') ? 'oldR1' : 'oldR') },
      { id: 'tomoe', look: 'tomoe', x: -6, z: -1.8, f: 0.6, when: (S) => S.f.tomoe === 'alive' && S.lit('rooms'), talk: (S) => (S.f.final ? 'tomoeEnd' : 'tomoeR') },
      { id: 'ito', look: 'ito', x: 2.2, z: -1.9, f: -0.6, when: (S) => S.f.ito === 'alive' && S.lit('rooms'), talk: (S) => (S.f.final ? 'itoEnd3' : 'itoR') },
      { id: 'shizu', look: 'shizu', x: -3.4, z: -9.7, f: 0.5, when: awake, talk: (S) => (S.f.final === 'four' ? 'shizuDay' : 'shizuKeep') },
    ],
    camps: {}, views: { roomsIn: [1, -3, 24, 0.62], chamberIn: [0, -7, 13, 0.66], titles: [1, -3, 24, 0.62], addons: [1, -3, 24, 0.62] },   // на что смотрит камера, пока это говорят: сперва дом, потом девочка в постели
    marks: [
      { id: 'bed', x: 0, z: -9.2, look: 'bed', talk: 'shizu0', r: 2.2, solid: [[0, 0, 0.8, 1.4]], when: (S) => !awake(S) }, { id: 'bedEmpty', x: 0, z: -9.2, look: 'futon', r: -1, when: awake },
      { id: 'sword', x: 2.8, z: -10.4, look: 'sword', solid: [[0, 0, 0.8, 0.2]], talk: 'choose', when: (S) => S.has('dawn') && S.lit('rooms') },
      { id: 'winShut', x: -3.4, z: -11.1, face: 0, look: 'winShut', talk: 'windowShut', when: (S) => !S.f.final }, { id: 'winOpen', x: -3.4, z: -11.1, face: 0, look: 'winOpen', talk: 'windowOpen', when: day }, { id: 'winNight', x: -3.4, z: -11.1, face: 0, look: 'winNight', talk: 'windowNight', when: (S) => S.f.final === 'night' },
    ],
    enter: (S) => { if (S.q('dawn') === 0) S.say('roomsIn'); },
    step: (S, w, us) => { if (!S.heard('chamberIn') && !S.f.final && us.some((h) => Math.abs(h.x) < 7.4 && h.z > -11.4 && h.z < -1.4)) S.say('chamberIn'); },   // порог дома переступили впервые
  },
};
