// Звуки из чисел: клинки, удары, шаги, барабаны, струны. Браузер не нужен: на входе настройки, на выходе Float32Array.
import { makeRng, TAU, clamp, lerp } from './math.js';

export const RATE = 44100;
const make = (sec) => new Float32Array(Math.ceil(sec * RATE));

// ---------------------------------------------------------------- кирпичи
/** Чистый затухающий звон постоянной высоты: два умножения на отсчёт. */
function ring(out, at, f, vol, tau) {
  if (f > RATE * 0.42) return; const s = Math.round(at * RATE), w = TAU * f / RATE, r = Math.exp(-1 / (tau * RATE)), c = 2 * r * Math.cos(w), d = r * r, n = Math.min(out.length, s + Math.ceil(tau * 9 * RATE));
  let a = 0, b = -Math.sin(w) * vol / r; for (let i = s; i < n; i++) { const y = c * a - d * b; b = a; a = y; out[i] += y; }
}
/** Удар с падающей высотой: барабан, топот, гул. */
function thump(out, at, f0, f1, vol, tau, glide = 0.04) {
  const s = Math.round(at * RATE), n = Math.min(out.length, s + Math.ceil(tau * 9 * RATE)); let ph = 0;
  for (let i = s; i < n; i++) { const t = (i - s) / RATE; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / glide)) / RATE; out[i] += Math.sin(ph) * vol * Math.exp(-t / tau) * Math.min(1, t / 0.0008); }
}
/** Шум через фильтр: shape(доля времени) → [частота, добротность, громкость]. kind: 'band' | 'high' | 'low'. */
function air(out, rnd, at, dur, vol, shape, kind = 'band') {
  const s = Math.round(at * RATE), n = Math.round(dur * RATE); let a = 0, b = 0, g = 0, k = 1, q = 0, amp = 0, goal = 0;
  for (let i = 0; i < n && s + i < out.length; i++) {
    if (i % 16 === 0) { const [f, Q, v] = shape(i / n), F = clamp(f, 30, RATE * 0.44); g = Math.tan(Math.PI * F / RATE); k = 1 / Q; q = 1 / (1 + g * (g + k)); goal = v * vol * (kind === 'band' ? Math.min(7, Math.sqrt(RATE * Q / (Math.PI * F))) : 1); }
    amp += (goal - amp) * 0.03; const x = rnd() * 2 - 1, y = q * a + g * q * (x - b), z = b + g * y; a = 2 * y - a; b = 2 * z - b;
    out[s + i] += (kind === 'band' ? y * k : kind === 'high' ? x - k * y - z : z) * amp;
  }
}
const fade = (u) => (1 - u) ** 2, hump = (u, p = 1) => Math.sin(Math.PI * u ** p) ** 2;
/** Россыпь коротких шорохов: трава, снег, щебень, брызги. when(доля) → где плотнее. */
function grains(out, rnd, at, dur, n, vol, lo, hi, q, len) {
  for (let i = 0; i < n; i++) { const u = (i + rnd()) / n, f = lerp(lo, hi, rnd()), v = (0.35 + rnd() * 0.65) * (1 - u * 0.6); air(out, rnd, at + u * dur, len * (0.6 + rnd() * 0.8), vol * v, (t) => [f, q, fade(t)]); }
}
/** Готово: мягкий предел, ровная громкость, без щелчка в конце. */
function done(out, peak = 0.9, drive = 1) {
  let m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); m = m || 1; const D = Math.tanh(drive);
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] / m * drive) / D * peak * Math.min(1, (out.length - 1 - i) / 300); return out;
}

