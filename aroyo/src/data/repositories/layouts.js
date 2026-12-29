// Раскладки и размещения заметок в AR.

import { request, transact } from '../db.js';
import { DataError, normalizeLayout, normalizePlacement } from '../schema.js';

const BOTH = ['layouts', 'placements'];

export const createLayoutsRepository = (db) => ({
  all: () => transact(db, BOTH, 'readonly', async ({ layouts, placements }) => ({ layouts: await request(layouts.getAll()), placements: await request(placements.getAll()) })),

  async save(raw) {
    const layout = normalizeLayout(raw);
    await transact(db, ['layouts'], 'readwrite', ({ layouts }) => request(layouts.put(layout)));
    return layout;
  },

  remove: (id) => transact(db, BOTH, 'readwrite', async ({ layouts, placements }) => {
    for (const key of await request(placements.index('layoutId').getAllKeys(id))) await request(placements.delete(key));
    await request(layouts.delete(id));
  }),

  /** Заметку или раскладку могла удалить другая вкладка: размещение без них не записываем. */
  async savePlacement(raw) {
    const placement = normalizePlacement(raw);
    await transact(db, ['notes', ...BOTH], 'readwrite', async ({ notes, layouts, placements }) => {
      if (!await request(notes.getKey(placement.noteId)) || !await request(layouts.getKey(placement.layoutId))) throw new DataError('Заметки или раскладки уже нет');
      await request(placements.put(placement));
    });
    return placement;
  },

  removePlacement: (id) => transact(db, ['placements'], 'readwrite', ({ placements }) => request(placements.delete(id))),
});
