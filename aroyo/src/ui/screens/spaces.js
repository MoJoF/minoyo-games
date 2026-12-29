import { h, refill } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS, plural } from '../../texts.js';
import { rankSpaces } from '../../features/notes/query.js';
import { confirmDialog, groupDialog } from '../components/dialogs.js';
import { emptyState } from '../components/note-card.js';
import { notesScreen } from './notes.js';

const T = TEXTS.spaces;

export function spaceCard({ space, count }) {
  return h('a', { class: 'space', href: `#/space/${space.id}`, vars: { '--c': space.color }, dataset: { key: `space-${space.id}` } },
    h('span', { class: 'space-stack', 'aria-hidden': 'true', dataset: { depth: Math.min(3, count) } }, h('i'), h('i'), h('i')),
    h('span', { class: 'grow' }, h('strong', {}, space.name), space.description && h('span', { class: 'space-about' }, space.description), h('span', { class: 'muted' }, plural(count, TEXTS.count.notes))));
}

async function editSpace(ctx, record) {
  const data = await groupDialog({ title: record ? T.edit : T.create, placeholder: T.namePlaceholder, record, description: true });
  if (data) await ctx.attempt(() => ctx.library.saveGroup('spaces', { ...data, id: record?.id }));
}

export function spacesScreen(ctx) {
  const list = h('div', { class: 'space-list' });
  const create = () => h('button', { type: 'button', class: 'button', onclick: () => editSpace(ctx, null) }, icon('plus'), T.add);
  const update = () => {
    const rows = rankSpaces(ctx.library.spaces.values(), ctx.library.notes.values());
    refill(list, rows.length ? rows.map(spaceCard) : emptyState(T.empty, T.emptyHint));
  };
  return { el: h('div', { class: 'screen' }, h('header', { class: 'screen-head' }, h('h1', { class: 'grow' }, T.title), create()), list), update };
}

/** Одно пространство: его заметки и действия с ним. */
export function spaceScreen(ctx, spaceId) {
  const head = h('div', {});
  const remove = async (space) => {
    if (!await confirmDialog({ title: T.removeTitle(space.name), text: T.removeText, action: TEXTS.common.delete })) return;
    await ctx.attempt(() => ctx.library.removeGroup('spaces', space.id));
  };
  const inner = notesScreen(ctx, { spaceId, head });
  const update = () => {
    const space = ctx.library.spaces.get(spaceId);
    if (!space) { location.replace('#/spaces'); return; }   // удалили здесь или в другой вкладке
    refill(head, h('a', { class: 'back', href: '#/spaces' }, icon('back'), T.back),
      h('header', { class: 'screen-head' }, h('span', { class: 'dot big', vars: { '--c': space.color } }), h('h1', { class: 'grow' }, space.name),
        h('button', { type: 'button', class: 'icon-button', dataset: { key: 'edit' }, 'aria-label': TEXTS.common.edit, title: TEXTS.common.edit, onclick: () => editSpace(ctx, space) }, icon('edit')),
        h('button', { type: 'button', class: 'icon-button', 'aria-label': TEXTS.common.delete, title: TEXTS.common.delete, onclick: () => remove(space) }, icon('trash'))),
      space.description && h('p', { class: 'about' }, space.description));
    inner.update();
  };
  return { el: inner.el, update };
}
