// --- КЛАВИАТУРА НА ЭКРАНЕ ДЛЯ ГЕЙМПАДА: имя игрока и код комнаты без мышки и настоящей клавиатуры ---
// Открывается, когда на поле ввода нажали A на геймпаде (gamepad.js → main.js, onEditText).
// A — буква, X — стереть, Y — пробел, LB / RB — русские / английские, Start или B — готово.
// Текст сразу попадает в само поле (событие input), при закрытии поле получает change — как от обычной клавиатуры.
import { TEXT } from "./texts.js";
import { padLabel } from "./gamepad.js";
import { actionButton, el, icon } from "./menu-kit.js";

const DIGITS = "1234567890";
const LETTERS = [
  { id: "ru", rows: [DIGITS, "йцукенгшщзхъ", "фывапролджэё", "ячсмитьбю-_"] },
  { id: "en", rows: [DIGITS, "qwertyuiop", "asdfghjkl", "zxcvbnm-_"] }
];
// Код комнаты: только те знаки, что бывают в коде (сервер, hub.rs, ROOM_ALPHABET), — без похожих I, L, O, 0 и 1
const CODE = [{ id: "code", rows: ["23456789", "ABCDEFGH", "JKMNPQRS", "TUVWXYZ"] }];

let open = null; // { root, input, layouts, layout, upper, done }

export function keyboardOpen() {
  return Boolean(open);
}

export function openKeyboard(input, onDone = () => {}) {
  closeKeyboard();
  const code = input.classList.contains("net-code");
  open = {
    input, onDone, root: el("div", "pad-keyboard"), layouts: code ? CODE : LETTERS, layout: 0, upper: !input.value, code,
    title: input.getAttribute("aria-label") || (input.labels && input.labels[0] ? input.labels[0].textContent.trim() : "")
  };
  open.root.setAttribute("role", "dialog");
  open.root.setAttribute("aria-label", TEXT.keyboard.title);
  document.getElementById("overlay").append(open.root);
  render();
  // С середины клавиатуры до любой буквы ближе, чем с угла
  const first = open.root.querySelector('[data-key="key-а"]') || open.root.querySelector(".pad-key-letter");
  first.focus({ preventScroll: true });
}

// Поле могли перерисовать, пока печатали (меню обновилось) — ищем его заново
function field() {
  const { input } = open;
  return input.isConnected ? input : document.querySelector('#overlay [data-key="' + CSS.escape(input.dataset.key || "") + '"]') || input;
}

function setValue(value) {
  const input = field();
  const next = input.maxLength > 0 ? value.slice(0, input.maxLength) : value;
  if (next === input.value) return;
  input.value = next;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  open.upper = !next || next.endsWith(" ");
  // Код набран целиком — печатать больше нечего
  if (open.code && next.length === input.maxLength) closeKeyboard();
  else render();
}

export const typeSpace = () => open && !open.code && setValue(field().value.trimStart() ? field().value + " " : "");
export const eraseLetter = () => open && setValue(field().value.slice(0, -1));

// LB / RB: русские или английские буквы
export function switchLayout(step) {
  if (!open) return;
  open.layout = (open.layout + step + open.layouts.length) % open.layouts.length;
  render();
}

export function closeKeyboard() {
  if (!open) return false;
  const input = field();
  const { root, onDone } = open;
  open = null;
  root.remove();
  const key = input.dataset.key;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  onDone(key);
  return true;
}

function render() {
  const { root, layouts, layout, upper, code } = open;
  const active = document.activeElement;
  const key = active && root.contains(active) ? active.dataset.key : null;
  const place = [...root.querySelectorAll(".pad-key-letter")].indexOf(active);
  const letter = (char) => {
    const text = upper ? char.toUpperCase() : char;
    return actionButton("pad-key-letter", "key-" + char, () => setValue(field().value + text), text);
  };
  const service = code ? [] : [
    actionButton("pad-key-wide" + (upper ? " active" : ""), "key-shift", () => {
      open.upper = !open.upper;
      render();
    }, "⇧"),
    actionButton("pad-key-wide", "key-layout", () => switchLayout(1), TEXT.keyboard[layouts[(layout + 1) % layouts.length].id]),
    actionButton("pad-key-wide space", "key-space", typeSpace, TEXT.keyboard.space)
  ];
  const hint = (name, text) => el("span", "menu-hint", el("kbd", "pad-key pad-key-" + name.toLowerCase(), padLabel(name)), text);
  root.replaceChildren(
    el("div", "pad-keyboard-field", el("small", "", open.title), el("strong", "", field().value || " ")),
    ...layouts[layout].rows.map((row) => el("div", "pad-keyboard-row", ...[...row].map(letter))),
    el("div", "pad-keyboard-row", ...service,
      actionButton("pad-key-wide", "key-erase", eraseLetter, "⌫ " + TEXT.keyboard.erase),
      actionButton("pad-key-wide done", "key-done", closeKeyboard, icon("check"), TEXT.keyboard.done)),
    el("div", "menu-hints", hint("X", TEXT.keyboard.erase), ...(code ? [] : [hint("Y", TEXT.keyboard.space), hint("RB", TEXT.keyboard.letters)]), hint("START", TEXT.keyboard.done))
  );
  if (!key) return;
  // Сменили буквы — та же клавиша по месту
  const letters = [...root.querySelectorAll(".pad-key-letter")];
  const next = root.querySelector('[data-key="' + CSS.escape(key) + '"]') || letters[Math.min(Math.max(0, place), letters.length - 1)];
  next.focus({ preventScroll: true });
}
