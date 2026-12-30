// Загрузка рисунков, увеличение вдвое и перекраска в цвета сторон.
import { BUILDINGS, UNITS } from '../data/rules.js';

/** Цвета стороны на рисунках: тёмный, основной, мягкий, светлый. Рисунки сделаны в синем, остальные стороны перекрашиваются. */
const CLOTH = ['#14307a', '#2160e8', '#3fa9ff', '#bfe9ff'];
export const SIDES = [CLOTH, ['#6b0f2e', '#e0234e', '#ff6178', '#ffc9cc'], ['#6b4208', '#e69a0c', '#ffcf3a', '#fff2b0'], ['#0c5236', '#17b566', '#58f59b', '#d2ffdf']];
/** Во сколько раз игра увеличивает рисунки: они хранятся в микро-размере, а все размеры в коде уже увеличенные. */
export const GROW = 2;

/** Кадры людей и машин: size — сторона кадра, feet — ряд, на котором стоят, fallen — кадр упавшего или обломков. */
const PERSON = { size: 48, feet: 43, fallen: 12 };
export const FRAMES = { ram: { size: 96, feet: 72, fallen: 8 }, trebuchet: { size: 128, feet: 98, fallen: 9 } };
export const frameSize = (kind) => FRAMES[kind] ?? PERSON;
/** Сколько разных секций в рисунке: стена и частокол не повторяют один и тот же кусок. */
export const SECTIONS = { wall: 3, palisade: 3 };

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
  return new Promise((done, fail) => { const img = new Image(); img.onload = () => { const c = makeCanvas(img.width * GROW, img.height * GROW), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height); done(c); }; img.onerror = () => fail(new Error(`не загрузилась картинка ${name}`)); img.src = new URL(`../../assets/${name}.png`, import.meta.url).href; });
}
function copy(img, colors, { flip = 0, from = 0, w = img.width } = {}) {
  const c = makeCanvas(w, img.height), g = c.getContext('2d', { willReadFrequently: true });
  if (flip) for (let x = 0; x < w; x += flip) { g.save(); g.translate(x + flip, 0); g.scale(-1, 1); g.drawImage(img, x, 0, flip, img.height, 0, 0, flip, img.height); g.restore(); }
  else g.drawImage(img, from, 0, w, img.height, 0, 0, w, img.height);
  if (colors !== CLOTH) { const p = g.getImageData(0, 0, c.width, c.height); p.data.set(recolor(p.data, CLOTH, colors)); g.putImageData(p, 0, 0); }
  return c;
}
/** Готовит рисунок один раз, при первой просьбе: сторон четыре, а нужны не все. */
function once(make) { const kept = new Map(); return (...args) => { const key = args.join('|'); let v = kept.get(key); if (!v) { v = make(...args); kept.set(key, v); } return v; }; }
function maskOf(img, w) { const g = makeCanvas(w, img.height).getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const { data } = g.getImageData(0, 0, w, img.height); return { w, h: img.height, at: (x, y) => x >= 0 && y >= 0 && x < w && y < img.height && data[(y * w + x) * 4 + 3] > 0 }; }

/** Рисунки, которые не меняют цвет: земля, растения, скалы, значки. */
const PLAIN = ['ground', 'sands', 'cliff', 'decor', 'wild', 'spruce', 'oak', 'palm', 'rock', 'sandrock', 'ironrock', 'crag', 'sails', 'icons'];

/**
 * Загружает всё.
 * @returns {Promise<object>} Рисунки из PLAIN под своими именами и четыре функции:
 *   building(вид, сторона, секция = 0) — рисунок здания; flag(сторона) — лист полотнища; unit(вид, сторона) — [лист вправо, лист влево]; mask(вид) — непрозрачные пиксели здания { w, h, at(x, y) } или null.
 */
export async function loadSprites() {
  const kinds = Object.keys(BUILDINGS).filter((k) => k !== 'road'), names = [...PLAIN, 'flag', ...kinds, ...Object.keys(UNITS)], got = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)]))), wide = (kind) => got[kind].width / (SECTIONS[kind] ?? 1);
  return {
    ...Object.fromEntries(PLAIN.map((n) => [n, got[n]])),
    building: once((kind, side, section = 0) => copy(got[kind], SIDES[side], { from: section * wide(kind), w: wide(kind) })),
    flag: once((side) => copy(got.flag, SIDES[side])),
    unit: once((kind, side) => [copy(got[kind], SIDES[side]), copy(got[kind], SIDES[side], { flip: frameSize(kind).size })]),
    mask: once((kind) => (kind === 'road' ? { w: 0, h: 0, at: () => false } : maskOf(got[kind], wide(kind)))),
  };
}
