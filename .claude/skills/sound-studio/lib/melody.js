// Мелодия: короткий мотив, его повторы и развитие. На сильных долях звуки аккорда, между ними плавный ход по ладу, после скачка шаг назад, в конце разрешение.
import { pick, weighted } from './random.js';
import { nameOf, scaleNotes } from './theory.js';

/** Ритмы такта по длинам в долях, отрицательная длина это пауза. Ключ: сколько долей в такте, внутри от редких к частым. */
const CELLS = {
  4: [[[4], [3, 1], [-1, 3], [2, 2], [2.5, 1.5]], [[1.5, 0.5, 2], [1, 1, 2], [2, 1, 1], [-1, 1, 2], [1.5, 1.5, 1], [3, 0.5, 0.5]], [[1.5, 0.5, 1, 1], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [0.75, 0.75, 0.5, 2], [-0.5, 0.5, 1, 1, 1], [1, 1.5, 0.5, 1]], [[0.5, 0.5, 0.5, 0.5, 1, 1], [0.75, 0.25, 0.5, 0.5, 1, 1], [0.5, 0.25, 0.25, 0.5, 0.5, 0.75, 0.25, 1], [-0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1]]],
  3: [[[3], [2, 1]], [[1, 1, 1], [1.5, 0.5, 1], [2, 0.5, 0.5]], [[0.5, 0.5, 1, 1], [1, 0.5, 0.5, 1]], [[0.5, 0.5, 0.5, 0.5, 1]]],
};
/** Последний такт фразы: длинная нота, чтобы мелодия вздохнула. */
const ENDINGS = { 4: [[3, -1], [2, -2], [1, 2, -1], [1.5, 1.5, -1]], 3: [[2, -1], [3]] };
/** Рисунок высоты: куда тянется мелодия к началу, середине и концу такта, в долях диапазона. */
const CONTOURS = [[0.2, 0.6, 0.9], [0.8, 0.5, 0.3], [0.3, 0.8, 0.4], [0.7, 0.3, 0.6], [0.5, 0.55, 0.5], [0.2, 0.35, 0.6]];
/** Порядок мотивов в фразе: буква это мотив, одинаковые буквы звучат похоже, z это окончание. */
const PLANS = { 2: ['az'], 4: ['abaz', 'aabz', 'abcz'], 8: ['abacabaz', 'abazabcz', 'aabcaabz'], 16: ['abacabazdbdcabaz'] };

const isTone = (chord, midi) => chord.tones.some((t) => (chord.root + t - midi) % 12 === 0);
const nearest = (list, want) => list.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));

/**
 * Сочиняет мелодию к гармонии.
 * @param {() => number} rnd - Случайность из seeded.
 * @param {object} o - Задание.
 * @param {object} o.key - Тональность.
 * @param {object[]} o.harmony - Аккорды раздела из parseChords.
 * @param {number} o.bars - Сколько тактов.
 * @param {number} [o.beats] - Долей в такте.
 * @param {number[]} [o.range] - Самая низкая и самая высокая нота.
 * @param {number} [o.density] - От 0 (редкие долгие ноты) до 3 (быстрый бег).
 * @param {number} [o.leap] - Насколько охотно прыгает, от 0 до 1.
 * @returns {string} Ноты в записи партитуры.
 */
export function writeMelody(rnd, { key, harmony, bars, beats = 4, range = [64, 81], density = 1, leap = 0.25 }) {
  const cells = CELLS[beats] ?? CELLS[4], notes = scaleNotes(key, ...range), plan = pick(rnd, PLANS[bars] ?? [Array.from({ length: bars }, (_, i) => (i === bars - 1 ? 'z' : 'ab'[i % 2])).join('')]), motifs = {}, out = []; let last = nearest(notes, range[0] + (range[1] - range[0]) * 0.45), jump = 0;
  const level = () => Math.max(0, Math.min(cells.length - 1, Math.round(density + (rnd() - 0.5) * 1.2)));
  for (let b = 0; b < bars; b++) {
    const mark = plan[b], motif = (motifs[mark] ??= { cell: mark === 'z' ? pick(rnd, ENDINGS[beats] ?? ENDINGS[4]) : pick(rnd, cells[level()]), contour: pick(rnd, CONTOURS) }), words = []; let at = 0;
    for (const [i, long] of motif.cell.entries()) {
      if (long < 0) { words.push(`-:${-long}`); at -= long; continue; }
      const chord = (harmony.find((c) => b * beats + at >= c.at - 1e-6 && b * beats + at < c.at + c.dur - 1e-6) ?? harmony.at(-1)).chord, k = at / beats, [x, y, z] = motif.contour, want = range[0] + (range[1] - range[0]) * (k < 0.5 ? x + (y - x) * k * 2 : y + (z - y) * (k - 0.5) * 2), strong = Number.isInteger(at) && (at % 2 === 0 || long >= 1);
      const free = notes.filter((m) => Math.abs(m - last) <= 12), tones = harmonic(free.length ? free : notes, chord), pool = strong ? tones : free; let next;
      const back = jump ? pool.filter((m) => Math.sign(m - last) === -Math.sign(jump) && Math.abs(m - last) <= 4) : [];
      if (back.length) next = nearest(back, last - Math.sign(jump) * 2);                 // после скачка шаг назад
      else if (strong) { const close = pool.filter((m) => (m !== last || rnd() < 0.15) && Math.abs(m - last) <= (rnd() < leap ? 9 : 5)); next = nearest(close.length ? close : pool, (want * 2 + last) / 3); }
      else { const step = weighted(rnd, [[1, 4], [-1, 4], [0, 0.5], [2, leap * 2], [-2, leap * 2]]), pull = want > last + 4 ? 1 : want < last - 4 ? -1 : 0, here = notes.indexOf(nearest(notes, last)); next = notes[Math.max(0, Math.min(notes.length - 1, here + step + pull))]; }
      if (mark === 'z' && b === bars - 1 && i === motif.cell.findLastIndex((v) => v > 0)) next = nearest(harmonic(notes, chord, [0, 1]), last);
      jump = Math.abs(next - last) > 4 ? next - last : 0; last = next; words.push(`${nameOf(next)}:${long}${at === 0 && i === 0 && rnd() < 0.4 ? '!' : ''}`); at += long;
    }
    out.push(words.join(' '));
  }
  return out.join(' | ');
}
/** Звуки аккорда среди доступных нот; only оставляет только основной тон и терцию. */
function harmonic(list, chord, only = null) { const some = list.filter((m) => (only ? only.some((i) => (chord.root + chord.tones[i] - m) % 12 === 0) : isTone(chord, m))); return some.length ? some : list; }

/** Сдвигает и ужимает мелодию, чтобы получить её отражение: up полутонов вверх, slow во сколько раз длиннее ноты. Ноты записаны буквами или ступенями. */
export const stretch = (text, slow) => text.replace(/:(\d*\.?\d+)/g, (_, n) => `:${Number(n) * slow}`);
