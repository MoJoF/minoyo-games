// Рисование сцены в изометрии двумя цветами. Предметы — настоящие объёмы: для каждой точки экрана известно, что там стоит и на какой глубине,
// поэтому героиня правильно заходит за мебель, а контуры и тени получаются сами. Без DOM: работает и в проверках.
// Оси: x — вправо-вниз, y — влево-вниз, z — вверх; единица — одна точка экрана. На экране: X = x − y, Y = (x + y) / 2 − z.
export const project = (x, y, z) => [x - y, (x + y) / 2 - z];
/** Насколько точка близко к зрителю: чем больше, тем ближе. */
export const near = (x, y, z) => x + y + z;
/** Линия на текстуре: line(0.9) — штрих по поверхности такой светлоты. */
export const line = (tone) => -tone;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Светлоту сводим к четырём узорам: чистое поле, сетка, редкие точки, сплошная тень. Больше — уже рябит. */
const dots = (l) => (l >= 0.66 ? 1 : l >= 0.34 ? 0.5 : l >= 0.17 ? 0.25 : 0);
const TOP = 0, LEFT = 1, RIGHT = 2;   // LEFT — грань, смотрящая влево-вниз (+y), RIGHT — вправо-вниз (+x)

/** Набор деталей: место складывает сюда свои предметы. */
export function createKit() {
  const things = []; let order = 0;
  return {
    things,
    /** Следующий предмет: при появлении места он дорисуется после предыдущих. */
    next() { order++; },
    /** Брусок. o: tone — светлота, top / left / right — светлота грани или рисунок (u, v) => светлота, join — общий контур с соседями в одной плоскости, fuse — и с ступеньками тоже (дуга мостика), ghost — сквозь него ходят, climb: false — на него не залезть, даже если он низкий. */
    box([x, y, z], [w, d, h], o = {}) { things.push({ kind: 'box', x0: x, y0: y, z0: z, x1: x + w, y1: y + d, z1: z + h, tone: 0.95, order, ...o }); },
    /** Невидимое: само не рисуется, но загораживает свет (потолок, стена выше среза). С { ghost: false, clear: true } — наоборот: света не загораживает, но сквозь него не пройти. */
    shutter([x, y, z], [w, d, h], o = {}) { things.push({ kind: 'shutter', x0: x, y0: y, z0: z, x1: x + w, y1: y + d, z1: z + h, ghost: true, ...o }); },
    /** Круглое: стол, абажур, коврик. С общим join круги сливаются в одну гладкую форму: так сделана крыша беседки. */
    disc([x, y, z], r, h, o = {}) { things.push({ kind: 'disc', cx: x, cy: y, r, x0: x - r, y0: y - r, x1: x + r, y1: y + r, z0: z, z1: z + h, tone: 0.95, order, ...o }); },
    /** Шар: крона, куст, камень. Тень от него — от бруска внутри. o.leaf — рисунок (вправо, вниз) => светлота в точках экрана от середины. */
    ball([x, y, z], r, o = {}) { const s = r * 0.72; things.push({ kind: 'ball', cx: x, cy: y, cz: z, r, x0: x - r, y0: y - r, x1: x + r, y1: y + r, z0: z - r, z1: z + r, tone: 0.95, order, ghost: true, clear: true, ...o }); things.push({ kind: 'shutter', x0: x - s, y0: y - s, z0: z - s, x1: x + s, y1: y + s, z1: z + s, ghost: true, wet: o.wet }); },
    /** Конус: ярус ёлки. o.leaf — как у шара. */
    cone([x, y, z], r, h, o = {}) { const s = r * 0.5; things.push({ kind: 'cone', cx: x, cy: y, r, h, x0: x - r, y0: y - r, x1: x + r, y1: y + r, z0: z, z1: z + h, tone: 0.95, order, ghost: true, clear: true, ...o }); things.push({ kind: 'shutter', x0: x - s, y0: y - s, z0: z, x1: x + s, y1: y + s, z1: z + h * 0.6, ghost: true, wet: o.wet }); },
    /** Рисунок точками: '#' — тёмная, '.' — светлая, пробел — пусто. Стоит в точке серединой нижней строки.
     *  o.bare — одни линии, без контура. o.plane — рисунок уже изометрический и тянется вдоль оси x: '-' — линия, '=' — бумага, контур сам не добавляется, а точка [x, y, z] — это столбец и строка plane. */
    art([x, y, z], rows, o = {}) { things.push({ kind: 'art', x, y, z, rows, order, ghost: true, ...o }); },
  };
}

