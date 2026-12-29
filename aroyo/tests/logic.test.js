import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { COLORS, DataError, normalizeAttachment, normalizeGroup, normalizeNote, safeUrl } from '../src/data/schema.js';
import { caption, hasContent, moveItem, rankSpaces, selectNotes } from '../src/features/notes/query.js';
import { EditorSession } from '../src/features/notes/editor-session.js';
import { Library } from '../src/features/library.js';

const note = (patch = {}) => normalizeNote({ id: 'n1', type: 'text', createdAt: 10, updatedAt: 10, ...patch });

test('заметка: лишнее отбрасывается, недостающее заполняется', () => {
  const clean = normalizeNote({ id: 'a', type: 'text', title: 'Раз\nдва', color: 'red', items: [1], evil: true });
  assert.equal(clean.title, 'Раз два');
  assert.equal(clean.color, COLORS[0]);
  assert.equal('items' in clean || 'evil' in clean, false);
  assert.throws(() => normalizeNote({ id: 'a', type: 'video' }), DataError);
  assert.throws(() => normalizeNote({ type: 'text' }), DataError);
  assert.throws(() => normalizeNote(null), DataError);
  assert.deepEqual(normalizeNote({ id: 'a', type: 'checklist', items: [{ id: 'i', text: 'хлеб', done: 'да' }, null, { text: 'x' }] }).items, [{ id: 'i', text: 'хлеб', done: false }]);
});

test('пространство без названия и вложение не картинкой не проходят', () => {
  assert.throws(() => normalizeGroup({ id: 'a', name: '  ' }), DataError);
  const png = new Blob(['x'], { type: 'image/png' }), html = new Blob(['x'], { type: 'text/html' });
  assert.throws(() => normalizeAttachment({ id: 'a', noteId: 'n', blob: html, thumb: png }), DataError);
  assert.equal(normalizeAttachment({ id: 'a', noteId: 'n', blob: png, thumb: png }).mime, 'image/png');
});

test('адрес: открываются только http и https', () => {
  assert.equal(safeUrl('example.com/a'), 'https://example.com/a');
  assert.equal(safeUrl(' http://example.com '), 'http://example.com/');
  assert.equal(safeUrl('example.com:8080/x'), 'https://example.com:8080/x');
  for (const bad of ['', 'просто слова', 'javascript:alert(1)', 'data:text/html,x', 'mailto:a@b.ru', 'слово', null]) assert.equal(safeUrl(bad), null, String(bad));
});

test('поиск: все слова, без регистра, ё как е, по пунктам и названиям', () => {
  const spaces = new Map([['s', { id: 's', name: 'Дача' }]]);
  const notes = [note({ id: '1', title: 'Ёлка', spaceId: 's' }), note({ id: '2', type: 'checklist', items: [{ id: 'i', text: 'Купить ёлку' }] }), note({ id: '3', title: 'елка', isArchived: true })];
  const find = (text, more) => selectNotes(notes, { text, ...more }, { spaces }).map((n) => n.id).sort();
  assert.deepEqual(find('ЕЛК'), ['1', '2']);
  assert.deepEqual(find('ёлку купить'), ['2']);
  assert.deepEqual(find('дача'), ['1']);
  assert.deepEqual(find('', { shelf: 'archive' }), ['3']);
});

test('сортировка: по названию безымянные в конце, числа по величине', () => {
  const notes = [note({ id: 'a' }), note({ id: 'b', title: 'План 10' }), note({ id: 'c', title: 'план 2' })];
  assert.deepEqual(selectNotes(notes, { sort: 'title' }).map((n) => n.id), ['c', 'b', 'a']);
});

test('подпись: название, иначе первая строка или адрес', () => {
  assert.deepEqual(caption(note({ title: 'Имя', content: 'текст' })), { title: 'Имя', rest: 'текст' });
  assert.deepEqual(caption(note({ content: '\nпервая\nвторая' })), { title: 'первая', rest: 'вторая' });
  assert.deepEqual(caption(note({ type: 'link', url: 'a.ru', content: 'о' })), { title: 'a.ru', rest: 'о' });
  assert.equal(caption(note()).title, '');
});

