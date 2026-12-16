// --- КРЮКИ НА ЛЕНТЕ (финал «Завода», сцена «Гайка, Ёж и Стриж бегут помочь»: вид сбоку) ---
// map.rails: [{ y, x1, x2, drop, speed, gap, hang }] — над пропастью идёт подвесная лента: из короба на x1 каждые gap
// секунд выезжает крюк и едет вправо со скоростью speed до короба на x2. Где крюк n — считается по часам хоста,
// у всех одинаково. Танк под крюком (на высоте y + hang) жмёт модуль «Крюк» — цепляется и висит, пока крюк не дойдёт
// до drop: там отцепляется и падает на площадку. Цепляться можно, только когда линия открыта (game.railsOpen[i]).
// Кто на каком крюке — actor.rail = { i, n }; гостю это приходит в снимке, свой танк он ведёт по тем же часам.
import { game } from "./state.js";

// Часы хоста (у гостя — из снимков), как в side.js
const clock = () => (game.netClock != null ? game.netClock : game.elapsed);

export const HOOK_REACH_X = 80; // как далеко по горизонтали крюк «достаёт» до танка
export const HOOK_REACH_Y = 80; // и по высоте — от точки, где висит танк

// Где крюк n в момент time
export function hookX(rail, n, time = clock()) {
  return rail.x1 + rail.speed * (time - n * rail.gap);
}

// Когда крюк n окажется над точкой x
export function hookTimeAt(rail, n, x) {
  return n * rail.gap + (x - rail.x1) / rail.speed;
}

// Высота, на которой висит танк (центр)
export function hangY(rail) {
  return rail.y + rail.hang;
}

// Крюки, которые сейчас на линии (между коробами)
export function railHooks(rail, time = clock()) {
  const span = (rail.x2 - rail.x1) / rail.speed;
  const last = Math.floor(time / rail.gap);
  const first = Math.ceil((time - span) / rail.gap);
  const list = [];
  for (let n = first; n <= last; n += 1) list.push({ n, x: hookX(rail, n, time) });
  return list;
}

// Кто висит на крюке n линии i (или null)
export function hookRider(i, n, except = null) {
  return game.actors.find((actor) => actor !== except && actor.alive && actor.rail && actor.rail.i === i && actor.rail.n === n) || null;
}

// Крюк, за который этот танк может зацепиться прямо сейчас: { i, n, x } или null
export function reachableHook(actor, time = clock()) {
  const rails = game.map && game.map.rails;
  if (!rails || actor.rail || !actor.alive) return null;
  for (let i = 0; i < rails.length; i += 1) {
    const rail = rails[i];
    if (!game.railsOpen[i]) continue;
    if (Math.abs(actor.y - hangY(rail)) > HOOK_REACH_Y || actor.x < rail.x1 - HOOK_REACH_X || actor.x > rail.drop) continue;
    let best = null;
    for (const hook of railHooks(rail, time)) {
      const dx = Math.abs(hook.x - actor.x);
      if (dx > HOOK_REACH_X || hook.x > rail.drop - 150 || hookRider(i, hook.n, actor)) continue;
      if (!best || dx < best.dx) best = { i, n: hook.n, x: hook.x, dx };
    }
    if (best) return best;
  }
  return null;
}

export function attachHook(actor, hook) {
  actor.rail = { i: hook.i, n: hook.n };
  Object.assign(actor, { fallVel: 0, grounded: false, onLift: null, dashTimer: 0, hookPull: false, anchored: false });
}

// Танк висит на крюке: стоит там, где крюк. Крюк дошёл до drop — отцепляемся и падаем (вернёт false).
// Одинаково у хоста (combat.js) и у гостя для своего танка (netplay.js).
export function rideHook(actor, time = clock()) {
  const rails = game.map && game.map.rails;
  const rail = actor.rail && rails ? rails[actor.rail.i] : null;
  if (!rail) {
    actor.rail = null;
    return false;
  }
  const x = hookX(rail, actor.rail.n, time);
  actor.fallVel = 0;
  actor.grounded = false;
  actor.onLift = null;
  if (x >= rail.drop) {
    // Отцепился ровно над drop — дальше падает на площадку; landedRail — какую линию проехал (цель миссии)
    actor.landedRail = actor.rail.i;
    actor.rail = null;
    actor.x = rail.drop;
    actor.y = hangY(rail);
    return false;
  }
  actor.x = x;
  actor.y = hangY(rail);
  return true;
}

// Кто на крюках — для снимка гостю: [[netId, линия, крюк]]
export function riderList() {
  return game.actors.filter((actor) => actor.alive && actor.rail).map((actor) => [actor.netId, actor.rail.i, actor.rail.n]);
}

// Гость: кто на крюках у хоста. Крюк, который у гостя уже дошёл до drop, не возвращаем — танк только что отцепился.
export function applyRiders(list) {
  const rails = game.map && game.map.rails;
  const riding = new Map();
  for (const [netId, i, n] of list || []) riding.set(netId, { i, n });
  for (const actor of game.actors) {
    const rail = riding.get(actor.netId);
    const line = rail && rails ? rails[rail.i] : null;
    actor.rail = line && hookX(line, rail.n) < line.drop ? rail : null;
  }
}

export function resetHooks(map) {
  game.railsOpen = ((map && map.rails) || []).map(() => false);
}
