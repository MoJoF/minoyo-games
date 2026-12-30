// Небо фестиваля: салюты, звёзды и камера, которая смотрит вверх. Всё выводится из времени показа, поэтому у гостей сети небо то же самое.
// Заряд — { form, tint, n, x, h, z, t, big, dud }: форма, цвет, сколько раз раскроется, где и когда взлетит. Из чего собран показ — programOf, что видит камера — watchAt.
import { clamp, lerp, smooth } from './math.js';

/** Из чего собирают заряд за столом Дзэнкити. Коза — для тех, кто нашёл все её обрывки. */
export const FORMS = ['willow', 'peony', 'ring', 'star', 'heart', 'palm', 'goat'], TINTS = ['gold', 'green', 'blue', 'mix'], BREAKS = 3;
export const RGB = { gold: [1, 0.74, 0.26], green: [0.34, 1, 0.46], blue: [0.36, 0.62, 1], white: [1, 0.98, 0.92], rose: [1, 0.42, 0.6] };
const RISE = 1.7, AGAIN = 0.95, hash = (n) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); }, BACK = -44;
/** Как ведут себя искры: сколько их, как далеко летят, как тянет вниз, сколько живут, сколько звеньев у хвоста. */
const LOOK = { willow: [44, 11.5, 1.15, 5.4, 7], peony: [96, 11.4, 0.42, 2.9, 2], ring: [52, 10.4, 0.3, 3, 1], star: [66, 11, 0.22, 3.3, 0], heart: [62, 10.6, 0.2, 3.4, 0], palm: [12, 12.4, 0.95, 4, 8], goat: [80, 11.4, 0.18, 3.8, 0], dawn: [150, 25, 0.24, 7, 3] };

// ---------------------------------------------------------------- куда летит каждая искра
const along = (pts, k, shut = true) => {   // точка на ломаной: k от 0 до 1
  const L = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return !shut && i === pts.length - 1 ? 0 : Math.hypot(q[0] - p[0], q[1] - p[1]); }), all = L.reduce((a, b) => a + b); let d = k * all;
  for (let i = 0; i < pts.length; i++) { if (d <= L[i] && L[i]) { const q = pts[(i + 1) % pts.length], s = d / L[i]; return [lerp(pts[i][0], q[0], s), lerp(pts[i][1], q[1], s), 0]; } d -= L[i]; } return [...pts[0], 0];
};
const FIVE = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, r = i % 2 ? 0.42 : 1; return [Math.sin(a) * r, Math.cos(a) * r]; });
/** Морда козы: голова с ушами, два рога, глаза и борода. */
const GOAT = [[[-0.34, 0.34], [0.34, 0.34], [0.86, 0.2], [0.42, 0.08], [0.24, -0.62], [0, -0.74], [-0.24, -0.62], [-0.42, 0.08], [-0.86, 0.2]], [[-0.24, 0.36], [-0.42, 0.72], [-0.78, 0.96]], [[0.24, 0.36], [0.42, 0.72], [0.78, 0.96]], [[0, -0.76], [0, -1.08]]];
function way(form, i, n, id) {
  const a = i / n * Math.PI * 2;
  if (form === 'ring') { const t = 0.5 + hash(id) * 0.4; return [Math.cos(a), Math.sin(a) * Math.sin(t), Math.sin(a) * Math.cos(t)]; }
  if (form === 'star') return along(FIVE, i / n);
  if (form === 'heart') { const s = Math.sin(a); return [s * s * s, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16.5 + 0.1, 0]; }
  if (form === 'goat') { if (i < 3) return [-0.15, 0.08, 0]; if (i < 6) return [0.15, 0.08, 0]; const k = (i - 6) / (n - 6); return k < 0.62 ? along(GOAT[0], k / 0.62) : k < 0.78 ? along(GOAT[1], (k - 0.62) / 0.16, false) : k < 0.94 ? along(GOAT[2], (k - 0.78) / 0.16, false) : along(GOAT[3], (k - 0.94) / 0.06, false); }
  if (form === 'palm') { const b = i / n * 6.283 + hash(id) * 6; return [Math.cos(b) * 0.92, 0.45 + hash(i + id) * 0.3, Math.sin(b) * 0.92]; }
  const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), b = i * 2.39996 + hash(id) * 6, up = form === 'willow' ? 0.35 : 0; return [Math.cos(b) * r, y * (1 - up) + up, Math.sin(b) * r];
}
const tintOf = (q, i, k = 0) => { const T = ['gold', 'green', 'blue', 'rose']; return RGB[q.tint === 'mix' ? T[(i + k) % 4] : q.tint] || RGB.white; };
/** Где искра i через age секунд после того, как заряд раскрылся в точке c. */
function spark(form, d, c, age, size) { const [, R, fall] = LOOK[form], k = 1 - Math.exp(-2.1 * age), g = fall * Math.max(0, age - 0.15) ** 1.7; return [c[0] + d[0] * R * size * k, c[1] + d[1] * R * size * k - g * (0.6 + 0.4 * size), c[2] + d[2] * R * size * k]; }
/** Когда раскроется в n-й раз и где: первый — большой, следующие — роса маленьких вокруг. */
export const burstsOf = (q) => {
  const out = [], up = q.t + RISE; if (q.dud) return [{ form: 'dawn', c: [q.x, q.h, q.z], t: up + q.dud, size: 1, k: 0 }]; out.push({ form: q.form, c: [q.x, q.h, q.z], t: up, size: q.big || 1, k: 0 });
  for (let n = 1; n < (q.n || 1); n++) for (let i = 0; i < 3; i++) { const a = i * 2.094 + n * 1.05 + 0.5; out.push({ form: n === 1 && q.form !== 'willow' ? q.form : 'peony', c: [q.x + Math.cos(a) * (3.6 + n * 1.7), q.h + Math.sin(a) * (3 + n), q.z - 1], t: up + n * AGAIN + i * 0.14, size: 0.46, k: n + i }); }
  return out;
};
const lifeOf = (form) => LOOK[form][3];
/** Когда заряд догорит совсем. */
export const endOf = (q) => Math.max(...burstsOf(q).map((b) => b.t + lifeOf(b.form)));

