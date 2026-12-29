// Структуры записей: проверка и приведение к правильному виду. Через этот файл проходит всё, что пишется в базу.

export const NOTE_TYPES = ['text', 'checklist', 'image', 'link'];

/** Цвета заметок. Первый — по умолчанию. */
export const COLORS = ['#A7B8FF', '#93CBEE', '#9FD8C4', '#C3D987', '#F2D388', '#F5A88E', '#EBA6C9', '#C2C9C7'];

const LIMITS = { title: 300, name: 80, text: 1_000_000, item: 5000, url: 4000 };

/** Ошибка в данных: запись нельзя сохранить. */
export class DataError extends Error {
  constructor(message) { super(message); this.name = 'DataError'; }
}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const line = (value, max) => text(value, max).replace(/\s*[\r\n]+\s*/g, ' ');
const id = (value) => (typeof value === 'string' && value !== '' ? value : null);
const time = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);
const color = (value) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : COLORS[0]);

function requireId(record) {
  if (!record || typeof record !== 'object' || !id(record.id)) throw new DataError('У записи нет идентификатора');
  return record.id;
}

/**
 * Приводит пункты списка к правильному виду. Пункты без идентификатора отбрасываются.
 * @param {unknown} items
 * @returns {{id: string, text: string, done: boolean}[]}
 */
export function normalizeItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => id(item?.id)).map((item) => ({ id: item.id, text: line(item.text, LIMITS.item), done: item.done === true }));
}

/**
 * Проверяет заметку и оставляет только поля её типа.
 * @param {object} raw
 * @returns {object} новая запись
 * @throws {DataError} нет идентификатора или тип неизвестен
 */
export function normalizeNote(raw) {
  const note = {
    id: requireId(raw),
    type: raw.type,
    title: line(raw.title, LIMITS.title),
    content: text(raw.content, LIMITS.text),
    color: color(raw.color),
    categoryId: id(raw.categoryId),
    spaceId: id(raw.spaceId),
    isFavorite: raw.isFavorite === true,
    isArchived: raw.isArchived === true,
    createdAt: time(raw.createdAt, 1),
    updatedAt: time(raw.updatedAt, time(raw.createdAt, 1)),
  };
  if (!NOTE_TYPES.includes(note.type)) throw new DataError(`Неизвестный тип заметки: ${raw.type}`);
  if (note.type === 'checklist') note.items = normalizeItems(raw.items);
  if (note.type === 'image') note.attachmentId = id(raw.attachmentId);
  if (note.type === 'link') note.url = line(raw.url, LIMITS.url).trim();
  return note;
}

/**
 * Проверяет пространство или категорию.
 * @param {object} raw
 * @param {{description?: boolean}} [options] description — хранить ли описание (есть только у пространств)
 * @throws {DataError} нет идентификатора или названия
 */
export function normalizeGroup(raw, { description = false } = {}) {
  const group = { id: requireId(raw), name: line(raw.name, LIMITS.name).trim(), color: color(raw.color), createdAt: time(raw.createdAt, 1), updatedAt: time(raw.updatedAt, 1) };
  if (!group.name) throw new DataError('У записи нет названия');
  if (description) group.description = text(raw.description, LIMITS.item);
  return group;
}

/** Проверяет вложение: обе картинки должны быть настоящими файлами. */
export function normalizeAttachment(raw) {
  const isImage = (blob) => blob instanceof Blob && blob.size > 0 && blob.type.startsWith('image/');
  if (!isImage(raw?.blob) || !isImage(raw?.thumb)) throw new DataError('Вложение не похоже на картинку');
  if (!id(raw.noteId)) throw new DataError('Вложение не связано с заметкой');
  return { id: requireId(raw), noteId: raw.noteId, mime: raw.blob.type, width: time(raw.width, 0), height: time(raw.height, 0), blob: raw.blob, thumb: raw.thumb, createdAt: time(raw.createdAt, 1) };
}

/**
 * Превращает введённую строку в безопасный адрес.
 * @param {string} raw
 * @returns {string|null} адрес http(s) или null, если открывать такое нельзя
 */
export function safeUrl(raw) {
  const value = String(raw ?? '').trim();
  if (!value || /\s/.test(value)) return null;
  // «сайт.рф:8080» — это адрес с портом, а «javascript:…» и «mailto:…» — чужие схемы
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^:/]+\.[^:/]+:\d+(\/|$)/.test(value) && !/^localhost:\d+/i.test(value);
  try {
    const url = new URL(hasScheme ? value : `https://${value}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.hostname.includes('.') || url.hostname === 'localhost' ? url.href : null;
  } catch {
    return null;
  }
}

const SETTINGS = { theme: ['system', 'light', 'dark'], view: ['grid', 'list'], sort: ['updated', 'created', 'title'] };

/** Оставляет только настройки внешнего вида: их и переносит резервная копия. */
export function normalizeSettings(raw) {
  return Object.fromEntries(Object.entries(SETTINGS).filter(([key, values]) => values.includes(raw?.[key])).map(([key]) => [key, raw[key]]));
}

/**
 * Проверяет весь набор записей из копии: идентификаторы не повторяются, ссылки ведут на существующие записи.
 * @throws {DataError}
 */
export function normalizeData(raw) {
  const unique = (rows, normalize) => {
    if (!Array.isArray(rows)) throw new DataError('В копии нет списка записей');
    const clean = rows.map((row) => normalize(row));
    if (new Set(clean.map((row) => row.id)).size !== clean.length) throw new DataError('Идентификаторы повторяются');
    return clean;
  };
  const spaces = unique(raw?.spaces, (row) => normalizeGroup(row, { description: true })), categories = unique(raw.categories, (row) => normalizeGroup(row));
  const has = (rows) => { const ids = new Set(rows.map((row) => row.id)); return (value) => (ids.has(value) ? value : null); }, space = has(spaces), category = has(categories);
  const notes = unique(raw.notes, normalizeNote).map((note) => ({ ...note, spaceId: space(note.spaceId), categoryId: category(note.categoryId) }));
  return { notes, spaces, categories, settings: normalizeSettings(raw.settings) };
}
