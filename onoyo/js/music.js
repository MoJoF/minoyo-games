// Музыка: темы записаны нотами по тактам, играет их планировщик. В покое — кото и флейта, в бою — барабаны и сямисэн.
// Такт — 16 долей. Буква — ступень лада (0…9, a…z), «-» — тянется, «.» — тишина. Для барабанов буквы — виды ударов.
export const MODES = { yo: [0, 2, 5, 7, 9], in: [0, 1, 5, 7, 8], iwato: [0, 1, 5, 6, 10], hira: [0, 2, 3, 7, 8] };
const HITS = { D: ['don', 1], d: ['dun', 0.8], o: ['don', 0.5], t: ['ton', 0.55], T: ['ton', 1], k: ['ka', 0.5], K: ['ka', 1], c: ['kan', 0.7], C: ['cho', 0.9], B: ['bon', 1] };
const NOTE = '0123456789abcdefghijklmnopqrstuvwxyz';

// ---------------------------------------------------------------- темы
// part: [инструмент, октава от основного тона, громкость]; form — разделы по порядку: что звучит в каждом, такт за тактом
const FLOW = ['0...3.5.7...5.3.', '2...5.7.8...7.5.', '3...6.8.9.8.6.3.', '0...3.5.6.5.3...'], FLOW2 = ['0.3.5.7.8...7.5.', '2.4.5.7.9...7.5.', '3.5.6.8.a...9.8.', '7...5...3.......'];
const ROAD1 = ['3-------5---4-3-', '2-----------....', '3---4---5---6---', '5---------------'], ROAD2 = ['8-------7---6-5-', '6-------5-------', '3---5---4---1---', '0-----------....'];
const ASH = ['0.......5...3...', '1.......5...2...', '0...2...3...5.6.', '5.......3.......'], ASH2 = ['0...3...5...6...', '5...4...3.......', '2...4...3...1...', '0...............'];
const WAIL1 = ['3-------4-3-----', '2-------1-------', '0---1---2---4---', '3---------------'], WAIL2 = ['5-----------4---', '3-------4-------', '6---5-------4-3-', '3-----------....'];
const RIFF = ['0.00.0120.00.210', '0.00.0120.34.321', '0.00.0120.00.210', '5.55.4534.33.210'], RIFF2 = ['5.55.4565.55.654', '3.33.2343.33.210', '5.55.4567.76.654', '3.34.5432.21.010'];
const OATH = ['0000333300004444', '0000333355554444', '0000333300004444', '6666555533331111'], OATH2 = ['8888666655556666', '5555444433331111', '8888666688889999', '6666555544441111'];
export const PIECES = {
  road: { bpm: 74, root: 50, mode: 'yo', parts: { koto: ['koto', 0, 0.56], low: ['koto', -12, 0.3], flute: ['flute', 12, 0.24], pad: ['pad', 0, 0.05] },
    form: [{ koto: FLOW, pad: ['03', '25', '36', '03'] }, { koto: FLOW, flute: ROAD1, pad: ['03', '25', '36', '03'] }, { koto: FLOW2, low: ['0.......', '2.......', '3.......', '0.......'], pad: ['03', '24', '35', '03'] }, { koto: FLOW2, flute: ROAD2, pad: ['03', '24', '35', '03'] }, { koto: ['7...5...3.......', '................', '5...3...0.......', '................'], pad: ['05', '05', '03', '03'] }] },
  ash: { bpm: 60, root: 50, mode: 'in', parts: { koto: ['koto', 0, 0.58], low: ['biwa', -12, 0.32], flute: ['flute', 12, 0.25], pad: ['pad', 0, 0.05] },
    form: [{ koto: ASH, pad: ['03', '02', '03', '03'] }, { koto: ASH, flute: WAIL1, pad: ['03', '02', '24', '03'] }, { koto: ASH2, low: ['0...............', '................', '2...............', '0...............'], pad: ['03', '24', '12', '03'] }, { koto: ASH2, flute: WAIL2, pad: ['03', '24', '12', '03'] }, { low: ['0...............', '................', '0.......1.......', '0...............'], pad: ['03', '03', '01', '03'] }] },
  mist: { bpm: 52, root: 45, mode: 'iwato', parts: { biwa: ['biwa', 0, 0.6], koto: ['koto', 12, 0.34], flute: ['flute', 24, 0.17], pad: ['pad', 0, 0.055], bell: ['drum', 0, 0.22] },
    form: [{ biwa: ['0...............', '........1...0...', '0.......3.......', '............2.1.'], pad: ['03', '03', '02', '03'], bell: ['B...............', '................'] }, { biwa: ['0...............', '0.......4...3...', '1...............', '0...............'], koto: ['....5.......8...', '................', '......9...8.....', '................'], pad: ['03', '04', '01', '03'] }, { flute: ['3-----------2---', '3---------------', '................', '1-------0-------'], biwa: ['0...............', '................', '0...............', '1.......0.......'], pad: ['02', '03', '03', '01'], bell: ['................', '................', 'B...............', '................'] }] },
  mask: { bpm: 94, root: 50, mode: 'hira', parts: { shami: ['shami', 0, 0.62], koto: ['koto', 12, 0.36], flute: ['flute', 12, 0.2], wood: ['drum', 0, 0.2], pad: ['pad', 0, 0.045] },
    form: [{ shami: ['0.3.5.3.4.3.2...', '0.3.5.6.5.3.....', '2.3.5.3.2.0.1...', '0...3...0.......'], wood: ['K.......K...K...', 'K.......K.......'], pad: ['03', '03', '24', '03'] }, { shami: ['0.3.5.3.4.3.2...', '0.3.5.6.5.3.....', '2.3.5.3.2.0.1...', '0...3...0.......'], flute: ['5---7---6---5---', '3-----------....', '5---6---5---4-3-', '3-----------....'], wood: ['K...t.t.K...t...', 'K...t.t.K.K.t...'], pad: ['03', '03', '24', '03'] }, { koto: ['5...8...7...5...', '6...5...3.......', '4...5...3...2...', '0...............'], shami: ['0.......0.......', '3.......3.......', '2.......1.......', '0...............'], wood: ['....t.......t...', '....t.......t.k.'], pad: ['03', '35', '24', '03'] }] },
  // бой: барабаны не умолкают, сямисэн рубит короткими фразами, флейта вскрикивает над ними
  blade: { bpm: 136, root: 50, mode: 'in', fight: true, parts: { big: ['drum', 0, 0.36], high: ['drum', 0, 0.24], shami: ['shami', 0, 0.68], bass: ['biwa', -12, 0.34], flute: ['flute', 24, 0.15], pad: ['choir', -12, 0.07] },
    form: [{ big: ['D.....D...D.....', 'D.....D...D.d.d.'], high: ['....t.......t...', '....t.....t.t.tt'], bass: ['0..0..0.0..0..1.'] }, { big: ['D.....D...D.....', 'D.....D...D.d.d.', 'D.....D...D.....', 'D.D.D.D.d.d.dddd'], high: ['t.tkt.tkt.tkt.tk'], bass: ['0..0..0.0..0..1.', '0..0..0.0..0..1.', '0..0..0.0..0..1.', '3..3..2.2..1..1.'], shami: RIFF, pad: ['03', '03', '03', '24'] },
      { big: ['D..d..D...D..d..', 'D..d..D...D.d.d.', 'D..d..D...D..d..', 'D.D.dddDD.D.dddd'], high: ['t.tkt.tkt.tkt.tk', 'tttkt.tkttTkt.tk'], bass: ['0..0..0.0..0..1.', '3..3..3.2..1..1.'], shami: RIFF2, flute: ['5---6-5-4---3---', '4---5---3-------', '6---7-6-5---4---', '3-----------....'], pad: ['03', '24', '35', '12'] }, { big: ['D...D...D...D...', 'D...D...dddddddd'], high: ['K..K..K.K..K..K.', 'T.T.T.T.TTTTTTTT'], bass: ['0...............', '1...............'], pad: ['01', '01'] }] },
  demon: { bpm: 150, root: 49, mode: 'in', fight: true, parts: { big: ['drum', 0, 0.36], high: ['drum', 0, 0.24], gong: ['drum', 0, 0.26], shami: ['shami', 0, 0.7], bass: ['biwa', -12, 0.34], flute: ['flute', 24, 0.16], pad: ['choir', -12, 0.09] },
    form: [{ big: ['D..D..D.D..D.DD.', 'D..D..D.D.D.dddd'], high: ['tttkttktttkttktk'], gong: ['B...............', '................'], bass: ['0.0.0.0.1.1.0.0.'], pad: ['03', '03', '14', '03'] }, { big: ['D..D..D.D..D.DD.', 'D..D..D.D.D.dddd'], high: ['tttkttktttkttktk', 'tttkttkttTkTtTkT'], bass: ['0.0.0.0.1.1.0.0.', '0.0.0.0.3.3.1.1.'], shami: OATH, pad: ['03', '03', '14', '12'] },
      { big: ['D.dD.dD.D.dD.dD.', 'D.dD.dD.DDDDdddd'], high: ['T.tkT.tkT.tkT.tk', 'tttkttktTTTTTTTT'], gong: ['B...............', '................', '................', '................'], bass: ['0.0.0.0.3.3.1.1.', '0.0.0.0.4.4.3.3.'], shami: OATH2, flute: ['8---7-6-5-------', '6---5-4-3---1---', '8---9-8-6---5---', '3---------------'], pad: ['03', '24', '35', '12'] }, { big: ['D.......D.......', 'D.......D...D.D.'], high: ['c..c..c.c..c..c.', 'c..c..c.cccccccc'], bass: ['0...............', '1...............'], flute: ['5---------------', '6-------5-------'], pad: ['01', '02'] }] },
};
/** Постоялый двор «Сто свечей»: шкатулка, в которой кончается завод. */
PIECES.candle = { bpm: 58, root: 47, mode: 'in', parts: { koto: ['koto', 12, 0.4], low: ['biwa', -12, 0.34], flute: ['flute', 12, 0.2], pad: ['pad', 0, 0.055], bell: ['drum', 0, 0.16] },
  form: [{ koto: ['5...3...2...0...', '5...3...1.......', '5...3...2...0...', '1...0...........'], pad: ['03', '03', '24', '03'], bell: ['B...............', '................'] }, { koto: ['5.6.5...3.2.3...', '5.6.8...6.5.....', '5.6.5...3.2.3...', '2.1.0...........'], low: ['0.......3.......', '0.......1.......', '0.......3.......', '0...............'], pad: ['03', '14', '03', '03'] },
    { koto: ['5...3...2...0...', '5...3...1.......', '5...3...2...0...', '1...0...........'], flute: ['8-----7-6-------', '5-------------..', '6-----5-3-------', '2---1---0-------'], pad: ['03', '03', '24', '03'] }, { koto: ['5...............', '....3...........', '........2.......', '................'], low: ['0...............', '................'], pad: ['03', '03', '12', '03'], bell: ['................', '................', '................', 'B...............'] }] };
