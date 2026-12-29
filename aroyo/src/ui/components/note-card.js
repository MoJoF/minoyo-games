import { h } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { caption, progress } from '../../features/notes/query.js';
import { safeUrl } from '../../data/schema.js';

const T = TEXTS.card, SHOWN_ITEMS = 5;

function preview(note, text, thumbs) {
  if (note.type === 'checklist') {
    const items = [...note.items].filter((item) => item.text).slice(0, SHOWN_ITEMS);
    return items.length > 0 && h('ul', { class: 'card-items' }, items.map((item) => h('li', { class: item.done && 'done' }, item.text)));
  }
  if (note.type === 'image' && note.attachmentId) {
    const img = h('img', { class: 'card-image', alt: '', decoding: 'async' });
    thumbs.show(img, note.attachmentId);
    return [img, text && h('p', { class: 'card-text' }, text.slice(0, 200))];
  }
  if (note.type === 'link') {
    const url = safeUrl(note.url);
    return [note.url && h('p', { class: 'card-url' }, url ? new URL(url).hostname.replace(/^www\./, '') : note.url), text && h('p', { class: 'card-text' }, text.slice(0, 200))];
  }
  return text && h('p', { class: 'card-text' }, text.slice(0, 400));
}

/**
 * Карточка заметки.
 * @param {object} note
 * @param {{library: object, thumbs: object, openNote: Function, toggleFavorite: Function}} ctx
 */
export function noteCard(note, ctx) {
  const space = ctx.library.spaces.get(note.spaceId), category = ctx.library.categories.get(note.categoryId);
  const label = caption(note), title = label.title || T.untitled;
  const done = note.type === 'checklist' && note.items.length > 0 && progress(note.items);
  const tags = [done && T.progress(done.done, done.total), space?.name, category?.name].filter(Boolean);
  return h('article', { class: 'card', vars: { '--c': note.color } },
    h('button', { class: 'card-open', type: 'button', dataset: { key: `open-${note.id}` }, onclick: () => ctx.openNote(note.id) },
      h('span', { class: 'card-title' }, icon(note.type), h('span', { class: !label.title && 'untitled' }, title)),
      preview(note, label.rest, ctx.thumbs),
      tags.length > 0 && h('span', { class: 'card-tags' }, tags.map((tag) => h('span', {}, tag)))),
    h('button', { class: 'card-star', type: 'button', dataset: { key: `star-${note.id}` }, 'aria-pressed': String(note.isFavorite), 'aria-label': `${note.isFavorite ? T.unfavorite : T.favorite}: ${title}`, onclick: () => ctx.toggleFavorite(note.id) }, icon('star')));
}

export function emptyState(title, hint, ...actions) {
  return h('div', { class: 'empty' }, h('p', { class: 'empty-title' }, title), h('p', {}, hint), actions);
}
