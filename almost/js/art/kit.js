// Инструменты рисования: гладкие контуры по точкам, объёмные формы, пряди, складки. Всё рисует код, файлов картинок нет.
// Точка — [x, y]; третье число 1 — острый угол, без него линия проходит через точку плавно.

/** Гладкий путь через точки. */
export function path(pts, open = false) {
  const p = new Path2D(), n = pts.length, at = (i) => (open ? pts[Math.max(0, Math.min(n - 1, i))] : pts[((i % n) + n) % n]), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) || 1e-6;
  const lean = (i) => { const a = at(i - 1), b = at(i), c = at(i + 1); if (b[2]) return null; const s = D(a, b) + D(b, c); return [(c[0] - a[0]) / s, (c[1] - a[1]) / s]; };
  p.moveTo(pts[0][0], pts[0][1]); for (let i = 0; i < (open ? n - 1 : n); i++) { const a = at(i), b = at(i + 1), d = D(a, b) / 3, u = lean(i) || [(b[0] - a[0]) / (3 * d), (b[1] - a[1]) / (3 * d)], v = lean(i + 1) || [(b[0] - a[0]) / (3 * d), (b[1] - a[1]) / (3 * d)]; p.bezierCurveTo(a[0] + u[0] * d, a[1] + u[1] * d, b[0] - v[0] * d, b[1] - v[1] * d, b[0], b[1]); }
  if (!open) p.closePath(); return p;
}
/** Половина симметричной фигуры (справа, сверху вниз, концы на x = 0) → целая. */
export const both = (half) => [...half, ...half.slice(1, -1).reverse().map(([x, y, c]) => [-x, y, c])];
/** То же место, но отражённое, сдвинутое или увеличенное. */
export const move = (pts, dx = 0, dy = 0, sx = 1, sy = sx) => pts.map(([x, y, ...r]) => [x * sx + dx, y * Math.abs(sy) + dy, ...r]);

/** Точки кривой через опорные: [x, y, ширина] → n равных шагов. */
export function along(pts, n) {
  const R = [], m = pts.length - 1; for (let k = 0; k <= n; k++) { const f = k / n * m, i = Math.min(m - 1, Math.floor(f)), t = f - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(m, i + 2)]; R.push([0, 1, 2].map((q) => { const A = a[q] ?? 0, B = b[q] ?? 0, C = c[q] ?? 0, E = d[q] ?? 0; return 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - E) * t * t + (3 * B - A - 3 * C + E) * t * t * t); })); } return R;
}
/** Труба: рука, нога, рукав. pts — [x, y, полуширина]. round — скруглить конец, 2 — оба конца. */
export function tube(pts, round = true) {
  const L = along(pts, pts.length * 5), A = [], B = []; L.forEach(([x, y, w], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; A.push([x + nx * w, y + ny * w]); B.push([x - nx * w, y - ny * w]); });
  const p = new Path2D(); A.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x, y)); const [ex, ey, ew] = L[L.length - 1], [px, py] = L[L.length - 2], an = Math.atan2(ey - py, ex - px); if (round) p.arc(ex, ey, Math.abs(ew), an + Math.PI / 2, an - Math.PI / 2, true); B.reverse().forEach(([x, y]) => p.lineTo(x, y)); if (round === 2) { const [sx, sy, sw] = L[0], [qx, qy] = L[1], a0 = Math.atan2(qy - sy, qx - sx); p.arc(sx, sy, Math.abs(sw), a0 - Math.PI / 2, a0 + Math.PI / 2, true); } p.closePath(); return p;
}
/** Сужающаяся прядь или складка: шире всего на доле belly, к концу острая. */
export function taper(pts, w, belly = 0.35, start = 0.4) {
  const L = along(pts, 14), n = L.length - 1; return tubeOf(L.map(([x, y], i) => { const t = i / n, k = t < belly ? start + (1 - start) * Math.sin(t / belly * Math.PI / 2) : 1 - ((t - belly) / (1 - belly)) ** 1.7; return [x, y, Math.max(0.05, w * k)]; }));
}
function tubeOf(L) { const A = [], B = []; L.forEach(([x, y, w], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; A.push([x + nx * w, y + ny * w]); B.push([x - nx * w, y - ny * w]); }); const p = new Path2D(); A.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x, y)); B.reverse().forEach(([x, y]) => p.lineTo(x, y)); p.closePath(); return p; }

