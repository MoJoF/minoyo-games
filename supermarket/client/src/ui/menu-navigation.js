// Выбор пунктов меню клавиатурой и геймпадом (этап 12а): меню паузы, настройки, компьютер.
// Стрелки / WASD / крестовина / стик двигают фокус, E / A (×) нажимает. Мышь и касание нажимают напрямую.
//   Вверх / вниз — ближайший пункт выше / ниже на экране, у края — по кругу.
//   Влево / вправо — у ползунка и числового поля меняют значение, у выпадающего списка и переключателя
//   с вариантами — вариант; иначе (и на краю ползунка и списка) — ближайший пункт сбоку.
//   Часть меню со своей прокруткой ([data-pane]) проходится сначала до конца, потом выбор уходит в соседнюю.
// Вкладки и кнопка закрытия (data-nav-skip) в выбор не входят: вкладки — LB / RB, закрыть — B / Esc
// (решение пользователя 2026-12-07). Фокус при открытии — сразу на первом пункте содержимого.
// Выпадающий список: E / A открывает свой список вариантов (системный список браузера геймпаду
// недоступен; пользователь 2026-12-07), вверх / вниз — вариант, E / A — выбрать, B / Esc / Q — закрыть.

/** Шаг ползунка при выборе влево / вправо. ВРЕМЕННО. */
export const RANGE_STEP = 10;

const FOCUSABLE = 'button, input:not([type="hidden"]), select';

/** Кто слушает перемещение выбора (звук интерфейса, этап 15а). */
let moveListener = () => {};

/** @param {() => void} listener  вызывается, когда выбор в меню или в списке вариантов сдвинулся */
export function onMenuMove(listener) {
  moveListener = listener;
}

/** Видимые и доступные пункты меню в порядке документа (без вкладок и кнопки закрытия). */
export function focusableItems(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => !el.disabled && !el.closest('[hidden]') && !el.closest('[data-nav-skip]') && el.getClientRects().length > 0,
  );
}

/** Ставит фокус на первый пункт, если фокус не на пункте этого меню. */
export function ensureFocus(root) {
  const items = focusableItems(root);
  if (items.length > 0 && !items.includes(root.ownerDocument.activeElement)) items[0].focus({ preventScroll: true });
}

/** Ставит фокус на пункт с номером index (после перерисовки панели: тот же пункт по порядку). */
export function focusItemAt(root, index) {
  const items = focusableItems(root);
  if (items.length === 0) return;
  const item = items[Math.min(Math.max(index, 0), items.length - 1)];
  item.focus({ preventScroll: true });
  item.scrollIntoView?.({ block: 'nearest' });
}

/** Номер пункта в фокусе; -1 — фокус не на пункте. */
export function focusedIndex(root) {
  return focusableItems(root).indexOf(root.ownerDocument.activeElement);
}

/** Насколько середина дальше края другого пункта, чтобы считаться «с той стороны», px. */
const SIDE = 1;

/** Пункт не виден: прокручен за край своей части меню. */
function scrolledAway(el) {
  const pane = el.closest('[data-pane]');
  if (!pane) return false;
  const area = pane.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return r.bottom <= area.top + SIDE || r.top >= area.bottom - SIDE || r.right <= area.left + SIDE || r.left >= area.right - SIDE;
}

/** Расстояние между отрезками a1–a2 и b1–b2; пересекаются — 0. */
const gap = (a1, a2, b1, b2) => Math.max(0, b1 - a2, a1 - b2);

/** Ближайший к from пункт в сторону dir по оси; null — в той стороне ничего нет. level — только в той же строке. */
function nearest(items, from, vertical, dir, level = false) {
  const a = from.getBoundingClientRect();
  let best = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === from) continue;
    const r = el.getBoundingClientRect();
    const ahead = vertical ? (r.top + r.bottom - a.top - a.bottom) / 2 : (r.left + r.right - a.left - a.right) / 2;
    if (ahead * dir <= SIDE) continue;
    const rows = gap(a.top + SIDE, a.bottom - SIDE, r.top + SIDE, r.bottom - SIDE);
    const cols = gap(a.left + SIDE, a.right - SIDE, r.left + SIDE, r.right - SIDE);
    // Соседи по строке — не «ниже» и не «выше», а по столбцу — не «сбоку».
    if ((vertical ? rows : cols) === 0) continue;
    if (level && rows > 0) continue;
    // Сначала ближайшая строка (или пункт той же строки), потом — кто ровнее стоит.
    const score = vertical ? rows + cols * 0.5 + Math.abs(r.left - a.left) * 0.01 : cols + rows * 4 + Math.abs(ahead) * 0.01;
    if (score < bestScore) {
      best = el;
      bestScore = score;
    }
  }
  return best;
}

