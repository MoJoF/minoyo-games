// Рисунки, которые помнит этот браузер (IndexedDB). Сюда же пишет автосохранение.

/** Из какого числа копий складывается запись: последняя и предыдущая, на случай, если последняя не откроется. */
const STORE = 'drafts';

/**
 * @typedef {object} Draft
 * @property {string} id
 * @property {string} name
 * @property {number} width
 * @property {number} height
 * @property {number} savedAt время сохранения
 * @property {number | null} tab место вкладки, если рисунок был открыт; null, если закрыт
 * @property {Uint8Array} bytes файл .yopix
 * @property {Uint8Array | null} previous он же одним сохранением раньше
 * @property {Blob | null} thumbnail картинка для списка
 * @property {import('./sync.js').Memo | null} remote рисунок на сервере и правки, которые туда ещё не ушли
 */

/** Случайное имя записи. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** Ждёт, пока запись закрепится в базе. Успех самого put ещё не значит этого: закрой страницу сразу после него, и запись отменится. */
const kept = ({ transaction }) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onabort = () => reject(transaction.error ?? new Error('Браузер отменил запись'));
});

export class Drafts {
  #db; #locks = new Map();

  constructor(db) {
    this.#db = db;
  }

  /** Открывает хранилище. Бросает ошибку, если браузер его не даёт. */
  static async open(name = 'yopix') {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    return new Drafts(await done(request));
  }

  #store(mode) {
    return this.#db.transaction(STORE, mode).objectStore(STORE);
  }

  /** @returns {Promise<Draft[]>} недавние первыми */
  async list() {
    return (await done(this.#store('readonly').getAll())).sort((a, b) => b.savedAt - a.savedAt);
  }

  get(id) {
    return done(this.#store('readonly').get(id));
  }

  /** Записывает рисунок. Прежний файл остаётся рядом. Запись целиком удаётся или целиком не удаётся. */
  async save(draft) {
    const store = this.#store('readwrite'), old = await done(store.get(draft.id));
    store.put({ ...draft, previous: old?.bytes ?? null, savedAt: Date.now() });
    await kept(store);
  }

  /** Меняет отдельные поля, не трогая файл. */
  async mark(id, fields) {
    const store = this.#store('readwrite'), old = await done(store.get(id));
    if (!old) return;
    store.put({ ...old, ...fields });
    await kept(store);
  }

  remove(id) {
    const store = this.#store('readwrite');
    store.delete(id);
    return kept(store);
  }

  /**
   * Занимает рисунок за этой вкладкой браузера, чтобы две вкладки не затирали работу друг друга.
   * @returns {Promise<boolean>} false, если он уже открыт в другой
   */
  hold(id) {
    if (!navigator.locks || this.#locks.has(id)) return Promise.resolve(true);
    return new Promise((resolve) => {
      navigator.locks.request(`yopix:${id}`, { ifAvailable: true }, (lock) => {
        resolve(!!lock);
        return lock && new Promise((release) => this.#locks.set(id, release));
      });
    });
  }

  release(id) {
    this.#locks.get(id)?.();
    this.#locks.delete(id);
  }
}
