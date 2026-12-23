// --- АВТОПРИЦЕЛ (настройки и пауза, «Автоприцел») — для всех пушек, по умолчанию выключен ---
// Башня сама поворачивается к врагу, которого пушка сейчас достаёт; стреляет по-прежнему игрок. Врага выбираем так:
// на кого показывает мышь или стик, иначе ближайшего. Никого нет — прицел обычный. По движущимся целимся с упреждением.
// Настройка — своя на каждом устройстве, действует и на игроков с геймпадами у этого экрана (input.js, couch.js);
// в сетевом бою хосту уходит уже готовый прицел.
import { TOUCH_AIM_ASSIST_ANGLE } from "./config.js";
import { game } from "./state.js";
import { hasLineOfFire } from "./world.js";
import { weaponOf } from "./weapons.js";
import { menderPatients } from "./combat.js";
import { hiddenBySmoke, hittableGadgets, reachBonus } from "./modules.js";

const KEY = "capture.autoAim";
const POINTED = 80; // px: враг так близко к курсору — игрок выбрал его
const KEEP = 0.8; // новая цель должна быть заметно ближе прежней — иначе башня металась бы между двумя

function load() {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch (error) {
    return false;
  }
}
let on = load();
export const autoAimOn = () => on;
export function setAutoAim(value) {
  on = Boolean(value);
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch (error) {
    // Без памяти браузера — до конца сеанса
  }
  return on;
}

// Скорость цели — по тому, как она сместилась с прошлого кадра (у гостя готовых скоростей нет)
const tracks = new WeakMap();
function velocity(target) {
  const now = game.elapsed;
  const track = tracks.get(target);
  if (!track || now < track.at || now - track.at > 0.3) {
    tracks.set(target, { x: target.x, y: target.y, at: now, vx: 0, vy: 0 });
    return { vx: 0, vy: 0 };
  }
  const dt = now - track.at;
  if (dt >= 0.03) {
    track.vx += ((target.x - track.x) / dt - track.vx) * 0.4;
    track.vy += ((target.y - track.y) / dt - track.vy) * 0.4;
    track.x = target.x;
    track.y = target.y;
    track.at = now;
  }
  return track;
}

const chosen = new WeakMap(); // танк игрока → его цель

function pickTarget(actor, wish) {
  const weapon = weaponOf(actor);
  const range = weapon.range * reachBonus(actor);
  const away = (target) => Math.hypot(target.x - actor.x, target.y - actor.y);
  const reachable = (target) => away(target) <= range + (target.radius || 0) && away(target) >= (weapon.lob ? weapon.minRange || 0 : 0) &&
    (weapon.lob || hasLineOfFire(actor, target));
  // Ремонтный луч: сначала — раненые свои
  let targets = weapon.heal ? menderPatients(actor).filter(reachable) : [];
  if (!targets.length) {
    const enemies = game.actors.filter((target) => target.alive && target.team !== actor.team && target.kind !== "mine" &&
      !(target.bossState && ["hidden", "dying"].includes(target.bossState.mode)));
    if (game.guardian && game.guardian.alive) enemies.push(game.guardian);
    targets = [...enemies, ...hittableGadgets(actor.team)].filter((target) => !hiddenBySmoke(target, actor) && reachable(target));
  }
  let best = null;
  let bestScore = Infinity;
  if (wish) {
    const angle = Math.atan2(wish.y - actor.y, wish.x - actor.x);
    for (const target of targets) {
      const turn = Math.atan2(target.y - actor.y, target.x - actor.x) - angle;
      const off = wish.point ? Math.hypot(target.x - wish.x, target.y - wish.y) / (POINTED + (target.radius || 0))
        : Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / TOUCH_AIM_ASSIST_ANGLE;
      if (off < 1 && off < bestScore) {
        best = target;
        bestScore = off;
      }
    }
    if (best) return best;
  }
  for (const target of targets) {
    const score = away(target) * (target === chosen.get(actor) ? KEEP : 1);
    if (score < bestScore) {
      best = target;
      bestScore = score;
    }
  }
  return best;
}

// Куда целиться танку игрока: { x, y } или null — автоприцел выключен или бить некого.
// wish — куда показывает сам игрок: { x, y }, point — это курсор мыши (иначе точка по направлению стика)
export function autoAim(actor, wish = null) {
  if (!on || !actor || !actor.alive || !game.map) return null;
  const target = pickTarget(actor, wish);
  chosen.set(actor, target);
  if (!target) return null;
  const weapon = weaponOf(actor);
  const { vx, vy } = velocity(target);
  // Ракетница наводится лазером по самой цели, лучи бьют сразу — им упреждение не нужно
  const travel = weapon.lob ? weapon.flightTime : weapon.speed && !weapon.lockOn
    ? Math.hypot(target.x - actor.x, target.y - actor.y) / weapon.speed : 0;
  return { x: target.x + vx * travel, y: target.y + vy * travel };
}
