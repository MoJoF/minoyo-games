// --- ДЕТАЛИ МЕНЮ: иконки, плитки, карточки выбора, переключатели ---
// Меню собрано из одних и тех же деталей (css/menu.css). Что выбрано, хранят обычные <select> (#menuForm в index.html):
// деталь показывает варианты списка и меняет его через событие change — остальной код меню знает только списки.
// data-key у кнопок — чтобы после перерисовки фокус (геймпад, клавиатура) остался на том же месте (keepFocus).

// Рисунки 24 × 24, обводкой текущего цвета
const ICONS = {
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  campaign: "M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5zM9 4v13M15 6.5v13",
  versus: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v6M12 16v6M2 12h6M16 12h6",
  friends: "M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c.6-4 3.2-6 6.5-6s5.9 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.4c1.7.9 2.7 2.8 3 5.6",
  gallery: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3.5 18 9 13l3.5 3 3-2.5 5 4.5M9.5 8.5h.01",
  card: "M7 3h7.5L18 6.5V21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 6.5v3M12 6.5v3M9 16h5",
  settings: "M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  // Режимы свободного боя
  ffa: "M4 4l11 11M20 4 9 15M6 14l4 4M18 14l-4 4M4.5 19.5 8 16M19.5 19.5 16 16",
  tdm: "M3.5 5H10v7.5c0 2.5-1.6 4-3.2 5-1.7-1-3.3-2.5-3.3-5zM14 5h6.5v7.5c0 2.5-1.6 4-3.3 5-1.6-1-3.2-2.5-3.2-5z",
  ctf: "M6 21V4M6 5c4-2 7 2 12 0v9c-5 2-8-2-12 0",
  koth: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  flags4: "M4 10.5V3l6 2.2-6 2.3M14 10.5V3l6 2.2-6 2.3M4 21v-7.5l6 2.2L4 18M14 21v-7.5l6 2.2-6 2.3",
  fortress: "M4 20.5V6h3v3h3V6h4v3h3V6h3v14.5zM10 20.5V16a2 2 0 0 1 4 0v4.5",
  // Плитки
  map: "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  rules: "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l3 2M9 2h6",
  tank: "M5.5 14h13a2.5 2.5 0 0 1 0 5h-13a2.5 2.5 0 0 1 0-5zM6 14l1-4h7l1.5 4M14 11.5h7.5",
  net: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18",
  key: "M8 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 11l8.5-8.5M16 6l3 3",
  gamepad: "M7.5 7h9c3 0 5.5 3 5.5 7 0 2.5-1 4-2.5 4-2 0-2.5-3-4.5-3H9c-2 0-2.5 3-4.5 3C3 18 2 16.5 2 14c0-4 2.5-7 5.5-7zM8 9.5v3M6.5 11h3M15.5 11.5h.01M17.8 10h.01",
  medal: "M12 11a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM8.8 11.2 5 3h4l3 6 3-6h4l-3.8 8.2",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20.5c.8-4 4-5.5 8-5.5s7.2 1.5 8 5.5",
  sound: "M4 10v4h3l5 4V6l-5 4zM15.5 9a4 4 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11",
  screen: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4",
  keys: "M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8 14h8",
  book: "M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6zM12 6v14.5",
  lock: "M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3",
  check: "M5 13l4.5 4.5L19 7",
  plus: "M12 5v14M5 12h14",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1",
  exit: "M14 4h5v16h-5M4 12h11M11 8l4 4-4 4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z",
  // Миры кампании
  forest: "M12 2.5 17 9h-2.5l4.5 7H5l4.5-7H7zM12 16v5.5",
  desert: "M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2 19c4-5.5 7-5.5 10-2.5s6 3 10-1.5",
  winter: "M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5",
  factory: "M3 20.5V10l6 4v-4l6 4V3.5h5v17zM7.5 17h2M13 17h2",
  xmas: "M4.5 11h15v9.5h-15zM3 7h18v4H3zM12 7v13.5M12 7c-1-4-6-4.5-5.5-2C6.8 7 9 7 12 7zM12 7c1-4 6-4.5 5.5-2C17.2 7 15 7 12 7z",
  glitch: "M4 6h9M16 6h4M4 10.5h4M11 10.5h9M4 15h7M14 15h6M4 19.5h3M10 19.5h7",
  wastes: "M2 17c4-6 7-6 10-2 3 4 6 2 10-3M2 21h20M17 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"
};

export function icon(name, className = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon" + (className ? " " + className : ""));
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name] || "");
  svg.append(path);
  return svg;
}

// Иконки элементам разметки с data-icon — первым ребёнком
export function placeIcons(root) {
  for (const element of root.querySelectorAll("[data-icon]")) element.prepend(icon(element.dataset.icon));
}

export function el(tag, className = "", ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children.filter((child) => child !== null && child !== undefined && child !== ""));
  return element;
}

export function actionButton(className, key, onClick, ...children) {
  const element = el("button", className, ...children);
  element.type = "button";
  if (key) element.dataset.key = key;
  if (onClick) element.addEventListener("click", onClick);
  return element;
}

