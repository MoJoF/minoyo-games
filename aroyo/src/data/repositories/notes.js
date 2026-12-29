// Заметки вместе с вложениями: они всегда меняются одной транзакцией.

import { request, transact } from '../db.js';
import { DataError, normalizeAttachment, normalizeNote } from '../schema.js';

const BOTH = ['notes', 'attachments'];

async function dropAttachments(store, noteId, keepId = null) {
  for (const key of await request(store.index('noteId').getAllKeys(noteId))) if (key !== keepId) await request(store.delete(key));
}

export const createNotesRepository = (db) => ({
  all: () => transact(db, ['notes'], 'readonly', ({ notes }) => request(notes.getAll())),

  /** Вложение по идентификатору или null. */
  attachment: (id) => transact(db, ['attachments'], 'readonly', async ({ attachments }) => (await request(attachments.get(id))) ?? null),

  /**
   * Записывает заметку. Новое вложение передаётся вторым; вложения, на которые заметка больше не ссылается, удаляются.
   * @returns {Promise<object>} сохранённая заметка
   */
  async save(raw, rawAttachment = null) {
    const note = normalizeNote(raw), attachment = rawAttachment && normalizeAttachment(rawAttachment);
    if (attachment && (attachment.noteId !== note.id || attachment.id !== note.attachmentId)) throw new DataError('Вложение от другой заметки');
    await transact(db, BOTH, 'readwrite', async ({ notes, attachments }) => {
      if (attachment) await request(attachments.put(attachment));
      if (note.type === 'image') await dropAttachments(attachments, note.id, note.attachmentId);
      await request(notes.put(note));
    });
    return note;
  },

  remove: (id) => transact(db, BOTH, 'readwrite', async ({ notes, attachments }) => {
    await dropAttachments(attachments, id);
    await request(notes.delete(id));
  }),
});
