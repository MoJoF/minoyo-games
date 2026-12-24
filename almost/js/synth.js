// Звуки из чисел: гул ламп, шаги, двери, шорох бумаги, мелодия. Браузер не нужен: на входе имя, на выходе Float32Array.
// Резких звуков здесь нет нарочно: у всего мягкое начало и общий предел громкости (проверяет tests/sound.test.js).
import { makeRng, TAU, clamp, lerp } from './math.js';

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
  /** Жилец ступает тяжело и волочит ногу, бумага на нём шуршит. */
  tread(r) { const o = make(0.8); thump(o, 0, 92, 46, 1, 0.11, 0.012); air(o, r, 0, 0.16, 0.35, (u) => [260, 0.8, hump(u, 0.5)]); air(o, r, 0.2, 0.42, 0.16, (u) => [lerp(900, 520, u), 0.8, hump(u, 0.8)]); grains(o, r, 0.03, 0.6, 16, 0.13, 2200, 6000, 1.6, 0.03); return done(o, 0.8, 0.012); },
  /** Бумага: он повернул голову. */
  rustle(r) { const o = make(1.1); grains(o, r, 0.04, 0.9, 34, 0.5, 1700, 6500, 1.5, 0.035); air(o, r, 0, 1, 0.12, (u) => [2600, 0.6, hump(u, 0.7)]); return done(o, 0.5, 0.05); },
  open(r) { const o = make(0.95); thump(o, 0, 320, 190, 0.5, 0.02, 0.004); ring(o, 0.01, 1480, 0.12, 0.03, 0.003); let p = 0; const s = Math.round(0.07 * RATE), n = Math.round(0.7 * RATE); for (let i = 0; i < n; i++) { const u = i / n; p += (190 + 120 * Math.sin(u * 5) + r() * 26) / RATE; o[s + i] += (p % 1 < 0.12 ? 0.5 : -0.07) * hump(u, 0.7) * 0.32; } const c = make(0.95); let y = 0; for (let i = 0; i < o.length; i++) { y += (o[i] - y) * 0.16; c[i] = y; } return done(c, 0.5, 0.006); },
  shut(r) { const o = make(0.7); air(o, r, 0, 0.24, 0.2, (u) => [lerp(500, 900, u), 0.9, hump(u, 1.4)]); thump(o, 0.22, 150, 70, 1, 0.07, 0.005); thump(o, 0.225, 330, 210, 0.35, 0.02, 0.004); ring(o, 0.26, 1300, 0.1, 0.025, 0.003); return done(o, 0.62, 0.01); },
  take() { const o = make(0.6); for (const [f, v, t] of [[2350, 0.5, 0.09], [3610, 0.3, 0.06], [5220, 0.12, 0.04]]) { ring(o, 0, f, v, t, 0.004); ring(o, 0.075, f * 1.12, v * 0.7, t, 0.004); } return done(o, 0.36, 0.004); },
  insert(r) { const o = make(0.5); for (const at of [0, 0.13]) { thump(o, at, 420, 240, 0.7, 0.022, 0.004); ring(o, at, 1750, 0.24, 0.03, 0.003); air(o, r, at, 0.03, 0.3, (u) => [2600, 1, fade(u)]); } return done(o, 0.5, 0.004); },
  /** Рубильник: тяжёлый щелчок, и ток набирает силу. */
  power(r) { const o = make(3.4); thump(o, 0, 210, 88, 1.1, 0.07, 0.005); air(o, r, 0, 0.06, 0.4, (u) => [1500, 0.9, fade(u)]); for (const [k, v] of [[1, 0.42], [2, 0.3], [3, 0.12], [5, 0.05]]) { let p = 0; const s = Math.round(0.18 * RATE), n = o.length - s; for (let i = 0; i < n; i++) { const u = i / n; p += TAU * 100 * k * (0.55 + 0.45 * Math.min(1, u * 3.2)) / RATE; o[s + i] += Math.sin(p) * v * Math.min(1, u * 3) * (1 - u) ** 1.2; } } return done(o, 0.7, 0.005); },
  nope() { const o = make(0.4); thump(o, 0, 210, 150, 0.8, 0.03, 0.005); thump(o, 0.13, 180, 130, 0.6, 0.03, 0.005); return done(o, 0.42, 0.005); },
  /** Зов: негромкий свист в две ноты. n — чей: у каждого героя своя высота. */
  call(r, i) { const o = make(0.95), base = [1320, 880, 1175][i % 3]; let p = 0; for (let k = 0; k < o.length; k++) { const t = k / RATE, a = t < 0.26 ? hump(t / 0.26, 0.7) : t > 0.33 && t < 0.86 ? hump((t - 0.33) / 0.53, 0.6) : 0, f = base * (t < 0.3 ? 1 + t * 0.25 : 1.34 - (t - 0.33) * 0.16); p += TAU * f / RATE; o[k] = (Math.sin(p) + Math.sin(p * 2) * 0.07 + (r() - 0.5) * 0.05) * a; } return done(o, 0.42, 0.02); },
  /** Поймали: шорох со всех сторон и низкий гул, который плавно накрывает. */
  drag(r) { const o = make(2.6); air(o, r, 0, 2.5, 0.5, (u) => [lerp(420, 130, u), 0.8, hump(u, 0.75)]); grains(o, r, 0.1, 1.9, 60, 0.22, 1400, 4800, 1.5, 0.05); for (const f of [46, 61.5]) { let p = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length; p += TAU * f * (1 - u * 0.25) / RATE; o[i] += Math.sin(p) * hump(u, 0.8) * 0.5; } } return done(o, 0.72, 0.25); },
  wake(r) { const o = make(2.2); air(o, r, 0, 0.9, 0.3, (u) => [lerp(700, 1300, u), 0.9, hump(u, 1.2)]); air(o, r, 1, 1.1, 0.24, (u) => [lerp(1100, 500, u), 0.9, hump(u, 0.7)]); return done(o, 0.28, 0.1); },
  found() { const o = make(2.4); for (const [at, f] of [[0, 523.25], [0.16, 659.25], [0.32, 783.99]]) { ring(o, at, f, 0.4, 0.5, 0.012); ring(o, at, f * 2.002, 0.09, 0.3, 0.012); } return done(o, 0.36, 0.012); },
  /** Дверь выхода: тяжёлая, с воздухом из-за неё. */
  exit(r) { const o = make(3.2); thump(o, 0, 140, 62, 1, 0.12, 0.006); ring(o, 0.02, 420, 0.16, 0.12, 0.006); air(o, r, 0.15, 2.9, 0.34, (u) => [lerp(260, 900, u), 0.6, hump(u, 0.6)]); return done(o, 0.66, 0.006); },
  beat() { const o = make(0.7); thump(o, 0, 74, 44, 1, 0.075, 0.014); thump(o, 0.2, 66, 40, 0.7, 0.085, 0.014); return done(o, 0.75, 0.014); },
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

/** Все звуки и сколько у каждого вариантов: сначала то, что понадобится раньше. */
export const STOCK = { tune: 1, hum: 1, step: 5, run: 5, tread: 4, rustle: 3, open: 2, shut: 2, take: 1, buzz: 1, whine: 1, insert: 2, power: 1, nope: 1, call: 3, drag: 1, wake: 1, found: 1, exit: 1, beat: 1, far: 4, drone: 1, tap: 5 };
export const LOOPS = ['hum', 'drone', 'buzz', 'whine', 'tune'];
export const sound = (name, i = 0) => SOUND[name](makeRng(name.length * 131 + name.charCodeAt(0) * 17 + i * 977 + 3), i);
