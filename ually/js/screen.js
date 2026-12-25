// Экран: крупные честные точки двух цветов. Всё рисуется в массив из 0 и 1, а краски накладываются в самом конце.
import { halo, near, pixels, project } from './iso.js';
import { write } from './font.js';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export function createScreen(canvas) {
  const c = canvas.getContext('2d', { alpha: false }), probe = document.getElementById('safe'); let image = null, wide = null, other = null;
  const s = { W: 0, H: 0, scale: 1, dpr: 1, px: null, day: true, camX: 0, camY: 0, safe: { t: 0, r: 0, b: 0, l: 0 } };
  /** Масштаб целый, чтобы точки были ровными: лёжа видно не меньше 190 точек в высоту, стоя — не меньше 200 в ширину. */
  s.fit = () => {
    const dpr = s.dpr = devicePixelRatio || 1, w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr)), tall = h > w, scale = Math.max(1, Math.floor(tall ? Math.min(w / 200, h / 300) : Math.min(w / 300, h / 190))), W = Math.ceil(w / scale), H = Math.ceil(h / scale);
    const p = getComputedStyle(probe), k = dpr / scale; s.safe = { t: Math.ceil(parseFloat(p.paddingTop) * k) || 0, r: Math.ceil(parseFloat(p.paddingRight) * k) || 0, b: Math.ceil(parseFloat(p.paddingBottom) * k) || 0, l: Math.ceil(parseFloat(p.paddingLeft) * k) || 0 };
    if (W === s.W && H === s.H && scale === s.scale) return false; Object.assign(s, { W, H, scale }); canvas.width = W; canvas.height = H; canvas.style.width = `${W * scale / dpr}px`; canvas.style.height = `${H * scale / dpr}px`; image = c.createImageData(W, H); wide = new Uint32Array(image.data.buffer); s.px = new Uint8Array(W * H); other = new Uint8Array(W * H); return true;
  };
  /** Из пикселей страницы в точки экрана. */
  s.at = (x, y) => [x * s.dpr / s.scale, y * s.dpr / s.scale];
  s.set = (x, y, v) => { if (x >= 0 && y >= 0 && x < s.W && y < s.H) s.px[y * s.W + x] = v; };
  s.rect = (x, y, w, h, v) => { for (let j = Math.max(0, y); j < Math.min(s.H, y + h); j++) s.px.fill(v, j * s.W + Math.max(0, x), j * s.W + Math.max(0, Math.min(s.W, x + w))); };
  s.box = (x, y, w, h, line, fill) => { s.rect(x, y, w, h, line); s.rect(x + 1, y + 1, w - 2, h - 2, fill); };
  s.text = (t, x, y, v, k = 1) => write(t, Math.round(x), Math.round(y), (a, b) => s.set(a, b, v), k);
  /** Рисунок точками прямо на экране: ink — цвет контура. */
  s.art = (rows, x, y, ink, flip) => { for (const [dx, dy, v] of pixels(rows)) s.set(x + (flip ? -dx : dx), y + dy, v === 2 ? ink : v); };
  /** Где на экране точка места. */
  s.where = (x, y, z) => { const [a, b] = project(x, y, z); return [Math.round(a) - s.camX, Math.round(b) - s.camY]; };

  /** Сцена. part — насколько она уже проявилась (1 — целиком), actors — кто и что поверх неё. */
  function scene(px, view, part, actors) {
    const { S, bits, ink } = view, day = view.mode === 'silent', back = day ? 1 : 0, dx = S.ox - s.camX, dy = S.oy - s.camY, x0 = Math.max(0, dx), x1 = Math.min(s.W, dx + S.w); px.fill(back); if (x1 <= x0) return;
    const last = S.last ||= S.order.reduce((m, v) => Math.max(m, v), 1);
    for (let Y = Math.max(0, dy); Y < Math.min(s.H, dy + S.h); Y++) {
      const row = (Y - dy) * S.w - dx, to = Y * s.W; if (part >= 1) { px.set(bits.subarray(row + x0, row + x1), to + x0); continue; }
      for (let X = x0; X < x1; X++) { const i = row + X; if (!S.face[i] && !ink[i]) continue; const t = S.order[i] / last * 0.62 + (ink[i] ? 0.1 * ((X - x0) / (x1 - x0)) : 0.2 + 0.1 * BAYER[((Y & 3) << 2) | (X & 3)]); if (part > t) px[to + X] = bits[i]; }
    }
    const show = (X, Y, D, v) => { if (X < 0 || Y < 0 || X >= s.W || Y >= s.H) return; const a = X - dx, b = Y - dy; if (a >= 0 && b >= 0 && a < S.w && b < S.h && S.deep[b * S.w + a] > D) return; px[Y * s.W + X] = v; };
    for (const a of actors) a({ day, back, line: day ? 0 : 1, show, base: (x, y, z) => s.where(x, y, z) });
  }
  /** Героиня: рисунок ногами в точке места, с тенью. */
  s.person = (rows, x, y, z, flip) => ({ day, show, line, back }) => {
    const [X, Y] = s.where(x, y, z); if (day) for (let j = -2; j <= 3; j++) for (let i = -8; i <= 8; i++) if ((i / 8) ** 2 + ((j - 0.5) / 3) ** 2 < 1 && ((X + i + Y + j) & 1)) show(X + i, Y + j, near(x, y, z) + 2 * j + 0.5, 0);
    for (const [dx, dy] of halo(rows)) show(X + (flip ? -dx : dx), Y + dy, near(x, y, z - dy) + 4, back);
    for (const [dx, dy, v] of pixels(rows)) show(X + (flip ? -dx : dx), Y + dy, near(x, y, z - dy) + 5, v === 2 ? line : v);
  };
  /** Вещь в руках героини: сбоку от неё, а со спины не видна. */
  s.held = (rows, x, y, z, flip) => ({ show, line, back }) => {
    const [X, Y] = s.where(x, y, z), put = (dx, dy, v, d) => show(X + (flip ? -8 : 8) + dx, Y - 7 + dy, near(x, y, z + 7 - dy) + d, v); for (const [dx, dy] of halo(rows)) put(dx, dy, back, 6); for (const [dx, dy, v] of pixels(rows)) put(dx, dy, v === 2 ? line : v, 7);
  };
  /** Круг по полу: так видно звук. age — от 0 до 1. */
  s.ring = (x, y, z, r, age) => ({ line, show }) => { const [X, Y] = s.where(x, y, z), n = Math.ceil(r * 5); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, px = Math.round(X + Math.cos(a) * r), py = Math.round(Y + Math.sin(a) * r / 2); if (BAYER[((py & 3) << 2) | (px & 3)] > age) show(px, py, 1e9, line); } };

  /** Кадр места. mix — перемена: старый вид сменяется новым кругом из точки { from, x, y, r }. */
  s.world = (view, part, actors, mix) => {
    s.day = view.mode === 'silent'; scene(s.px, view, part, actors); if (!mix) return; scene(other, mix.from, 1, actors);
    const R = mix.r * mix.r; for (let Y = 0, i = 0; Y < s.H; Y++) { const b = (Y - mix.y) ** 2 * 2.2; for (let X = 0; X < s.W; X++, i++) if ((X - mix.x) ** 2 + b > R) s.px[i] = other[i]; }
  };
  s.blank = (day) => { s.day = day; s.px.fill(day ? 1 : 0); };
  /** Растворить прямоугольник: part — сколько точек уже пропало. */
  s.melt = (x, y, w, h, part, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (BAYER[((j & 3) << 2) | (i & 3)] < part) s.set(i, j, v); };
  const paint = (hex) => { const n = parseInt(hex.slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  s.flush = (pal) => { const a = paint(pal[0]), b = paint(pal[1]), px = s.px; for (let i = 0; i < px.length; i++) wide[i] = px[i] ? b : a; c.putImageData(image, 0, 0); };
  s.fit(); return s;
}
