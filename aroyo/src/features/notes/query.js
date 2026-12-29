// Поиск, отбор и сортировка заметок. Только чистые функции.

const fold = (text) => String(text ?? '').toLocaleLowerCase('ru').replaceAll('ё', 'е');

export const SORTS = {
  updated: (a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt,
  created: (a, b) => b.createdAt - a.createdAt,
  title: (a, b) => !a.title - !b.title || a.title.localeCompare(b.title, 'ru', { numeric: true, sensitivity: 'base' }) || b.updatedAt - a.updatedAt,
};

/** Есть ли в заметке хоть что-то, что стоит сохранять. */
export function hasContent(note) {
  return Boolean(note.title.trim() || note.content.trim() || note.url?.trim() || note.attachmentId || note.items?.some((item) => item.text.trim()));
}

/**
 * Чем подписать заметку и что показать под подписью. У безымянной текстовой подпись — первая строка.
 * @returns {{title: string, rest: string}} title пустой, если подписать нечем
 */
export function caption(note) {
  if (note.title.trim()) return { title: note.title, rest: note.content };
  if (note.type === 'link') return { title: note.url, rest: note.content };
  const [first, ...rest] = note.content.trim().split('\n');
  return { title: first.slice(0, 120), rest: (first.slice(120) + '\n' + rest.join('\n')).trim() };
}

/** @returns {{done: number, total: number}} */
export function progress(items) { return { done: items.filter((item) => item.done).length, total: items.length }; }

/**
 * Отбирает заметки.
 * @param {Iterable<object>} notes
 * @param {object} [filter]
 * @param {string} [filter.text] слова через пробел: в заметке должны найтись все
 * @param {'all'|'favorites'|'archive'} [filter.shelf] архивные видны только в архиве
 * @param {string|null} [filter.categoryId] null — любая
 * @param {string|null} [filter.spaceId] null — любое
 * @param {keyof typeof SORTS} [filter.sort]
 * @param {{spaces?: Map, categories?: Map}} [names] чтобы искать и по названиям пространств и категорий
 * @returns {object[]}
 */
export function selectNotes(notes, { text = '', shelf = 'all', categoryId = null, spaceId = null, sort = 'updated' } = {}, { spaces, categories } = {}) {
  const words = fold(text).split(/\s+/).filter(Boolean);
  const matches = (note) => {
    if (note.isArchived !== (shelf === 'archive')) return false;
    if (shelf === 'favorites' && !note.isFavorite) return false;
    if (categoryId && note.categoryId !== categoryId) return false;
    if (spaceId && note.spaceId !== spaceId) return false;
    if (!words.length) return true;
    const haystack = fold([note.title, note.content, note.url, ...(note.items ?? []).map((item) => item.text), spaces?.get(note.spaceId)?.name, categories?.get(note.categoryId)?.name].join('\n'));
    return words.every((word) => haystack.includes(word));
  };
  return [...notes].filter(matches).sort(SORTS[sort] ?? SORTS.updated);
}

/**
 * Пространства, в которых недавно что-то меняли: по самой свежей заметке или по правке самого пространства.
 * @returns {{space: object, count: number, touchedAt: number}[]}
 */
export function rankSpaces(spaces, notes) {
  const rows = new Map([...spaces].map((space) => [space.id, { space, count: 0, touchedAt: space.updatedAt }]));
  for (const note of notes) {
    const row = rows.get(note.spaceId); if (!row || note.isArchived) continue;
    row.count += 1; row.touchedAt = Math.max(row.touchedAt, note.updatedAt);
  }
  return [...rows.values()].sort((a, b) => b.touchedAt - a.touchedAt);
}

/** Переставляет элемент массива; исходный массив не меняется. */
export function moveItem(items, from, to) {
  const next = [...items], target = Math.max(0, Math.min(items.length - 1, to));
  next.splice(target, 0, ...next.splice(from, 1));
  return next;
}