test('перестановка пунктов не выходит за края', () => {
  const list = ['a', 'b', 'c'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(moveItem(list, 2, -5), ['c', 'a', 'b']);
  assert.deepEqual(moveItem(list, 0, 99), ['b', 'c', 'a']);
  assert.deepEqual(list, ['a', 'b', 'c']);
});

test('пространства: свежие первыми, архив не считается', () => {
  const rows = rankSpaces([{ id: 'x', updatedAt: 1 }, { id: 'y', updatedAt: 5 }], [note({ spaceId: 'x', updatedAt: 9 }), note({ id: 'n2', spaceId: 'y', isArchived: true, updatedAt: 99 })]);
  assert.deepEqual(rows.map((r) => [r.space.id, r.count]), [['x', 1], ['y', 0]]);
});

/** Сессия с базой понарошку: пишет в Map, умеет ломаться. */
function session(options = {}) {
  const db = new Map(), log = []; const disk = { broken: false, db, log };
  const s = new EditorSession({
    note: note(options.note), isNew: options.isNew ?? true, attachment: options.attachment, delay: 5, now: () => 500,
    save: async (n, a) => { await null; if (disk.broken) throw new Error('диск'); db.set(n.id, n); log.push([n, a]); },
    remove: async (id) => { if (disk.broken) throw new Error('диск'); db.delete(id); },
  });
  return [s, disk];
}

test('редактор: пустая новая заметка не сохраняется, непустая — сохраняется сама', async () => {
  const [s, disk] = session();
  s.update({ color: COLORS[2] }); assert.equal(await s.close(), true); assert.equal(disk.db.size, 0);
  s.update({ title: 'Привет' }); await new Promise((r) => setTimeout(r, 40));
  assert.equal(disk.db.get('n1').title, 'Привет'); assert.equal(s.status, 'saved');
  s.update({ title: '' }); await s.close(); assert.equal(disk.db.size, 0);
});

test('редактор: правка во время записи не теряется', async () => {
  const [s, disk] = session();
  s.update({ title: 'а' }); const first = s.flush(); s.update({ title: 'аб' });
  await first; await s.flush();
  assert.equal(disk.db.get('n1').title, 'аб');
});

test('редактор: ошибка записи не даёт закрыть, повтор спасает текст', async () => {
  const [s, disk] = session(); disk.broken = true;
  s.update({ title: 'важное' }); assert.equal(await s.close(), false); assert.equal(s.status, 'error');
  assert.equal(await s.close(), false);
  disk.broken = false; assert.equal(await s.close(), true); assert.equal(disk.db.get('n1').title, 'важное');
});

test('редактор: отмена возвращает текст, время правки и картинку', async () => {
  const old = { id: 'a1' };
  const [s, disk] = session({ isNew: false, note: { type: 'image', title: 'было', attachmentId: 'a1' }, attachment: old });
  s.update({ title: 'стало', attachmentId: 'a2' }, { attachment: { id: 'a2' } }); await s.flush();
  assert.equal(await s.revert(), true);
  assert.equal(disk.db.get('n1').title, 'было'); assert.equal(disk.db.get('n1').updatedAt, 10);
  assert.equal(disk.log.at(-1)[1], old);
});

test('редактор: избранное не меняет время правки', () => {
  const [s] = session(); s.update({ isFavorite: true }, { touch: false }); assert.equal(s.note.updatedAt, 10);
});

test('библиотека: ссылка на удалённое пространство не сохраняется', async () => {
  const repo = { all: async () => [], save: async (x) => x, remove: async () => {} }, layouts = { all: async () => ({ layouts: [], placements: [] }) };
  let n = 0; const library = new Library({ notes: repo, spaces: repo, categories: repo, layouts }, { now: () => 7, uuid: () => `id${n += 1}` });
  await library.load();
  const space = await library.saveGroup('spaces', { name: 'Дом', color: COLORS[1] });
  const draft = library.draftNote('text', { spaceId: space.id }); assert.equal(draft.color, COLORS[1]);
  await library.saveNote(draft); await library.removeGroup('spaces', space.id);
  assert.equal(library.notes.get(draft.id).spaceId, null);
  assert.equal((await library.saveNote(draft)).spaceId, null);
  assert.equal(hasContent(draft), false);
});

test('все импорты и стили указывают на существующие файлы', () => {
  const root = new URL('../', import.meta.url), files = readdirSync(new URL('src/', root), { recursive: true }).map((f) => `src/${f.replaceAll('\\', '/')}`);
  for (const file of files.filter((f) => f.endsWith('.js'))) for (const [, path] of readFileSync(new URL(file, root), 'utf8').matchAll(/from\s*'(\.[^']+)'/g)) assert.ok(existsSync(new URL(path, new URL(file, root))), `${file}: ${path}`);
  if (existsSync(new URL('index.html', root))) for (const [, path] of readFileSync(new URL('index.html', root), 'utf8').matchAll(/(?:src|href)="([^"#:]+)"/g)) assert.ok(existsSync(new URL(path, root)), `index.html: ${path}`);
});
