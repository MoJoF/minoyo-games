// Лицо карточки в AR: заметка, нарисованная на холсте. Он же становится текстурой.

import { TEXTS } from '../../texts.js';
import { safeUrl } from '../../data/schema.js';
import { caption, progress } from '../notes/query.js';
import { CARD } from './arrangement.js';

const PIXELS = 3200, PAD = 36, INK = '#17211e';   // пикселей на метр: 640 на обычную карточку
const FONT = 'ui-rounded, "SF Pro Rounded", Roboto, "Segoe UI", system-ui, sans-serif';

const pale = (hex) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + 255 * 0.45)).join(' ')})`;

/**
 * Делит текст на строки по ширине. Слово, которое не помещается целиком, рвётся.
 * @param {(text: string) => number} measure ширина строки
 * @returns {string[]} не больше limit строк; у обрезанного текста в конце многоточие
 */
export function wrap(text, measure, width, limit) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && measure(`${line} ${word}`) <= width) { line += ` ${word}`; continue; }
      if (line) lines.push(line);
      while (measure(word) > width && word.length > 1 && lines.length <= limit) { let n = word.length - 1; while (n > 1 && measure(word.slice(0, n)) > width) n -= 1; lines.push(word.slice(0, n)); word = word.slice(n); }
      line = word;
      if (lines.length > limit) break;
    }
    lines.push(line); if (lines.length > limit) break;
  }
  while (lines.length && !lines.at(-1)) lines.pop();
  if (lines.length <= limit) return lines;
  const kept = lines.slice(0, limit); let last = kept[limit - 1] ?? '';
  while (last && measure(`${last}…`) > width) last = last.slice(0, -1);
  if (limit > 0) kept[limit - 1] = `${last.trimEnd()}…`;
  return kept;
}

/**
 * @param {object} note
 * @param {'compact'|'standard'|'expanded'} size
 * @param {{image?: ImageBitmap|null}} [options]
 * @returns {{canvas: HTMLCanvasElement, rows: {id: string, top: number, bottom: number}[]}} rows — пункты списка, на которые можно нажать; от 0 до 1 сверху вниз
 */
export function drawFace(note, size, { image = null } = {}) {
  const canvas = document.createElement('canvas'), width = Math.round(CARD[size].width * PIXELS), height = Math.round(CARD[size].height * PIXELS), rows = [];
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d'), inner = width - PAD * 2; let y = PAD;
  c.fillStyle = pale(note.color); c.fillRect(0, 0, width, height); c.fillStyle = INK; c.textBaseline = 'top';
  const write = (text, pixels, weight, limit, { alpha = 1, x = PAD, room = inner, strike = false } = {}) => {
    c.font = `${weight} ${pixels}px ${FONT}`; c.globalAlpha = alpha; const step = pixels * 1.32, lines = wrap(text, (t) => c.measureText(t).width, room, Math.min(limit, Math.floor((height - PAD - y) / step + 0.15)));
    for (const line of lines) { c.fillText(line, x, y); if (strike) c.fillRect(x, y + pixels * 0.52, c.measureText(line).width, 3); y += step; }
    c.globalAlpha = 1;
  };
  const { title, rest } = caption(note), compact = size === 'compact';
  write(title || TEXTS.card.untitled, compact ? 48 : 44, 650, compact ? 2 : size === 'standard' ? 2 : 3, { alpha: title ? 1 : 0.7 });
  if (compact) {
    if (note.type === 'checklist' && note.items.length) { const { done, total } = progress(note.items); write(TEXTS.card.progress(done, total), 34, 500, 1, { alpha: 0.75 }); }
    return { canvas, rows };
  }
  y += 14;
  if (note.type === 'image' && image) {
    const tall = height - PAD - y - (rest ? 100 : 0), k = Math.max(inner / image.width, tall / image.height), w = inner / k, h = tall / k;
    c.save(); c.beginPath(); c.roundRect(PAD, y, inner, tall, 22); c.clip(); c.drawImage(image, (image.width - w) / 2, (image.height - h) / 2, w, h, PAD, y, inner, tall); c.restore(); y += tall + 14;
  }
  if (note.type === 'link' && note.title && note.url) { const url = safeUrl(note.url); write(url ? new URL(url).hostname : note.url, 34, 500, 1, { alpha: 0.75 }); y += 8; }
  if (note.type === 'checklist') {
    const items = note.items.filter((item) => item.text), step = 62, fit = Math.floor((height - PAD - y) / step), shown = items.length > fit ? items.slice(0, fit - 1) : items;
    for (const item of shown) {
      const top = y; c.lineWidth = 4; c.strokeStyle = INK; c.beginPath(); c.roundRect(PAD + 2, y + 6, 34, 34, 9); c.stroke();
      if (item.done) { c.fill(); c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(PAD + 10, y + 23); c.lineTo(PAD + 17, y + 31); c.lineTo(PAD + 29, y + 15); c.stroke(); }
      write(item.text, 36, 500, 1, { x: PAD + 54, room: inner - 54, alpha: item.done ? 0.65 : 1, strike: item.done });
      rows.push({ id: item.id, top: (top - 6) / height, bottom: (top + step - 6) / height }); y = top + step;
    }
    if (items.length > shown.length) write(TEXTS.ar.moreItems(items.length - shown.length), 32, 500, 1, { alpha: 0.75 });
  } else if (rest) write(rest, 36, 450, 99);
  return { canvas, rows };
}
