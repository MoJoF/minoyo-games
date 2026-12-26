// Предыстория: объявление, звонок, двор, рояль. Вся сцена зависит только от времени t, поэтому по сети у всех идёт одинаково.
import { T } from '../texts.js';
import { width } from './font.js';
import { figure, lay, outline, paint, rgb, scene, shadows } from './draw.js';
import { cast, person } from './actors.js';
import { begin, spoken } from './sim.js';
import { DIM, GOLD, INK, PAPER, RUST, bubble, middle, panel, rect, text } from './ui.js';

const I = T.intro, dur = (l) => 1.3 + l.s.length * 0.06, sum = (a) => a.reduce((s, l) => s + dur(l), 0);
// когда начинается каждая часть
const NOTE = 0, CALL = 6.5, YARD = CALL + 1 + sum(I.call), MET = YARD + 4.6, OPEN = MET + sum(I.met) + 0.5, HUSH = OPEN + 1.6, BACK = HUSH + dur(I.reveal[0]) + 0.4, SHOUT = BACK + 2.2, NAME = SHOUT + dur(I.reveal[1]) + 0.4;
export const LONG = NAME + 2.6;
/** Что звучит: [когда, звук, что ему передать]. */
export const CUES = (() => { const out = [[4.6, 'tear'], [CALL + 0.05, 'ring'], [OPEN + 0.3, 'tarp'], [BACK + 1.2, 'put'], [NAME, 'done']]; let t = CALL + 1; for (const l of I.call) { out.push([t, 'voice', { who: l.w === 'host' ? 'host' : 0, len: l.s.length }]); t += dur(l); } t = MET; for (const l of I.met) { out.push([t, 'voice', { who: +l.w[1], len: l.s.length }]); t += dur(l); } out.push([SHOUT, 'voice', { who: 'host', len: I.reveal[1].s.length }]); return out.sort((a, b) => a[0] - b[0]); })();
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, line = (list, t) => { for (const l of list) { const d = dur(l); if (t < d) return t < 0 ? null : l; t -= d; } return null; };

export function drawCut(V, t, looks, calm, rude) { if (t < CALL) notice(V, t, calm); else if (t < YARD) phone(V, t - CALL, looks); else if (t < NAME) yard(V, t, looks, rude); else name(V, t - NAME); if (t > 1 && t < NAME) return true; return false; }