/** Рисует заряды списка list в миг t. pen: seg(a, b, толщина, цвет, свечение), cube(x, y, z, размер, цвет, свечение). */
export function drawShells(list, t, { seg, cube }, time, few = 1) {
  list.forEach((q, id) => {
    const u = t - q.t; if (u < 0) return;
    if (u < RISE) { const at = (s) => { const k = clamp(s / RISE, 0, 1), e = 1 - (1 - k) ** 2.2; return [q.x + Math.sin(k * 7 + id) * 0.22, 0.6 + (q.h - 0.6) * e, q.z]; }; for (let i = 0; i < 6; i++) { const s = u - i * 0.055; if (s > 0) seg(at(s), at(Math.max(0, s - 0.055)), 0.34 - i * 0.045, i ? [1, 0.62 - i * 0.06, 0.26] : RGB.white, 1); } const p = at(u); cube(p[0], p[1], p[2], 0.5, RGB.white, 1); return; }
    if (q.dud && u < RISE + q.dud) { const k = u - RISE; for (let i = 0; i < 5; i++) if (k < 0.9) cube(q.x + (hash(i) - 0.5) * k * 1.6, q.h - k * k * 2.4 - i * 0.2, q.z, 0.24 * (1 - k / 0.9), [0.8, 0.4, 0.2], 0.9); return; }   // не раскрылся: пшик и темнота
    for (const b of burstsOf(q)) {
      const age = t - b.t, L = lifeOf(b.form), [count, , , , tail] = LOOK[b.form]; if (age < 0 || age > L) continue; const n = Math.max(8, Math.round(count * (b.size < 0.6 ? 0.42 : 1) * few)), out = clamp((age / L - 0.55) / 0.45, 0, 1), W = b.form === 'dawn' ? 0.85 : 0.62 * (0.62 + b.size * 0.38);
      if (age < 0.16) cube(b.c[0], b.c[1], b.c[2], 2.6 * b.size * (1 - age / 0.2), RGB.white, 1);
      for (let i = 0; i < n; i++) {
        if (out > 0 && hash(i * 3.3 + Math.floor(time * 11) + id) < out * 0.8) continue;   // догорая, искры мигают
        const d = way(b.form, i, n, id + b.k * 7), p = spark(b.form, d, b.c, age, b.size), T = tintOf(b.form === 'dawn' ? { tint: 'white' } : q, i, b.k), hot = clamp(1 - age * 1.6, 0, 1), C = T.map((v) => lerp(v, 1, hot * 0.8) * (1 - out * 0.45)), w = W * (1 - out * 0.5);
        cube(p[0], p[1], p[2], w, C, 1); let a = p; for (let j = 1; j <= tail; j++) { const s = age - j * (b.form === 'willow' ? 0.2 : 0.13); if (s < 0.02) break; const e = spark(b.form, d, b.c, s, b.size); seg(a, e, w * (0.62 - j * 0.07), C.map((v) => v * (1 - j * 0.11)), 1); a = e; }
      }
    }
  });
}
/** Сияние вокруг раскрывшихся зарядов: [x, y, z, размер, цвет, сила]. */
export const haloOf = (list, t) => list.flatMap((q) => burstsOf(q).flatMap((b) => { const age = t - b.t; return age < 0 || age > 2.6 ? [] : [[...b.c, (b.form === 'dawn' ? 26 : 9) * b.size * (0.4 + Math.min(0.6, age)), b.form === 'dawn' ? RGB.white : q.tint === 'mix' ? RGB.rose : tintOf(q, 0), 0.62 * Math.exp(-age * 1.1)]]; }));
/** Свет от салютов на лугу, крышах и лицах: [r, g, b]. */
export function glowOf(list, t) {
  const L = [0, 0, 0]; for (const q of list) for (const b of burstsOf(q)) { const age = t - b.t, D = b.form === 'dawn'; if (age < 0 || age > lifeOf(b.form)) continue; const k = b.size * (D ? 2.9 * Math.min(1, age * 5) * Math.exp(-Math.max(0, age - 1.6) * 0.42) : 0.95 * Math.exp(-age * (b.form === 'willow' ? 0.42 : 0.9))), c = D ? RGB.white : q.tint === 'mix' ? [0.9, 0.75, 0.8] : tintOf(q, 0); for (let i = 0; i < 3; i++) L[i] += c[i] * k; }
  return L;
}
/** Что слышно на шаге от a до b: взлёт, хлопок, треск. */
export function heardOf(list, a, b) {
  const out = [], hit = (t) => t > a && t <= b; for (const q of list) { if (hit(q.t)) out.push({ type: 'whistle', x: q.x }); if (q.dud && hit(q.t + RISE)) out.push({ type: 'fizz' }); for (const s of burstsOf(q)) { if (hit(s.t)) out.push({ type: 'salute', n: s.form === 'dawn' ? 2 : s.size }); if (s.size > 0.6 && hit(s.t + 0.9)) out.push({ type: 'crackle', n: s.form === 'willow' || s.form === 'dawn' ? 2 : 1 }); } } return out;
}

