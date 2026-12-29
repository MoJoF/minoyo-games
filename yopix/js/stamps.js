// Кисть-картинка: её вырезают из рисунка и рисуют ею, как карандашом.

export const MAX_STAMP = 64;
/** С этой буквы начинаются буквы цветов: дальше идут тысячи знаков подряд, хватит на любую кисть. */
const FIRST = 0x4e00;

/**
 * Готовит кисть из скопированных пикселей.
 * @param {{rect: {width: number, height: number}, pixels: Uint8ClampedArray}} picture
 * @returns {{rows: string[], legend: Record<string, string>} | null} поля команды draw_brush; null, если картинка больше 64×64
 */
export function toStamp({ rect: { width, height }, pixels }) {
  if (Math.max(width, height) > MAX_STAMP) return null;
  const letters = new Map(), rows = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4, color = `#${[...pixels.subarray(at, at + 4)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      if (!pixels[at + 3]) { row += '.'; continue; }
      if (!letters.has(color)) letters.set(color, String.fromCharCode(FIRST + letters.size));
      row += letters.get(color);
    }
    rows.push(row);
  }
  return { rows, legend: Object.fromEntries([...letters].map(([color, letter]) => [letter, color])) };
}

/** Размер кисти: [ширина, высота]. */
export const stampSize = ({ rows }) => [Math.max(...rows.map((row) => row.length)), rows.length];
