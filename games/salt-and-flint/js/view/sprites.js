// Загрузка рисунков и перекраска в цвета сторон.
import { BUILDINGS, UNITS } from '../data/rules.js';

/** Цвета стороны на рисунках и то, чем их заменить. Первая сторона остаётся синей. */
const CLOTH = ['#24406e', '#3a6fb0', '#5790c8', '#7fb2e0'];
/** Сторона кадра человека. */
export const PERSON = 48;
export const SIDES = [CLOTH, ['#6e2433', '#b0413e', '#c9655a', '#e28a6a']];

/**
 * Цвет из записи #rrggbb.
 * @param {string} hex - Цвет.
 * @returns {number[]} Красный, зелёный, синий от 0 до 255.
 */
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Меняет цвета в пикселях, не трогая исходник.
 * @param {Uint8ClampedArray} data - Пиксели RGBA.
 * @param {string[]} from - Какие цвета заменить.
 * @param {string[]} to - На какие, в том же порядке.
 * @returns {Uint8ClampedArray} Новые пиксели.
 */
export function recolor(data, from, to) {
  const out = new Uint8ClampedArray(data), map = new Map(from.map((c, i) => [rgb(c).join(), rgb(to[i])]));
  for (let i = 0; i < out.length; i += 4) { const hit = out[i + 3] && map.get(`${out[i]},${out[i + 1]},${out[i + 2]}`); if (hit) { out[i] = hit[0]; out[i + 1] = hit[1]; out[i + 2] = hit[2]; } }
  return out;
}

export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function load(name) {
  return new Promise((done, fail) => { const img = new Image(); img.onload = () => done(img); img.onerror = () => fail(new Error(`не загрузилась картинка ${name}`)); img.src = new URL(`../../assets/${name}.png`, import.meta.url).href; });
}
function copy(img, colors, flip = false, frame = img.width) {
  const c = makeCanvas(img.width, img.height), g = c.getContext('2d', { willReadFrequently: true });
  if (flip) for (let x = 0; x < img.width; x += frame) { g.save(); g.translate(x + frame, 0); g.scale(-1, 1); g.drawImage(img, x, 0, frame, img.height, 0, 0, frame, img.height); g.restore(); }
  else g.drawImage(img, 0, 0);
  if (colors !== CLOTH) { const p = g.getImageData(0, 0, c.width, c.height); p.data.set(recolor(p.data, CLOTH, colors)); g.putImageData(p, 0, 0); }
  return c;
}

/**
 * Загружает всё. У зданий и людей по рисунку на сторону, у людей ещё и отражённые.
 * @returns {Promise<object>} { ground, decor, spruce, rock, icons, flags: [сторона], buildings: { вид: [сторона] }, units: { вид: [сторона][0 вправо, 1 влево] }, masks }
 */
export async function loadSprites() {
  const kinds = Object.keys(BUILDINGS).filter((k) => k !== 'road'), people = Object.keys(UNITS), names = ['ground', 'decor', 'spruce', 'rock', 'icons', 'flag', ...kinds, ...people];
  const got = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)]))), masks = {};
  for (const kind of kinds) { const img = got[kind], g = makeCanvas(img.width, img.height).getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const { data } = g.getImageData(0, 0, img.width, img.height); masks[kind] = { w: img.width, h: img.height, at: (x, y) => x >= 0 && y >= 0 && x < img.width && y < img.height && data[(y * img.width + x) * 4 + 3] > 0 }; }
  return {
    ground: got.ground, decor: got.decor, flags: SIDES.map((s) => copy(got.flag, s)), spruce: got.spruce, rock: got.rock, icons: got.icons, masks,
    buildings: Object.fromEntries(kinds.map((k) => [k, SIDES.map((s) => copy(got[k], s))])),
    units: Object.fromEntries(people.map((k) => [k, SIDES.map((s) => [copy(got[k], s), copy(got[k], s, true, PERSON)])])),
  };
}