function bounds(things) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const add = (x, y) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); };
  for (const t of things) {
    if (t.kind === 'shutter') continue;
    if (t.kind === 'art') { const [X, Y] = project(t.x, t.y, t.z), w = Math.max(...t.rows.map((r) => r.length)); add(X - w, Y - t.rows.length - 2); add(X + w, Y + 2); continue; }
    add(t.x0 - t.y1, (t.x0 + t.y0) / 2 - t.z1); add(t.x1 - t.y0, (t.x1 + t.y1) / 2 - t.z0);
  }
  return { ox: Math.floor(a) - 3, oy: Math.floor(b) - 3, w: Math.ceil(c - a) + 7, h: Math.ceil(d - b) + 7 };
}

/** Раскладывает предметы по точкам: что видно (face), как далеко (deep), какой светлоты (tone), линия ли это (mark), чем и когда нарисовано (order). */
export function raster(things, B = bounds(things), only = null) {
  const { ox, oy, w, h } = B, n = w * h;   // only — точки, которые нужны: для отражений считаем одну воду
  const S = { ox, oy, w, h, only, things, deep: new Float32Array(n).fill(-1e9), face: new Uint16Array(n), side: new Uint8Array(n), tone: new Float32Array(n), mark: new Uint8Array(n), order: new Uint16Array(n), art: new Uint8Array(n) };
  const ids = new Map(); let last = 0, L = 0, R = w - 1, U = 0, V = h - 1; if (only) { L = w; R = 0; U = h; V = 0; for (let Y = 0, i = 0; Y < h; Y++) for (let X = 0; X < w; X++, i++) if (only[i]) { if (X < L) L = X; if (X > R) R = X; if (Y < U) U = Y; V = Y; } }
  const idOf = (key) => { if (key === null) return ++last; if (!ids.has(key)) ids.set(key, ++last); return ids.get(key); };
  const put = (i, D, id, side, tone, order) => { S.deep[i] = D; S.face[i] = id; S.side[i] = side; S.mark[i] = tone < 0 ? 1 : 0; S.tone[i] = Math.abs(tone); S.order[i] = order; S.art[i] = 0; };
  for (const t of things) {
    if (t.kind === 'shutter') continue;
    if (t.kind === 'art') { stamp(S, t, ++last); continue; }
    const skin = (side) => { const s = side === TOP ? t.top : side === LEFT ? t.left : t.right; return s ?? t.tone; }, at = [t.z1, t.y1, t.x1];
    const X0 = Math.max(L, Math.floor(t.x0 - t.y1) - ox - 1), X1 = Math.min(R, Math.ceil(t.x1 - t.y0) - ox + 1), Y0 = Math.max(U, Math.floor((t.x0 + t.y0) / 2 - t.z1) - oy - 1), Y1 = Math.min(V, Math.ceil((t.x1 + t.y1) / 2 - t.z0) - oy + 1);
    const face = [0, 0, 0].map((_, side) => (t.kind === 'disc' ? (side === RIGHT ? 0 : idOf(t.join || null)) : t.kind === 'ball' || t.kind === 'cone' ? (side ? 0 : idOf(t.join || null)) : idOf(t.fuse ? `${t.fuse}:${side === LEFT}` : t.join ? `${t.join}:${side}:${at[side]}` : null))), top = skin(TOP), left = skin(LEFT), right = skin(RIGHT);
    for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
      const a = X + ox + 0.5, b = Y + oy + 0.5, i = Y * w + X; let x, y, z; if (only && !only[i]) continue;
      if (t.kind === 'ball') {
        const p = a / 2 - t.cx, q = -a / 2 - t.cy, r = -b - t.cz, B = p + q + r, d = B * B - 3 * (p * p + q * q + r * r - t.r * t.r); if (d < 0) continue; const s = (Math.sqrt(d) - B) / 1.5, D = 1.5 * s - b; if (D <= S.deep[i]) continue;
        const nx = s / 2 + p, ny = s / 2 + q, nz = s / 2 + r; put(i, D, face[0], nz >= nx && nz >= ny ? TOP : ny > nx ? LEFT : RIGHT, t.leaf ? t.leaf(a - t.cx + t.cy, b - (t.cx + t.cy) / 2 + t.cz) : t.tone, t.order); continue;
      }
      if (t.kind === 'cone') {
        const p = a / 2 - t.cx, q = -a / 2 - t.cy, k = (t.r / t.h) ** 2, m = t.z1 + b, A = 2 - k, B = p + q + k * m, d = B * B - A * (p * p + q * q - k * m * m); if (d < 0) continue; let u = (Math.sqrt(d) - B) / A; if (u - b > t.z1) u = (-Math.sqrt(d) - B) / A; z = u - b; const D = 3 * u - b; if (z < t.z0 || z > t.z1 || D <= S.deep[i]) continue;
        const nx = u + p, ny = u + q, nz = Math.sqrt(k) * Math.hypot(nx, ny); put(i, D, face[0], nz >= nx && nz >= ny ? TOP : ny > nx ? LEFT : RIGHT, t.leaf ? t.leaf(a - t.cx + t.cy, b - (t.cx + t.cy) / 2 + t.z1) : t.tone, t.order); continue;
      }
      // верх
      const s = 2 * (b + t.z1); x = (s + a) / 2; y = (s - a) / 2;
      if (t.kind === 'disc' ? (x - t.cx) ** 2 + (y - t.cy) ** 2 <= t.r ** 2 : x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1) { const D = x + y + t.z1; if (D > S.deep[i]) put(i, D, face[0], TOP, typeof top === 'function' ? top(x - t.x0, y - t.y0) : top, t.order); continue; }
      if (t.kind === 'disc') {
        const p = a - (t.cx - t.cy), q = 2 * t.r ** 2 - p * p; if (q <= 0) continue; const m = t.cx + t.cy + Math.sqrt(q); z = m / 2 - b;
        if (z >= t.z0 && z < t.z1) { const D = m + z; if (D > S.deep[i]) put(i, D, face[1], t.join ? TOP : p < 0 ? LEFT : RIGHT, typeof left === 'function' ? left(p + t.r * 1.42, z - t.z0) : left, t.order); } continue;
      }
      y = t.x1 - a; z = (t.x1 + y) / 2 - b;   // правая грань
      if (y >= t.y0 && y < t.y1 && z >= t.z0 && z < t.z1) { const D = t.x1 + y + z; if (D > S.deep[i]) put(i, D, face[2], RIGHT, typeof right === 'function' ? right(y - t.y0, z - t.z0) : right, t.order); continue; }
      x = t.y1 + a; z = (x + t.y1) / 2 - b;   // левая грань
      if (x >= t.x0 && x < t.x1 && z >= t.z0 && z < t.z1) { const D = x + t.y1 + z; if (D > S.deep[i]) put(i, D, face[1], LEFT, typeof left === 'function' ? left(x - t.x0, z - t.z0) : left, t.order); }
    }
  }
  return S;
}
/** Точки рисунка с контуром вокруг: [dx, dy, что], где что — 1 светлая, 0 тёмная, 2 контур. */
const cut = new WeakMap();
export function pixels(rows) {
  if (cut.has(rows)) return cut.get(rows); const h = rows.length, w = Math.max(...rows.map((r) => r.length)), at = (x, y) => { const c = rows[y]?.[x]; return c === '#' || c === '.'; }, out = [], mid = w >> 1;
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) { if (at(x, y)) out.push([x - mid, y - h + 1, rows[y][x] === '.' ? 1 : 0]); else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out.push([x - mid, y - h + 1, 2]); }
  cut.set(rows, out); return out;
}
/** Ореол: точки сразу за контуром. Без него Юна теряется на тёмном. */
const halos = new WeakMap();
export function halo(rows) {
  if (halos.has(rows)) return halos.get(rows); const all = pixels(rows), has = new Set(all.map(([x, y]) => `${x},${y}`)), out = new Map();
  for (const [x, y, v] of all) if (v === 2) for (const [a, b] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) { const k = `${x + a},${y + b}`; if (!has.has(k) && y + b <= 0) out.set(k, [x + a, y + b]); }
  const list = [...out.values()]; halos.set(rows, list); return list;
}
function stamp(S, t, id) {
  const [X, Y] = project(t.x, t.y, t.z), bx = Math.round(X) - S.ox, by = Math.round(Y) - S.oy;
  if (t.plane) {
    const [cx, cy] = t.plane; t.rows.forEach((r, j) => [...r].forEach((c, k) => {
      const u = k - cx, x = bx + u, y = by + j - cy, i = y * S.w + x; if (c === ' ' || x < 0 || y < 0 || x >= S.w || y >= S.h) return; const D = near(t.x + u, t.y, t.z - (j - cy) + u / 2) + (t.lift || 1.5);
      if (D > S.deep[i]) { S.deep[i] = D; S.face[i] = id; S.side[i] = TOP; S.mark[i] = 0; S.tone[i] = 1; S.order[i] = t.order; S.art[i] = { '#': 1, '.': 2, '-': 3, '=': 4 }[c]; }
    })); return;
  }
  for (const [dx, up, v] of pixels(t.rows)) {
    if (t.bare && v === 2) continue; const x = bx + (t.flip ? -dx : dx), dy = t.down ? -up : up, y = by + dy, i = y * S.w + x; if (x < 0 || y < 0 || x >= S.w || y >= S.h) continue; const D = near(t.x, t.y, t.z - dy) + (t.lift || 1.5);
    if (D > S.deep[i]) { S.deep[i] = D; S.face[i] = id; S.side[i] = TOP; S.mark[i] = 0; S.tone[i] = v; S.order[i] = t.order; S.art[i] = t.bare ? 3 : 1 + v; }
  }
}

