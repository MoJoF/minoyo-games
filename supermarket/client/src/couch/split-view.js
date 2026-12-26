// Как экран делится между игроками. Чистая функция, px мира.

/** Компьютер и строительство требуют места: окно этого игрока шире, остальные встают столбиком рядом. */
const WIDE_SHARE = 2 / 3;

/**
 * @param {number} width
 * @param {number} height
 * @param {number} count  сколько игроков, 1–4
 * @param {number} [wide]  номер игрока за компьютером; -1 — никого
 * @returns {{ x: number, y: number, w: number, h: number }[]}
 */
export function splitView(width, height, count, wide = -1) {
  if (count < 2) return [{ x: 0, y: 0, w: width, h: height }];
  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  if (wide >= 0) {
    const bigW = Math.round(width * WIDE_SHARE);
    // Окно растёт от своего края экрана: слева сидящий остаётся слева.
    const left = wide % 2 === 0;
    const rows = count - 1;
    let row = 0;
    return Array.from({ length: count }, (_, i) => {
      if (i === wide) return { x: left ? 0 : width - bigW, y: 0, w: bigW, h: height };
      const top = Math.floor((height * row) / rows);
      row += 1;
      return { x: left ? bigW : 0, y: top, w: width - bigW, h: Math.floor((height * row) / rows) - top };
    });
  }
  if (count === 2) return [{ x: 0, y: 0, w: halfW, h: height }, { x: halfW, y: 0, w: width - halfW, h: height }];
  const top = [{ x: 0, y: 0, w: halfW, h: halfH }, { x: halfW, y: 0, w: width - halfW, h: halfH }];
  const y = halfH;
  const h = height - halfH;
  if (count === 3) return [...top, { x: 0, y, w: width, h }];
  return [...top, { x: 0, y, w: halfW, h }, { x: halfW, y, w: width - halfW, h }];
}
