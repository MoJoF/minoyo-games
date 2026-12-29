// Вкладки открытых рисунков. Пока рисунок один, это просто его имя.
import { t } from '../i18n.js';
import { el } from './dom.js';

export function createTabs({ bus, actions, workspace }) {
  const node = el('div', { id: 'tabs', role: 'tablist', 'aria-label': t('tabs.title') });
  const show = () => {
    const { projects, current } = workspace;
    node.classList.toggle('single', projects.length < 2);
    node.replaceChildren(...projects.map((project) => el(`div.tab${project === current ? '.chosen' : ''}`, {},
      el('button.tab-name', { type: 'button', role: 'tab', 'aria-selected': String(project === current), textContent: project.info.name, title: project.info.name, onclick: () => { if (project !== workspace.current) workspace.show(project); }, ondblclick: () => actions.run('rename') }),
      el('button.tab-close', { type: 'button', textContent: '×', 'aria-label': `${t('actions.closeTab')}: ${project.info.name}`, onclick: () => workspace.close(project) }))));
    node.querySelector('.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  bus.on('project:opened', show);
  bus.on('project:list', show);
  return node;
}