/** Закрыт ли свет: идём от точки к источнику и смотрим, не упёрлись ли в брусок. */
function blocked(boxes, x, y, z, dx, dy, dz, far) {
  for (let k = 0; k < boxes.length; k++) {
    const b = boxes[k]; let lo = 0.01, hi = far;
    let p = (b.x0 - x) / dx, q = (b.x1 - x) / dx; if (p > q) { const r = p; p = q; q = r; } if (p > lo) lo = p; if (q < hi) hi = q; if (lo >= hi) continue;
    p = (b.y0 - y) / dy; q = (b.y1 - y) / dy; if (p > q) { const r = p; p = q; q = r; } if (p > lo) lo = p; if (q < hi) hi = q; if (lo >= hi) continue;
    p = (b.z0 - z) / dz; q = (b.z1 - z) / dz; if (p > q) { const r = p; p = q; q = r; } if (p > lo) lo = p; if (q < hi) hi = q; if (lo < hi) { if (k) { boxes[k] = boxes[0]; boxes[0] = b; } return true; }
  }
  return false;
}
const TILE = 12;   // сторона клетки, для которой предметы отбираются вместе
const nudge = (v) => (Math.abs(v) < 1e-4 ? 1e-4 : v);

/**
 * Свет и контуры: из разложенной сцены — точки 0 (тёмная) и 1 (светлая).
 * look: day — светлая бумага и тёмные линии (без наушников), иначе наоборот; base — свет на верх, левую и правую грань;
 * flat — это отражение: без контуров, тени горизонтальной штриховкой; sun — { to: [x, y, z], power } издалека; crisp — рисунок пола виден и на солнце, grooves — и в полутьме; lamps — [{ at, far, power }]. ink — если дать, отметит в нём линии: они появляются раньше заливки.
 */
