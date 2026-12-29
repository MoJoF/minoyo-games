import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url), read = (file) => readFileSync(new URL(file, root), 'utf8');

test('sw.js: в списке все файлы приложения и ни одного лишнего', () => {
  const listed = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\n\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((file) => file !== './');
  const real = ['src/', 'icons/'].flatMap((dir) => readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath.replaceAll('\\', '/')}/${f.name}`.replace(/\/+/g, '/').replace(/^.*\/aroyo\//, '')));
  assert.deepEqual([...listed].sort(), ['manifest.json', ...real].sort());
});

test('manifest.json: значки существуют и нужного размера', () => {
  for (const { src, sizes, type } of JSON.parse(read('manifest.json')).icons) {
    assert.ok(existsSync(new URL(src, root)), src);
    if (type === 'image/png') { const png = readFileSync(new URL(src, root)); assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src); }
  }
});
