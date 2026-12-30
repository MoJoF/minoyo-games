// Звук числами: волны, шум, огибающие, фильтры, отзвук. Работает и в Node, и в браузере, без Web Audio.
// Из этого собраны ударные и звуки игры: один раз посчитали в буфер, потом браузер его просто проигрывает.
import { seeded } from './random.js';

const TAU = Math.PI * 2, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Волны: фаза от 0 до 1, второе число это ширина импульса. */
const WAVES = {
  sine: (p) => Math.sin(p * TAU), triangle: (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5), sawtooth: (p) => 2 * p - 1, square: (p, w) => (p < w ? 1 : -1),
  steps: (p) => Math.round((1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5)) * 7) / 7,             // треугольник приставки: 16 ступеней
};
export const WAVE_NAMES = [...Object.keys(WAVES), 'noise', 'crackle'];

/** Сглаживает разрыв волны, чтобы пила и импульс не свистели на высоких нотах (polyBLEP). */
function blep(p, dt) { if (p < dt) { const x = p / dt; return x + x - x * x - 1; } if (p > 1 - dt) { const x = (p - 1) / dt; return x * x + x + x + 1; } return 0; }

/**
 * Огибающая одного слоя: подъём, полка, спад.
 * @param {number} t - Время от начала слоя, с.
 * @param {object} l - Слой: a подъём, hold полка, time вся длина, curve крутизна спада (1 ровно, 3 быстро вначале).
 * @returns {number} От 0 до 1.
 */
export function envelope(t, { a = 0.002, hold = 0, time = 0.2, curve = 2.5 }) {
  if (t < 0 || t >= time) return 0; if (t < a) return t / a; if (t < a + hold) return 1; const x = (t - a - hold) / Math.max(1e-6, time - a - hold); return Math.max(0, 1 - x) ** curve;
}

/**
 * Считает один слой звука и прибавляет его к буферу.
 * Поля слоя: wave (sine, triangle, sawtooth, square, steps, noise, crackle), from и to частота в начале и в конце, bend как быстро она меняется, duty ширина импульса и dutyTo,
 * vol, at начало, time, a, hold, curve; vib { rate, depth } дрожание в полутонах; fm { ratio, index, to } частотная модуляция; ring частота кольцевой модуляции;
 * filter { type: 'low'|'high'|'band', from, to, q }; step [секунды, полутона, …] скачки высоты, как в играх на приставке; am { rate, depth } дрожание громкости; hold8 держит шум ступенями (шум приставки).
 */
function addLayer(out, l, rate, rnd) {
  const start = Math.round((l.at ?? 0) * rate), n = Math.min(out.length - start, Math.round((l.time ?? 0.2) * rate)), { wave = 'sine', from = 440, to = from, bend = 1, duty = 0.5, dutyTo = duty, vol = 1, vib, fm, ring, am, filter, step, hold8 = 1 } = l;
  let phase = 0, mod = 0, low = 0, band = 0, noise = 0, held = 0, noiseAt = 0, brown = 0; const time = l.time ?? 0.2;
  for (let i = 0; i < n; i++) {
    const t = i / rate, x = Math.min(1, t / time), k = bend === 1 ? x : 1 - (1 - x) ** bend; let f = from > 0 && to > 0 ? from * (to / from) ** k : from + (to - from) * k;
    if (step) for (let j = 0; j < step.length; j += 2) if (t >= step[j]) held = step[j + 1]; if (held) f *= 2 ** (held / 12);
    if (vib) f *= 2 ** ((Math.sin(t * vib.rate * TAU) * vib.depth) / 12);
    let v;
    if (wave === 'noise') { noiseAt += hold8 > 1 ? 1 / hold8 : 1; if (noiseAt >= 1) { noiseAt -= 1; noise = rnd() * 2 - 1; } v = noise; if (l.brown) { brown = clamp(brown + v * 0.06, -1, 1) * 0.998; v = brown * 3; } } else if (wave === 'crackle') v = rnd() < f / rate ? (rnd() * 2 - 1) : 0;
    else {
      if (fm) { mod += (f * fm.ratio) / rate; const index = (fm.index ?? 1) + ((fm.to ?? 0) - (fm.index ?? 1)) * x; f *= 1 + Math.sin(mod * TAU) * index; }
      const dt = Math.min(0.45, Math.abs(f) / rate), w = duty + (dutyTo - duty) * x; phase += f / rate; phase -= Math.floor(phase); v = WAVES[wave](phase, w);
      if (wave === 'sawtooth') v -= blep(phase, dt); if (wave === 'square') v += blep(phase, dt) - blep((phase - w + 1) % 1, dt);
    }
    if (ring) v *= Math.sin(t * ring * TAU);
    if (filter) {   // фильтр с переменным состоянием: устойчив при любой частоте среза
      const c = clamp((filter.from ?? 8000) * ((filter.to ?? filter.from ?? 8000) / (filter.from ?? 8000)) ** x, 20, rate * 0.45), g = Math.tan((Math.PI * c) / rate), r = 1 / Math.max(0.5, filter.q ?? 0.7), h = (v - low - (r + g) * band) / (1 + g * (g + r)), b = band + g * h, lo = low + g * b;
      band = b + g * h; low = lo + g * b; v = filter.type === 'high' ? h : filter.type === 'band' ? b * r : lo;
    }
    out[start + i] += v * vol * envelope(t, { ...l, time }) * (am ? 1 - am.depth * (0.5 + 0.5 * Math.sin(t * am.rate * TAU)) : 1);
  }
}

