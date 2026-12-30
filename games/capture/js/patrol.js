// --- ПАТРУЛИ ВРАГОВ В КАМПАНИИ ---
// Из гарнизона, стоящего с начала миссии (волна at: 0), двое-трое подвижных охранников уходят в патруль:
// ведущий не спеша объезжает пост по кругу, остальные едут за ним. Заметил чужого кто-то один (или по нему
// выстрелили) — в бой идёт вся группа; потеряли цель — возвращаются на маршрут.
// Снайперы, мортиры, турели и прочие «стоячие» остаются на посту. В виде сбоку патрулей нет.

import { game } from "./state.js";
import { hiddenBySmoke } from "./modules.js";
import { isBlocked } from "./world.js";
import { sideAt } from "./side.js";

// Эти держат позицию: бьют издалека или вросли в землю
const STAY_TYPES = new Set(["sniper", "sniperIce", "mortar", "bastion", "engineer", "medic", "repairer"]);
const SIGHT = 420;        // столько видит каждый в патруле
const CHASE = 900;        // за замеченным гонятся в этом радиусе
const ALERT_TIME = 6;     // столько секунд после последнего контакта группа в бою
const PACE = 0.55;        // ведущий едет на такой доле скорости
const FOLLOW_PACE = 0.75; // ведомые чуть быстрее, чтобы не отставать
const WAYPOINT_REACHED = 70;
const WAYPOINT_GIVE_UP = 12; // не доехал до точки за столько секунд — следующая

function patrolCandidate(actor) {
  return actor.alive && actor.order && actor.order.type === "guard" && actor.kind === "tank" && !actor.controller &&
    !actor.immovable && !actor.side && !actor.dormant && actor.baseSpeed > 0 && !STAY_TYPES.has(actor.enemyType) && !sideAt(actor.x);
}

// Круг вокруг поста: 4 точки; занятые стенами и водой — ближе к центру, совсем занятые — пропускаем
function patrolRoute(centre, radius) {
  const route = [];
  const start = Math.random() * Math.PI * 2;
  for (let index = 0; index < 4; index += 1) {
    const angle = start + index * Math.PI / 2;
    for (let r = radius; r >= 150; r *= 0.8) {
      const x = centre.x + Math.cos(angle) * r;
      const y = centre.y + Math.sin(angle) * r;
      if (!isBlocked(x, y, 32)) {
        route.push({ x, y });
        break;
      }
    }
  }
  return route.length >= 2 ? route : null;
}

// Гарнизон волны только что встал — выделяем из него патруль
export function makePatrol(actors) {
  const candidates = actors.filter(patrolCandidate);
  if (candidates.length < 2) return null;
  const members = candidates.slice(0, candidates.length >= 5 ? 3 : 2);
  const posts = actors.filter((actor) => actor.order && actor.order.post).map((actor) => actor.order.post);
  const centre = {
    x: posts.reduce((sum, post) => sum + post.x, 0) / posts.length,
    y: posts.reduce((sum, post) => sum + post.y, 0) / posts.length
  };
  const radius = Math.max(260, Math.min(480, members[0].order.radius * 0.8));
  const route = patrolRoute(centre, radius);
  if (!route) return null;
  const group = { route, index: 0, members, alertUntil: -Infinity, foe: null, legStart: game.elapsed };
  for (const actor of members) actor.order = { type: "patrol", group, post: centre, radius: actor.order.radius };
  return group;
}

// Патруль по заданному маршруту (route — точки по кругу): все подвижные из гарнизона волны (N1: ходы под «Наковальней»)
export function makeRoutePatrol(actors, route) {
  const members = actors.filter((actor) => actor.alive && actor.kind === "tank" && !actor.immovable && actor.baseSpeed > 0 &&
    !STAY_TYPES.has(actor.enemyType));
  if (!members.length || route.length < 2) return null;
  const group = { route, index: 0, members, alertUntil: -Infinity, foe: null, legStart: game.elapsed };
  for (const actor of members) actor.order = { type: "patrol", group, post: route[0], radius: actor.order.radius };
  return group;
}

function nearestFoe(actor, center, radius) {
  let best = null;
  let bestDistance = radius;
  for (const other of game.actors) {
    if (!other.alive || other.team === actor.team || hiddenBySmoke(other, actor)) continue;
    const distance = Math.hypot(other.x - center.x, other.y - center.y);
    if (distance < bestDistance) {
      best = other;
      bestDistance = distance;
    }
  }
  return best;
}

// Тревога: кто-то из группы видит чужого или его только что подбили
function checkAlert(group) {
  for (const member of group.members) {
    if (!member.alive) continue;
    const seen = nearestFoe(member, member, SIGHT * (member.ai ? member.ai.sight : 1));
    const attacker = member.lastAttacker;
    const hurtBy = attacker && attacker.alive && game.elapsed - member.lastDamageAt < 3 &&
      Math.hypot(attacker.x - member.x, attacker.y - member.y) < CHASE ? attacker : null;
    const foe = seen || hurtBy;
    if (foe) {
      group.foe = foe;
      group.alertUntil = game.elapsed + ALERT_TIME;
    }
  }
}

// Куда ехать члену патруля (botGoal кампании); pace — доля скорости (js/ai.js)
export function patrolGoal(actor) {
  const group = actor.order.group;
  const alive = group.members.filter((member) => member.alive);
  const leader = alive[0];
  if (actor === leader) checkAlert(group); // раз за «раздумье» ведущего хватает на всю группу
  if (game.elapsed < group.alertUntil) {
    const foe = nearestFoe(actor, actor, CHASE) || (group.foe && group.foe.alive ? group.foe : null);
    if (foe) return { target: foe, engage: true };
  }
  if (actor !== leader) {
    const far = Math.hypot(leader.x - actor.x, leader.y - actor.y) > 300;
    return { target: leader, escort: true, pace: far ? 1 : FOLLOW_PACE };
  }
  let point = group.route[group.index];
  if (Math.hypot(point.x - actor.x, point.y - actor.y) < WAYPOINT_REACHED || game.elapsed - group.legStart > WAYPOINT_GIVE_UP) {
    group.index = (group.index + 1) % group.route.length;
    group.legStart = game.elapsed;
    point = group.route[group.index];
  }
  return { target: point, pace: PACE };
}