export const oval = (x, y, rx, ry = rx, r = 0) => { const p = new Path2D(); p.ellipse(x, y, Math.abs(rx), Math.abs(ry), r, 0, Math.PI * 2); return p; };
/** Плавный переход цвета: [доля, цвет]. */
export const blend = (g, x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v)); return q; };
export const glow = (g, x, y, r, a, b) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
export const fill = (g, p, c) => { g.fillStyle = c; g.fill(p); };
export const ink = (g, p, c, w = 1.4) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.stroke(p); };
export const line = (g, pts, c, w = 1.2) => ink(g, path(pts, true), c, w);
/** Рисовать только внутри контура. */
export function within(g, p, f) { g.save(); g.clip(p); f(); g.restore(); }
/** Тень по краю: всё внутри контура, кроме него же, сдвинутого на (dx, dy). */
export function edge(g, p, c, dx, dy) { g.save(); g.clip(p); const q = new Path2D(); q.rect(-2000, -2000, 4000, 4000); q.addPath(p, new DOMMatrix([1, 0, 0, 1, dx, dy])); g.fillStyle = c; g.fill(q, 'evenodd'); g.restore(); }
/** Объёмная форма: цвет, мягкая и плотная тень справа, светлая кромка слева, контур. C — { base, shade, deep, light, line }. */
export function solid(g, p, C, { d = 5, lw = 1.1, dy = -1, base = C.base } = {}) {
  fill(g, p, base); if (C.shade) { g.globalAlpha = 0.45; edge(g, p, C.shade, -d * 1.5, dy * 1.4); g.globalAlpha = 0.85; edge(g, p, C.shade, -d * 0.85, dy); g.globalAlpha = 1; } if (C.deep) { g.globalAlpha = 0.7; edge(g, p, C.deep, -d * 0.35, dy * 0.6); g.globalAlpha = 1; } if (C.light) { g.globalAlpha = 0.55; edge(g, p, C.light, d * 0.3, -dy * 0.7); g.globalAlpha = 1; } if (lw) ink(g, p, C.line, lw);
}
/** Прядь волос: переход от корня к кончику, контур и пара тонких линий внутри. */
export function lock(g, pts, w, H, { belly = 0.35, start = 0.5, lw = 1.1, tone = 0, fine = 1 } = {}) {
  const p = taper(pts, w, belly, start), a = pts[0], b = pts[pts.length - 1]; fill(g, p, blend(g, a[0], a[1], b[0], b[1], tone > 0 ? H.mid : H.top, tone > 0 ? H.low : H.mid, tone > 0 ? H.deep : H.low)); g.globalAlpha = 0.5; edge(g, p, H.low, -w * 0.5, 0); g.globalAlpha = 1; ink(g, p, H.line, lw);
  if (fine) within(g, p, () => { g.globalAlpha = 0.55; for (const k of [-0.35, 0.3]) fill(g, taper(pts.map(([x, y], i) => [x + w * k * (1 - i / pts.length), y]), w * 0.1, 0.4, 0.1), k < 0 ? H.shine : H.low); g.globalAlpha = 1; });
}
export const fold = (g, pts, w, c, a = 1) => { g.globalAlpha = a; fill(g, taper(pts, w, 0.4, 0.1), c); g.globalAlpha = 1; };

