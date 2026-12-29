// Операции над всей базой сразу: прочитать всё, загрузить копию, хранить снимки.

import { request, transact } from '../db.js';
import { normalizeSettings } from '../schema.js';
import { sweepAttachments } from './attachments.js';

const RECORDS = ['notes', 'spaces', 'categories', 'layouts', 'placements'], ALL = [...RECORDS, 'settings', 'attachments', 'backupSnapshots'];

export const createArchiveRepository = (db) => ({
  /** Согласованное состояние всей базы. Без вложений читается быстрее. */
  read: ({ attachments = false } = {}) => transact(db, ALL, 'readonly', async (stores) => {
    const data = {};
    for (const name of RECORDS) data[name] = await request(stores[name].getAll());
    data.settings = normalizeSettings(Object.fromEntries((await request(stores.settings.getAll())).map((row) => [row.key, row.value])));
    if (attachments) data.attachments = await request(stores.attachments.getAll());
    return data;
  }),

  /**
   * Записывает проверенные данные одной транзакцией.
   * @param {object} data из unpackBackup или из снимка (тогда вложения уже лежат в базе)
   * @param {{replace: boolean}} options replace — вместо нынешних записей; иначе при совпадении остаётся более поздняя
   * @returns {Promise<{notes: number, lostImages: number}>} сколько заметок записано и у скольких не нашлась картинка
   */
  apply: ({ attachments = [], settings, ...data }, { replace }) => transact(db, ALL, 'readwrite', async (stores) => {
    const files = new Map(attachments.map((row) => [row.id, row])), result = { notes: 0, lostImages: 0 };
    if (replace) for (const name of RECORDS) await request(stores[name].clear());
    const wins = async (store, row) => { const old = await request(store.get(row.id)); return !old || row.updatedAt > old.updatedAt; };
    for (const name of RECORDS) if (name !== 'notes') for (const row of data[name]) if (await wins(stores[name], row)) await request(stores[name].put(row));
    for (const row of data.notes) {
      if (!await wins(stores.notes, row)) continue;
      const note = { ...row };
      if (note.attachmentId && !await request(stores.attachments.getKey(note.attachmentId))) {
        const file = files.get(note.attachmentId);
        if (file) await request(stores.attachments.put(file)); else { note.attachmentId = null; result.lostImages += 1; }
      }
      await request(stores.notes.put(note)); result.notes += 1;
    }
    if (replace) for (const [key, value] of Object.entries(settings)) await request(stores.settings.put({ key, value }));
    await sweepAttachments(stores, await request(stores.attachments.getAllKeys()));
    return result;
  }),

  /** Снимки без содержимого, новые первыми. */
  snapshots: () => transact(db, ['backupSnapshots'], 'readonly', async ({ backupSnapshots }) => (await request(backupSnapshots.index('createdAt').getAll())).reverse().map(({ data, ...info }) => ({ ...info, notes: data.notes.length }))),

  snapshot: (id) => transact(db, ['backupSnapshots'], 'readonly', async ({ backupSnapshots }) => (await request(backupSnapshots.get(id))) ?? null),

  /**
   * Добавляет снимок и убирает лишние. Проверки внутри транзакции: снимок могла сделать и другая вкладка.
   * @param {{id: string, createdAt: number, reason: string, hash: string, attachmentIds: string[], data: object}} snapshot
   * @param {{minInterval: number, expired: (snapshots: object[]) => string[]}} rules
   * @returns {Promise<boolean>} false — такой же уже есть или прежний слишком свежий
   */
  addSnapshot: (snapshot, { minInterval, expired }) => transact(db, ['notes', 'attachments', 'backupSnapshots'], 'readwrite', async (stores) => {
    const old = await request(stores.backupSnapshots.index('createdAt').getAll()), last = old.at(-1), age = last ? snapshot.createdAt - last.createdAt : Infinity;
    if (last?.hash === snapshot.hash || (age >= 0 && age < minInterval)) return false;
    await request(stores.backupSnapshots.put(snapshot));
    const all = [...old, snapshot];
    for (const id of expired(all)) {
      await request(stores.backupSnapshots.delete(id));
      await sweepAttachments(stores, all.find((row) => row.id === id).attachmentIds);
    }
    return true;
  }),
});
