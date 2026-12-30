// Строй: где стоит каждый боец отряда.

const GAP = 0.85;

/**
 * Места бойцов в строю относительно середины отряда.
 * @param {'line'|'column'|'wedge'|'loose'} form - Вид строя.
 * @param {number} count - Сколько бойцов.
 * @returns {number[][]} Пары [вбок, вперёд] в клетках, первые места впереди.
 */
export function formationSlots(form, count) {
  const slots = [];
  if (form === 'wedge') {
    for (let row = 0; slots.length < count; row++) for (let i = 0; i <= row && slots.length < count; i++) slots.push([(i - row / 2) * GAP * 1.1, -row * GAP]);
  } else {
    const wide = form === 'column' ? 2 : form === 'loose' ? Math.ceil(Math.sqrt(count)) : Math.max(1, Math.ceil(count / 2)), gap = form === 'loose' ? GAP * 1.8 : GAP;
    for (let i = 0; i < count; i++) { const row = Math.floor(i / wide), inRow = Math.min(wide, count - row * wide); slots.push([((i % wide) - (inRow - 1) / 2) * gap, -row * gap]); }
  }
  const middle = slots.reduce((sum, s) => sum + s[1], 0) / (count || 1);
  return slots.map(([side, ahead]) => [side, ahead - middle]);
}

/**
 * Поворачивает место в строю лицом по направлению.
 * @param {number[]} slot - [вбок, вперёд].
 * @param {number} dx - Направление x (длина 1).
 * @param {number} dy - Направление y (длина 1).
 * @returns {number[]} Сдвиг [x, y] на карте.
 */
export const turnSlot = ([side, ahead], dx, dy) => [ahead * dx - side * dy, ahead * dy + side * dx];

/**
 * Расставляет несколько отрядов в ряд, чтобы они не собрались в одной точке.
 * @param {number[]} sizes - Сколько бойцов в каждом отряде.
 * @param {string} form - Вид строя.
 * @returns {number[]} Сдвиг середины каждого отряда вбок.
 */
export function squadOffsets(sizes, form) {
  const widths = sizes.map((s) => { const xs = formationSlots(form, s).map((p) => p[0]); return xs.length ? Math.max(...xs) - Math.min(...xs) + 1.6 : 0; });
  const total = widths.reduce((a, b) => a + b, 0); let at = -total / 2;
  return widths.map((w) => { const mid = at + w / 2; at += w; return mid; });
}

/**
 * Раздаёт места так, чтобы бойцы меньше перебегали друг через друга.
 * @param {{x: number, y: number}[]} people - Бойцы.
 * @param {number[][]} places - Места [x, y], столько же.
 * @returns {number[]} Для каждого бойца номер его места.
 */
export function assignPlaces(people, places) {
  const pairs = [];
  people.forEach((p, i) => places.forEach((q, j) => pairs.push([(p.x - q[0]) ** 2 + (p.y - q[1]) ** 2, i, j])));
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const given = new Array(people.length).fill(-1), taken = new Set();
  for (const [, i, j] of pairs) if (given[i] < 0 && !taken.has(j)) { given[i] = j; taken.add(j); }
  return given;
}