// ---------------------------------------------------------------- показы
/** Кто видит салют из своих мест: разговор, после которого с ним знакомы, как он выглядит, где стоит и откуда на него смотрит камера. Показываем только тех, с кем говорили, и только там, где горит фонарь. */
export const FAR = [
  { place: 'swamp', id: 'roku', look: 'roku', at: [-13, -3] }, { place: 'harbor', id: 'umizo', look: 'umizo', at: [3, 18.6] }, { place: 'pass', id: 'den', look: 'den', at: [15, 28] }, { place: 'plain', id: 'old', look: 'old', at: [-14, 2] },
];
const FIRST = 3, OWN = 10.6, STEP3 = 4.6, LOOK_FAR = 3.7;
/** Заряд игрока с номером i: 'willow.gold.1'. */
export const shellOf = (code) => { const [form, tint, n] = String(code || '').split('.'); return { form: FORMS.includes(form) ? form : 'peony', tint: TINTS.includes(tint) ? tint : 'gold', n: clamp(+n || 1, 1, BREAKS) }; };
export const FRESH = ['peony.gold.1', 'ring.green.2', 'heart.blue.1'];
/** Коды трёх зарядов, собранных за столом Дзэнкити; чего ещё нет — берём готовое. */
export const shellsOf = (T) => { const L = String(T.f.shells || '').split('/').filter(Boolean); return FRESH.map((c, i) => L[i] || c); };
/** Весь показ: list — заряды, far — чьи лица показать и когда, end — когда всё кончилось. show — { kind: 'final' | 'own', mine: [три кода], far: [номера из FAR] }. */
const cache = new Map();
export function programOf(show) {
  const key = show.kind + show.mine + (show.far || []); if (cache.has(key)) return cache.get(key); const mine = show.mine.map(shellOf), X = [-9, 8, 0], H = [21, 22, 24]; let P;
  if (show.kind === 'own') { const list = mine.map((q, i) => ({ ...q, x: X[i], h: H[i], z: BACK, t: 0.7 + i * 2.7, big: 1.1 })); P = { list, far: [], from: 0, last: 1e9, end: Math.max(...list.map(endOf)) + 0.4 }; } else {
    const list = [{ form: 'willow', tint: 'gold', n: 1, x: 0, h: 23, z: BACK, t: FIRST, big: 1.35 }, ...mine.map((q, i) => ({ ...q, x: X[i], h: H[i], z: BACK, t: OWN + i * STEP3, big: 1.15 }))];
    const from = OWN + 3 * STEP3 + 1.2, far = (show.far || []).map((n, i) => ({ ...FAR[n], t: from + i * LOOK_FAR })), last = from + far.length * LOOK_FAR + 0.8;
    far.forEach((f, i) => list.push({ form: ['peony', 'ring', 'willow', 'peony'][i % 4], tint: ['blue', 'gold', 'green', 'mix'][i % 4], n: 2, x: 0, h: 21, z: BACK, t: f.t - 1.1, big: 1.1, away: true }));
    list.push({ form: 'dawn', tint: 'white', x: 0, h: 27, z: BACK - 4, t: last, dud: 3.4 }); P = { list, far, from, last, end: last + RISE + 3.4 + 6.4 };
  }
  cache.set(key, P); if (cache.size > 20) cache.delete(cache.keys().next().value); return P;
}
/** Ночное небо: звёзды, которых раньше никто не видел. eye — где камера. */
export function drawStars({ cube }, eye, time, k = 1) { for (let i = 0; i < 90; i++) { const a = -Math.PI / 2 + (hash(i) - 0.5) * 2.5, e = 0.1 + hash(i + 50) * 1.05, r = 74, w = Math.sin(time * (0.6 + hash(i + 9)) + i) * 0.5 + 0.5; if (w * k > 0.15) cube(eye[0] + Math.cos(a) * Math.cos(e) * r, eye[1] + Math.sin(e) * r, eye[2] + Math.sin(a) * Math.cos(e) * r, 0.24 + 0.3 * hash(i + 77) * w, [0.7, 0.8, 1], 0.5 + 0.5 * w); } }

