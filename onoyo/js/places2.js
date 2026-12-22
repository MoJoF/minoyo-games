// Места второй части истории: гавань, перевал, снежная деревня, квартал театра. Устройство то же, что в places.js, — он их и подключает.
// flee — убегает по точкам; shy — идёт следом, пока на неё не смотрят; gale — порывы ветра; threads — нити с бубенцами; shut — почему фонарь пока не зажечь.
const home = (S, k) => S.f['home_' + k] && S.f.ito && S.lit('theatre');   // названные вернулись домой

export const PLACES2 = {
  harbor: {
    name: 'Гавань Старых Имён', sub: 'море всё находит', map: [1, 3], half: [42, 28], ground: 10, tint: [0.36, 0.72, 0.98, 0.5],
    grass: [0.42, 0.46, 0.42], bloom: [1, 0.76, 0.36], trail: [0.58, 0.5, 0.42], air: [0.6, 0.72, 0.8], airLit: [1, 0.82, 0.46], lantern: [4, 19.4],
    exits: [{ to: 'swamp', side: 'e', at: 2, w: 3.4 }, { to: 'theatre', side: 'w', at: -2, w: 3.4, lock: (S) => (S.q('curtain') === undefined ? 'chimeShut' : null) }],
    land: {
      paths: [[[44, 2, 30, 4, 18, 9, 4, 10, -14, 9.4, -30, 4, -44, -2], 2.7], [[-2, 9, -6, -6, -15, -14], 1.7], [[18, 9, 24, -6, 30, -17], 1.7], [[4, 10, 4, 20], 2.2]], round: [[4, 9, 5.5]],
      rivers: [[[-70, 31, 70, 31], 15.5]], bridges: [[-20, 10, -20, 25.6, 1.9], [4, 12, 4, 23.6, 3.4], [22, 10, 22, 24, 1.9], [17, 23.6, 30, 23.6, 3]], bloom: [[-34, 9, 4], [36, 10, 4]],
    },
    props: [
      ['pier', -20, 20, 12, 3.8], ['pier', 4, 18.6, 12, 6.8], ['pier', 22, 16.4, 8, 3.8], ['pier', 23.5, 23.6, 6, 18.6], ['ship', 37.4, 19.4, 15], ['mast', -36, 22.6], ['mast', -31, 26], ['mast', 13, 26.4],
      ['store', 12.6, -4, 9, 7], ['store', 35, -8, 9, 8], ['store', -32, -9.6, 10, 7], ['house', -14, -3.4, 7, 6], ['house', 1.6, -15, 8, 6], ['house', -21, -19, 8, 6], ['shed', 33, 10.6, 5, 3],
      ['stall', -2.4, 3.6], ['stall', 22.4, 2], ['crate', 8.4, 3.4, 3], ['crate', -26.4, 8.6, 3], ['crate', 28.4, 9.4, 2], ['crate', 26, -9, 3], ['crate', -8.6, -12.4, 2], ['net', -27, 13, 6, 0], ['net', -11, 13.4, 6, 0], ['net', 13, 13.4, 5, 0], ['boat', -14.4, 18.6, 1.5], ['boat', -25, 21, 1.4], ['boat', 12, 17.4, 0.2],
      ['jars', 18, -1.4], ['jars', -24.8, -6], ['cart', 16.4, 5, 0.3], ['banner', 18.6, 21.4], ['banner', 28.6, 21.4], ['rock', -39, 12, 1.5], ['rock', 40, 13.4, 1.3], ['rock', -37, -21, 1.7], ['pine', -36, -17], ['pine', 24, -22], ['pine', 39, -20], ['pine', -8, -23], ['pine', 14, -20], ['willow', -40, 4],
      ['lamp', 9.8, 12.6], ['lamp', -1.8, 12.6], ['lamp', -16.8, 12.4], ['lamp', 24.6, 12.4], ['lamp', -34, -0.6], ['lamp', 33, 6.4], ['lamp', -9.4, -7.4], ['lamp', 28, -12.4],
    ],
    folk: [
      { id: 'kanji', name: 'Кандзи', look: 'kanji', x: 0.4, z: 7.4, f: 0.6, talk: (S) => (S.q('chains') === 1 ? 'kanji0' : S.q('chains') === 2 ? 'kanji1' : S.lit('harbor') ? 'kanji3' : 'kanji2') },
      { id: 'reya', name: 'Рэя', look: 'reya', x: 8, z: 6, f: -1.4, flee: [[-8, 7.4], [-21, 7], [-20, 14], [-20, 23.6]], when: (S) => S.q('chains') === 2, talk: () => 'reya0' },
      { id: 'reya', name: 'Рэя', look: 'reya', x: -20, z: 23.6, f: 3, when: (S) => S.q('name') >= 0 && !S.party('reya'), talk: (S) => (S.q('name') === 1 ? 'reya2' : 'reya1') },
      { id: 'sen', name: 'О-Сэн', look: 'sen', x: -16.6, z: 10.8, f: 2.4, talk: (S) => (S.q('nets') === -1 && home(S, 'kadzu') ? 'senKadzu' : S.by('nets', 'sen0', ['sen1', 'sen2'], 'sen3')) },
      { id: 'kadzu', name: 'Кадзу', look: 'kadzu', x: -14.8, z: 11.4, f: -2.2, when: (S) => home(S, 'kadzu'), talk: () => 'kadzuHome' },
      { id: 'isao', name: 'Исао', look: 'isao', x: 8.6, z: 13.4, f: 0.3, talk: (S) => S.by('crew', 'isao0', ['isao1', 'isao2'], 'isao3') },
      { id: 'bosun', name: 'Дзин', look: 'bosun', x: 4.4, z: -10.6, f: 0.2, job: 'sit', when: (S) => S.q('crew') !== undefined && !S.f.up_bosun, talk: () => 'bosun0' },
      { id: 'cook', name: 'Фуку', look: 'cook', x: -12.4, z: 1.2, f: 0.4, when: (S) => S.q('crew') !== undefined && !S.f.up_cook, talk: () => 'cook0' },
      { id: 'cabin', name: 'Тару', look: 'cabin', x: -24.2, z: 6.6, f: 0.8, job: 'sit', when: (S) => S.q('crew') !== undefined && !S.f.up_cabin, talk: () => 'cabin0' },
      { id: 'yoshi', name: 'Ёсида', look: 'man', x: -6, z: 11.4, f: 0, walk: [[-6, 11.4], [-14, 8], [10, 8.4]], when: (S) => S.lit('harbor'), talk: () => 'yoshi' },
    ],
    camps: {
      ship: { x: 24, z: 23.6, foes: ['ronin', 'swordsman', 'archer', 'archer'], once: true, when: (S) => S.q('name') !== undefined, done: (S) => { S.give('bill'); S.give('oil'); } },
      east: { x: 31, z: -18, foes: ['ronin', 'archer', 'swordsman'] }, alley: { x: -14, z: -13, foes: ['assassin', 'assassin'] }, west: { x: -29, z: -2, foes: ['swordsman', 'swordsman', 'assassin'] },
    },
    marks: [{ id: 'act1', x: 38.4, z: -14, label: 'поднять листок пьесы', look: 'page', page: 'act1' }],
    enter: (S) => { if (S.q('chains') === 0) S.to('chains', 1); },
  },
  pass: {
    name: 'Перевал Дыхания', sub: 'не спорь с ветром', map: [0, 1], half: [27, 44], ground: 11, tint: [0.72, 0.78, 1.0, 0.5],
    grass: [0.4, 0.44, 0.54], bloom: [0.82, 0.92, 1], trail: [0.54, 0.54, 0.6], air: [0.86, 0.92, 1], airLit: [0.9, 0.95, 1], lantern: [8.6, -35], gale: { from: 13, to: -29, calm: 3.4, every: 6, push: 8.6 },
    exits: [{ to: 'garden', side: 'e', at: 34, w: 3.4 }, { to: 'snow', side: 'n', at: 0, w: 3.4 }],
    land: {
      paths: [[[29, 34, 14, 34, 3, 30, 0, 20, -5, 11, 4, 2, -3, -8, 5, -17, -2, -26, 0, -46], 2.3], [[3, 30, -12, 27], 1.4], [[0, -34, 8.6, -34], 1.6]],
      bloom: [[-10, 8, 5], [12, 5, 5], [10, -6, 6], [-13, -7, 6], [-10, -20, 7], [14, -20, 7], [-14, -34, 9], [14, -40, 8], [2, -31, 7], [-20, 36, 4], [20, 22, 4]],
    },
    props: [
      ['campfire', 6.4, 27], ['tentlow', 9.6, 24.4], ['shed', 21, 26.6, 5, 4], ['campfire', 16.4, 28.4], ['fence', 21.5, 30.4, 9, 0], ['hay', 24.4, 28.6], ['nanny', 18.6, 27, 0.7], ['nanny', 14.4, 26.4, 2.4],
      ['menhir', -3.4, 9.4, 1.5], ['menhir', 1.6, 8, 1.2], ['menhir', 3.4, -0.6, 1.6], ['menhir', -3, -10.6, 1.6], ['menhir', 1, -9, 1.1], ['menhir', 5, -19.6, 1.6], ['menhir', -3.4, -28.6, 1.5], ['menhir', -10, 2, 1.4], ['menhir', 11, -9, 1.5], ['menhir', -9.6, -18, 1.5],
      ['crag', -20, 12, 5], ['crag', -17, 3, 4], ['crag', -21, -6, 5], ['crag', -17, -15, 4], ['crag', -20, -26, 5], ['crag', 19, 14, 4.4], ['crag', 17, 4, 4], ['crag', 20, -5, 5], ['crag', 18, -15, 4], ['crag', 21, -27, 5], ['crag', -23, 24, 4], ['crag', 22, -38, 4], ['crag', -22, -40, 4], ['crag', -8, 38, 3.4], ['crag', 4, 40, 3], ['crag', 24, 41, 3],
      ['pine', -14, 38], ['pine', -19, 31], ['pine', 12, 18], ['pine', 10, 40], ['pine', -11, 16], ['pine', -12, -38], ['pine', 14, -30], ['pine', -8, -33], ['dead', 9, 10], ['dead', -12, -3], ['dead', 12, -24], ['drift', -7, -30, 1.8], ['drift', 5, -40, 2.2], ['drift', -16, -31, 2.4], ['drift', 15, -36, 2], ['drift', 9, -12, 1.4], ['drift', -7, -23, 1.6],
      ['lamp', 11, 31.4], ['lamp', -3.4, 25], ['lamp', 3.6, -30.6], ['lamp', -3.4, -39], ['cairn', 4, 16], ['cairn', -8.6, 11.4], ['cairn', 7, -4.4],
    ],
    scatter: [['fern', 90]],
    folk: [
      { id: 'aurora', name: 'Аврора', look: 'aurora', x: 4.4, z: 25.6, f: 0.4, when: (S) => S.q('wind') >= 0, talk: (S) => (S.q('wind') === 2 ? 'auro1' : 'auro0') },
      { id: 'den', name: 'Дэн', look: 'den', x: 17.6, z: 30, f: -0.6, talk: (S) => (S.q('goat') === -1 && home(S, 'yuki') ? 'denYuki' : S.by('goat', 'den0', ['den1', 'den2'], 'den3')) },
      { id: 'yuki', name: 'Юки', look: 'yuki', x: 19, z: 28.8, f: -1, when: (S) => home(S, 'yuki'), talk: () => 'yukiHome' },
      { id: 'goat', name: 'Госпожа Облако', look: 'goat', x: -15.4, z: 24, f: 1.6, shy: [16, 30], r: 0.5, when: (S) => S.q('goat') !== 1 && S.q('goat') !== -1, talk: () => 'goat0' },
      { id: 'goat', name: 'Госпожа Облако', look: 'goat', x: 15.2, z: 30.6, f: 0.8, r: 0.5, when: (S) => S.q('goat') === 1 || S.q('goat') === -1, talk: () => 'goat1' },
    ],
    camps: { low: { x: -11, z: 30, foes: ['swordsman', 'archer', 'swordsman'] }, mid: { x: 10, z: 1.4, foes: ['assassin', 'assassin'] }, high: { x: -9, z: -13, foes: ['archer', 'archer'] }, top: { x: -10, z: -28, foes: ['ronin', 'archer', 'swordsman'] } },
    marks: [{ id: 'act2', x: 13, z: 7.4, label: 'поднять листок пьесы', look: 'page', page: 'act2' }],
    enter: (S) => { if (S.q('wind') === 0) S.to('wind', 1); },
  },
  snow: {
    name: 'Деревня Долгой Ночи', sub: 'здесь держатся голосами', map: [0, 0], half: [36, 31], ground: 12, tint: [0.86, 0.94, 1.1, 0.42],
    grass: [0.66, 0.74, 0.86], bloom: [0.9, 0.96, 1], trail: [0.5, 0.5, 0.6], air: [0.95, 0.98, 1], airLit: [1, 0.96, 0.86], lantern: [6, -2.4],
    exits: [{ to: 'pass', side: 's', at: 0, w: 3.6 }],
    land: {
      paths: [[[0, 33, 0, 14, 0, 4], 2.4], [[0, 4, -13, 2, -20, -8, -28, -19], 1.7], [[0, 4, 13, 2, 22, -8, 28, -19], 1.7], [[0, 4, -1, -12, 0, -24], 1.9], [[0, 12, 14, 14, 27, 21], 1.7]], round: [[0, 4, 7], [0, -24, 4.6]],
      ponds: [[-22, 18, 9, 6]], bloom: [[-30, 4, 8], [30, 4, 8], [-12, -22, 7], [14, -24, 7], [12, 26, 7], [-8, 24, 5]],
    },
    props: [
      ['pyre', -4.4, 5.4], ['lodge', -14, -4.6, 7, 6], ['lodge', 14.6, -5, 7, 6], ['lodge', -8, 16, 7, 6], ['lodge', 10.6, 8.4, 7, 5], ['lodge', -26, -9, 7, 6], ['lodge', 27, 9.6, 7, 6],
      ['menhir', -5, -26, 1.1], ['menhir', 5, -26, 1.1], ['menhir', -3.6, -29, 1.2], ['menhir', 3.6, -29, 1.2], ['menhir', 0, -30, 1.3], ['menhir', -6, -22.4, 1], ['menhir', 6, -22.4, 1],
      ['drift', -20, 4, 2], ['drift', 20, 1, 2], ['drift', -10, -14, 1.8], ['drift', 9, -15, 2], ['drift', 30, -9, 2.4], ['drift', -33, 0, 2.2], ['drift', 8, 21, 1.8], ['drift', 20, 15, 1.7], ['drift', -31, 24, 2], ['drift', -20, -25, 2.2], ['drift', 20, -26, 2.2],
      ['pine', -33, -26], ['pine', -14, -27], ['pine', 13, -28], ['pine', 33, -27], ['pine', 33, 2], ['pine', -34, 9], ['pine', 21, 27], ['pine', -12, 28], ['pine', 7, 28], ['pine', 33, 28], ['pine', -19, -16], ['pine', 18, -17], ['dead', -30, 13], ['crag', -34, -14, 3.4], ['crag', 35, -17, 3],
      ['sled', -9.4, 10.4, 0.6], ['sled', 21, 6, 2.2], ['hay', 18.8, -9.6], ['stump', 3.6, 9], ['stump', -7.6, 9], ['stump', -9, 4.4], ['lamp', 3, 12], ['lamp', -3, 20], ['lamp', -9.4, -0.6], ['lamp', 10, 1], ['lamp', 3, -10], ['lamp', -3, -17], ['lamp', 22, -4.6], ['lamp', 20.4, 19.8],
    ],
    folk: [
      { id: 'una', name: 'Уна', look: 'una', x: -2, z: 7.6, f: 1.2, talk: (S) => (S.q('knots') === 0 ? (S.f.una ? 'una1' : 'una0') : S.q('knots') === 1 ? 'una2' : S.q('knots') === 2 ? 'una3' : 'una4') },
      { id: 'maren', name: 'Марен', look: 'maren', x: -7.8, z: 6.6, f: 1.4, talk: (S) => S.by('embers', 'maren0', ['maren1', 'maren2'], 'maren3') },
      { id: 'eila', name: 'Эйла', look: 'eila', x: 9.4, z: 3.4, f: -0.9, talk: (S) => (S.lit('snow') ? 'eila2' : S.f.eila ? 'eila1' : 'eila0') },
      { id: 'ole', name: 'Оле', look: 'ole', x: 3, z: 6.4, f: -0.6, walk: [[3, 6.4], [1, 12], [-1, 16], [2, 9]], fast: true, talk: (S) => (S.has('mitten') ? 'oleMitten' : home(S, 'torvin') ? 'ole1' : 'ole0') },
      { id: 'torvin', name: 'Торвин', look: 'torvin', x: 4.6, z: 10.4, f: -0.8, when: (S) => home(S, 'torvin'), talk: () => 'torvinHome' },
      { id: 'aurora', name: 'Аврора', look: 'aurora', x: 3.8, z: 1.6, f: -0.7, when: (S) => S.q('knots') >= 0, talk: (S) => (S.q('knots') === 2 ? 'auroAsk' : S.q('knots') === 3 ? 'auroGo' : 'auroS') },
      { id: 'siver', name: 'Сивер', look: 'siver', x: 0, z: -26.4, f: 0, job: 'sit', when: (S) => !S.f.siver, talk: (S) => (S.q('knots') === 3 && S.campOf('circle') === 2 ? 'siver1' : 'siver0') },
      { id: 'siver', name: 'Сивер', look: 'siver2', x: -4.6, z: 9.2, f: 3, when: (S) => S.f.siver, talk: () => 'siver5' },
    ],
    camps: {
      circle: { x: 0, z: -20, foes: ['ronin', 'assassin', 'assassin', 'archer'], once: true, k: 1.1, when: (S) => S.q('knots') === 3 },
      west: { x: -24, z: -16.4, foes: ['swordsman', 'archer', 'assassin'] }, east: { x: 24, z: -15, foes: ['swordsman', 'swordsman', 'archer'] }, south: { x: 20, z: 25, foes: ['assassin', 'ronin'] },
    },
    marks: [
      { id: 'post0', x: -17.8, z: 0, label: 'прочесть столб', look: 'post', talk: 'post0', clue: true }, { id: 'post1', x: 18.4, z: -0.6, label: 'прочесть столб', look: 'post', talk: 'post1', clue: true }, { id: 'post2', x: -12.6, z: 20.6, label: 'прочесть столб', look: 'post', talk: 'post2', clue: true },
      { id: 'post3', x: 6, z: 12.8, label: 'прочесть столб', look: 'post', talk: 'post3', clue: true }, { id: 'post4', x: -21.4, z: -4.8, label: 'прочесть столб', look: 'post', talk: 'post4', clue: true }, { id: 'post5', x: 22.8, z: 12.6, label: 'прочесть столб', look: 'post', talk: 'post5', clue: true },
      { id: 'ropes', x: 0, z: -26.4, label: '', look: 'ropes', r: -1, when: (S) => !S.f.siver },
      { id: 'coal', x: -5.6, z: 7.6, label: 'взять уголь', look: 'coal', ember: 13, when: (S) => S.q('embers') === 0 },
      { id: 'fire0', x: -29, z: -22, label: 'разжечь очаг', look: 'hearthstone', hearth: 0, when: (S) => S.q('embers') !== undefined }, { id: 'fire1', x: 29, z: -22, label: 'разжечь очаг', look: 'hearthstone', hearth: 1, when: (S) => S.q('embers') !== undefined }, { id: 'fire2', x: 30, z: 23, label: 'разжечь очаг', look: 'hearthstone', hearth: 2, when: (S) => S.q('embers') !== undefined },
      { id: 'act3', x: -31, z: 18.6, label: 'поднять листок пьесы', look: 'page', page: 'act3' },
    ],
    enter: (S) => { if (S.q('wind') >= 0) S.end('wind', ['guard']); S.begin('knots'); },
  },
  theatre: {
    name: 'Квартал Тысячи Масок', sub: 'представление не кончается', map: [0, 3], half: [35, 35], ground: 13, tint: [1.0, 0.62, 0.56, 0.44],
    grass: [0.44, 0.38, 0.44], bloom: [1, 0.4, 0.5], trail: [0.6, 0.48, 0.46], air: [0.9, 0.55, 0.5], airLit: [1, 0.74, 0.44], lantern: [0, 21], shut: (S) => (S.f.ito ? null : 'stageDark'),
    exits: [{ to: 'harbor', side: 'e', at: 26, w: 3.4 }, { to: 'estate', side: 'n', at: -27, w: 3.2, lock: (S) => (S.f.part2 ? null : 'stageBack') }],
    land: {
      paths: [[[37, 26, 14, 26, 0, 25, -14, 26, -27, 24, -28, 4, -27, -37], 2.4], [[0, 25, 0, 0, 0, -8], 2.6], [[14, 26, 24, 14, 27, -4, 26, -18], 1.7]], round: [[0, 22, 6], [0, -15, 12.6]], bloom: [[-18, -26, 4], [18, -26, 4], [-31, 31, 4]],
    },
    props: [
      ['stage', 0, -30.4, 24], ['screen', -15, -14, 12, 1], ['screen', 15, -14, 12, 1], ['drum', -9.4, -26], ['drum', 9.4, -26],
      ...[3, 6, 9].flatMap((z, r) => [-11.5, -9, -6.5, 6.5, 9, 11.5].map((x, i) => ['viewer', x + (r % 2) * 0.5, z, r * 6 + i])), ['viewer', -4.2, 6, 21], ['viewer', 4.2, 9, 22], ['viewer', 6.5, 12, 23], ['viewer', 9, 12, 24],
      ['house', 12, 18.4, 8, 5], ['house', -13, 17.6, 8, 6], ['house', 24, 31.6, 8, 5], ['house', 7, 32, 7, 5], ['house', -10, 32.4, 8, 5], ['house', -21, 12, 6, 6], ['house', 20, 6, 5, 6], ['store', -21, -2, 6, 7], ['store', 20.4, -8, 6, 7],
      ['wall', -23.6, -20, 20, 1], ['wall', 22.6, -24, 15, 1], ['stall', 21, 21.6], ['stall', -8, 22.4], ['poster', 5, 15.4], ['poster', -5, 15.4], ['poster', 18, 27.6], ['crate', 30, 16, 2], ['crate', -32, 12, 3], ['crate', 31, -20, 3], ['jars', -31.4, -8], ['jars', 30.8, 2],
      ['garland', 14, 23.4, 9, 0], ['garland', -14, 23.4, 9, 0], ['garland', 0, 14, 9, 0], ['banner', 4.6, 27.6], ['banner', -5.6, 27.6], ['cherry', -33, 20], ['maple', 33, 9], ['maple', -33, -18], ['cherry', 32, -30], ['bamboo', -32, -31], ['bamboo', 32, 32], ['pine', -33, 2],
      ['lamp', 8.4, 23], ['lamp', -8, 28.4], ['lamp', 26, 23], ['lamp', -23.6, 21], ['lamp', 3.2, 16.6], ['lamp', -3.2, 16.6], ['lamp', 23.4, 0], ['lamp', -25, -10], ['lamp', -30.4, -26],
    ],
    threads: [[28, 22.6, 28, 29.4], [19, 23, 19, 29], [-4.4, 13.2, 4.4, 13.2], [-18, 21.6, -18, 29], [-31.4, 15.6, -24.4, 15.6], [-31.4, -5.4, -24.6, -5.4], [23, 10.6, 30, 10.6], [23.6, -12.6, 30, -12.6]],
    folk: [
      { id: 'prom', name: 'Суфлёр', look: 'prom', x: 13.6, z: -0.6, f: -1.2, talk: (S) => (S.q('whose') === undefined ? 'prom0' : S.q('script') === 1 ? 'promScript' : S.q('whose') === 1 ? 'prom2' : S.q('whose') === 0 ? 'prom1' : S.f.ito === 'alive' ? 'promLive' : S.f.ito ? 'promDead' : 'prom3') },
      { id: 'zen', name: 'Дзэн', look: 'zen', x: 11, z: 22.6, f: 0.2, talk: (S) => S.by('masks', 'zen0', ['zen1', 'zen2'], 'zen3') },
      ...[['kadzu', 'Кадзу', -3.8, 9], ['yuki', 'Юки', 3.8, 6], ['torvin', 'Торвин', -3.8, 3]].flatMap(([id, name, x, z]) => [
        { id, name: 'зритель', look: id, x, z, f: Math.PI, job: 'sit', when: (S) => !S.f['home_' + id], talk: () => id + '0' }, { id, name, look: id, x, z, f: Math.PI, job: 'sit', when: (S) => S.f['home_' + id] && !home(S, id), talk: () => id + '1' }]),
      { id: 'old', name: 'Старик', look: 'old', x: -9, z: 12.4, f: Math.PI, job: 'sit', when: (S) => S.f.part1 && !S.f.ito, talk: (S) => (S.heard('oldT0') ? 'oldT1' : 'oldT0') },
      { id: 'old', name: 'Старик', look: 'old', x: -6.4, z: 12.6, f: 0.8, job: 'sweep', when: (S) => S.f.ito && !S.f.knot, talk: (S) => (S.q('curtain') === 4 ? 'oldT2' : 'oldT1') },
      { id: 'ito', name: 'Ито', look: 'ito', x: 0, z: 0.4, f: 0, when: (S) => S.f.ito === 'alive', talk: (S) => (S.f.ending ? 'itoEnd' : 'ito1') },
    ],
    camps: {
      ito: { x: 0, z: -19, foes: ['ito'], once: true, arena: [0, -15, 13], line: -3.4, streets: true, k: 0.94, intro: () => 'itoIn', outro: 'itoOut' }, alarm: { x: 0, z: 18, foes: ['assassin', 'assassin'], when: () => false },
      gate: { x: 18.4, z: 26, foes: ['swordsman', 'swordsman', 'archer'] }, west: { x: -28, z: 8, foes: ['ronin', 'assassin'] }, east: { x: 27, z: -2, foes: ['ronin', 'archer', 'assassin'] },
    },
    marks: [
      { id: 'sun', x: 0, z: -26, label: '', look: 'sun', r: -1, when: (S) => !S.f.ito },
      { id: 'mask0', x: -31, z: 27.6, label: 'поднять маску', look: 'mask', item: 'mask', face: 0, when: (S) => S.q('masks') !== undefined }, { id: 'mask1', x: 28, z: -24, label: 'поднять маску', look: 'mask', item: 'mask', face: 1, when: (S) => S.q('masks') !== undefined }, { id: 'mask2', x: -30, z: -12, label: 'поднять маску', look: 'mask', item: 'mask', face: 2, when: (S) => S.q('masks') !== undefined },
      { id: 'act4', x: 28.6, z: -16.4, label: 'поднять листок пьесы', look: 'page', page: 'act4' },
    ],
    enter: (S) => { if (S.q('curtain') === 0) { S.to('curtain', 1); S.say('stageIn'); } if (!S.lit('theatre')) S.rest(29, 26); },
  },
};
