// Звуки из чисел: гул ламп, шаги, двери, шорох бумаги, мелодия. Браузер не нужен: на входе имя, на выходе Float32Array.
// Резких звуков здесь нет нарочно: у всего мягкое начало и общий предел громкости (проверяет tests/sound.test.js).
import { makeRng, TAU, clamp, lerp, smooth } from './math.js';

export const RATE = 44100, SLOW = 22050;   // SLOW — для мелодии: её слышно глухо, как со старой плёнки
const make = (sec, rate = RATE) => new Float32Array(Math.ceil(sec * rate)), fade = (u) => (1 - u) ** 2, hump = (u, p = 1) => Math.sin(Math.PI * u ** p) ** 2;
/** Чистый затухающий тон. */
function ring(out, at, f, vol, tau, soft = 0.002, rate = RATE) { const s = Math.round(at * rate), n = Math.min(out.length, s + Math.ceil(tau * 8 * rate)), w = TAU * f / rate; for (let i = s; i < n; i++) { const t = (i - s) / rate; out[i] += Math.sin(w * (i - s)) * vol * Math.exp(-t / tau) * Math.min(1, t / soft); } }
/** Глухой удар с падающей высотой. */
function thump(out, at, f0, f1, vol, tau, soft = 0.003) { const s = Math.round(at * RATE), n = Math.min(out.length, s + Math.ceil(tau * 8 * RATE)); let ph = 0; for (let i = s; i < n; i++) { const t = (i - s) / RATE; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / 0.04)) / RATE; out[i] += Math.sin(ph) * vol * Math.exp(-t / tau) * Math.min(1, t / soft); } }
/** Шум через фильтр: shape(доля времени) → [частота, добротность, громкость]. */
function air(out, rnd, at, dur, vol, shape) {
  const s = Math.round(at * RATE), n = Math.round(dur * RATE); let a = 0, b = 0, g = 0, k = 1, q = 0, amp = 0, goal = 0;
  for (let i = 0; i < n && s + i < out.length; i++) { if (i % 16 === 0) { const [f, Q, v] = shape(i / n), F = clamp(f, 30, RATE * 0.44); g = Math.tan(Math.PI * F / RATE); k = 1 / Q; q = 1 / (1 + g * (g + k)); goal = v * vol * Math.min(7, Math.sqrt(RATE * Q / (Math.PI * F))); } amp += (goal - amp) * 0.02; const x = rnd() * 2 - 1, y = q * a + g * q * (x - b), z = b + g * y; a = 2 * y - a; b = 2 * z - b; out[s + i] += y * k * amp; }
}
/** Россыпь мелких шорохов: ворс, бумага. */
function grains(out, rnd, at, dur, n, vol, lo, hi, q, len) { for (let i = 0; i < n; i++) { const f = lerp(lo, hi, rnd()), v = 0.35 + rnd() * 0.65; air(out, rnd, at + (i + rnd()) / n * dur, len * (0.6 + rnd() * 0.8), vol * v, (t) => [f, q, hump(t, 0.6)]); } }
/** Готово: общая громкость, мягкие края. head — за сколько секунд звук набирает силу. */
function done(out, peak, head = 0.004, rate = RATE) { let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); const k = peak / (m || 1), h = Math.max(1, head * rate), t = 0.012 * rate; for (let i = 0; i < out.length; i++) out[i] *= k * Math.min(1, i / h) * Math.min(1, (out.length - 1 - i) / t); return out; }

