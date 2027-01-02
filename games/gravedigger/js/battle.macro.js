import { attackFor, defenseFor, hits, rollDirection } from './foes.js';
import { bearing, distance, move, nearest, reaches } from './geometry.js';

/** Фаза действия для наложения на рабочего бойца в пределах одного шага.
 * @param {string} action Действие.
 * @param {number} [duration] Длительность в секундах.
 * @returns {object} Новые таймеры. */
function phase(action, duration = 0) {
  return { action, t: duration, duration };
}

/** Обновляет таймеры, сохраняя ноль на последнем кадре.
 * @param {object} a Боец.
 * @param {number} dt Шаг в секундах.
 * @returns {object} Копия с новыми таймерами. */
function tick(a, dt) {
  const next = { parryFlash: 0, blockFlash: 0, ...a };
  for (const key of ['t', 'hurt', 'cooldown', 'invincible', 'rest', 'parryFlash', 'blockFlash']) {
    if (a[key]) next[key] = a[key] <= dt + 1e-9 ? 0 : a[key] - dt;
  }
  return next;
}

/** Применяет один взмах. Парирование древком останавливает меч до нанесения
 * урона кому-либо, независимо от порядка врагов. Тяжёлый удар ломает стойку.
 * @param {object} p Герой.
 * @param {object[]} enemies Цели.
 * @returns {void} */
function slash(p, enemies) {
  const heavy = p.action === 'heavy';
  const victims = enemies.filter(e => e.hp && !(e.action === 'roll' && e.t > 0.18)
    && reaches(p, e, heavy ? 143 : 125, heavy ? 2.8 : 2.25));
  const defended = e => e.action === 'guard' && e.t > 0 && reaches(e, p, 143, Math.PI);
  const parry = !heavy && victims.find(e => defended(e) && e.t > 0.36);
  if (parry) {
    parry.parryFlash = p.parryFlash = 0.30;
    Object.assign(p, phase('stagger', 0.39));
    return;
  }
  for (const e of victims) {
    if (!heavy && defended(e)) {
      e.blockFlash = p.blockFlash = 0.16;
      continue;
    }
    const damage = (heavy ? 52 : 26) * (e.action === 'stagger' ? 1.5 : 1);
    e.hp = Math.max(0, e.hp - damage);
    e.hurt = 0.13;
    if (!e.hp) Object.assign(e, phase('dead'));
    else if (e.action === 'guard') Object.assign(e, phase('stagger', 0.58));
  }
}

/** Выбирает действие свободного героя и оплачивает его выносливостью.
 * @param {object} p Рабочая копия.
 * @param {object} c Команда.
 * @param {object} s Рабочий мир.
 * @param {number} dt Шаг.
 * @returns {void} */
function choose(p, c, s, dt) {
  const x = c.mx || 0, y = c.my || 0;
  const speed = Math.min(1, Math.hypot(x, y));
  const direction = speed ? Math.atan2(y, x) : p.angle;
  const target = nearest(p, s.enemies);
  const aim = target ? bearing(p, target) : direction;
  const fallen = nearest(p, s.players, true);
  if (c.roll && p.stamina >= 29) {
    Object.assign(p, phase('roll', 0.42));
    p.angle = speed ? direction : aim > 0 ? aim - Math.PI : aim + Math.PI;
    p.stamina -= 29; p.rest = 0.6; p.invincible = 0.24;
  } else if (c.use && fallen && distance(p, fallen) <= 95) {
    Object.assign(p, phase('revive', 1.1));
    p.target = fallen.id;
  } else if (c.heal && p.flasks && p.hp < p.maxHp) {
    Object.assign(p, phase('heal', 0.82));
    p.flasks--;
  } else if ((c.attack || c.heavy) && p.stamina >= (c.heavy ? 38 : 21)) {
    Object.assign(p, c.heavy ? phase('heavy', 0.81) : phase('attack', 0.42));
    p.angle = aim;
    p.stamina -= c.heavy ? 38 : 21;
    p.rest = p.duration + 0.12;
  } else if (c.guard) {
    if (p.action !== 'guard') {
      Object.assign(p, phase('guard', p.cooldown ? 0 : 0.15));
      p.cooldown = 0.46;
    }
    p.angle = aim;
    Object.assign(p, move(p, direction, speed * dt * 78));
  } else {
    Object.assign(p, phase(speed ? 'walk' : 'idle'), move(p, direction, speed * dt * 215));
    p.angle = direction;
  }
}

/** Ведёт начатое действие. Пересечение момента удара считается ровно один раз.
 * @param {object} p Герой на текущем шаге.
 * @param {object} c Команда.
 * @param {object} s Копия мира.
 * @param {number} dt Шаг.
 * @returns {void} */
