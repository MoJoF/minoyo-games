// --- ГЕЙМПАД (Xbox / PlayStation / любой со «стандартной» раскладкой) ---
// В бою: левый стик и крестовина — ехать, правый стик — прицел, RT или RB — огонь, X или LB — перезарядка,
// A или LT — модуль, Start — пауза, Back — звук. В меню: стик и крестовина переводят фокус, A — нажать, B — назад.
// Опрашиваем каждый кадр: у Gamepad API нет событий нажатий, только «подключён / отключён».

const DEADZONE = 0.22;
const TRIGGER = 0.35;
const REPEAT_FIRST = 0.38;
const REPEAT_NEXT = 0.14;
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// Что прочитал опрос: readControls в input.js берёт отсюда.
export const pad = {
  connected: false,
  move: { x: 0, y: 0 },
  aim: { x: 0, y: 0 },
  aimActive: false,
  fire: false,
  reloadRequested: false,
  moduleRequested: false
};

let handlers = {
  inMenu: () => true,
  onPause() {},
  onBack() {},
  onToggleSound() {},
  onFirstGesture() {},
  onConnect() {},
  onAction() {}
};
let previous = [];
let navHeld = null;
let navTimer = 0;
let lastTime = 0;

function deadzone(x, y) {
  const length = Math.hypot(x, y);
  if (length < DEADZONE) return { x: 0, y: 0, length: 0 };
  // Плавно от края мёртвой зоны, а не скачком
  const scaled = Math.min(1, (length - DEADZONE) / (1 - DEADZONE));
  return { x: x / length * scaled, y: y / length * scaled, length: scaled };
}

function pressed(gamepad, index) {
  const button = gamepad.buttons[index];
  if (!button) return false;
  return index === B.RT || index === B.LT ? button.value > TRIGGER || button.pressed : button.pressed;
}

function activePad() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gamepad of list) if (gamepad && gamepad.connected && gamepad.mapping === "standard") return gamepad;
  for (const gamepad of list) if (gamepad && gamepad.connected) return gamepad;
  return null;
}

