// Титры: по карточке на каждого, кого встретили на лестнице. Зависят только от времени t, поэтому их можно листать.
import { T } from '../texts.js';
import { person } from './actors.js';
import { lay, outline, paint, rgb } from './draw.js';
import { LINE, wrap } from './font.js';
import { GOLD, INK, PAPER, RUST, middle, panel, rect } from './ui.js';

const EACH = 4.6, WALLS = ['#7f9c8c', '#7f8fa8', '#8c9270', '#6f9698', '#a8817d', '#b29a63', '#857a98', '#a7867f'];
export const CARDS = T.credits.length, LAST = CARDS * EACH + 6;
/** Когда начинается следующая карточка. */
export const nextCard = (t) => (Math.floor(t / EACH) + 1) * EACH;
const look = (who) => (/^p\d$/.test(who) ? +who[1] : who);
export function drawCredits(V, t, calm) {
  const n = Math.floor(t / EACH), u = (t % EACH) / EACH; if (n >= CARDS) { lay(V, null, 0, 0, rgb('#2c2a3a')); const k = V.w > 230 ? 4 : 3, y = Math.round(V.h / 2 - 46); T.title.forEach((s, i) => { middle(V, s, y + i * (k * 11) + k, INK, k); middle(V, s, y + i * (k * 11), i ? GOLD : PAPER, k); }); middle(V, T.thanks, y + k * 22 + 14, PAPER); T.menu.made.forEach((s, i) => middle(V, s, y + k * 22 + 34 + i * LINE, RUST)); return; }
  const c = T.credits[n], tall = V.h > V.w, wall = rgb(WALLS[n % WALLS.length]); lay(V, null, 0, 0, wall); const floor = Math.round(V.h * (tall ? 0.5 : 0.8)); for (let i = 0; i < V.w; i += 22) rect(V, i, 0, 1, floor, shade(wall)); rect(V, 0, floor, V.w, V.h - floor, rgb('#a39a90')); rect(V, 0, floor, V.w, 3, rgb('#77706e'));
  const k = Math.max(2.6, Math.min(4.4, (tall ? V.h * 0.3 : V.h * 0.62) / 36)), side = n % 2 && !tall ? 0.74 : 0.26, sx = tall ? V.w / 2 : V.w * side, sy = floor + 12, slide = calm ? 0 : Math.max(0, 1 - u * 6) * (side > 0.5 ? 90 : -90), people = c.who === 'sofa1' ? ['sofa1', 'sofa2'] : [look(c.who)];
  people.forEach((w, i) => { const X = sx + slide + (people.length > 1 ? (i ? 34 : -34) : 0), P = person(w, sy + X / 2, sy - X / 2, 0, 0.785, { still: true, hop: c.who === 'bday' ? t : 0, tss: c.who === 'nan', blink: (t + i) % 3 < 0.12 }, k * (people.length > 1 ? 0.8 : 1)); paint(V, P, i + 1); outline(V, P, i + 1); });
  const max = tall ? V.w - 40 : Math.min(190, V.w * 0.46), lines = wrap(c.s, max - 16), h = 24 + lines.length * LINE, x = tall ? 20 : Math.round(side > 0.5 ? V.w * 0.08 : V.w * 0.92 - max), y = tall ? floor + 34 : Math.round(V.h * 0.42 - h / 2); panel(V, x, y, max, h); middle(V, c.name, y + 7, RUST, 1, x + max / 2); rect(V, x + 10, y + 17, max - 20, 1, INK); lines.forEach((l, i) => middle(V, l, y + 22 + i * LINE, INK, 1, x + max / 2));
  for (let i = 0; i < CARDS; i++) rect(V, Math.round(V.w / 2 - (CARDS * 6) / 2 + i * 6), V.h - 10, 3, 3, i <= n ? GOLD : INK);
}
/** Чуть темнее: полоски обоев. */
const shade = (c) => (0xff000000 | (((c & 0xff) * 0.92) | 0) | ((((c >> 8) & 0xff) * 0.92) << 8) & 0xff00 | ((((c >> 16) & 0xff) * 0.92) << 16) & 0xff0000) >>> 0;
