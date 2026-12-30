// Из чего собраны все меню: карточка с заголовком, плитка с числом, строка списка, полоса, кнопка.
// Вид — client/styles/menus.css.

import { escapeHtml } from './html.js';
import { icon } from './icons.js';

/** Карточка раздела. aside — справа от заголовка; content и aside — готовый HTML. */
export function section(title, iconName, content, { aside = '', className = '' } = {}) {
  return `<section class="ui-card ${className}">
    <header class="ui-card-head">${icon(iconName)}<h3>${escapeHtml(title)}</h3>${aside ? `<span class="ui-aside">${aside}</span>` : ''}</header>
    ${content}
  </section>`;
}

/** Плитка: подпись и крупное значение. tone — '', 'good', 'bad', 'gold'. */
export function stat(label, value, tone = '') {
  return `<div class="ui-stat"><span>${escapeHtml(label)}</span><b class="${tone}">${escapeHtml(value)}</b></div>`;
}

export const stats = (...tiles) => `<div class="ui-stats">${tiles.join('')}</div>`;

/** Полоса выполнения, 0…1. */
export function bar(share, tone = '') {
  const fill = Math.round(Math.max(0, Math.min(1, share || 0)) * 100);
  return `<span class="ui-bar ${tone}"><span style="width:${fill}%"></span></span>`;
}

/** Строка списка: картинка, название с пояснением, справа — цена и кнопки. Всё, кроме title и note, — HTML. */
export function row({ pic = '', title, note = '', aside = '', className = '' }) {
  return `<div class="ui-row ${className}">
    ${pic}
    <div class="ui-row-text"><span class="ui-row-title">${escapeHtml(title)}</span>${note ? `<span class="ui-dim">${note}</span>` : ''}</div>
    ${aside ? `<div class="ui-row-aside">${aside}</div>` : ''}
  </div>`;
}

/**
 * Кнопка. data — атрибуты data-*; kind — '', 'primary', 'danger', 'small'.
 */
export function button(text, data, { kind = '', iconName = '', disabled = false, label = '', id = '' } = {}) {
  const attrs = Object.entries(data).map(([key, value]) => ` data-${key}="${escapeHtml(value)}"`).join('');
  return `<button type="button"${id ? ` id="${id}"` : ''} class="ui-btn ${kind}"${attrs}${disabled ? ' disabled' : ''}${label ? ` aria-label="${escapeHtml(label)}"` : ''}>${iconName ? icon(iconName) : ''}${text ? `<span>${escapeHtml(text)}</span>` : ''}</button>`;
}

export const empty = (text) => `<p class="ui-empty">${escapeHtml(text)}</p>`;

/** Ответ на действие: удачно или почему нет. */
export const message = (text, good = false) => (text ? `<p class="ui-message${good ? ' good' : ''}" role="status">${escapeHtml(text)}</p>` : '');

/** Чем кнопка отличается от остальных: по этому она находится после перерисовки. */
const signature = (el) => JSON.stringify([el.tagName, el.id, { ...el.dataset }]);

/**
 * Перерисовать панель: прокрутка частей [data-pane] и выбранный пункт остаются.
 * @returns {boolean} выбранный пункт найден снова (или его и не было)
 */
export function render(root, html) {
  const scroll = new Map([...root.querySelectorAll('[data-pane]')].map((el) => [el.dataset.pane, el.scrollTop]));
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const wanted = active && active !== root ? signature(active) : null;
  root.innerHTML = html;
  for (const el of root.querySelectorAll('[data-pane]')) el.scrollTop = scroll.get(el.dataset.pane) ?? 0;
  if (!wanted) return true;
  const again = [...root.querySelectorAll('button, input, select')].find((el) => !el.disabled && signature(el) === wanted);
  again?.focus({ preventScroll: true });
  return Boolean(again);
}
