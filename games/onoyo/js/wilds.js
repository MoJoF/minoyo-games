// Новые уголки основной земли: Горячие источники к югу от болота и Поле тысячи мечей к северу от храма, их просьбы и воздушный змей Дайки.
// Здесь места и дела; слова — в text.js. Устройство мест — как в places.js.

const done = (S, id) => S.q(id) === -1, warm = (S) => done(S, 'tub');

const places = {
  springs: {
    map: [2, 5], half: [30, 26], ground: 26, tint: [0.6, 0.76, 0.92, 0.5], mist: [0.14, 0.17, 0.2, 0.03],
    grass: [0.3, 0.42, 0.34], bloom: [1, 0.66, 0.5], trail: [0.56, 0.54, 0.5], air: [0.76, 0.84, 0.92], airLit: [1, 0.78, 0.56], lantern: [2, 4],
    exits: [{ to: 'swamp', side: 'n', at: 4, w: 2.4 }],
    land: { paths: [[[4, -28, 5, -14, 2, 0, 2, 6], 1.9], [[2, 2, -10, -4, -19, -11], 1.6], [[2, 6, 14, 9, 24, 14], 1.5], [[5, -14, 16, -15, 23, -17], 1.4], [[2, 6, -6, 14, -8, 22], 1.4]], round: [[2, 4, 4.6]], ponds: [[-15, 6, 6.4, 4.6], [13, -4, 6, 4.4], [9, 18, 7, 4]], bloom: [[-24, 20, 5], [24, 4, 4]] },
    props: [
      ['house', -5, 15.6, 8, 6], ['house', 23.4, 7.4, 7, 5], ['screen', -15, 12, 9, 0], ['screen', 13, -10, 9, 0], ['tub', 17.6, 11.4], ['tub', 20.4, 16.4], ['bench', 7, 8.6, 3], ['garland', 2, 10.4, 8, 0], ['jars', 0.4, 13], ['crate', -0.4, 19.4, 2], ['bucket', 15.6, 12.6], ['bucket', 6.8, 5],
      ['rock', -22, 3, 1.4], ['rock', -8, 1.4, 1], ['rock', -20.6, 11, 1.1], ['rock', 6, -7.6, 1.1], ['rock', 19.6, -7.4, 1.3], ['rock', 17.6, 21, 1.2], ['rock', 1, 21, 0.9], ['crag', -26, -12, 4], ['crag', -13, -21, 3.6], ['crag', 27, -23, 3.6], ['crag', -27, 23, 3],
      ['maple', -6, -14], ['maple', 10.6, -20], ['maple', 26, -8], ['maple', -24, 17], ['pine', -3, -22], ['pine', 26, 22], ['pine', 24, -14.4], ['bamboo', -16, 20.6], ['stoneman', 7.4, -1.4], ['stoneman', -2.4, 7.6], ['lamp', 1.6, -19], ['lamp', 7, -12], ['lamp', -4, 1], ['lamp', -13, -5], ['lamp', 10, 11.4], ['lamp', -9.6, 19],
    ],
    scatter: [['fern', 180], ['reed', 60]],
    folk: [
      { id: 'yume', look: 'yume', x: 4.6, z: 7, f: -0.6, talk: (S) => S.by('tub', 'yume0', ['yume1', 'yume1', 'yume2'], 'yume3') },
      { id: 'zenkichi', look: 'zenkichi', x: 17.6, z: 11.4, f: -1.2, when: (S) => !(S.q('towels') === -1 && (S.q('sal') === -1 || S.q('sal') >= 2)), talk: (S) => S.by('towels', 'zen_a', ['zen_b', 'zen_c', 'zen_d'], 'zen_e') },
    ],
    camps: { source: { x: -19, z: -13, foes: ['ronin', 'spear', 'archer'], once: true, done: (S) => { S.give('oil'); S.f.source = 1; } }, pine: { x: 17, z: -20, foes: ['assassin', 'assassin'] } },
    marks: [
      { id: 'boulder', x: -21.6, z: -16.6, look: 'boulder', talk: 'boulder0', when: (S) => S.q('tub') === 1 },
      ...[[-15, 6], [13, -4], [9, 18]].map(([x, z], i) => ({ id: 'steam' + i, x, z, look: 'steam', r: -1, h: 3.4, when: warm })),
      { id: 'towel0', x: 14.6, z: 15.4, look: 'towel', talk: 'towel0', clue: true, when: (S) => S.q('towels') === 0 }, { id: 'towel1', x: 8.6, z: -13.4, look: 'towel', talk: 'towel1', clue: true, when: (S) => S.q('towels') === 0 }, { id: 'towel2', x: 19.6, z: -14.6, look: 'towel', talk: 'towel2', clue: true, when: (S) => S.q('towels') === 0 },
      { id: 'macaque', x: 23.6, z: -18.6, look: 'macaque', talk: 'macaque0', when: (S) => S.q('towels') === 1 }, { id: 'macaque1', x: 23.6, z: -18.6, look: 'macaque', talk: 'macaque1', when: (S) => S.q('towels') === 2 || done(S, 'towels') },
      { id: 'scrapSprings', x: -24.4, z: -4, look: 'scrap', talk: 'scrapSprings', clue: true, tone: [0.4, 0.8, 1], when: (S) => S.q('kite') === 0 },
    ],
    enter: (S) => { if (!S.heard('springsIn')) S.say('springsIn'); },
  },
  swords: {
    map: [2, 0], half: [33, 28], ground: 27, tint: [0.6, 0.62, 0.8, 0.56],
    grass: [0.36, 0.36, 0.36], bloom: [0.8, 0.84, 1], trail: [0.5, 0.48, 0.46], air: [0.7, 0.74, 0.86], airLit: [1, 0.8, 0.6], lantern: [6, 2],
    exits: [{ to: 'temple', side: 's', at: 17, w: 2.6 }],
    land: { paths: [[[17, 30, 16, 16, 8, 6, 5, 4], 1.9], [[6, 4, -6, 5, -17, 9], 1.6], [[6, 2, 2, -10, -4, -20], 1.6], [[8, 0, 20, -6, 26, -14], 1.5]], round: [[5, 4, 4.4], [-17, 9, 4]], bloom: [[-26, -18, 5], [27, 10, 5]] },
    props: [
      ['campfire', -17, 8.6], ['tentlow', -21, 5.6], ['tent', -22.4, 12.6], ['tomb', 10, -3], ['tomb', 12, -4.4], ['tomb', 9, -6], ['blades', -8, -4], ['blades', 14, 8], ['blades', -3, 15], ['blades', 20, -12], ['blades', -12, -16], ['blades', 25, -4], ['blades', -26, -6], ['blades', 4, -22], ['banner', -6, 9], ['banner', 22, 3], ['banner', -14, -21], ['banner', 1, 21],
      ['hut', 9, -13.4, 6, 5], ['stoneman', 2, 7.4], ['cart', -10, 17, 0.8], ['dead', -28, 20], ['dead', 28, -22], ['dead', -9, -24], ['dead', 28, 18], ['twisted', -28, -12], ['twisted', 14, -23], ['pine', -29, 2], ['pine', 30, 25], ['pine', 5, 25], ['rock', -20, -20, 1.6], ['rock', 24, -20, 1.5], ['rock', 0, 0, 0.9], ['cairn', -2, -13], ['cairn', 21, -8], ['lamp', 13.6, 20], ['lamp', 3, 9], ['lamp', -9, 3.4], ['lamp', 0.6, -7], ['lamp', 16, -7],
    ],
    scatter: [['katana', 420], ['tuft', 160]],
    folk: [
      { id: 'gensai', look: 'gensai', x: 9, z: 5.4, f: -0.6, talk: (S) => S.by('nameless', 'gensai0', ['gensai1', 'gensai2'], S.f.sword === 'take' ? 'gensai4' : 'gensai3') },
      { id: 'hei', look: 'hei', x: -19, z: 8.4, f: 1.4, job: 'sit', when: (S) => !done(S, 'whowon'), talk: (S) => (S.q('whowon') === 1 ? 'hei2' : S.f.won_hei ? 'hei1' : 'hei0') },
      { id: 'bun', look: 'bun', x: -15, z: 8.8, f: -1.4, job: 'sit', when: (S) => !done(S, 'whowon'), talk: (S) => (S.q('whowon') === 1 ? 'hei2' : S.f.won_bun ? 'bun1' : 'bun0') },
      { id: 'hei', look: 'hei', x: -18.4, z: 11, f: 0.6, when: (S) => done(S, 'whowon'), talk: () => 'hei3' }, { id: 'bun', look: 'bun', x: -15.8, z: 11.4, f: -0.6, when: (S) => done(S, 'whowon'), talk: () => 'bun3' },
    ],
    camps: { grave: { x: -5, z: -21, foes: ['ronin', 'ronin'], once: true, done: (S) => S.give('oil') }, east: { x: 24, z: -10, foes: ['spear', 'caster', 'swordsman'] }, north: { x: -24, z: -14, foes: ['assassin', 'swordsman'] } },
    marks: [
      { id: 'steel0', x: 25.6, z: -15.4, look: 'steel', talk: 'steel0', clue: true, tie: [0.3, 0.6, 1], when: (S) => S.q('nameless') !== undefined }, { id: 'steel1', x: -24.6, z: -18.6, look: 'steel', talk: 'steel1', clue: true, tie: [1, 0.3, 0.3], when: (S) => S.q('nameless') !== undefined }, { id: 'steel2', x: -7, z: 22.6, look: 'steel', talk: 'steel2', clue: true, tie: [0.95, 0.95, 1], when: (S) => S.q('nameless') !== undefined },
      { id: 'steelKeep', x: 6, z: -3.4, look: 'steel', talk: 'steelKeep', tie: [1, 0.8, 0.3], when: (S) => S.q('nameless') === 1 || S.f.sword === 'stay' },
      { id: 'scrapSwords', x: 28.6, z: 22, look: 'scrap', talk: 'scrapSwords', clue: true, tone: [1, 0.86, 0.3], when: (S) => S.q('kite') === 0 },
    ],
    enter: (S) => { if (!S.heard('swordsIn')) S.say('swordsIn'); },
  },
};

