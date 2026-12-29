// Библиотека: все заметки, пространства и категории в памяти и единственный путь к их изменению.
// Интерфейс читает отсюда и подписывается на изменения; в базу пишут репозитории.

import { COLORS } from '../data/schema.js';

const GROUPS = { spaces: 'spaceId', categories: 'categoryId' };
const byId = (rows) => new Map(rows.map((row) => [row.id, row]));

export class Library {
  #repos; #now; #uuid; #channel; #listeners = new Set();
  notes = new Map(); spaces = new Map(); categories = new Map(); layouts = new Map(); placements = new Map();

  /**
   * @param {{notes: object, spaces: object, categories: object, layouts: object}} repos
   * @param {{now?: () => number, uuid?: () => string, channel?: BroadcastChannel|null}} [options] channel — связь с другими вкладками
   */
  constructor(repos, { now = Date.now, uuid = () => crypto.randomUUID(), channel = null } = {}) {
    this.#repos = repos; this.#now = now; this.#uuid = uuid; this.#channel = channel;
  }

  async load() {
    const [notes, spaces, categories, { layouts, placements }] = await Promise.all([this.#repos.notes.all(), this.#repos.spaces.all(), this.#repos.categories.all(), this.#repos.layouts.all()]);
    this.notes = byId(notes); this.spaces = byId(spaces); this.categories = byId(categories); this.layouts = byId(layouts); this.placements = byId(placements);
    this.#emit();
  }

  /** Перечитывает базу после загрузки копии и сообщает другим вкладкам. */
  async reload() { await this.load(); this.#channel?.postMessage('changed'); }

  /** @returns {() => void} отписка */
  subscribe(listener) { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }
  #emit() { for (const listener of this.#listeners) listener(); }
  #changed() { this.#emit(); this.#channel?.postMessage('changed'); }

  /** Заготовка заметки. В базу не попадает, пока её не сохранят. */
  draftNote(type, { spaceId = null, categoryId = null } = {}) {
    const now = this.#now();
    const note = { id: this.#uuid(), type, title: '', content: '', color: this.spaces.get(spaceId)?.color ?? COLORS[0], categoryId, spaceId, isFavorite: false, isArchived: false, createdAt: now, updatedAt: now };
    if (type === 'checklist') note.items = [];
    if (type === 'image') note.attachmentId = null;
    if (type === 'link') note.url = '';
    return note;
  }

  async saveNote(note, attachment = null) {
    // Пространство или категорию могли удалить, пока заметка была открыта
    const linked = { ...note };
    for (const [group, field] of Object.entries(GROUPS)) if (!this[group].has(linked[field])) linked[field] = null;
    const saved = await this.#repos.notes.save(linked, attachment);
    this.notes.set(saved.id, saved); this.#changed();
    return saved;
  }

  async removeNote(id) { await this.#repos.notes.remove(id); this.notes.delete(id); this.#dropPlacements('noteId', id); this.#changed(); }
  #dropPlacements(field, id) { for (const row of this.placements.values()) if (row[field] === id) this.placements.delete(row.id); }

  /** Создаёт или правит раскладку. */
  async saveLayout(data) {
    const now = this.#now(), old = this.layouts.get(data.id);
    const saved = await this.#repos.layouts.save({ platformAnchor: null, ...old, ...data, id: data.id ?? this.#uuid(), createdAt: old?.createdAt ?? now, updatedAt: now });
    this.layouts.set(saved.id, saved); this.#changed();
    return saved;
  }

  /** Удаляет раскладку вместе с размещениями. Заметки остаются. */
  async removeLayout(id) { await this.#repos.layouts.remove(id); this.layouts.delete(id); this.#dropPlacements('layoutId', id); this.#changed(); }

  async savePlacement(data) {
    const now = this.#now();
    const saved = await this.#repos.layouts.savePlacement({ ...data, id: data.id ?? this.#uuid(), createdAt: data.createdAt ?? now, updatedAt: now });
    this.placements.set(saved.id, saved); this.#changed();
    return saved;
  }

  async removePlacement(id) { await this.#repos.layouts.removePlacement(id); this.placements.delete(id); this.#changed(); }

  attachment(id) { return this.#repos.notes.attachment(id); }

  /** @param {'spaces'|'categories'} group */
  async saveGroup(group, data) {
    const now = this.#now(), old = this[group].get(data.id);
    const saved = await this.#repos[group].save({ ...old, ...data, id: data.id ?? this.#uuid(), createdAt: old?.createdAt ?? now, updatedAt: now });
    this[group].set(saved.id, saved); this.#changed();
    return saved;
  }

  async removeGroup(group, id) {
    await this.#repos[group].remove(id);
    const field = GROUPS[group];
    for (const note of this.notes.values()) if (note[field] === id) this.notes.set(note.id, { ...note, [field]: null });
    this[group].delete(id); this.#changed();
  }
}