/** Остров Хинака: полуденная песенка, которая никак не дойдёт до вечера. */
PIECES.noon = { bpm: 88, root: 52, mode: 'yo', parts: { shami: ['shami', 0, 0.46], koto: ['koto', 12, 0.34], flute: ['flute', 12, 0.22], wood: ['drum', 0, 0.12], pad: ['pad', 0, 0.05] },
  form: [{ shami: ['0..3..5.7..5..3.', '0..3..5.8..7..5.', '2..4..7.9..7..4.', '3..5..3.2..0....'], wood: ['k.......k.......', 'k.......k...k...'], pad: ['03', '03', '24', '03'] }, { shami: ['0..3..5.7..5..3.', '0..3..5.8..7..5.', '2..4..7.9..7..4.', '3..5..3.2..0....'], flute: ['7-----8-7---5---', '8-----a---------', '9---7---5---4---', '5---------------'], wood: ['k.......k.......', 'k.......k...k...'], pad: ['03', '35', '24', '03'] },
    { koto: ['7.5.3.5.7.8.7.5.', '7.5.3.5.7.a.8.7.', '9.7.5.7.9.7.5.4.', '5.3.2.3.5.......'], shami: ['0.......3.......', '0.......3.......', '2.......4.......', '3.......0.......'], pad: ['03', '35', '24', '03'] }, { koto: ['7...............', '........5.......', '................', '3...............'], flute: ['5-------7-------', '8---------------', '7-------5-------', '7-----------....'], pad: ['03', '35', '35', '24'] }] };
