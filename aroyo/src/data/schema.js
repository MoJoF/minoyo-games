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

const number = (value, fallback, min = -Infinity, max = Infinity) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback);

export const CARD_SIZES = ['compact', 'standard', 'expanded'], SCALE = { min: 0.4, max: 4 };

/** Проверяет раскладку: одно реальное место с заметками. */
export function normalizeLayout(raw) {
  const { color: unused, ...layout } = normalizeGroup(raw, { description: true });
  return { ...layout, platformAnchor: id(raw.platformAnchor) };
}

/**
 * Проверяет размещение заметки. Координаты в метрах от начала раскладки, поворот — единичный кватернион.
 * @throws {DataError} нет идентификаторов или координат
 */
export function normalizePlacement(raw) {
  const { position: p, rotation: r } = raw ?? {};
  if (!id(raw?.noteId) || !id(raw.layoutId)) throw new DataError('Размещение не связано с заметкой или раскладкой');
  if (![p?.x, p?.y, p?.z].every(Number.isFinite)) throw new DataError('У размещения нет координат');
  const length = Math.hypot(r?.x, r?.y, r?.z, r?.w), turned = Number.isFinite(length) && length > 1e-6;
  return {
    id: requireId(raw), noteId: raw.noteId, layoutId: raw.layoutId,
    mode: raw.mode === 'surface' ? 'surface' : 'free', size: CARD_SIZES.includes(raw.size) ? raw.size : 'standard',
    position: { x: p.x, y: p.y, z: p.z }, rotation: turned ? { x: r.x / length, y: r.y / length, z: r.z / length, w: r.w / length } : { x: 0, y: 0, z: 0, w: 1 },
    scale: number(raw.scale, 1, SCALE.min, SCALE.max), createdAt: time(raw.createdAt, 1), updatedAt: time(raw.updatedAt, 1),
  };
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
  // До этапа AR раскладок в копиях не было
  const layouts = unique(raw.layouts ?? [], normalizeLayout), note = has(notes), layout = has(layouts);
  const placements = unique(raw.placements ?? [], normalizePlacement).filter((row) => note(row.noteId) && layout(row.layoutId));
  return { notes, spaces, categories, layouts, placements, settings: normalizeSettings(raw.settings) };
}
