// Панель с заголовком, которую можно свернуть. На телефоне панели спрятаны, их по одной выдвигают кнопками внизу.
import { t } from '../i18n.js';
import { el, icon, key } from './dom.js';

/**
 * @param {Session} session здесь помнится, какие панели свёрнуты
 * @param {string} id имя панели, оно же ключ заголовка panels.<id>
 * @param {...Node} content содержимое
 */
export function createPanel(session, id, ...content) {
  const body = el('div.panel-body', {}, ...content), button = el('button.panel-fold', { type: 'button' }, icon('minus'));
  const head = el('header.panel-head', {}, el('h2', { textContent: t(`panels.${id}`) }), button);
  const node = el(`section.panel.panel-${id}`, { 'aria-label': t(`panels.${id}`), 'data-panel': id }, head, body);
  const show = () => {
    const closed = session.get('closedPanels').includes(id);
    node.classList.toggle('closed', closed);
    button.title = t(closed ? 'panels.open' : 'panels.close');
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(!closed));
    button.firstChild.className = `icon icon-${closed ? 'plus' : 'minus'}`;
  };
  button.onclick = () => {
    const closed = session.get('closedPanels');
    session.set({ closedPanels: closed.includes(id) ? closed.filter((other) => other !== id) : [...closed, id] });
    show();
  };
  show();
  return { node, head, body };
}

/**
 * Кнопки, которые выдвигают панели на телефоне. На большом экране их прячет style.css.
 * @param {EventBus} bus шина
 * @param {Session} session здесь помнится, какая панель выдвинута
 * @param {Record<string, HTMLElement>} panels панели по именам
 * @param {Record<string, string>} icons значок для каждой
 */
export function createDock(bus, session, panels, icons) {
  const buttons = Object.keys(panels).map((id) => key(icons[id], t(`panels.${id}`), () => session.set({ sheet: session.get('sheet') === id ? '' : id })));
  const show = () => Object.values(panels).forEach((panel, index) => {
    const open = panel.dataset.panel === session.get('sheet');
    panel.classList.toggle('sheet', open);
    buttons[index].hidden = panel.hidden;               // панель «Тайлы» есть не у каждого рисунка
    buttons[index].setAttribute('aria-pressed', String(open));
  });
  bus.on('session:changed', ({ keys }) => { if (keys.includes('sheet')) show(); });
  for (const event of ['project:opened', 'project:changed']) bus.on(event, show);
  show();
  return buttons;
}