/** Куда смотрит камера в миг t: из-за спины вверх, в лица, в другие места и снова вверх. me — {x, z}; line — номер строки внизу экрана (TEXT.fest.show). */
export function watchAt(show, t, me, aspect) {
  const P = programOf(show), fov = aspect < 1 ? 1.12 : 0.92, sky = (y, back = 5.4) => ({ eye: [me.x * 0.7, 1.7, me.z + back], at: [me.x * 0.5, y, me.z - 24], fov }), final = show.kind === 'final';
  const up = smooth(clamp((t - (final ? FIRST - 0.3 : 0.2)) / 2, 0, 1)), low = lerp(2.4, aspect < 1 ? 13.6 : 11, up);
  if (!final) return { ...sky(low), stars: up };
  if (t > FIRST + 4.4 && t < OWN - 0.5) { const k = (t - FIRST - 4.4) / 3; return { eye: [me.x + 1.9 - k * 0.6, 1.5, me.z - 4.2 + k * 0.4], at: [me.x - 0.2, 1.35, me.z], fov: aspect < 1 ? 0.9 : 0.62, faces: true, line: 1 }; }   // лица, золотые от ивы
  const f = P.far.find((q) => t >= q.t && t < q.t + LOOK_FAR); if (f) { const k = (t - f.t) / LOOK_FAR; return { far: f, eye: [f.at[0] + 2.2 - k * 0.7, 1.35, f.at[1] + 5.2], at: [f.at[0], 2.9 + k * 1.1, f.at[1] - 6], fov: aspect < 1 ? 1.05 : 0.86, stars: 1, line: 'far_' + f.id }; }
  const D = P.last + RISE, white = D + 3.4; if (t > white + 2.2 && t < white + 5) { const k = (t - white - 2.2) / 2.8; return { eye: [me.x - 5 + k * 1.4, 5.4, me.z - 9], at: [me.x, 0.8, me.z + 1], fov, line: 4 }; }   // светло как днём: у всех на лугу появились тени
  return { ...sky(low), stars: up, line: t < FIRST - 0.4 ? 0 : t > D + 0.7 && t < white ? 3 : t > OWN && t < P.from ? 2 : undefined };
}

// ---------------------------------------------------------------- набросок на столе Дзэнкити
/** Тот же заряд символами: список [x, y, символ, цвет] внутри W×H клеток. t — от 0 до 5 секунд по кругу. */
export function sketch(code, t, W, H) {
  const q = { ...shellOf(code), x: 0, h: 10, z: 0, t: 0, big: 1 }, out = new Map(), put = (x, y, s, c) => { const i = Math.round(W / 2 + x * W / 25), j = Math.round(H / 2 - (y - 10) * H / 25); if (i >= 0 && j >= 0 && i < W && j < H) out.set(j * W + i, [i, j, s, c.map((v) => Math.round(v * 255))]); };
  drawShells([q], t, { seg: (a, b, w, c) => put(b[0], b[1], w > 0.2 ? '+' : '.', c), cube: (x, y, z, s, c) => put(x, y, s > 1 ? '#' : s > 0.42 ? '*' : s > 0.3 ? '+' : '.', c) }, t); return [...out.values()];
}