export const WILDS = {
  places, need: { towels: 3, nameless: 3, whowon: 2, kite: 3 },
  count: {
    towels: (T, sum) => sum(['towel0', 'towel1', 'towel2']), nameless: (T, sum) => sum(['steel0', 'steel1', 'steel2']), whowon: (T, sum) => sum(['won_hei', 'won_bun']), kite: (T, sum) => sum(['scrapPlain', 'scrapSprings', 'scrapSwords']),
  },
  auto(S) {
    if (S.q('tub') === 0 && S.f.source) S.to('tub', 1);
    for (const id of ['towels', 'nameless', 'whowon', 'kite']) if (S.q(id) === 0 && S.full(id)) S.to(id, 1);
  },
  deeds: {
    yume0: (S) => S.begin('tub'),
    boulder0: (S) => S.to('tub', 2),
    yume2: (S) => S.end('tub', ['steam']),
    zen_a: (S) => S.begin('towels'),
    towelGive: (S) => { S.f.towel = 'give'; S.to('towels', 2); }, towelTake: (S) => { S.f.towel = 'take'; S.to('towels', 2); },
    zen_d: (S) => S.end('towels', ['fan']),
    gensai0: (S) => S.begin('nameless'),
    swordTake: (S) => { S.f.sword = 'take'; S.end('nameless', ['nameless']); }, swordStay: (S) => { S.f.sword = 'stay'; S.end('nameless', ['calmsteel']); },
    hei0: (S) => { S.begin('whowon'); S.f.won_hei = 1; }, bun0: (S) => { S.begin('whowon'); S.f.won_bun = 1; },
    wonNone: () => 'wonEnd', wonBoth: () => 'wonEnd', wonHome: () => 'wonEnd',
    wonEnd: (S) => S.end('whowon', ['cluster']),
    kite0: (S) => S.begin('kite'),
    kite2: (S) => S.to('kite', 2), kiteUp: (S) => S.end('kite', ['kite']),
  },
};
