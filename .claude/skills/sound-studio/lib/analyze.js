// Замеры звука: громкость, пики, где лежат частоты, ширина. Агент музыку не слышит, поэтому судит по числам.

/** Фильтр второго порядка по готовым коэффициентам. */
function biquad(x, [b0, b1, b2, a1, a2]) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
/** Коэффициенты полки и среза низа из стандарта BS.1770, пересчитанные под любую частоту. */
function weights(rate) {
  const shelf = (() => { const f = 1681.97, g = 3.99984, q = 0.70717, k = Math.tan((Math.PI * f) / rate), vh = 10 ** (g / 20), vb = vh ** 0.49966, a = 1 + k / q + k * k; return [(vh + (vb * k) / q + k * k) / a, (2 * (k * k - vh)) / a, (vh - (vb * k) / q + k * k) / a, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a]; })();
  const cut = (() => { const f = 38.135, q = 0.50032, k = Math.tan((Math.PI * f) / rate), a = 1 + k / q + k * k; return [1, -2, 1, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a]; })(); return [shelf, cut];
}

/**
 * Громкость, как её слышит человек (LUFS по BS.1770, с отсевом тихих мест).
 * @param {Float32Array[]} channels - Каналы.
 * @param {number} rate - Частота.
 * @returns {number} LUFS. Фоновая музыка игры живёт около −20, песня в плеере около −14.
 */
export function loudness(channels, rate) {
  const [shelf, cut] = weights(rate), k = channels.map((c) => biquad(biquad(c, shelf), cut)), size = Math.round(rate * 0.4), hop = size >> 2, blocks = [];
  for (let i = 0; i + size <= k[0].length; i += hop) { let e = 0; for (const c of k) for (let j = i; j < i + size; j++) e += c[j] ** 2 / size; blocks.push(e); }
  const db = (e) => -0.691 + 10 * Math.log10(e + 1e-12), mean = (l) => l.reduce((a, b) => a + b, 0) / (l.length || 1), loud = blocks.filter((e) => db(e) > -70), gate = db(mean(loud)) - 10; return db(mean(loud.filter((e) => db(e) > gate)));
}

function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}

export const BANDS = [['саб', 20, 60], ['низ', 60, 200], ['тело', 200, 600], ['середина', 600, 2000], ['ясность', 2000, 6000], ['воздух', 6000, 16000]];
/** Сколько энергии в каждой полосе: доли от 0 до 1 в порядке BANDS. */
export function spectrum(channels, rate) {
  const n = 4096, sums = BANDS.map(() => 0), x = channels[0], y = channels[1] ?? x, hop = Math.max(n, Math.floor(x.length / 160)); let all = 0;
  for (let i = 0; i + n <= x.length; i += hop) { const re = new Float64Array(n), im = new Float64Array(n); for (let j = 0; j < n; j++) re[j] = ((x[i + j] + y[i + j]) / 2) * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n)); fft(re, im); for (let j = 1; j < n / 2; j++) { const f = (j * rate) / n, e = re[j] ** 2 + im[j] ** 2, b = BANDS.findIndex(([, lo, hi]) => f >= lo && f < hi); if (b >= 0) { sums[b] += e; all += e; } } }
  return sums.map((v) => v / (all || 1));
}

/**
 * Полный замер.
 * @param {Float32Array[]} channels - Каналы.
 * @param {number} rate - Частота.
 * @returns {{ seconds: number, peak: number, lufs: number, clipped: number, dc: number, bands: number[], width: number, swing: number }}
 *   peak наибольший отсчёт; clipped сколько отсчётов на пределе; width от 0 (моно) до 1; swing разница в дБ между громкой и тихой четвертью песни.
 */
export function measure(channels, rate) {
  let peak = 0, clipped = 0, dc = 0, side = 0, mid = 0; const [l, r = l] = channels, chunk = Math.round(rate * 2), levels = [];
  for (let i = 0; i < l.length; i++) { const p = Math.max(Math.abs(l[i]), Math.abs(r[i])); if (p > peak) peak = p; if (p >= 0.999) clipped++; dc += (l[i] + r[i]) / 2; side += (l[i] - r[i]) ** 2; mid += (l[i] + r[i]) ** 2; }
  for (let i = 0; i + chunk <= l.length; i += chunk) { let e = 0; for (let j = i; j < i + chunk; j++) e += l[j] ** 2 + r[j] ** 2; levels.push(10 * Math.log10(e / chunk + 1e-9)); } levels.sort((a, b) => a - b);
  return { seconds: l.length / rate, peak, lufs: loudness(channels, rate), clipped, dc: Math.abs(dc / l.length), bands: spectrum(channels, rate), width: Math.sqrt(side / (side + mid || 1)), swing: levels.length > 3 ? levels[Math.floor(levels.length * 0.9)] - levels[Math.floor(levels.length * 0.15)] : 0 };
}

/** Замечания к замеру словами: пустой список значит, что по числам всё в порядке. */
export function verdict(m, { target = -20 } = {}) {
  const out = [], [sub, low, body, , clear, air] = m.bands; if (m.peak > 0.98) out.push('пик у предела, возможен хрип'); if (m.clipped > 20) out.push(`${m.clipped} отсчётов обрезано`); if (m.lufs > target + 5) out.push(`громко: ${m.lufs.toFixed(1)} LUFS, для фона хватит ${target}`); if (m.lufs < target - 6) out.push(`тихо: ${m.lufs.toFixed(1)} LUFS`);
  if (sub > 0.55) out.push('низ забирает всё: на телефоне останется тишина'); if (body > 0.72) out.push('бубнит в 200–600 Гц'); if (clear + air < 0.004) out.push('глухо, нет верха'); if (clear + air > 0.45) out.push('режет слух: много верха'); if (low + sub < 0.05) out.push('тонко, нет опоры снизу'); if (m.dc > 0.01) out.push('постоянное смещение'); if (m.width < 0.03) out.push('почти моно'); return out;
}
