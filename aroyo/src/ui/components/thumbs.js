// Адреса миниатюр. Каждый blob-адрес держит картинку в памяти, поэтому лишние сразу освобождаем.

export class Thumbs {
  #library; #urls = new Map();
  constructor(library) { this.#library = library; }

  /** Вставляет миниатюру в картинку, когда она прочитана. */
  async show(img, attachmentId) {
    if (!this.#urls.has(attachmentId)) this.#urls.set(attachmentId, this.#library.attachment(attachmentId).then((a) => (a ? URL.createObjectURL(a.thumb) : null)));
    try {
      const url = await this.#urls.get(attachmentId);
      if (url) img.src = url; else img.remove();
    } catch (error) {
      console.error('Миниатюра не прочиталась', error); this.#urls.delete(attachmentId); img.remove();
    }
  }

  /** Освобождает миниатюры, которых больше нет ни в одной заметке. */
  sync() {
    const used = new Set([...this.#library.notes.values()].map((note) => note.attachmentId));
    for (const [id, url] of this.#urls) if (!used.has(id)) { this.#urls.delete(id); url.then((u) => u && URL.revokeObjectURL(u), () => {}); }
  }
}
