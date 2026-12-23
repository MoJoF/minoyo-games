// --- ВИД СБОКУ (DLC «Сбой», «Шахта»): гравитация, прыжок, полки и лифты ---
// Карта с `side: true` — та же карта, только ось y смотрит вниз как «вниз» в мире: танки падают, стоят на стенах-блоках
// (обычные препятствия), прыгают. Прыжок — «вверх» (W, ↑, стик или крестовина вверх, B на геймпаде). Модули работают
// (js/modules.js): рывок — по горизонтали и в воздухе, «Прыжок» — высокий прыжок (и в воздухе — второй), гарпун тянет
// без гравитации, мина/турель/приманка — по горизонтали. Поверх обычных препятствий есть ещё:
// - `map.ledges` — тонкие полки: на них встают сверху, снизу пролетают насквозь (и снаряды тоже); «вниз» — спрыгнуть.
//   `blink: { period, on, offset }` — полка-сбой: есть только часть цикла (по часам хоста — у всех одинаково).
// - `map.lifts` — лифты: площадка ездит между y1 и y2 (верх) за period секунд: стоит внизу, едет, стоит наверху, едет
//   обратно (по четверти цикла). Везёт тех, кто на ней; если y1 — уровень пола, на неё просто заезжают.
// Движение одно и то же у хоста (combat.js, applyControls) и у гостя для своего танка (netplay.js, predictOwn).
import { game } from "./state.js";
import { isBlocked } from "./world.js";
import { beltAt } from "./terrain.js";

// Часы хоста (у гостя — из снимков): полки-сбои и лифты у всех в одной фазе. Как factoryClock в factory.js.
const factoryClock = () => (game.netClock != null ? game.netClock : game.elapsed);

export const GRAVITY = 2000;
export const JUMP_SPEED = 920; // высота прыжка ≈ JUMP_SPEED² / (2 · GRAVITY) ≈ 210 пикс.
const MAX_FALL = 1150;
const MAX_RISE = 1700; // вверх с пружинной плиты (map.springs) — быстрее, чем падать
const SPRING_WINDOW = 0.16; // столько после удара плита ещё подбрасывает (у гостя часы чуть расходятся)
const COYOTE = 0.12; // ещё можно прыгнуть, только что съехав с края
const BUFFER = 0.15; // прыжок, нажатый чуть до приземления, срабатывает при касании
const STEP_UP = 9; // мелкие уступы танк переезжает сам
export const LEDGE_THICKNESS = 14;

export function isSideMap() {
  return Boolean(game.map && game.map.side);
}

// Вид сбоку в этой точке? Вся карта (`side: true`) или полосы `map.sideSpans: [{ x1, x2 }]` («Конвейер»: сверху ↔
// сбоку через порталы — граница полосы и есть портал, правила меняются, как только танк её пересёк).
export function sideAt(x) {
  const map = game.map;
  if (!map) return false;
  if (map.side) return true;
  const spans = map.sideSpans;
  if (!spans) return false;
  for (const span of spans) if (x >= span.x1 && x < span.x2) return true;
  return false;
}

// Этот танк сейчас живёт по правилам вида сбоку.
export function inSideView(actor) {
  return feelsGravity(actor) && sideAt(actor.x);
}

// Выехал из полосы «сбоку» — гравитация больше не тянет.
export function leaveSide(actor) {
  if (actor.fallVel || actor.onLift) {
    actor.fallVel = 0;
    actor.onLift = null;
    actor.grounded = false;
  }
}

// Кого тянет вниз: танки (не летающие и не вкопанные).
export function feelsGravity(actor) {
  return actor.kind === "tank" && !actor.flying && !actor.immovable && !actor.drone;
}

// Полка-сбой сейчас есть?
export function ledgeSolid(ledge, time = factoryClock()) {
  if (!ledge.blink) return true;
  const { period, on, offset = 0 } = ledge.blink;
  const t = ((time + offset) % period + period) % period;
  return t < on;
}

// Сколько осталось до исчезновения (0…1, 1 — только появилась) — для мигания перед пропаданием.
export function ledgeLife(ledge, time = factoryClock()) {
  if (!ledge.blink) return 1;
  const { period, on, offset = 0 } = ledge.blink;
  const t = ((time + offset) % period + period) % period;
  return t < on ? 1 - t / on : 0;
}

// Где лифт в цикле: 0 — в начале (внизу / слева), 1 — в конце (наверху / справа). Стоит, едет, стоит, едет обратно.
function liftPhase(lift, time) {
  const t = (((time + (lift.offset || 0)) / lift.period) % 1 + 1) % 1;
  const smooth = (x) => x * x * (3 - 2 * x);
  return t < 0.25 ? 0 : t < 0.5 ? smooth((t - 0.25) * 4) : t < 0.75 ? 1 : 1 - smooth((t - 0.75) * 4);
}

