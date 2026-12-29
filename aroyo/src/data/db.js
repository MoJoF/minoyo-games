// Открытие IndexedDB и транзакции.

import { MIGRATIONS } from './migrations/index.js';

export const DB_NAME = 'ar-notepad';

/** Ждёт ответа на запрос IndexedDB. */
export function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Открывает базу и выполняет недостающие миграции. Если миграция падает, браузер сам откатывает базу к прежней версии.
 * @param {{name?: string, migrations?: Function[], onBlocked?: Function, onOutdated?: Function}} [options]
 *   onBlocked — обновлению мешает старая вкладка; onOutdated — другая вкладка обновила базу, эту надо перезагрузить
 * @returns {Promise<IDBDatabase>}
 */
export function openDatabase({ name = DB_NAME, migrations = MIGRATIONS, onBlocked, onOutdated } = {}) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, migrations.length);
    req.onupgradeneeded = (event) => {
      for (const migrate of migrations.slice(event.oldVersion)) migrate(req.result, req.transaction);
    };
    req.onblocked = () => onBlocked?.();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); onOutdated?.(); };
      resolve(db);
    };
  });
}

/**
 * Выполняет работу одной транзакцией: либо записано всё, либо ничего.
 * Внутри work можно ждать только запросы этой транзакции, иначе браузер её закроет.
 * @param {IDBDatabase} db
 * @param {string[]} stores
 * @param {'readonly'|'readwrite'} mode
 * @param {(stores: Record<string, IDBObjectStore>) => Promise<any>} work
 */
export function transact(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
    let result, failure;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Транзакция прервана'));
    Promise.resolve(work(Object.fromEntries(stores.map((name) => [name, tx.objectStore(name)])))).then(
      (value) => { result = value; },
      (error) => {
        failure = error;
        try { tx.abort(); } catch { reject(error); }   // транзакция уже завершилась сама
      },
    );
  });
}