// ---------------------------------------------------------------- тонкая работа: мягкие тени, ткань, волосы
/** Своё зерно случайности для каждого рисунка: одно и то же место всегда выглядит одинаково. */
export function dice(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Рука, нога, рукав вдоль оси: L — [высота, сколько внутрь, сколько наружу]; s — в какую сторону наружу (1 вправо). */
export const limb = (L, s = 1, sharp = false) => path([...L.map(([y, a, b]) => [s * b, y]), ...L.slice().reverse().map(([y, a]) => [-s * a, y])].map((p, i, A) => (sharp && (i === 0 || i === A.length - 1 || i === L.length - 1 || i === L.length) ? [...p, 1] : p)));
/** Мягкая тень от края: n тонких слоёв, каждый чуть глубже. */
export function soft(g, p, c, dx, dy, a = 0.7, n = 6) { g.save(); g.globalAlpha = 1 - (1 - a) ** (1 / n); for (let i = 1; i <= n; i++) edge(g, p, c, dx * i / n, dy * i / n); g.restore(); }
/** Округлая форма: мягкая тень справа и снизу, свет слева сверху, тонкий контур. C — { base, shade, deep, light, line }. */
export function form(g, p, C, { d = 6, lw = 0.9, base = C.base, dark = 0.85, lit = 0.6 } = {}) {
  fill(g, p, base); soft(g, p, C.shade, -d * 1.7, -d * 0.35, dark); if (C.deep) soft(g, p, C.deep, -d * 0.55, -d * 0.12, 0.6, 3); soft(g, p, C.shade, d * 0.35, 0, 0.35, 2); if (C.light) { g.save(); g.clip(p); soft(g, p, C.light, d * 0.5, d * 0.3, lit * 0.5, 3); g.restore(); } if (lw) ink(g, p, C.line, lw);
}
/** Складка ткани: широкая мягкая тень, тёмная глубина и светлый гребень рядом. */
export function crease(g, pts, w, C, a = 1) { g.save(); g.globalAlpha = 0.38 * a; fill(g, taper(pts, w * 1.7, 0.4, 0.1), C.shade); g.globalAlpha = 0.8 * a; fill(g, taper(pts, w * 0.8, 0.4, 0.1), C.shade); g.globalAlpha = 0.7 * a; fill(g, taper(pts, w * 0.32, 0.4, 0.1), C.deep || C.shade); if (C.light) { g.globalAlpha = 0.5 * a; fill(g, taper(pts.map(([x, y]) => [x - w * 0.35, y - w * 1.25]), w * 0.5, 0.45, 0.1), C.light); } g.restore(); }
/** Пятно тени без краёв: под подбородком, под полой, в сгибе. */
export function dusk(g, x, y, rx, ry, c, a = 0.5, r = 0) { g.save(); g.translate(x, y); g.rotate(r); g.scale(1, ry / rx); const q = g.createRadialGradient(0, 0, 0, 0, 0, rx); q.addColorStop(0, c); q.addColorStop(0.5, c + '88'); q.addColorStop(1, c + '00'); g.globalAlpha = a; g.fillStyle = q; g.beginPath(); g.arc(0, 0, rx, 0, 6.29); g.fill(); g.restore(); }
/** Нитки ткани: частые штрихи под углом an внутри контура. */
export function threads(g, p, [x0, y0, x1, y1], c, { step = 1.5, an = 1.05, a = 0.16, w = 0.5 } = {}) { g.save(); g.clip(p); g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = w; const h = y1 - y0, dx = h / Math.tan(an); g.beginPath(); for (let x = x0 - Math.abs(dx); x < x1 + Math.abs(dx); x += step) { g.moveTo(x, y0); g.lineTo(x + dx, y1); } g.stroke(); g.restore(); }
/** Крапинки внутри контура: ворс, зерно кожи, потёртости. */
export function flecks(g, p, [x0, y0, x1, y1], n, colors, r, { a = 0.3, size = 0.6, long = 0 } = {}) { g.save(); g.clip(p); for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), k = size * (0.5 + r()); g.globalAlpha = a * (0.4 + r() * 0.6); g.fillStyle = colors[Math.floor(r() * colors.length)]; g.fillRect(x, y, k, k * (1 + r() * long)); } g.restore(); }
/** Строчка: стежки вдоль линии. */
export function stitch(g, pts, c, w = 0.7, dash = [2, 1.4]) { g.save(); g.setLineDash(dash); g.globalAlpha = 0.9; ink(g, path(pts, true), c, w); g.restore(); }
/** Прядь из множества волосков: объёмная основа, волоски разной яркости, полоса блика на доле shine от корня. */
export function hair(g, pts, w, H, r, { belly = 0.4, start = 0.45, tone = 0, n = 7, shine = 0, loose = 0, lw = 1 } = {}) {
  const p = taper(pts, w, belly, start), a = pts[0], b = pts[pts.length - 1]; fill(g, p, blend(g, a[0], a[1], b[0], b[1], ...(tone > 0 ? [H.mid, H.low, H.deep] : tone < 0 ? [H.top, H.top, H.mid] : [H.top, H.mid, H.low]))); soft(g, p, H.deep, -w * 0.8, 0, 0.5, 4);
  within(g, p, () => { for (let i = 0; i < n; i++) { const k = (i + 0.5) / n * 2 - 1 + (r() - 0.5) * 0.3, t = r(); g.globalAlpha = 0.25 + r() * 0.4; fill(g, taper(pts.map(([x, y], j) => { const f = 1 - j / pts.length * 0.75; return [x + w * k * 0.85 * f, y + (r() - 0.5) * 2]; }), w * (0.05 + r() * 0.09), 0.4, 0.2), t < 0.36 ? H.shine : t < 0.62 ? H.top : t < 0.84 ? H.low : H.deep); }
    if (shine) { const L = along(pts, 20), i = Math.min(19, Math.max(0, Math.round((shine + (r() - 0.5) * loose) * 20))), [x, y] = L[i], [x2, y2] = L[Math.min(20, i + 1)], an = Math.atan2(y2 - y, x2 - x) - Math.PI / 2; g.save(); g.translate(x, y); g.rotate(an); g.globalAlpha = loose ? 0.34 : 0.8; for (let k = -3; k <= 3; k++) { const l = w * (0.55 + r() * 0.5) * (loose ? 2.2 + r() * 3 : 1), o = k * w * 0.27; fill(g, path([[o - w * 0.13, -l * 0.4, 1], [o, -l * 0.62, 1], [o + w * 0.13, -l * 0.35, 1], [o + w * 0.06, l * 0.4, 1], [o - w * 0.02, l * 0.6, 1]]), H.shine); } g.restore(); } g.globalAlpha = 1; });
  if (lw) ink(g, p, H.line, lw);
}
/** Боковые контуры руки или ноги без верхнего края: у сустава линии нет, поэтому часть сливается с телом. L — как у limb, i — с какой строки. */
export function rails(g, L, s, c, w = 0.9, i = 1, up = 0) { line(g, L.slice(i, L.length - up).map(([y, , b]) => [s * b, y]), c, w); line(g, L.slice(i, L.length - up).map(([y, a]) => [-s * a, y]), c, w); }
/** Смятая бумага: грани разной яркости и заломы. */
export function crumple(g, p, [x0, y0, x1, y1], n, r, { dark = '#4b390f', light = '#fff3c4', size = 12, a = 0.13 } = {}) {
  within(g, p, () => { for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), q = r() * 6.28, k = size * (0.4 + r()), P = [0, 1, 2, 3].map((j) => [x + Math.cos(q + j * 1.57 + r() * 0.8) * k * (0.5 + r() * 0.7), y + Math.sin(q + j * 1.57 + r() * 0.8) * k * (0.7 + r() * 0.9), 1]), up = r() < 0.5; g.globalAlpha = a * (0.4 + r() * 0.8); fill(g, path(P), up ? light : dark); g.globalAlpha = a * 2.6; line(g, [P[0], [(P[0][0] + P[1][0]) / 2 + 1, (P[0][1] + P[1][1]) / 2 + 1], P[1]], up ? dark : light, 0.6); } g.globalAlpha = 1; });
}
