// Раздел AR до входа в камеру: раскладки и ответ, умеет ли устройство AR.

import { h, refill } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS, plural } from '../../texts.js';
import { arSupport } from '../../adapters/ar/support.js';
import { confirmDialog, groupDialog, toast } from '../components/dialogs.js';
import { emptyState } from '../components/note-card.js';

const T = TEXTS.ar;

export function arScreen(ctx) {
  const list = h('div', { class: 'layouts' }), support = h('p', { class: 'muted', role: 'status' }, T.checking);
  let ready = false, starting = false, session = null;
  arSupport().then((answer) => {
    support.textContent = T.support[answer]; ready = answer === 'yes';
    // Загружаем заранее: после нажатия времени нет, браузер пускает в AR только сразу
    if (ready) { session = import('../panels/ar-session.js'); session.catch((error) => console.error('Код AR не загрузился', error)); }
    update();
  });

  const edit = (record) => groupDialog({ title: record ? T.edit : T.create, placeholder: T.namePlaceholder, record, description: true, color: false, about: { label: T.points, placeholder: T.pointsPlaceholder, hint: T.pointsHint } });
  const open = async (layout) => {
    if (starting) return; starting = true;
    try { const { openArSession } = await session; await openArSession(ctx, layout); } catch (error) { console.error('AR не запустился', error); toast(T.errors[error.name] ?? T.errors.other); }
    starting = false;
  };
  const create = async () => {
    const data = await edit(null); if (!data) return;
    let layout = null; await ctx.attempt(async () => { layout = await ctx.library.saveLayout(data); });
    if (layout && ready) await open(layout);
  };
  const rename = async (layout) => { const data = await edit(layout); if (data) await ctx.attempt(() => ctx.library.saveLayout({ ...data, id: layout.id })); };
  const remove = async (layout) => { if (await confirmDialog({ title: T.removeTitle(layout.name), text: T.removeText, action: TEXTS.common.delete })) await ctx.attempt(() => ctx.library.removeLayout(layout.id)); };

  const card = (layout) => {
    const count = [...ctx.library.placements.values()].filter((row) => row.layoutId === layout.id).length;
    return h('article', { class: 'pane layout' },
      h('header', { class: 'screen-head' }, h('h2', { class: 'grow' }, layout.name),
        h('button', { type: 'button', class: 'icon-button', dataset: { key: `edit-${layout.id}` }, 'aria-label': `${TEXTS.common.edit}: ${layout.name}`, onclick: () => rename(layout) }, icon('edit')),
        h('button', { type: 'button', class: 'icon-button', 'aria-label': `${TEXTS.common.delete}: ${layout.name}`, onclick: () => remove(layout) }, icon('trash'))),
      h('p', { class: 'muted' }, `${T.placed}: ${plural(count, TEXTS.count.notes)}`), layout.description && h('p', {}, T.hints.where(layout.description)),
      ready && h('button', { type: 'button', class: 'button primary', dataset: { key: `open-${layout.id}` }, onclick: () => open(layout) }, icon('ar'), T.open));
  };
  const update = () => {
    const rows = [...ctx.library.layouts.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    refill(list, rows.length ? rows.map(card) : emptyState(T.empty, T.emptyHint));
  };
  return { el: h('div', { class: 'screen' }, h('h1', {}, T.title), h('p', { class: 'about' }, T.about), support, h('div', {}, h('button', { type: 'button', class: 'button', onclick: create }, icon('plus'), T.create)), list), update };
}