// ---------------------------------------------------------------- клинки
// Полоса стали звенит не нотой, а набором несозвучных тонов; каждый раздвоен, поэтому звон дрожит
const STEEL = [1, 1.51, 2.03, 2.756, 3.5, 4.18, 5.404, 6.62, 8.933, 10.7, 13.34];
function steel(out, rnd, at, f, vol, tau, bright) {
  for (const [i, k] of STEEL.entries()) {
    const F = f * k * (1 + (rnd() - 0.5) * 0.035), near = Math.exp(-((Math.log2(F / 3300) / 1.3) ** 2)), v = vol * (0.45 + rnd() * 0.55) * (0.16 + near * bright), T = tau * (0.55 + rnd() * 0.75) * (1 - i * 0.045);
    ring(out, at, F, v, T); ring(out, at, F * (1.0015 + rnd() * 0.004), v * 0.8, T * 0.9);
  }
}
export const CLANG = {
  /** Парирование: яркий удар стали о сталь, отскок и долгий звон. */
  parry(seed) {
    const o = make(1.5), r = makeRng(900 + seed * 71), f = 690 * 2 ** ((seed * 5 % 7) / 12);
    steel(o, r, 0, f, 0.34, 0.34, 1.25); steel(o, r, 0.021 + r() * 0.01, f * 1.19, 0.2, 0.42, 1.1); for (const k of [6100, 7400, 9150]) ring(o, 0.004, k * (0.97 + r() * 0.06), 0.09, 0.5);
    air(o, r, 0, 0.035, 0.9, (u) => [5200, 0.7, fade(u)], 'high'); air(o, r, 0.004, 0.13, 0.34, (u) => [lerp(5200, 2600, u), 2.4, fade(u)]); thump(o, 0, 240, 82, 0.85, 0.05, 0.02); return done(o, 0.95, 1.7);
  },
  /** Блок: тот же металл, но глухо и коротко — удар принят, а не отбит. */
  block(seed) {
    const o = make(0.55), r = makeRng(300 + seed * 37), f = 430 * 2 ** ((seed * 3 % 5) / 12);
    steel(o, r, 0, f, 0.4, 0.07, 0.75); air(o, r, 0, 0.05, 0.8, (u) => [2300, 0.8, fade(u)]); air(o, r, 0.012, 0.1, 0.25, (u) => [lerp(3200, 1500, u), 2, fade(u)]); thump(o, 0, 240, 105, 0.6, 0.045, 0.02); return done(o, 0.85, 1.9);
  },
  /** Клинок скользнул по броне или защите ронина. */
  scrape(seed) {
    const o = make(0.5), r = makeRng(510 + seed * 53); steel(o, r, 0, 980 + seed * 90, 0.2, 0.09, 1); air(o, r, 0, 0.16, 0.5, (u) => [lerp(3000, 6400, u), 3.5, fade(u) * (0.6 + 0.4 * r())]); thump(o, 0, 160, 80, 0.4, 0.04); return done(o, 0.7, 1.4);
  },
  /** Стойка сломана: удар, гонг и осыпающийся звон. */
  broke() {
    const o = make(2.6), r = makeRng(77); steel(o, r, 0, 560, 0.3, 0.5, 1.2); steel(o, r, 0.05, 372, 0.3, 0.8, 0.5); for (const [k, v] of [[1, 0.9], [1.48, 0.5], [1.94, 0.45], [2.62, 0.3], [3.4, 0.2]]) { ring(o, 0.03, 116 * k, v * 0.6, 0.85); ring(o, 0.03, 116.9 * k, v * 0.5, 0.8); }
    thump(o, 0, 170, 38, 1.7, 0.26, 0.05); air(o, r, 0, 0.3, 0.6, (u) => [lerp(5200, 700, u), 0.8, fade(u)]); for (let i = 0; i < 9; i++) ring(o, 0.12 + r() * 0.6, 3200 + r() * 4200, 0.06, 0.12 + r() * 0.2); return done(o, 0.95, 1.6);
  },
  /** Клинок выходит из ножен: шорох, который переходит в звон. */
  unsheathe() {
    const o = make(1.1), r = makeRng(41); air(o, r, 0, 0.24, 0.5, (u) => [lerp(2300, 7600, u * u), 3.2, 0.25 + 0.75 * u]); steel(o, r, 0.19, 1180, 0.16, 0.3, 1.2); ring(o, 0.2, 7900, 0.1, 0.35); return done(o, 0.7, 1.2);
  },
  /** Клинок уходит в ножны: скольжение и щелчок гарды. */
  sheathe() {
    const o = make(0.5), r = makeRng(43); air(o, r, 0, 0.2, 0.35, (u) => [lerp(6200, 2500, u), 3, 0.9 - u * 0.6]); steel(o, r, 0.21, 1500, 0.13, 0.03, 1); thump(o, 0.21, 320, 170, 0.6, 0.02, 0.01); air(o, r, 0.21, 0.02, 0.5, (u) => [2600, 1, fade(u)]); return done(o, 0.6, 1.3);
  },
  /** Блеск клинка перед ударом врага. */
  glint(seed) { const o = make(0.5), r = makeRng(60 + seed); for (const k of [2650, 3980, 5870, 7600]) ring(o, 0, k * (1 + seed * 0.03 + r() * 0.01), 0.3, 0.09); air(o, r, 0, 0.09, 0.2, (u) => [lerp(4200, 8200, u), 4, hump(u, 0.6)]); return done(o, 0.5); },
};
/** Взмах: воздух сгустился и ушёл. heavy 0…1 — от лёгкой катаны до алебарды. */
export function swing(seed, heavy = 0) {
  const dur = lerp(0.17, 0.34, heavy) * (1 + (seed % 3) * 0.06), o = make(dur + 0.02), r = makeRng(120 + seed * 19 + heavy * 1000), lo = lerp(620, 230, heavy), hi = lerp(3300, 1500, heavy) * (1 + (seed % 4) * 0.07);
  air(o, r, 0, dur, 0.5, (u) => [lo + (hi - lo) * hump(u, 0.75), 1.5, hump(u, 0.7)]); air(o, r, dur * 0.2, dur * 0.5, 0.2, (u) => [lerp(hi * 1.5, hi * 2.4, hump(u)), 5, hump(u)]); if (heavy) thump(o, dur * 0.25, 110, 60, 0.3 * heavy, 0.05);
  return done(o, 0.8, 1.2);
}
/** Клинок вошёл в тело: рассечение, мокрый хруст и глухой удар. */
export function flesh(seed, heavy = 0) {
  const o = make(0.3 + heavy * 0.25), r = makeRng(210 + seed * 23 + heavy * 500);
  air(o, r, 0, 0.03, 0.75, (u) => [3800, 0.8, fade(u)], 'high'); air(o, r, 0.004, 0.11 + heavy * 0.05, 0.7, (u) => [lerp(2700, 420, Math.sqrt(u)), 1, fade(u)]); grains(o, r, 0.02, 0.13 + heavy * 0.12, 8 + heavy * 6, 0.42, 420, 1700, 4.5, 0.022);
  thump(o, 0, 230, 82, 0.62 + heavy * 0.2, 0.05 + heavy * 0.03, 0.03); return done(o, 0.9, 1.9);
}
/** Добивание: клинок насквозь, низкий удар сердца и брызги. */
export function deathblow() {
  const o = make(1.7), r = makeRng(666); steel(o, r, 0, 640, 0.26, 0.22, 1); air(o, r, 0, 0.12, 1.1, (u) => [lerp(5200, 900, u), 0.9, fade(u)]); grains(o, r, 0.03, 0.26, 16, 0.9, 420, 1900, 4, 0.03);
  thump(o, 0, 210, 62, 0.95, 0.24, 0.07); thump(o, 0.17, 150, 58, 0.6, 0.22, 0.05); let k = 0; air(o, r, 0.1, 0.8, 0.8, (u) => [lerp(5200, 2200, u), 0.9, fade(u) * ((k = k * 0.8 + r() * 0.2) * 1.6)]); return done(o, 0.95, 1.7);
}
/** Тело упало: глухо, с шорохом одежды. */
export function fallen(seed) { const o = make(0.7), r = makeRng(330 + seed); air(o, r, 0, 0.22, 0.4, (u) => [lerp(2100, 700, u), 0.8, hump(u, 0.6)]); thump(o, 0.17, 190, 82, 0.7, 0.07); thump(o, 0.27, 170, 78, 0.4, 0.06); air(o, r, 0.17, 0.1, 0.6, (u) => [650, 0.7, fade(u)]); return done(o, 0.8, 1.4); }

