/** Расстояние между точками ног в пикселях.
 * @param {{x:number,y:number}} a Начало.
 * @param {{x:number,y:number}} b Конец.
 * @returns {number} Неотрицательное расстояние. */
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Направление по часовой стрелке от оси X.
 * @param {object} a Источник.
 * @param {object} b Цель.
 * @returns {number} Радианы. */
export const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

/** Ищет ближайшего подходящего бойца. При равенстве выигрывает первый.
 * @param {object} from Точка отсчёта.
 * @param {object[]} actors Бойцы.
 * @param {boolean} fallen Искать павших вместо живых.
 * @returns {object|undefined} Найденный боец. */
export function nearest(from, actors, fallen = false) {
  let result, best = Infinity;
  for (const actor of actors) {
    if ((actor.hp === 0) !== fallen) continue;
    const d = distance(from, actor);
    if (d < best) { best = d; result = actor; }
  }
  return result;
}

/** Движение по двору. В длинных переходах границы зависят от второй
 * координаты, поэтому там положение проверяет world.js после шага.
 * @param {object} a Начальная точка.
 * @param {number} angle Курс в радианах.
 * @param {number} length Смещение в пикселях.
 * @returns {{x:number,y:number}} Новая точка. */
export function move(a, angle, length) {
  const x = a.x + Math.cos(angle) * length, y = a.y + Math.sin(angle) * length;
  return a.passage ? { x, y } : {
    x: Math.max(165, Math.min(1115, x)),
    y: Math.max(240, Math.min(610, y)),
  };
}

/** Проверка попадания по сектору, включая его границу.
 * @param {object} a Источник с углом angle.
 * @param {object} b Цель.
 * @param {number} range Дальность.
 * @param {number} arc Полный угол сектора в радианах.
 * @returns {boolean} Попала ли цель в сектор. */
export function reaches(a, b, range, arc) {
  const d = distance(a, b);
  return d === 0 || (d <= range && Math.cos(bearing(a, b) - a.angle) >= Math.cos(arc / 2) - 1e-9);
}
