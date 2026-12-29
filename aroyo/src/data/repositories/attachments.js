import { request } from '../db.js';

/**
 * Удаляет вложения, которые больше никому не нужны: ни своей заметке, ни одному снимку.
 * Работает внутри чужой транзакции с хранилищами notes, attachments и backupSnapshots.
 * @param {Record<string, IDBObjectStore>} stores
 * @param {string[]} ids
 */
export async function sweepAttachments({ notes, attachments, backupSnapshots }, ids) {
  for (const id of ids) {
    if (await request(backupSnapshots.index('attachmentIds').count(id))) continue;
    const attachment = await request(attachments.get(id)); if (!attachment) continue;
    const note = await request(notes.get(attachment.noteId));
    if (note?.attachmentId !== id) await request(attachments.delete(id));
  }
}