// Перерисовать, не потеряв фокус и место ввода: ищем элемент с тем же data-key
export function keepFocus(root, render) {
  const active = document.activeElement;
  const key = active && root.contains(active) ? active.dataset.key : null;
  const caret = key && active instanceof HTMLInputElement && active.type === "text" ? [active.selectionStart, active.selectionEnd] : null;
  render();
  if (!key || document.activeElement === active && root.contains(active)) return;
  const next = root.querySelector('[data-key="' + CSS.escape(key) + '"]');
  if (!next || next.disabled) return;
  next.focus({ preventScroll: true });
  if (caret && next.setSelectionRange) next.setSelectionRange(...caret);
}

function choose(select, value) {
  if (select.value === value) return;
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

// Ряд кнопок: выбран один вариант. options — [[значение, подпись, иконка?]]
export function segments(key, options, value, onPick, { disabled = false, label = "" } = {}) {
  const row = el("div", "segmented");
  row.setAttribute("role", "radiogroup");
  if (label) row.setAttribute("aria-label", label);
  for (const [option, text, glyph] of options) {
    const active = String(option) === String(value);
    const item = actionButton("segment" + (active ? " active" : ""), key + "-" + option, () => !active && onPick(String(option)), glyph ? icon(glyph) : null, text);
    item.setAttribute("role", "radio");
    item.setAttribute("aria-checked", String(active));
    item.disabled = disabled;
    row.append(item);
  }
  return row;
}

export function selectSegments(select, glyphs = {}, short = (text) => text) {
  return segments(select.id, [...select.options].map((option) => [option.value, short(option.textContent), glyphs[option.value]]), select.value,
    (value) => choose(select, value), { disabled: select.disabled, label: select.getAttribute("aria-label") || "" });
}

// Ползунок по вариантам — когда их много («1 бот» … «19 ботов»). Подпись меняется на ходу, выбор — когда отпустили.
export function slider(key, options, value, onPick, { disabled = false, label = "" } = {}) {
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = String(options.length - 1);
  input.step = "1";
  input.value = String(Math.max(0, options.findIndex(([option]) => String(option) === String(value))));
  input.dataset.key = key;
  input.disabled = disabled;
  input.setAttribute("aria-label", label);
  const output = el("output");
  const show = () => {
    output.textContent = options[Number(input.value)][1];
    input.setAttribute("aria-valuetext", output.textContent);
    input.style.setProperty("--fill", (options.length > 1 ? Number(input.value) / (options.length - 1) * 100 : 100) + "%");
  };
  show();
  input.addEventListener("input", show);
  input.addEventListener("change", () => onPick(String(options[Number(input.value)][0])));
  return el("div", "slider-row", input, output);
}

export function selectSlider(select) {
  return slider(select.id, [...select.options].map((option) => [option.value, option.textContent]), select.value,
    (value) => choose(select, value), { disabled: select.disabled, label: select.getAttribute("aria-label") || "" });
}

// Строка «подпись — элемент» на экране правил
export function field(label, control, hint = "") {
  return el("div", "field", el("span", "field-label", label), control, hint ? el("small", "field-hint", hint) : null);
}

// Плитка «что выбрано»: нажал — открылся экран с выбором. onClick нет — просто надпись (гость в комнате).
export function tile(key, glyph, label, value, onClick, extra = null) {
  const text = el("span", "tile-text", el("small", "", label), el("strong", "", value));
  const parts = [typeof glyph === "string" ? icon(glyph, "tile-icon") : glyph, text, extra];
  if (!onClick) return el("div", "tile still", ...parts);
  return actionButton("tile", key, onClick, ...parts, icon("next", "tile-arrow"));
}

// Большая карточка выбора: иконка, название, пояснение
export function choiceCard(key, glyph, title, note, onClick, className = "") {
  return actionButton("choice-card" + (className ? " " + className : ""), key, onClick,
    el("span", "choice-icon", typeof glyph === "string" ? icon(glyph) : glyph), el("strong", "", title), note ? el("small", "", note) : null);
}

export function selectCards(select, glyphOf, noteOf = () => "") {
  return [...select.options].map((option) => {
    const active = option.value === select.value;
    const card = choiceCard(select.id + "-" + option.value, glyphOf(option.value), option.textContent, noteOf(option.value), () => choose(select, option.value), active ? "selected" : "");
    card.setAttribute("aria-pressed", String(active));
    card.disabled = select.disabled || option.disabled;
    return card;
  });
}

// Миры — вкладками: [{ index, id, title, locked, dlc }]
export function worldTabs(worlds, current, onPick, tag) {
  return worlds.map((world) => {
    const active = world.index === current;
    const tab = actionButton("world-tab" + (active ? " active" : "") + (world.locked ? " locked" : ""), "world-" + world.id, () => onPick(world.index),
      icon(world.locked ? "lock" : world.id), el("span", "", world.title), world.dlc ? el("em", "", tag) : null);
    tab.dataset.world = world.id;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(active));
    return tab;
  });
}
