// Список заметок: общий и внутри пространства.

import { h, refill, segmented, select } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { selectNotes } from '../../features/notes/query.js';
import { categoriesDialog } from '../components/dialogs.js';
import { emptyState, noteCard } from '../components/note-card.js';

const T = TEXTS.notes, PAGE = 100, MANAGE = 'manage';

/**
 * @param {object} ctx
 * @param {{spaceId?: string|null, head: Node}} options head — заголовок экрана
 */
export function notesScreen(ctx, { spaceId = null, head }) {
  const filter = { text: '', shelf: 'all', categoryId: null };
  let limit = PAGE;
  const cards = h('div', {}), categories = h('span', { class: 'grow' }), shelf = h('div', {}), viewButton = h('span', {});
  const search = h('input', { type: 'search', placeholder: T.search, 'aria-label': T.search, enterkeyhint: 'search', oninput: () => change({ text: search.value }) });
  const change = (patch) => { Object.assign(filter, patch); limit = PAGE; update(); };
  const pickCategory = (value) => { if (value !== MANAGE) { change({ categoryId: value || null }); return; } update(); categoriesDialog(ctx.library, ctx.attempt); };
  const setting = async (key, value) => { await ctx.setSetting(key, value); update(); };

  function update() {
    const { library, settings } = ctx, grid = settings.view !== 'list';
    if (filter.categoryId && !library.categories.has(filter.categoryId)) filter.categoryId = null;
    const names = [...library.categories.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map((row) => [row.id, row.name]);
    refill(shelf, segmented(T.shelf, Object.entries(T.shelves), filter.shelf, (value) => change({ shelf: value })));
    refill(categories, select(T.category, [['', T.anyCategory], ...names, [MANAGE, T.manageOption]], filter.categoryId ?? '', pickCategory, { 'data-key': 'category' }));
    refill(viewButton, h('button', { type: 'button', class: 'icon-button', dataset: { key: 'view' }, 'aria-label': grid ? T.view.list : T.view.grid, title: grid ? T.view.list : T.view.grid, onclick: () => setting('view', grid ? 'list' : 'grid') }, icon(grid ? 'list' : 'grid')));

    const found = selectNotes(library.notes.values(), { ...filter, spaceId, sort: settings.sort }, library);
    cards.className = grid ? 'cards' : 'cards as-list';
    const reset = () => { search.value = ''; change({ text: '', categoryId: null }); };
    refill(cards, found.slice(0, limit).map((note) => noteCard(note, ctx)),
      found.length > limit && h('button', { type: 'button', class: 'button more', dataset: { key: 'more' }, onclick: () => { limit += PAGE; update(); } }, T.more),
      !found.length && (filter.text.trim() || filter.categoryId
        ? emptyState(T.notFound, T.notFoundHint, h('button', { type: 'button', class: 'button', onclick: reset }, T.reset))
        : emptyState(T.empty[filter.shelf], T.emptyHint[filter.shelf])));
  }

  const el = h('div', { class: 'screen' }, head,
    h('div', { class: 'toolbar' },
      h('label', { class: 'search' }, icon('search'), search), shelf,
      h('div', { class: 'toolbar-row' }, categories,
        select(T.sort, Object.entries(T.sorts), ctx.settings.sort ?? 'updated', (value) => setting('sort', value), { class: 'grow' }), viewButton)),
    cards);
  return { el, update };
}