// Горизонтальный лифт (x2 задан, финал «Завода», фаза 3): площадка на высоте y1 ездит от x до x2.
export function isSlideLift(lift) {
  return lift.x2 != null;
}

// Верх лифта сейчас.
export function liftTop(lift, time = factoryClock()) {
  if (isSlideLift(lift)) return lift.y1;
  return lift.y1 + (lift.y2 - lift.y1) * liftPhase(lift, time);
}

// Левый край лифта сейчас (у обычного — всегда x).
export function liftLeft(lift, time = factoryClock()) {
  if (!isSlideLift(lift)) return lift.x;
  return lift.x + (lift.x2 - lift.x) * liftPhase(lift, time);
}

// Полка «появляется перед танком» (appear: true, финал «Завода», фаза 3): есть, только когда game.reveal (хост
// двигает его вперёд за самым дальним игроком) зашёл за её левый край.
export function ledgeShown(ledge) {
  return !ledge.appear || (game.reveal != null && ledge.x < game.reveal);
}

// Падение в трубе (финал «Завода», фаза 3): ветер мотает отряд из стороны в сторону — сдвиг по x от середины
// трубы по часам хоста (у гостя — те же). out — доля, на которую труба ушла вверх: к зависанию ветер стихает
export function pipeSway(time, out = 0) {
  return (1 - out) * (130 * Math.sin(time * 0.8) + 50 * Math.sin(time * 2.1 + 1));
}

// Отряд завис в воздухе (финал «Завода», фаза 3: падение в трубе и зависание перед платформером): танки игроков
// и союзников стоят где стоят, только крутят башню и стреляют.
export function heldInAir(actor) {
  return Boolean(game.hold) && actor.team === 0 && actor.kind === "tank";
}

// Полки и лифты — то, на что встают сверху.
function platforms(time) {
  const map = game.map;
  // Лифты первыми: стоишь на краю полки и на площадке сразу — повезёт лифт
  const list = [];
  for (const lift of map.lifts || []) list.push({ x: liftLeft(lift, time), w: lift.w, top: liftTop(lift, time), lift });
  for (const ledge of map.ledges || []) {
    if (ledgeSolid(ledge, time) && ledgeShown(ledge)) list.push({ x: ledge.x, w: ledge.w, top: ledge.y, lift: null });
  }
  return list;
}

// Куда тянет гравитация: 1 — вниз, −1 — вверх (финал «Завода»: цель gornPress переворачивает её посреди боя;
// танк тогда «стоит» на потолке, прыгает вниз, полки не держат).
export function gravityDir() {
  return game.gravityDir === -1 ? -1 : 1;
}

function stepX(actor, dx) {
  if (!dx) return;
  if (!isBlocked(actor.x + dx, actor.y, actor.radius)) {
    actor.x += dx;
    return;
  }
  // Невысокий уступ — заезжаем
  const up = STEP_UP * gravityDir();
  if (actor.grounded && !isBlocked(actor.x + dx, actor.y - up, actor.radius)) {
    actor.x += dx;
    actor.y -= up;
  }
}

// Модуль «Прыжок» в виде сбоку: высокий прыжок, в воздухе — второй.
export const MODULE_JUMP_SPEED = JUMP_SPEED * 1.3;
export function moduleJump(actor) {
  actor.fallVel = -MODULE_JUMP_SPEED * gravityDir();
  actor.grounded = false;
  actor.onLift = null;
  actor.coyote = 0;
  actor.jumpBuffer = 0;
  actor.jumpedAt = factoryClock();
}

// Направление модуля в виде сбоку: только влево/вправо — куда едем, а стоим — куда смотрит пушка.
export function sideHeading(actor) {
  const moveX = actor.controls ? actor.controls.moveX : 0;
  const x = Math.abs(moveX) > 0.15 ? Math.sign(moveX) : Math.sign(actor.aimX) || 1;
  return { x, y: 0 };
}