/** Мисока: праздничный перезвон, под который едут сани. Бубенцы не смолкают ни на такт. */
PIECES.feast = { bpm: 104, root: 55, mode: 'yo', parts: { koto: ['koto', 0, 0.44], bells: ['koto', 12, 0.2], low: ['biwa', -12, 0.3], flute: ['flute', 12, 0.2], jingle: ['drum', 0, 0.1], pad: ['pad', 0, 0.05] },
  form: [{ koto: ['5.5.5...5.5.5...', '5.7.3.4.5.......', '6.6.6...6.5.5...', '5.4.4.5.4...7...'], jingle: ['k.k.k.k.k.k.k.k.'], pad: ['03', '03', '35', '24'] }, { koto: ['5.5.5...5.5.5...', '5.7.3.4.5.......', '6.6.6...6.5.5...', '7.7.6.4.3.......'], bells: ['....a.......a...', '....c.......a...', '....b.......b...', '....9...a.......'], low: ['0.......3.......', '0.......3.......', '1.......3.......', '2.......0.......'], jingle: ['k.k.k.k.k.k.k.k.'], pad: ['03', '03', '35', '03'] },
    { flute: ['7---5---3---5---', '8-------7-------', '7---5---4---2---', '3---------------'], koto: ['0.3.5.3.0.3.5.3.', '1.3.6.3.1.3.6.3.', '2.4.7.4.2.4.7.4.', '0.3.5.3.0.3.5.7.'], jingle: ['k...k...k...k.k.'], pad: ['03', '13', '24', '03'] }, { bells: ['5...7...8...a...', '8...7...5.......', '6...8...9...8...', '7...5...3.......'], low: ['0...............', '3...............', '1...............', '0...............'], flute: ['................', '5-------7-------', '................', '3-------5-------'], jingle: ['k.......k.......'], pad: ['03', '35', '13', '03'] }] };
