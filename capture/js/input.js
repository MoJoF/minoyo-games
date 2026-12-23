// --- УПРАВЛЕНИЕ: клавиатура, мышь, сенсорные стики, геймпад (опрос — в gamepad.js) ---
import { TOUCH_AIM_ASSIST_ANGLE, TOUCH_AIM_ASSIST_RANGE } from "./config.js";
import { game } from "./state.js";
import { hasLineOfFire } from "./world.js";
import { inSideView } from "./side.js";
import { weaponOf } from "./weapons.js";
import { screenToWorld } from "./render.js";
import { LIFT, volumeOn } from "./render-volume.js";
import { autoAim } from "./autoaim.js";
import { pad, releasePad as releaseGamepad } from "./gamepad.js";
import { STRIKE_ORDER, strikeAim, strikeLeft } from "./support.js";

const canvas = document.getElementById("battlefield");
const moveZone = document.getElementById("moveZone");
const movePad = document.getElementById("movePad");
const moveStick = document.getElementById("moveStick");
const aimZone = document.getElementById("aimZone");
const aimPad = document.getElementById("aimPad");
const aimStick = document.getElementById("aimStick");
const touchReloadButton = document.getElementById("touchReloadButton");
const touchModuleButton = document.getElementById("touchModuleButton");
const touchOrderButton = document.getElementById("touchOrderButton");
const touchStrikeButton = document.getElementById("touchStrikeButton");
const touchOrderMenu = document.getElementById("touchOrderMenu");

// Приказы ботам (js/orders.js): клавиши 1–5 → приказ, Q/Й → кому
const ORDER_KEYS = { 1: "follow", 2: "hold", 3: "attack", 4: "scout", 5: "free" };
const PICK_KEYS = new Set(["q", "й"]);
const ORDER_REACH = 600; // без мыши «В атаку» и «Разведка» — на столько вперёд по башне
// Артудар (награда доп. задания, js/support.js): E/У; без мыши — на столько вперёд по башне
const STRIKE_KEYS = new Set(["e", "у"]);
const STRIKE_REACH = 380;
const STRIKE_DRAG_START = 14;   // px: дальше от места касания 💥 — уже прицел, а не касание
const STRIKE_FINGER_LIFT = 70;  // px: кольцо прицела выше пальца, чтобы его было видно

const MOVE_KEYS = {
  w: [0, -1], ц: [0, -1], arrowup: [0, -1],
  s: [0, 1], ы: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], ф: [-1, 0], arrowleft: [-1, 0],
  d: [1, 0], в: [1, 0], arrowright: [1, 0]
};

const input = {
  keys: new Set(),
  mouseDown: false,
  reloadRequested: false,
  moduleRequested: false,
  pointerClient: null,
  touchMove: { x: 0, y: 0 },
  touchAim: { x: 0, y: 0 },
  touchAimActive: false,
  orderRequested: null,
  strikePoint: null, // точка артудара, выбранная пальцем от 💥
  orderPickRequested: false
};
let movePointerId = null;
let aimPointerId = null;
let moveOrigin = null;
let aimOrigin = null;
let handlers = { onPause() {}, onToggleSound() {}, onToggleMusic() {}, onFullscreen() {}, onFirstGesture() {} };

const normalizeAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

// Пальцем сложно целиться точно: если враг почти на линии стика и его видно — доворачиваем.
export function touchAimAssist(player, directionX, directionY) {
  const aimAngle = Math.atan2(directionY, directionX);
  let best = null;
  let bestDiff = TOUCH_AIM_ASSIST_ANGLE;
  const candidates = game.actors.filter((actor) => actor.alive && actor.team !== player.team);
  if (game.guardian && game.guardian.alive) candidates.push(game.guardian);
  for (const target of candidates) {
    if (Math.hypot(target.x - player.x, target.y - player.y) > TOUCH_AIM_ASSIST_RANGE) continue;
    const diff = Math.abs(normalizeAngle(Math.atan2(target.y - player.y, target.x - player.x) - aimAngle));
    if (diff < bestDiff && hasLineOfFire(player, target)) {
      best = target;
      bestDiff = diff;
    }
  }
  return best;
}

