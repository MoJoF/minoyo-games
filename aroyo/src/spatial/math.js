// Геометрия AR: векторы { x, y, z }, кватернионы { x, y, z, w }, матрицы 4×4 по столбцам, как в WebGL и WebXR.
// Метры, ось Y вверх. Поза — { position, rotation }. Только чистые функции.

export const vec = (x, y, z) => ({ x, y, z });
export const add = (a, b) => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const times = (a, k) => vec(a.x * k, a.y * k, a.z * k);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const length = (a) => Math.hypot(a.x, a.y, a.z);
export const unit = (a) => times(a, 1 / (length(a) || 1));
export const UP = vec(0, 1, 0), FORWARD = vec(0, 0, 1);

/** Поворот вокруг единичной оси. */
export function turn(axis, angle) { const s = Math.sin(angle / 2); return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) }; }
/** Сначала b, потом a. */
export const mulQuat = (a, b) => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});
export const inverseQuat = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
export function rotate(q, v) { const t = times(cross(q, v), 2); return add(add(v, times(t, q.w)), cross(q, t)); }

/** Поза внутри другой позы → поза в мире, и обратно. */
export const toWorld = (origin, pose) => ({ position: add(origin.position, rotate(origin.rotation, pose.position)), rotation: mulQuat(origin.rotation, pose.rotation) });
export const toLocal = (origin, pose) => { const back = inverseQuat(origin.rotation); return { position: rotate(back, sub(pose.position, origin.position)), rotation: mulQuat(back, pose.rotation) }; };

export function matrix({ position: p, rotation: q }, scale = 1) {
  const x = rotate(q, vec(scale, 0, 0)), y = rotate(q, vec(0, scale, 0)), z = rotate(q, vec(0, 0, scale));
  return new Float32Array([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, p.x, p.y, p.z, 1]);
}
export function multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let k = 0; k < 4; k += 1) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}
/** Столбец матрицы как вектор: 0–2 — оси, 3 — положение. */
export const column = (m, i) => vec(m[i * 4], m[i * 4 + 1], m[i * 4 + 2]);

/**
 * Луч из камеры через точку экрана.
 * @param {ArrayLike<number>} projection матрица проекции (может быть несимметричной)
 * @param {ArrayLike<number>} camera матрица положения камеры в мире
 * @param {number} x от −1 слева до 1 справа
 * @param {number} y от −1 снизу до 1 сверху
 */
export function screenRay(projection, camera, x, y) {
  const local = vec((x + projection[8]) / projection[0], (y + projection[9]) / projection[5], -1);
  return { from: column(camera, 3), to: unit(add(add(times(column(camera, 0), local.x), times(column(camera, 1), local.y)), times(column(camera, 2), local.z))) };
}

/** Точка, где луч встречает плоскость. null — смотрит мимо или почти вдоль неё. */
export function meetPlane(ray, point, normal) {
  const slope = dot(ray.to, normal); if (Math.abs(slope) < 0.02) return null;
  const t = dot(sub(point, ray.from), normal) / slope;
  return t > 0 ? add(ray.from, times(ray.to, t)) : null;
}

/**
 * Попадает ли луч в карточку. Начало карточки — середина её нижнего края.
 * @returns {{distance: number, u: number, v: number}|null} u слева направо и v сверху вниз, от 0 до 1
 */
export function meetCard(ray, pose, width, height) {
  const at = meetPlane(ray, pose.position, rotate(pose.rotation, FORWARD)); if (!at) return null;
  const local = rotate(inverseQuat(pose.rotation), sub(at, pose.position)), u = local.x / width + 0.5, v = 1 - local.y / height;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { distance: length(sub(at, ray.from)), u, v } : null;
}

const MIN_BASE = 0.1;
/**
 * Начало раскладки по двум отмеченным точкам: стоит в первой, ось X смотрит на вторую, наклона нет.
 * Две точки дают направление точнее, чем то, куда повёрнут телефон.
 * @returns {{position: object, rotation: object}|null} null — точки ближе 10 см, направление было бы случайным
 */
export function originFrom(a, b) {
  const side = sub(b, a); if (Math.hypot(side.x, side.z) < MIN_BASE) return null;
  return { position: a, rotation: turn(UP, Math.atan2(-side.z, side.x)) };
}

const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const LEAN = -0.35;   // на столе карточка чуть откинута назад, как рамка с фотографией

/**
 * Поза карточки на найденной поверхности: на столе стоит лицом к человеку, на стене висит вровень с ней.
 * @param {ArrayLike<number>} hit матрица попадания, её ось Y — перпендикуляр к поверхности
 * @param {object} eye положение камеры
 * @param {number} height высота карточки
 */
export function poseOnSurface(hit, eye, height) {
  const point = column(hit, 3), normal = unit(column(hit, 1));
  if (Math.abs(normal.y) > 0.6) return { position: point, rotation: mulQuat(turn(UP, facing(point, eye)), turn(vec(1, 0, 0), LEAN)) };
  return { position: sub(point, vec(0, height / 2, 0)), rotation: turn(UP, Math.atan2(normal.x, normal.z)) };
}

/** Поза в воздухе перед камерой, лицом к ней. */
export function poseInFront(camera, distance, height) {
  const eye = column(camera, 3), center = add(eye, times(column(camera, 2), -distance));
  return { position: sub(center, vec(0, height / 2, 0)), rotation: turn(UP, facing(center, eye)) };
}
