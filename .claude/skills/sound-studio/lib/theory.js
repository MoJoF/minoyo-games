// Теория музыки: ноты, лады, аккорды, ступени и голосоведение. Только расчёты, звука здесь нет.
// Высота везде записана номером MIDI: 60 это до первой октавы (C4), 69 это ля (A4, 440 Гц).

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Лады: сколько полутонов от основного тона до каждой ступени. */
export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], melodic: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
  spanish: [0, 1, 4, 5, 7, 8, 10], hungarian: [0, 2, 3, 6, 7, 8, 11], whole: [0, 2, 4, 6, 8, 10], blues: [0, 3, 5, 6, 7, 10],
  pentaMajor: [0, 2, 4, 7, 9], pentaMinor: [0, 3, 5, 7, 10], hirajoshi: [0, 2, 3, 7, 8], insen: [0, 1, 5, 7, 10], yo: [0, 2, 5, 7, 9],
};

/** Аккорды: полутона от основного тона. */
export const CHORDS = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], mmaj7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], '7sus4': [0, 5, 7, 10], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 11: [0, 7, 10, 14, 17], m11: [0, 3, 7, 10, 14, 17], 13: [0, 4, 10, 14, 21], 'maj7#11': [0, 4, 11, 18],
};

/**
 * Частота ноты.
 * @param {number} midi - Номер ноты, можно дробный.
 * @returns {number} Герцы.
 */
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/**
 * Класс ноты по букве: 'F#' → 6, 'Bb' → 10.
 * @param {string} name - Буква и знаки (#, b, можно двойные).
 * @returns {number|null} От 0 до 11 или null, если это не нота.
 */
