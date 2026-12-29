// Окно «Мои рисунки»: всё, что помнит этот браузер.
import { currentLanguage, t } from '../i18n.js';
import { el } from './dom.js';

export async function showLibrary({ workspace, drafts, bus }) {
  const list = el('ul.library'), urls = [];
  const dialog = el('dialog.panel.wide', { 'aria-label': t('actions.library') }, el('h2', { textContent: t('actions.library') }), list,
    el('p.hint', { textContent: t('library.hint') }), el('div.dialog-keys', {}, el('button.wide-key', { type: 'button', textContent: t('library.close'), onclick: () => dialog.close() })));
  const date = new Intl.DateTimeFormat(currentLanguage(), { dateStyle: 'medium', timeStyle: 'short' });

  async function open(draft) {
    dialog.close();
    try {
      const answer = await workspace.openDraft(draft.id);
      if (answer !== 'opened') bus.emit('toast:show', { key: answer, bad: true });
    } catch (error) {
      bus.emit('toast:show', { code: error.code, text: error.message, bad: true });
    }
  }
  /** Удаляет после второго нажатия: первое только предупреждает. */
  function removeKey(draft) {
    const button = el('button.wide-key.quiet', { type: 'button', textContent: t('library.remove'), onclick: async () => {
      if (!button.dataset.sure) {
        button.dataset.sure = 'yes';
        button.textContent = t('library.sure');
        return;
      }
      await drafts.remove(draft.id);
      await fill();
    } });
    return button;
  }
  async function fill() {
    const kept = await drafts.list();
    list.replaceChildren(...kept.map((draft) => {
      const url = draft.thumbnail ? URL.createObjectURL(draft.thumbnail) : '';
      if (url) urls.push(url);
      const busy = workspace.projects.some((project) => project.id === draft.id);
      return el('li', {}, el('button.library-open', { type: 'button', onclick: () => open(draft) }, el('img', { src: url, alt: '' }), el('b', { textContent: draft.name }),
        el('span', { textContent: `${draft.width}×${draft.height}, ${date.format(draft.savedAt)}` })), busy ? el('span.hint', { textContent: t('library.open') }) : removeKey(draft));
    }));
    if (!kept.length) list.append(el('li.hint', { textContent: t('library.empty') }));
  }
  await fill();
  document.body.append(dialog);
  dialog.onclose = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    dialog.remove();
  };
  dialog.showModal();
}
