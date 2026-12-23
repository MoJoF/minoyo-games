// Песни мест: у каждого места своя мелодия, двух одинаковых нет — за этим следит тест.
// Здесь записаны только мелодия и характер. Гул, бас и перебор под ней подбираются сами: harmony ищет созвучие, которое не режет слух.
// a и b — две строки песни по четыре такта; запись та же, что в music.js: такт — 16 долей, цифра — ступень лада.
// У песни два вида. В темноте лад печальный и песня не складывается: dark — как именно она ломается. У фонаря лад светлый, light — как её поют целиком.
//   halt — обрывается на полуслове, stuck — заедает, echo — отвечает только эхо, round — ходит по кругу до колокола, slow — тянется так, что едва узнать
//   walk — идёт перебором, song — её сразу поёт флейта, dance — с барабаном, calm — тихо, с отзвуком наверху
// lead — кто ведёт, step — рисунок перебора, у каждого места свой (a, b, c — ноты созвучия снизу вверх), beat — барабаны у фонаря, toll — что изредка бьёт в темноте, bpm — [в темноте, у фонаря]
export const SONGS = {
  // Заставка: ночь ещё не началась. Песню слышно целиком, но лад печальный
  menu: { root: 47, pair: 'in', bpm: [56, 56], dark: 'walk', light: 'walk', lead: 'koto', step: 'a..c....b..c....', a: ['5.......7.8.7...', '5...3...2.......', '3.......5.3.2...', '3...2...0.......'], b: ['8.......a...8...', '7...8...5.......', '6...7.5.3...2...', '0.......3.......'] },
  // Серебряная равнина: широкий шаг и долгие ноты, как дорога через поле
  plain: { root: 53, pair: 'in', bpm: [58, 84], dark: 'halt', light: 'walk', lead: 'koto', step: 'a...c.b.a...c.b.', a: ['5.....3.5.7.....', '8...7.5.3.......', '4.....3.5.3.....', '2...0...........'], b: ['7.....8.a.8.....', '7...5.3.5.......', '6.....5.3.2.....', '2...3.0.........'] },
  // Болото Каппы: вода качает лодку. В темноте здесь только туман — тема mist
  swamp: { root: 50, pair: 'in', bpm: [50, 62], dark: 'slow', light: 'calm', lead: 'koto', step: 'a..b..c.a..b..c.', a: ['3..5..3.2.......', '3..2..0.1.......', '3..5..7.8...5...', '3..2..3.........'], b: ['8..7..5.7.......', '6..5..3.2.......', '4..5..7.5...3...', '1..2..0.........'] },
  // Сады Глициний: лепестки осыпаются сверху вниз
  garden: { root: 51, pair: 'hira', bpm: [60, 80], dark: 'echo', light: 'song', lead: 'koto', step: 'c.b.a...c.b.a...', a: ['9..8..7.6..5....', '7..6..5.4.......', '5..6..7.9..7....', '6.......5.......'], b: ['a..9..7.a.......', '8..6..7.5.......', '6..5..4.5..7....', '5...............'] },
  // Туманная низина: три удара колокола, на них и держится мелодия
  hollow: { root: 48, pair: 'iwato', bpm: [52, 66], dark: 'halt', light: 'calm', lead: 'biwa', step: 'c.......b...a...', toll: 'B', a: ['5...5...5.......', '7...5...3.......', '3...3...5.3.....', '2...0...........'], b: ['8...8...7.......', '5...7...5.3.....', '2...3...5...2...', '0...............'] },
  // Храм закрытых ворот: распев, почти на одной ноте
  temple: { root: 45, pair: 'in', bpm: [54, 64], dark: 'slow', light: 'walk', lead: 'biwa', step: 'a.......c.......', toll: 'B', a: ['0...0.1.2...1...', '0...2...3.......', '5...3.2.1...2...', '0...............'], b: ['3...3.4.5...4...', '3...5...6.......', '5...3.2.1...0...', '0...............'] },
  // Гавань Старых Имён: матросская, на раскачку
  harbor: { root: 50, pair: 'in', bpm: [64, 94], dark: 'halt', light: 'dance', lead: 'shami', step: 'a..c..b..c..b...', beat: ['o.....t.o.....t.'], a: ['0..3..5..3..5...', '6..5..3..2......', '0..3..5..7..5...', '3..2..0.........'], b: ['7..7..8..7..5...', '6..5..3..5......', '7..8..a..8..7...', '5..3..5.........'] },
  // Перевал Дыхания: прыжки вверх, как с камня на камень
  pass: { root: 52, pair: 'iwato', bpm: [50, 74], dark: 'echo', light: 'song', lead: 'koto', step: '..b...c...b...c.', a: ['0...5...7.......', '6...5...3.5.....', '0...5...8.......', '7...6...5.......'], b: ['a...8...7.5.....', '3...5...6.......', '8...7...5.3.....', '5...............'] },
  // Деревня Долгой Ночи: колыбельная у очага
  snow: { root: 55, pair: 'hira', bpm: [54, 70], dark: 'slow', light: 'calm', lead: 'koto', step: 'a.....b.c.....b.', a: ['2...3.2.0...2...', '3...5.3.2.......', '4...5.4.3...2...', '1...2...0.......'], b: ['5...6.5.3...5...', '7...6.5.3.......', '4...5.4.2...3...', '1...0...........'] },
  // Замковый город: вечер там один и тот же, вот и строка кусает себя за хвост
  town: { root: 48, pair: 'hira', bpm: [70, 98], dark: 'round', light: 'dance', lead: 'shami', step: '..b.c.b...c.b.c.', toll: 'B', beat: ['o...t...o..ot...', 'o...t...o...t.t.'], a: ['0.2.3.2.5.3.2.3.', '0.2.3.2.6.5.3...', '1.2.4.2.5.4.2.4.', '3.2.1.2.0.......'], b: ['5.7.8.7.5...3...', '6.5.3.5.2.......', '4.5.7.5.4...2...', '3.1.2...0.......'] },
  // Чёрный замок: на цыпочках, мимо сильной доли
  castle: { root: 44, pair: 'iwato', bpm: [60, 78], dark: 'halt', light: 'walk', lead: 'biwa', step: '....b.......c.b.', toll: 'k', a: ['..0...3...2.....', '..0...3...6.....', '..7...5...3.2...', '..1...0.........'], b: ['..5...7...6.....', '..5...3...5.....', '..8...6...7.5...', '..2...3...0.....'] },
  // Дальние покои: музыкальная шкатулка у детской постели
  rooms: { root: 54, pair: 'in', bpm: [56, 70], dark: 'stuck', light: 'calm', lead: 'koto', step: 'c..b..a..b..c...', a: ['7.5.3.5.7.......', '8.6.5.7.........', '6.5.2.5.6.......', '5.3.2.3.........'], b: ['a.8.7.8.a.......', '8.7.5.2.........', '6.7.8.7.5.......', '3.2.0...........'] },
  // Горячие источники: булькает и подпрыгивает
  springs: { root: 52, pair: 'in', bpm: [62, 90], dark: 'echo', light: 'dance', lead: 'koto', step: 'a.a.c...b.b.c...', beat: ['t...k.t.t...k...'], a: ['3.3...5.5...7...', '6.5.3...5.......', '2.2...3.3...5...', '3.2.0...2.......'], b: ['7.7...8.8...a...', '9.8.7...8.......', '6.6...5.5...3...', '5.3.2...0.......'] },
  // Поле тысячи мечей: поминальный марш
  swords: { root: 43, pair: 'in', bpm: [52, 62], dark: 'halt', light: 'song', lead: 'biwa', step: 'a.....b.a.......', toll: 'd', beat: ['o.......o.......'], a: ['0.....0.3.......', '4.....3.1.......', '0.....0.5...4...', '3...............'], b: ['5.....5.7.......', '8.....7.5.......', '4.....3.1...3...', '0...............'] },
  // Сухая мельница: колесо, которое крутится без остановки
  mill: { root: 50, pair: 'hira', bpm: [58, 88], dark: 'round', light: 'walk', lead: 'koto', step: 'a.b.c.a.b.c.a.b.', toll: 'k', a: ['0.3.1.3.2.3.1.3.', '0.3.1.3.5...3...', '1.4.2.4.3.4.2.4.', '3.4.1...0.......'], b: ['5.3.6.3.7.3.6.3.', '5.3.4.3.2...3...', '4.2.5.2.6.5.4.2.', '4.2.1...0.......'] },
  // Дом белых ширм: свадебная, медленная и торжественная
  bride: { root: 47, pair: 'hira', bpm: [54, 72], dark: 'slow', light: 'song', lead: 'koto', step: 'a...c...b.......', beat: ['o...............'], a: ['5.....6.7...9...', '7.....6.5.......', '4.....5.6...7...', '5...4.5.........'], b: ['9.....a.b...9...', '7.....8.6.......', '4...5...7...6...', '5...............'] },
  // Ивовый перекрёсток: вздох за вздохом, ветки клонятся вниз
  cross: { root: 46, pair: 'iwato', bpm: [50, 68], dark: 'echo', light: 'walk', lead: 'koto', step: 'c...b.....a.b...', toll: 'B', a: ['7...5...6...3...', '5...3...2.......', '6...3...5...2...', '3...1...0.......'], b: ['8...6...7...5...', '6...5...3.......', '4...7...6...3...', '2...1...0.......'] },
  // Чайные холмы: одна сестра начинает, другая отвечает
  tea: { root: 55, pair: 'hira', bpm: [70, 86], dark: 'stuck', light: 'dance', lead: 'shami', step: '..c.b.....c.b...', beat: ['k.......k...k...'], a: ['5.6.7...........', '........7.6.5...', '4.5.6...7.......', '........6.5.4.5.'], b: ['7.9.7.6.........', '........6.7.6.5.', '4.6.5.4.........', '........2.4.5...'] },
  // Соляное зеркало: каждый такт читается одинаково в обе стороны
  salt: { root: 48, pair: 'in', bpm: [74, 68], dark: 'stuck', light: 'walk', lead: 'koto', step: 'a.....c.....b...', a: ['0.3.5.8.5.3.0...', '2.3.6.7.6.3.2...', '3.5.7.a.7.5.3...', '2.3.5.6.5.3.2...'], b: ['8.7.5.3.5.7.8...', '7.6.3.2.3.6.7...', '5.3.2.0.2.3.5...', '3.2.0...0.2.3...'] },
  // Дворец Полудня: придворный танец, который никак не кончится
  palace: { root: 53, pair: 'hira', bpm: [66, 78], dark: 'stuck', light: 'calm', lead: 'biwa', step: 'a.c.b.c...c.b.c.', a: ['5...7.6.5...3...', '4...5.6.4.......', '3...5.4.3...1...', '2...3.4.2.......'], b: ['7...9.8.7...5...', '6...7.8.6.......', '5...7.6.5...3...', '4...2...0.......'] },
  // Мыс Последнего Света: широко, как море
  cape: { root: 45, pair: 'in', bpm: [56, 66], dark: 'slow', light: 'song', lead: 'koto', step: 'a..b..c...b.....', a: ['0.......5...7...', '6...5...3...5...', '2.......7...8...', '7...6...5.......'], b: ['a.......8...7...', '5...7...8.......', '7.......5...3...', '2...3...0.......'] },
  // Кедровый склон: вприпрыжку по снегу, с бубенцами
  slope: { root: 52, pair: 'hira', bpm: [58, 96], dark: 'echo', light: 'dance', lead: 'koto', step: 'a.bc..a.bc..a.b.', beat: ['k.k.k.k.k.k.k.k.'], a: ['5.3.5.6.5...3...', '2.3.5.4.2.......', '4.2.4.5.7...5...', '4.2.1.2.0.......'], b: ['7.5.7.8.7...5...', '6.5.3.2.3.......', '5.3.5.6.5...2...', '3.2.1.3.0.......'] },
  // Лестница колокола: ступенька за ступенькой
  stairs: { root: 45, pair: 'in', bpm: [50, 72], dark: 'halt', light: 'song', lead: 'koto', step: 'a.b.c...a.b.c...', toll: 'B', a: ['0.1.2.3.........', '1.2.3.4.5.......', '2.3.4.5.6.......', '7...6...5.......'], b: ['3.4.5.6.........', '4.5.6.7.8.......', '9.8.7.6.5.......', '3...1...0.......'] },
  // Перевал Первого Солнца: поднимается, как солнце
  peak: { root: 48, pair: 'in', bpm: [52, 76], dark: 'slow', light: 'walk', lead: 'koto', step: 'a.b.a.c.a.b.a.c.', a: ['0.....2.3...5...', '7.......5.......', '3.....5.7...8...', 'a...............'], b: ['a.....8.7...5...', '8.......7.......', '5.....3.2...3...', '0...............'] },
  // Лагерь Гомбэя: разбойничья, на одной струне. Шайки нет — и в ней слышно, что они просто шли на праздник
  den: { root: 50, pair: 'hira', bpm: [90, 74], dark: 'round', light: 'walk', lead: 'shami', step: 'a...b.c.b...a...', toll: 't', a: ['0.0.3.0.5.0.3...', '0.0.2.0.1.......', '0.0.3.0.6.0.5...', '4.3.4.1.0.......'], b: ['5.5.8.5.7.5.6...', '5.5.3.5.2.......', '4.4.6.4.5.4.2...', '3.1.2.1.0.......'] },
};
const LIGHT = { in: 'yo', hira: 'yona', iwato: 'yo' }, NONE = '................', NOTE = '0123456789abcdefghijklmnopqrstuvwxyz';
const sing = (line) => { let on = false, n = 0; return [...line].map((c) => { if (c !== '.') { on = true; n = 0; return c; } n++; return on && n < 10 ? '-' : '.'; }).join(''); };   // флейта тянет ноту до следующей
const cut = (line, n) => line.slice(0, n) + NONE.slice(n), late = (line) => NONE.slice(8) + line.slice(0, 8);
const wide = (line) => [0, 8].map((k) => [...line.slice(k, k + 8)].map((c) => c + '.').join(''));   // один такт на два: вдвое медленнее

