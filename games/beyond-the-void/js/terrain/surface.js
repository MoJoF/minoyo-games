// Рельеф планеты: высота в любой точке по зерну. Чистые функции, без экрана и времени.
// Здесь только + − × ÷, sqrt и целые числа: они дают одинаковый ответ в любом браузере.
// Math.sin, exp и pow в разных браузерах расходятся в последних знаках, а рельеф у всех игроков обязан совпадать.

/** Сколько клеток на стороне участка. */
export const GRID = 32;
/** Чисел на вершину: место 3, нормаль 3, высота 1. */
export const FLOATS = 7;

/**
 * Псевдослучайное число по целой клетке.
 *
 * @param {number} x - Целая координата клетки.
 * @param {number} y - Целая координата клетки.
 * @param {number} z - Целая координата клетки.
 * @param {number} seed - Целое зерно.
 * @returns {number} Число от 0 включительно до 1.
 */
export function cell(x, y, z, seed) {
  let h = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Плавный шум в пространстве.
 *
 * @param {number} x - Координата в длинах волны.
 * @param {number} y - Координата в длинах волны.
 * @param {number} z - Координата в длинах волны.
 * @param {number} seed - Целое зерно.
 * @returns {number} Значение от −1 до 1.
 */
export function noise(x, y, z, seed) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
  const a = cell(i, j, k, seed), b = cell(i + 1, j, k, seed), c = cell(i, j + 1, k, seed), d = cell(i + 1, j + 1, k, seed);
  const e = cell(i, j, k + 1, seed), f = cell(i + 1, j, k + 1, seed), g = cell(i, j + 1, k + 1, seed), h = cell(i + 1, j + 1, k + 1, seed);
  const near = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v, far = e + (f - e) * u + (g - e) * v + (e - f - g + h) * u * v;
  return (near + (far - near) * w) * 2 - 1;
}

/**
 * Кратеры одного размера. Кратер целиком лежит в своей клетке, поэтому смотреть соседние не нужно.
 *
 * @param {number} x - Место в метрах от центра планеты.
 * @param {number} y - Место в метрах от центра планеты.
 * @param {number} z - Место в метрах от центра планеты.
 * @param {number} size - Сторона клетки в метрах; воронка с валом и выбросами занимает от трети до девяти десятых этой стороны.
 * @param {number} seed - Целое зерно.
 * @param {number} share - Доля клеток с кратером, от 0 до 1.
 * @param {number} bowl - Глубина свежего маленького кратера в долях его радиуса: на Луне около 0.35, на Марсе их сгладили ветер и пыль.
 * @returns {number} Прибавка высоты в метрах.
 */
export function craters(x, y, z, size, seed, share, bowl) {
  const i = Math.floor(x / size), j = Math.floor(y / size), k = Math.floor(z / size);
  if (cell(i, j, k, seed) >= share) return 0;
  const lot = cell(i, j, k, seed + 1), big = 0.16 + 0.3 * lot * lot, room = 1 - 2 * big;   // мелких больше, чем крупных
  const dx = x / size - i - big - room * cell(i, j, k, seed + 2), dy = y / size - j - big - room * cell(i, j, k, seed + 3), dz = z / size - k - big - room * cell(i, j, k, seed + 4);
  const r = Math.sqrt(dx * dx + dy * dy + dz * dz) / big; if (r >= 1) return 0;
  const rim = size * big * 0.6, deep = bowl * rim / (1 + rim / 12000) * (0.3 + 0.7 * cell(i, j, k, seed + 5)), q = r / 0.6;   // крупные кратеры мельче относительно ширины, старые сглажены
  return deep * (r < 0.6 ? Math.max(rim > 8000 ? -0.72 : -1, 1.25 * q * q - 1) : 0.25 * ((1 - r) / 0.4) * ((1 - r) / 0.4));   // у крупных плоское дно
}

/**
 * Высота над средним радиусом.
 *
 * @param {number} x - Направление от центра, единичный вектор.
 * @param {number} y - Направление от центра.
 * @param {number} z - Направление от центра.
 * @param {{radius: number, seed: number, relief: number, pits: number[], bowl: number}} planet - Радиус в метрах, зерно, размах рельефа в метрах
 *   и кратеры: каждое число в pits это ещё один слой, доля клеток с кратером от 0 до 1; bowl — их глубина, см. craters.
 * @param {number} finest - Самая короткая волна в метрах: мельче на этом уровне не видно. Для ходьбы — 1.
 * @returns {number} Высота в метрах.
 */
export function height(x, y, z, planet, finest = 1) {
  const { radius, seed, relief, pits, bowl } = planet, px = x * radius, py = y * radius, pz = z * radius;
  const rough = 0.5 + 0.5 * noise(px / 9e5, py / 9e5, pz / 9e5, seed + 91), peaks = Math.max(0, noise(px / 6e5, py / 6e5, pz / 6e5, seed + 92) - 0.15);
  let h = 0, wave = radius * 1.1, amp = relief;
  for (let o = 0; wave >= finest; o++, wave *= 0.5, amp *= 0.58) {
    const n = noise(px / wave, py / wave, pz / wave, seed + o);
    h += o < 5 ? n * amp : n * amp * (0.35 + 0.9 * rough);
    if (o > 3 && o < 13 && peaks > 0) h += (1 - Math.abs(n)) * amp * 3.2 * peaks;
  }
  for (let size = 5e5, n = 200; size > finest * 4 && size > 40; size /= 3.1, n += 10) for (let i = 0; i < pits.length; i++) h += craters(px + i * size * 0.37, py + i * size * 0.61, pz + i * size * 0.23, size, seed + n + i * 1000, pits[i], bowl);
  return h;
}

