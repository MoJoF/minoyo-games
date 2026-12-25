// Из чего собираются места: бруски, стены, полы, лестницы и две готовые планировки этажа.
// Оси: x — вправо-вниз, y — влево-вниз, z — вверх. Единица — одна точка экрана.
export const rect = (x0, y0, x1, y1, more) => ({ x0, y0, x1, y1, ...more });

/** t — всё место зеркально: x и y поменяны местами. Обстановку пишем как обычно, размеры меняет сам. */
export function builder(t = false) {
  const L = { boxes: [], walls: [], floors: [], items: [] };
  const k = {
    L, t, at: (x, y) => (t ? [y, x] : [x, y]), turn: (a) => (t ? Math.PI / 2 - a : a),
    /** Объём для рисования; solid — об него бьются, low — порог: край рояля можно перенести над ним. */
    box(x, y, z, w, d, h, mat, o = {}) { if (t) [x, y, w, d] = [y, x, d, w]; L.boxes.push({ x0: x, y0: y, z0: z, x1: x + w, y1: y + d, z1: z + h, mat, tag: o.tag }); if (o.solid || o.low) L.walls.push(rect(x, y, x + w, y + d, { low: !!o.low, tag: o.tag })); return k; },
    wall(x0, y0, x1, y1, tag) { if (t) [x0, y0, x1, y1] = [y0, x0, y1, x1]; L.walls.push(rect(x0, y0, x1, y1, { tag })); return k; },
    floor(x0, y0, x1, y1, z, mat, deep = 4) { k.slope(x0, y0, x1, y1, 'x', z, z); if (mat) k.box(x0, y0, z - deep, x1 - x0, y1 - y0, deep, mat); return k; },
    /** Наклон: a — высота у меньшей координаты, b — у большей. */
    slope(x0, y0, x1, y1, axis, a, b) { L.floors.push(t ? rect(y0, x0, y1, x1, { a, b, axis: axis === 'x' ? 'y' : 'x' }) : rect(x0, y0, x1, y1, { a, b, axis })); return k; },
    /** Лестница: рисуется ступенями, а под ногами — ровный наклон. */
    stairs(x0, y0, x1, y1, axis, a, b, n, mat, base = 0) {
      k.slope(x0, y0, x1, y1, axis, a, b); const len = axis === 'x' ? x1 - x0 : y1 - y0;
      for (let i = 0; i < n; i++) { const z = a + ((b - a) * (i + 0.5)) / n, s = (len * i) / n, w = len / n; if (axis === 'x') k.box(x0 + s, y0, base, w, y1 - y0, z - base, mat); else k.box(x0, y0 + s, base, x1 - x0, w, z - base, mat); } return k;
    },
    item(kind, x, y, a = 0, more = {}) { const [p, q] = k.at(x, y); L.items.push({ kind, x: p, y: q, a: k.turn(a), ...more }); return k; },
  };
  return k;
}

export const H = 62;   // высота этажа
/** Перила: столбики и поручень. */
const rails = (k) => ({ rail: (x, y, z) => k.box(x, y, z, 2, 2, 13, 'iron').box(x - 0.5, y - 0.5, z + 13, 3, 3, 2, 'wood'), bar: (x, y, z, w, d) => k.box(x, y, z + 13, w, d, 2, 'wood') });
/** Поручень вдоль x с рядом столбиков; za и zb — высота на концах. */
function fence(k, x0, x1, y, za, zb = za) { const { rail, bar } = rails(k), len = x1 - x0, n = za === zb ? 1 : 48, m = Math.max(2, Math.round(len / 12.4)); for (let i = 0; i < n; i++) bar(x0 + (len * i) / n, y, za + ((zb - za) * i) / n, len / n + 0.6, 2.4); for (let i = za === zb ? 1 : 0; i < m; i++) rail(x0 + (len * i) / m, y, za + ((zb - za) * i) / m); }
function fenceY(k, y0, y1, x, za, zb = za) { const { rail, bar } = rails(k), len = y1 - y0, n = za === zb ? 1 : 48, m = Math.max(2, Math.round(len / 12.4)); for (let i = 0; i < n; i++) bar(x, y0 + (len * i) / n, za + ((zb - za) * i) / n, 2.4, len / n + 0.6); for (let i = za === zb ? 1 : 0; i < m; i++) rail(x, y0 + (len * i) / m, za + ((zb - za) * i) / m); }
const walls = (k, paint) => ({ back: (x, w, z) => k.box(x, -8, 0, w, 8, z + 26, paint).box(x, -8, z + 26, w, 8, H - 26, 'chalk'), side: (y, d, z) => k.box(-8, y, 0, 8, d, z + 26, paint).box(-8, y, z + 26, 8, d, H - 26, 'chalk') });

/**
 * Планировка «уголком»: снизу по маршу налево на площадку шириной lx, вдоль неё к задней стене и вторым маршем направо.
 * Площадка на высоте 50, верх на высоте 100.
 */
