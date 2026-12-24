// Поверхности: обои, ковёр, потолок, двери, щиток. Каждая — квадрат, нарисованный кодом при загрузке; файлов картинок нет.
// У каждой два холста: g — цвет, h — рельеф (серый: светлее — выше). Рельеф уходит в четвёртый канал, по нему шейдер считает тени.
import { makeRng } from './math.js';
import { sheet } from './art/sheet.js';
import { blend, fill, ink, line, oval, path } from './art/kit.js';
import { TEXT } from '../texts.js';

export const TILE = 512;
/** Номер слоя каждой поверхности. 1–6 совпадают с видами стен, полов и потолков в levels/yellow.js. */
export const LAYER = { blank: 0, wallA: 1, wallB: 2, wallC: 3, floorA: 4, floorB: 5, ceil: 6, lamp: 7, door: 8, edge: 9, panel: 10, exit: 11, sign: 12, signOff: 13, metal: 14, lever: 15, skirt: 16, box: 17, boxTop: 18 };
/** Сколько метров занимает квадрат. У стен — метр на метр, плинтус шейдер берёт из своего слоя. */
export const METERS = { 1: 1, 2: 1, 3: 1, 4: 1.2, 5: 1.2, 6: 1.2 };

const T = TILE, grey = (v) => `rgb(${v},${v},${v})`;
let specks = null;
/** Мелкое зерно: один раз посчитанный шум. */
function grain(g, a, mode = 'overlay') { if (!specks) { specks = sheet(T, T); const q = specks.getContext('2d'), I = q.createImageData(T, T), r = makeRng(41); for (let i = 0; i < I.data.length; i += 4) { const v = 128 + (r() - 0.5) * 250; I.data[i] = I.data[i + 1] = I.data[i + 2] = v; I.data[i + 3] = 255; } q.putImageData(I, 0, 0); } g.save(); g.globalCompositeOperation = mode; g.globalAlpha = a; g.drawImage(specks, 0, 0); g.restore(); }
/** Мягкие пятна: n×m клеток случайной яркости от lo до hi, сходятся на краях квадрата. */
function mottle(g, r, n, m, lo, hi, a = 1, mode = 'multiply') { const c = sheet(n + 2, m + 2), q = c.getContext('2d'), V = Array.from({ length: n * m }, () => Math.round((lo + r() * (hi - lo)) * 255)); for (let j = -1; j <= m; j++) for (let i = -1; i <= n; i++) { q.fillStyle = grey(V[((j + m) % m) * n + ((i + n) % n)]); q.fillRect(i + 1, j + 1, 1, 1); } g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = mode; g.globalAlpha = a; g.drawImage(c, -T / n, -T / m, T * (n + 2) / n, T * (m + 2) / m); g.restore(); }
const flat = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, T, T); }, box = (g, x, y, w, k, c) => { g.fillStyle = c; g.fillRect(x, y, w, k); };
/** Углубление или выступ: рамка со светлым и тёмным краем; up — выступ. */
function bevel(g, h, x, y, w, k, d, up = false) { const L = up ? 'rgba(255,240,200,0.5)' : 'rgba(0,0,0,0.42)', D = up ? 'rgba(0,0,0,0.42)' : 'rgba(255,240,200,0.4)'; for (const [P, c] of [[[[x, y], [x + w, y], [x + w - d, y + d], [x + d, y + d], [x + d, y + k - d], [x, y + k]], L], [[[x + w, y + k], [x, y + k], [x + d, y + k - d], [x + w - d, y + k - d], [x + w - d, y + d], [x + w, y]], D]]) fill(g, path(P.map((p) => [...p, 1])), c); for (let i = 0; i < d; i++) { h.strokeStyle = grey(Math.round(128 + (up ? 1 : -1) * 70 * i / d)); h.lineWidth = 1.4; h.strokeRect(x + i, y + i, w - i * 2, k - i * 2); } }
/** Царапины и точки: n штук. */
function wear(g, r, n, c, long = 26) { g.save(); g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const x = r() * T, y = r() * T, a = r() * 6.28, l = 3 + r() * long; g.globalAlpha = 0.25 + r() * 0.5; g.lineWidth = 0.6 + r() * 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } g.restore(); }

