// Как достижения выглядят: окошко снизу справа и список в меню. Что за них считается — feats.js, слова — TEXT.feats
import { FEATS, gained, progress } from './feats.js';
import { DIM, GOLD, INK } from './menu.js';
import { scrolled } from './journal.js';
import { hint } from './hints.js';
import { TEXT } from './text.js';
import { clamp } from './math.js';

const ART = { tale: ['.===.', '[|#|]', "'==='"], fight: [' \\ / ', '  X  ', ' / \\ '], road: ['  _  ', ' /#\\ ', '/_#_\\'], hide: ['.---.', '|- -|', "'-v-'"], many: [' \\|/ ', '--*--', ' /|\\ '] };
const TINT = { tale: [255, 170, 90], fight: [255, 110, 120], road: [150, 235, 160], hide: [200, 160, 255], many: [250, 200, 96] };
export const POP = { rise: 0.35, stay: 5, fall: 0.4 };   // выезжает, стоит, уезжает — секунды
export const POP_LIFE = POP.rise + POP.stay + POP.fall;

/** Окошко «достижение»: g.feat = { id, t } или { many, t }. T — раскладка кнопок на экране: окошко встаёт так, чтобы их не закрыть. */
export function drawMedal({ ui, g, W, H, ux, uy }, T, talk) {   // talk — внизу идёт разговор: окошко спускается сверху
  const f = g.feat; if (!f) return; const N = TEXT.feats, [name, how] = f.many ? [N.many(f.many), N.look] : N.list[f.id], kind = f.many ? 'many' : FEATS[f.id].kind;
  const bw = Math.min(W - 2, Math.max(N.got.length, name.length, how.length) + 12), k = Math.min(clamp(f.t / POP.rise, 0, 1), clamp((POP_LIFE - f.t) / POP.fall, 0, 1)), ease = 1 - (1 - k) ** 3, shine = f.t < 1.4 ? f.t / 1.4 * (bw + 10) - 5 : -99;
  let x = W - bw - 1, y = talk ? Math.round(5 * ease) - 5 : H - Math.round(5 * ease), slide = 0, low = 0;   // low — без первой строки: пониже
  if (T) {   // на телефоне в углу кнопки: лёжа окошко встаёт левее них, стоя — выше
    const own = T.buttons.filter((b) => !['pause', 'book', 'heal'].includes(b.id)), left = Math.floor(Math.min(...own.map((b) => b.x - b.r)) / ux), free = left - bw - 1, stick = Math.ceil((T.stick.x + T.stick.r) / ux);
    if (free >= stick) x = free; else { low = 1; y = Math.max(1, Math.floor(Math.min(...own.map((b) => b.y - b.r)) / uy) - 4); slide = Math.round((bw + 2) * (1 - ease)); }
  }
  x += slide; const edge = '+' + '-'.repeat(bw - 2) + '+', warm = (i) => (Math.abs(i - shine) < 4 ? [255, 246, 214] : TINT[kind].map((v) => v * 0.72));
  const bh = 5 - low, art = low ? [ART[kind][0], ART[kind][2]] : ART[kind];
  for (let j = 0; j < bh; j++) { const s = j === 0 || j === bh - 1 ? edge : '|' + ' '.repeat(bw - 2) + '|'; ui.text(x, y + j, s, TINT[kind].map((v) => v * 0.72), 0.94); }
  for (const j of [0, bh - 1]) for (let i = 0; i < bw; i++) if (Math.abs(i - shine) < 4) ui.text(x + i, y + j, edge[i], warm(i), 0.94);   // блик бежит по рамке
  art.forEach((s, i) => ui.text(x + 2, y + 1 + i, s, TINT[kind], 0.94)); if (!low) ui.text(x + 9, y + 1, N.got, DIM, 0.94); ui.text(x + 9, y + 2 - low, name, GOLD, 0.94); ui.text(x + 9, y + 3 - low, how.length > bw - 11 ? how.slice(0, bw - 12) + '…' : how, INK, 0.94);
}

/** Список в меню: полученные светятся, у остальных видно, сколько осталось; скрытые не рассказывают о себе. */
export function drawMedals(C, y0 = 0) {
  const { ui, g, W, H, ux, uy, mid, box } = C, N = TEXT.feats, F = g.feats, all = Object.keys(FEATS), have = gained(F), bw = Math.min(W, 78), x = Math.floor((W - bw) / 2), y = Math.max(C.top || 0, y0), bh = H - y, bars = Math.min(24, bw - 30);
  box(x, y, bw, bh, 0.9); mid(y + 1, N.title, GOLD); const n = Math.round(bars * have / all.length); mid(y + 2, `[${'#'.repeat(n)}${'.'.repeat(bars - n)}] ${N.head(have, all.length)}`, DIM); g.rows = ['Back']; g.cur = 0;
  const lines = []; let last = '';
  for (const id of all) {
    const kind = FEATS[id].kind, got = F.got[id], P = !got && progress(F, id), [name, how] = kind === 'hide' && !got ? N.secret : N.list[id]; if (kind !== last) { lines.push([0, '', DIM], [0, N.kinds[kind], TINT[kind]]); last = kind; }
    lines.push([2, `${got ? '[#]' : '[ ]'} ${name}${P && P[0] ? `  ${N.count(...P)}` : ''}`, got ? GOLD : INK], [6, how, got ? [190, 176, 150] : DIM]);
  }
  g.bar = null; g.page0 = bh - 7; scrolled({ ui, g, L: x + 3, IW: bw - 6, top: y + 4, rows: bh - 7, ux, uy }, lines);
  const shut = g.touch ? `[  ${TEXT.menu.back}  ]` : hint(N.close, g); mid(y + bh - 2, shut, g.over === 'Back' ? GOLD : INK); g.taps.push({ x: x * ux, y: (y + bh - 3) * uy, w: bw * ux, h: 3 * uy, key: 'Back' });
}