// --- Меню: фокус по направлению (ближайшая кнопка в ту сторону) ---
function focusables() {
  const overlay = document.getElementById("overlay");
  if (!overlay || overlay.hidden) return [];
  return [...overlay.querySelectorAll("button, select, input, [tabindex]:not([tabindex='-1'])")].filter((element) =>
    !element.disabled && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
}

function moveFocus(dx, dy) {
  const candidates = focusables();
  if (!candidates.length) return;
  const current = document.activeElement;
  if (!candidates.includes(current)) {
    const primary = document.getElementById("primaryButton");
    (candidates.includes(primary) ? primary : candidates[0]).focus();
    return;
  }
  const from = current.getBoundingClientRect();
  const fromX = from.left + from.width / 2;
  const fromY = from.top + from.height / 2;
  let best = null;
  let bestScore = Infinity;
  for (const element of candidates) {
    if (element === current) continue;
    const rect = element.getBoundingClientRect();
    const offsetX = rect.left + rect.width / 2 - fromX;
    const offsetY = rect.top + rect.height / 2 - fromY;
    const along = offsetX * dx + offsetY * dy;
    if (along < 6) continue;
    const across = Math.abs(offsetX * dy - offsetY * dx);
    const score = along + across * 2.2;
    if (score < bestScore) {
      best = element;
      bestScore = score;
    }
  }
  if (best) {
    best.focus();
    best.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

// Список: влево/вправо — соседний вариант (как в меню консольных игр).
function stepSelect(select, step) {
  const options = [...select.options].filter((option) => !option.disabled);
  if (!options.length) return;
  const index = options.findIndex((option) => option.value === select.value);
  const next = options[(index + step + options.length) % options.length];
  if (next.value === select.value) return;
  select.value = next.value;
  select.dispatchEvent(new Event("input", { bubbles: true }));
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

// Ползунок (громкость): влево/вправо — на шаг.
function stepRange(input, step) {
  const value = Math.max(Number(input.min), Math.min(Number(input.max), Number(input.value) + step * Number(input.step || 1)));
  if (String(value) === input.value) return;
  input.value = String(value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function navigate(dx, dy) {
  const current = document.activeElement;
  const focused = focusables().includes(current);
  if (dx && focused && current instanceof HTMLSelectElement) stepSelect(current, dx);
  else if (dx && focused && current instanceof HTMLInputElement && current.type === "range") stepRange(current, dx);
  else moveFocus(dx, dy);
}

function activate() {
  const current = document.activeElement;
  if (!focusables().includes(current)) {
    moveFocus(0, 1);
    return;
  }
  if (current instanceof HTMLSelectElement) stepSelect(current, 1);
  else if (current instanceof HTMLInputElement && current.type !== "button" && current.type !== "checkbox") current.focus();
  else current.click();
}

function menuDirection(gamepad) {
  const stick = deadzone(gamepad.axes[0] || 0, gamepad.axes[1] || 0);
  if (pressed(gamepad, B.UP) || stick.y < -0.6) return "up";
  if (pressed(gamepad, B.DOWN) || stick.y > 0.6) return "down";
  if (pressed(gamepad, B.LEFT) || stick.x < -0.6) return "left";
  if (pressed(gamepad, B.RIGHT) || stick.x > 0.6) return "right";
  return null;
}

const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function poll(time) {
  const dt = lastTime ? Math.min(0.1, (time - lastTime) / 1000) : 0;
  lastTime = time;
  const gamepad = activePad();
  if (!gamepad) {
    if (pad.connected) releasePad();
    pad.connected = false;
    previous = [];
    requestAnimationFrame(poll);
    return;
  }
  if (!pad.connected) {
    pad.connected = true;
    handlers.onConnect(gamepad);
  }
  const now = gamepad.buttons.map((_, index) => pressed(gamepad, index));
  const justPressed = (index) => now[index] && !previous[index];
  if (now.some(Boolean)) {
    handlers.onFirstGesture();
    document.body.classList.add("pad-nav");
  }

  if (justPressed(B.START)) handlers.onPause();
  if (justPressed(B.BACK)) handlers.onToggleSound();

  if (handlers.inMenu()) {
    releasePad();
    const direction = menuDirection(gamepad);
    if (direction !== navHeld) {
      navHeld = direction;
      navTimer = REPEAT_FIRST;
      if (direction) navigate(...DIRECTIONS[direction]);
    } else if (direction) {
      navTimer -= dt;
      if (navTimer <= 0) {
        navTimer = REPEAT_NEXT;
        navigate(...DIRECTIONS[direction]);
      }
    }
    if (justPressed(B.A)) activate();
    if (justPressed(B.B)) handlers.onBack();
  } else {
    navHeld = null;
    const left = deadzone(gamepad.axes[0] || 0, gamepad.axes[1] || 0);
    let moveX = left.x + (now[B.RIGHT] ? 1 : 0) - (now[B.LEFT] ? 1 : 0);
    let moveY = left.y + (now[B.DOWN] ? 1 : 0) - (now[B.UP] ? 1 : 0);
    const length = Math.hypot(moveX, moveY);
    if (length > 1) {
      moveX /= length;
      moveY /= length;
    }
    pad.move = { x: moveX, y: moveY };
    const right = deadzone(gamepad.axes[2] || 0, gamepad.axes[3] || 0);
    pad.aimActive = right.length > 0.15;
    if (pad.aimActive) pad.aim = { x: right.x, y: right.y };
    pad.fire = now[B.RT] || now[B.RB];
    if (justPressed(B.X) || justPressed(B.LB)) pad.reloadRequested = true;
    if (justPressed(B.A) || justPressed(B.LT)) pad.moduleRequested = true;
    if (justPressed(B.Y)) handlers.onAction("next");
    if (justPressed(B.B)) handlers.onAction("back");
  }
  previous = now;
  requestAnimationFrame(poll);
}

export function releasePad() {
  pad.move = { x: 0, y: 0 };
  pad.aimActive = false;
  pad.fire = false;
  pad.reloadRequested = false;
  pad.moduleRequested = false;
}

// Короткая вибрация (попадание по своему танку). Не все браузеры и геймпады умеют.
export function rumble(strength, duration = 120) {
  if (!pad.connected) return;
  const gamepad = activePad();
  const actuator = gamepad && gamepad.vibrationActuator;
  if (!actuator || !actuator.playEffect) return;
  actuator.playEffect("dual-rumble", {
    duration, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * 0.6)
  }).catch(() => {});
}

export function bindGamepad(nextHandlers) {
  handlers = { ...handlers, ...nextHandlers };
  if (!navigator.getGamepads) return;
  // Мышь или палец снова в деле — убираем рамку фокуса геймпада.
  window.addEventListener("pointerdown", () => document.body.classList.remove("pad-nav"));
  requestAnimationFrame(poll);
}
