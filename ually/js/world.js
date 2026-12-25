// Место, где сейчас Юна: сцена, свет обоих миров, ходьба и столкновения. Без DOM — работает и в проверках.
import { createKit, raster, shade } from './iso.js';
import { dry, reflect } from './water.js';
import { mist } from './mist.js';

const R = 3.5, UP = 6, DOWN = 9, TALL = 18, SPEED = 46;   // полуширина Юны, на какую ступеньку поднимется и с какой спустится, рост, скорость в точках за секунду

export function createWorld(place, st, [x, y, z]) {
  const w = { place, st, S: null, solids: [], x, y, z, face: 'front', left: false, moving: false, walked: 0 };
  const M = place.MOVER, movers = {}; let views = {}, empty = null;
  /** Перестроить сцену после того, как в ней что-то изменилось. */
  w.rebuild = () => { const k = createKit(); place.build(k, st); w.S = raster(dry(k.things)); w.S.all = k.things; w.solids = k.things.filter((t) => t.kind !== 'art' && !t.ghost); views = {}; if (M && !st.train) empty = { S: w.S, views }; };
  const paint = (S, mode, how) => { const ink = new Uint8Array(S.w * S.h); const look = place.LOOK[mode](how), view = { S, mode, bits: shade(S, look, ink), ink }; if (place.WATER !== undefined && S.all) reflect(view, look, place.WATER, place.rough?.(how)); if (place.MIST) mist(view, place.MIST); return view; };
  /** Точки сцены в одном из миров: silent — без наушников, heard — в наушниках. */
  w.view = (mode) => (views[mode] ||= paint(w.S, mode, st));
  /** Место без поезда: он как раз уезжает и рисуется отдельно. */
  w.bare = (mode) => { const how = { ...st, train: 0 }; if (!empty) { const k = createKit(); place.build(k, how); empty = { S: raster(k.things), views: {} }; } return (empty.views[mode] ||= paint(empty.S, mode, how)); };
  /** Поезд отдельно от места, точками: где на экране, насколько близко, на каком он x и какого цвета. Свет на нём такой, как у платформы. */
  w.mover = (mode) => (movers[mode] ||= (() => {
    const own = createKit(), all = createKit(), how = { ...st, ...M.rest }; M.build(own); place.build(all, how); const S = raster(own.things); S.things = all.things; const { bits, ink } = paint(S, mode, how), out = { n: 0, X: [], Y: [], D: [], x: [], bit: [] };
    for (let Y = 0, i = 0; Y < S.h; Y++) for (let X = 0; X < S.w; X++, i++) {
      if (!S.face[i] && !ink[i]) continue; const near = S.face[i] ? i : X + 1 < S.w && S.face[i + 1] ? i + 1 : i + S.w, D = S.deep[near], a = X + S.ox, b = Y + S.oy; if (!(D > -1e8)) continue;
      out.X.push(a); out.Y.push(b); out.D.push(D); out.x.push(((D + b + 0.5) * 2 / 3 + a + 0.5) / 2); out.bit.push(bits[i]); out.n++;
    }
    return { n: out.n, X: Int16Array.from(out.X), Y: Int16Array.from(out.Y), D: Float32Array.from(out.D), x: Float32Array.from(out.x), bit: Uint8Array.from(out.bit) };
  })());

  const over = (t, px, py, r) => (t.kind === 'disc' ? Math.hypot(px - t.cx, py - t.cy) < t.r + r : px >= t.x0 - r && px < t.x1 + r && py >= t.y0 - r && py < t.y1 + r);
  /** Высота пола под точкой или null, если там пусто или слишком глубоко. */
  w.floor = (px, py, from = w.z) => { let best = null; for (const t of w.solids) if (t.climb !== false && t.z1 <= from + UP && t.z1 >= from - DOWN && over(t, px, py, 0) && (best === null || t.z1 > best)) best = t.z1; return best; };
  w.free = (px, py) => {
    const f = w.floor(px, py); if (f === null) return false;
    for (const [a, b] of [[-R, 0], [R, 0], [0, -R], [0, R]]) if (w.floor(px + a, py + b, f) === null) return false;
    for (const t of w.solids) if (t.z1 > f + (t.climb === false ? 0.5 : UP) && t.z0 < f + TALL && over(t, px, py, R)) return false; return true;
  };
  /** Можно ли отсюда уйти: хотя бы на сотню шагов вокруг, а не топтаться в щели. */
  const roomy = (px, py, pz) => {
    const was = w.z, seen = new Set([`${px},${py}`]), q = [[px, py, pz]]; for (let i = 0; i < q.length && q.length < 100; i++) { const [x, y, z] = q[i]; w.z = z; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const k = `${x + a},${y + b}`; if (!seen.has(k) && w.free(x + a, y + b)) { seen.add(k); q.push([x + a, y + b, w.floor(x + a, y + b)]); } } } w.z = was; return q.length >= 100;
  };
  /** Там, где стоит Юна, появился предмет (открылась дверь, спустили стул, пришёл гость): переставить её на ближайшее свободное место. Вернёт false, если такого нет. */
  w.unstick = () => {
    if (w.free(w.x, w.y) && roomy(w.x, w.y, w.z)) return true;
    for (let r = 1; r <= 48; r++) for (let i = 0, n = Math.max(8, r * 4); i < n; i++) { const a = i / n * Math.PI * 2, px = w.x + Math.cos(a) * r, py = w.y + Math.sin(a) * r; if (!w.free(px, py)) continue; const pz = w.floor(px, py); if (roomy(px, py, pz)) { w.x = px; w.y = py; w.z = pz; return true; } } return false;
  };
  /** Шаг: mx и my — куда на экране (вправо и вниз), dt — секунды. walked — путь в точках экрана: по нему переставляются ноги. */
  w.walk = (mx, my, dt, gate) => {
    const l = Math.hypot(mx, my); w.moving = false; if (l < 0.05) return;
    const k = SPEED * Math.min(1, l) * dt / l, sx = mx * k, sy = my * k * 0.72, dx = sy + sx / 2, dy = sy - sx / 2;   // по вертикали экрана мир сжат, поэтому и шаг короче
    if (Math.abs(mx) > 0.15 * l) w.left = mx < 0; w.face = Math.abs(my) < 0.4 * Math.abs(mx) ? 'side' : my < 0 ? 'back' : 'front';   // боком — когда вверх или вниз почти не идёт
    const whole = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(whole));
    for (let i = 0; i < n; i++) {
      const a = dx / n, b = dy / n, was = [w.x, w.y], ok = (px, py) => w.free(px, py) && !(gate && gate(px, py, w.z) && !gate(w.x, w.y, w.z));   // если за черту уже попали, назад всегда пускает
      if (ok(w.x + a, w.y + b)) { w.x += a; w.y += b; } else if (ok(w.x + a, w.y)) w.x += a; else if (ok(w.x, w.y + b)) w.y += b; else break;
      const step = Math.hypot(w.x - was[0], w.y - was[1]); if (step < 1e-3) break; w.moving = true; w.walked += k * l * step / whole;
    }
  };
  /** Ноги плавно догоняют ступеньку. */
  w.settle = (dt) => { const f = w.floor(w.x, w.y); if (f === null) return; const d = f - w.z; w.z = Math.abs(d) < 0.3 ? f : w.z + Math.sign(d) * Math.min(Math.abs(d), dt * 46); };
  w.rebuild(); return w;
}
