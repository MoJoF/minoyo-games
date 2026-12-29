// Окно «Мои рисунки»: что помнит этот браузер и что лежит на сервере.
import { currentLanguage, t } from '../i18n.js';
import { el } from './dom.js';

/** Кнопка, которая удаляет после второго нажатия: первое только предупреждает. */
function removeKey(remove) {
  const button = el('button.wide-key.quiet', { type: 'button', textContent: t('library.remove'), onclick: async () => {
    if (button.dataset.sure) { await remove(); return; }
    button.dataset.sure = 'yes';
    button.textContent = t('library.sure');
  } });
  return button;
}

/** @param {{workspace: Workspace, drafts: Drafts | null, cloud: Cloud, bus: EventBus, failed: (error: Error) => void}} parts failed показывает ошибку человеку */
export async function showLibrary({ workspace, drafts, cloud, bus, failed }) {
  const here = el('ul.library'), there = el('ul.library'), urls = [];
  const close = el('button.wide-key', { type: 'button', textContent: t('library.close'), onclick: () => dialog.close() });
  const dialog = el('dialog.panel.wide', { 'aria-label': t('actions.library') }, el('h2', { textContent: t('actions.library') }), here, el('p.hint', { textContent: t('library.hint') }),
    cloud.ready ? el('h2', { textContent: t('library.server') }) : null, cloud.ready ? there : null, el('div.dialog-keys', {}, close));
  const date = new Intl.DateTimeFormat(currentLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
  const show = (image, blob) => { urls.push(image.src = URL.createObjectURL(blob)); };

  async function open(work) {
    dialog.close();
    try {
      const answer = await work();
      if (answer !== 'opened') bus.emit('toast:show', { key: answer, bad: true });
    } catch (error) {
      failed(error);
    }
  }
  function card({ name, width, height }, time, onopen, side) {
    const image = el('img', { alt: '' });
    return { image, node: el('li', {}, el('button.library-open', { type: 'button', onclick: () => open(onopen) }, image, el('b', { textContent: name }), el('span', { textContent: `${width}×${height}, ${date.format(time)}` })), side) };
  }
  const opened = () => el('span.hint', { textContent: t('library.open') });

  async function fillHere() {
    const kept = await drafts?.list() ?? [];
    here.replaceChildren(...kept.map((draft) => {
      const busy = workspace.projects.some((project) => project.id === draft.id);
      const { image, node } = card(draft, draft.savedAt, () => workspace.openDraft(draft.id), busy ? opened() : removeKey(async () => { await drafts.remove(draft.id); await fillHere(); }));
      if (draft.thumbnail) show(image, draft.thumbnail);
      return node;
    }));
    if (!kept.length) here.append(el('li.hint', { textContent: t('library.empty') }));
  }
  async function fillThere() {
    if (!cloud.ready) return;
    try {
      const kept = await cloud.list(), images = [];
      there.replaceChildren(...kept.map((one) => {
        const busy = workspace.projects.some((project) => project.sync?.id === one.id);
        const { image, node } = card(one, one.updated_at, () => workspace.openRemote(one.id), busy ? opened() : removeKey(async () => { await cloud.remove(one.id).catch(failed); await fillThere(); }));
        images.push([one.id, image]);
        return node;
      }));
      if (!kept.length) there.append(el('li.hint', { textContent: t('library.serverEmpty') }));
      for (const [id, image] of images) if (dialog.open) show(image, await cloud.preview(id));     // по одной, чтобы не занимать сервер
    } catch (error) {
      if (error.name !== 'ServerError') console.error(error);
      if (!there.children.length) there.append(el('li.hint', { textContent: t('sync.offline') }));
    }
  }
  await fillHere();
  document.body.append(dialog);
  dialog.onclose = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    dialog.remove();
  };
  dialog.showModal();
  await fillThere();
}
