// Окно меню: шапка с названием и крестиком, слева — разделы по группам, справа — содержимое.
// Так устроены компьютер, настройки и достижения. Разделы и крестик в выбор стрелками не входят
// (решение пользователя 2026-12-07): разделы — LB / RB или Z / X, закрыть — B / Esc.

import { GAME_CONFIG } from '../core/config.js';
import { escapeHtml } from './html.js';
import { icon } from './icons.js';

/** Шапка; status — HTML справа от названия. */
export function windowHead(title, iconName, { status = '', close = 'data-key="close"', closeLabel = 'Назад' } = {}) {
  return `<header class="win-head">
    <span class="win-title">${icon(iconName)}<span>${escapeHtml(title)}</span></span>
    <span class="win-status">${status}</span>
    <button type="button" class="win-close" ${close} aria-label="${closeLabel}" data-nav-skip>X</button>
  </header>`;
}

/**
 * Список разделов.
 * @param {{ title: string, items: [id: string, name: string, icon: string][] }[]} groups
 * @param {string} active
 * @param {{ attr?: string, foot?: string, badges?: Record<string, string | number> }} [options]
 *   attr — имя атрибута с id раздела; badges — метка у раздела
 */
export function windowNav(groups, active, { attr = 'data-tab', foot = '', badges = {} } = {}) {
  return `<nav class="win-nav" role="tablist" data-nav-skip>
    ${groups.map((group) => `<div class="nav-group">
      ${group.title ? `<p class="nav-title">${escapeHtml(group.title)}</p>` : ''}
      ${group.items.map(([id, name, iconName]) => `<button type="button" class="nav-item${id === active ? ' active' : ''}" role="tab" aria-selected="${id === active}" ${attr}="${id}">${icon(iconName)}<span>${escapeHtml(name)}</span>${badges[id] ? `<i class="nav-badge">${escapeHtml(badges[id])}</i>` : ''}</button>`).join('')}
    </div>`).join('')}
    ${foot ? `<div class="nav-foot">${foot}</div>` : ''}
  </nav>`;
}

/** Все разделы подряд — для листания по кругу. */
export const navIds = (groups) => groups.flatMap((group) => group.items.map(([id]) => id));

/** Соседний раздел по кругу. */
export function nextId(ids, current, dir) {
  return ids[(ids.indexOf(current) + dir + ids.length) % ids.length];
}

/** Размер шрифта окон: 1em = 8 точек кадра 640×360, вписанного в холст (кадр бывает и больше). */
export function canvasFontSize(rect) {
  return Math.max(6, Math.min(rect.width / GAME_CONFIG.width, rect.height / GAME_CONFIG.height) * 8);
}

/** Окно повторяет положение холста. */
export function fitToCanvas(el, rect) {
  Object.assign(el.style, {
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    fontSize: `${canvasFontSize(rect)}px`,
  });
}