// ---------------------------------------------------------------- шаги
/** По чему ступают: у каждой земли свой звук шага. run — бегом: резче и с нажимом носка. */
const STEP = {
  water(o, r, k) { air(o, r, 0, 0.12 + k * 0.08, 0.5, (u) => [lerp(700, 2500, u), 0.8, hump(u, 0.45)]); for (let i = 0; i < 5 + k * 4; i++) { const at = 0.02 + r() * (0.12 + k * 0.08), f = 420 + r() * 750; thump(o, at, f, f * 1.7, 0.16 + r() * 0.16, 0.014 + r() * 0.014, 0.02); } grains(o, r, 0.06, 0.13 + k * 0.08, 6 + k * 5, 0.2, 2400, 6000, 1.6, 0.014); thump(o, 0, 190, 100, 0.22 + k * 0.16, 0.035); },
  grass(o, r, k) { grains(o, r, 0, 0.12, 9, 0.42, 2300, 6200, 1.1, 0.032); air(o, r, 0, 0.13, 0.22, (u) => [3400, 0.7, hump(u, 0.5)]); thump(o, 0.004, 170, 95, 0.16 + k * 0.12, 0.026); },
  dirt(o, r, k) { thump(o, 0, 215, 108, 0.55 + k * 0.2, 0.03); air(o, r, 0, 0.055, 0.5, (u) => [760, 0.8, fade(u)]); grains(o, r, 0.012, 0.09, 10, 0.4, 900, 3000, 1.8, 0.011); },
  stone(o, r, k) { for (const [f, v, t] of [[640, 0.55, 0.014], [1260, 0.5, 0.011], [2180, 0.36, 0.008], [3350, 0.16, 0.006]]) ring(o, 0, f * (0.94 + r() * 0.12), v, t); air(o, r, 0, 0.014, 0.6, (u) => [2100, 0.8, fade(u)]); thump(o, 0, 230, 150, 0.3 + k * 0.2, 0.018, 0.012); const t = 0.05 - k * 0.012; ring(o, t, 880 + r() * 90, 0.24, 0.01); air(o, r, t, 0.05, 0.14, (u) => [3300, 0.9, fade(u)]); },
  wood(o, r, k) { thump(o, 0, 205, 138, 0.95 + k * 0.3, 0.045, 0.02); for (const [f, v, t] of [[318, 0.42, 0.036], [522, 0.28, 0.026], [845, 0.15, 0.016]]) ring(o, 0, f * (0.93 + r() * 0.14), v, t); air(o, r, 0, 0.02, 0.4, (u) => [900, 0.9, fade(u)]); thump(o, 0.055 - k * 0.015, 240, 180, 0.28, 0.02, 0.01); },
  snow(o, r, k) { grains(o, r, 0, 0.07, 15, 0.46, 1300, 3600, 2, 0.009); grains(o, r, 0.075, 0.09, 13, 0.34, 1700, 4400, 2.2, 0.008); air(o, r, 0, 0.16, 0.2, (u) => [1500, 0.7, hump(u, 0.7)]); thump(o, 0, 160, 90, 0.16 + k * 0.12, 0.03); },
  mud(o, r, k) { air(o, r, 0, 0.13, 0.5, (u) => [lerp(300, 1050, u * u), 4.5, hump(u, 0.6)]); air(o, r, 0, 0.07, 0.34, (u) => [500, 0.7, fade(u)], 'low'); thump(o, 0, 170, 90, 0.36 + k * 0.16, 0.04); for (const at of [0.1, 0.135]) thump(o, at + r() * 0.02, 250, 520 + r() * 160, 0.3, 0.014, 0.014); },
  sand(o, r, k) { air(o, r, 0, 0.15, 0.42, (u) => [lerp(2700, 1300, u), 0.6, hump(u, 0.42)]); grains(o, r, 0.02, 0.1, 9, 0.16, 2600, 5200, 1.4, 0.01); thump(o, 0, 160, 90, 0.16 + k * 0.12, 0.032); },
  gravel(o, r, k) { grains(o, r, 0, 0.13, 15, 0.5, 1700, 5000, 2.6, 0.009); for (let i = 0; i < 7; i++) ring(o, r() * 0.12, 1700 + r() * 2300, 0.2 + r() * 0.16, 0.005); thump(o, 0, 180, 100, 0.18 + k * 0.14, 0.026); },
  mat(o, r, k) { thump(o, 0, 205, 125, 0.6 + k * 0.2, 0.03); air(o, r, 0, 0.07, 0.42, (u) => [2100, 0.7, fade(u)]); air(o, r, 0.03, 0.08, 0.1, (u) => [3800, 1, hump(u)]); },
};
export const SURFACES = Object.keys(STEP), STEPS = 4;   // земли и вариантов каждого шага
export function footstep(surface, run, seed) { const o = make(0.34), r = makeRng(1000 + SURFACES.indexOf(surface) * 97 + seed * 13 + (run ? 7 : 0)); STEP[surface](o, r, run ? 1 : 0); return done(o, run ? 0.9 : 0.75, run ? 1.5 : 1.15); }

