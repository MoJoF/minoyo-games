// Заметки вместе с вложениями: они всегда меняются одной транзакцией.

import { request, transact } from '../db.js';
import { DataError, normalizeAttachment, normalizeNote } from '../schema.js';
import { sweepAttachments } from './attachments.js';

const STORES = ['notes', 'attachments', 'backupSnapshots'];

const sweepNote = async (stores, noteId) => sweepAttachments(stores, await request(stores.attachments.index('noteId').getAllKeys(noteId)));

export const createNotesRepository = (db) => ({
  all: () => transact(db, ['notes'], 'readonly', ({ notes }) => request(notes.getAll())),

  /** Вложение по идентификатору или null. */
  attachment: (id) => transact(db, ['attachments'], 'readonly', async ({ attachments }) => (await request(attachments.get(id))) ?? null),

  /**
   * Записывает заметку. Новое вложение передаётся вторым; прежнее удаляется, если оно не нужно снимкам.
   * @returns {Promise<object>} сохранённая заметка
   */
  async save(raw, rawAttachment = null) {
    const note = normalizeNote(raw), attachment = rawAttachment && normalizeAttachment(rawAttachment);
    if (attachment && (attachment.noteId !== note.id || attachment.id !== note.attachmentId)) throw new DataError('Вложение от другой заметки');
    await transact(db, STORES, 'readwrite', async (stores) => {
      if (attachment) await request(stores.attachments.put(attachment));
      await request(stores.notes.put(note));
      if (note.type === 'image') await sweepNote(stores, note.id);
    });
    return note;
  },

  remove: (id) => transact(db, [...STORES, 'placements'], 'readwrite', async (stores) => {
    for (const key of await request(stores.placements.index('noteId').getAllKeys(id))) await request(stores.placements.delete(key));
    await request(stores.notes.delete(id));
    await sweepNote(stores, id);
  }),
});
