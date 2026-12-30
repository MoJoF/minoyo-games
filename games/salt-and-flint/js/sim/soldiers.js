// Бойцы и отряды: приказ, строй, погоня, удар.
import { BUILDINGS, RULES, SUPPLY, UNITS } from '../data/rules.js';
import { chooseTarget, highBonus, weaponFor } from './battle.js';
import { foodTotal } from './economy.js';
import { assignPlaces, formationSlots, turnSlot } from './formation.js';
import { nearestOpen, rectDistance } from './grid.js';
import { travel, leave } from './movement.js';
import { gritPace, inSupply, tire } from './supply.js';

const SIEGE = new Set(['attack']);                       // с этим приказом ломают чужое на пути
const FIGHTING = new Set(['assault', 'patrol', 'guard']); // с этим отвлекаются на врага по дороге

/**
 * Расставляет отряд по местам вокруг точки приказа. Меняет gx, gy бойцов.
 * Место в воде, стене или на другом берегу заменяется ближайшим доступным.
 */
export function arrange(w, squad) {
  const men = w.members(squad.id); if (!men.length) return;
  const { x, y } = squad.order, v = w.view(squad.side), { grid } = v, areas = v.areas(), anchor = nearestOpen(grid, x, y), area = anchor >= 0 ? areas[anchor] : 0;
  const places = formationSlots(squad.form, men.length).map((slot) => {
    const [dx, dy] = turnSlot(slot, squad.dx, squad.dy), px = x + dx, py = y + dy, c = nearestOpen(grid, px, py, areas, area);
    return c < 0 || c === Math.floor(py) * grid.n + Math.floor(px) ? [px, py] : [(c % grid.n) + 0.5, Math.floor(c / grid.n) + 0.5];
  });
  assignPlaces(men, places).forEach((p, i) => { [men[i].gx, men[i].gy] = places[p]; });
}

const halt = (w, squad, men) => { const [x, y] = w.middle(men); squad.order = { t: 'hold', x, y }; arrange(w, squad); };
const arrived = (men) => men.every((u) => (u.x - u.gx) ** 2 + (u.y - u.gy) ** 2 < 1);
const unsettle = (men) => { for (const u of men) u.settled = false; };

/** Раз в несколько шагов проверяет приказ отряда: дошёл, цель погибла, пора повернуть. */
export function squadStep(w, squad) {
  const men = w.members(squad.id), { order } = squad; if (!men.length) return;
  if ((order.t === 'move' || order.t === 'assault') && arrived(men)) order.t = 'hold';
  if (order.t === 'patrol' && arrived(men)) { const back = order.leg === 0; order.leg = back ? 1 : 0; [order.x, order.y] = back ? [order.bx, order.by] : [order.ax, order.ay]; arrange(w, squad); unsettle(men); }
  if (order.t === 'guard') {
    const t = order.building ? w.building(order.building) : w.members(order.squad)[0]; if (!t) { halt(w, squad, men); return; }
    const [x, y] = order.building ? [t.x + BUILDINGS[t.kind].size / 2, t.y + BUILDINGS[t.kind].size + 1.6] : w.middle(w.members(order.squad)); if ((x - order.x) ** 2 + (y - order.y) ** 2 > 4) { order.x = x; order.y = y; arrange(w, squad); unsettle(men); }
  }
  if (order.t === 'attack' && !targetsOf(w, squad.side, order).length) halt(w, squad, men);
}

/** Раз в секунду: пайки и стойкость. */
export function supplyStep(w, squad) {
  const men = w.members(squad.id); if (!men.length) return; const [x, y] = w.middle(men), fed = foodTotal(w.s.sides[squad.side].stock) >= 1 && inSupply(w.view(squad.side).zones(), x, y), was = squad.grit;
  Object.assign(squad, tire(squad, fed)); if (was >= SUPPLY.weak && squad.grit < SUPPLY.weak) w.emit('army:tired', { side: squad.side, squad: squad.id, x, y });
}

/** Живые цели приказа: чужой отряд, житель или здание. Ушедшего в туман теряют. */
function targetsOf(w, side, order) {
  if (order.building) { const b = w.building(order.building); return b ? [b] : []; }
  const men = order.squad ? w.members(order.squad) : [w.unit(order.unit)].filter(Boolean), { now } = w.view(side); return men.some((u) => now[w.cellOf(u)]) ? men : [];
}

const REACH_UP = 2;                                      // врукопашную через обрыв не достать
/** На сколько ступеней боец выше цели. */
const riseOver = (w, u, t) => w.grid.high[w.cellOf(u)] - w.grid.high[w.cellOf(t)];
const sizeOf = (t) => BUILDINGS[t.kind]?.size ?? 0;
const distanceTo = (u, t) => rectDistance(u.x, u.y, t.x, t.y, sizeOf(t));
const linkTo = (t) => (t ? (sizeOf(t) ? { building: t.id } : { unit: t.id }) : null);