// ---------------------------------------------------------------- барабаны
export const DRUMS = {
  don(o, r) { thump(o, 0, 165, 72, 0.9, 0.26, 0.05); thump(o, 0, 262, 122, 0.55, 0.16, 0.045); thump(o, 0, 390, 196, 0.34, 0.09, 0.03); air(o, r, 0, 0.07, 0.95, (u) => [620, 0.7, fade(u)]); air(o, r, 0, 0.018, 0.6, (u) => [2400, 0.8, fade(u)]); return 1.5; },
  dun(o, r) { thump(o, 0, 240, 128, 0.9, 0.15, 0.03); thump(o, 0, 380, 205, 0.45, 0.08, 0.03); air(o, r, 0, 0.045, 0.8, (u) => [800, 0.8, fade(u)]); return 1.3; },
  ton(o, r) { thump(o, 0, 520, 372, 1, 0.045, 0.012); ring(o, 0, 760, 0.3, 0.03); air(o, r, 0, 0.03, 0.6, (u) => [2300, 0.8, fade(u)]); return 1.2; },
  ka(o, r) { for (const [f, v, t] of [[1180, 0.7, 0.02], [1790, 0.5, 0.015], [2720, 0.35, 0.011]]) ring(o, 0, f, v, t); air(o, r, 0, 0.012, 0.5, (u) => [3000, 0.8, fade(u)]); return 1.2; },
  kan(o, r) { for (const [f, v, t] of [[2140, 0.5, 0.11], [2163, 0.4, 0.1], [3390, 0.4, 0.08], [4960, 0.3, 0.06], [7200, 0.15, 0.04]]) ring(o, 0, f, v, t); air(o, r, 0, 0.008, 0.3, (u) => [5000, 0.8, fade(u)]); return 1; },
  cho(o, r) { for (const [f, v, t] of [[1420, 0.7, 0.05], [2310, 0.6, 0.04], [3640, 0.3, 0.025]]) ring(o, 0, f, v, t); air(o, r, 0, 0.006, 0.5, (u) => [4000, 0.8, fade(u)]); return 1.1; },
  bon(o, r) { for (const [k, v, t] of [[0.5, 0.35, 1.5], [1, 0.6, 1.2], [1.007, 0.5, 1.2], [1.19, 0.3, 0.9], [1.51, 0.22, 0.7], [2.02, 0.3, 0.6], [2.74, 0.2, 0.4], [4.1, 0.12, 0.2]]) ring(o, 0, 147 * k, v, t); air(o, r, 0, 0.05, 0.25, (u) => [700, 0.8, fade(u)]); return 1.1; },
};
const LONG = { don: 1.6, dun: 0.9, ton: 0.3, ka: 0.16, kan: 0.6, cho: 0.35, bon: 5 };
export function drum(kind) { const o = make(LONG[kind]), r = makeRng(40 + kind.length * 7 + kind.charCodeAt(0)); return done(o, 0.9, DRUMS[kind](o, r)); }

