import { fight } from './battle.macro.js';
import { distance, nearest } from './geometry.js';
import { CACHE, exits, constrain, spawnPoint } from './world.js';
import { progress } from './saves.js';

const REACH = 95;
const GUARDS = {
  1: [['spear', 620, 299], ['shield', 808, 260], ['spear', 474, 300], ['shield', 700, 252]],
  2: [['bellman', 643, 391], ['mourner', 376, 320], ['mourner', 500, 526], ['bellman', 405, 432]],
  3: [['boss', 830, 395]],
  4: [['sentinel', 735, 414], ['sentinel', 978, 330], ['sentinel', 1020, 453]],
  5: [['reaper', 681, 417], ['thrower', 938, 255], ['reaper', 827, 360], ['thrower', 1028, 332]],
  6: [['votive', 1640, 386]],
  7: [['warden', 582, 737]],
};

/** Возвращает караульного в строй при смене карты.
 * @param {number} id Место.
 * @param {object} s Состояние района.
 * @param {object} point Точка на полу.
 * @param {object} [old] Предыдущий боец.
 * @returns {object} Обновлённый герой. */
function hero(id, s, point, old) {
  return {
    id, ...point, passage: s.room === 6 || s.room === 7,
    hp: old?.hp ?? 100, maxHp: 100, stamina: 100, flasks: old?.flasks ?? (s.cache ? 3 : 2),
    angle: 0, action: old?.hp === 0 ? 'dead' : 'idle', t: 0, duration: 0,
    hurt: 0, invincible: 0, cooldown: 0, rest: 0,
  };
}

/** Рассчитывает здоровье противника по размеру отряда.
 * @param {boolean} boss Признак Могильщика.
 * @param {number} size Число игроков, от одного до четырёх.
 * @returns {number} Запас здоровья. */
function vitality(boss, size) {
  return boss ? 560 + 375 * (size - 1) : 86 + 18 * (size - 1);
}

/** Расставляет караул сцены, оставляя зачищенные места пустыми.
 * @param {object} s Состояние после перехода.
 * @returns {object[]} Новый состав врагов. */
function spawn(s) {
  const roster = GUARDS[s.room];
  if (!roster || (s.cleared & (1 << s.room)) || (s.room === 2 && s.shortcut)) return [];
  const size = s.players.length, boss = s.room === 3, hp = vitality(boss, size);
  const count = (s.room === 4 ? 1 : 2) + Math.floor(size / 2);
  return roster.slice(0, count).map(([type, x, y], i) => ({
    id: i, boss, type, ...constrain(s.room, { x, y }), hp, maxHp: hp, angle: Math.PI,
    action: 'idle', t: 0.35 + i * 1.05, duration: 0.35 + i * 1.05,
    range: 0, arc: 0, hurt: 0, sequence: i, kind: 'slam', passage: s.room === 6 || s.room === 7,
  }));
}

/** Входит в комнату всем отрядом. В часовне пополняются фляги и здоровье.
 * @param {object} s Предыдущее состояние.
 * @param {number} room Номер комнаты.
 * @returns {object} Состояние после перехода. */
function enter(s, room) {
  const next = { ...s, room, visited: s.visited | (1 << room) };
  if (s.room === 7 && room === 0) next.lift = true;
  next.players = s.players.map((p, i) => hero(p.id, next, spawnPoint(room, s.room ?? 'start', i), room ? p : undefined));
  next.enemies = spawn(next);
  next.slabs = room === 3 ? [{ x: 510, y: 445, r: 73 }, { x: 870, y: 345, r: 73 }] : [];
  next.exits = exits(next);
  return next;
}

/** Начинает попытку в часовне.
 * @param {number[]} ids Уникальные места игроков 0…3.
 * @param {object} save Проверенное сохранение.
 * @returns {object} Передаваемое по сети состояние. */