// Ехать в виде сбоку. controls: moveX — влево/вправо, moveY < −0.5 — прыжок, > 0.5 — спрыгнуть с полки.
export function sideDrive(actor, controls, speed, dt) {
  const time = factoryClock();
  const down = gravityDir();
  const wantJump = controls.moveY < -0.5;
  actor.dropping = controls.moveY > 0.5;

  // Влево-вправо (в воздухе так же)
  const moveX = Math.abs(controls.moveX) > 0.15 ? Math.max(-1, Math.min(1, controls.moveX * 1.4)) : 0;
  stepX(actor, moveX * speed * dt);
  // Лента под гусеницами (conveyors карты, только «на восток»/«на запад») везёт
  if (actor.grounded && game.map.conveyors) {
    const belt = beltAt(actor.x, actor.y + actor.radius + 6);
    const dir = belt ? (belt.dir === "e" ? 1 : belt.dir === "w" ? -1 : 0) : 0;
    if (dir) stepX(actor, dir * (belt.speed || 90) * dt);
  }

  // Лифт везёт того, кто на нём стоит
  if (actor.onLift) {
    const top = liftTop(actor.onLift, time);
    const wanted = top - actor.radius;
    if (wanted < actor.y && !isBlocked(actor.x, wanted, actor.radius)) actor.y = wanted;
    // Горизонтальный лифт везёт вбок
    if (isSlideLift(actor.onLift)) stepX(actor, liftLeft(actor.onLift, time) - liftLeft(actor.onLift, time - dt));
  }

  actor.coyote = actor.grounded ? COYOTE : Math.max(0, (actor.coyote || 0) - dt);
  actor.jumpBuffer = wantJump ? BUFFER : Math.max(0, (actor.jumpBuffer || 0) - dt);
  if (actor.jumpBuffer > 0 && actor.coyote > 0 && !(actor.fallVel * down < 0)) {
    actor.fallVel = -JUMP_SPEED * down;
    actor.grounded = false;
    actor.onLift = null;
    actor.coyote = 0;
    actor.jumpBuffer = 0;
    actor.jumpedAt = time;
  }

  // Пружинные плиты («Наковальня», шахта, js/boss-desert.js): удар молота подбрасывает всех, кто на них стоит
  if (actor.grounded && game.map.springs) {
    const { period } = game.map.hammer;
    const beat = Math.floor(time / period);
    const spring = time - beat * period < SPRING_WINDOW && actor.sprungBeat !== beat && game.map.springs.find((plate) =>
      actor.x > plate.x - 6 && actor.x < plate.x + plate.w + 6 && Math.abs(actor.y + actor.radius - plate.y) < 8);
    if (spring) {
      actor.sprungBeat = beat;
      actor.fallVel = -Math.sqrt(2 * GRAVITY * spring.rise);
      actor.grounded = false;
      actor.onLift = null;
      actor.jumpedAt = time;
    }
  }

  const rise = game.map.springs ? MAX_RISE : MAX_FALL;
  actor.fallVel = Math.max(-rise, Math.min(MAX_FALL, (actor.fallVel || 0) + GRAVITY * down * dt));
  const total = actor.fallVel * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(total) / (actor.radius * 0.5)));
  const step = total / steps;
  let landed = false;
  let lift = null;
  // Полки держат только при обычной гравитации
  const list = down === 1 && actor.fallVel > 0 && !actor.dropping ? platforms(time) : null;
  for (let index = 0; index < steps; index += 1) {
    const nextY = actor.y + step;
    if (isBlocked(actor.x, nextY, actor.radius)) {
      // Подойти вплотную, не залезая в стену
      let low = 0;
      let high = Math.abs(step);
      for (let iteration = 0; iteration < 5; iteration += 1) {
        const middle = (low + high) / 2;
        if (isBlocked(actor.x, actor.y + Math.sign(step) * middle, actor.radius)) high = middle;
        else low = middle;
      }
      actor.y += Math.sign(step) * low;
      if (Math.sign(step) === down) landed = true;
      actor.fallVel = 0;
      break;
    }
    if (list) {
      const bottom = actor.y + actor.radius;
      const nextBottom = nextY + actor.radius;
      const hit = list.find((platform) => actor.x > platform.x - actor.radius * 0.5 && actor.x < platform.x + platform.w + actor.radius * 0.5 &&
        bottom <= platform.top + (platform.lift ? 12 : 2) && nextBottom >= platform.top);
      if (hit) {
        actor.y = hit.top - actor.radius;
        actor.fallVel = 0;
        landed = true;
        lift = hit.lift;
        break;
      }
    }
    actor.y = nextY;
  }
  // Стоим на полу, а под нами площадка лифта вровень с полом — она нас и повезёт
  if (landed && !lift && down === 1) {
    const bottom = actor.y + actor.radius;
    lift = (game.map.lifts || []).find((candidate) => !isSlideLift(candidate) && actor.x > candidate.x - actor.radius * 0.3 && actor.x < candidate.x + candidate.w + actor.radius * 0.3 &&
      Math.abs(liftTop(candidate, time) - bottom) <= 3) || null;
  }
  actor.grounded = landed;
  actor.onLift = lift;
}