/** Веточка обоев: стебель, листья, бутон. */
function sprig(g, x, y, k, c, w = 1.9) { g.save(); g.translate(x, y); g.scale(k, k); ink(g, path([[0, 34], [-1.5, 12], [0, -16]], true), c, w); for (const s of [-1, 1]) { fill(g, path([[0, 22, 1], [s * 9, 14], [s * 17, 0], [s * 16, -8, 1], [s * 8, 0], [s * 2, 14]]), c); fill(g, path([[0, 6, 1], [s * 6, 0], [s * 11, -11], [s * 10, -18, 1], [s * 4, -10], [s * 1, 0]]), c); ink(g, path([[0, 32], [s * 12, 27], [s * 20, 18], [s * 17, 12], [s * 13, 16]], true), c, w * 0.7); fill(g, oval(s * 22, 9, 2.4), c); } fill(g, path([[0, -34, 1], [6, -24], [4.5, -15], [0, -11], [-4.5, -15], [-6, -24]]), c); fill(g, oval(0, 38, 2.6), c); g.restore(); }
function paper(g, h, r, { base, band, thin, mark, kind }) {
  flat(g, base); flat(h, grey(128));
  if (kind === 'sprig') for (let i = 0; i < 4; i++) {
    const x = i * 128; g.globalAlpha = 0.55; box(g, x, 0, 34, T, band); g.globalAlpha = 1; for (const [a, w] of [[0, 2.4], [5, 1], [28, 1], [32, 2.4]]) { box(g, x + a, 0, w, T, thin); box(h, x + a, 0, w, T, grey(150)); } for (let y = 0; y < T; y += 16) { box(g, x + 15, y + 3, 4, 4, thin); box(h, x + 15, y + 3, 4, 4, grey(146)); }
    for (let j = -1; j < 5; j++) { const y = j * 128 + (i % 2 ? 64 : 0) + 40; sprig(g, x + 81 + 0.9, y + 1.1, 0.92, 'rgba(255,248,205,0.55)'); sprig(g, x + 81, y, 0.92, mark); sprig(h, x + 81, y, 0.92, grey(158), 2.4); }
  } else for (let i = 0; i < 8; i++) {   // частые полосы и стрелки
    const x = i * 64; box(g, x, 0, 2.6, T, thin); box(g, x + 6, 0, 1, T, thin); box(h, x, 0, 2.6, T, grey(152)); for (let y = -16; y < T + 16; y += 32) for (const s of [-1, 1]) { const p = path([[x + 35, y, 1], [x + 35 + s * 11, y + 13, 1], [x + 35 + s * 11, y + 19, 1], [x + 35, y + 7, 1]]); fill(g, p, mark); fill(h, p, grey(150)); }
  }
  // стык полотнищ
  box(g, 0, 0, 1.4, T, 'rgba(70,52,12,0.5)'); box(g, 1.6, 0, 1.2, T, 'rgba(255,246,200,0.4)'); box(h, 0, 0, 2, T, grey(92)); mottle(g, r, 3, 2, 0.86, 1, 0.9); mottle(g, r, 14, 3, 0.9, 1, 0.8); mottle(g, r, 40, 40, 0.88, 1, 0.75); mottle(h, r, 60, 60, 0.92, 1, 0.8); wear(g, r, 46, 'rgba(92,70,20,0.55)', 14); wear(g, r, 30, 'rgba(255,246,205,0.6)', 18); grain(g, 0.13); grain(h, 0.1);
}
function carpet(g, h, r, tones) {   // короткий ворс: тысячи петелек
  flat(g, tones[1]); flat(h, grey(110)); g.lineCap = h.lineCap = 'round'; for (let i = 0; i < 9000; i++) { const x = r() * T, y = r() * T, a = r() * 3.14, l = 2 + r() * 3.4, dx = Math.cos(a) * l, dy = Math.sin(a) * l, t = Math.floor(r() * tones.length), v = r(); for (const [ox, oy] of x > T - 6 ? [[0, 0], [-T, 0]] : y > T - 6 ? [[0, 0], [0, -T]] : [[0, 0]]) { g.strokeStyle = tones[t]; g.lineWidth = 1.5 + v; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + dx + ox, y + dy + oy); g.stroke(); if (i % 2) { h.strokeStyle = grey(90 + Math.round(t / tones.length * 120)); h.lineWidth = 2.2; h.beginPath(); h.moveTo(x + ox, y + oy); h.lineTo(x + dx + ox, y + dy + oy); h.stroke(); } } }
  mottle(g, r, 4, 4, 0.8, 1, 0.8); mottle(g, r, 18, 18, 0.84, 1, 0.8); wear(g, r, 24, 'rgba(50,38,14,0.6)', 5); grain(g, 0.28); grain(h, 0.3);
}
/** Дерево: волокна вдоль высоты. */
function wood(g, h, r, dark, mid, light) { g.fillStyle = blend(g, 0, 0, T, 0, mid, light, mid, dark, mid); g.fillRect(0, 0, T, T); flat(h, grey(128)); mottle(g, r, 30, 2, 0.72, 1, 0.9); mottle(g, r, 110, 3, 0.8, 1, 0.8); g.save(); for (let i = 0; i < 130; i++) { const x = r() * T, w = (r() - 0.5) * 22, a = 0.12 + r() * 0.3; g.globalAlpha = a; g.strokeStyle = i % 3 ? dark : light; g.lineWidth = 0.6 + r() * 1.3; g.beginPath(); g.moveTo(x, -4); g.bezierCurveTo(x + w, T * 0.3, x - w, T * 0.7, x + w * 0.4, T + 4); g.stroke(); } g.restore(); grain(g, 0.12); }
function steel(g, h, r, a, b) { g.fillStyle = blend(g, 0, 0, T, T, a, b, a); g.fillRect(0, 0, T, T); flat(h, grey(128)); mottle(g, r, 5, 5, 0.84, 1, 0.8); mottle(g, r, 50, 50, 0.9, 1, 0.7); grain(g, 0.12); }
const screw = (g, h, x, y, k = 8) => { fill(g, oval(x + 1.5, y + 2, k + 1), 'rgba(0,0,0,0.45)'); fill(g, oval(x, y, k), blend(g, x - k, y - k, x + k, y + k, '#eef0ea', '#8d918a', '#4d514b')); line(g, [[x - k * 0.6, y - k * 0.3], [x + k * 0.6, y + k * 0.3]], '#2b2e29', 1.8); fill(h, oval(x, y, k), grey(190)); };