/** Самый дальний пункт с противоположной стороны: выбор по кругу. */
function farEnd(items, dir) {
  const top = (el) => el.getBoundingClientRect().top;
  return items.reduce((best, el) => (best === null || (top(el) - top(best)) * dir < -SIDE ? el : best), null);
}

/** Прокрутить часть меню, где дальше в эту сторону нет пунктов, но есть текст. @returns {boolean} сдвинулась */
function scrollPane(pane, dir) {
  if (!pane) return false;
  const was = pane.scrollTop;
  pane.scrollTop += dir * pane.clientHeight * 0.4;
  return Math.abs(pane.scrollTop - was) > SIDE;
}

/**
 * Куда уйдёт выбор: сначала внутри своей строки и карточки, потом шире — в своём списке и во всём меню.
 * Так «вниз» из строки кнопок ведёт в список под ней, а не в соседнюю колонку.
 */
function moveFocus(root, from, nav) {
  const items = focusableItems(root);
  const vertical = nav.y !== 0;
  const dir = vertical ? nav.y : nav.x;
  const pane = from.closest('[data-pane]');
  const reachable = items.filter((el) => pane?.contains(el) || !scrolledAway(el));
  let next = null;
  // Вбок — сначала то, что стоит в той же строке, пусть и в соседней колонке.
  for (const level of vertical ? [false] : [true, false]) {
    for (let area = from.parentElement; area && !next; area = area === root ? null : area.parentElement) {
      next = nearest(reachable.filter((el) => area.contains(el)), from, vertical, dir, level);
      if (!next && vertical && area === pane && scrollPane(pane, dir)) return;
    }
  }
  if (!next && vertical) next = farEnd(pane ? items.filter((el) => pane.contains(el)) : reachable, dir);
  if (!next || next === from) return;
  moveListener();
  next.focus({ preventScroll: true });
  next.scrollIntoView?.({ block: 'nearest' });
}

