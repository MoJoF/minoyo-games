import { h, refill } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { NOTE_TYPES } from '../../data/schema.js';
import { needsExport } from '../../features/backup/rules.js';
import { rankSpaces, selectNotes } from '../../features/notes/query.js';
import { emptyState, noteCard } from '../components/note-card.js';
import { spaceCard } from './spaces.js';

const T = TEXTS.home, FAVORITES = 4, RECENT = 6, SPACES = 3, SNOOZE = 7 * 24 * 3_600_000;

export function homeScreen(ctx) {
  const body = h('div', { class: 'sections' });
  const section = (title, link, linkText, cards, kind) => cards.length > 0 && h('section', {},
    h('header', { class: 'section-head' }, h('h2', {}, title), h('a', { href: link, dataset: { key: link + title } }, linkText)), h('div', { class: kind }, cards));
  const reminder = () => h('aside', { class: 'reminder' }, h('p', {}, TEXTS.backup.remind),
    h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'button', onclick: async () => { await ctx.setSetting('snoozedUntil', Date.now() + SNOOZE); update(); } }, TEXTS.backup.remindLater),
      h('a', { class: 'button primary', href: '#/settings' }, TEXTS.backup.remindGo)));
  const update = () => {
    const notes = [...ctx.library.notes.values()], favorites = selectNotes(notes, { shelf: 'favorites' }).slice(0, FAVORITES), shown = new Set(favorites.map((note) => note.id));
    const recent = selectNotes(notes).filter((note) => !shown.has(note.id)).slice(0, RECENT);
    const spaces = rankSpaces(ctx.library.spaces.values(), notes).slice(0, SPACES);
    refill(body,
      needsExport({ notes, lastExportAt: ctx.settings.lastExportAt, snoozedUntil: ctx.settings.snoozedUntil, now: Date.now() }) && reminder(),
      section(T.favorites, '#/notes', T.allNotes, favorites.map((note) => noteCard(note, ctx)), 'cards'),
      section(T.recent, '#/notes', T.allNotes, recent.map((note) => noteCard(note, ctx)), 'cards'),
      section(T.spaces, '#/spaces', T.allSpaces, spaces.map((row) => spaceCard(row)), 'space-list'),
      !notes.length && emptyState(T.empty, T.emptyHint));
  };
  const el = h('div', { class: 'screen' }, h('h1', {}, TEXTS.app),
    h('div', { class: 'quick', role: 'group', 'aria-label': T.create }, NOTE_TYPES.map((type) => h('button', { type: 'button', onclick: () => ctx.createNote(type) }, icon(type), h('span', {}, TEXTS.types[type])))), body);
  return { el, update };
}
