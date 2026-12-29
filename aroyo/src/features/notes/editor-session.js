// Одна открытая в редакторе заметка: автосохранение, отмена, удаление. Про экран ничего не знает,
// поэтому один и тот же редактор работает и в обычном режиме, и в AR.

import { hasContent } from './query.js';

/**
 * @typedef {'idle'|'pending'|'saving'|'saved'|'error'} SaveStatus
 */
export class EditorSession {
  #save; #remove; #onStatus; #delay; #now;
  #initial; #initialAttachment; #attachment = null; #stored; #isNew; #dirty = false; #timer = null; #running = null;

  /**
   * @param {object} options
   * @param {object} options.note
   * @param {boolean} options.isNew заметки ещё нет в базе
   * @param {object|null} [options.attachment] нынешнее вложение: нужно, чтобы отмена вернула картинку
   * @param {(note: object, attachment: object|null) => Promise<any>} options.save
   * @param {(id: string) => Promise<any>} options.remove
   * @param {(status: SaveStatus, error?: Error) => void} [options.onStatus]
   */
  constructor({ note, isNew, attachment = null, save, remove, onStatus = () => {}, delay = 500, now = Date.now }) {
    this.note = note; this.status = 'idle';
    this.#initial = note; this.#initialAttachment = attachment; this.#stored = !isNew; this.#isNew = isNew;
    this.#save = save; this.#remove = remove; this.#onStatus = onStatus; this.#delay = delay; this.#now = now;
  }

  get isNew() { return this.#isNew; }
  get hasChanges() { return this.note !== this.#initial; }

  #setStatus(status, error) { this.status = status; this.#onStatus(status, error); }

  /**
   * Меняет заметку и откладывает запись.
   * @param {object} patch
   * @param {{attachment?: object, touch?: boolean}} [options] touch: false — не считать правкой текста (избранное, архив)
   */
  update(patch, { attachment = null, touch = true } = {}) {
    this.note = { ...this.note, ...patch, ...(touch && { updatedAt: this.#now() }) };
    if (attachment) this.#attachment = attachment;
    this.#dirty = true;
    this.#setStatus('pending');
    clearTimeout(this.#timer); this.#timer = setTimeout(() => this.flush(), this.#delay);
  }

  /** Записывает всё, что ещё не записано. @returns {Promise<boolean>} удалось ли */
  async flush() {
    clearTimeout(this.#timer);
    while (this.#running) await this.#running;
    if (!this.#dirty) return this.status !== 'error';
    this.#running = this.#write();
    try { return await this.#running; } finally { this.#running = null; }
  }

  async #write() {
    while (this.#dirty) {
      const { note } = this, attachment = this.#attachment;
      if (!this.#stored && !hasContent(note)) { this.#dirty = false; this.#setStatus('idle'); break; }   // пустую новую не храним
      this.#dirty = false; this.#setStatus('saving');
      try {
        await this.#save(note, attachment);
        this.#stored = true; if (this.#attachment === attachment) this.#attachment = null;
      } catch (error) {
        this.#dirty = true; this.#setStatus('error', error);
        return false;
      }
      if (!this.#dirty) this.#setStatus('saved');
    }
    return true;
  }

  /** Закрывает заметку. Опустевшую новую убирает из базы. @returns {Promise<boolean>} false — записать не удалось, закрывать нельзя */
  async close() {
    if (!await this.flush()) return false;
    if (this.#isNew && this.#stored && !hasContent(this.note)) return this.#erase();
    return true;
  }

  /** Возвращает заметку к виду, в котором её открыли. Новая исчезает. @returns {Promise<boolean>} */
  async revert() {
    clearTimeout(this.#timer);
    while (this.#running) await this.#running;
    if (this.#isNew) return this.#stored ? this.#erase() : this.#forget();
    if (!this.hasChanges) return true;
    const imageChanged = this.note.attachmentId !== this.#initial.attachmentId;
    this.note = this.#initial; this.#attachment = imageChanged ? this.#initialAttachment : null; this.#dirty = true;
    return this.flush();
  }

  /** Удаляет заметку насовсем. @returns {Promise<boolean>} */
  async remove() {
    clearTimeout(this.#timer);
    while (this.#running) await this.#running;
    return this.#stored ? this.#erase() : this.#forget();
  }

  #forget() { this.#dirty = false; return true; }

  async #erase() {
    try { await this.#remove(this.note.id); this.#stored = false; return this.#forget(); }
    catch (error) { this.#setStatus('error', error); return false; }
  }
}