export function corner(k, lx, { paint, low, top }) {
  const a = lx, b = lx + 100, W = lx + 312; k.floor(a, 84, W, 200, 0, low).floor(b, 200, W, 340, 0, low);
  k.stairs(a, 200, b, 284, 'x', 50, 0, 10, 'step').floor(0, 0, a, 284, 50, top, 50); k.stairs(a, 0, b, 84, 'x', 50, 100, 10, 'step').floor(b, 0, b + 112, 84, 100, top, 100).stairs(b + 112, 0, b + 152, 84, 'x', 100, 120, 4, 'step');
  const { back, side } = walls(k, paint); back(-8, a + 8, 50); for (let i = 0; i < 5; i++) back(a + i * 20, 20, 60 + i * 10); back(b, 112, 100); back(b + 112, 20, 110); back(b + 132, 20, 120); side(0, 284, 50);
  k.wall(-60, -20, W + 40, 0).wall(-20, -20, 0, 300).wall(-20, 284, b, 304).wall(b - 20, 284, b, 360).wall(b - 20, 340, W + 20, 360).wall(W, 60, W + 20, 360).wall(a, 84, W + 4, 92).wall(a, 84, a + 8, 200).wall(a, 192, b, 200).wall(b + 152, -20, b + 172, 84);
  // стена нижней площадки: проём, откуда пришли, и окно
  const q = b - 188; k.box(300 + q, 76, 0, 100, 8, 26, paint).box(300 + q, 76, 26, 100, 8, 60, 'chalk').box(322 + q, 84, 0, 60, 1, 58, 'dark').box(318 + q, 84, 0, 4, 3, 62, 'plinth').box(382 + q, 84, 0, 4, 3, 62, 'plinth').box(318 + q, 84, 58, 68, 3, 4, 'plinth');
  k.box(200 + q, 84, 34, 44, 1, 40, 'frame').box(202 + q, 85, 36, 19, 0.6, 36, 'lit').box(223 + q, 85, 36, 19, 0.6, 36, 'lit').box(196 + q, 84, 29, 52, 7, 4, 'plinth').box(254 + q, 84, 8, 30, 4, 14, 'chalk');
  fence(k, a, a + 98, 198, 49.5, -0.5); fence(k, a, a + 98, 84, 49.5, 99.5); fenceY(k, 84, 200, a, 50); fence(k, b, b + 112, 84, 100);
  k.box(0, 281, 50, a, 3, 6, 'plinth').box(b, 337, 0, 212, 3, 6, 'plinth').box(W - 3, 92, 0, 3, 248, 6, 'plinth'); return { W, D: 340, q };
}
/**
 * Планировка «коридором»: снизу прямым маршем к задней стене, а вдоль неё — длинная площадка; второй марш в её левом конце.
 * nook — ниша сбоку от площадки, [x0, x1, глубина]. lane — ширина прохода у стены и марша наверх: где он узкий, двоим не разойтись.
 */
export function corridor(k, { paint, low, top, W = 480, nook = null, lane = 100 }) {
  k.floor(300, 200, W, 340, 0, low).floor(400, 100, W, 200, 0, low).stairs(300, 100, 400, 200, 'y', 50, 0, 10, 'step').floor(lane < 100 ? 300 : 100, 0, W, 100, 50, top, 50).stairs(0, 0, 100, lane, 'x', 100, 50, 10, 'step'); if (lane < 100) k.floor(100, 0, 300, lane, 50, top, 50);
  const { back, side } = walls(k, paint), edge = lane - 2; back(100, W - 100, 50); for (let i = 0; i < 5; i++) back(80 - i * 20, 20, 60 + i * 10); side(-8, lane + 8, 100);
  k.wall(-20, -20, W + 20, 0).wall(-20, -20, 0, 120).wall(292, lane, 300, 360).wall(400, 100, 408, 204).wall(400, 100, W + 20, 108).wall(W, -20, W + 20, 360).wall(280, 340, W + 20, 360);
  if (nook) {
    const [a, b, d] = nook, far = lane + d; k.floor(a, lane, b, far, 50, top, 50).wall(-20, lane, a, far + 40).wall(b, lane, 300, far + 40).wall(a, far, b, far + 40);   // толстые: сквозь тонкую стенку тех, кто держит рояль за бок, выносило бы за перила
    fence(k, 100, a, edge, 50); fence(k, b, 300, edge, 50); fence(k, a, b, far - 2, 50); fenceY(k, lane, far - 2, a, 50); fenceY(k, lane, far - 2, b - 2, 50);
  } else { k.wall(-20, lane, 300, lane + 8); fence(k, 100, 300, edge, 50); }
  if (lane < 100) fenceY(k, lane, 100, 300, 50); fence(k, 0, 100, edge, 99.5, 49.5); fence(k, 402, W, 98, 50); fenceY(k, 100, 200, 300, 49.5, -0.5); fenceY(k, 100, 200, 398, 49.5, -0.5);
  k.box(W - 3, 108, 0, 3, 232, 6, 'plinth').box(300, 337, 0, W - 300, 3, 6, 'plinth').box(W - 3, 0, 50, 3, 98, 6, 'plinth'); return { W, D: 340 };
}