export function pitchClass(name) {
  const m = /^([A-G])(#{0,2}|b{0,2})$/.exec(name); if (!m) return null;
  return (((STEP[m[1]] + (m[2][0] === '#' ? 1 : -1) * m[2].length) % 12) + 12) % 12;
}

/**
 * Номер ноты по имени: 'A4' → 69, 'C-1' → 0.
 * @param {string} name - Буква, знак и октава.
 * @returns {number|null} Номер или null.
 */
export function midiOf(name) {
  const m = /^([A-G])(#{0,2}|b{0,2})(-?\d)$/.exec(name); if (!m) return null;
  return (Number(m[3]) + 1) * 12 + STEP[m[1]] + (m[2][0] === '#' ? 1 : -1) * m[2].length;
}

/** Имя ноты по номеру: 69 → 'A4'. */
export const nameOf = (midi) => `${SHARPS[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

/**
 * Тональность из записи 'F# minor'.
 * @param {string} text - Нота и имя лада из MODES через пробел.
 * @returns {{ tonic: number, mode: string, scale: number[] }|null} tonic это класс ноты от 0 до 11; null, если записано неверно.
 */
export function parseKey(text) {
  const [note, mode = 'major'] = String(text).trim().split(/\s+/), tonic = pitchClass(note);
  return tonic === null || !Object.hasOwn(MODES, mode) ? null : { tonic, mode, scale: MODES[mode] };
}

/**
 * Нота по ступени лада. Ступень 8 это первая ступень октавой выше, 0 это последняя ступень октавой ниже.
 * @param {object} key - Тональность из parseKey.
 * @param {number} step - Ступень, счёт с единицы.
 * @param {number} [octave] - Октава, в которой лежит первая ступень.
 * @returns {number} Номер ноты.
 */
export function degree(key, step, octave = 4) {
  const n = key.scale.length, i = step - 1, up = Math.floor(i / n);
  return (octave + 1 + up) * 12 + key.tonic + key.scale[i - up * n];
}

/** Ступень, ближайшая к ноте (нота лада возвращает саму себя через degree). Обратная к degree. */
export function stepOf(key, midi, octave = 4) {
  let best = 1, low = Infinity;
  for (let s = 1 - key.scale.length * 4; s <= key.scale.length * 5; s++) { const d = Math.abs(degree(key, s, octave) - midi); if (d < low) { low = d; best = s; } }
  return best;
}

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
/** У ладов короче семи ступеней аккорды строятся от мажора или минора: смотря какая в ладу терция. */
const sevenOf = (key) => (key.scale.length === 7 ? key.scale : key.scale.includes(4) ? MODES.major : MODES.minor);
const chord = (root, kind, bass = root) => ({ root, tones: CHORDS[kind], bass, kind });

/**
 * Аккорд по буквам: 'Am7', 'F#m9', 'C/G'.
 * @param {string} text - Запись аккорда.
 * @returns {{ root: number, tones: number[], bass: number, kind: string }|null} root и bass это классы нот.
 */
export function letterChord(text) {
  const m = /^([A-G](?:##|bb|#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(text); if (!m || !Object.hasOwn(CHORDS, m[2])) return null;
  const root = pitchClass(m[1]), bass = m[3] ? pitchClass(m[3]) : root; return bass === null ? null : chord(root, m[2], bass);
}

/**
 * Аккорд по ступени: 'i', 'VI', 'iv7', 'bII', 'V7/iv', 'I/3'.
 * Большие цифры это мажор, маленькие минор. Ступень берётся из самого лада, поэтому VI в миноре уже низкая, а b и # сдвигают её ещё на полтона.
 * После черты: ступень-аккорд (V7/iv это доминанта к iv) или число 3, 5, 7 (какой звук аккорда в басу).
 * @param {object} key - Тональность.
 * @param {string} text - Запись аккорда.
 * @returns {object|null} Аккорд, как у letterChord.
 */
export function romanChord(key, text) {
  const m = /^(#|b)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)([^/]*)(?:\/(.+))?$/.exec(text); if (!m) return null;
  const small = m[2] === m[2].toLowerCase(); let kind = m[3].replace('°', 'dim').replace('+', 'aug');
  if (small && !/^(dim|m7b5|aug|sus)/.test(kind)) kind = `m${kind}`; if (!Object.hasOwn(CHORDS, kind)) return null;
  let base = key.tonic, scale = sevenOf(key), low = null;
  if (m[4]) { if (/^[357]$/.test(m[4])) low = (Number(m[4]) - 1) / 2; else { const to = romanChord(key, m[4]); if (!to) return null; base = to.root; scale = MODES.major; } }
  const root = (base + scale[ROMAN[m[2].toLowerCase()] - 1] + (m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0) + 24) % 12, c = chord(root, kind);
  if (low !== null) { if (c.tones[low] === undefined) return null; c.bass = (root + c.tones[low]) % 12; } return c;
}

/** Аккорд в любой записи: буквами или ступенью. */
export const chordOf = (key, text) => letterChord(text) ?? romanChord(key, text);

/**
 * Раскладка аккорда рядом с прошлой: каждый голос идёт как можно меньше, и аккорды перетекают, а не прыгают.
 * @param {object} c - Аккорд.
 * @param {object} [o] - Как раскладывать.
 * @param {number} [o.center] - Вокруг какой ноты держаться.
 * @param {number} [o.size] - Сколько голосов.
 * @param {number[]|null} [o.prev] - Прошлая раскладка.
 * @param {boolean} [o.open] - Широко: второй голос сверху опущен на октаву.
 * @returns {number[]} Ноты снизу вверх.
 */
export function voicing(c, { center = 60, size = 4, prev = null, open = false } = {}) {
  const tones = [...new Set(c.tones.map((t) => t % 12))].sort((a, b) => a - b);
  // лишние голоса снимаем с квинты и основного тона: их и так слышно в басу
  const kept = tones.length > size ? [...tones].sort((a, b) => weight(b, tones.length) - weight(a, tones.length)).slice(0, size).sort((a, b) => a - b) : tones; let best = null, low = Infinity;
  for (let turn = 0; turn < kept.length; turn++) for (let oct = -3; oct <= 3; oct++) {
    const notes = []; for (let k = 0; k < size; k++) { const i = turn + k; notes.push(c.root + 60 + oct * 12 + kept[i % kept.length] + 12 * Math.floor(i / kept.length)); }
    if (open && size > 2) { notes[size - 2] -= 12; notes.sort((a, b) => a - b); }
    const mid = notes.reduce((a, b) => a + b, 0) / size, far = Math.abs(mid - center);
    const cost = prev?.length === size ? notes.reduce((a, v, i) => a + Math.abs(v - prev[i]), 0) + Math.max(0, far - 4) * 3 : far; if (cost < low) { low = cost; best = notes; }
  }
  return best;
}
/** Чем важнее звук для окраски аккорда, тем больше: терция и септима, потом надстройки. В аккорде из пяти звуков основной тон снимают первым: его играет бас. */
const weight = (t, count) => (t === 0 && count > 4 ? 1 : ({ 3: 9, 4: 9, 10: 8, 11: 8, 6: 7, 8: 7, 2: 6, 1: 6, 5: 6, 9: 6, 0: 4, 7: 2 })[t] ?? 3);

/**
 * Нота баса для аккорда в заданной октаве.
 * @param {object} c - Аккорд.
 * @param {number} floor - Самая низкая допустимая нота.
 * @returns {number} Номер ноты не ниже floor и не выше floor + 11.
 */
export const bassNote = (c, floor = 33) => floor + ((((c.bass - floor) % 12) + 12) % 12);

/** Ноты лада между двумя границами. */
export function scaleNotes(key, from, to) { const out = []; for (let m = from; m <= to; m++) if (key.scale.includes((((m - key.tonic) % 12) + 12) % 12)) out.push(m); return out; }

/**
 * Последовательности аккордов, на которых держатся целые жанры. Записаны ступенями, поэтому годятся для любой тональности своего лада.
 * mood подсказывает композитору, где они уместны.
 */
export const PROGRESSIONS = {
  neon: { mode: 'minor', mood: 'ночная дорога, спокойная уверенность', bars: 'i | VI | III | VII' },
  drive: { mode: 'minor', mood: 'разгон, погоня без паники', bars: 'i | VII | VI | VII' },
  longing: { mode: 'minor', mood: 'светлая тоска', bars: 'VImaj7 | VII | i7 | III' },
  noir: { mode: 'minor', mood: 'дождь, пустая улица', bars: 'i9 | iv9 | VImaj7 | v7' },
  threat: { mode: 'phrygian', mood: 'угроза, чужая сила', bars: 'i | II | i | vii' },
  siege: { mode: 'harmonic', mood: 'осада, решимость', bars: 'i | iv | V7 | i' },
  march: { mode: 'minor', mood: 'марш, общий шаг', bars: 'i | i | VI | VII' },
  hero: { mode: 'major', mood: 'победа, возвращение домой', bars: 'IV | V | iii | vi' },
  bright: { mode: 'major', mood: 'утро, работа спорится', bars: 'I | V | vi | IV' },
  sleepy: { mode: 'major', mood: 'лоуфай, тёплый вечер', bars: 'ii9 | V13 | Imaj9 | vi7' },
  float: { mode: 'lydian', mood: 'высота, простор, полёт', bars: 'Imaj9 | II | Imaj9 | vii7' },
  wander: { mode: 'dorian', mood: 'дорога, любопытство', bars: 'i7 | IV | i7 | VII' },
  old: { mode: 'mixolydian', mood: 'старая песня у костра', bars: 'I | VII | IV | I' },
  lament: { mode: 'minor', mood: 'прощание, бас спускается', bars: 'i | v/3 | VI | V' },
};
