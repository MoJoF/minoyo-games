// Палитры в файлах: GIMP (.gpl), список кодов (.hex) и JASC (.pal). И порядок цветов.
import { parseHex, toHex, toHsv } from './color.js';

/**
 * Читает палитру из текста. Вид файла узнаёт по содержимому.
 * @param {string} text содержимое файла
 * @returns {string[] | null} цвета без повторов, не больше 256; null, если это не палитра
 */
export function readPalette(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const triples = /^(GIMP Palette|JASC-PAL)$/.test(lines[0] ?? '');
  const colors = lines.flatMap((line) => {
    if (!triples) return parseHex(line) ? [toHex(parseHex(line))] : /^[;#]/.test(line) ? [] : [null];
    const numbers = line.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(\s|$)/)?.slice(1, 4).map(Number);
    return numbers?.every((n) => n < 256) ? [toHex(numbers)] : [];     // остальное это заголовок: имя, столбцы, число цветов
  });
  return colors.length && !colors.includes(null) ? [...new Set(colors)].slice(0, 256) : null;
}

/** Палитра для GIMP, Aseprite, Krita и Inkscape. Прозрачность этот формат не хранит. */
export function writeGpl(name, colors) {
  const rows = colors.map((color) => `${parseHex(color).slice(0, 3).map((n) => String(n).padStart(3)).join(' ')}\t${color.slice(1, 7)}`);
  return `GIMP Palette\nName: ${name}\nColumns: 8\n#\n${rows.join('\n')}\n`;
}

/** Расставляет цвета: прозрачные и серые впереди, потом по тону, внутри тона от тёмного к светлому. */
export function sortColors(colors) {
  const keyOf = (color) => {
    const rgba = parseHex(color), [hue, saturation, value] = toHsv(rgba);
    return [rgba[3] ? 1 : 0, saturation < 12 ? -1 : Math.floor(((hue + 15) % 360) / 30), value];
  };
  return colors.map((color) => ({ color, key: keyOf(color) })).sort((a, b) => a.key.map((n, i) => n - b.key[i]).find((n) => n) ?? 0).map(({ color }) => color);
}
