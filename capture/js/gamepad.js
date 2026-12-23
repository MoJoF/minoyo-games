// --- ГЕЙМПАД (Xbox / PlayStation / любой со «стандартной» раскладкой) ---
// В бою: левый стик и крестовина — ехать, правый стик — прицел, RT или RB — огонь, X или LB — перезарядка,
// A или LT — модуль, Y + крестовина или B — приказ ботам, Y + A — артудар (награда доп. задания), нажать Y — кому приказ, Start — пауза, Back — звук.
// В меню мышка не нужна: стик и крестовина переводят фокус, A — нажать, B — назад, Start — главная кнопка окна,
// LB / RB — вкладки (миры, части танка, соседний арт), LT / RT — разделы (страницы меню или соседние вложенные экраны),
// X и Y — кнопки окна с data-pad-key («Мой танк», «История»), правый стик — прокрутка, A на поле ввода — клавиатура
// на экране (js/pad-keyboard.js). Держать Back — выйти к выбору игр (внутри консоли этим занимается сама консоль, /index.html).
// Несколько геймпадов: свободный ведёт первого игрока, занятый (js/couch.js) — танк игрока у того же экрана.
// Опрашиваем каждый кадр: у Gamepad API нет событий нажатий, только «подключён / отключён».

import { TEXT } from "./texts.js";

const DEADZONE = 0.22;
const TRIGGER = 0.35;
const REPEAT_FIRST = 0.38;
const REPEAT_NEXT = 0.14;
const EXIT_HOLD = 0.9; // сколько секунд держать Back, чтобы выйти к выбору игр
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// Что прочитал опрос: readControls в input.js берёт отсюда.
export const pad = {
  connected: false,
  move: { x: 0, y: 0 },
  aim: { x: 0, y: 0 },
  aimActive: false,
  fire: false,
  reloadRequested: false,
  moduleRequested: false,
  orderRequested: null,
  orderPickRequested: false
};

let handlers = {
  inMenu: () => true,
  onPause() {},
  onBack() {},
  onToggleSound() {},
  onFirstGesture() {},
  onConnect() {},
  onAction() {},
  onPadA: () => false, // меню: A на геймпаде; true — нажатие забрали (новый игрок взял геймпад)
  onMenuStep: () => false, // меню: направление (dx, dy); true — забрали (просмотр арта листает сам)
  onShoulder() {}, // меню: LB (-1) / RB (+1)
  onSection() {}, // меню: LT (-1) / RT (+1)
  onMenuStart() {}, // меню: Start — главная кнопка окна
  onMenuKey() {}, // меню: "X" или "Y"
  onEditText() {}, // меню: A на поле ввода
  canFocus: () => true, // false — поверх меню открыт арт, фокус под ним не трогаем
  onExit() {}, // Back держали EXIT_HOLD секунд
  onPadKind() {}, // сменился вид геймпада (Xbox / PlayStation) — перерисовать подсказки
};
let previous = []; // кнопки прошлого кадра по номеру геймпада
let navHeld = null;
let navTimer = 0;
let focusTimer = 0;
const backHeld = new Map(); // номер геймпада → сколько секунд держат Back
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

// Несколько геймпадов: каждый, который взял себе игрок у того же экрана (js/couch.js), ведёт свой танк;
// остальные — первого игрока (pad выше). В меню фокус водит любой геймпад.
let padOwned = () => false; // couch.js: занят ли геймпад с этим номером
const padStates = new Map(); // номер геймпада → то же, что pad, для игрока у экрана
let lastPressedPad = null;
let menuPad = null; // каким геймпадом последний раз водили фокус по меню

export function setPadOwnership(isOwned) {
  padOwned = isOwned;
}

function emptyState() {
  return { connected: true, move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, aimActive: false, fire: false, reloadRequested: false, moduleRequested: false };
}

// Пульт геймпада игрока у экрана (null — геймпада нет).
export function padState(index) {
  if (index === null || index === undefined) return null;
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  if (!list[index] || !list[index].connected) return null;
  return padStates.get(index) || null;
}

