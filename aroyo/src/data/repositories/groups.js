// Пространства и категории устроены одинаково: на них ссылаются заметки.

import { request, transact } from '../db.js';
import { normalizeGroup } from '../schema.js';

/**
 * @param {IDBDatabase} db
 * @param {{store: 'spaces'|'categories', noteField: 'spaceId'|'categoryId', description?: boolean}} kind
 */
export const createGroupsRepository = (db, { store, noteField, description = false }) => ({
  all: () => transact(db, [store], 'readonly', (stores) => request(stores[store].getAll())),

  async save(raw) {
    const group = normalizeGroup(raw, { description });
    await transact(db, [store], 'readwrite', (stores) => request(stores[store].put(group)));
    return group;
  },

  /** Удаляет запись и отвязывает от неё заметки. Сами заметки остаются. */
  remove: (id) => transact(db, [store, 'notes'], 'readwrite', async (stores) => {
    for (const note of await request(stores.notes.getAll())) if (note[noteField] === id) await request(stores.notes.put({ ...note, [noteField]: null }));
    await request(stores[store].delete(id));
  }),
});