function fire(el, ...types) {
  for (const type of types) el.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Меняет значение пункта влево / вправо. @returns {boolean} значение изменилось; нет — выбор идёт дальше */
function adjust(el, dir) {
  if (el.tagName === 'SELECT') {
    // Неактивные варианты (например, должность без слота) пропускаются.
    let index = el.selectedIndex + dir;
    while (index >= 0 && index < el.options.length && el.options[index].disabled) index += dir;
    if (index < 0 || index >= el.options.length) return false;
    el.selectedIndex = index;
    fire(el, 'input', 'change');
    return true;
  }
  if (el.type === 'range' || el.type === 'number') {
    const step = el.type === 'range' ? RANGE_STEP : Number(el.step) || 1;
    const min = el.min === '' ? -Infinity : Number(el.min);
    const max = el.max === '' ? Infinity : Number(el.max);
    const value = Math.min(max, Math.max(min, (Number(el.value) || 0) + dir * step));
    if (String(value) === el.value) return false;
    el.value = String(value);
    fire(el, 'input', 'change');
    return true;
  }
  if (el.dataset.cycle !== undefined) {
    el.dispatchEvent(new CustomEvent('menu-cycle', { detail: dir, bubbles: true }));
    return true;
  }
  return false;
}

// ---------- свой выпадающий список ----------

/** @type {{ select: HTMLSelectElement, box: HTMLElement, index: number } | null} */
let picker = null;
let outsideListener = null;

/** Открыт ли список вариантов. */
export function menuPickerOpen() {
  return picker !== null;
}

/** Закрывает список вариантов. @returns {boolean} был открыт */
export function closeMenuPicker() {
  if (!picker) return false;
  picker.box.remove();
  const { select } = picker;
  picker = null;
  if (select.isConnected) select.focus({ preventScroll: true });
  return true;
}

function nextEnabled(options, index, dir) {
  let i = index + dir;
  while (i >= 0 && i < options.length && options[i].disabled) i += dir;
  return i >= 0 && i < options.length ? i : index;
}

function highlightPicker() {
  [...picker.box.children].forEach((item, i) => item.classList.toggle('active', i === picker.index));
  picker.box.children[picker.index]?.scrollIntoView?.({ block: 'nearest' });
}

function choosePicker(index) {
  const { select } = picker;
  closeMenuPicker();
  if (index === select.selectedIndex || select.options[index]?.disabled) return;
  select.selectedIndex = index;
  fire(select, 'input', 'change');
}

/**
 * Открывает список вариантов под выпадающим списком (поверх меню, в его шрифте), не выходя за меню.
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} [bounds]  меню, в границах которого показывать список
 */
export function openMenuPicker(select, bounds = select.ownerDocument.body) {
  closeMenuPicker();
  const doc = select.ownerDocument;
  const box = doc.createElement('div');
  box.className = 'menu-picker';
  box.setAttribute('role', 'listbox');
  [...select.options].forEach((option, i) => {
    const item = doc.createElement('div');
    item.className = 'menu-picker-item';
    item.setAttribute('role', 'option');
    item.textContent = option.textContent;
    if (option.disabled) item.classList.add('disabled');
    // Мышь и касание тоже выбирают; pointerdown не забирает фокус у списка.
    item.addEventListener('pointerdown', (event) => event.preventDefault());
    item.addEventListener('click', () => {
      if (!option.disabled && picker) choosePicker(i);
    });
    box.append(item);
  });
  const rect = select.getBoundingClientRect();
  const style = doc.defaultView.getComputedStyle(select);
  Object.assign(box.style, { left: `${rect.left}px`, minWidth: `${rect.width}px`, fontSize: style.fontSize, fontFamily: style.fontFamily });
  doc.body.append(box);
  if (!outsideListener) {
    // Щелчок мимо списка закрывает его.
    outsideListener = (event) => {
      if (picker && !picker.box.contains(event.target)) closeMenuPicker();
    };
    doc.addEventListener('pointerdown', outsideListener, true);
  }
  // Не помещается снизу — открыть вверх; не помещается и вверх — прижать к нижнему краю меню.
  const area = bounds.getBoundingClientRect();
  box.style.maxHeight = `${area.height}px`;
  const height = box.getBoundingClientRect().height;
  let top = rect.bottom;
  if (top + height > area.bottom) top = rect.top - height >= area.top ? rect.top - height : Math.max(area.top, area.bottom - height);
  box.style.top = `${top}px`;
  picker = { select, box, index: Math.max(0, select.selectedIndex) };
  highlightPicker();
}

/** Ввод, пока список открыт: вверх / вниз — вариант, выбор — подтвердить. */
function pickerInput({ nav, select }) {
  // Список исчез (панель перерисовалась, вкладку сменили) — закрыть.
  if (!picker.select.isConnected || picker.select.getClientRects().length === 0) {
    closeMenuPicker();
    return;
  }
  const dir = nav.y || nav.x;
  if (dir !== 0) {
    const index = nextEnabled(picker.select.options, picker.index, dir);
    if (index !== picker.index) moveListener();
    picker.index = index;
    highlightPicker();
  }
  if (select) choosePicker(picker.index);
}

/**
 * Обрабатывает один шаг ввода меню.
 * @param {HTMLElement} root
 * @param {{ nav: {x:number,y:number}, select: boolean }} input
 */
export function handleMenuInput(root, { nav, select }) {
  if (picker) {
    pickerInput({ nav, select });
    return;
  }
  const active = root.ownerDocument.activeElement;
  const focused = focusableItems(root).includes(active) ? active : null;
  if (!focused && (nav.x !== 0 || nav.y !== 0 || select)) {
    // Фокуса нет (после перерисовки или щелчка мимо) — первый шаг только ставит его на первый пункт;
    // пунктов нет совсем (финансы, список клавиш) — прокрутка.
    if (focusableItems(root).length > 0) ensureFocus(root);
    else scrollPane([...root.querySelectorAll('[data-pane]')].find((el) => el.getClientRects().length > 0), nav.y);
    return;
  }
  if (nav.y !== 0) moveFocus(root, focused, { x: 0, y: nav.y });
  else if (nav.x !== 0 && !adjust(focused, nav.x)) moveFocus(root, focused, { x: nav.x, y: 0 });
  if (select) {
    // Кнопка и галочка нажимаются; выпадающий список открывается; у полей значение меняется влево / вправо.
    if (focused.tagName === 'BUTTON' || focused.type === 'checkbox') focused.click();
    else if (focused.tagName === 'SELECT') openMenuPicker(focused, root);
  }
}
