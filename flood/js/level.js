// Уровень: бесконечная башня из рядов полок. Всё вычисляется из зерна и номера ряда,
// поэтому у обоих игроков по сети башня одна и та же без пересылки.

export const W = 320;          // ширина башни
export const ROW = 56;         // расстояние между рядами по высоте
export const PLATE = 8;        // толщина полки

/**
 * Псевдослучайное число для пары «зерно, номер».
 *
 * @param {number} seed - Зерно башни.
 * @param {number} a - Номер (ряда, свойства).
 * @param {number} [b=0] - Второй номер.
 * @returns {number} Число от 0 до 1 (1 не входит).
 */
export function noise(seed, a, b = 0) {
  let h = (seed | 0) ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 1, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Середина главной полки ряда. Через ряд берётся опорная точка, между ними — середина,
 * так что соседние ряды расходятся не дальше, чем на прыжок.
 *
 * @param {number} seed - Зерно башни.
 * @param {number} i - Номер ряда, от 1.
 * @returns {number} Координата x.
 */
export function center(seed, i) {
  const knot = (k) => 50 + noise(seed, k, 1) * (W - 100);
  return i % 2 === 0 ? knot(i / 2) : (knot((i - 1) / 2) + knot((i + 1) / 2)) / 2;
}

/**
 * Полки и монета одного ряда. Главная полка всегда твёрдая: по главным можно подняться без конца.
 *
 * @param {number} seed - Зерно башни.
 * @param {number} i - Номер ряда; 0 — пол.
 * @returns {{y:number, plates:Array<{id:string,x:number,w:number,y:number,kind:('solid'|'crumble'|'spring')}>, coin:?{id:number,x:number,y:number}}}
 *   x полки — её левый край.
 */
export function row(seed, i) {
  const y = i * ROW;
  if (i <= 0) return { y: 0, plates: [{ id: '0:0', x: 0, w: W, y: 0, kind: 'solid' }], coin: null };
  const hard = Math.min(1, i / 120), w = Math.round(92 - 36 * hard + noise(seed, i, 2) * 14);
  const x = Math.max(0, Math.min(W - w, center(seed, i) - w / 2));
  const plates = [{ id: `${i}:0`, x, w, y, kind: 'solid' }];
  if (noise(seed, i, 3) < 0.42) {
    const side = 52, left = x, right = W - x - w, room = Math.max(left, right) - 14;
    if (room >= side) {
      const at = left > right ? noise(seed, i, 4) * (left - 14 - side) : x + w + 14 + noise(seed, i, 4) * (right - 14 - side);
      const kind = noise(seed, i, 5) < 0.2 ? 'spring' : noise(seed, i, 6) < 0.35 + 0.4 * hard ? 'crumble' : 'solid';
      plates.push({ id: `${i}:1`, x: at, w: side, y, kind });
    }
  }
  const p = plates[plates.length - 1];
  const coin = noise(seed, i, 7) < 0.34 ? { id: i, x: p.x + p.w / 2, y: y + 22 } : null;
  return { y, plates, coin };
}

/**
 * Все ряды в полосе высот.
 *
 * @param {number} seed - Зерно башни.
 * @param {number} from - Нижняя граница по высоте.
 * @param {number} to - Верхняя граница.
 * @returns {Array<object>} Ряды, как из row().
 */
export function rows(seed, from, to) {
  const out = [];
  for (let i = Math.max(0, Math.floor(from / ROW)); i * ROW <= to; i++) out.push(row(seed, i));
  return out;
}
