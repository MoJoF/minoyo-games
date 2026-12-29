// Резервные копии: архив на устройство и автоматические снимки внутри базы.

import { packBackup, sha256, unpackBackup } from '../../data/backup.js';
import { normalizeData } from '../../data/schema.js';
import { expiredSnapshots, HOUR } from './rules.js';

const SETTLE = 5000;   // ждём, пока человек допишет: снимок посреди слова не нужен

export class Backup {
  #archive; #library; #now; #timer = null;

  /** @param {{archive: object, library: object, now?: () => number}} options */
  constructor({ archive, library, now = Date.now }) { this.#archive = archive; this.#library = library; this.#now = now; }

  /** Архив со всеми заметками и картинками. @returns {Promise<{file: Blob, exportedAt: number}>} */
  async pack() {
    const exportedAt = this.#now();
    return { file: await packBackup(await this.#archive.read({ attachments: true }), exportedAt), exportedAt };
  }

  /** Проверяет выбранный файл, ничего не меняя. @throws {BackupError} */
  unpack(file) { return unpackBackup(file); }

  /** Загружает проверенную копию. Перед заменой делает снимок: если он не получился, замены не будет. */
  async load(data, { replace }) {
    if (replace) await this.snapshot('replace');
    const result = await this.#archive.apply(data, { replace });
    await this.#library.reload();
    return result;
  }

  list() { return this.#archive.snapshots(); }

  /** Возвращает заметки к снимку. Нынешнее состояние тоже остаётся снимком. */
  async restore(id) {
    const snapshot = await this.#archive.snapshot(id); if (!snapshot) throw new Error('Снимка уже нет');
    return this.load(normalizeData(snapshot.data), { replace: true });
  }

  /**
   * Делает снимок. Пустую базу и повтор прошлого снимка пропускает.
   * @param {'auto'|'replace'} reason
   * @returns {Promise<boolean>} появился ли новый
   */
  async snapshot(reason, { minInterval = 0 } = {}) {
    const data = await this.#archive.read();
    if (!data.notes.length && !data.spaces.length && !data.categories.length) return false;
    const attachmentIds = data.notes.map((note) => note.attachmentId).filter(Boolean);
    return this.#archive.addSnapshot({ id: crypto.randomUUID(), createdAt: this.#now(), reason, hash: await sha256(new Blob([JSON.stringify(data)])), attachmentIds, data }, { minInterval, expired: expiredSnapshots });
  }

  /** Включает автоматические снимки: сейчас и дальше после правок, не чаще раза в час. */
  watch() {
    const take = () => this.snapshot('auto', { minInterval: HOUR }).catch((error) => console.error('Автоматический снимок не получился', error));
    take();
    this.#library.subscribe(() => { clearTimeout(this.#timer); this.#timer = setTimeout(take, SETTLE); });
  }
}