// --- Вид геймпада: подписи кнопок как на нём (Xbox: A B X Y, RT; PlayStation: ✕ ○ □ △, R2) ---
const LABELS = {
  xbox: { A: "A", B: "B", X: "X", Y: "Y", LB: "LB", RB: "RB", LT: "LT", RT: "RT", START: "Start", BACK: "Back" },
  ps: { A: "✕", B: "○", X: "□", Y: "△", LB: "L1", RB: "R1", LT: "L2", RT: "R2", START: "Options", BACK: "Share" }
};
let currentKind = "xbox";
const lastInput = new Map(); // номер геймпада → когда последний раз трогали (для проверки в меню)

export function padKind(gamepad) {
  const id = String((gamepad && gamepad.id) || "").toLowerCase();
  if (/045e|xbox|xinput/.test(id)) return "xbox"; // «Xbox Wireless Controller» — тоже «wireless controller», но не PlayStation
  if (/054c|playstation|dualsense|dualshock|wireless controller|ps[345]/.test(id)) return "ps";
  return "xbox";
}

export function padKindName(gamepad) {
  return padKind(gamepad) === "ps" ? "PlayStation" : /xbox|xinput|045e/i.test(String((gamepad && gamepad.id) || "")) ? "Xbox" : TEXT.gamepad["padKindName.1"];
}

// Подпись кнопки для подсказок — по геймпаду, которого касались последним.
export function padLabel(button) {
  return (LABELS[currentKind] || LABELS.xbox)[button] || button;
}

// Подпись кнопки на геймпаде данного вида (панель приказов показывает и Xbox, и PlayStation, если подключены оба)
export function padLabelFor(kind, button) {
  return (LABELS[kind] || LABELS.xbox)[button] || button;
}

// Виды подключённых геймпадов по порядку: сначала Xbox (и любой другой), потом PlayStation
export function connectedPadKinds() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  const kinds = new Set([...list].filter((gamepad) => gamepad && gamepad.connected).map(padKind));
  return ["xbox", "ps"].filter((kind) => kinds.has(kind));
}

export function padInfo(index) {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  const gamepad = list[index];
  if (!gamepad || !gamepad.connected) return null;
  return { index, kind: padKindName(gamepad), standard: gamepad.mapping === "standard", lastInput: lastInput.get(index) || 0 };
}

// Какой геймпад последним нажал A (кнопка «Игрок с геймпадом» берёт именно его).
export function lastPadPress() {
  return lastPressedPad;
}

// Этим геймпадом водят по меню (couch.js: его A — нажатие кнопки, а не «я новый игрок»)
export function isMenuPad(index) {
  return menuPad === index;
}

export function connectedPads() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  return [...list].filter((gamepad) => gamepad && gamepad.connected).map((gamepad) => gamepad.index);
}

function allPads() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  const pads = [...list].filter((gamepad) => gamepad && gamepad.connected);
  // Сначала со стандартной раскладкой — первый игрок по умолчанию на нём.
  return pads.sort((a, b) => (b.mapping === "standard") - (a.mapping === "standard") || a.index - b.index);
}

function activePad() {
  return allPads().find((gamepad) => !padOwned(gamepad.index)) || null;
}