function playerTurn(p, c, s, dt) {
  if (!p.hp) return;
  if (!p.rest) p.stamina = Math.min(100, p.stamina + dt * (p.action === 'guard' ? 9 : 33));
  if (p.action === 'attack' || p.action === 'heavy') {
    const impact = p.action === 'attack' ? 0.29 : 0.38;
    if (p.t <= impact && p.t + dt > impact) slash(p, s.enemies);
  }
  if (p.action === 'roll' && p.t > 0.1) Object.assign(p, move(p, p.angle, dt * 475));
  if (p.t && p.action !== 'guard') return;
  if (p.action === 'heal') p.hp = Math.min(p.maxHp, p.hp + 54);
  if (p.action === 'revive') {
    const ally = s.players.find(a => a.id === p.target);
    if (ally && !ally.hp && distance(p, ally) <= 95) Object.assign(ally, phase('idle'), { hp: 40, invincible: 1 });
  }
  choose(p, c, s, dt);
}

/** Применяет удар один раз. Точный блок спасает весь строй. От броска
 * защищаются лицом к метателю, даже если он дальше радиуса падения.
 * @param {object} e Атакующий.
 * @param {object} s Рабочее состояние.
 * @returns {void} */
function impact(e, s) {
  const { cost, damage } = attackFor(e);
  const victims = s.players.filter(p => p.hp && !p.invincible && hits(e, p));
  const guarding = p => p.action === 'guard' && reaches(p, e, Infinity, Math.PI);
  const parry = victims.find(p => guarding(p) && p.t > 0 && p.stamina >= 10);
  if (parry) {
    parry.parryFlash = e.parryFlash = 0.30;
    if (e.type === 'mourner') e.kind = 'return';
    Object.assign(e, phase('stagger', e.boss ? 0.97 : 1.26));
    return;
  }
  for (const p of victims) {
    if (guarding(p) && p.stamina >= cost) {
      p.blockFlash = e.blockFlash = 0.16;
      p.stamina -= cost; p.rest = 0.48;
      continue;
    }
    p.hp = Math.max(0, p.hp - damage);
    p.invincible = 0.5; p.hurt = 0.26;
    if (!p.hp) Object.assign(p, phase('dead'));
    else Object.assign(p, e.kind === 'bash' ? phase('stagger', 0.48) : phase('hurt', 0.27));
  }
  const tip = { x: e.x + e.range * Math.cos(e.angle), y: e.y + e.range * Math.sin(e.angle) };
  e.stuck = e.boss && e.kind === 'slam' && s.slabs.some(a => distance(a, tip) <= a.r);
  Object.assign(e, phase('strike', 0.16));
}

/** Ведёт врага. Направление и место падения снаряда фиксируются при замахе.
 * @param {object} e Рабочий враг.
 * @param {object} s Рабочий мир.
 * @param {number} dt Шаг в секундах.
 * @returns {void} */
function enemyTurn(e, s, dt) {
  if (!e.hp) return;
  if (e.action === 'roll' && e.t > 0.1) Object.assign(e, move(e, e.angle, dt * 370));
  if (e.t) return;
  if (e.action === 'rollPrep') {
    Object.assign(e, phase('roll', 0.42));
    return;
  }
  if (e.action === 'roll' || (e.action === 'guard' && e.type !== 'shield')) {
    Object.assign(e, phase('recover', 0.36));
    return;
  }
  if (e.action === 'aim') {
    Object.assign(e, phase('throw', 0.48));
    return;
  }
  if (e.action === 'windup' || e.action === 'throw') return impact(e, s);
  const enraged = e.boss && e.hp <= e.maxHp / 2;
  if (e.action === 'strike') {
    Object.assign(e, e.stuck ? phase('stagger', 1.95) : phase('recover', enraged ? 0.35 : attackFor(e).recover));
    return;
  }
  const target = nearest(e, s.players);
  if (!target) return;
  e.angle = bearing(e, target);
  const gap = distance(e, target);
  if (e.passage && e.action === 'idle' && gap > 412) return;
  const attack = attackFor(e, gap);
  const lob = attack.kind === 'lob';
  e.range = attack.range;
  if (gap > (lob ? 510 : attack.range - 20)) {
    Object.assign(e, phase('walk'), move(e, e.angle, dt * (enraged ? 186 : attack.speed)));
    return;
  }
  const defense = defenseFor(e, s.room);
  e.sequence++;
  if (defense) {
    if (defense === 'rollPrep') e.angle = rollDirection(e);
    Object.assign(e, phase(defense, defense === 'rollPrep' ? 0.27 : 0.56));
    return;
  }
  e.arc = attack.arc;
  e.kind = attack.kind;
  e.stuck = false;
  if (lob) {
    e.aimX = target.x;
    e.aimY = target.y;
  }
  Object.assign(e, phase(lob ? 'aim' : 'windup', attack.windup * (enraged ? 0.76 : 1)));
}

/** Координирует один шаг на собственных копиях бойцов.
 * @param {object} state Предыдущее состояние.
 * @param {Object<number,object>} commands Команды по местам.
 * @param {number} dt Секунды, 1/60.
 * @returns {object} Мир после обмена ударами. */
export function fight(state, commands, dt) {
  const s = { ...state, players: state.players.map(p => tick(p, dt)), enemies: state.enemies.map(e => tick(e, dt)) };
  for (const p of s.players) playerTurn(p, commands[p.id] || {}, s, dt);
  for (const e of s.enemies) enemyTurn(e, s, dt);
  return s;
}
