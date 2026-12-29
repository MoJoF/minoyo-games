// Создание элементов без шаблонов из строк: текст пользователя никогда не становится разметкой.

/**
 * @param {string} tag
 * @param {object} [props] class, dataset, onclick и другие on…, vars (переменные CSS); остальное — атрибуты
 * @param {...(Node|string|null|false|Array)} children
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'vars') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value' || key === 'checked') el[key] = value;
    else el.setAttribute(key === 'class' ? 'class' : key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}

/** Заменяет содержимое и возвращает фокус элементу с тем же data-key. */
export function refill(container, ...nodes) {
  const key = container.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  container.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  if (key) container.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

/** Выпадающий список. @param {[string, string][]} options пары «значение, подпись» */
export function select(label, options, value, onchange, props = {}) {
  const el = h('select', { 'aria-label': label, ...props, onchange: () => onchange(el.value) }, options.map(([v, name]) => h('option', { value: v }, name)));
  el.value = value;
  return el;
}

/** Ряд взаимоисключающих кнопок. */
export function segmented(label, options, value, onchange) {
  const name = `seg-${crypto.randomUUID()}`;
  return h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label },
    options.map(([v, text]) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }), h('span', {}, text))));
}
