// Бойцы и отряды: приказ, строй, погоня, удар.
import { BUILDINGS, RULES, UNITS } from '../data/rules.js';
import { chooseTarget } from './battle.js';
import { assignPlaces, formationSlots, turnSlot } from './formation.js';
import { nearestOpen, rectDistance } from './grid.js';
import { travel, leave } from './movement.js';

/**
 * Расставляет отряд по местам вокруг точки приказа. Меняет gx, gy бойцов.
 * Место в воде, стене или на другом берегу заменяется ближайшим доступным.
 */
export function arrange(w, squad) {
  const men = w.members(squad.id); if (!men.length) return;
  const { x, y } = squad.order, areas = w.areas(), anchor = nearestOpen(w.grid, x, y), area = anchor >= 0 ? areas[anchor] : 0;
  const places = formationSlots(squad.form, men.length).map((slot) => {
    const [dx, dy] = turnSlot(slot, squad.dx, squad.dy), px = x + dx, py = y + dy, c = nearestOpen(w.grid, px, py, areas, area);
    return c < 0 || c === Math.floor(py) * w.grid.n + Math.floor(px) ? [px, py] : [(c % w.grid.n) + 0.5, Math.floor(c / w.grid.n) + 0.5];
  });
  assignPlaces(men, places).forEach((p, i) => { [men[i].gx, men[i].gy] = places[p]; });
}

/** Раз в несколько шагов проверяет приказ отряда: дошёл, цель погибла. */
export function squadStep(w, squad) {
  const men = w.members(squad.id), { order } = squad; if (!men.length) return;
  if (order.t === 'move' && men.every((u) => (u.x - u.gx) ** 2 + (u.y - u.gy) ** 2 < 1)) order.t = 'hold';
  if ((order.t === 'attack' || order.t === 'raid') && !targetsOf(w, order).length) {
    squad.order = { t: 'hold', x: men.reduce((a, u) => a + u.x, 0) / men.length, y: men.reduce((a, u) => a + u.y, 0) / men.length };
    arrange(w, squad);
  }
}

/** Живые цели приказа: чужой отряд, житель или здание. */
function targetsOf(w, order) {
  if (order.building) { const b = w.building(order.building); return b ? [b] : []; }
  if (order.squad) return w.members(order.squad);
  const u = w.unit(order.unit); return u ? [u] : [];
}

const sizeOf = (t) => BUILDINGS[t.kind]?.size ?? 0;
const distanceTo = (u, t) => rectDistance(u.x, u.y, t.x, t.y, sizeOf(t));

/** Один шаг бойца. Меняет u. */
export function soldierStep(w, u) {
  const rule = UNITS[u.kind], squad = w.squad(u.squad), { order } = squad, home = Math.sqrt((u.x - u.gx) ** 2 + (u.y - u.gy) ** 2);
  u.act = 'idle'; if (u.cool > 0) u.cool--;
  if ((w.s.tick + u.id) % 8 === 0 || (u.target && !w.target(u.target))) u.target = think(w, u, rule, order, home);
  const t = u.target ? w.target(u.target) : null;
  if (t) {
    if (distanceTo(u, t) <= rule.range) { fight(w, u, t, rule); return; }
    const breaker = order.t === 'attack' || order.t === 'raid' ? u.side : -1, size = sizeOf(t);
    const goal = size ? w.goalOf(t) : { key: `p${Math.floor(t.x)},${Math.floor(t.y)}`, x: t.x, y: t.y, size: 0, cells: () => [w.cellOf(t)] };
    const wall = travel(w, u, goal, rule.speed, breaker);
    if (wall > 0) { const b = w.building(wall); if (distanceTo(u, b) <= rule.range) fight(w, u, b, rule); }
    else if (wall < 0 && order.t === 'hold') u.target = null;
    return;
  }
  if (w.grid.block[w.cellOf(u)]) { leave(w.grid, u, rule.speed); return; }
  if (home > (u.settled ? 0.7 : 0.12)) { u.settled = false; travel(w, u, { key: `p${Math.floor(u.gx)},${Math.floor(u.gy)}`, x: u.gx, y: u.gy, size: 0, cells: () => [Math.floor(u.gy) * w.grid.n + Math.floor(u.gx)] }, rule.speed); }
  else { if (!u.settled) { u.lx = squad.dx; u.ly = squad.dy; } u.settled = true; }
}

/** Выбирает цель по приказу. Возвращает ссылку { unit } или { building } либо null. */
function think(w, u, rule, order, home) {
  const nearest = (list) => list.reduce((a, b) => (!a || distanceTo(u, b) < distanceTo(u, a) ? b : a), null), link = (t) => (t ? (sizeOf(t) ? { building: t.id } : { unit: t.id }) : null);
  if (order.t === 'attack' && !order.building) return link(nearest(targetsOf(w, order)));
  if (order.t === 'move' && home > 1.5) return null;
  const storm = order.t === 'raid' || order.t === 'attack', post = storm ? [u.x, u.y] : [u.gx, u.gy], foe = chooseTarget(u, w.near(u.x, u.y, rule.sight), rule.sight, post, RULES.leash);
  return foe ? { unit: foe.id } : storm ? link(nearest(targetsOf(w, order))) : null;   // идут на здание, но от защитников отбиваются
}

function fight(w, u, t, rule) {
  const half = sizeOf(t) / 2, dx = t.x + half - u.x, dy = t.y + half - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  u.act = 'fight'; u.lx = dx / d; u.ly = dy / d; if (u.cool > 0) return;
  u.cool = rule.cool; const damage = half ? rule.siege : rule.attack;
  if (rule.range > 2) w.shoot(u, t, damage); else w.hurt(t, damage, u.side, true);
}
