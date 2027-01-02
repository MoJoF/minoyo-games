import { distance, move, reaches } from './geometry.js';

// Дальность в координатах поля, угол целиком, время в секундах.
const SPEAR = { kind: 'slam', range: 126, arc: 1.95, windup: 0.69, speed: 139, damage: 36, cost: 35, recover: 0.59 };
const SHIELD = { kind: 'bash', range: 124, arc: 1.86, windup: 0.55, speed: 122, damage: 28, cost: 47, recover: 0.75 };
const REAPER = { kind: 'sweep', range: 138, arc: 3.8, windup: 0.58, speed: 174, damage: 32, cost: 31, recover: 0.51 };
const HAMMER = { kind: 'quake', range: 182, arc: Math.PI * 2, windup: 1.12, speed: 103, damage: 54, cost: 59, recover: 0.94 };
const AXE = { kind: 'cleave', range: 155, arc: 2.75, windup: 0.97, speed: 114, damage: 49, cost: 52, recover: 0.89 };
const FLAME = { kind: 'flame', range: 219, arc: 0.89, windup: 0.91, speed: 94, damage: 30, cost: 32, recover: 0.8 };
const RIP = { kind: 'rip', range: 132, arc: 1.6, windup: 0.64, speed: 163, damage: 25, cost: 26, recover: 0.18 };
const RETURN = { kind: 'return', range: 138, arc: 2.84, windup: 0.42, speed: 163, damage: 34, cost: 30, recover: 0.91 };
const KNIFE = { kind: 'knife', range: 120, arc: 1.7, windup: 0.58, speed: 120, damage: 24, cost: 26, recover: 0.65 };
const THROW = { kind: 'lob', range: 84, arc: Math.PI * 2, windup: 0.68, speed: 120, damage: 30, cost: 30, recover: 0.90 };
const ANCHOR = { kind: 'slam', range: 272, arc: 1.18, windup: 0.84, speed: 139, damage: 62, cost: 56, recover: 0.59 };
const CHAIN = { kind: 'sweep', range: 226, arc: Math.PI * 2, windup: 1.03, speed: 139, damage: 47, cost: 56, recover: 0.59 };

/** Выбирает приём по дистанции. Без дистанции восстанавливает уже начатый
 * приём, чтобы смена цели во время замаха не меняла его свойства.
 * @param {object} e Противник.
 * @param {number} [gap] Расстояние до намеченной цели.
 * @returns {object} Параметры приёма, доступны только для чтения. */
export function attackFor(e, gap) {
  if (e.boss) {
    const sweep = gap === undefined ? e.kind === 'sweep' : e.sequence % 2 === 1;
    return sweep ? CHAIN : ANCHOR;
  }
  switch (e.type) {
    case 'shield': return SHIELD;
    case 'reaper': return REAPER;
    case 'bellman': return HAMMER;
    case 'warden': return AXE;
    case 'votive': return FLAME;
    case 'mourner': return (gap === undefined ? e.kind === 'return' : e.kind === 'rip') ? RETURN : RIP;
    case 'thrower': {
      const lob = gap === undefined ? e.kind === 'lob' : gap > KNIFE.range - 20;
      return lob ? THROW : KNIFE;
    }
    default: return SPEAR;
  }
}

/** Определяет, коснётся ли атака цели при завершении замаха.
 * @param {object} e Противник с зафиксированным направлением или точкой броска.
 * @param {object} p Караульный.
 * @returns {boolean} Попадание без учёта блока и переката. */
export function hits(e, p) {
  if (e.kind === 'lob') return Math.hypot(e.aimX - p.x, e.aimY - p.y) <= e.range;
  return reaches(e, p, e.range, e.arc);
}

/** Выбирает подготовительный манёвр. В старых снимках тип не указан,
 * навык копейщика тогда определяют по месту встречи и номеру в строю.
 * @param {object} e Противник в радиусе атаки.
 * @param {number} room Номер сцены.
 * @returns {string|null} Название действия или null для атаки без подготовки. */
export function defenseFor(e, room) {
  if (e.boss) return null;
  if (e.type === 'shield') return e.action === 'guard' ? null : 'guard';
  if (e.sequence % 2) return null;
  if (e.type === 'reaper') return 'rollPrep';
  if (e.type === 'sentinel') return e.sequence % 4 === 0 ? 'guard' : 'rollPrep';
  if (e.type || (room !== 4 && room !== 5) || e.id % 2) return null;
  return (e.sequence % 4 === 0) === (room === 5) ? 'rollPrep' : 'guard';
}

/** Выбирает более свободную из двух сторон для ухода от удара.
 * @param {object} e Противник, уже повёрнутый к цели.
 * @returns {number} Угол переката в радианах от −π до π. */
export function rollDirection(e) {
  const left = e.angle - Math.PI / 2, right = e.angle + Math.PI / 2;
  const space = a => distance(e, move(e, a, 120));
  const direction = space(left) > space(right) ? left : right;
  return Math.atan2(Math.sin(direction), Math.cos(direction));
}