/** Мягкое ограничение: звук не хрипит, даже если слоёв много. */
export const soften = (v) => Math.tanh(v);

/**
 * Рисует звук по рецепту.
 * @param {object} recipe - { layers, vol, drive, crush: { bits, hold }, echo: { time, back, mix }, tail, seed, loop }. Слои описаны у addLayer. loop: звук замкнут в кольцо, конец перетекает в начало.
 * @param {number} [rate] - Частота дискретизации.
 * @returns {Float32Array} Готовый звук, один канал, не громче 1.
 */
export function renderSound(recipe, rate = 44100) {
  const { layers, vol = 0.8, drive = 1, crush, echo, tail = 0, seed = 1, loop } = recipe, long = Math.max(...layers.map((l) => (l.at ?? 0) + (l.time ?? 0.2))), size = Math.max(1, Math.ceil((long + tail) * rate)), rnd = seeded(seed); let out = new Float32Array(size);
  for (const l of layers) addLayer(out, l, rate, rnd);
  if (drive !== 1) for (let i = 0; i < size; i++) out[i] = soften(out[i] * drive);
  if (crush) { const q = 2 ** ((crush.bits ?? 8) - 1), hold = Math.max(1, crush.hold ?? 1); let v = 0; for (let i = 0; i < size; i++) { if (i % hold === 0) v = Math.round(out[i] * q) / q; out[i] = v; } }
  if (echo) { const d = Math.max(1, Math.round((echo.time ?? 0.12) * rate)); for (let i = d; i < size; i++) out[i] += out[i - d] * (echo.back ?? 0.35) * (echo.mix ?? 1); }
  if (loop) { const over = Math.round(loop * rate), body = out.subarray(0, size - over), end = out.subarray(size - over); for (let i = 0; i < over; i++) { const k = i / over; body[i] = body[i] * Math.sqrt(k) + end[i] * Math.sqrt(1 - k); } out = new Float32Array(body); }
  let peak = 0, dc = 0; for (const v of out) dc += v / out.length; for (let i = 0; i < out.length; i++) { out[i] -= dc; peak = Math.max(peak, Math.abs(out[i])); }
  const k = peak > 0 ? vol / peak : 0; for (let i = 0; i < out.length; i++) out[i] *= k; if (!loop) for (let i = 0, f = Math.min(64, out.length); i < f; i++) out[out.length - 1 - i] *= i / f;
  return out;
}

/**
 * Отзвук помещения для ConvolverNode: два канала шума, который темнеет и гаснет.
 * @param {number} rate - Частота дискретизации.
 * @param {object} [o] - { time секунды до тишины, dark от 0 до 1 насколько глухой, pre задержка до первых отражений, seed }.
 * @returns {Float32Array[]} Левый и правый канал.
 */
export function roomTail(rate, { time = 2, dark = 0.5, pre = 0.012, seed = 7 } = {}) {
  const n = Math.max(1, Math.round((time + pre) * rate)), skip = Math.round(pre * rate);
  return [0, 1].map((c) => { const out = new Float32Array(n), rnd = seeded(seed * 31 + c); let y = 0, sum = 0; for (let i = skip; i < n; i++) { const x = (i - skip) / (n - skip), a = clamp(0.02 + dark * 0.5 + x * dark * 0.45, 0, 0.985); y = y * a + (rnd() * 2 - 1) * (1 - a); out[i] = y * (1 - x) ** 2 * Math.exp(-4.5 * x); sum += out[i] ** 2; } const k = 1 / Math.sqrt(sum || 1); for (let i = 0; i < n; i++) out[i] *= k; return out; });
}
