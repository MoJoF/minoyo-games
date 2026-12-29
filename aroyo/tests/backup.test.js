import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { crc32, readZip, writeZip, ZipError } from '../src/data/zip.js';
import { backupName, BackupError, packBackup, unpackBackup } from '../src/data/backup.js';
import { normalizeData } from '../src/data/schema.js';
import { DAY, expiredSnapshots, HOUR, needsExport } from '../src/features/backup/rules.js';

const text = (value, type = 'text/plain') => new Blob([value], { type }), png = (value) => text(value, 'image/png');
const flip = async (blob, at) => { const bytes = new Uint8Array(await blob.arrayBuffer()); bytes[at] ^= 1; return new Blob([bytes]); };
const code = (expected) => (error) => { assert.equal(error.code, expected); return error instanceof BackupError || error instanceof ZipError; };

const data = () => ({
  notes: [{ id: 'n1', type: 'image', title: 'Закат', attachmentId: 'a1', spaceId: 's1', updatedAt: 5, createdAt: 5 }, { id: 'n2', type: 'checklist', items: [{ id: 'i', text: 'хлеб', done: true }], categoryId: 'нет такой', updatedAt: 6, createdAt: 6 }],
  spaces: [{ id: 's1', name: 'Дача', updatedAt: 1, createdAt: 1 }], categories: [], settings: { theme: 'dark', lastExportAt: 5 },
  attachments: [{ id: 'a1', noteId: 'n1', mime: 'image/png', width: 2, height: 2, blob: png('большая'), thumb: png('малая'), createdAt: 5 }],
});

test('CRC-32 совпадает с эталоном', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926));

test('архив: записали и прочитали, русские имена целы', async () => {
  const zip = await readZip(await writeZip([{ name: 'папка/ёж.txt', data: text('привет') }, { name: 'пусто', data: text('') }]));
  assert.deepEqual([...zip.keys()], ['папка/ёж.txt', 'пусто']);
  assert.equal(await (await zip.get('папка/ёж.txt').read()).text(), 'привет'); assert.equal((await zip.get('пусто').read()).size, 0);
});

/** Архив с одним сжатым файлом: так его соберёт обычный архиватор. */
function deflated(name, body, promised = body.length) {
  const packed = deflateRawSync(body), title = Buffer.from(name), common = Buffer.alloc(26);
  common.writeUInt16LE(20, 0); common.writeUInt16LE(8, 4); common.writeUInt32LE(crc32(body), 10); common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(promised, 18); common.writeUInt16LE(title.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04'), common, title, packed]), central = Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), common, Buffer.alloc(14), title]);
  const end = Buffer.alloc(22); end.write('PK\x05\x06'); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(local.length, 16);
  return new Blob([local, central, end]);
}

test('архив: сжатые файлы читаются, а раздутые сверх обещанного — нет', async () => {
  const body = Buffer.from('слово '.repeat(5000));
  assert.equal((await (await readZip(deflated('a', body))).get('a').read()).size, body.length);
  await assert.rejects((await readZip(deflated('a', body, 100))).get('a').read(), code('broken'));
});

test('архив: чужой, обрезанный и испорченный файл', async () => {
  const zip = await writeZip([{ name: 'a', data: text('содержимое') }]);
  await assert.rejects(readZip(text('просто текст')), code('alien')); await assert.rejects(readZip(text('')), code('alien'));
  await assert.rejects(readZip(zip.slice(0, zip.size - 30)), code('broken'));
  await assert.rejects((await readZip(await flip(zip, 35))).get('a').read(), code('broken'));
});

test('копия: всё возвращается, лишние настройки и битые ссылки отброшены', async () => {
  const back = await unpackBackup(await packBackup(data(), 777));
  assert.equal(back.exportedAt, 777); assert.deepEqual(back.settings, { theme: 'dark' });
  assert.deepEqual(back.notes.map((n) => [n.id, n.spaceId, n.categoryId]), [['n1', 's1', null], ['n2', null, null]]);
  assert.equal(await back.attachments[0].blob.text(), 'большая'); assert.equal(back.attachments[0].thumb.type, 'image/png');
});

test('копия: переупакованная вместе с папкой читается', async () => {
  const zip = await readZip(await packBackup(data(), 1)), files = [{ name: '__MACOSX/manifest.json', data: text('мусор') }];
  for (const [name, entry] of zip) files.push({ name: `копия/${name}`, data: await entry.read() });
  assert.equal((await unpackBackup(await writeZip(files))).notes.length, 2);
});

test('копия: подмена, пропажа файла, чужой архив и будущая версия', async () => {
  const zip = await readZip(await packBackup(data(), 1)), files = [];
  for (const [name, entry] of zip) files.push({ name, data: await entry.read() });
  const change = (name, blob) => writeZip(files.map((f) => (f.name === name ? { name, data: blob } : f)));
  await assert.rejects(unpackBackup(await change('attachments/a1.png', png('подмена'))), code('broken'));
  await assert.rejects(unpackBackup(await change('data.json', text('{}'))), code('broken'));
  await assert.rejects(unpackBackup(await writeZip(files.filter((f) => f.name !== 'attachments/a1.png'))), code('broken'));
  await assert.rejects(unpackBackup(await writeZip([{ name: 'фото.jpg', data: png('x') }])), code('alien'));
  await assert.rejects(unpackBackup(await change('manifest.json', text('{"format":"ar-notepad-backup","version":2}'))), code('newer'));
  await assert.rejects(unpackBackup(await change('manifest.json', text('{"name":"чужое"}'))), code('alien'));
});

test('набор записей: повторы и отсутствие списков не проходят', () => {
  assert.throws(() => normalizeData({ notes: [], spaces: [] })); assert.throws(() => normalizeData(null));
  assert.throws(() => normalizeData({ notes: [{ id: 'a', type: 'text' }, { id: 'a', type: 'text' }], spaces: [], categories: [] }));
});

test('имя файла с датой', () => assert.equal(backupName(new Date(2026, 0, 5, 12).getTime()), 'ARNotepad_Backup_2026-01-05.zip'));

test('снимки: остаются 4 последних и по одному за 6 дней', () => {
  const noon = new Date(2026, 5, 20, 12).getTime(), rows = [];
  for (let day = 0; day < 10; day += 1) for (let hour = 0; hour < 6; hour += 1) rows.push({ id: `${day}-${hour}`, createdAt: noon - day * DAY - hour * HOUR });
  const gone = new Set(expiredSnapshots(rows)), kept = rows.filter((row) => !gone.has(row.id)).map((row) => row.id);
  assert.deepEqual(kept, ['0-0', '0-1', '0-2', '0-3', '1-0', '2-0', '3-0', '4-0', '5-0', '6-0']);
  assert.deepEqual(expiredSnapshots(rows.slice(0, 3)), []);
});

test('напоминание о копии', () => {
  const now = 100 * DAY, notes = [1, 2, 3].map((id) => ({ id, updatedAt: now - DAY }));
  assert.equal(needsExport({ notes, now }), true); assert.equal(needsExport({ notes: notes.slice(1), now }), false);
  assert.equal(needsExport({ notes, now, snoozedUntil: now + 1 }), false); assert.equal(needsExport({ notes, now, lastExportAt: now - 2 * DAY }), false);
  assert.equal(needsExport({ notes, now, lastExportAt: now - 20 * DAY }), true);
  assert.equal(needsExport({ notes: notes.map((n) => ({ ...n, updatedAt: 1 })), now, lastExportAt: now - 20 * DAY }), false);
});