export function readControls() {
  const player = game.player;
  let moveX = input.touchMove.x + pad.move.x;
  let moveY = input.touchMove.y + pad.move.y;
  for (const key of input.keys) {
    const direction = MOVE_KEYS[key];
    if (direction) {
      moveX += direction[0];
      moveY += direction[1];
    }
  }
  const length = Math.hypot(moveX, moveY);
  if (length > 1) {
    moveX /= length;
    moveY /= length;
  }
  if (pad.jump && player && inSideView(player)) moveY = -1; // B на геймпаде — прыжок в виде сбоку (вверх)
  let aimX = player ? player.x + player.aimX * 100 : 0;
  let aimY = player ? player.y + player.aimY * 100 : 0;
  let groundY = null; // курсор на земле — для приказов и артудара
  // Стик (сенсорный или правый на геймпаде) задаёт направление; доводка — как на телефоне.
  const stick = input.touchAimActive ? input.touchAim : pad.aimActive ? pad.aim : null;
  if (stick && player) {
    if (pad.aimActive) input.pointerClient = null; // мышь не перебивает геймпад
    const target = touchAimAssist(player, stick.x, stick.y);
    // Миномёт бьёт в точку: без цели дальность задаёт отклонение стика.
    const weapon = weaponOf(player);
    const reach = weapon.lob ? weapon.range * Math.max(0.25, Math.min(1, Math.hypot(stick.x, stick.y))) : 100;
    aimX = target ? target.x : player.x + stick.x * reach;
    aimY = target ? target.y : player.y + stick.y * reach;
  } else if (pad.fire && player && !input.pointerClient) {
    // Огонь с геймпада без правого стика — по ближайшему врагу в сторону башни.
    const target = touchAimAssist(player, player.aimX, player.aimY);
    if (target) {
      aimX = target.x;
      aimY = target.y;
    }
  } else if (input.pointerClient && game.map) {
    const point = screenToWorld(input.pointerClient.x, input.pointerClient.y);
    aimX = point.x;
    groundY = point.y;
    // Вид с объёмом: снаряды нарисованы на высоте ствола — целимся так, чтобы они шли через курсор (миномёт бьёт в землю)
    aimY = point.y + (volumeOn() && player && !weaponOf(player).lob ? LIFT : 0);
  }
  const reload = input.reloadRequested || pad.reloadRequested;
  const module = input.moduleRequested || pad.moduleRequested;
  input.reloadRequested = false;
  input.moduleRequested = false;
  pad.reloadRequested = false;
  pad.moduleRequested = false;
  const order = input.orderRequested || pad.orderRequested || null;
  const orderPick = input.orderPickRequested || pad.orderPickRequested;
  // Точка приказа: курсор мыши; без мыши — «Держать» тут, остальное — вперёд по башне
  const orderPoint = !order || !player ? null
    : order === STRIKE_ORDER && input.strikePoint ? input.strikePoint // прицел пальцем от 💥
    : input.pointerClient && game.map && !stick && !pad.fire ? { x: aimX, y: groundY ?? aimY }
    : orderPointAhead(player, order);
  input.orderRequested = null;
  input.strikePoint = null;
  input.orderPickRequested = false;
  pad.orderRequested = null;
  pad.orderPickRequested = false;
  // Автоприцел (настройки, js/autoaim.js) — после приказов: их точка остаётся под курсором
  const wish = stick && player ? { x: player.x + stick.x * 100, y: player.y + stick.y * 100 }
    : groundY !== null ? { x: aimX, y: aimY, point: true } : null;
  const auto = autoAim(player, wish);
  if (auto) {
    aimX = auto.x;
    aimY = auto.y;
  }
  return { moveX, moveY, aimX, aimY, fire: input.mouseDown || input.touchAimActive || pad.fire, reload, module, order, orderPoint, orderPick };
}

// --- Подсказки об управлении (перевал «Рождества», render.js) ---
// Чем играют на этом экране: "keys" (клавиатура и мышь), "pad" (геймпад) или "touch" (экран телефона)
const coarseInput = window.matchMedia("(pointer: coarse)");
let lastDevice = null;
export function controlsDevice() {
  if (input.keys.size || input.mouseDown) lastDevice = "keys";
  else if (input.touchAimActive || Math.hypot(input.touchMove.x, input.touchMove.y) > 0.2) lastDevice = "touch";
  else if (pad.aimActive || pad.fire || Math.hypot(pad.move.x, pad.move.y) > 0.3) lastDevice = "pad";
  if (lastDevice) return lastDevice;
  if (pad.connected) return "pad";
  return coarseInput.matches ? "touch" : "keys";
}

export function orderPointAhead(actor, order) {
  if (order === "hold" || order === "follow" || order === "free") return { x: actor.x, y: actor.y };
  if (order === STRIKE_ORDER) return { x: actor.x + actor.aimX * STRIKE_REACH, y: actor.y + actor.aimY * STRIKE_REACH };
  return { x: actor.x + actor.aimX * ORDER_REACH, y: actor.y + actor.aimY * ORDER_REACH };
}