const PAINT = {
  blank(g, h) { g.fillStyle = blend(g, 0, 0, T, 0, '#b9b2a0', '#fdfaf0', '#e9e3d2', '#a59e8b'); g.fillRect(0, 0, T, T); flat(h, grey(128)); },
  wallA: (g, h, r) => paper(g, h, r, { base: '#e0c06c', band: '#d2af59', thin: '#b89449', mark: '#c09a4a', kind: 'sprig' }),
  wallB: (g, h, r) => paper(g, h, r, { base: '#d3b060', thin: '#ab8841', mark: '#b59149', kind: 'arrows' }),
  wallC: (g, h, r) => paper(g, h, r, { base: '#d9b766', band: '#c9a655', thin: '#b08c44', mark: '#b89347', kind: 'sprig' }),
  floorA: (g, h, r) => carpet(g, h, r, ['#8a7444', '#a08a55', '#b19a62', '#c2ac74', '#95804c']), floorB: (g, h, r) => carpet(g, h, r, ['#7f6b3e', '#948050', '#a58f5c', '#b5a06c', '#887343']),
  ceil(g, h, r) {   // плитки 60 на 60: мелкие дырочки и трещинки, между ними рейки
    flat(g, '#d3caa6'); flat(h, grey(140)); for (let i = 0; i < 2600; i++) { const x = r() * T, y = r() * T, k = 0.5 + r() * r() * 2.3, o = oval(x, y, k * (1 + r()), k, r() * 3.14); g.globalAlpha = 0.35 + r() * 0.5; fill(g, o, '#8f8662'); fill(h, o, grey(60)); } g.globalAlpha = 1; wear(g, r, 260, 'rgba(120,110,78,0.7)', 7); mottle(g, r, 2, 2, 0.88, 1, 0.9); mottle(g, r, 9, 9, 0.92, 1, 0.8); mottle(g, r, 60, 60, 0.93, 1, 0.8); grain(g, 0.12); grain(h, 0.16);
    for (const p of [0, 256]) { for (const q of [0, 1]) { const R = (a, w, c) => (q ? box(g, 0, p + a, T, w, c) : box(g, p + a, 0, w, T, c)), K = (a, w, v) => (q ? box(h, 0, p + a, T, w, grey(v)) : box(h, p + a, 0, w, T, grey(v))); R(0, 13, 'rgba(60,54,34,0.35)'); R(243, 13, 'rgba(60,54,34,0.28)'); R(0, 9, '#c4bc9c'); R(0, 1.6, '#8e8666'); R(1.6, 1.8, '#f3ecd0'); R(7.4, 1.6, '#7d7556'); K(0, 9, 205); } }
  },
  lamp(g, h, r) {   // рассеиватель с гранёным узором, за ним две трубки
    flat(g, '#a9a183'); flat(h, grey(170)); g.fillStyle = blend(g, 0, 34, 0, T - 34, '#f3ead0', '#fffef4', '#f1e8cb', '#fffef4', '#f3ead0'); g.fillRect(22, 34, T - 44, T - 68); for (let y = 34; y < T - 34; y += 16) for (let x = 22; x < T - 22; x += 9) { fill(g, path([[x, y + 8, 1], [x + 4.5, y, 1], [x + 9, y + 8, 1], [x + 4.5, y + 16, 1]]), (x / 9 + y / 16) % 2 < 1 ? 'rgba(255,255,255,0.35)' : 'rgba(150,138,92,0.14)'); } for (const y of [170, 342]) { g.globalAlpha = 0.8; g.fillStyle = blend(g, 0, y - 46, 0, y + 46, 'rgba(255,255,255,0)', '#ffffff', 'rgba(255,255,255,0)'); g.fillRect(22, y - 46, T - 44, 92); g.globalAlpha = 1; } for (let i = 0; i < 16; i++) fill(g, oval(40 + r() * (T - 80), T - 40 - r() * r() * 50, 1.4 + r() * 1.6, 2.6 + r() * 2, r() * 3), 'rgba(60,46,20,0.7)'); g.strokeStyle = '#6f684c'; g.lineWidth = 3; g.strokeRect(21, 33, T - 42, T - 66); g.strokeStyle = '#d8d0b0'; g.lineWidth = 2; g.strokeRect(3, 4, T - 6, T - 8);
  },
  door(g, h, r) {
    wood(g, h, r, '#5a3f1f', '#8d6a3b', '#ab8450'); bevel(g, h, 0, 0, T, T, 6, true); for (const [y, k] of [[42, 178], [268, 200]]) { bevel(g, h, 74, y, 364, k, 15); g.fillStyle = blend(g, 0, y, 0, y + k, 'rgba(0,0,0,0.2)', 'rgba(0,0,0,0)', 'rgba(255,225,160,0.1)'); g.fillRect(89, y + 15, 334, k - 30); bevel(g, h, 116, y + 24, 280, k - 48, 10, true); } box(g, 0, 470, T, 42, 'rgba(40,24,8,0.28)'); wear(g, r, 34, 'rgba(255,226,170,0.6)', 30); wear(g, r, 26, 'rgba(40,24,8,0.7)', 26);
    fill(g, path([[455, 236], [485, 236], [485, 300], [455, 300]].map((p) => [...p, 1])), blend(g, 455, 0, 485, 0, '#7d6328', '#e9cf86', '#a88538')); g.strokeStyle = '#4a370f'; g.lineWidth = 1.6; g.strokeRect(455, 236, 30, 64); fill(g, oval(471, 262, 16, 10), 'rgba(0,0,0,0.4)'); fill(g, oval(469, 256, 15, 10), g.createRadialGradient ? (() => { const q = g.createRadialGradient(464, 252, 1, 469, 256, 15); q.addColorStop(0, '#fffbe0'); q.addColorStop(0.45, '#d8b860'); q.addColorStop(1, '#6f5520'); return q; })() : '#d8b860'); fill(g, oval(470, 283, 3, 3), '#1d1405'); box(g, 468.6, 283, 2.8, 9, '#1d1405'); fill(h, oval(469, 256, 15, 10), grey(230));
  },
  edge(g, h, r) { wood(g, h, r, '#4a3318', '#6f512c', '#87663a'); },
  metal(g, h, r) { steel(g, h, r, '#7e8279', '#9a9e94'); bevel(g, h, 0, 0, T, T, 10, true); wear(g, r, 60, 'rgba(230,234,224,0.7)', 40); wear(g, r, 40, 'rgba(60,40,20,0.7)', 20); },
  panel(g, h, r) {   // открытый щиток: три гнезда для предохранителей
    steel(g, h, r, '#8b9088', '#a6aba1'); bevel(g, h, 0, 0, T, T, 10, true); wear(g, r, 40, 'rgba(60,44,24,0.8)', 26); for (const [x, y] of [[22, 22], [490, 22], [22, 490], [490, 490]]) screw(g, h, x, y); box(g, 40, 40, 432, 432, '#23261f'); g.fillStyle = blend(g, 0, 40, 0, 472, '#15170f', '#34382f', '#262922'); g.fillRect(46, 46, 420, 420); bevel(g, h, 36, 36, 440, 440, 12);
    const tri = path([[256, 58, 1], [300, 132, 1], [212, 132, 1]]); fill(g, tri, '#e9bb35'); ink(g, tri, '#1d1708', 6); fill(g, path([[262, 78, 1], [242, 106, 1], [255, 106, 1], [250, 124, 1], [271, 97, 1], [258, 97, 1]]), '#1d1708'); box(g, 60, 66, 116, 54, '#d9d2b8'); for (let i = 0; i < 4; i++) box(g, 70, 76 + i * 10, i % 2 ? 66 : 92, 3, '#6d6750'); box(g, 336, 66, 116, 54, '#d9d2b8'); for (let i = 0; i < 4; i++) box(g, 346, 76 + i * 10, i % 2 ? 92 : 58, 3, '#6d6750');
    for (let k = 0; k < 3; k++) { const x = 74 + k * 132, c = x + 50; box(g, x, 172, 100, 192, '#0f110c'); bevel(g, h, x, 172, 100, 192, 8); for (const y of [184, 326]) { fill(g, path([[x + 24, y], [x + 76, y], [x + 76, y + 26], [x + 24, y + 26]].map((p) => [...p, 1])), blend(g, x + 24, 0, x + 76, 0, '#7c5618', '#ffe19a', '#c08e3a', '#6b4510')); g.strokeStyle = '#35230a'; g.lineWidth = 2; g.strokeRect(x + 24, y, 52, 26); screw(g, h, c, y + 13, 5.5); box(h, x + 24, y, 52, 26, grey(180)); } }
    for (const [x, c] of [[124, '#a23a2b'], [256, '#c79a2c'], [388, '#3f6fae']]) { ink(g, path([[x, 364], [x + (256 - x) * 0.1, 400], [256 + (x - 256) * 0.35, 418], [256 + (x - 256) * 0.12, 466]], true), '#0a0b08', 11); ink(g, path([[x, 364], [x + (256 - x) * 0.1, 400], [256 + (x - 256) * 0.35, 418], [256 + (x - 256) * 0.12, 466]], true), c, 7); ink(g, path([[x - 1.6, 364], [x - 1.6 + (256 - x) * 0.1, 399], [254 + (x - 256) * 0.35, 416], [254 + (x - 256) * 0.12, 466]], true), 'rgba(255,255,255,0.35)', 1.6); }
  },
  exit(g, h, r) {   // железная дверь: заклёпки, штанга, облезшая краска
    steel(g, h, r, '#5f6f63', '#7c8d80'); bevel(g, h, 0, 0, T, T, 14, true); bevel(g, h, 46, 34, 420, 196, 9); bevel(g, h, 46, 306, 420, 170, 9); for (const x of [26, 486]) for (let y = 26; y < T; y += 46) screw(g, h, x, y, 5.5); for (let i = 0; i < 26; i++) { const x = 20 + r() * 470, y = r() < 0.6 ? 440 + r() * 60 : r() * T, k = 4 + r() * 13, p = path(Array.from({ length: 7 }, (_, j) => [x + Math.cos(j * 0.9) * k * (0.6 + r() * 0.6), y + Math.sin(j * 0.9) * k * (0.4 + r() * 0.5)])); fill(g, p, '#8a5a34'); ink(g, p, '#c9d2c6', 1); fill(h, p, grey(90)); } mottle(g, r, 24, 3, 0.84, 1, 0.7);
    box(g, 60, 262, 392, 30, 'rgba(0,0,0,0.4)'); g.fillStyle = blend(g, 0, 248, 0, 282, '#eef1ea', '#b6bcb0', '#6f766b'); g.fillRect(56, 248, 400, 32); box(h, 56, 248, 400, 32, grey(235)); for (const x of [56, 420]) { g.fillStyle = blend(g, 0, 238, 0, 296, '#a7ada1', '#575d53'); g.fillRect(x, 238, 36, 58); g.strokeStyle = '#2c312a'; g.lineWidth = 1.6; g.strokeRect(x, 238, 36, 58); } box(g, 0, 478, T, 34, 'rgba(60,36,14,0.35)'); wear(g, r, 50, 'rgba(225,232,220,0.7)', 40);
  },
  sign: (g, h) => plate(g, h, ['#0c7a45', '#0a5e36'], '#f2fff6', 1), signOff: (g, h) => plate(g, h, ['#26392e', '#1b2a22'], '#6d8175', 0),
  lever(g, h, r) { g.fillStyle = blend(g, 0, 0, T, 0, '#6f1f16', '#d9594a', '#a8352a', '#6b1c13'); g.fillRect(0, 0, T, T); flat(h, grey(128)); box(g, 0, 0, T, 70, 'rgba(255,190,170,0.35)'); wear(g, r, 30, 'rgba(255,200,180,0.6)', 60); },
  skirt(g, h, r) {   // плинтус: вся высота слоя — десять сантиметров
    g.fillStyle = blend(g, 0, 0, 0, T, '#d8c78c', '#f0e2ae', '#b8a566', '#a8955a', '#a28f55', '#8d7b46', '#5b4d28'); g.fillRect(0, 0, T, T); flat(h, grey(150)); for (const [y, k, c, v] of [[0, 14, 'rgba(60,46,16,0.7)', 60], [96, 10, 'rgba(70,54,20,0.55)', 90], [108, 8, 'rgba(255,246,205,0.6)', 200], [486, 26, 'rgba(40,30,10,0.7)', 50]]) { box(g, 0, y, T, k, c); box(h, 0, y, T, k, grey(v)); } mottle(g, r, 9, 4, 0.84, 1, 0.8); wear(g, r, 40, 'rgba(70,52,20,0.7)', 40); wear(g, r, 20, 'rgba(255,248,215,0.7)', 40); grain(g, 0.12);
  },
  box(g, h, r) {   // картонная коробка сбоку: клапан, скотч, значки
    flat(g, '#b98d57'); flat(h, grey(128)); for (let x = 0; x < T; x += 7) { box(g, x, 0, 3, T, 'rgba(110,74,34,0.1)'); box(h, x, 0, 3, T, grey(120)); } mottle(g, r, 5, 5, 0.84, 1, 0.9); mottle(g, r, 40, 6, 0.92, 1, 0.8); bevel(g, h, 0, 0, T, T, 7, true); g.fillStyle = blend(g, 216, 0, 296, 0, 'rgba(236,214,160,0.75)', 'rgba(250,234,190,0.9)', 'rgba(226,202,146,0.75)'); g.fillRect(214, 0, 84, 150); line(g, [[214, 150], [228, 146], [242, 151], [258, 146], [276, 151], [298, 147]], '#8a6a38', 1.6); const C = '#5d3c18'; for (const x of [92, 150]) { box(g, x - 4, 330, 8, 74, C); fill(g, path([[x, 306, 1], [x + 20, 338, 1], [x - 20, 338, 1]]), C); } box(g, 66, 412, 112, 7, C); ink(g, path([[356, 316], [360, 356], [392, 366], [424, 356], [428, 316]].map((p, i) => [...p, i % 4 ? 0 : 1])), C, 7); ink(g, path([[392, 366], [392, 408]], true), C, 7); ink(g, path([[366, 412], [418, 412]], true), C, 7); wear(g, r, 40, 'rgba(90,58,22,0.7)', 26); wear(g, r, 22, 'rgba(255,230,180,0.6)', 30); box(g, 0, 470, T, 42, 'rgba(60,36,10,0.25)'); grain(g, 0.14);
  },
  boxTop(g, h, r) { flat(g, '#c39a63'); flat(h, grey(128)); mottle(g, r, 5, 5, 0.86, 1, 0.9); mottle(g, r, 6, 40, 0.92, 1, 0.8); box(g, 0, 253, T, 6, '#5b3d18'); box(h, 0, 250, T, 12, grey(50)); g.fillStyle = blend(g, 0, 212, 0, 300, 'rgba(236,214,160,0.75)', 'rgba(250,234,190,0.9)', 'rgba(226,202,146,0.75)'); g.fillRect(0, 212, T, 88); line(g, [[0, 256], [T, 256]], 'rgba(120,86,40,0.6)', 2); bevel(g, h, 0, 0, T, T, 7, true); wear(g, r, 30, 'rgba(90,58,22,0.7)', 26); grain(g, 0.14); },
};
/** Табло над выходом: надпись и бегущий человечек. */
function plate(g, h, [a, b], c, on) {
  g.fillStyle = blend(g, 0, 0, 0, T, a, b); g.fillRect(0, 0, T, T); flat(h, grey(128)); if (on) { const q = g.createRadialGradient(256, 256, 20, 256, 256, 330); q.addColorStop(0, 'rgba(120,255,180,0.5)'); q.addColorStop(1, 'rgba(120,255,180,0)'); g.fillStyle = q; g.fillRect(0, 0, T, T); } g.save(); g.scale(1, 2.7); g.strokeStyle = c; g.lineWidth = 5; g.strokeRect(9, 9, T - 18, T / 2.7 - 18); g.fillStyle = c; g.font = 'bold 84px Bahnschrift, "DIN Alternate", "Roboto Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TEXT.sign, 208, 97, 340);
  g.translate(438, 96); fill(g, oval(10, -46, 11), c); ink(g, path([[4, -28], [-6, 4]], true), c, 17); ink(g, path([[-6, 6], [14, 22], [8, 48]], true), c, 10); ink(g, path([[-8, 6], [-20, 28], [-40, 34]], true), c, 10); ink(g, path([[2, -26], [22, -12], [36, -20]], true), c, 8); ink(g, path([[0, -26], [-22, -20], [-28, -2]], true), c, 8); g.restore();
}
/** Готовый слой i: цвет и рельеф в одном массиве. */
export function surface(i) {
  const name = Object.keys(LAYER).find((k) => LAYER[k] === i), c = sheet(T, T), d = sheet(T, T), g = c.getContext('2d', { willReadFrequently: true }), h = d.getContext('2d', { willReadFrequently: true }); PAINT[name](g, h, makeRng(i * 977 + 5)); const A = g.getImageData(0, 0, T, T).data, B = h.getImageData(0, 0, T, T).data; for (let k = 3; k < A.length; k += 4) A[k] = B[k - 1]; return new Uint8Array(A.buffer);
}
export const SURFACES = Object.keys(LAYER).length;