const SOUND = {
  /** Шаг по ковролину: мягкий, с шорохом ворса. */
  step(r, i) { const o = make(0.3); thump(o, 0, 128, 74, 0.7, 0.032, 0.006); air(o, r, 0, 0.09, 0.3, (u) => [420, 0.7, hump(u, 0.5)]); grains(o, r, 0.01, 0.1, 7, 0.16, 1500, 3400, 1.2, 0.03); return done(o, 0.42, 0.006); },
  run(r) { const o = make(0.3); thump(o, 0, 150, 78, 1, 0.045, 0.005); air(o, r, 0, 0.08, 0.5, (u) => [560, 0.7, hump(u, 0.4)]); grains(o, r, 0.01, 0.12, 9, 0.24, 1500, 4000, 1.2, 0.028); return done(o, 0.62, 0.005); },
  /** Прыжок с уступа: тяжёлый, с шорохом. */
  tread(r) { const o = make(0.8); thump(o, 0, 92, 46, 1, 0.11, 0.012); air(o, r, 0, 0.16, 0.35, (u) => [260, 0.8, hump(u, 0.5)]); air(o, r, 0.2, 0.42, 0.16, (u) => [lerp(900, 520, u), 0.8, hump(u, 0.8)]); grains(o, r, 0.03, 0.6, 16, 0.13, 2200, 6000, 1.6, 0.03); return done(o, 0.8, 0.012); },
  open(r) { const o = make(0.95); thump(o, 0, 320, 190, 0.5, 0.02, 0.004); ring(o, 0.01, 1480, 0.12, 0.03, 0.003); let p = 0; const s = Math.round(0.07 * RATE), n = Math.round(0.7 * RATE); for (let i = 0; i < n; i++) { const u = i / n; p += (190 + 120 * Math.sin(u * 5) + r() * 26) / RATE; o[s + i] += (p % 1 < 0.12 ? 0.5 : -0.07) * hump(u, 0.7) * 0.32; } const c = make(0.95); let y = 0; for (let i = 0; i < o.length; i++) { y += (o[i] - y) * 0.16; c[i] = y; } return done(c, 0.5, 0.006); },
  shut(r) { const o = make(0.7); air(o, r, 0, 0.24, 0.2, (u) => [lerp(500, 900, u), 0.9, hump(u, 1.4)]); thump(o, 0.22, 150, 70, 1, 0.07, 0.005); thump(o, 0.225, 330, 210, 0.35, 0.02, 0.004); ring(o, 0.26, 1300, 0.1, 0.025, 0.003); return done(o, 0.62, 0.01); },
  take() { const o = make(0.6); for (const [f, v, t] of [[2350, 0.5, 0.09], [3610, 0.3, 0.06], [5220, 0.12, 0.04]]) { ring(o, 0, f, v, t, 0.004); ring(o, 0.075, f * 1.12, v * 0.7, t, 0.004); } return done(o, 0.36, 0.004); },
  insert(r) { const o = make(0.5); for (const at of [0, 0.13]) { thump(o, at, 420, 240, 0.7, 0.022, 0.004); ring(o, at, 1750, 0.24, 0.03, 0.003); air(o, r, at, 0.03, 0.3, (u) => [2600, 1, fade(u)]); } return done(o, 0.5, 0.004); },
  /** Рубильник: тяжёлый щелчок, и ток набирает силу. */
  power(r) { const o = make(3.4); thump(o, 0, 210, 88, 1.1, 0.07, 0.005); air(o, r, 0, 0.06, 0.4, (u) => [1500, 0.9, fade(u)]); for (const [k, v] of [[1, 0.42], [2, 0.3], [3, 0.12], [5, 0.05]]) { let p = 0; const s = Math.round(0.18 * RATE), n = o.length - s; for (let i = 0; i < n; i++) { const u = i / n; p += TAU * 100 * k * (0.55 + 0.45 * Math.min(1, u * 3.2)) / RATE; o[s + i] += Math.sin(p) * v * Math.min(1, u * 3) * (1 - u) ** 1.2; } } return done(o, 0.7, 0.005); },
  nope() { const o = make(0.4); thump(o, 0, 210, 150, 0.8, 0.03, 0.005); thump(o, 0.13, 180, 130, 0.6, 0.03, 0.005); return done(o, 0.42, 0.005); },
  /** Зов: негромкий свист в две ноты. n — чей: у каждого героя своя высота. */
  call(r, i) { const o = make(0.95), base = [1320, 880, 1175][i % 3]; let p = 0; for (let k = 0; k < o.length; k++) { const t = k / RATE, a = t < 0.26 ? hump(t / 0.26, 0.7) : t > 0.33 && t < 0.86 ? hump((t - 0.33) / 0.53, 0.6) : 0, f = base * (t < 0.3 ? 1 + t * 0.25 : 1.34 - (t - 0.33) * 0.16); p += TAU * f / RATE; o[k] = (Math.sin(p) + Math.sin(p * 2) * 0.07 + (r() - 0.5) * 0.05) * a; } return done(o, 0.42, 0.02); },
  /** Лампы просели: реле щёлкнуло, гул сползает вниз и возвращается. */
  sag(r) { const o = make(3.2); thump(o, 0.02, 170, 90, 0.5, 0.05, 0.008); for (const [k, v] of [[1, 0.5], [2, 0.34], [3, 0.16], [5, 0.06]]) { let p = r() * TAU; for (let i = 0; i < o.length; i++) { const u = i / o.length; p += TAU * k * (u < 0.35 ? lerp(98, 41, smooth(0, 0.35, u)) : lerp(41, 100, smooth(0.45, 0.95, u))) / RATE; o[i] += Math.sin(p) * v * hump(u, 0.55); } } return done(o, 0.5, 0.03); },
  /** Шаг по траве и земле, шаг по воде, капля. */
  grass(r) { const o = make(0.36); thump(o, 0, 104, 62, 0.5, 0.03, 0.008); grains(o, r, 0, 0.2, 16, 0.34, 1700, 5200, 1, 0.045); return done(o, 0.4, 0.01); },
  /** Снег: хруст в два приёма, без стука. */
  snow(r) { const o = make(0.4); thump(o, 0, 88, 54, 0.4, 0.03, 0.01); grains(o, r, 0, 0.11, 26, 0.3, 2100, 5600, 1, 0.022); grains(o, r, 0.12, 0.12, 18, 0.22, 1500, 4300, 1, 0.026); return done(o, 0.4, 0.01); },
  /** Пух: почти одно дыхание. */
  puff(r) { const o = make(0.42); thump(o, 0, 70, 48, 0.5, 0.05, 0.02); air(o, r, 0, 0.36, 0.34, (u) => [lerp(900, 420, u), 0.7, hump(u, 0.3)]); return done(o, 0.26, 0.02); },
  /** Телефон у дороги: два звонка молоточком. */
  /** Голос без слов: слоги гудят, как за стеной. Высоту меняет тот, кто играет звук. */
  voice(r, i) {
    const o = make(1.05), n = 4 + i % 2, S = Array.from({ length: n }, () => [[[720, 1180], [430, 1950], [330, 820], [520, 1650]][Math.floor(r() * 4)], 0.9 + r() * 0.24, 0.65 + r() * 0.35]); let p = 0, f1 = 500, f2 = 1400, y = 0; const A = [0, 0], B = [0, 0];
    const pole = (Y, x, f) => { const R = 0.986, v = x * 0.03 + 2 * R * Math.cos(TAU * f / RATE) * Y[0] - R * R * Y[1]; Y[1] = Y[0]; Y[0] = v; return v; };
    for (let k = 0; k < o.length; k++) { const u = k / o.length * n, s = Math.min(n - 1, Math.floor(u)), w = u - s, [F, q, v] = S[s]; f1 += (F[0] - f1) * 0.0016; f2 += (F[1] - f2) * 0.0016; p += 124 * q * (1 + 0.05 * Math.sin(w * 3)) * (1 - 0.12 * k / o.length) / RATE; const x = Math.exp(-(p % 1) * 8) - 0.125; y += (pole(A, x, f1) + pole(B, x, f2) * 0.55 - y) * 0.4; o[k] = y * hump(w, 0.62) * v; }
    return done(o, 0.4, 0.02);
  },
  /** Девочка напевает про себя: пять нот, без слов. */
  lull(r, i) { const o = make(3), M = i ? [523, 587, 659, 587, 523] : [659, 587, 523, 587, 659]; let p = 0, f = M[0]; for (let k = 0; k < o.length; k++) { const u = k / o.length * 5, s = Math.min(4, Math.floor(u)), w = u - s; f += (M[s] - f) * 0.0011; p += TAU * f * (1 + 0.006 * Math.sin(k / RATE * 34)) / RATE; o[k] = (Math.sin(p) + Math.sin(p * 2) * 0.22 + Math.sin(p * 3) * 0.06) * (0.35 + 0.65 * hump(w, 0.55)) * (s === 4 ? 1 - w : 1) * Math.min(1, k / 4000); } let y = 0; for (let k = 0; k < o.length; k++) { y += (o[k] - y) * 0.2; o[k] = y; } return done(o, 0.36, 0.05); },
  /** Плёнка: шипение и мотор камеры. */
  tape(r) { const n = RATE * 2, e = 6000, o = make(2), q = new Float32Array(n + e); let a = 0, b = 0; for (let k = 0; k < q.length; k++) { const x = r() * 2 - 1; a += (x - a) * 0.42; b += (a - b) * 0.06; q[k] = (a - b) * 0.5; } for (let k = 0; k < n; k++) { const h = k < e ? k / e : 1; o[k] = q[k] * Math.sqrt(h) + (k < e ? q[n + k] * Math.sqrt(1 - h) : 0) + Math.sin(TAU * 100 * k / RATE) * 0.05 + Math.sin(TAU * 12 * k / RATE) * Math.sin(TAU * 420 * k / RATE) * 0.03; } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let k = 0; k < n; k++) o[k] *= 0.3 / m; return o; },
  /** Кассета встала на место: щелчок крышки и ход мотора. */
  clack(r) { const o = make(0.7); for (const [at, v] of [[0, 0.8], [0.12, 1]]) { thump(o, at, 260, 150, v, 0.02, 0.004); ring(o, at + 0.004, 1150, 0.16 * v, 0.02, 0.004); air(o, r, at, 0.04, 0.3, (u) => [2200, 1, fade(u)]); } air(o, r, 0.2, 0.46, 0.1, (u) => [lerp(500, 1100, u), 2, hump(u, 0.6)]); return done(o, 0.42, 0.005); },
  /** Лист бумаги переворачивают. */
  paper(r) { const o = make(0.6); air(o, r, 0, 0.4, 0.2, (u) => [lerp(1300, 2900, u), 0.8, hump(u, 0.8)]); grains(o, r, 0.02, 0.46, 24, 0.3, 1800, 5600, 1.5, 0.026); return done(o, 0.34, 0.01); },
  ring(r) { const o = make(2.1); for (const t0 of [0, 0.95]) for (let k = 0; k < 15; k++) { const t = t0 + k * 0.045; ring(o, t, 1040 + (k % 2) * 290, 0.16, 0.05, 0.002); ring(o, t, 2630 + (k % 2) * 410, 0.06, 0.03, 0.002); } return done(o, 0.42, 0.01); },
  soil(r) { const o = make(0.34); thump(o, 0, 96, 56, 0.7, 0.034, 0.009); grains(o, r, 0, 0.13, 9, 0.24, 700, 2400, 1, 0.05); return done(o, 0.42, 0.012); },
  /** Доска: пустота под ней гудит, изредка скрипит. */
  wood(r, i) { const o = make(0.42), f = 150 + r() * 40; thump(o, 0, f, f * 0.62, 0.9, 0.05, 0.007); ring(o, 0.004, f * 2.7, 0.2, 0.028, 0.005); ring(o, 0.05, f * 1.9, 0.14, 0.03, 0.006); if (i % 3 === 0) { let p = 0; const n = Math.round(0.14 * RATE), at = Math.round(0.12 * RATE), q = 420 + r() * 160; for (let k = 0; k < n; k++) { const u = k / n; p += TAU * (q + 130 * Math.sin(u * 5)) / RATE; o[at + k] += Math.sin(p + 1.4 * Math.sin(p * 0.5)) * hump(u, 0.5) * 0.12; } } return done(o, 0.5, 0.01); },
  /** Камень и асфальт: сухой глухой удар и шорох подошвы. */
  stone(r) { const o = make(0.3); thump(o, 0, 175, 88, 0.8, 0.02, 0.006); air(o, r, 0, 0.11, 0.3, (u) => [lerp(2100, 900, u), 0.8, fade(u)]); grains(o, r, 0.03, 0.12, 5, 0.13, 1600, 3800, 1, 0.03); return done(o, 0.44, 0.008); },
  /** Железо: лист под ногой звенит и гаснет. */
  iron(r) { const o = make(0.9), f = 205 + r() * 50; thump(o, 0, 160, 92, 0.6, 0.03, 0.007); for (const [k, v, d] of [[1, 0.34, 0.2], [2.76, 0.2, 0.14], [5.4, 0.08, 0.08]]) ring(o, 0.003, f * k, v, d, 0.009); return done(o, 0.42, 0.012); },
  gravel(r) { const o = make(0.4); thump(o, 0, 118, 72, 0.4, 0.028, 0.008); grains(o, r, 0, 0.24, 30, 0.42, 900, 4600, 1, 0.03); return done(o, 0.46, 0.01); },
  sand(r) { const o = make(0.36); air(o, r, 0, 0.26, 0.6, (u) => [lerp(1500, 700, u), 0.6, hump(u, 0.35)]); thump(o, 0.01, 88, 58, 0.34, 0.03, 0.012); return done(o, 0.34, 0.02); },
  splash(r) { const o = make(0.6); thump(o, 0, 150, 90, 0.4, 0.04, 0.008); air(o, r, 0, 0.3, 0.5, (u) => [lerp(1500, 620, u), 0.9, hump(u, 0.4)]); for (let k = 0; k < 6; k++) ring(o, 0.05 + r() * 0.3, 620 + r() * 900, 0.13, 0.02, 0.006); return done(o, 0.46, 0.012); },
  drip(r) { const o = make(0.7); let p = 0; const f = 760 + r() * 520; for (let k = 0; k < 0.09 * RATE; k++) { const u = k / (0.09 * RATE); p += TAU * f * (1 + u * 0.9) / RATE; o[k] += Math.sin(p) * hump(u, 0.5) * 0.8; } for (const at of [0.13, 0.27, 0.44]) for (let k = 0; k < 0.09 * RATE; k++) o[Math.round(at * RATE) + k] += o[k] * (0.4 - at * 0.6); return done(o, 0.34, 0.006); },
  /** Фонарь или костёр загорелся: мягкий выдох и треск. */
  light(r) { const o = make(1.5); air(o, r, 0, 0.7, 0.6, (u) => [lerp(260, 900, u), 0.6, hump(u, 0.4)]); grains(o, r, 0.2, 1.1, 14, 0.2, 1500, 4200, 1.6, 0.02); return done(o, 0.5, 0.03); },
  /** Ворота ползут вверх: цепь и железо. */
  gate(r) { const o = make(4.6); for (let k = 0; k < 34; k++) { const at = 0.15 + k * 0.115 + r() * 0.02; thump(o, at, 190 + r() * 90, 110, 0.4, 0.02, 0.005); ring(o, at, 830 + r() * 500, 0.09, 0.04, 0.005); } air(o, r, 0, 4.4, 0.3, (u) => [340 + 90 * Math.sin(u * 60), 0.8, hump(u, 0.5)]); thump(o, 4.2, 120, 58, 0.9, 0.09, 0.01); return done(o, 0.62, 0.03); },
  /** Звонок за стенами: набирает силу постепенно, чтобы не пугать. */
  bell() { const o = make(4.2); for (let k = 0; k < 46; k++) { const at = 0.05 + k * 0.078; for (const [f, v] of [[1240, 0.5], [2490, 0.24], [3110, 0.1]]) ring(o, at, f, v * Math.min(1, k / 14) * Math.min(1, (46 - k) / 8), 0.09, 0.008); } let y = 0; for (let k = 0; k < o.length; k++) { y += (o[k] - y) * 0.16; o[k] = y; } return done(o, 0.42, 0.05); },
  /** Объявление: три ноты и голос, в котором не разобрать слов. */
  chime(r) { const o = make(5.4); [[0.05, 523], [0.42, 659], [0.8, 784]].forEach(([at, f]) => { ring(o, at, f, 0.5, 0.5, 0.02); ring(o, at, f * 2.01, 0.12, 0.3, 0.02); }); let p = 0, f = 130, a = 0; for (let k = Math.round(1.7 * RATE); k < o.length; k++) { const t = k / RATE - 1.7, s = Math.floor(t * 4.6), on = [1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0][s % 17]; if (k % 2400 === 0) f = 112 + r() * 46; a += (on * hump((t * 4.6) % 1, 0.7) - a) * 0.002; p += f / RATE; const q = p % 1; o[k] += ((q < 0.3 ? 1 : -0.4) * 0.3 + Math.sin(p * TAU * (3 + s % 4)) * 0.3) * a * (t > 3.4 ? Math.max(0, 1 - (t - 3.4) * 4) : 1); } let y = 0, z = 0; for (let k = 0; k < o.length; k++) { y += (o[k] - y) * 0.13; z += (y - z) * 0.02; o[k] = y - z; } return done(o, 0.44, 0.02); },
  /** Маяк: два тона, как у эхолота. Щелчки лидара. */
  ping() { const o = make(2.2); for (const [at, v] of [[0, 1], [0.5, 0.34], [1, 0.12]]) { ring(o, at, 880, 0.6 * v, 0.24, 0.02); ring(o, at + 0.09, 1318, 0.4 * v, 0.3, 0.02); } return done(o, 0.4, 0.02); },
  tick(r) { const o = make(0.12); for (let k = 0; k < 5; k++) ring(o, k * 0.018, 2300 + r() * 1600, 0.4, 0.006, 0.003); return done(o, 0.2, 0.003); },
  /** Рельс на площади: низкий долгий звон, три удара. */
  gong(r) { const o = make(5.5); for (const at of [0, 1.1, 2.2]) for (const [f, v, t] of [[311, 0.6, 0.9], [523, 0.34, 0.7], [835, 0.2, 0.5], [1310, 0.08, 0.3]]) ring(o, at + 0.01, f * (1 + r() * 0.002), v, t, 0.02); return done(o, 0.55, 0.02); },
  /** Удар колотушкой: силомер в цирке. */
  hit(r) { const o = make(1.4); thump(o, 0, 170, 62, 1, 0.09, 0.006); air(o, r, 0, 0.1, 0.4, (u) => [700, 0.8, fade(u)]); ring(o, 0.34, 1760, 0.3, 0.4, 0.01); ring(o, 0.34, 2637, 0.14, 0.3, 0.01); return done(o, 0.56, 0.006); },
  bird(r, i) { const o = make(1.3); for (let n = 0; n < 3 + i; n++) { let p = 0; const at = Math.round((0.05 + n * 0.24 + r() * 0.05) * RATE), L = Math.round(0.13 * RATE), f = 2300 + i * 420 + r() * 500; for (let k = 0; k < L && at + k < o.length; k++) { const u = k / L; p += TAU * f * (1 + 0.25 * Math.sin(u * 9 + i)) / RATE; o[at + k] += Math.sin(p) * hump(u, 0.6) * 0.5; } } return done(o, 0.24, 0.02); },
  /** Долгие шумы: ветер в поле, вода, сверчки, мотор. Концы сходятся сами с собой. */
  wind: (r) => noise(r, 9, (u) => [300 + 130 * Math.sin(TAU * u) + 60 * Math.sin(TAU * 3 * u), 0.8, 0.6 + 0.3 * Math.sin(TAU * 2 * u + 1)], 0.5),
  water: (r) => { const o = noise(r, 6, (u) => [720 + 160 * Math.sin(TAU * 2 * u), 0.5, 0.8], 0.42), hi = noise(r, 6, (u) => [2600 + 500 * Math.sin(TAU * 5 * u), 0.7, 0.7 + 0.3 * Math.sin(TAU * 9 * u)], 0.2); for (let i = 0; i < o.length; i++) o[i] += hi[i]; return o; },
  crickets(r) { const n = 6 * RATE, o = new Float32Array(n); for (const [f, beat, v] of [[4100, 9, 0.5], [4460, 8, 0.4], [3820, 7, 0.36], [4700, 11, 0.2]]) { const a = r(); for (let i = 0; i < n; i++) { const t = i / n, c = (t * beat + a) % 1; if (c < 0.42) o[i] += Math.sin(TAU * f * i / RATE) * v * Math.sin(c / 0.42 * Math.PI) ** 2 * (0.5 + 0.5 * Math.sin(TAU * t * beat * 14)); } } return level(o, 0.2); },
  engine(r) { const n = 2 * RATE, o = new Float32Array(n); for (let k = 1; k < 22; k++) { const a = r() * TAU, v = 1 / k ** 0.9 * (0.6 + r() * 0.6); for (let i = 0; i < n; i++) o[i] += Math.sin(TAU * 27 * k * i / RATE + a) * v * (0.8 + 0.2 * Math.sin(TAU * 13 * i / RATE)); } return level(o, 0.42); },
  /** Шарманка: своя мелодия для цирка, немного не в лад. */
  fair: () => fair(),
  /** Дверь выхода: тяжёлая, с воздухом из-за неё. */
  exit(r) { const o = make(3.2); thump(o, 0, 140, 62, 1, 0.12, 0.006); ring(o, 0.02, 420, 0.16, 0.12, 0.006); air(o, r, 0.15, 2.9, 0.34, (u) => [lerp(260, 900, u), 0.6, hump(u, 0.6)]); return done(o, 0.66, 0.006); },
  /** Далёкие звуки дома: стук за стенами, труба, щелчок лампы. */
  far(r, i) { const o = make(2.4); if (i === 0) { thump(o, 0.1, 86, 48, 1, 0.2, 0.02); thump(o, 0.72, 80, 46, 0.6, 0.2, 0.02); } else if (i === 1) for (const [f, v] of [[196, 0.6], [293, 0.3], [411, 0.2]]) ring(o, 0.1, f, v, 0.55, 0.03); else if (i === 2) { for (let k = 0; k < 5; k++) thump(o, 0.1 + k * 0.42 + r() * 0.03, 96, 60, 0.8 - k * 0.1, 0.07, 0.015); } else { let p = 0; for (let k = 0; k < o.length; k++) { const u = k / o.length; p += TAU * (118 + 34 * Math.sin(u * 4.6)) / RATE; o[k] = (Math.sin(p) + Math.sin(p * 2.01) * 0.4) * hump(u, 0.7); } } let y = 0, z = 0; for (let k = 0; k < o.length; k++) { y += (o[k] - y) * 0.09; z += (y - z) * 0.09; o[k] = z; } return done(o, 0.5, 0.04); },
  /** Гул ламп: сеть 50 герц со всеми её призвуками. Кусок на 4 секунды сходится сам с собой. */
  hum(r) { const n = 4 * RATE, o = new Float32Array(n), P = [[100, 1], [200, 0.55], [300, 0.34], [400, 0.17], [500, 0.13], [700, 0.07], [1100, 0.035], [2300, 0.012]].map(([f, v]) => [TAU * f / RATE, v, r() * TAU, TAU * (r() < 0.5 ? 0.25 : 0.5) / RATE, r() * TAU]); for (const [w, v, a, lw, b] of P) for (let i = 0; i < n; i++) o[i] += Math.sin(w * i + a) * v * (0.82 + 0.18 * Math.sin(lw * i + b)); let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= 0.5 / m; return o; },
  /** Низкий гул огромного пустого места: почти не слышен, но давит. */
  drone(r) { const n = 8 * RATE, o = new Float32Array(n); for (const [f, v, l] of [[36.5, 0.5, 0.125], [55, 1, 0.25], [55.375, 0.8, 0.125], [77.75, 0.5, 0.375], [82.5, 0.42, 0.25], [116.625, 0.2, 0.125], [164.875, 0.08, 0.375]]) { const a = r() * TAU, b = r() * TAU; for (let i = 0; i < n; i++) o[i] += Math.sin(TAU * f * i / RATE + a) * v * (0.7 + 0.3 * Math.sin(TAU * l * i / RATE + b)); } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= 0.6 / m; return o; },
  /** Шаг по плитке и бетону. */
  tap(r) { const o = make(0.32); thump(o, 0, 190 + r() * 40, 96, 0.8, 0.03, 0.004); air(o, r, 0, 0.12, 0.5, (u) => [lerp(2300, 900, u), 0.8, hump(u, 0.5)]); air(o, r, 0.05, 0.24, 0.16, (u) => [1300, 0.9, hump(u, 0.8)]); return done(o, 0.5, 0.004); },
  /** Ток в щитке и писк предохранителя: по ним их находят на слух. */
  buzz(r) { const n = 2 * RATE, o = new Float32Array(n); for (let k = 1; k < 26; k++) { const a = r() * TAU, w = TAU * 100 * k / RATE, v = (k % 2 ? 1 : 0.5) / k ** 0.75; for (let i = 0; i < n; i++) o[i] += Math.sin(w * i + a) * v; } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= 0.4 / m; return o; },
  whine() { const n = 2 * RATE, o = new Float32Array(n); for (const [f, v] of [[1650, 1], [1652, 0.8], [3301, 0.25]]) for (let i = 0; i < n; i++) o[i] += Math.sin(TAU * f * i / RATE) * v; for (let i = 0; i < n; i++) o[i] *= 0.17 * (0.6 + 0.4 * Math.sin(TAU * i / n * 3)); return o; },
  tune: () => tune(),
};