// --- Меню: фокус по направлению (ближайшая кнопка в ту сторону) ---
function focusables() {
  const overlay = document.getElementById("overlay");
  if (!overlay || overlay.hidden) return [];
  const root = overlay.querySelector(".pad-keyboard") || overlay; // открыта клавиатура — ходим только по ней
  return [...root.querySelectorAll("button, select, input, summary, [tabindex]:not([tabindex='-1'])")].filter((element) =>
    !element.disabled && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
}

// Фокуса в окне нет: выбранная миссия (или другой отмеченный элемент), иначе вверх — главная кнопка, иначе — первый сверху
function startFocus(candidates, dy) {
  const selected = candidates.find((element) => element.classList.contains("selected")) || candidates.find((element) => element.getAttribute("aria-selected") === "true");
  if (selected) return selected;
  const primary = document.getElementById("primaryButton");
  if (dy < 0 && candidates.includes(primary)) return primary;
  return candidates.find((element) => !element.classList.contains("back-button")) || candidates[0];
}

function focusOn(element) {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// Ближайший элемент в сторону (dx, dy) — по краям, а не по центрам: широкая кнопка «Готово» под двумя колонками
// ползунков ведёт вверх к ближнему ползунку, а не через них к полю имени. Сбоку, но в той же полосе — без штрафа.
function moveFocus(dx, dy) {
  const candidates = focusables();
  if (!candidates.length) return;
  const current = document.activeElement;
  if (!candidates.includes(current)) {
    focusOn(startFocus(candidates, dy));
    return;
  }
  const from = current.getBoundingClientRect();
  const fromCenter = dx ? from.top + from.height / 2 : from.left + from.width / 2;
  let best = null;
  let bestScore = Infinity;
  for (const element of candidates) {
    if (element === current || current.contains(element)) continue;
    const rect = element.getBoundingClientRect();
    // Сколько ехать в нужную сторону: от нашего края до ближнего края соседа
    const along = dx > 0 ? rect.left - from.right : dx < 0 ? from.left - rect.right : dy > 0 ? rect.top - from.bottom : from.top - rect.bottom;
    // Сосед должен быть дальше по направлению (небольшое перекрытие рамок прощаем)
    const centerAlong = dx ? (rect.left + rect.width / 2 - (from.left + from.width / 2)) * dx : (rect.top + rect.height / 2 - (from.top + from.height / 2)) * dy;
    if (along < -8 || centerAlong < 6) continue;
    // Насколько в стороне: 0, если полосы пересекаются, иначе зазор между ними
    const [low, high] = dx ? [rect.top, rect.bottom] : [rect.left, rect.right];
    const [fromLow, fromHigh] = dx ? [from.top, from.bottom] : [from.left, from.right];
    const across = Math.max(0, low - fromHigh, fromLow - high);
    const center = Math.abs((low + high) / 2 - fromCenter);
    const score = Math.max(0, along) + across * 3 + center * 0.05;
    if (score < bestScore) {
      best = element;
      bestScore = score;
    }
  }
  if (best) focusOn(best);
}

// Список (геймпад игрока у экрана): A — следующий вариант. Влево/вправо — дальше по кнопкам, а то из списка не выйти.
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
  if (handlers.onMenuStep(dx, dy)) return;
  const current = document.activeElement;
  const focused = focusables().includes(current);
  if (dx && focused && current instanceof HTMLInputElement && current.type === "range") stepRange(current, dx);
  else moveFocus(dx, dy);
}

function activate() {
  const current = document.activeElement;
  if (!focusables().includes(current)) {
    moveFocus(0, 1);
    return;
  }
  if (current instanceof HTMLSelectElement) stepSelect(current, 1);
  else if (current instanceof HTMLInputElement && (current.type === "text" || current.type === "search")) handlers.onEditText(current);
  else current.click();
}

// Правый стик в меню — прокрутка окна (длинная история миссии, список миссий, галерея)
function scrollMenu(gamepad, dt) {
  const stick = deadzone(gamepad.axes[2] || 0, gamepad.axes[3] || 0);
  if (!stick.y) return;
  const current = document.activeElement;
  let box = current && current.closest ? current.closest(".dialog-body") : null;
  if (!box) box = document.querySelector(".overlay:not([hidden]) .dialog-body");
  if (box) box.scrollTop += stick.y * 900 * dt;
}

// Фокус пропал (окно перерисовали, кнопка исчезла) — ставим его сами: на геймпаде рамку видно всегда
function restoreFocus(dt) {
  focusTimer -= dt;
  if (focusTimer > 0 || !document.body.classList.contains("pad-nav") || !handlers.canFocus()) return;
  focusTimer = 0.2;
  const current = document.activeElement;
  if (current && current !== document.body && current.getClientRects().length && !current.disabled) return;
  const candidates = focusables();
  if (candidates.length) focusOn(startFocus(candidates, 0));
}

// Back: коротко — звук, держать — выйти к выбору игр
function readBack(gamepad, held, dt) {
  const time = backHeld.get(gamepad.index);
  if (held) {
    if (time === undefined) backHeld.set(gamepad.index, 0);
    else if (time < EXIT_HOLD && time + dt >= EXIT_HOLD) handlers.onExit();
    backHeld.set(gamepad.index, (time || 0) + dt);
  } else if (time !== undefined) {
    backHeld.delete(gamepad.index);
    if (time < 0.5) handlers.onToggleSound();
  }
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

// Стики и кнопки боя одного геймпада → пульт (pad или состояние игрока у экрана).
// Приказы ботам: держишь Y — крестовина отдаёт приказ (↑ атака, ← держать, → разведка, ↓ за мной), B — «действуй сам»;
// отпустил Y, ничего не нажав, — следующий адресат приказов.
// Y + A — артудар (если есть награда «Огневая поддержка»; иначе нажатие просто тратится)
const PAD_ORDERS = [[B.UP, "attack"], [B.LEFT, "hold"], [B.RIGHT, "scout"], [B.DOWN, "follow"], [B.B, "free"], [B.A, "strike"]];

function readOrders(now, justPressed, target) {
  if (now[B.Y]) {
    if (justPressed(B.Y)) target.orderUsed = false;
    target.orderHeld = true;
    for (const [button, order] of PAD_ORDERS) {
      if (!justPressed(button)) continue;
      target.orderRequested = order;
      target.orderUsed = true;
    }
    return true;
  }
  if (target.orderHeld && !target.orderUsed) target.orderPickRequested = true;
  target.orderHeld = false;
  return false;
}

function readBattle(gamepad, now, justPressed, target) {
  const left = deadzone(gamepad.axes[0] || 0, gamepad.axes[1] || 0);
  // С зажатой Y крестовина и B — приказы, а не езда и прыжок
  const ordering = readOrders(now, justPressed, target);
  const dpad = (button) => !ordering && now[button];
  let moveX = left.x + (dpad(B.RIGHT) ? 1 : 0) - (dpad(B.LEFT) ? 1 : 0);
  let moveY = left.y + (dpad(B.DOWN) ? 1 : 0) - (dpad(B.UP) ? 1 : 0);
  const length = Math.hypot(moveX, moveY);
  if (length > 1) {
    moveX /= length;
    moveY /= length;
  }
  target.move = { x: moveX, y: moveY };
  const right = deadzone(gamepad.axes[2] || 0, gamepad.axes[3] || 0);
  target.aimActive = right.length > 0.15;
  if (target.aimActive) target.aim = { x: right.x, y: right.y };
  target.fire = now[B.RT] || now[B.RB];
  if (justPressed(B.X) || justPressed(B.LB)) target.reloadRequested = true;
  if ((justPressed(B.A) && !ordering) || justPressed(B.LT)) target.moduleRequested = true; // Y + A — артудар, не модуль
  target.jump = Boolean(now[B.B]) && !ordering; // прыжок в виде сбоку (DLC «Сбой»): B / ○ — как «вверх»
}

function poll(time) {
  const dt = lastTime ? Math.min(0.1, (time - lastTime) / 1000) : 0;
  lastTime = time;
  const pads = allPads();
  // Подсказки «LB / RB» у вкладок и под окном меню — только пока геймпад подключён (menu.css)
  if (document.body.classList.contains("pad-connected") !== pads.length > 0) document.body.classList.toggle("pad-connected", pads.length > 0);
  const main = pads.find((gamepad) => !padOwned(gamepad.index)) || null;
  if (!pads.length) {
    if (pad.connected) releasePad();
    pad.connected = false;
    previous = [];
    padStates.clear();
    requestAnimationFrame(poll);
    return;
  }
  if (!pad.connected && main) {
    handlers.onConnect(main);
    if (padKind(main) !== currentKind) {
      currentKind = padKind(main);
      handlers.onPadKind(currentKind);
    }
  }
  pad.connected = Boolean(main);
  const inMenu = handlers.inMenu();
  let direction = null;
  let anyMain = false;
  for (const gamepad of pads) {
    const before = previous[gamepad.index] || [];
    const now = gamepad.buttons.map((_, index) => pressed(gamepad, index));
    const justPressed = (index) => now[index] && !before[index];
    previous[gamepad.index] = now;
    const sticks = (gamepad.axes || []).slice(0, 4).some((value) => Math.abs(value) > 0.4);
    if (now.some(Boolean) || sticks) lastInput.set(gamepad.index, performance.now());
    if (sticks && inMenu) document.body.classList.add("pad-nav");
    if (now.some(Boolean)) {
      handlers.onFirstGesture();
      document.body.classList.add("pad-nav");
      const kind = padKind(gamepad);
      if (kind !== currentKind) {
        currentKind = kind;
        handlers.onPadKind(kind);
      }
    }
    if (justPressed(B.START)) {
      if (inMenu) handlers.onMenuStart();
      else handlers.onPause();
    }
    readBack(gamepad, now[B.BACK], dt);
    if (inMenu) {
      const step = menuDirection(gamepad);
      if (step) menuPad = gamepad.index;
      direction = direction || step;
      if (justPressed(B.A)) {
        lastPressedPad = gamepad.index;
        // Ждём геймпад нового игрока: свободный геймпад, нажавший A, становится его.
        if (!(handlers.onPadA && handlers.onPadA(gamepad.index))) activate();
      }
      if (justPressed(B.B)) handlers.onBack();
      if (justPressed(B.LB)) handlers.onShoulder(-1);
      if (justPressed(B.RB)) handlers.onShoulder(1);
      if (justPressed(B.LT)) handlers.onSection(-1);
      if (justPressed(B.RT)) handlers.onSection(1);
      if (justPressed(B.X)) handlers.onMenuKey("X");
      if (justPressed(B.Y)) handlers.onMenuKey("Y");
      scrollMenu(gamepad, dt);
      continue;
    }
    if (padOwned(gamepad.index)) {
      const state = padStates.get(gamepad.index) || emptyState();
      padStates.set(gamepad.index, state);
      readBattle(gamepad, now, justPressed, state);
      continue;
    }
    // Первый игрок: первый свободный геймпад.
    if (anyMain) continue;
    anyMain = true;
    readBattle(gamepad, now, justPressed, pad);
    if (justPressed(B.Y)) handlers.onAction("next");
    if (justPressed(B.B)) handlers.onAction("back");
  }
  if (inMenu) {
    releasePad();
    restoreFocus(dt);
    for (const state of padStates.values()) releaseState(state);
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
  } else {
    navHeld = null;
    if (!anyMain) releaseState(pad); // только первого игрока: геймпады своих у экрана не трогаем
  }
  requestAnimationFrame(poll);
}

function releaseState(state) {
  state.move = { x: 0, y: 0 };
  state.aimActive = false;
  state.fire = false;
  state.reloadRequested = false;
  state.moduleRequested = false;
  state.orderRequested = null;
  state.orderPickRequested = false;
  state.orderHeld = false;
}

export function releasePad() {
  releaseState(pad);
  for (const state of padStates.values()) releaseState(state);
}

// Короткая вибрация (попадание по своему танку). Не все браузеры и геймпады умеют.
// padIndex — геймпад игрока у экрана; без него — геймпад первого игрока.
export function rumble(strength, duration = 120, padIndex = null) {
  if (padIndex === null && !pad.connected) return;
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  const gamepad = padIndex === null ? activePad() : list[padIndex];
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