/** Созвучие под такт: ступени, которые есть в мелодии, и ни одного удара на полтона с её заметными нотами. home — такт, где песня дома. */
export function harmony(line, M, sizes, home) {
  const at = (d) => M[d % 5] + 12 * Math.floor(d / 5), notes = []; for (let i = 0; i < 16; i++) if (line[i] !== '.') { let n = 1; while (i + n < 16 && line[i + n] === '.') n++; notes.push([at(NOTE.indexOf(line[i])), Math.min(n, 6) * (i % 4 ? 0.6 : 1)]); }
  const rub = (x, y) => { const k = (((x - y) % 12) + 12) % 12; return k === 1 || k === 11 ? 3 : k === 6 ? 1.6 : 0; }; let best = null, top = -1e9;
  for (const c of sizes) { const tones = [...c].map((d) => at(+d)); let s = home && c[0] === '0' ? 5 : 0; for (const x of tones) for (const y of tones) if (x < y) s -= rub(x, y) * 8; for (const [m, w] of notes) for (const t of tones) s += ((m - t) % 12 === 0 ? 0.8 : -rub(m, t)) * w; if (s > top) { top = s; best = c; } } return best;
}
const TWO = ['03', '02', '24', '13', '14', '05', '25', '35'], THREE = ['035', '024', '135', '245', '124', '023', '013', '134'];
const chords = (list, M, sizes) => list.map((l, i) => harmony(l, M, sizes, i === 0 || i === list.length - 1)), bass = (pads, every = 0) => pads.map((p) => (every ? p[0] + '.......' + p[1] + '.......' : p[0] + NONE.slice(1)));
const spread = (pads, step) => pads.map((p) => [...step].map((c) => (c === '.' ? c : p[c.charCodeAt(0) - 97])).join(''));