export function createGame(ids, save = {}) {
  return enter({ ...progress(save), cleared: 0, phase: 'play', players: ids.map(id => ({ id })) }, 0);
}

/** Меняет участников без лечения противников, сохраняя долю их здоровья.
 * @param {object} s Текущий район.
 * @param {number[]} ids Активные места.
 * @returns {object} Состояние с новым отрядом. */
export function syncParty(s, ids) {
  if (ids.length === s.players.length && ids.every((id, i) => s.players[i].id === id)) return s;
  const leader = s.players.find(p => p.hp) || s.players[0] || s.exits[0] || { x: 285, y: 435 };
  const players = ids.map((id, i) => s.players.find(p => p.id === id) ?? hero(id, s,
    constrain(s.room, { x: leader.x + (i % 2 ? 60 : -60), y: leader.y + (i > 1 ? 40 : -40) })));
  const enemies = s.enemies.map(e => {
    const maxHp = vitality(e.boss, Math.max(1, ids.length));
    return { ...e, hp: e.hp / e.maxHp * maxHp, maxHp };
  });
  return { ...s, players, enemies };
}

/** Синхронизирует разбивание печати с моментом тяжёлого удара.
 * @param {object} s Рабочая копия мира после шага.
 * @param {number} dt Длина шага.
 * @returns {void} */
function resonate(s, dt) {
  const altar = s.room === 6 && !s.cache;
  if (!s.bell || !(altar || (s.room === 7 && !s.seal))) return;
  const target = altar ? CACHE : s.exits.find(e => e.to === 4);
  if (!s.players.some(p => p.hp && p.action === 'heavy' && p.t <= 0.38 && p.t + dt > 0.38
    && distance(p, target) <= REACH)) return;
  if (altar) {
    s.cache = true;
    for (const p of s.players) p.flasks++;
  } else {
    s.seal = true;
    s.exits = exits(s);
  }
}

/** Выполняет шаг боя или переход рядом с выходом.
 * @param {object} s Состояние.
 * @param {Object<number,object>} commands Ввод по местам.
 * @param {number} dt Шаг в секундах, 1/60.
 * @returns {object} Следующее состояние. Финал повторно не засчитывается. */
export function step(s, commands, dt) {
  if (s.phase !== 'play' || !s.players.length) return s;
  const bars = s.room === 0 && s.veil && s.exits.find(e => e.to === 5);
  for (const p of s.players) {
    if (!p.hp) continue;
    const c = commands[p.id];
    if (bars && c?.roll && distance(p, bars) <= REACH) {
      commands = { ...commands, [p.id]: { ...c, mx: bars.x - p.x, my: Math.min(-1, bars.y - p.y) } };
    }
    if (!c?.use) continue;
    const fallen = nearest(p, s.players, true);
    if (fallen && distance(p, fallen) <= REACH) continue;
    const exit = s.exits.find(e => e.open && e.need === 'use' && distance(p, e) <= REACH);
    if (exit) return enter(s, exit.to);
  }
  const next = fight(s, commands, dt);
  for (const team of ['players', 'enemies']) {
    next[team].forEach((a, i) => Object.assign(a, constrain(s.room, a, s[team][i])));
  }
  if (next.players.every(p => !p.hp)) return { ...next, phase: 'dead', deaths: s.deaths + 1 };
  if (bars && next.players.some(p => p.hp && p.action === 'roll' && p.t < 0.24 && distance(p, bars) <= REACH)) {
    return enter(next, 5);
  }
  resonate(next, dt);
  if (!(s.cleared & (1 << s.room)) && next.enemies.every(e => !e.hp)) {
    next.cleared |= 1 << s.room;
    if (s.room === 3) return { ...next, phase: 'won', wins: s.wins + 1 };
    if (s.room === 1) next.veil = true;
    if (s.room === 5) next.bell = true;
    if (s.room === 2) next.shortcut = true;
    next.exits = exits(next);
  }
  return next;
}