// Поставить на землю: опустить до стены, полки или лифта под точкой (турели и только что появившиеся танки в виде сбоку).
export function settleOnGround(actor, depth = 500) {
  const time = factoryClock();
  const list = platforms(time);
  for (let drop = 0; drop <= depth; drop += 2) {
    const y = actor.y + drop;
    const bottom = y + actor.radius;
    const onPlatform = list.some((platform) => actor.x > platform.x && actor.x < platform.x + platform.w && Math.abs(platform.top - bottom) <= 1);
    if (onPlatform || isBlocked(actor.x, y + 2, actor.radius)) {
      actor.y = y;
      actor.renderY = y;
      return;
    }
  }
}

// Стоит ли под точкой что-нибудь (стена, полка, лифт) в пределах depth пикселей — боты не шагают в пропасть.
export function groundBelow(x, y, radius, depth = 60) {
  for (let drop = 4; drop <= depth; drop += 8) {
    if (isBlocked(x, y + drop, radius)) return true;
  }
  const bottom = y + radius;
  return platforms(factoryClock()).some((platform) => x > platform.x && x < platform.x + platform.w &&
    platform.top >= bottom - 4 && platform.top <= bottom + depth);
}

// --- Боты в виде сбоку: куда ехать и когда прыгать (прицел и огонь — как обычно, ai.js) ---
export function sideSteer(actor, dt) {
  const ai = actor.ai;
  const controls = actor.controls;
  controls.moveY = 0;
  if (!actor.alive) return;
  const goal = ai.goal || {};
  let target = goal.target || ai.shootTarget;
  let moveX = 0;
  const guard = actor.order && actor.order.type === "guard";
  if (goal.hold && target) {
    // Пост: ходим туда-сюда по своей полке
    const post = target;
    const span = Math.max(40, goal.patrol || 70);
    ai.sideDir = ai.sideDir || 1;
    if (actor.x > post.x + span) ai.sideDir = -1;
    else if (actor.x < post.x - span) ai.sideDir = 1;
    moveX = ai.sideDir * 0.55;
  } else if (target && target !== actor) {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const fighting = goal.engage && ai.shootTarget === target;
    const keep = fighting ? 170 : goal.escort ? 90 : 30;
    if (Math.abs(dx) > keep) moveX = Math.sign(dx);
    else if (fighting) {
      // В бою — шаг туда-сюда, чтобы в нас было труднее попасть
      ai.strafeTimer -= dt;
      if (ai.strafeTimer <= 0) {
        ai.strafeTimer = 0.7 + Math.random();
        ai.strafeDirection *= -1;
      }
      moveX = ai.strafeDirection * 0.6;
    }
    // Цель выше — прыгаем, когда под ней или рядом; дошли до края полки по пути к ней — прыгаем с края
    if (dy < -110 && actor.grounded && Math.abs(dx) < 260 && Math.random() < dt * 2.5) controls.moveY = -1;
    if (dy < -40 && actor.grounded && moveX && !guard &&
        !groundBelow(actor.x + Math.sign(moveX) * (actor.radius + 10), actor.y, actor.radius * 0.6)) controls.moveY = -1;
    // Цель ниже, стоим на полке — спрыгиваем
    if (dy > 120 && Math.abs(dx) < 140 && !guard) controls.moveY = 1;
    // Свои (напарники, Гайка) сильно отстали — догоняют рывком сквозь «сбой»: переносим к цели
    if (actor.team === 0 && goal.escort && Math.hypot(dx, dy) > 1100) {
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const x = target.x + (Math.random() * 2 - 1) * 120;
        const y = target.y - 30;
        if (!isBlocked(x, y, actor.radius)) {
          Object.assign(actor, { x, y, renderX: x, renderY: y, fallVel: 0 });
          break;
        }
      }
    }
  }
  // На посту и у края полки — не шагаем в пропасть
  if (moveX && actor.grounded && (guard || goal.hold) &&
      !groundBelow(actor.x + Math.sign(moveX) * (actor.radius + 14), actor.y, actor.radius * 0.6)) {
    moveX = 0;
    ai.sideDir = -(ai.sideDir || 1);
  }
  // Упёрлись в стену — прыгаем
  const pushing = Math.abs(moveX) > 0.3 && Math.abs(actor.velX || 0) < 15;
  ai.sideStuck = pushing ? (ai.sideStuck || 0) + dt : 0;
  if (ai.sideStuck > 0.3 && actor.grounded) {
    controls.moveY = -1;
    ai.sideStuck = 0;
  }
  controls.moveX = moveX;
}
