import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Читает проверяемый ресурс относительно теста. @param {string} path Путь. @returns {Buffer} Файл. */
function read(path) { return readFileSync(new URL(path, import.meta.url)); }

test('в клиенте и кеше нет инструментов разработчика', () => {
  const files = ['index.html', 'client.js', 'icons/icon.svg'];
  const worker = read('../../../sw.js').toString();
  const routes = read('../../../_redirects').toString();
  assert.match(routes, /^\/games\/castle\/tools\/\* +\/not-found 302\r?$/m);
  assert.doesNotMatch(worker, /castle\/(tools|tests)\/|budget\.json|castle\/(atlas|people|buildings|meadow|siege)\.png/);
  for (const file of files) {
    const data = read('../' + file);
    assert.doesNotMatch(data.toString(), /budget\.json|Отладка|Размер сборки|meadow\.png|buildings\.png|people\.png|siege\.png|tools\/dev|\/clock|\/lab\/|x-castle-session|CASTLE_KEY|atlas\.png|Поселение|zoomRange|jitterRange|Оборвать связь|Запросить снимок|delayedSocket/);
    assert.ok(worker.includes(`'/games/castle/${file}'`));
  }
});
