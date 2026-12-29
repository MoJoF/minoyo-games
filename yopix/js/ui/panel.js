// Панель с заголовком, которую можно свернуть. На телефоне видна только одна, её выбирают кнопками внизу.
import { t } from '../i18n.js';
import { el, icon } from './dom.js';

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
