// --- ПОРШНИ (финал «Завода», фаза 2: вид сбоку) ---
// map.pistons: [{ x, w, top, bottom, zone: [x1, x2], slams, period, offset }]. Поршень висит под потолком (top)
// и бьёт вниз до пола (bottom). Въехал любой игрок в зону zone (по x) — поршень бьёт slams раз подряд (каждый удар —
// period секунд, offset — сдвиг, чтобы соседние били по очереди) и замирает наверху: надо переждать удары.
// Удар (поршень дошёл до пола) — урон всем танкам под головкой. Когда начали бить — решает хост, гостю приходит
// в снимке (game.pistonStarts, по часам хоста); положение головки у всех считается одинаково.
import { game } from "./state.js";
import { damageActor } from "./combat.js";
import { shakeScreen, sparks } from "./effects.js";
import { playSound } from "./sound.js";

const PISTON_DAMAGE = 4;
export const PISTON_HEAD = 60; // высота головки

// Часы хоста (у гостя — из снимков), как в side.js
const clock = () => (game.netClock != null ? game.netClock : game.elapsed);

export function resetPistons(map) {
  game.pistonStarts = ((map && map.pistons) || []).map(() => null);
}

// Доля хода поршня вниз (0 — наверху, 1 — у пола) и мигает ли лампа (сейчас ударит).
// Цикл удара: половина — стоит наверху (последняя пятая часть — лампа), 0.1 — удар, 0.2 — стоит внизу, 0.2 — подъём.
export function pistonState(piston, start, time = clock()) {
  if (start == null) return { extend: 0, warn: false, active: false };
  const period = piston.period || 1.6;
  const local = time - start - (piston.offset || 0);
  if (local < 0 || local >= period * (piston.slams || 3)) return { extend: 0, warn: false, active: local < 0 };
  const t = (local % period) / period;
  if (t < 0.5) return { extend: 0, warn: t > 0.3, active: true };
  if (t < 0.6) return { extend: (t - 0.5) / 0.1, warn: false, active: true };
  if (t < 0.8) return { extend: 1, warn: false, active: true };
  return { extend: 1 - (t - 0.8) / 0.2, warn: false, active: true };
}

// Низ головки сейчас (y)
export function pistonHeadBottom(piston, extend) {
  return piston.top + PISTON_HEAD + extend * (piston.bottom - piston.top - PISTON_HEAD);
}

// Хост: запуск по зонам и урон в момент удара
export function updatePistons() {
  const pistons = game.map && game.map.pistons;
  if (!pistons || !pistons.length) return;
  const time = clock();
  pistons.forEach((piston, index) => {
    if (game.pistonStarts[index] == null) {
      const [x1, x2] = piston.zone;
      if (game.actors.some((actor) => actor.human && actor.alive && actor.x >= x1 && actor.x <= x2)) game.pistonStarts[index] = time;
      return;
    }
    const start = game.pistonStarts[index];
    const period = piston.period || 1.6;
    const local = time - start - (piston.offset || 0);
    if (local < 0 || local >= period * (piston.slams || 3)) return;
    const slam = Math.floor(local / period);
    if ((local % period) / period < 0.6 || piston.lastSlam === start + slam) return;
    piston.lastSlam = start + slam;
    const center = { x: piston.x + piston.w / 2, y: piston.bottom };
    shakeScreen(5, center);
    playSound("pressSlam", center);
    sparks(center.x, center.y - 4, "#ffd15f", 10, 220);
    for (const actor of game.actors) {
      if (!actor.alive || actor.kind !== "tank") continue;
      if (actor.x + actor.radius < piston.x || actor.x - actor.radius > piston.x + piston.w) continue;
      if (actor.y < piston.top || actor.y > piston.bottom) continue;
      damageActor(actor, PISTON_DAMAGE, null, { x: 0, y: 1 }, 0);
    }
  });
}

// Поршни карты начинают заново (карта общая для повторов сцены)
export function clearPistonSlams(map) {
  for (const piston of (map && map.pistons) || []) delete piston.lastSlam;
}