/** Дорога к перевалу: тот же перезвон, но медленный и как будто из-под снега. */
PIECES.drift = { ...PIECES.feast, bpm: 56, root: 50, mode: 'in', parts: { koto: ['koto', 0, 0.5], bells: ['koto', 24, 0.14], low: ['biwa', -12, 0.34], flute: ['flute', 12, 0.2], pad: ['pad', 0, 0.055], jingle: ['drum', 0, 0.05] },
  form: [{ koto: ['5.5.5...........', '5.7.3.4.5.......', '................', '................'], pad: ['03', '03', '12', '03'] }, { koto: ['0.......3.......', '....5...........', '1.......3.......', '................'], bells: ['................', '....5.5.5.......', '................', '....7.5.........'], low: ['0...............', '................', '1...............', '................'], pad: ['03', '03', '13', '03'] }, { flute: ['5-------4---3---', '1---------------', '3-------1---0---', '0---------------'], bells: ['....5.......5...', '................', '....3.......3...', '................'], pad: ['03', '13', '12', '03'], jingle: ['k...............', '................'] }] };
/** Тёплый луг: песенка, под которую идут по кругу. Пока фонарь не горит, там тихо. */
PIECES.matsuri = { bpm: 98, root: 52, mode: 'yo', parts: { shami: ['shami', 0, 0.42], flute: ['flute', 12, 0.24], koto: ['koto', 12, 0.3], big: ['drum', 0, 0.16], high: ['drum', 0, 0.1], pad: ['pad', 0, 0.045] },
  form: [{ shami: ['5...7...8...7...', '5...4...3.......', '5...7...8...a...', '9...8...7.......'], big: ['o.......o.......', 'o.......o...o...'], high: ['....k.......k.k.'], pad: ['03', '24', '03', '35'] }, { shami: ['0.3.5.3.0.3.5.3.', '1.4.6.4.1.3.5.3.', '0.3.5.3.0.3.5.3.', '2.4.7.4.0.3.5...'], flute: ['5---7---8---7---', '5---4---3-------', '5---7---8---a---', '9---8---7-------'], big: ['o.......o.......', 'o.......o...o.o.'], high: ['....k.......k.k.'], pad: ['03', '24', '03', '35'] },
    { shami: ['0.3.5.3.0.3.5.3.', '2.4.7.4.2.4.7.4.', '1.4.6.4.1.4.6.4.', '0.3.5.3.0.......'], flute: ['8---a---9---8---', '7---8---7---5---', '4---5---7---5---', '3---4---3-------'], big: ['o.......o.......', 'o...o...o...o...'], high: ['....k...k...k.k.'], pad: ['35', '24', '14', '03'] }, { koto: ['5.7.8.7.5.4.3...', '................', '8.a.9.8.7.5.7...', '................'], shami: ['................', '0...3...5...3...', '................', '2...4...7...4...'], high: ['k.......k.......'], pad: ['03', '03', '35', '24'] }] };
