import { request, transact } from '../db.js';

export const createSettingsRepository = (db) => ({
  /** Все настройки одним объектом: { theme: 'dark', … }. */
  all: () => transact(db, ['settings'], 'readonly', async ({ settings }) => Object.fromEntries((await request(settings.getAll())).map((row) => [row.key, row.value]))),
  set: (key, value) => transact(db, ['settings'], 'readwrite', ({ settings }) => request(settings.put({ key, value }))),
});