function sad(S, M) {
  const { a, b } = S, pad = chords(a, M, TWO), padB = chords(b, M, TWO), low = bass(pad), bell = S.toll ? { bell: [NONE, NONE, S.toll + NONE.slice(1), NONE] } : {}, hush = [pad[0], pad[0], pad[3], pad[0]];
  return {
    halt: () => [{ lead: [a[0], cut(a[1], 8), a[2], NONE], pad, low }, { high: [NONE, late(a[0]), NONE, NONE], low: [low[0], NONE, NONE, low[0]], pad: hush, ...bell }, { flute: [sing(a[0]), sing(a[1]), NONE, NONE], lead: [NONE, NONE, a[2], cut(a[3], 6)], pad, low }, { lead: [b[0], NONE, cut(b[0], 8), NONE], pad: [padB[0], padB[0], padB[0], pad[0]], ...bell }],
    stuck: () => [{ lead: [a[0], a[1], a[2], a[2]], pad: [pad[0], pad[1], pad[2], pad[2]] }, { lead: [a[0], a[1], a[2], a[2]], flute: [sing(b[0]), NONE, sing(b[2]), NONE], pad: chords([a[0] , a[1], a[2], a[2]], M, TWO), low: [low[0], low[1], low[2], NONE] }, { high: [cut(a[2], 8), cut(a[2], 8), cut(a[2], 6), NONE], pad: [pad[2], pad[2], pad[2], pad[0]], ...bell }],
    echo: () => [{ lead: [a[0], NONE, a[1], NONE], high: [NONE, a[0], NONE, cut(a[1], 8)], pad: [pad[0], pad[0], pad[1], pad[1]], low: [low[0], NONE, low[1], NONE] }, { flute: [sing(a[2]), NONE, sing(a[3]), NONE], high: [NONE, cut(a[2], 8), NONE, NONE], pad: [pad[2], pad[2], pad[3], pad[3]], ...bell }, { lead: [cut(b[0], 8), NONE, NONE, NONE], high: [NONE, cut(b[0], 8), NONE, cut(b[0], 4)], pad: [padB[0], padB[0], padB[0], pad[0]], low: [bass(padB)[0], NONE, NONE, low[0]] }],
    round: () => [{ high: a, pad, low }, { lead: a, high: [NONE, late(b[1]), NONE, NONE], pad, low: [low[0], NONE, low[2], NONE] }, { flute: a.map(sing), pad, low }, { high: [a[0], cut(a[1], 6), NONE, NONE], pad: hush, ...bell }],
    slow: () => { const two = [...wide(a[0]), ...wide(a[1])], last = [...wide(a[2]), NONE, NONE]; return [{ flute: two.map(sing), pad: chords(two, M, TWO), low: [low[0], NONE, low[1], NONE] }, { lead: [a[0], a[1], NONE, NONE], pad: [pad[0], pad[1], pad[1], pad[0]], ...bell }, { high: last, pad: [pad[2], pad[2], pad[2], pad[0]], low: [low[2], NONE, NONE, low[0]] }, { lead: [NONE, a[2], cut(b[0], 8), NONE], pad: [pad[2], pad[2], padB[0], pad[0]], low: [low[2], NONE, NONE, low[0]] }]; },
  };
}
function warm(S, M) {
  const { a, b, step } = S, pa = chords(a, M, THREE), pb = chords(b, M, THREE), arpA = spread(pa, step), arpB = spread(pb, step), la = bass(pa, 1), lb = bass(pb, 1), beat = S.beat ? { beat: S.beat } : {}, A = { pad: pa, arp: arpA, low: la }, B = { pad: pb, arp: arpB, low: lb };
  return {
    walk: () => [{ lead: a, pad: pa, arp: arpA }, { flute: a.map(sing), ...A, ...beat }, { lead: b, ...B, ...beat }, { flute: b.map(sing), high: [NONE, late(b[0]), NONE, late(b[2])], ...B }, { lead: a, high: a, pad: pa, low: la }],
    song: () => [{ flute: a.map(sing), pad: pa, arp: arpA }, { lead: a, ...A, ...beat }, { flute: b.map(sing), ...B, ...beat }, { lead: b, flute: [...a.slice(0, 2), ...b.slice(2)].map((l, i) => (i % 2 ? NONE : sing(cut(l, 8)))), pad: pb, low: lb, ...beat }],
    dance: () => [{ lead: a, arp: arpA, pad: pa, ...beat }, { lead: a, flute: b.map(sing), low: la, pad: pa, ...beat }, { high: b, ...B, ...beat }, { flute: a.map(sing), ...A, ...beat }, { lead: b, high: [NONE, b[1], NONE, b[3]], pad: pb, low: lb }],
    calm: () => [{ lead: a, high: [NONE, late(a[0]), NONE, late(a[2])], pad: pa, low: bass(pa) }, { flute: a.map(sing), ...A }, { lead: b, high: [NONE, late(b[0]), NONE, late(b[2])], pad: pb, low: bass(pb) }, { flute: b.map(sing), ...B, ...beat }],
  };
}
const shape = (S, M, name) => ({ ...sad(S, M), ...warm(S, M) })[name]();
const LOUD = { koto: 0.5, shami: 0.46, biwa: 0.56 }, LOUDER = { halt: 1.2, song: 0.93 };   // чем реже ноты, тем тише кажется песня
/** Все песни мест в виде тем для music.js: место + «0» — в темноте, место + «1» — у фонаря. */
export function songsOf(MODES) {
  const out = {}; for (const [id, S] of Object.entries(SONGS)) {
    const { root, pair, bpm, lead } = S, parts = (name, x, k = LOUDER[name] || 1) => ({ lead: [lead, 0, LOUD[lead] * k], high: ['koto', 12, 0.3 * k], low: ['biwa', root < 47 ? 0 : -12, 0.3 * k], flute: ['flute', 12, 0.21 * k], bell: ['drum', 0, 0.16 * k], beat: ['drum', 0, 0.12 * k], arp: ['koto', lead === 'koto' ? (root > 51 ? -12 : 0) : 12, 0.24 * k], pad: ['pad', root < 47 ? 12 : 0, x * k] });
    out[id + 0] = { bpm: bpm[0], root, mode: pair, parts: parts(S.dark, 0.052), form: shape(S, MODES[pair], S.dark) }; out[id + 1] = { bpm: bpm[1], root, mode: LIGHT[pair], parts: parts(S.light, 0.044), form: shape(S, MODES[LIGHT[pair]], S.light) };
  }
  return out;
}