export function shade(S, look, ink) {
  const { w, h, ox, oy } = S, n = w * h, out = new Uint8Array(n), lit = new Float32Array(n), glare = new Uint8Array(n), day = look.day, base = look.base, lamps = look.lamps || [], sun = look.sun, boxes = S.things.filter((t) => t.kind !== 'art' && !t.clear);
  const sn = sun && Math.hypot(...sun.to), to = sun && sun.to.map((v) => nudge(v / sn)), roof = boxes.reduce((m, t) => Math.max(m, t.z1), 0);
  const px = new Float64Array(TILE * TILE), py = new Float64Array(TILE * TILE), pz = new Float64Array(TILE * TILE);
  // Экран делим на клетки: для каждой заранее отбираем предметы, которые могут заслонить ей свет, — точек много, а таких предметов мало
  for (let ty = 0; ty < h; ty += TILE) for (let tx = 0; tx < w; tx += TILE) {
    const yy = Math.min(h, ty + TILE), xx = Math.min(w, tx + TILE); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, any = false;
    for (let Y = ty; Y < yy; Y++) for (let X = tx; X < xx; X++) {
      const i = Y * w + X; if (!S.face[i] || S.art[i] || (S.only && !S.only[i])) { lit[i] = day ? 1 : 0; continue; }
      const a = X + ox + 0.5, b = Y + oy + 0.5, sum = (S.deep[i] + b) * 2 / 3, side = S.side[i], j = (Y - ty) * TILE + X - tx, x = px[j] = (sum + a) / 2 + (side === RIGHT ? 0.2 : 0), y = py[j] = (sum - a) / 2 + (side === LEFT ? 0.2 : 0), z = pz[j] = sum / 2 - b + (side === TOP ? 0.2 : 0);
      any = true; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    if (!any) continue;
    /** Предметы между клеткой и источником; dx, dy, dz — до него самое дальнее. */
    const between = (ax, bx, ay, by, az, bz) => boxes.filter((t) => t.x0 <= Math.max(x1, bx) && t.x1 >= Math.min(x0, ax) && t.y0 <= Math.max(y1, by) && t.y1 >= Math.min(y0, ay) && t.z0 <= Math.max(z1, bz) && t.z1 >= Math.min(z0, az));
    let shade = null; if (to) { const far = to[2] > 0.01 ? Math.min(400, Math.max(0, roof - z0) / to[2] + 1) : 400, d = to.map((v) => v * far); shade = between(x0 + Math.min(0, d[0]), x1 + Math.max(0, d[0]), y0 + Math.min(0, d[1]), y1 + Math.max(0, d[1]), z0 + Math.min(0, d[2]), z1 + Math.max(0, d[2])); }
    const near = lamps.map((p) => { const [x, y, z] = p.at, dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1), dz = Math.max(z0 - z, 0, z - z1); return dx * dx + dy * dy + dz * dz > p.far * p.far ? null : between(x, x, y, y, z, z); });
    for (let Y = ty; Y < yy; Y++) for (let X = tx; X < xx; X++) {
      const i = Y * w + X; if (!S.face[i] || S.art[i] || (S.only && !S.only[i])) continue; const j = (Y - ty) * TILE + X - tx, x = px[j], y = py[j], z = pz[j], side = S.side[i]; let l = base[side];
      if (to) { const f = side === TOP ? to[2] : side === LEFT ? to[1] : to[0]; if (f > 0 && !blocked(shade, x, y, z, to[0], to[1], to[2], 400)) { l += f * sun.power; glare[i] = 1; } }
      for (let n = 0; n < lamps.length; n++) {
        const p = lamps[n]; if (!near[n]) continue; const dx = p.at[0] - x, dy = p.at[1] - y, dz = p.at[2] - z, d = Math.hypot(dx, dy, dz); if (d > p.far) continue; const f = (side === TOP ? dz : side === LEFT ? dy : dx) / (d + 4); if (f <= 0) continue;
        if (!blocked(near[n], x, y, z, nudge(dx), nudge(dy), nudge(dz), p.soft ? 0.8 : 0.97)) l += p.power * (0.35 + 0.65 * f) * (1 - d / p.far) ** 1.2;
      }
      lit[i] = l * S.tone[i];
    }
  }
  for (let Y = 0, i = 0; Y < h; Y++) for (let X = 0; X < w; X++, i++) {
    const art = S.art[i]; if (art) { if (ink) ink[i] = 1; out[i] = art === 3 ? (day ? 0 : 1) : art === 4 ? (day ? 1 : 0) : art - 1; continue; }
    if (look.flat) { if (!S.face[i]) continue; const l = lit[i] > 2 ? 1 : day ? 0.5 : Math.max(lit[i], 0.2), r = Y + oy; out[i] = l >= 0.66 ? 1 : l >= 0.34 ? r & 1 : l >= 0.17 ? +((r & 3) === 1) : 0; continue; }
    const r = X + 1 < w ? i + 1 : i, d = Y + 1 < h ? i + w : i, me = S.face[i], other = S.face[r] !== me && !S.art[r] ? r : S.face[d] !== me && !S.art[d] ? d : -1;
    // по сетке линии рисунка не видно, только грязь: доски проступают там, где светло или совсем темно. Прямое солнце их засвечивает
    // в полутьме доски держатся на паре линий: тёмная щель и светлый край над ней (ночью наоборот)
    const half = other < 0 && look.grooves && S.mark[i] && S.side[i] === TOP ? dots(lit[i]) : 0; if (half === 0.25 || half === 0.5) { if (ink) ink[i] = 1; const v = half === 0.25 || !day ? 1 : 0; out[i] = v; if (half === 0.5 && Y > 0 && S.face[i - w] === me && !S.mark[i - w]) out[i - w] = 1 - v; continue; }
    if (other >= 0 || (S.mark[i] && (look.crisp || !glare[i]) && dots(lit[i]) !== 0.5)) { if (ink) ink[i] = 1; const l = other < 0 ? lit[i] : !me ? lit[other] : !S.face[other] ? lit[i] : (lit[i] + lit[other]) / 2; out[i] = l < (day ? 0.3 : 0.58) ? 1 : 0; if (other >= 0 && (!me || !S.face[other])) out[i] = day ? 0 : 1; continue; }
    out[i] = me ? (dots(lit[i]) > BAYER[(((Y + oy) & 3) << 2) | ((X + ox) & 3)] ? 1 : 0) : day ? 1 : 0;
  }
  return out;
}
