// Какие участки поверхности показать: чем ближе камера, тем мельче. Чистые функции, без экрана.
import { onSphere } from './surface.js';

export const keyOf = (face, level, x, y) => `${face}/${level}/${x}/${y}`;

/**
 * Выбирает участки для одной камеры.
 *
 * @param {{radius: number, relief: number}} planet - Планета.
 * @param {number[]} eye - Камера в метрах от центра планеты.
 * @param {{sharp: number, deepest: number}} look - Во сколько своих сторон участок виден целым; самый мелкий уровень.
 * @param {(key: string) => boolean} ready - Построен ли участок.
 * @returns {{show: string[], want: {key: string, face: number, level: number, x: number, y: number, far: number}[]}}
 *   Что рисовать и что построить. Пока не готовы все четыре части, виден целый участок: дыр не бывает.
 */
export function choose(planet, eye, look, ready) {
  const show = [], want = [], { radius, relief } = planet, high = Math.sqrt(eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2), top = radius + relief * 2, low = radius - relief;
  const horizon = Math.acos(Math.min(1, low / Math.max(high, low))) + Math.acos(low / top);   // дальше этого угла поверхность за горизонтом
  const ground = Math.min(high, top), ask = (face, level, x, y, far) => { const key = keyOf(face, level, x, y); if (ready(key)) return true; want.push({ key, face, level, x, y, far }); return false; };
  const visit = (face, level, x, y) => {
    const n = 2 ** level, d = onSphere(face, -1 + (2 * x + 1) / n, -1 + (2 * y + 1) / n), side = radius * 1.6 / n, turn = Math.acos(Math.max(-1, Math.min(1, (d[0] * eye[0] + d[1] * eye[1] + d[2] * eye[2]) / high)));
    if (level > 0 && turn - side * 0.75 / radius > horizon) return;
    const far = Math.max(0, Math.sqrt((d[0] * ground - eye[0]) ** 2 + (d[1] * ground - eye[1]) ** 2 + (d[2] * ground - eye[2]) ** 2) - side * 0.7);
    if (level < look.deepest && far < side * look.sharp) {
      let all = true; for (let i = 0; i < 4; i++) all = ask(face, level + 1, x * 2 + (i & 1), y * 2 + (i >> 1), far) && all;
      if (all) { for (let i = 0; i < 4; i++) visit(face, level + 1, x * 2 + (i & 1), y * 2 + (i >> 1)); return; }
    }
    show.push(keyOf(face, level, x, y));
  };
  for (let face = 0; face < 6; face++) if (ask(face, 0, 0, 0, 0)) visit(face, 0, 0, 0);
  return { show, want: want.sort((a, b) => a.level - b.level || a.far - b.far) };
}