const level = (o, peak) => { let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < o.length; i++) o[i] *= peak / m; return o; };
/** Долгий шум: хвост плавно переходит в начало. */
function noise(r, sec, shape, peak) { const n = Math.round(sec * RATE), x = Math.round(0.7 * RATE), a = new Float32Array(n + x), o = new Float32Array(n); air(a, r, 0, (n + x) / RATE, 1, (u) => shape((u * (n + x) / n) % 1)); for (let i = 0; i < n; i++) { const k = i / x; o[i] = i < x ? a[i] * Math.sin(k * Math.PI / 2) + a[n + i] * Math.cos(k * Math.PI / 2) : a[i]; } return level(o, peak); }

// ---------------------------------------------------------------- мелодия
// Медленный вальс, какой мог бы играть в пустом магазине. В меню звучит чисто, на уровне изредка доносится издалека.
const F_ = [53, 57, 60, 64], CHORDS = { F: F_, Dm: [50, 57, 60, 65], Gm: [55, 58, 62, 65], C: [48, 58, 62, 64], Am: [45, 60, 64, 67], Bb: [46, 57, 62, 65], Bbm: [46, 58, 61, 65], FA: [45, 57, 60, 65] };
export const WALTZ = [['F', [69, 2], [72, 1]], ['Dm', [77, 2], [76, 1]], ['Gm', [74, 2], [70, 1]], ['C', [67, 3]], ['F', [69, 1], [70, 1], [72, 1]], ['Am', [76, 2], [72, 1]], ['Bb', [74, 2], [69, 1]], ['C', [67, 3]], ['Bb', [77, 2], [74, 1]], ['Am', [76, 2], [72, 1]], ['Gm', [74, 1], [72, 1], [70, 1]], ['Dm', [69, 3]], ['Bbm', [73, 2], [77, 1]], ['FA', [72, 2], [69, 1]], ['C', [70, 1.5], [69, 0.5], [67, 1]], ['F', [65, 3]]];
export const BEAT = 60 / 74;
/** Весь вальс одним куском; хвосты нот из конца попадают в начало, поэтому он повторяется без шва. */
function tune() {
  const n = Math.round(WALTZ.length * 3 * BEAT * SLOW), o = new Float32Array(n), hz = (m) => 440 * 2 ** ((m - 69) / 12);
  const note = (at, m, vol, tau, bell) => { const s = Math.round(at * SLOW), f = hz(m), L = Math.ceil(tau * 6 * SLOW); for (const [k, v, t, det] of [[1, 1, 1, 0], [1, 0.7, 0.9, 0.7], [2, 0.22 * bell, 0.5, 0], [3, 0.07 * bell, 0.3, 0], [6.8, 0.05 * bell, 0.06, 0]]) { const w = TAU * (f * k + det) / SLOW; if (f * k > SLOW * 0.45) continue; for (let i = 0; i < L; i++) { const q = i / SLOW; o[(s + i) % n] += Math.sin(w * i) * vol * v * Math.exp(-q / (tau * t)) * Math.min(1, q / 0.008); } } };
  WALTZ.forEach(([c, ...mel], b) => { const at = b * 3 * BEAT, C = CHORDS[c]; note(at, C[0] - (C[0] > 50 ? 12 : 0), 0.34, 1.1, 0.4); for (const q of [1, 2]) for (const m of C.slice(1)) note(at + q * BEAT, m, 0.1, 0.55, 0.6); let t = at; for (const [m, d] of mel) { note(t, m, 0.42, 1.2, 1.2); t += d * BEAT; } });
  let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= 0.6 / m; return o;
}

