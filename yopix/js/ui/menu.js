// Меню редактора: все действия с названиями и клавишами.
import { t } from '../i18n.js';
import { el, key, showKey } from './dom.js';

/**
 * Кнопка меню вместе со списком.
 * @param {Actions} actions действия
 * @param {string[][]} groups группы имён действий
 */
export function createMenu(actions, groups) {
  const items = groups.flatMap((group) => group.map((id) => {
    const action = actions.get(id);
    const node = el('button.menu-item', { type: 'button', role: 'menuitem', onclick: () => { list.hidePopover(); actions.run(id); } },
      el('span', { textContent: t(`actions.${id}`) }), el('kbd', { textContent: action.key ? showKey(action.key) : '' }));
    return { node, action };
  }));
  const nodeOf = new Map(groups.flat().map((id, index) => [id, items[index].node]));
  const list = el('div.menu.panel', { popover: 'auto', role: 'menu', 'aria-label': t('actions.menu') }, ...groups.map((group) => el('div.menu-group', {}, ...group.map((id) => nodeOf.get(id)))));
  const button = key('menu', t('actions.menu'), () => list.togglePopover());
  list.addEventListener('beforetoggle', () => { for (const { node, action } of items) node.disabled = action.ready?.() === false; });
  return el('div.menu-place', {}, button, list);
}