/** Один шаг бойца. Меняет u. */
export function soldierStep(w, u) {
  const self = UNITS[u.kind], squad = w.squad(u.squad), { order } = squad, home = Math.sqrt((u.x - u.gx) ** 2 + (u.y - u.gy) ** 2), { grid } = w.view(u.side), was = u.act;
  u.act = 'idle'; if (u.cool > 0) u.cool--; if (self.charge && u.wait > 0) u.wait--;   // wait у героя это время до нового заряда
  if ((w.s.tick + u.id) % 8 === 0 || (u.target && !w.target(u.target))) u.target = think(w, u, self, order, home);
  const t = u.target ? w.target(u.target) : null, rule = weaponFor(self, !!t && sizeOf(t) > 0, u.wait);
  if (t) {
    const d = distanceTo(u, t), up = riseOver(w, u, t), range = rule.range > 2 ? rule.range + highBonus(up) : rule.range;
    if (d <= range && (rule.range > 2 || Math.abs(up) <= REACH_UP) && d >= (rule.near ?? 0)) { if (rule.setup && was !== 'idle' && was !== 'fight') u.ready = 0; fight(w, u, t, rule, squad); return; }
    u.ready = 0; if (d < (rule.near ?? 0)) { u.target = null; return; }
    const breaker = SIEGE.has(order.t) ? w.teams[u.side] : -1, wall = travel(w, u, sizeOf(t) ? w.goalOf(t) : w.pointGoal(t.x, t.y), rule.speed, breaker, !!rule.breaker);
    if (wall > 0) { const b = w.building(wall), arm = weaponFor(self, true, u.wait); if (distanceTo(u, b) <= arm.range) fight(w, u, b, arm, squad); } else if (wall < 0 && order.t !== 'attack') u.target = null;
    return;
  }
  u.ready = 0;
  if (grid.block[w.cellOf(u)]) { leave(grid, u, rule.speed); return; }
  if (home > (u.settled ? 0.7 : 0.12)) { u.settled = false; travel(w, u, w.pointGoal(u.gx, u.gy), rule.speed); }
  else { if (!u.settled) { u.lx = squad.dx; u.ly = squad.dy; } u.settled = true; }
}

/** Выбирает цель по приказу. Возвращает ссылку { unit } или { building } либо null. */
function think(w, u, rule, order, home) {
  const nearest = (list) => list.reduce((a, b) => (!a || distanceTo(u, b) < distanceTo(u, a) ? b : a), null);
  if (rule.only) return linkTo(order.t === 'attack' ? nearest(targetsOf(w, u.side, order).filter(sizeOf)) : order.t === 'move' ? null : nearBuilding(w, u, rule.range));
  if (order.t === 'attack' && !order.building) return linkTo(nearest(targetsOf(w, u.side, order)));
  if (order.t === 'move' && home > 1.5) return null;
  const storm = order.t === 'attack', post = storm || order.t === 'assault' || order.t === 'patrol' ? [u.x, u.y] : order.t === 'guard' ? [order.x, order.y] : [u.gx, u.gy];
  const foe = chooseTarget(u, w.foesNear(u.side, u.x, u.y, rule.sight), rule.sight, post, order.t === 'guard' ? RULES.guardLeash : RULES.leash); if (foe) return { unit: foe.id };
  if (storm) return linkTo(nearest(targetsOf(w, u.side, order)));                 // идут на здание, но от защитников отбиваются
  return FIGHTING.has(order.t) && order.t === 'assault' ? linkTo(nearBuilding(w, u, rule.sight)) : null;
}

/** Ближайшая чужая постройка, которую видно. Дороги не в счёт. */
function nearBuilding(w, u, r) {
  let best = null, low = r; for (const b of w.s.buildings) { if (!w.foe(u.side, b.side) || BUILDINGS[b.kind].flat || b.hp <= 0) continue; const d = distanceTo(u, b); if (d <= low && w.seesBuilding(u.side, b)) { low = d; best = b; } }
  return best;
}

function fight(w, u, t, rule, squad) {
  const half = sizeOf(t) / 2, dx = t.x + half - u.x, dy = t.y + half - u.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
  u.act = 'fight'; u.lx = dx / d; u.ly = dy / d; if (rule.setup && u.ready < rule.setup) { u.ready++; return; } if (u.cool > 0) return;
  u.cool = Math.round(rule.cool / gritPace(squad.grit)); const damage = half ? rule.siege : rule.attack;
  if (rule.charging) { u.wait = rule.rest; u.ready = 0; w.emit('battle:blast', { x: t.x + half, y: t.y + half, side: u.side }); }
  if (rule.range > 2) w.shoot(u, t, damage, rule); else w.hurt(t, damage, u.side, { melee: true, breaker: !!rule.breaker });
}