/**
 * Точка на сфере по грани куба. Формула без тангенса: ответ одинаков во всех браузерах.
 *
 * @param {number} face - Грань от 0 до 5: +x, −x, +y, −y, +z, −z.
 * @param {number} u - Место на грани от −1 до 1.
 * @param {number} v - Место на грани от −1 до 1.
 * @returns {number[]} Единичный вектор от центра планеты.
 */
export function onSphere(face, u, v) {
  const s = face & 1 ? -1 : 1, a = face >> 1;
  const x = a === 0 ? s : a === 1 ? v : u * s, y = a === 0 ? u * s : a === 1 ? s : v, z = a === 0 ? v : a === 1 ? u * s : s, xx = x * x, yy = y * y, zz = z * z;
  const X = x * Math.sqrt(1 - yy / 2 - zz / 2 + yy * zz / 3), Y = y * Math.sqrt(1 - zz / 2 - xx / 2 + zz * xx / 3), Z = z * Math.sqrt(1 - xx / 2 - yy / 2 + xx * yy / 3), l = Math.sqrt(X * X + Y * Y + Z * Z);
  return [X / l, Y / l, Z / l];
}

/**
 * Участок поверхности: сетка вершин вокруг своей середины и юбка по краям, которая прячет щели между уровнями.
 *
 * @param {{radius: number, seed: number, relief: number}} planet - Планета, см. height.
 * @param {number} face - Грань куба от 0 до 5.
 * @param {number} level - Уровень: на стороне грани 2^level участков.
 * @param {number} ix - Номер участка по стороне грани.
 * @param {number} iy - Номер участка по другой стороне.
 * @returns {{center: number[], data: Float32Array, reach: number}} Середина в метрах от центра планеты (double),
 *   вершины относительно неё и радиус шара, в который участок помещается.
 */
export function buildPatch(planet, face, level, ix, iy) {
  const step = 2 / (GRID * 2 ** level), u0 = -1 + ix * GRID * step, v0 = -1 + iy * GRID * step, wide = GRID + 3, spacing = planet.radius * step * 0.8;
  const at = (u, v) => { const d = onSphere(face, u, v), r = planet.radius + height(d[0], d[1], d[2], planet, Math.max(1, spacing * 2)); return [d[0] * r, d[1] * r, d[2] * r, r - planet.radius]; };
  const center = at(u0 + GRID * step / 2, v0 + GRID * step / 2).slice(0, 3), [cx, cy, cz] = center, P = new Float64Array(wide * wide * 4);
  for (let j = 0, n = 0; j < wide; j++) for (let i = 0; i < wide; i++, n += 4) { const p = at(u0 + (i - 1) * step, v0 + (j - 1) * step); P[n] = p[0] - cx; P[n + 1] = p[1] - cy; P[n + 2] = p[2] - cz; P[n + 3] = p[3]; }
  const side = GRID + 1, data = new Float32Array((side * side + side * 4) * FLOATS), inward = Math.sqrt(cx * cx + cy * cy + cz * cz), drop = spacing * GRID * 0.06; let reach = 0, o = 0;
  const put = (i, j, down) => {
    const n = ((j + 1) * wide + i + 1) * 4, e = n + 4, w = n - 4, t = n + wide * 4, b = n - wide * 4;
    const ax = P[e] - P[w], ay = P[e + 1] - P[w + 1], az = P[e + 2] - P[w + 2], bx = P[t] - P[b], by = P[t + 1] - P[b + 1], bz = P[t + 2] - P[b + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, x = P[n] - cx / inward * down, y = P[n + 1] - cy / inward * down, z = P[n + 2] - cz / inward * down;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = nx / l; data[o + 4] = ny / l; data[o + 5] = nz / l; data[o + 6] = P[n + 3]; o += FLOATS; reach = Math.max(reach, x * x + y * y + z * z);
  };
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) put(i, j, 0);
  for (let i = 0; i < side; i++) put(i, 0, drop); for (let i = 0; i < side; i++) put(i, GRID, drop); for (let i = 0; i < side; i++) put(0, i, drop); for (let i = 0; i < side; i++) put(GRID, i, drop);
  return { center, data, reach: Math.sqrt(reach) };
}

/**
 * Треугольники участка. Они одинаковы у всех участков.
 *
 * @returns {Uint16Array} Номера вершин.
 */
export function patchIndex() {
  const out = [], side = GRID + 1, base = side * side;
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * side + i; out.push(a, a + 1, a + side, a + 1, a + side + 1, a + side); }
  for (let e = 0; e < 4; e++) for (let i = 0; i < GRID; i++) {
    const top = e === 0 ? i : e === 1 ? GRID * side + i : e === 2 ? i * side : i * side + GRID, next = top + (e < 2 ? 1 : side), low = base + e * side + i;
    if (e === 0 || e === 3) out.push(top, low, next, next, low, low + 1); else out.push(top, next, low, next, low + 1, low);
  }
  return new Uint16Array(out);
}
