// Ритм: шаги строкой, евклидовы ритмы, свинг, готовые рисунки ударных и сбивки.
// Строка шагов: x удар, X сильный удар, o тихий, . пауза, - прошлый звук тянется, r дробь (два удара за шаг). Пробелы и | только для чтения.

const FORCE = { x: 0.75, X: 1, o: 0.4, r: 0.6 };
/** Убирает из строки шагов то, что стоит для красоты. */
export const tidy = (text) => text.replace(/[\s|]/g, '');

/**
 * Разбирает строку шагов.
 * @param {string} text - Например 'x...x...x...x.x.'.
 * @param {number} [beats] - Сколько долей занимает вся строка.
 * @returns {{ at: number, dur: number, vel: number, mark: string }[]} Удары: доля начала, длина, сила, сам знак.
 */
export function steps(text, beats = 4) {
  const row = tidy(text), len = beats / row.length, out = [];
  for (let i = 0; i < row.length; i++) {
    const mark = row[i]; if (mark === '.' || mark === '-') continue; let j = i + 1; while (row[j] === '-') j++;
    if (mark === 'r') out.push({ at: i * len, dur: len / 2, vel: FORCE.r, mark }, { at: (i + 0.5) * len, dur: len / 2, vel: FORCE.r * 0.8, mark }); else out.push({ at: i * len, dur: (j - i) * len, vel: FORCE[mark] ?? 0.75, mark });
  }
  return out;
}

/**
 * Евклидов ритм: удары разложены по шагам как можно ровнее. Так устроены многие народные и электронные ритмы.
 * @param {number} hits - Сколько ударов.
 * @param {number} size - Сколько шагов.
 * @param {number} [turn] - На сколько шагов повернуть.
 * @returns {string} Строка шагов.
 */
export function euclid(hits, size, turn = 0) { return Array.from({ length: size }, (_, i) => { const k = (i + turn + size) % size; return hits > 0 && (k * hits) % size < hits ? 'x' : '.'; }).join(''); }

/**
 * Свинг: каждая вторая мелкая доля чуть опаздывает.
 * @param {number} at - Когда звучит, в долях.
 * @param {number} amount - От 0 (ровно) до 1 (триольный шаг).
 * @param {number} [grid] - Мелкая доля: 0.5 это восьмые, 0.25 шестнадцатые.
 * @returns {number} Новое место в долях.
 */
export function swing(at, amount, grid = 0.5) { if (!amount) return at; const pair = Math.floor(at / (grid * 2) + 1e-9) * grid * 2, x = (at - pair) / (grid * 2), k = 0.5 + amount / 6; return pair + (x < 0.5 ? x * 2 * k : k + (x - 0.5) * 2 * (1 - k)) * grid * 2; }

/** Рисунки ударных на такт 4/4 (если не сказано иное), по 16 шагов. Звуки: имена из DRUMS в drums.js. */
export const GROOVES = {
  none: {}, pulse: { kick: 'x.......x.......' }, heart: { kick: 'x..o....x..o....' },
  floor: { kick: 'X...X...X...X...', hat: '..x...x...x...x.' }, house: { kick: 'X...X...X...X...', clap: '....x.......x...', hat: '..x...x...x...x.', shaker: 'oxoxoxoxoxoxoxox' },
  retro: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, retroRun: { kick: 'X..xX...X..xX...', snare: '....X.......X...', hat: 'xoxoxoxoxoxoxoxo', open: '..............x.' },
  back: { kick: 'X.....x.X.......', snare: '....X.......X..o', hat: 'x.x.x.x.x.x.x.x.' }, half: { kick: 'X......x..x.....', snare: '........X.......', hat: 'x...x...x...x...' },
  crush: { kick: 'X..X..X.X..X..X.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.xrx.', metal: '......x.......x.' }, siege: { kick: 'X.xxX.xxX.xxX.xx', snare: '....X.......X.rr', tom: 'x.......x.....x.', metal: '....x.......x...' },
  break: { kick: 'X.x.......xx....', snare: '....X..o.o..X..o', hat: 'x.x.x.x.x.x.x.x.' }, jungle: { kick: 'X.x.......x.....', snare: '....X..o.o..X.o.', hat: 'xoxoxoxoxoxoxoxo' }, trap: { kick: 'X......x..x.....', snare: '........X.......', hat: 'x.x.xrx.x.x.xxrr' },
  dusty: { kick: 'X.....o...x.....', snare: '....x.......x...', hat: 'x.o.x.o.x.o.x.o.', rim: '...........o....' }, brush: { shaker: 'x.ox.oxox.ox.oxo', rim: '....o.......o...', kick: 'x.........o.....' },
  march: { snare: 'X..xx.x.X..xx.rr', kick: 'X.......X.......', tom: '....x.......x...' }, drums: { tom: 'X..x..x.X..x.xx.', kick: 'X.......X.......' }, frame: { tom: 'X...o.x...x.o...', rim: '..o...o.x...o.x.' },
  bossa: { kick: 'x..xx..xx..xx..x', rim: 'x..x..x...x..x..', shaker: 'xoxoxoxoxoxoxoxo' }, chip: { kick: 'X...x...X...x...', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx' }, waltz: { kick: 'X...........', hat: '....x...x...', snare: '....o...o...' },
};

/** Сбивки: чем закончить последний такт раздела. Заменяют обычный рисунок такта. */
export const FILLS = {
  snare: { kick: 'X...X...X.......', snare: '....X...x.x.xxxx' }, roll: { kick: 'X.......', snare: 'x.x.xxxxrrrrrrrr' }, toms: { kick: 'X.......X.......', tom: '..x.x.x.x.xxx.xx', snare: '....X...........' }, stop: { kick: 'X...............', snare: '............X.X.' }, breath: { hat: 'x...............' },
};
/** Накладывает один рисунок на другой: строки второго заменяют строки первого. */
export const layered = (a, b) => ({ ...a, ...b });
