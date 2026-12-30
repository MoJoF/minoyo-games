// Следы на снегу. Карта вмятин всего места: кто прошёл, тот её и продавил. Рисует её шейдер земли (gl.js), кто и когда ступил — решает main.js.
// Карта у каждого экрана своя, по сети её не шлём: идут те же люди, значит, и следы те же. Снег их понемногу заметает. Браузер не нужен.
import { clamp } from './math.js';

/** Точек на сторону карты: место в сто метров — по шесть сантиметров на точку. */
export const TRACK = 2048;
const ROUND = 3, LOSS = 3;   // за сколько секунд метель обходит всю карту и сколько снимает за раз: от самого глубокого следа (255) ничего не останется минут через пять

export function createTracks() {
  const map = new Uint8Array(TRACK * TRACK); let span = 1, place = '', box = null, row = 0, todo = [];
  /** Продавить всё, где deep(dx, dz) больше нуля; считаем только квадрат со стороной 2·reach. */
  function press(x, z, reach, deep) {
    const k = TRACK / (span * 2), at = (v) => clamp(Math.floor((v + span) * k), 0, TRACK - 1), i0 = at(x - reach), i1 = at(x + reach), j0 = at(z - reach), j1 = at(z + reach);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = deep((i + 0.5) / k - span - x, (j + 0.5) / k - span - z); if (v > 0) { const o = j * TRACK + i, b = Math.min(255, v * 255); if (b > map[o]) map[o] = b; } }
    box = box ? [Math.min(box[0], i0), Math.min(box[1], j0), Math.max(box[2], i1), Math.max(box[3], j1)] : [i0, j0, i1, j1]; todo.push([i0, j0, i1 - i0 + 1, j1 - j0 + 1]);
  }
  const T = {
    get place() { return place; }, map,
    /** Новое место — нетронутый снег. to — половина стороны места в метрах. */
    reset(id, to) { map.fill(0); place = id; span = to; box = null; row = 0; todo = []; },
    /** Вмятина: длина вдоль направления rot, ширина, глубина 0…1. Края осыпаются. */
    dent(x, z, long, wide, rot, deep) { const s = Math.sin(rot), c = Math.cos(rot); press(x, z, Math.max(long, wide), (dx, dz) => { const u = (dx * s + dz * c) / long, v = (dx * c - dz * s) / wide, d = u * u + v * v; return d < 1 ? deep * Math.min(1, (1 - d) * 2.2) : 0; }); },
    /** Борозда от точки до точки: полозья, рывок, тело на снегу. */
    groove(ax, az, bx, bz, r, deep) {
      const u = bx - ax, v = bz - az, l = u * u + v * v || 1; press((ax + bx) / 2, (az + bz) / 2, Math.sqrt(l) / 2 + r, (dx, dz) => { const X = dx + u / 2, Z = dz + v / 2, t = clamp((X * u + Z * v) / l, 0, 1), d = Math.hypot(X - u * t, Z - v * t) / r; return d < 1 ? deep * Math.min(1, (1 - d) * 2.4) : 0; });
    },
    /** Отпечаток ноги side (−1 — левая, 1 — правая). На бегу он длиннее и глубже, а за пяткой снег взрыт. */
    foot(x, z, rot, side, run, heavy = 1) {
      const c = Math.cos(rot), s = Math.sin(rot), X = x + c * 0.15 * side, Z = z - s * 0.15 * side; T.dent(X, Z, (run ? 0.38 : 0.3) * heavy, 0.19 * heavy, rot, run ? 1 : 0.9); if (run) T.dent(X - s * 0.4, Z - c * 0.4, 0.38, 0.14 * heavy, rot, 0.46);
    },
    /** Готовая дорожка по точкам [x, z, x, z…]: здесь уже кто-то прошёл ('walk'), пробежал ('run'), проехал ('sled') или долго сидел ('seat'). */
    trail(kind, pts) {
      if (kind === 'seat') { const [x, z] = pts; T.dent(x, z, 0.95, 0.8, 0, 1); T.dent(x, z + 0.95, 0.5, 0.62, 0, 0.7); return; }
      let n = 0, left = 0; for (let i = 0; i + 3 < pts.length; i += 2) {
        const [ax, az, bx, bz] = pts.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), f = Math.atan2(bx - ax, bz - az), c = Math.cos(f), s = Math.sin(f);
        if (kind === 'sled') { for (const o of [-0.5, 0.5]) T.groove(ax + c * o, az - s * o, bx + c * o, bz - s * o, 0.11, 0.9); for (let d = 0.4; d < l; d += 0.8) T.dent(ax + s * d + c * 0.12 * (n++ % 2 ? 1 : -1), az + c * d - s * 0.12, 0.13, 0.11, f, 0.6); } else { let d = left; for (; d < l; d += 0.62) T.foot(ax + s * d, az + c * d, f, n++ % 2 ? 1 : -1, kind === 'run'); left = d - l; }
      }
    },
    /** Метель: за кадр — полоса карты. */
    snow(dt) {
      if (!box) return; const h = box[3] - box[1] + 1, n = Math.min(h, Math.max(1, Math.ceil(h * dt / ROUND))); row = row >= h ? 0 : row; const j0 = box[1] + row, j1 = Math.min(box[3], j0 + n - 1); let any = false;
      for (let j = j0; j <= j1; j++) for (let o = j * TRACK + box[0], e = j * TRACK + box[2]; o <= e; o++) if (map[o]) { map[o] = map[o] > LOSS ? map[o] - LOSS : 0; any = true; } row += n; if (any) todo.push([box[0], j0, box[2] - box[0] + 1, j1 - j0 + 1]);
    },
    /** Отдать видеокарте всё, что изменилось: send(карта, [x, y, ширина, высота]). */
    flush(send) { for (const q of todo) send(map, q); todo = []; },
    /** Насколько продавлен снег в точке, 0…1. */
    at(x, z) { const k = TRACK / (span * 2), i = Math.floor((x + span) * k), j = Math.floor((z + span) * k); return i < 0 || j < 0 || i >= TRACK || j >= TRACK ? 0 : map[j * TRACK + i] / 255; },
  };
  return T;
}
