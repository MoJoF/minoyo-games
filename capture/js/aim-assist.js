// --- ПОМОЩЬ В ПРИЦЕЛИВАНИИ (PROBLEMS.md, п. 1) — только расчёты; кого и когда доворачивать, решает combat.js ---
// Лучи («Шокер», «Медик») берут врага лишь в секторе перед башней. Снаряд человека, выпущенный почти в цель,
// чуть доворачивает к ней — с мышью, стиком и пальцем одинаково.

export const BEAM_SECTOR = Math.PI / 3; // луч: ±60° от прицела
export const CROSS_SECTOR = Math.PI / 4; // «Крестовик»: четыре луча по ±45° накрывают круг без пропусков и повторов
export const BEND_ANGLE = Math.PI / 30; // снаряд: доворот не больше 6°

/**
 * Кратчайший поворот от одного угла к другому.
 *
 * @param {number} from - Исходный угол, рад.
 * @param {number} to - Нужный угол, рад.
 * @returns {number} Разница в пределах от -π до π, рад.
 */
export function angleDiff(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Половина угла, под которым виден круг из точки выстрела.
 *
 * @param {number} distance - Расстояние до центра круга.
 * @param {number} radius - Радиус круга.
 * @returns {number} Угол в радианах; если стрелок внутри круга — π.
 */
export function angularRadius(distance, radius) {
  return distance > radius ? Math.asin(radius / distance) : Math.PI;
}

/**
 * Задевает ли цель сектор перед башней (край корпуса тоже считается).
 *
 * @param {{x: number, y: number}} from - Откуда стреляют.
 * @param {{x: number, y: number, radius?: number}} target - Цель.
 * @param {number} aimAngle - Куда смотрит башня, рад.
 * @param {number} half - Половина ширины сектора, рад.
 * @returns {boolean} true — цель в секторе.
 */
export function inSector(from, target, aimAngle, half) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const off = Math.abs(angleDiff(aimAngle, Math.atan2(dy, dx)));
  return off <= half + angularRadius(Math.hypot(dx, dy), target.radius || 0);
}

/**
 * Угол выстрела с доворотом к цели, в которую игрок почти попал. «Почти» — не дальше cap от края цели там, где
 * она сейчас, или там, где она окажется к прилёту снаряда. Доворачиваем ко второй точке (с упреждением).
 *
 * @param {number} angle - Угол выстрела игрока, рад.
 * @param {{x: number, y: number}} from - Откуда стреляют.
 * @param {Array<{x: number, y: number, radius?: number, velX?: number, velY?: number}>} targets - Достижимые враги.
 * @param {number} speed - Скорость снаряда, пикс./с.
 * @param {number} cap - Наибольший доворот, рад.
 * @returns {number} Новый угол; если подходящей цели нет — прежний.
 */
export function bendAngle(angle, from, targets, speed, cap) {
  let best = angle;
  let bestMiss = cap;
  for (const target of targets) {
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = Math.hypot(dx, dy);
    const travel = distance / speed;
    const lead = Math.atan2(dy + (target.velY || 0) * travel, dx + (target.velX || 0) * travel);
    const off = Math.min(Math.abs(angleDiff(angle, Math.atan2(dy, dx))), Math.abs(angleDiff(angle, lead)));
    const miss = off - angularRadius(distance, target.radius || 0);
    if (miss <= bestMiss) {
      bestMiss = miss;
      best = angle + Math.max(-cap, Math.min(cap, angleDiff(angle, lead)));
    }
  }
  return best;
}