/** Цирковой вальсок: шесть-восьмых, шарманочные трубы. Сочинён для игры. */
export const FAIR = [['F', 77, 81, 84, 81, 77, 74], ['F', 72, 77, 81, 77, 72, 69], ['Bb', 74, 77, 82, 77, 74, 70], ['C', 76, 74, 72, 67, 70, 72], ['Dm', 77, 81, 86, 81, 77, 74], ['Gm', 79, 82, 86, 82, 79, 74], ['C', 84, 82, 79, 76, 73, 76], ['F', 77, 72, 69, 65, 0, 0]];
function fair() {
  const e = 0.235, n = Math.round(FAIR.length * 6 * e * SLOW), o = new Float32Array(n), hz = (m) => 440 * 2 ** ((m - 69) / 12); const pipe = (at, m, d, v, off) => { const s = Math.round(at * SLOW), L = Math.round(d * SLOW), f = hz(m) * (1 + off); for (const [k, q] of [[1, 1], [2, 0.36], [3, 0.2], [4, 0.09]]) { if (f * k > SLOW * 0.45) continue; const w = TAU * f * k / SLOW; for (let i = 0; i < L; i++) o[(s + i) % n] += Math.sin(w * i + Math.sin(TAU * 5.4 * i / SLOW) * 0.35 * k) * v * q * Math.min(1, i / (0.018 * SLOW), (L - i) / (0.05 * SLOW)); } };
  FAIR.forEach(([c, ...mel], b) => { const at = b * 6 * e, C = CHORDS[c]; for (const h of [0, 3]) { pipe(at + h * e, C[0] - (C[0] > 50 ? 12 : 0), e * 0.9, 0.3, 0); for (const q of [1, 2]) for (const m of C.slice(1)) pipe(at + (h + q) * e, m, e * 0.6, 0.07, 0.004); } mel.forEach((m, i) => { if (m) pipe(at + i * e, m, e * 0.92, 0.26, -0.003 + (i % 3) * 0.004); }); }); return level(o, 0.55);
}

/** Все звуки и сколько у каждого вариантов: сначала то, что понадобится раньше. */
export const STOCK = { tune: 1, hum: 1, step: 5, run: 5, tread: 4, open: 2, shut: 2, take: 1, buzz: 1, whine: 1, insert: 2, power: 1, nope: 1, call: 3, exit: 1, sag: 1, far: 4, drone: 1, tap: 5, grass: 5, soil: 5, wood: 6, stone: 5, iron: 5, gravel: 5, sand: 4, wind: 1, splash: 4, water: 1, crickets: 1, fair: 1, light: 1, drip: 3, gate: 1, bell: 1, chime: 1, ping: 1, tick: 3, hit: 1, gong: 1, bird: 3, engine: 1, snow: 5, puff: 4, ring: 1, voice: 5, lull: 2, tape: 1, clack: 1, paper: 3 };
export const LOOPS = ['hum', 'drone', 'buzz', 'whine', 'tune', 'wind', 'water', 'crickets', 'engine', 'fair', 'tape'], SLOWLY = ['tune', 'fair'];   // SLOWLY — записаны с низкой частотой
export const sound = (name, i = 0) => SOUND[name](makeRng(name.length * 131 + name.charCodeAt(0) * 17 + i * 977 + 3), i);
