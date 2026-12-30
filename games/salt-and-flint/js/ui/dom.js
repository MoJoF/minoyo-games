// Мелочи для панелей: элемент, кнопка, значок.
import { makeCanvas } from '../view/sprites.js';

/** Номера значков в assets/icons.png. */
export const ICON = { wood: 0, food: 1, coins: 2, people: 3, army: 4, build: 5, spearman: 6, archer: 7, stop: 8, raze: 9, attack: 10, raid: 11, pause: 12, play: 13, menu: 14, cancel: 15, accept: 16, move: 17, unhire: 18 };

export function el(tag, name = '', text = '') { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e; }
export function icon(name) { const e = el('i', 'icon'); e.style.setProperty('--n', ICON[name]); e.setAttribute('aria-hidden', 'true'); return e; }
/**
 * Кнопка: либо значок, либо текст, вместе они не бывают (правило автора). У кнопки со значком text становится названием для подсказки и чтения с экрана.
 * key нужен, чтобы вернуть на неё выбор после перерисовки панели.
 */
export function button(key, text, onclick, { pic = null, name = '', title = '' } = {}) {
  const b = el('button', name); b.type = 'button'; b.dataset.key = key; if (pic) { b.append(pic); label(b, text, title); } else { b.append(el('span', '', text)); if (title) b.title = title; } b.onclick = onclick; return b;
}
/** Название кнопки со значком: его читает экранный диктор и показывает строка подсказки. title — пояснение, если оно нужно. */
export function label(b, text, title = '') { b.setAttribute('aria-label', title ? `${text}. ${title}` : text); }
/** Меняет значок и название кнопки, если они другие. */
export function reface(b, name, text) { if (b.getAttribute('aria-label') === text) return; b.firstChild.style.setProperty('--n', ICON[name]); label(b, text); }
/** Кнопка и строка под ней: название, цена. */
export function captioned(b, ...lines) { const box = el('div', 'item'); box.append(b, ...lines); return box; }
/** Картинка для карточки: рисунок целиком, вписанный в квадрат без сглаживания. */
export function thumb(img, box, [sx, sy, w, h] = [0, 0, img.width, img.height]) {
  const c = makeCanvas(box, box), g = c.getContext('2d'), k = Math.min(1, box / w, box / h); c.className = 'thumb'; c.setAttribute('aria-hidden', 'true'); g.imageSmoothingEnabled = k < 1;
  g.drawImage(img, sx, sy, w, h, Math.round((box - w * k) / 2), Math.round((box - h * k) / 2), Math.round(w * k), Math.round(h * k)); return c;
}