/** Боссы дополнений: быстрый круг, из которого не выйти. */
PIECES.guest = { ...PIECES.demon, bpm: 140, root: 47, mode: 'iwato', form: PIECES.demon.form.map((f, i) => (i === 1 ? { ...f, flute: ['5-----6-5---3---', '5-----8-6-------', '9---8---6---5---', '3-------1-------'] } : f)) };
/** Старый Год: барабаны, а над ними тот самый праздничный перезвон, только без радости. */
PIECES.year = { ...PIECES.demon, bpm: 138, root: 50, parts: { ...PIECES.demon.parts, bells: ['koto', 24, 0.26] }, form: PIECES.demon.form.map((f, i) => (i % 2 ? { ...f, bells: ['5.5.5...5.5.5...', '5.7.3.4.5.......', '6.6.6...6.5.5...', '5.4.3.1.0.......'] } : f)) };
/** Последний бой: тема усадьбы, которую Яоми вспоминает с первой ночи, поверх барабанов. */
PIECES.last = { ...PIECES.demon, bpm: 144, root: 50, parts: { ...PIECES.demon.parts, koto: ['koto', 12, 0.3], flute: ['flute', 12, 0.2] }, form: [PIECES.demon.form[0], { ...PIECES.demon.form[1], flute: WAIL1 }, { ...PIECES.demon.form[2], flute: WAIL2 }, { big: ['D.......D.......', 'D.......D...D.D.'], high: ['....k.......k...'], koto: ASH2, flute: WAIL1, bass: ['0...............', '0...............', '2...............', '1...............'], pad: ['03', '24', '12', '03'] }] };
// Какая тема в каком месте и на сколько полутонов выше. Загорелся фонарь — хмурое место звучит теплее
const HOME = { estate: ['ash', 0], village: ['road', 0], plain: ['road', 3], swamp: ['mist', 0], garden: ['road', 5], hollow: ['mist', 2], temple: ['ash', -2], harbor: ['road', -2], pass: ['mist', 3], snow: ['ash', 3], theatre: ['mask', 0], town: ['mask', -2], castle: ['mist', -1], rooms: ['ash', 5],
  inn: ['candle', 0], mill: ['candle', -2], bride: ['candle', 3], cross: ['mist', -2], quay: ['noon', 0], tea: ['noon', 3], salt: ['noon', -2], palace: ['noon', 5], cape: ['noon', -4], springs: ['road', 2], swords: ['ash', -5], misoka: ['feast', 0], slope: ['drift', 0], stairs: ['drift', -2], peak: ['drift', -5], meadow: ['matsuri', 0], den: ['mask', -4] };
const GUESTS = ['inn', 'cape'];   // где бьются боссы дополнений
export function themeOf(mood, place, lit) {
  if (mood === 'boss') return place === 'castle' ? ['last', 0] : place === 'peak' ? ['year', 0] : GUESTS.includes(place) ? ['guest', place === 'cape' ? 3 : 0] : ['demon', 0]; if (mood) return ['blade', 0];
  const [id, key] = HOME[place] || ['ash', -3]; if (id === 'matsuri' && !lit) return ['road', 5]; return lit && (id === 'ash' || id === 'mist') ? ['road', key] : [id, key];
}

/** Все темы, какие бывают: [тема, на сколько полутонов выше]. По ним заранее готовятся струны. */
export function themes() {
  const all = new Map(); for (const mood of ['', 'battle', 'boss']) for (const place of ['', ...Object.keys(HOME)]) for (const lit of [false, true]) { const t = themeOf(mood, place, lit); all.set(String(t), t); } return [...all.values()];
}

