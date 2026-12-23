// Крупное дополнение «Остров, где не садится солнце»: Хинака, сто дней полудня. Открывается после второй части, плыть из гавани.
// Здесь места, дела разговоров и всё, что двигает задания; слова — в text.js. Устройство мест — как в places.js.
// S.f.way — что Яоми решила у клинка «Закат», S.f.noon — чем кончилось: 'keep' (день остался), 'set' (солнце село), 'bye' (они простились).
// heat — на открытом месте жарко, в тени навесов прохладно (props awning); rays — луч по зеркалам: marks с aims, по чему он может пойти дальше.

const over = (S) => !!S.f.noon, dark = (S) => S.f.noon === 'set' || S.f.noon === 'bye', done = (S, id) => S.q(id) === -1;
/** Спросить строчку колыбельной: у трёх жителей по одной. */
const line = (S, who) => S.q('lullaby') === 0 && !S.f['lu_' + who];

const places = {
  quay: {
    area: 'noon', skin: 'noon', map: [1, 2], half: [36, 26], ground: 21, tint: [1.0, 0.86, 0.6, 0.34],
    grass: [0.7, 0.66, 0.58], bloom: [1, 0.62, 0.36], trail: [0.76, 0.7, 0.58], air: [1, 0.92, 0.7], airLit: [1, 0.8, 0.5], lantern: [11, 1], start: [0, 13],
    exits: [{ to: 'tea', side: 'w', at: 2, w: 3.2, lock: (S) => (S.q('noon') === -1 ? null : 'quayFirst') }, { to: 'salt', side: 'e', at: 2, w: 3.2, lock: (S) => (S.q('noon') === -1 ? null : 'quayFirst') }, { to: 'palace', side: 'n', at: 0, w: 3, lock: (S) => (S.f.lens ? null : 'lensShut') }],
    land: { paths: [[[-38, 2, -12, 3, 0, 4, 12, 4, 38, 2], 2.6], [[0, 4, 0, -28], 2.6], [[0, 4, 0, 20], 2.4]], round: [[0, 4, 6]], rivers: [[[-60, 29, 60, 29], 14]], bridges: [[0, 12, 0, 23, 3.2], [22, 13, 22, 20, 1.9]], bloom: [[-30, -14, 4], [30, -14, 4]] },
    props: [
      ['pier', 0, 18.6, 12, 6.4], ['pier', 22, 16.4, 8, 3.8], ['ship', 10.6, 21.6, 13], ['mast', -10, 20.6], ['mast', -18, 23], ['mast', 29, 21], ['wall', -20.6, -21.6, 31, 0], ['wall', 20.6, -21.6, 31, 0], ['gate', 0, -21.6, 8, 0],
      ['villa', -15, -10, 8, 6], ['villa', -27, -7, 8, 6], ['villa', 15, -11, 8, 6], ['villa', 28, -8, 8, 6], ['villa', -29, 9, 7, 5], ['awning', -8, 8.4, 5, 3.6], ['awning', 18, 7.4, 5, 3.6], ['awning', -18, 0, 5, 4], ['stall', -8, 8.4], ['stall', 18, 7.6], ['parasol', 5.4, -5], ['parasol', -5.4, -5], ['bench', 5.4, -3.8, 3],
      ['crate', 26.4, 11, 3], ['crate', 30.6, 8.6, 2], ['crate', -21, 11, 2], ['net', -14, 12, 5, 0], ['jars', 9.4, -7], ['cart', 23, -3, 0.4], ['banner', -4.6, -18.6], ['banner', 4.6, -18.6], ['banner', 5, 12], ['banner', -5, 12],
      ['pine', -34, -17], ['pine', 34, -17], ['maple', -8.6, -16], ['cherry', 8.6, -15.6], ['pine', 33, 4.6], ['rock', -34, 12, 1.2], ['rock', 34, 13, 1.1], ['lamp', -4.4, 10.6], ['lamp', 4.4, 10.6], ['lamp', -4.4, -11], ['lamp', 4.4, -11], ['lamp', -23, 4.6], ['lamp', 27, 4],
    ],
    folk: [
      { id: 'sigure', look: 'sigure', x: 2.2, z: 14.6, f: 3, talk: (S) => (over(S) ? 'sigure4' : S.q('noon') === 2 ? 'sigure2' : 'sigure3') },
      { id: 'hagu', look: 'hagu', x: -2.6, z: -15.6, f: 0.4, when: (S) => S.campOf('hagu') !== 1 && S.f.hagu !== 'dead' && S.f.noon !== 'set', talk: (S) => (S.f.noon === 'keep' ? 'haguKeep' : S.f.noon === 'bye' ? 'haguBye' : S.q('noon') === 2 ? 'hagu0' : S.q('sleepers') === 1 ? 'hagu2' : S.q('sleepers') === 0 ? 'hagu1' : S.q('mirrors') === -1 ? 'hagu4' : 'hagu3') },
      { id: 'hagu', look: 'hagu', x: 1.6, z: 16.4, f: 0, when: (S) => S.f.noon === 'set' && S.f.hagu === 'alive', talk: () => 'haguSet' },
      { id: 'jin', look: 'jin', x: 29.4, z: 11.6, f: -2.4, job: 'sit', when: (S) => !dark(S), talk: (S) => (S.f.sl_jin ? 'jin1' : 'jin0') },
      { id: 'jin', look: 'jin', x: 8, z: 7.4, f: -1.2, when: dark, talk: () => 'jin2' },
      { id: 'yui', look: 'yui', x: -17, z: 1, f: 0.8, talk: (S) => (dark(S) ? 'yui4' : S.by('lullaby', 'yui0', ['yui1', 'yui2'], 'yui3')) },
      { id: 'fumio', look: 'fumio', x: 18.4, z: 5.4, f: -0.4, talk: (S) => (S.q('teapot') === 0 ? 'fumio1' : S.f.pot ? 'fumio2' : dark(S) ? 'fumio3' : 'fumio0') },
    ],
    camps: { docks: { x: -27, z: 14.4, foes: ['swordsman', 'archer'], when: (S) => S.q('sleepers') !== undefined && !dark(S) } },
    marks: [
      { id: 'cradle', x: -18.6, z: 0, look: 'cradle', r: -1 }, { id: 'lensQuay', x: 6.4, z: -19, look: 'lens', r: -1, glow: (S) => S.f.lens }, { id: 'oilQuay', x: 30, z: -13, look: 'oil', item: 'oil', when: (S) => S.q('sleepers') !== undefined },
    ],
    enter: (S) => { if (S.q('noon') === 1) S.to('noon', 2); if (!S.heard('quayIn')) S.say('quayIn'); },
  },

  // ---------------------------------------------------------------- чайные холмы: две сестры и страж среди рядов
  tea: {
    area: 'noon', skin: 'noon', map: [0, 2], half: [34, 30], ground: 22, tint: [0.96, 0.94, 0.6, 0.34],
    grass: [0.36, 0.5, 0.24], bloom: [1, 0.96, 0.8], trail: [0.66, 0.58, 0.42], air: [0.95, 1, 0.7], airLit: [1, 0.86, 0.5], lantern: [5, 9],
    exits: [{ to: 'quay', side: 'e', at: 5, w: 3.2 }],
    land: {
      paths: [[[36, 5, 16, 5, 4, 5, -4, 4, -16, 3, -30, 6], 1.9], [[-14, 3, -13, -8, -8, -20], 1.6], [[12, 5, 14, -6, 18, -18], 1.6], [[4, 5, 5, 16, 2, 28], 1.5]], round: [[5, 8, 4]],
      rivers: [[[-2, -34, -1, -12, -2, 0, -4, 14, -10, 34], 1.7]], bridges: [[-6, 4, 3, 4.6, 1.8]], fields: [[-25, -8, 7, 9], [24, -6, 7, 8], [-22, 19, 9, 7], [20, 20, 10, 6]],
    },
    props: [
      ['arch', -2.2, 4.3, 7, 3.6, 1], ['villa', -10.6, -14, 8, 6], ['villa', 11, -14.4, 8, 6], ['fence', -6, -20, 6, 1], ['fence', 5.4, -20, 6, 1], ['shed', -28, 12, 5, 3], ['shed', 28, 9.6, 5, 3], ['awning', -14.6, 7.4, 5, 3.4], ['awning', 9.4, 1, 5, 3.4], ['bench', 9.4, 1, 3], ['bench', -14.6, 7.4, 3],
      ['hedge', -25, -8, 11, 0], ['hedge', -25, -3.4, 11, 0], ['hedge', -25, -12.6, 11, 0], ['hedge', 24, -8, 11, 0], ['hedge', 24, -3.4, 11, 0], ['hedge', -23, 16.6, 13, 0], ['hedge', -23, 21.4, 13, 0], ['hedge', 21, 18, 13, 0], ['hedge', 21, 22.6, 13, 0],
      ['jars', -5.6, -11], ['jars', 6, -11.4], ['cart', 14.6, 10, 0.7], ['hay', -29, 8.4], ['torii', 2, 25, 0], ['shrine', 5.4, 26.4], ['pine', -31, -25], ['pine', 31, -25], ['bamboo', -18, -25], ['bamboo', 19, -26], ['cherry', 10, 23], ['maple', -30, 26], ['maple', 31, 27], ['rock', 0, -20, 1], ['rock', -8, 17, 0.9], ['lamp', 12.6, 7], ['lamp', -9, 6.6], ['lamp', -12.6, -4], ['lamp', 15.6, -9], ['lamp', 7, 19],
    ],
    scatter: [['bush', 220], ['flower', 90]],
    folk: [
      { id: 'seki', look: 'seki', x: -8, z: -9.4, f: 0.7, talk: (S) => (line(S, 'seki') ? 'sekiLine' : dark(S) ? 'seki4' : S.by('teapot', 'seki0', ['seki1', 'seki2'], 'seki3')) },
      { id: 'tome', look: 'tome', x: 8, z: -9.6, f: -0.7, talk: (S) => (dark(S) ? 'tome2' : done(S, 'teapot') ? 'tome1' : 'tome0') },
      { id: 'kohei', look: 'kohei', x: -22, z: 19, f: 0.6, job: 'sit', when: (S) => !dark(S), talk: (S) => (S.f.sl_kohei ? 'kohei1' : 'kohei0') },
      { id: 'kohei', look: 'kohei', x: 7.6, z: 12.4, f: -2, when: dark, talk: () => 'kohei2' },
    ],
    camps: { rows: { x: -25, z: 2, foes: ['spear', 'archer', 'swordsman'], when: (S) => !dark(S) }, east: { x: 21.4, z: -0.6, foes: ['ronin'], once: true, done: (S) => S.give('oil'), when: (S) => !dark(S) }, south: { x: 14, z: 27, foes: ['archer', 'assassin'], when: (S) => !dark(S) } },
    marks: [{ id: 'relicBowl', x: 27.4, z: 26, look: 'bowl', item: 'bowl' }],
    enter: (S) => { if (!S.heard('teaIn')) S.say('teaIn'); },
  },

  // ---------------------------------------------------------------- соль: зеркала, луч и жара
  salt: {
    area: 'noon', skin: 'noon', map: [2, 2], half: [38, 32], ground: 23, tint: [1.0, 0.94, 0.84, 0.26], heat: true, bare: 'e',
    grass: [0.78, 0.78, 0.8], bloom: [1, 0.9, 0.7], trail: [0.7, 0.66, 0.62], air: [1, 0.98, 0.9], airLit: [1, 0.82, 0.6], lantern: [-20, 13],
    exits: [{ to: 'quay', side: 'w', at: 5, w: 3.2 }],
    land: { paths: [[[-40, 5, -24, 6, -8, 8, 10, 10, 26, 16], 1.7], [[-24, 6, -26, -10], 1.4]], ponds: [[12, 26, 8, 3.4], [-6, -29, 9, 3]], bloom: [] },
    rays: { from: [32, -24], first: 'mir0', goal: 'lens', flag: 'lens', done: 'lensDone', when: (S) => S.q('mirrors') >= 1 || !!S.f.lens, ends: { lens: [-31, -13], sky0: [36, 6], sky1: [2, -31], sky2: [36, 20], sky3: [-2, 29], sky4: [-22, -30] } },
    props: [
      ['tower', -33.6, -15, 2.2], ['awning', -26, 9.4, 6, 4.4], ['awning', -9, 4, 5, 4], ['awning', 7, 5.6, 5, 4], ['awning', 25, 19, 6, 4.4], ['awning', 13, -9, 5, 4], ['awning', -4, -14, 5, 4], ['awning', 29, -9, 5, 4], ['awning', -18, -8, 5, 4], ['bench', -26, 10.4, 3], ['bench', 25, 20.4, 3],
      ['salt', -14, 12, 1.4], ['salt', -11.6, 14, 1.1], ['salt', -16.4, 15, 1], ['salt', 3, 16, 1.5], ['salt', 6, 18, 1.1], ['salt', 30, 6, 1.3], ['salt', 32, 8, 1], ['salt', -30, -24, 1.4], ['salt', 20, -26, 1.4], ['salt', 22.4, -24, 1],
      ['crag', 35, 27, 4], ['crag', -35, 27, 3.6], ['crag', -35, -28, 3.6], ['crag', 10, -4, 2], ['rock', -30, 20, 1.3], ['rock', 16, 14, 1.2], ['rock', -14, -22, 1.4], ['shed', -33, 13, 5, 4], ['cart', -21, 3, 0.4], ['cart', 0, 11, 2], ['boat', 11, 21.4, 0.4], ['cairn', 18, 3], ['cairn', -24, -18], ['lamp', -30, 2.6], ['lamp', -14, 8.6], ['lamp', 14, 11.6], ['lamp', -27, -7],
    ],
    folk: [
      { id: 'takuma', look: 'takuma', x: -25, z: 8.4, f: 0.9, talk: (S) => (S.q('mirrors') === 0 ? 'takuma0' : line(S, 'takuma') ? 'takumaLine' : dark(S) ? 'takuma4' : S.q('mirrors') === 1 ? 'takuma1' : S.f.lens ? 'takuma3' : 'takuma2') },
      { id: 'maru', look: 'maru', x: 25.6, z: 18.2, f: -2, job: 'sit', when: (S) => !dark(S), talk: (S) => (S.f.sl_maru ? 'maru1' : 'maru0') },
      { id: 'maru', look: 'maru', x: -17.4, z: 11, f: 0.6, when: dark, talk: () => 'maru2' },
    ],
    camps: { pans: { x: 4, z: -20, foes: ['swordsman', 'spear', 'caster'], when: (S) => !dark(S) }, dunes: { x: 24, z: 0, foes: ['ronin', 'archer'], once: true, done: (S) => S.give('oil'), when: (S) => !dark(S) } },
    marks: [
      { id: 'sunstone', x: 32, z: -24, look: 'sunstone', r: -1 },
      { id: 'mir0', x: 20, z: -18, look: 'mirror', aims: ['sky0', 'mir1', 'mir2'], when: (S) => !S.f.lens }, { id: 'mir1', x: 6, z: -25.4, look: 'mirror', aims: ['sky1', 'mir2'], when: (S) => !S.f.lens },
      { id: 'mir2', x: 17, z: 8, look: 'mirror', aims: ['sky2', 'mir1', 'mir3'], when: (S) => !S.f.lens }, { id: 'mir3', x: -4, z: 0, look: 'mirror', aims: ['sky3', 'mir2', 'mir4'], when: (S) => !S.f.lens }, { id: 'mir4', x: -13, z: -15.4, look: 'mirror', aims: ['sky4', 'mir3', 'lens'], when: (S) => !S.f.lens },
      { id: 'lensSalt', x: -31, z: -13, look: 'lens', r: -1, glow: (S) => S.f.lens }, { id: 'relicPoem', x: 34, z: -17, look: 'page', item: 'poem' },
    ],
    enter: (S) => { if (!S.heard('saltIn')) S.say('saltIn'); },
  },

  // ---------------------------------------------------------------- дворец: чья это тень
  palace: {
    area: 'noon', skin: 'noon', map: [1, 1], half: [31, 32], ground: 24, tint: [1.0, 0.9, 0.66, 0.3],
    grass: [0.76, 0.72, 0.62], bloom: [1, 0.7, 0.76], trail: [0.82, 0.74, 0.58], air: [1, 0.84, 0.86], airLit: [1, 0.78, 0.6], lantern: [0, 12],
    exits: [{ to: 'quay', side: 's', at: 0, w: 3 }, { to: 'cape', side: 'n', at: -23, w: 3, lock: (S) => (S.q('lastlight') === undefined ? 'capeShut' : null) }],
    land: { paths: [[[0, 34, 0, 12, 0, -12], 2.6], [[0, 6, -12, 3, -22, -4, -23, -34], 1.8], [[0, 6, 12, 3, 22, -4], 1.6]], round: [[0, 8, 6]], ponds: [[-20, 16, 6, 4], [19, 17, 6, 4]], bloom: [[-10, -6, 5], [11, -6, 5], [25, 26, 4], [-25, 27, 4]] },
    props: [
      ['palace', 3, -23.6, 28, 9], ['hedge', -8.6, 20, 9, 1], ['hedge', 8.6, 20, 9, 1], ['cherry', -10, -7], ['cherry', 11.6, -7.6], ['cherry', -27, 3], ['cherry', 27.4, 6], ['wisteria', 12, 23.6], ['wisteria', -12, 24], ['maple', -28, -14], ['pine', 27, -14], ['pine', -28, 27], ['pine', 28, 28], ['bamboo', -15.4, -27],
      ['awning', 17, -5, 6, 4.4], ['awning', -14.6, 7, 5, 4], ['parasol', 3.6, 1.6], ['bench', 3.6, 2.8, 3], ['bench', -14.6, 7.6, 3], ['stoneman', -5, -10.6], ['stoneman', 5.4, -10.6], ['rock', -25, 12.4, 1], ['rock', 25, 13, 1.1], ['jars', 21, -7.4], ['drum', 26, -3], ['banner', -4.6, -8], ['banner', 5, -8],
      ['lamp', -4.4, 26], ['lamp', 4.4, 26], ['lamp', -6, 4], ['lamp', 6.4, 5], ['lamp', -19.6, -9], ['lamp', -26, -22], ['lamp', 22, 2], ['lamp', -14, 12],
    ],
    scatter: [['flower', 150], ['pad', 40]],
    folk: [
      { id: 'akari', look: 'akari', x: 2.6, z: -2.4, f: 0.2, when: (S) => !(S.f.way && !over(S)), talk: (S) => (S.f.noon === 'keep' ? 'akariKeep' : S.f.noon === 'set' ? 'akariSet' : S.f.noon === 'bye' ? 'akariBye' : S.q('shadow') === 0 ? 'akari0' : S.q('shadow') === 2 ? 'akari2' : S.q('shadow') === -1 ? 'akari3' : 'akari1') },
      { id: 'sono', look: 'sono', x: 9.6, z: 8.8, f: -0.9, talk: (S) => (line(S, 'sono') ? 'sonoLine' : S.by('relics', 'sono0', ['sono1', 'sono2'], over(S) ? 'sono4' : 'sono3')) },
    ],
    camps: { guard: { x: 23, z: -1, foes: ['ronin', 'spear', 'archer'], once: true, done: (S) => S.give('oil'), when: (S) => !dark(S) }, garden: { x: -23, z: 9, foes: ['assassin', 'swordsman'], when: (S) => !dark(S) } },
    marks: [
      { id: 'clPortrait', x: 18.4, z: -6, look: 'portrait', talk: 'clPortrait', clue: true, when: (S) => S.q('shadow') >= 1 || S.q('shadow') === -1 }, { id: 'clDial', x: -12, z: -2, look: 'dial', talk: 'clDial', clue: true, when: (S) => S.q('shadow') >= 1 || S.q('shadow') === -1 }, { id: 'clHull', x: -13.4, z: 17.4, look: 'hull', talk: 'clHull', clue: true, when: (S) => S.q('shadow') >= 1 || S.q('shadow') === -1 },
      { id: 'relicFlute', x: 25.6, z: 21.6, look: 'flute', item: 'pipeS' },
    ],
    enter: (S) => { if (S.q('mirrors') !== undefined) S.end('mirrors', ['reach']); S.begin('shadow'); if (!S.heard('palaceIn')) S.say('palaceIn'); },
  },

  // ---------------------------------------------------------------- мыс: клинок, который держит вечер
  cape: {
    area: 'noon', skin: 'noon', map: [1, 0], half: [27, 34], ground: 25, tint: [1.0, 0.8, 0.56, 0.36], bare: 'n',
    grass: [0.5, 0.56, 0.34], bloom: [1, 0.56, 0.4], trail: [0.7, 0.6, 0.46], air: [1, 0.8, 0.6], airLit: [1, 0.7, 0.5], lantern: [9, 12],
    exits: [{ to: 'palace', side: 's', at: 0, w: 3 }],
    land: { paths: [[[0, 36, 1, 24, -2, 12, 0, 0, 0, -8], 2.1], [[-2, 12, 9, 12], 1.5], [[6, 2, 16, -4], 1.3]], round: [[0, -14, 11]], rivers: [[[-60, -46, 60, -46], 16], [[-44, -60, -40, -20, -44, 20], 13], [[44, -60, 40, -20, 44, 20], 13]], bloom: [[-14, 4, 6], [14, 22, 6], [-10, 26, 5]] },
    props: [
      ['tower', 17.4, -8, 2.4], ['torii', 0, 3, 0], ['menhir', -12.6, -6, 1.2], ['menhir', 12.8, -20, 1.3], ['menhir', -12.4, -20, 1.4], ['menhir', -6, -26.6, 1.1], ['menhir', 6, -26.6, 1.1], ['awning', -9, 15, 5, 4], ['bench', -9, 15.6, 3], ['stoneman', -5, 7.6], ['cairn', 6, 20], ['cairn', -7, 20.6],
      ['pine', -18, 18], ['pine', 17, 29], ['pine', -17, 30], ['twisted', 14, 6], ['twisted', -17, 2], ['rock', 19, 16, 1.6], ['rock', -21, 11, 1.5], ['rock', 16, -16, 1.2], ['boat', -19, 25.6, 0.8], ['lamp', -3.4, 27], ['lamp', 4, 27], ['lamp', -4.6, 14], ['lamp', 4, 6.4],
    ],
    scatter: [['tuft', 240], ['flower', 90]],
    folk: [
      { id: 'akari', look: 'akari', x: -3, z: -16.6, f: 0.8, when: (S) => S.f.noon === 'bye' && !S.lit('cape'), talk: () => 'akariCape' },
    ],
    camps: {
      path: { x: 14, z: 24, foes: ['ronin', 'caster', 'spear'], once: true, done: (S) => S.give('oil'), when: (S) => !dark(S) },
      kage: { x: 0, z: -22, foes: ['kage'], once: true, when: () => false, arena: [0, -14, 11], line: -3.2, intro: (S) => (S.f.way === 'bye' ? 'kageInBye' : 'kageIn'), outro: 'kageOut' },
      hagu: { x: 0, z: -7, foes: ['hagu'], once: true, when: () => false, arena: [0, -14, 11], line: -3.2, intro: () => 'haguIn', outro: 'haguOut' },
    },
    marks: [{ id: 'dusk', x: 0, z: -16, look: 'dusk', talk: 'duskLook', when: (S) => (!over(S) || S.f.noon === 'keep') && S.campOf('kage') !== 1 && S.campOf('hagu') !== 1 }],
    enter: (S) => { if (S.q('lastlight') === 0) S.to('lastlight', 1); if (!S.heard('capeIn')) S.say('capeIn'); },
  },
};

