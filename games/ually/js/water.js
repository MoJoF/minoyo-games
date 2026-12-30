// Вода и отражения. Отражение — это та же сцена, перевёрнутая вокруг поверхности воды: её рисуем отдельно и показываем только там, где вода.
// Вещи с пометкой wet есть только в отражении: на берегу их не видно.
import { raster, shade } from './iso.js';

/** Сцена без того, что бывает только в воде. */
export const dry = (things) => things.filter((t) => !t.wet);

/** Перевёрнутая сцена: всё, что выше воды at. */
function mirror(things, at) {
  const out = [], turn = (f, h) => (typeof f === 'function' ? (u, v) => f(u, h - v) : f);
  for (const t of things) {
    if (t.water || t.z1 <= at) continue; if (t.kind === 'art') { if (!t.plane) out.push({ ...t, z: 2 * at - t.z, down: true }); continue; }
    const o = { ...t, z0: 2 * at - t.z1, z1: 2 * at - Math.max(t.z0, at), top: t.under ?? 0.4 }; if (t.kind === 'ball') { o.cz = 2 * at - t.cz; if (t.leaf) o.leaf = (u, v) => t.leaf(u, -v); } else { const h = t.z1 - t.z0; for (const k of ['left', 'right']) o[k] = turn(t[k], h); } out.push(o);
  }
  return out;
}
const CLEAR = 2, hash = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

/** Добавляет к виду места воду: где она и что в ней отражается. rough — вода рябит, и разобрать в ней ничего нельзя. */
export function reflect(view, look, at, rough) {
  const { S, bits, ink } = view, { w, h } = S, only = new Uint8Array(w * h), X = [], Y = [], wet = wetFace(S, at);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (wet(i)) { for (let a = Math.max(0, x - 4); a <= Math.min(w - 1, x + 4); a++) only[y * w + a] = 1; if (y + 1 < h) only[i + w] = 1; if (!ink[i]) { X.push(x); Y.push(y); } }
  const M = raster(mirror(S.all, at), S, only), line = new Uint8Array(w * h), day = look.day, flip = ([x, y, z]) => [x, y, 2 * at - z]; M.things = [];   // тени в отражении не разглядеть, поэтому и не считаем
  const seen = shade(M, { ...look, flat: true, base: [look.base[0] * 0.6, look.base[1], look.base[2]], sun: null, lamps: (look.lamps || []).map((p) => ({ ...p, at: flip(p.at) })) }, line);
  for (let i = 0; i < seen.length; i++) if (!M.face[i] && !line[i]) seen[i] = CLEAR;
  view.pond = { n: X.length, X: Int16Array.from(X), Y: Int16Array.from(Y), seen, w, day, rough: !!rough }; ripple(view.pond, 0, (x, y, v) => { bits[y * w + x] = v; });
}
/** Точки поверхности воды. */
function wetFace(S, at) { return (i) => { if (!S.face[i] || S.side[i] !== 0 || S.art[i]) return false; const y = (i / S.w | 0) + S.oy + 0.5, sum = (S.deep[i] + y) * 2 / 3; return Math.abs(sum / 2 - y - at) < 0.01; }; }

/** Рисует воду в минуту t: отражение чуть качается, по воде идут блики. put(x, y, цвет) — точка места. */
export function ripple(pond, t, put) {
  const { n, X, Y, seen, w, day, rough } = pond, sky = day ? 1 : 0; let row = -1, shift = 0, dash = false, slip = 0;
  for (let k = 0; k < n; k++) {
    const x = X[k], y = Y[k];
    if (y !== row) { row = y; const s = Math.sin(y * 0.55 + t * 1.7) + 0.6 * Math.sin(y * 0.23 - t * 1.1); shift = Math.round(rough ? s * 2.2 : s * 0.62); dash = rough ? y % 2 === 0 : y % 7 === 3; slip = Math.floor(t * (rough ? 9 : 2.5) * (y % 4 < 2 ? 1 : -1)) + y * 37; }
    let v = seen[y * w + x + shift]; if (v === undefined) v = CLEAR;
    if (rough) { const c = Math.floor((x + slip) / 5); if (hash(c, y + Math.floor(t * 3)) < 0.62) v = CLEAR; if (v === CLEAR) v = dash && hash(c, y) < 0.34 ? 1 - sky : sky; }
    else if (v === CLEAR) { const c = Math.floor((x + slip) / 9); v = dash && hash(c, y) < 0.22 ? 1 - sky : sky; }
    put(x, y, v);
  }
}
