// Запуск: открывает базу, собирает части вместе, переключает экраны.

import { openDatabase } from './data/db.js';
import { createNotesRepository } from './data/repositories/notes.js';
import { createGroupsRepository } from './data/repositories/groups.js';
import { createArchiveRepository } from './data/repositories/archive.js';
import { createLayoutsRepository } from './data/repositories/layouts.js';
import { createSettingsRepository } from './data/repositories/settings.js';
import { NOTE_TYPES } from './data/schema.js';
import { Backup } from './features/backup/backup.js';
import { Library } from './features/library.js';
import { TEXTS } from './texts.js';
import { h, refill } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { toast } from './ui/components/dialogs.js';
import { Thumbs } from './ui/components/thumbs.js';
import { createInstaller } from './core/installer.js';
import { EditorPanel } from './ui/panels/editor.js';
import { arScreen } from './ui/screens/ar.js';
import { homeScreen } from './ui/screens/home.js';
import { notesScreen } from './ui/screens/notes.js';
import { settingsScreen } from './ui/screens/settings.js';
import { spaceScreen, spacesScreen } from './ui/screens/spaces.js';

const view = document.getElementById('view'), nav = document.getElementById('nav');
const installer = createInstaller(window);   // до первого await: браузер предлагает установку один раз

function fatal(title, hint) {
  nav.hidden = true;
  view.replaceChildren(h('div', { class: 'empty', role: 'alert' }, h('p', { class: 'empty-title' }, title), h('p', {}, hint), h('button', { type: 'button', class: 'button primary', onclick: () => location.reload() }, TEXTS.errors.reload)));
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
}

function start(db, saved) {
  const settingsRepo = createSettingsRepository(db), channel = 'BroadcastChannel' in window ? new BroadcastChannel('ar-notepad') : null;
  const library = new Library({
    notes: createNotesRepository(db),
    spaces: createGroupsRepository(db, { store: 'spaces', noteField: 'spaceId', description: true }),
    categories: createGroupsRepository(db, { store: 'categories', noteField: 'categoryId' }),
    layouts: createLayoutsRepository(db),
  }, { channel });
  const thumbs = new Thumbs(library), backup = new Backup({ archive: createArchiveRepository(db), library });

  /** Выполняет действие и сообщает об ошибке. @returns {Promise<boolean>} */
  const attempt = async (action) => {
    try { await action(); return true; } catch (error) {
      console.error(error); toast(error.name === 'QuotaExceededError' ? TEXTS.errors.full : TEXTS.errors.action);
      return false;
    }
  };

  // Кнопка «Назад» закрывает редактор: пока он открыт, в истории лежит лишняя запись
  const editor = new EditorPanel({ library, attempt, onClosed: (noteId) => { if (history.state?.editor) history.back(); ctx.ar?.editorClosed(noteId); } });
  const openEditor = async (note, options) => {
    let opened = false; await attempt(async () => { opened = await editor.open(note, options); });
    if (opened && !history.state?.editor && !ctx.ar) history.pushState({ editor: true }, '');
  };
  addEventListener('popstate', async () => {
    if (editor.noteId && !history.state?.editor && !await editor.close()) history.pushState({ editor: true }, '');
  });

  const route = () => { const [, name = 'home', id = null] = location.hash.split('/'); return { name, id }; };
  const ctx = {
    library, thumbs, attempt, backup, settings: saved, installer,
    /** Идущая AR-сессия или null. Пока она есть, история не трогается: «Назад» там завершает AR. */
    ar: null,
    setSetting: (key, value) => { ctx.settings = { ...ctx.settings, [key]: value }; if (key === 'theme') applyTheme(value); return attempt(() => settingsRepo.set(key, value)); },
    /** Настройки могли прийти из загруженной копии. */
    refreshSettings: async () => { ctx.settings = await settingsRepo.all(); applyTheme(ctx.settings.theme); show(); },
    closeEditor: () => editor.close(),
    openNote: (id) => { if (editor.noteId !== id) return openEditor(library.notes.get(id)); },
    createNote: (type) => { const { name, id } = route(); return openEditor(library.draftNote(type, { spaceId: name === 'space' ? id : null }), { isNew: true }); },
    toggleFavorite: (id) => {
      if (editor.noteId === id) return editor.toggleFavorite();   // иначе открытый редактор затёр бы отметку
      const note = library.notes.get(id); return attempt(() => library.saveNote({ ...note, isFavorite: !note.isFavorite }));
    },
  };

  const SCREENS = {
    home: () => homeScreen(ctx), spaces: () => spacesScreen(ctx), space: (id) => spaceScreen(ctx, id), ar: () => arScreen(ctx), settings: () => settingsScreen(ctx),
    notes: () => notesScreen(ctx, { head: h('h1', {}, TEXTS.nav.notes) }),
  };
  let screen = null;
  function show() {
    const { name, id } = route(), key = SCREENS[name] ? name : 'home';
    screen = SCREENS[key](id); view.replaceChildren(screen.el); screen.update(); scrollTo(0, 0);
    for (const link of nav.querySelectorAll('a')) if (link.dataset.route === (key === 'space' ? 'spaces' : key)) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  }

  const menu = h('div', { id: 'create-menu', class: 'create-menu', popover: 'auto' }, NOTE_TYPES.map((type) => h('button', { type: 'button', onclick: () => { menu.hidePopover(); ctx.createNote(type); } }, icon(type), TEXTS.types[type])));
  const link = (name) => h('a', { href: `#/${name}`, dataset: { route: name } }, icon(name), h('span', {}, TEXTS.nav[name]));
  refill(nav, link('home'), link('notes'), h('button', { type: 'button', class: 'create', popovertarget: 'create-menu', 'aria-label': TEXTS.nav.create, title: TEXTS.nav.create }, icon('plus')), link('spaces'), link('ar'), link('settings'));
  nav.setAttribute('aria-label', TEXTS.nav.label);
  document.body.append(menu, editor.el);

  library.subscribe(() => { thumbs.sync(); screen?.update(); });
  channel?.addEventListener('message', () => attempt(() => library.load()));
  addEventListener('hashchange', show);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') editor.flush(); });
  addEventListener('pagehide', () => editor.flush());

  return library.load().then(() => {
    show(); nav.hidden = false; backup.watch(); installer.subscribe(() => screen.update());
    // Просим не удалять данные, как только есть что терять
    const protect = library.subscribe(() => { if (library.notes.size) { protect(); navigator.storage?.persist?.().catch((error) => console.warn('Постоянное хранение не включилось', error)); } });
  });
}

if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((error) => console.error('Работа без интернета не включилась', error));

try {
  const db = await openDatabase({ onBlocked: () => toast(TEXTS.errors.blocked), onOutdated: () => fatal(TEXTS.errors.outdated, TEXTS.errors.outdatedHint) });
  const saved = await createSettingsRepository(db).all();
  applyTheme(saved.theme);
  await start(db, saved);
} catch (error) {
  console.error(error); fatal(TEXTS.errors.open, TEXTS.errors.openHint);
}