export function releaseAllInput() {
  input.keys.clear();
  input.mouseDown = false;
  resetTouchMove();
  resetTouchAim();
  releaseGamepad();
}

// --- Плавающие стики ---
function placePad(pad, zone, event) {
  const rect = zone.getBoundingClientRect();
  pad.style.left = (event.clientX - rect.left) + "px";
  pad.style.top = (event.clientY - rect.top) + "px";
  pad.classList.add("active");
}

function releasePad(pad, stick) {
  pad.style.left = "";
  pad.style.top = "";
  pad.classList.remove("active");
  stick.style.transform = "";
}

function stickVector(event, origin, pad) {
  const radius = pad.getBoundingClientRect().width * 0.34 || 40;
  const rawX = event.clientX - origin.x;
  const rawY = event.clientY - origin.y;
  const scale = Math.max(1, Math.hypot(rawX, rawY) / radius);
  return { x: rawX / scale, y: rawY / scale, radius };
}

function resetTouchMove() {
  movePointerId = null;
  moveOrigin = null;
  input.touchMove = { x: 0, y: 0 };
  releasePad(movePad, moveStick);
}

function resetTouchAim() {
  aimPointerId = null;
  aimOrigin = null;
  input.touchAim = { x: 0, y: 0 };
  input.touchAimActive = false;
  releasePad(aimPad, aimStick);
}

function bindStick(zone, pad, stick, onMove, onReset, getId, setStart) {
  zone.addEventListener("pointerdown", (event) => {
    if (getId() !== null) return;
    event.preventDefault();
    handlers.onFirstGesture();
    setStart(event);
    try {
      zone.setPointerCapture(event.pointerId);
    } catch (error) {
      // Указатель уже отпущен — захват не нужен.
    }
    placePad(pad, zone, event);
    onMove(event);
  });
  zone.addEventListener("pointermove", (event) => {
    if (event.pointerId === getId()) onMove(event);
  });
  const release = (event) => {
    if (event.pointerId === getId()) onReset();
  };
  zone.addEventListener("pointerup", release);
  zone.addEventListener("pointercancel", release);
}

