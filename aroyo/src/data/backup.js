// Формат резервной копии: что лежит в архиве и как проверить чужой файл. Базу не трогает.

import { normalizeAttachment, normalizeData } from './schema.js';
import { readZip, writeZip, ZipError } from './zip.js';

const FORMAT = 'ar-notepad-backup', VERSION = 1, MAX_JSON = 200 * 1024 * 1024;
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

/** Файл не подходит. code: 'alien' — не наша копия, 'broken' — повреждена, 'newer' — из более новой версии, 'tooBig'. */
export class BackupError extends Error {
  constructor(code, cause) { super(code, { cause }); this.name = 'BackupError'; this.code = code; }
}

/** Отпечаток содержимого: SHA-256 шестнадцатеричной строкой. @param {Blob} blob */
export async function sha256(blob) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const json = (value) => new Blob([JSON.stringify(value, null, 1)], { type: 'application/json' });
const fileName = (id, blob, suffix = '') => `attachments/${id}${suffix}.${EXTENSIONS[blob.type] ?? 'img'}`;

/** @param {number} time @returns {string} ARNotepad_Backup_2026-12-30.zip */
export function backupName(time) {
  const d = new Date(time), two = (n) => String(n).padStart(2, '0');
  return `ARNotepad_Backup_${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.zip`;
}

/**
 * Собирает архив.
 * @param {{notes: object[], spaces: object[], categories: object[], settings: object, attachments: object[]}} data
 * @param {number} exportedAt
 * @returns {Promise<Blob>}
 */
export async function packBackup({ attachments, ...data }, exportedAt) {
  const files = [], rows = [];
  for (const { blob, thumb, ...row } of attachments) {
    const file = fileName(row.id, blob), thumbFile = fileName(row.id, thumb, '.thumb');
    rows.push({ ...row, file, thumbFile, thumbMime: thumb.type }); files.push({ name: file, data: blob }, { name: thumbFile, data: thumb });
  }
  files.unshift({ name: 'data.json', data: json({ ...data, attachments: rows }) });
  const sums = {};
  for (const { name, data: blob } of files) sums[name] = await sha256(blob);
  const manifest = { format: FORMAT, version: VERSION, exportedAt, files: sums };
  return writeZip([{ name: 'manifest.json', data: json(manifest) }, ...files], new Date(exportedAt));
}

/**
 * Читает и полностью проверяет архив: формат, версию, отпечаток каждого файла, структуру записей.
 * @param {Blob} file
 * @returns {Promise<{exportedAt: number, notes: object[], spaces: object[], categories: object[], settings: object, attachments: object[]}>}
 * @throws {BackupError}
 */
export async function unpackBackup(file) {
  try {
    const zip = await readZip(file);
    // Если архив распаковали и собрали заново, файлы могли оказаться внутри папки
    const root = [...zip.keys()].filter((name) => /(^|\/)manifest\.json$/.test(name) && !name.startsWith('__MACOSX/')).sort((a, b) => a.length - b.length)[0]?.slice(0, -'manifest.json'.length);
    if (root === undefined) throw new BackupError('alien');
    const read = async (name) => { const entry = zip.get(root + name); if (!entry) throw new BackupError('broken'); return entry.read(); };
    const readJson = async (name) => { if (zip.get(root + name)?.size > MAX_JSON) throw new BackupError('tooBig'); return JSON.parse(await (await read(name)).text()); };

    const manifest = await readJson('manifest.json');
    if (manifest?.format !== FORMAT || !Number.isInteger(manifest.version)) throw new BackupError('alien');
    if (manifest.version > VERSION) throw new BackupError('newer');
    const checked = async (name) => { const blob = await read(name); if (typeof name !== 'string' || !Object.hasOwn(manifest.files ?? {}, name) || await sha256(blob) !== manifest.files[name]) throw new BackupError('broken'); return blob; };

    await checked('data.json');
    const raw = await readJson('data.json'), attachments = [];
    for (const row of raw.attachments ?? []) {
      const blob = await checked(row.file), thumb = await checked(row.thumbFile);
      attachments.push(normalizeAttachment({ ...row, blob: blob.slice(0, blob.size, row.mime), thumb: thumb.slice(0, thumb.size, row.thumbMime) }));
    }
    const data = normalizeData(raw), wanted = new Map(data.notes.filter((note) => note.attachmentId).map((note) => [note.attachmentId, note.id]));
    return { ...data, attachments: attachments.filter((row) => wanted.get(row.id) === row.noteId), exportedAt: Number(manifest.exportedAt) || 0 };
  } catch (error) {
    if (error instanceof BackupError) throw error;
    throw new BackupError(error instanceof ZipError ? error.code : 'broken', error);
  }
}