export const NOON = {
  places, main: ['noon', 'sleepers', 'mirrors', 'shadow', 'lastlight'], side: ['relics', 'lullaby', 'teapot'],
  need: { sleepers: 3, shadow: 3, relics: 3, lullaby: 3 },
  count: {
    sleepers: (T, sum) => sum(['sl_jin', 'sl_kohei', 'sl_maru']), shadow: (T, sum) => sum(['clPortrait', 'clDial', 'clHull']), relics: (T) => ['pipeS', 'bowl', 'poem'].filter((k) => T.items[k]).length, lullaby: (T, sum) => sum(['lu_takuma', 'lu_seki', 'lu_sono']),
  },
  auto(S) {
    if (S.due('noon')) S.begin('noon');
    for (const [id, step] of [['sleepers', 0], ['shadow', 1], ['relics', 0], ['lullaby', 0]]) if (S.q(id) === step && S.full(id)) S.to(id, step + 1);
    if (S.f.lens && S.q('mirrors') === 1) S.to('mirrors', 2); if (S.f.pot && S.q('teapot') === 0) S.to('teapot', 1);
  },
  deeds: {
    sigure0: (S) => S.to('noon', 1),
    sailNoon: (S) => S.sail('quay', [0, 17]), sailHome: (S) => S.sail('harbor', [4, 22.4], 'e'),
    hagu0: (S) => { S.end('noon'); S.begin('sleepers'); },
    hagu2: (S) => { S.end('sleepers', ['shell']); S.begin('mirrors'); },
    jin0: (S) => { S.f.sl_jin = 1; }, kohei0: (S) => { S.f.sl_kohei = 1; }, maru0: (S) => { S.f.sl_maru = 1; },
    takuma0: (S) => S.to('mirrors', 1),
    akari0: (S) => S.to('shadow', 1),
    akariYes: (S) => { S.end('shadow'); S.begin('lastlight'); },
    // просьбы
    sono0: (S) => S.begin('relics'),
    sono2: (S) => { S.take('pipeS'); S.take('bowl'); S.take('poem'); S.f.relics = 1; S.end('relics', ['flute']); },
    yui0: (S) => S.begin('lullaby'),
    takumaLine: (S) => { S.f.lu_takuma = 1; }, sekiLine: (S) => { S.f.lu_seki = 1; }, sonoLine: (S) => { S.f.lu_sono = 1; },
    yui2: (S) => S.end('lullaby', ['venom']),
    seki0: (S) => S.begin('teapot'), tome0: (S) => S.begin('teapot'),
    fumio1: (S) => { S.f.pot = 1; },
    potTruth: () => 'potEnd', potCat: () => 'potEnd', potMe: () => 'potEnd',
    potEnd: (S) => S.end('teapot', ['tea']),
    // выбор у клинка
    duskLook: (S) => (S.f.noon === 'keep' ? 'duskKept' : S.f.relics ? 'dusk3' : 'dusk2'),
    dayKeep: (S) => { S.f.way = 'keep'; S.to('lastlight', 2); S.camp('kage'); },
    dayBye: (S) => { S.f.way = 'bye'; S.to('lastlight', 2); S.camp('kage'); },
    daySet: (S) => { S.f.way = 'set'; S.to('lastlight', 2); S.camp('hagu'); },
    kageOut: (S) => (S.f.way === 'bye' ? 'kageBye' : 'kageKeep'),
    kageKeep: (S) => { S.f.noon = 'keep'; S.fell(true); S.end('lastlight', ['noonlight']); },
    kageBye: (S) => { S.f.noon = 'bye'; S.fell(false); S.give('zakat'); S.end('lastlight', ['sunset']); },
    haguSpare: (S) => { S.f.hagu = 'alive'; S.fell(false); return 'haguDone'; },
    haguKill: (S) => { S.f.hagu = 'dead'; S.fell(true); return 'haguDone'; },
    haguDone: (S) => { S.f.noon = 'set'; S.give('zakat'); S.end('lastlight', ['sunset']); },
  },
};