export function bindInput(nextHandlers) {
  handlers = { ...handlers, ...nextHandlers };

  window.addEventListener("keydown", (event) => {
    const target = event.target;
    // На ползунке громкости стрелки двигают ползунок, но Esc и M работают как обычно.
    const slider = target instanceof HTMLInputElement && target.type === "range";
    if (!slider && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return;
    const key = event.key.toLowerCase();
    if (MOVE_KEYS[key]) {
      if (slider) return;
      event.preventDefault();
      input.keys.add(key);
    } else if (key === "r" || key === "к") {
      input.reloadRequested = true;
    } else if ((key === " " || key === "shift") && game.phase === "running") {
      // Модуль. В меню пробел по-прежнему нажимает кнопки.
      event.preventDefault();
      if (!event.repeat) input.moduleRequested = true;
    } else if (ORDER_KEYS[key] && game.phase === "running" && !(game.modeDef && game.modeDef.id === "range")) {
      if (!event.repeat) input.orderRequested = ORDER_KEYS[key];
    } else if (STRIKE_KEYS.has(key) && game.phase === "running" && game.mission && game.mission.strike) {
      if (!event.repeat) input.orderRequested = STRIKE_ORDER;
    } else if (PICK_KEYS.has(key) && game.phase === "running" && !(game.modeDef && game.modeDef.id === "range")) {
      if (!event.repeat) input.orderPickRequested = true;
    } else if (key === "m" || key === "ь") {
      handlers.onToggleSound();
    } else if ((key === "n" || key === "т") && !event.repeat) {
      handlers.onToggleMusic();
    } else if ((key === "f" || key === "а") && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
      handlers.onFullscreen();
    } else if (key === "escape" || key === "p" || key === "з") {
      handlers.onPause();
    }
  });
  window.addEventListener("keyup", (event) => input.keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", releaseAllInput);

  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || event.pointerType === "pen") input.pointerClient = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    handlers.onFirstGesture();
    input.pointerClient = { x: event.clientX, y: event.clientY };
    input.mouseDown = true;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // Указатель уже отпущен — захват не нужен.
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener("pointercancel", () => {
    input.mouseDown = false;
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  // Правая кнопка мыши — модуль, колёсико — перезарядка. mousedown приходит на каждую кнопку, даже если левая уже зажата
  // (у pointerdown второе нажатие при зажатой первой превращается в pointermove).
  canvas.addEventListener("mousedown", (event) => {
    if ((event.button !== 1 && event.button !== 2) || game.phase !== "running") return;
    event.preventDefault(); // колёсико не включает автопрокрутку страницы
    if (event.button === 2) input.moduleRequested = true;
    else input.reloadRequested = true; // колёсико — перезарядка (R тоже работает)
  });

  // Кнопка перезарядки поверх правой зоны: нажатие не должно ставить стик огня.
  touchReloadButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onFirstGesture();
    input.reloadRequested = true;
  });

  // 📣 — меню приказов: открыть/закрыть; в меню кнопка приказа отдаёт его и закрывает меню
  touchOrderButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onFirstGesture();
    touchOrderMenu.hidden = !touchOrderMenu.hidden;
  });
  touchOrderMenu.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const button = event.target.closest("[data-order]");
    if (!button) return;
    if (button.dataset.order === "pick") {
      input.orderPickRequested = true;
      return; // адресата можно листать, меню не закрываем
    }
    input.orderRequested = button.dataset.order;
    touchOrderMenu.hidden = true;
  });
  // Касание мимо меню приказов закрывает его (меню закрывает собой и саму 📣)
  document.addEventListener("pointerdown", (event) => {
    if (!touchOrderMenu.hidden && !touchOrderMenu.contains(event.target) && event.target !== touchOrderButton) touchOrderMenu.hidden = true;
  }, true);

  // 💥 — артудар (видна, только пока есть награда «Огневая поддержка»). Зажал и потянул палец на поле — прицел:
  // кольцо удара в точке под пальцем (чуть выше, чтобы палец его не закрывал), отпустил — удар туда.
  // Короткое касание без сдвига — удар впереди по башне, как раньше. Ушёл пальцем обратно на кнопку — отмена.
  let strikeDrag = null; // { pointerId, startX, startY, moved }
  const strikeFinger = (event) => screenToWorld(event.clientX, event.clientY - STRIKE_FINGER_LIFT);
  touchStrikeButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onFirstGesture();
    // Удар перезаряжается — сразу просим его: игра скажет, сколько ждать
    if (strikeLeft() > 0 || strikeDrag) {
      input.orderRequested = STRIKE_ORDER;
      return;
    }
    strikeDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
    try {
      touchStrikeButton.setPointerCapture(event.pointerId);
    } catch (error) {
      // Указатель уже отпущен — захват не нужен.
    }
  });
  touchStrikeButton.addEventListener("pointermove", (event) => {
    if (!strikeDrag || event.pointerId !== strikeDrag.pointerId) return;
    if (!strikeDrag.moved && Math.hypot(event.clientX - strikeDrag.startX, event.clientY - strikeDrag.startY) < STRIKE_DRAG_START) return;
    strikeDrag.moved = true;
    const rect = touchStrikeButton.getBoundingClientRect();
    const overButton = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    Object.assign(strikeAim, { active: !overButton }, strikeFinger(event));
  });
  const endStrikeDrag = (event, fire) => {
    if (!strikeDrag || event.pointerId !== strikeDrag.pointerId) return;
    if (fire && !strikeDrag.moved) input.orderRequested = STRIKE_ORDER;
    else if (fire && strikeAim.active) {
      input.orderRequested = STRIKE_ORDER;
      input.strikePoint = { x: strikeAim.x, y: strikeAim.y };
    }
    strikeDrag = null;
    strikeAim.active = false;
  };
  touchStrikeButton.addEventListener("pointerup", (event) => endStrikeDrag(event, true));
  touchStrikeButton.addEventListener("pointercancel", (event) => endStrikeDrag(event, false));

  touchModuleButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    handlers.onFirstGesture();
    input.moduleRequested = true;
  });

  bindStick(moveZone, movePad, moveStick, (event) => {
    const vector = stickVector(event, moveOrigin, movePad);
    input.touchMove = { x: vector.x / vector.radius, y: vector.y / vector.radius };
    moveStick.style.transform = "translate(" + vector.x + "px, " + vector.y + "px)";
  }, resetTouchMove, () => movePointerId, (event) => {
    movePointerId = event.pointerId;
    moveOrigin = { x: event.clientX, y: event.clientY };
  });

  bindStick(aimZone, aimPad, aimStick, (event) => {
    const vector = stickVector(event, aimOrigin, aimPad);
    input.touchAim = { x: vector.x / vector.radius, y: vector.y / vector.radius };
    input.touchAimActive = Math.hypot(input.touchAim.x, input.touchAim.y) > 0.25;
    aimStick.style.transform = "translate(" + vector.x + "px, " + vector.y + "px)";
  }, resetTouchAim, () => aimPointerId, (event) => {
    aimPointerId = event.pointerId;
    aimOrigin = { x: event.clientX, y: event.clientY };
  });
}
