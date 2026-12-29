// Меню редактора: все действия с названиями и клавишами.
import { t } from '../i18n.js';
import { el, key, showKey } from './dom.js';

/**
 * Кнопка меню вместе со списком.
 * @param {Actions} actions действия
 * @param {string[][]} groups группы имён действий
 * @param {string} label название кнопки
 */
export function createMenu(actions, groups, label = t('actions.menu')) {
  const items = groups.flatMap((group) => group.map((id) => {
    const action = actions.get(id);
    const node = el('button.menu-item', { type: 'button', role: action.on ? 'menuitemcheckbox' : 'menuitem', onclick: () => { list.hidePopover(); actions.run(id); } },
      el('span', { textContent: t(`actions.${id}`) }), el('kbd', { textContent: action.key ? showKey(action.key) : '' }));
    return { node, action };
  }));
  const nodeOf = new Map(groups.flat().map((id, index) => [id, items[index].node]));
  const list = el('div.menu.panel', { popover: 'auto', role: 'menu', 'aria-label': label }, ...groups.map((group) => el('div.menu-group', {}, ...group.map((id) => nodeOf.get(id)))));
  const button = key('menu', label, () => {
    list.togglePopover();
    if (!list.matches(':popover-open')) return;
    // Встаёт под кнопкой, а если внизу не хватает места, то над ней. Всегда целиком на экране.
    const from = button.getBoundingClientRect(), box = list.getBoundingClientRect(), gap = 8;
    const below = from.bottom + gap + box.height <= innerHeight || from.top < innerHeight / 2;
    list.style.left = `${Math.max(gap, Math.min(from.left, innerWidth - box.width - gap))}px`;
    list.style.top = `${Math.max(gap, below ? from.bottom + gap : from.top - gap - box.height)}px`;
  });
  list.addEventListener('beforetoggle', () => { for (const { node, action } of items) {
    node.disabled = action.ready?.() === false;
    if (action.on) node.setAttribute('aria-checked', String(action.on()));
  } });
  return el('div.menu-place', {}, button, list);
}