// ---------------------------------------------------------------- струны
// Щипок бежит по кольцевой задержке длиной в период ноты и с каждым кругом глохнет
const STRINGS = {
  koto: { t60: (f) => clamp(520 / f, 1.1, 3.4), soft: 0.32, bright: 0.55, pos: 0.13, buzz: 0, tap: 0.1, body: 0.12, dur: 2.6 },
  shami: { t60: (f) => clamp(150 / f, 0.32, 0.8), soft: 0.2, bright: 0.95, pos: 0.08, buzz: 0.7, tap: 0.55, body: 0.3, dur: 0.8 },
  biwa: { t60: (f) => clamp(190 / f, 0.8, 2.1), soft: 0.24, bright: 0.85, pos: 0.1, buzz: 1, tap: 0.4, body: 0.3, dur: 2.2 },
};
export function pluck(kind, f) {
  const S = STRINGS[kind], o = make(S.dur), r = makeRng(Math.round(f * 10)), N = RATE / f, L = Math.floor(N - S.soft - 0.3), d = N - S.soft - L, C = (1 - d) / (1 + d), line = new Float32Array(L), keep = 10 ** (-3 / (f * S.t60(f)));
  let low = 0; for (let i = 0; i < L; i++) { low += (r() * 2 - 1 - low) * S.bright; line[i] = low; } const P = Math.max(1, Math.round(L * S.pos)), raw = line.slice(); for (let i = 0; i < L; i++) line[i] = raw[i] - raw[(i - P + L) % L];
  let x1 = 0, ax = 0, ay = 0; for (let i = 0; i < o.length; i++) { const p = i % L, x = line[p]; let y = ((1 - S.soft) * x + S.soft * x1) * keep; x1 = x; const z = C * y + ax - C * ay; ax = y; ay = z; line[p] = z; o[i] = x + (S.buzz ? S.buzz * Math.max(0, x - 0.12) * Math.exp(-i / RATE * 3) : 0); }
  if (S.buzz) { let m = 0; for (let i = 0; i < o.length; i++) { m += (o[i] - m) * 0.004; o[i] -= m; } }
  air(o, r, 0, 0.022, S.tap, (u) => [kind === 'koto' ? 2600 : 1100, 0.9, fade(u)]); thump(o, 0, 230, 175, S.body, 0.03, 0.02); return done(o, 0.85, kind === 'koto' ? 1 : 1.5);
}
/** Отзвук большого зала: два канала тихого шума, который темнеет и гаснет. */
export function hall(sec = 2.1) {
  return [1, 2].map((n) => { const o = make(sec), r = makeRng(n * 991); let y = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length; y += (r() * 2 - 1 - y) * lerp(0.6, 0.12, Math.sqrt(u)); o[i] = y * Math.exp(-u * 6.2) * Math.min(1, i / 500); } return done(o, 0.5); });
}