/** Столб с объявлениями крупно. Рука отрывает номер. */
function notice(V, t, calm) {
  lay(V, null, 0, 0, rgb('#8f9a94')); for (let i = 0; i < V.w; i += 26) rect(V, i, 0, 1, V.h, rgb('#879189')); const cx = V.w >> 1, w = Math.min(172, V.w - 24), h = 118, y = Math.round((V.h - h) / 2 - 6 + (calm ? 0 : Math.sin(t) * 0.8)), x = cx - (w >> 1), pole = Math.min(V.w, w + 34);
  rect(V, cx - pole / 2, 0, pole, V.h, rgb('#a3978a')); rect(V, cx - pole / 2, 0, 7, V.h, rgb('#8a7f76')); rect(V, cx + pole / 2 - 12, 0, 12, V.h, rgb('#b5a998')); rect(V, cx - pole / 2 - 1, 0, 1, V.h, INK); rect(V, cx + pole / 2, 0, 1, V.h, INK);
  I.notes.forEach((s, i) => { const nw = width(s) + 16, nx = i ? cx + 4 - (nw >> 2) : x - 6, ny = i ? y + h + 10 : y - 32; panel(V, nx, ny, nw, 26, rgb(i ? '#d8c9a4' : '#c9ccc0')); text(V, s, nx + 8, ny + 9, i ? RUST : INK); });
  rect(V, x + 3, y + 3, w, h, rgb('#6f665f')); panel(V, x, y, w, h); I.paper.forEach((s, i) => middle(V, s, y + 13 + i * 15, i === 1 ? RUST : INK)); rect(V, cx - 6, y - 3, 12, 6, rgb('#cfd6c8'));
  const n = 8, sw = Math.floor((w - 4) / n), pull = ease((t - 3.4) / 1.1), gone = ease((t - 4.6) / 1.2); for (let i = 0; i < n; i++) { const mine = i === 5, sx = x + 2 + i * sw, sy = y + h - 30 + (mine ? gone * 90 : 0), sl = 27; if (mine) rect(V, sx, y + h - 30, sw - 1, 29, rgb('#a3978a')); rect(V, sx, sy, sw - 1, sl, mine ? PAPER : rgb('#ddd2ba')); rect(V, sx + sw - 1, sy, 1, sl, DIM); for (let q = 0; q < 6; q++) rect(V, sx + (sw >> 1) - 2, sy + 4 + q * 3, 4 - (q % 2), 2, INK); }
  rect(V, x + 2, y + h - 31, w - 4, 1, DIM);
  const hx = x + 2 + 5 * sw + (sw >> 1), hy = y + h - 10 + (1 - pull) * 150 + gone * 90; rect(V, hx - 11, hy + 16, 26, 200, rgb('#b7604f')); rect(V, hx - 12, hy + 16, 1, 200, INK); rect(V, hx + 15, hy + 16, 1, 200, INK); panel(V, hx - 9, hy - 2, 22, 20, rgb('#d9a884')); panel(V, hx - 6, hy - 10, 6, 14, rgb('#d9a884')); panel(V, hx + 1, hy - 9, 6, 12, rgb('#cf9d7a'));
}
/** Разговор по телефону: слева грузчик, справа хозяйка в бигуди. */
function phone(V, t, looks) {
  lay(V, null, 0, 0, rgb('#74868a')); const tall = V.h > V.w, k = Math.max(2.6, Math.min(4.2, (tall ? V.h * 0.42 : V.h * 0.8) / 42)), l = line(I.call, t - 1);
  if (tall) rect(V, 0, V.h >> 1, V.w, V.h, rgb('#a9837d')); else for (let j = 0; j < V.h; j++) rect(V, (V.w >> 1) + 14 - (j * 28) / V.h, j, V.w, 1, rgb('#a9837d'));
  for (const [who, sx, sy] of tall ? [[0, V.w * 0.36, V.h * 0.46], [1, V.w * 0.62, V.h * 0.97]] : [[0, V.w * 0.25, V.h * 0.97], [1, V.w * 0.75, V.h * 0.97]]) {
    const talk = l && (l.w === 'host') === !!who, bob = talk ? Math.abs(Math.sin(t * 11)) * 1.6 : 0, Y = sy - bob, P = person(who ? 'host' : looks[0] ?? 0, Y + sx / 2, Y - sx / 2, 0, who ? 1.25 : 0.35, { still: true, phone: true, blink: (t + who * 1.3) % 3 < 0.12 }, k); paint(V, P, who + 1); outline(V, P, who + 1);
    if (tall && !who) rect(V, 0, V.h >> 1, V.w, V.h, rgb('#a9837d')); if (talk) bubble(V, l.s, sx, sy - 33 * k, { who: who ? T.who.host : T.heroes[looks[0] ?? 0], max: tall ? 150 : 120, keep: tall && who ? V.h >> 1 : 0 });
  }
  if (tall) rect(V, 0, (V.h >> 1) - 1, V.w, 2, INK); if (t < 1) middle(V, '♪', 12, PAPER, 2);
}
let S = null, shape = '';
/** Двор: все пришли, взяли по коробочке — и тут с грузовика сняли тент. */
function yard(V, t, looks, rude) {
  const team = [0, 1, 2, 3].map((i) => looks[i] ?? [0, 1, 2, 3].filter((q) => !looks.includes(q))[i - looks.length]).slice(0, Math.max(3, looks.length)); if (shape !== team.join()) { shape = team.join(); S = begin('yard', team.map((look, i) => ({ id: i + 1, look }))); }
  const u = ease((t - YARD) / 3.6), got = t > YARD + 3.8, open = t > OPEN, back = ease((t - BACK) / 1.1), l = line(I.met, t - MET), r = t >= HUSH ? line([I.reveal[0]], t - HUSH) : null, shout = t >= SHOUT ? I.reveal[1] : null, spots = [[214, 262], [246, 270], [262, 240], [232, 226]];
  S.men.forEach((m, i) => { const [x, y] = spots[i], from = [x + 150, y + 40 + i * 12], w = Math.min(1, u + 0.0001), move = u < 1 && u > 0; m.x = from[0] + (x - from[0]) * w; m.y = from[1] + (y - from[1]) * w; m.step = (1 - w) * 160; m.mx = move ? 1 : 0; m.a = move ? Math.atan2(y - from[1], x - from[0]) : open ? Math.atan2(246 - y, 100 - x) : Math.atan2(250 - y, 236 - x); m.item = got && i < 2 && !(i === 1 && back >= 1) ? i : -1; if (i === 1 && back > 0 && back < 1) m.a += 1.6; });
  S.items.forEach((q, i) => { if (q.kind !== 'box') return; const m = S.men[i], held = m.item === i; q.held = held ? m.id : -1; q.x = held ? m.x + Math.cos(m.a) * 8 : i ? 258 : 226; q.y = held ? m.y + Math.sin(m.a) * 8 : i ? 286 : 280; });
  const F = scene('yard'), tall = V.h > V.w, cx = tall ? -80 : -60, cy = tall ? 175 : 178; lay(V, F, Math.round(cx - V.w / 2), Math.round(cy - V.h / 2));
  const C = cast(S, t, {}); if (t < OPEN + 0.9) { const q = ease((t - OPEN) / 0.9), f = figure(101, 245 , 16 + q * 90, 0).box(0, 0, 15, 74, 50, 30, 'tarp').box(0, 0, 30.5, 76, 52, 2, 'leaf'); C.push({ parts: f.parts, solid: [f.parts[0]], id: C.length + 1 }); }
  shadows(V, C.flatMap((c) => c.solid)); for (const c of C) paint(V, c.parts, c.id); for (const c of C) outline(V, c.parts, c.id);
  const head = (i) => [S.men[i].x - S.men[i].y - V.ox, (S.men[i].x + S.men[i].y) / 2 - 32 - V.oy]; if (l) { const i = +l.w[1]; bubble(V, l.s, ...head(i), { who: T.heroes[S.men[i].look] }); } if (r) bubble(V, spoken(r, rude), ...head(1), {}); if (shout) bubble(V, shout.s, V.w / 2, 20, { who: T.who.host, max: 150, keep: 4 });
}
function name(V, t) { logo(V, Math.round(V.h / 2 - 24), t); }
/** Название: буквы падают на место, последняя строка чуть криво, как рояль. */
export function logo(V, y, t = 9) { if (t < 9) lay(V, null, 0, 0, rgb('#2c2a3a')); const k = V.w > 230 ? 4 : 3; T.title.forEach((s, i) => { const fall = Math.max(0, 1 - (t - i * 0.35) * 4) * 60, Y = y + i * (k * 11) - fall; if (t < i * 0.35) return; middle(V, s, Y + k, INK, k); middle(V, s, Y, i ? GOLD : PAPER, k); }); }
