// Рамка вокруг поднятых пикселей: за углы и стороны тянут размер, за кружок сверху поворачивают.

const SIZE = 9;              // сторона ручки, CSS-пиксели
const REACH = 16;            // насколько близко надо попасть; пальцу хватает
const STEM = 26;             // как далеко от рамки стоит ручка поворота
const COLORS = ['#29361f', '#fff6da', '#f9ae4f'];
/** Ручки: сторона по горизонтали и по вертикали. */
const SPOTS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

const turn = ([x, y], degrees) => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

/**
 * Рамка после превращения, в пикселях рисунка.
 * @param {{x: number, y: number, width: number, height: number}} rect где пиксели были до превращения
 * @param {object} place что с ними сделали, см. STILL
 * @returns {{center: number[], width: number, height: number, angle: number}}
 */
export function frameOf(rect, place) {
  const width = place.width ?? rect.width, height = place.height ?? rect.height;
  return { center: [rect.x + place.dx + width / 2, rect.y + place.dy + height / 2], width, height, angle: place.angle };
}

/** Точка рамки: доли от середины до края, [-1, -1] это левый верхний угол. */
const spotOf = ({ center, width, height, angle }, [sx, sy], out = 0) => {
  const [x, y] = turn([(sx * width) / 2, (sy * height) / 2 - out], angle);
  return [center[0] + x, center[1] + y];
};

/**
 * Какая ручка под указателем.
 * @param {object} frame рамка из frameOf
 * @param {number[]} point место в пикселях рисунка, с дробной частью
 * @param {number} unit сколько пикселей рисунка в одном CSS-пикселе
 * @param {boolean} turns есть ли у рамки ручка поворота
 * @returns {number[] | 'turn' | null}
 */
export function handleAt(frame, point, unit, turns = true) {
  const far = ([x, y]) => Math.hypot(x - point[0], y - point[1]) / unit;
  if (turns && far(spotOf(frame, [0, -1], STEM * unit)) <= REACH) return 'turn';
  const near = SPOTS.map((spot) => [spot, far(spotOf(frame, spot))]).sort((a, b) => a[1] - b[1])[0];
  // У маленькой рамки ручки не должны закрывать середину: за неё двигают.
  const inside = turn([point[0] - frame.center[0], point[1] - frame.center[1]], -frame.angle);
  const middle = Math.abs(inside[0]) < frame.width / 4 && Math.abs(inside[1]) < frame.height / 4;
  return near[1] <= REACH && !middle ? near[0] : null;
}

/**
 * Новое превращение, когда ручку притянули к точке. Противоположный край стоит на месте.
 * @param {object} rect где пиксели были
 * @param {object} place превращение в начале движения
 * @param {number[] | 'turn'} handle ручка
 * @param {number[]} point куда притянули, в пикселях рисунка
 * @param {boolean} even зажат Shift: сохранять пропорции, поворачивать по 15°
 */
export function pullHandle(rect, place, handle, point, even) {
  const frame = frameOf(rect, place), { center, width, height, angle } = frame;
  if (handle === 'turn') {
    const degrees = (Math.atan2(point[1] - center[1], point[0] - center[0]) * 180) / Math.PI + 90, step = even ? 15 : 1;
    return { ...place, angle: ((Math.round(degrees / step) * step + 540) % 360) - 180 };
  }
  const [sx, sy] = handle, fixed = spotOf(frame, [-sx, -sy]), [x, y] = turn([point[0] - fixed[0], point[1] - fixed[1]], -angle);
  let size = [sx ? Math.max(1, Math.round(x * sx)) : width, sy ? Math.max(1, Math.round(y * sy)) : height];
  if (even) {
    const times = Math.max(sx ? size[0] / width : 0, sy ? size[1] / height : 0);
    size = [Math.max(1, Math.round(width * times)), Math.max(1, Math.round(height * times))];
  }
  const [cx, cy] = turn([(sx * size[0]) / 2, (sy * size[1]) / 2], angle);
  return { ...place, width: size[0], height: size[1], dx: Math.round(fixed[0] + cx - size[0] / 2 - rect.x), dy: Math.round(fixed[1] + cy - size[1] / 2 - rect.y) };
}

/** Рамка, которую сейчас можно тянуть; null, если инструмент другой или тянуть нечего. */
export function currentFrame(session, project) {
  const place = session.get('tool') === 'move' && project.selection.frame;
  return place ? frameOf(place.rect, place.place) : null;
}

/** Рисует рамку с ручками. turns: и с ручкой поворота. */
export function drawFrame(c, frame, zoom, dpr, turns = true) {
  const unit = dpr / zoom, side = Math.round(SIZE * dpr), at = (spot, out) => spotOf(frame, spot, out).map((n) => n * zoom);
  const top = at([0, -1]), handle = at([0, -1], STEM * unit);
  c.lineWidth = Math.max(1, Math.round(dpr));
  c.strokeStyle = COLORS[0];
  c.beginPath();
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((spot, i) => c[i ? 'lineTo' : 'moveTo'](...at(spot)));
  c.closePath();
  if (turns) {
    c.moveTo(...top);
    c.lineTo(...handle);
  }
  c.stroke();
  const box = ([x, y], color) => {
    c.fillStyle = COLORS[0];
    c.fillRect(Math.round(x - side / 2), Math.round(y - side / 2), side, side);
    c.fillStyle = color;
    c.fillRect(Math.round(x - side / 2) + 2 * dpr, Math.round(y - side / 2) + 2 * dpr, side - 4 * dpr, side - 4 * dpr);
  };
  SPOTS.forEach((spot) => box(at(spot), COLORS[1]));
  if (turns) box(handle, COLORS[2]);
}

/** Рамка вокруг поднятых пикселей. Подходит для Renderer.overlays. */
export const createHandles = (session) => (c, project, dpr) => {
  const frame = currentFrame(session, project);
  if (frame) drawFrame(c, frame, project.view.zoom, dpr);
};