const LONGEST = 4, bars = (sec) => Math.max(LONGEST, ...Object.values(sec).map((b) => b.length));
/** Что начинается в такте n: [{ s: доля, part, kind, vol, midi | hit, len }]. Без браузера, поэтому ноты можно проверить тестом. */
export function barOf(piece, n, key = 0) {
  const P = PIECES[piece]; let i = 0; while (n >= bars(P.form[i])) { n -= bars(P.form[i]); i = (i + 1) % P.form.length; }
  const out = [], M = MODES[P.mode], midi = (d, oct) => P.root + key + oct + M[d % 5] + 12 * Math.floor(d / 5);
  for (const [part, list] of Object.entries(P.form[i])) {
    const [kind, oct, vol] = P.parts[part], b = list[n % list.length];
    if (kind === 'pad' || kind === 'choir') { out.push({ s: 0, part, kind, vol, chord: [...b].map((c) => midi(NOTE.indexOf(c), oct)), len: 16 }); continue; }
    const step = 16 / b.length; for (let s = 0; s < b.length; s++) { const c = b[s]; if (c === '.' || c === '-') continue; if (kind === 'drum') { out.push({ s: s * step, part, kind, vol: vol * HITS[c][1], hit: HITS[c][0], len: 1 }); continue; } let len = 1; while (b[s + len] === '-') len++; out.push({ s: s * step, part, kind, vol, midi: midi(NOTE.indexOf(c), oct), len: len * step }); }
  }
  return out;
}
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** Проигрыватель. io: { ctx, out, wet, drum(kind) → буфер, string(kind, midi) → [буфер, скорость] }. Пока буфера нет, нота пропускается. Темы сменяются плавно, бой начинается сразу. */
export function createMusic({ ctx, out, wet, drum, string, noise }) {
  let cur = null, away = 0; const left = new Map();   // на каком такте прервали спокойную тему: вернёмся — продолжится
  const human = (v) => v * (0.82 + Math.random() * 0.3);
  function hit(L, t, buf, rate, vol, pan = 0, sent = 0.25) {
    if (!buf) return;   // эта нота ещё не готова
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); let end = g; if (pan && ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan; g.connect(end); } end.connect(L.dry); if (sent) { const w = ctx.createGain(); w.gain.value = sent; end.connect(w); w.connect(L.wet); } s.start(t);
  }
  /** Бамбуковая флейта: чистый тон, подъезд снизу, дыхание и дрожь к концу ноты. */
  function flute(L, t, f, dur, vol) {
    const g = ctx.createGain(), a = Math.min(0.12, dur * 0.3), end = t + dur; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.linearRampToValueAtTime(vol * 0.72, Math.max(t + a + 0.01, end - 0.12)); g.gain.linearRampToValueAtTime(0.0001, end + 0.14); g.connect(L.dry); const w = ctx.createGain(); w.gain.value = 0.7; g.connect(w); w.connect(L.wet);
    const lfo = ctx.createOscillator(), deep = ctx.createGain(); lfo.frequency.value = 5.1; deep.gain.setValueAtTime(0, t); deep.gain.linearRampToValueAtTime(dur > 0.5 ? f * 0.011 : 0, t + Math.min(dur, 0.9)); lfo.connect(deep); lfo.start(t); lfo.stop(end + 0.2);
    for (const [k, v, type] of [[1, 1, 'sine'], [2, 0.2, 'sine'], [3, 0.07, 'triangle']]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f * k * 0.955, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.09); deep.connect(o.frequency); q.gain.value = v; o.connect(q); q.connect(g); o.start(t); o.stop(end + 0.2); }
    const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), q = ctx.createGain(); n.buffer = noise; n.loop = true; b.type = 'bandpass'; b.frequency.value = f * 1.5; b.Q.value = 1.4; q.gain.setValueAtTime(0.9, t); q.gain.exponentialRampToValueAtTime(0.22, t + 0.18); n.connect(b); b.connect(q); q.connect(g); n.start(t, Math.random() * 0.4); n.stop(end + 0.2);
  }
  /** Гул под мелодией: в покое мягкий, в бою — как мужской хор. */
  function pad(L, t, chord, dur, vol, choir) {
    const g = ctx.createGain(), b = ctx.createBiquadFilter(), a = choir ? 0.12 : dur * 0.35; b.type = choir ? 'bandpass' : 'lowpass'; b.frequency.value = choir ? 620 : 520; b.Q.value = choir ? 0.8 : 0.4; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, dur * 0.7)); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.25); b.connect(g); g.connect(L.dry); const w = ctx.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(L.wet);
    for (const m of chord) for (const d of [-5, 6]) for (const oct of choir ? [0, 12] : [0]) { const o = ctx.createOscillator(); o.type = choir ? 'sawtooth' : 'triangle'; o.frequency.value = hz(m + oct); o.detune.value = d; o.connect(b); o.start(t); o.stop(t + dur * 1.25 + 0.05); }
  }
  const PAN = { koto: -0.25, shami: 0.28, flute: 0.12, high: 0.35, wood: -0.4, bass: -0.1 };
  function bar(L) {
    const P = PIECES[L.id], beat = 60 / P.bpm / 4;
    for (const e of barOf(L.id, L.bar, L.key)) {
      if (L.bar > 3 && !P.fight && (e.kind === 'koto' || e.kind === 'biwa') && e.s % 4 && Math.random() < 0.14) continue;   // повтор — не точная копия
      const t = L.next + e.s * beat + (P.fight ? 0 : Math.random() * 0.018), v = human(e.vol) * (e.s % 4 ? 0.88 : 1);
      if (e.kind === 'drum') hit(L, t, drum(e.hit), 0.985 + Math.random() * 0.03, v, PAN[e.part] || 0, e.hit === 'ton' || e.hit === 'ka' ? 0.12 : 0.22); else if (e.kind === 'flute') flute(L, t, hz(e.midi), e.len * beat, v); else if (e.chord) pad(L, t, e.chord, e.len * beat, e.vol, e.kind === 'choir'); else hit(L, t, ...string(e.kind, e.midi), v, PAN[e.part] || PAN[e.kind] || 0, e.kind === 'koto' ? 0.4 : 0.18);
    }
    L.bar++; L.next += beat * 16;
  }
  function start(id, key, wait, rise) {
    const L = { id, key, bar: left.get(id + key) || 0, next: ctx.currentTime + wait, dry: ctx.createGain(), wet: ctx.createGain() }; for (const [n, to] of [[L.dry, out], [L.wet, wet]]) { n.gain.setValueAtTime(rise ? 0.0001 : 1, ctx.currentTime); if (rise) n.gain.linearRampToValueAtTime(1, ctx.currentTime + wait + rise); n.connect(to); } return L;
  }
  function stop(L, tau) { for (const n of [L.dry, L.wet]) { n.gain.cancelScheduledValues(ctx.currentTime); n.gain.setTargetAtTime(0, ctx.currentTime, tau); setTimeout(() => n.disconnect(), tau * 7000 + 200); } }
  return {
    get now() { return cur && cur.id; }, get bar() { return cur ? cur.bar : 0; },
    tick(mood, place, lit) {
      const now = ctx.currentTime, [id, key] = themeOf(mood, place, lit), F = !!PIECES[id].fight, was = cur && PIECES[cur.id].fight;
      if (!cur || cur.id !== id || cur.key !== key) {
        if (cur && was && !F && (away ||= now) && now - away < 2.4) { /* бой только что кончился: ещё доигрываем */ } else {
          const old = cur; if (old) { if (!was) left.set(old.id + old.key, old.bar - old.bar % 4); stop(old, F ? 0.12 : was ? 0.9 : 0.8); if (was && !F) hit({ dry: out, wet }, now + 0.02, drum('don'), 0.94, 0.5, 0, 0.5); }
          cur = start(id, key, F ? 0.06 : old ? 1.6 : 0.4, F ? 0 : 1.5); away = 0; if (F && !was) { hit(cur, now + 0.02, drum('cho'), 1, 0.4, 0, 0.4); }
        }
      } else away = 0;
      if (cur.next < now - 0.6) cur.next = now + 0.1;   // вкладка спала
      while (cur.next < now + 0.35) bar(cur);
    },
  };
}
