// Туман: лежит в низинах между холмами, медленно плывёт и съедает подножия. Рисуется поверх готового вида места.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16), N = 64;
/** Клочья: гладкий шум, который по краям сходится сам с собой. */
const puffs = (() => { const g = Array.from({ length: 256 }, (_, i) => { const n = Math.sin(i * 91.7 + 3.1) * 43758.5453; return n - Math.floor(n); }), at = (x, y) => g[(y & 15) * 16 + (x & 15)], ease = (v) => v * v * (3 - 2 * v), out = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / 4, Y = y / 4, a = Math.floor(X), b = Math.floor(Y), u = ease(X - a), v = ease(Y - b); out[y * N + x] = (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v; } return out; })();

/** Где в этом месте туман: M.z — на какой он высоте, M.lands — холмы [x0, y0, x1, y1], M.low — ниже этого подножия в нём тонут. */
export function mist(view, M) {
  const { S } = view, X = [], Y = [], d = [];
  for (let y = 0, i = 0; y < S.h; y++) for (let x = 0; x < S.w; x++, i++) {
    const a = x + S.ox + 0.5, b = y + S.oy + 0.5; let v;
    if (S.face[i]) { if (S.art[i]) continue; const z = (S.deep[i] + b) / 3 - b; if (z >= M.low) continue; v = -Math.min(1.4, (M.low - z) / 11); }
    else { const s = b + M.z, px = s + a / 2, py = s - a / 2; let far = 1e9; for (const [x0, y0, x1, y1] of M.lands) far = Math.min(far, Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1))); v = 0.62 - far / 60; if (v <= 0) continue; }
    X.push(x); Y.push(y); d.push(v);
  }
  view.mist = { n: X.length, X: Int16Array.from(X), Y: Int16Array.from(Y), d: Float32Array.from(d), sky: view.mode === 'silent' ? 1 : 0 };
}
/** Рисует туман в минуту t; haze — насколько он уже собрался. put(x, y, цвет) — точка места. */
export function drift({ n, X, Y, d, sky }, t, haze, put) {
  const a = Math.floor(t * 3.2), b = Math.floor(t * 1.7);
  for (let i = 0; i < n; i++) { const x = X[i], y = Y[i], v = d[i], p = puffs[((y * 2 + 11) & 63) * N + (((x + a) >> 1) & 63)] * 0.6 + puffs[((y + 40) & 63) * N + (((x - b) >> 2) & 63)] * 0.4, c = BAYER[((y & 3) << 2) | (x & 3)]; if (v < 0) { if (-v * (0.45 + p) * haze > c) put(x, y, sky); } else if (y & 1 && v * (p * 1.7 - 0.25) * haze > c * 0.8) put(x, y, 1 - sky); }
}
