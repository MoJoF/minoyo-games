// Сборка элементов страницы.
import { t } from '../i18n.js';

/**
 * Создаёт элемент.
 * @param {string} tag имя тега, можно с классами: 'div.panel.wide'
 * @param {object} props свойства элемента; aria-* и data-* становятся атрибутами, on* обработчиками
 * @param {...(Node | string | null)} children содержимое; null пропускается
 */
export function el(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.'), node = document.createElement(name);
  node.classList.add(...classes);
  for (const [key, value] of Object.entries(props)) {
    if (/^(aria|data)-|^(role|for|list)$/.test(key)) node.setAttribute(key, value); else node[key] = value;
  }
  node.append(...children.filter((child) => child !== null));
  return node;
}

/** Значок из icons.js. */
export const icon = (name) => el(`i.icon.icon-${name}`, { 'aria-hidden': 'true' });

/** Выпадающий список. options: пары [значение, надпись]. */
export const choice = (name, options, value) => el('select', { name }, ...options.map(([id, textContent]) => el('option', { value: id, textContent, selected: id === value })));

/** Сочетание клавиш для подсказки: на Mac с Cmd. */
export function showKey(key) {
  const mac = /Mac|iP(hone|ad|od)/.test(navigator.userAgent);
  return key.split(' ')[0].replace('Ctrl', mac ? '⌘' : 'Ctrl').replace('Equal', '+').replace('Minus', '−').replace('Space', '␣').replace('Backquote', '`');
}

/** Кнопка со значком. Название видно в подсказке и слышно в программе чтения с экрана. */
export function key(iconName, label, onclick, hint = '') {
  return el('button.key', { type: 'button', title: hint ? `${label} (${hint})` : label, 'aria-label': label, onclick }, icon(iconName));
}

/**
 * Кнопка действия из actions.js. Сама гаснет, когда действие недоступно, и горит, когда включено.
 * @returns {{node: HTMLElement, update: () => void}}
 */
export function actionKey(actions, id) {
  const action = actions.get(id), node = key(action.icon, t(`actions.${id}`), () => actions.run(id), action.key ? showKey(action.key) : '');
  const update = () => {
    node.disabled = action.ready?.() === false;
    if (action.on) node.setAttribute('aria-pressed', String(action.on()));
  };
  update();
  return { node, update };
}
