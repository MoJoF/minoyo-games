// Проверка в настоящем Chrome: node tests/browser/run.mjs [папка для снимков экрана]
// Четыре части (сценарии, копии и офлайн, телефоны, большие экраны) идут одновременно, у каждой свой Chrome с чистым профилем.
// Путь к браузеру, если он не нашёлся сам, — в переменной CHROME.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { unpackBackup } from '../../src/data/backup.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), SHOTS = process.argv[2], PART = process.env.PART;
if (!PART) {
  const codes = await Promise.all(['scenarios', 'backup', 'phones', 'large'].map((part) => new Promise((resolve) => { spawn(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, PART: part } }).on('close', resolve); })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((path) => path && existsSync(path));
if (!CHROME) throw new Error('Chrome не найден, укажите путь в переменной CHROME');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let network = 'on';   // off — соединение рвётся, hang — сервер молчит
const server = createServer((req, res) => {
  if (network === 'off') { req.socket.destroy(); return; }
  if (network === 'hang') return;
  if (req.url === '/favicon.ico') { res.writeHead(204).end(); return; }   // его просит страница с manifest.json
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/[\\/]$/, '/index.html'), file = join(ROOT, path);
  if (!file.startsWith(normalize(ROOT)) || !existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const URL_ = `http://localhost:${server.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), 'ar-notepad-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
let port;
for (let i = 0; i < 100 && !port; i += 1) { await sleep(100); try { [port] = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'); } catch { /* браузер ещё запускается */ } }
if (!port) throw new Error('Chrome не запустился');

/** Ждёт, пока доиграют анимации. Код для страницы. */
const SETTLED = 'await new Promise((r) => requestAnimationFrame(r)); await Promise.allSettled(document.getAnimations().map((a) => a.finished));';

const problems = [];
/** Вкладка с управлением по CDP. */
async function openTab(url = URL_, prepare = null) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(); let n = 0;
  await new Promise((resolve) => { ws.onopen = resolve; });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const { resolve, reject } = waiting.get(m.id); waiting.delete(m.id); if (m.error) reject(new Error(m.error.message)); else resolve(m.result); }
    if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { n += 1; waiting.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); });
  await Promise.all([send('Runtime.enable'), send('Page.enable'), send('Log.enable'), send('DOM.enable')]);
  const tab = {
    send,
    async eval(code) {
      const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async until(code, what = code) { for (let i = 0; i < 60; i += 1) { if (await tab.eval(`return Boolean(${code})`)) return; await sleep(50); } throw new Error(`Не дождались: ${what}`); },
    async size(width, height, mobile = width < 900) { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }); await send('Emulation.setTouchEmulationEnabled', { enabled: mobile }); },
    /** Настоящий щелчок мышью в середину элемента: заодно видно, не перекрыт ли он. */
    async click(selector) {
      const at = await tab.eval(`const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('Нет элемента ${selector.replace(/['"\\]/g, '')}'); el.scrollIntoView({ block: 'nearest' }); ${SETTLED} const b = el.getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2, hit = document.elementFromPoint(x, y); return { x, y, ok: el.contains(hit) || hit?.contains(el), hit: hit?.outerHTML.slice(0, 120) };`);
      assert.ok(at.ok, `${selector} перекрыт: ${at.hit}`);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
      await sleep(20);
    },
    type: (text) => send('Input.insertText', { text }),
    async key(key) { const code = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, Backspace: 8 }[key]; for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, ...(key === 'Enter' && type === 'keyDown' && { text: '\r' }) }); await sleep(30); },
    async go(to) { await send('Page.navigate', { url: to }); await tab.until("document.querySelector('.screen, .empty')", 'экран'); },
    async shot(name) { if (!SHOTS) return; mkdirSync(SHOTS, { recursive: true }); await tab.eval(SETTLED); writeFileSync(join(SHOTS, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); },
    texts: (selector) => tab.eval(`return [...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => el.textContent.trim())`),
    rows: (store) => tab.eval(`const db = await new Promise((ok) => { const r = indexedDB.open('ar-notepad'); r.onsuccess = () => ok(r.result); }); const rows = await new Promise((ok) => { const r = db.transaction('${store}').objectStore('${store}').getAll(); r.onsuccess = () => ok(r.result); }); db.close(); return rows.map((row) => ({ ...row, blob: row.blob?.size, thumb: row.thumb?.size }));`),
    close: () => send('Page.close').catch(() => {}),
  };
  await tab.size(390, 844); await prepare?.(tab); await tab.go(url);
  return tab;
}

let failed = 0;
async function check(name, run) {
  try { await run(); console.log(`✔ ${name}`); } catch (error) { failed += 1; console.log(`✖ ${name}\n  ${error.message}`); await t.shot(`ошибка-${PART}-${failed}`).catch(() => {}); }
}
const closed = "document.querySelector('.editor').hidden";
const create = async (type) => { await t.click('.create'); await t.click(`.create-menu button:nth-child(${['text', 'checklist', 'image', 'link'].indexOf(type) + 1})`); await t.until(`!${closed}`, 'редактор'); };
const done = async () => { await t.click('.editor-head .primary'); await t.until(closed, 'редактор закрылся'); };
const full = async () => { if (await t.eval("return document.querySelector('.editor').dataset.size") !== 'full') await t.click('.editor-head [aria-expanded]'); };

/** Оставляет базу такой, какой её создавала первая версия приложения. */
const oldDatabase = async (tab) => {
  await tab.send('Page.navigate', { url: `${URL_}manifest.json` }); await tab.until("document.readyState === 'complete' && location.pathname === '/manifest.json'");
  await tab.eval("const { openDatabase, transact, request } = await import('/src/data/db.js'), { MIGRATIONS } = await import('/src/data/migrations/index.js'); const db = await openDatabase({ migrations: MIGRATIONS.slice(0, 1) }); await transact(db, ['notes'], 'readwrite', ({ notes }) => request(notes.put({ id: 'old', type: 'text', title: 'Из прошлой версии', content: 'цела', color: '#A7B8FF', categoryId: null, spaceId: null, isFavorite: false, isArchived: false, createdAt: 5, updatedAt: 5 }))); db.close();");
};
const t = await openTab(URL_, PART === 'backup' ? oldDatabase : null);

if (PART === 'scenarios') {
await check('пустая главная', async () => { assert.deepEqual(await t.texts('.empty-title'), ['Здесь появятся ваши заметки']); await t.shot('01-пусто'); });

await check('пространство и категория создаются', async () => {
  await t.click('.nav [data-route="spaces"]'); await t.click('.screen-head .button'); await t.type('Дача'); await t.click('.dialog .colors label:nth-child(3)'); await t.click('.dialog .primary');
  await t.until("document.querySelector('.space')"); assert.equal((await t.rows('spaces'))[0].color, '#9FD8C4');
  await t.click('.nav [data-route="notes"]'); await t.eval("const s = document.querySelector('[data-key=category]'); s.value = 'manage'; s.dispatchEvent(new Event('change'));"); await t.click('.dialog-actions .button'); await t.type('Покупки'); await t.click('.dialog:last-of-type .primary');
  await t.until("document.querySelector('.manage-list .dot')"); await t.click('.dialog .primary');
});

await check('текстовая заметка сохраняется сама и переживает перезагрузку', async () => {
  await create('text'); await t.type('Позвонить мастеру насчёт крыши\nи спросить про сроки'); await t.until("document.querySelector('.editor-status').dataset.status === 'saved'"); await t.shot('02-редактор-свёрнут');
  await full(); await t.click('.editor-title'); await t.type('Крыша'); await t.click('.editor .colors label:nth-child(6)');
  await t.eval("const s = document.querySelector('[data-key=space]'); s.value = s.options[1].value; s.dispatchEvent(new Event('change'));"); await t.shot('03-редактор-весь'); await done();
  await t.go(`${URL_}#/notes`); await t.send('Page.reload'); await t.until("document.querySelector('.card')");
  const [note] = await t.rows('notes'); assert.equal(note.title, 'Крыша'); assert.equal(note.color, '#F5A88E'); assert.equal(note.spaceId, (await t.rows('spaces'))[0].id);
});

await check('список: Enter, отметка, перестановка клавишами и мышью, удаление', async () => {
  await create('checklist'); await t.type('Купить на выходных'); await t.click('.add-item');
  for (const [i, item] of ['доски', 'гвозди', 'краска'].entries()) { if (i) await t.key('Enter'); await t.type(item); }
  await t.click('.items li:nth-child(2) [type=checkbox]');
  await t.eval("document.querySelector('.items li:nth-child(3) .item-grip').focus()"); await t.key('ArrowUp'); await t.key('ArrowUp');
  const items = () => t.eval("return [...document.querySelectorAll('.item-text')].map((el) => el.value)"); assert.deepEqual(await items(), ['краска', 'доски', 'гвозди']);
  const spots = await t.eval("return [...document.querySelectorAll('.item-grip')].map((el) => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })");
  const mouse = (type, [x, y]) => t.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
  await mouse('mousePressed', spots[0]); await mouse('mouseMoved', spots[1]); await mouse('mouseMoved', spots[2]); await mouse('mouseReleased', spots[2]);
  assert.deepEqual(await items(), ['доски', 'гвозди', 'краска']);
  await t.click('.items li:nth-child(3) .item-text'); for (let i = 0; i < 7; i += 1) await t.key('Backspace');
  assert.deepEqual(await items(), ['доски', 'гвозди']); await t.shot('04-список'); await done();
  const note = (await t.rows('notes')).find((row) => row.type === 'checklist'); assert.deepEqual(note.items.map((i) => [i.text, i.done]), [['доски', false], ['гвозди', true]]);
});

await check('ссылка: чужая схема не открывается', async () => {
  await create('link'); await t.type('javascript:alert(1)'); assert.equal(await t.eval("return document.querySelector('.link-field a').hidden"), true);
  await t.eval("const i = document.querySelector('[type=url]'); i.value = ''; i.focus();"); await t.type('example.com/path'); assert.equal(await t.eval("return document.querySelector('.link-field a').href"), 'https://example.com/path'); await done();
});

await check('картинка: уменьшается, заменяется, отмена возвращает прежнюю', async () => {
  const pick = (w, h, color) => t.eval(`const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h}; const g = c.getContext('2d'); const f = g.createLinearGradient(0, 0, ${w}, ${h}); f.addColorStop(0, '${color}'); f.addColorStop(1, '#224'); g.fillStyle = f; g.fillRect(0, 0, ${w}, ${h}); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg')); const d = new DataTransfer(); d.items.add(new File([b], 'a.jpg', { type: 'image/jpeg' })); const i = document.querySelector('[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change'));`);
  await create('image'); await pick(4000, 3000, '#e96'); await t.until("document.querySelector('.editor-image').naturalWidth === 2560"); await t.type('Закат'); await done();
  await t.until("document.querySelector('.card-image')?.naturalWidth === 640", 'миниатюра');
  const [first] = await t.rows('attachments'); assert.equal(first.width, 2560);
  await t.click('.card:has(.card-image) .card-open'); await t.until(`!${closed}`); await pick(800, 600, '#6c9'); await t.until("document.querySelector('.editor-image').naturalWidth === 800"); await t.until("document.querySelector('.editor-status').dataset.status === 'saved'");
  assert.deepEqual((await t.rows('attachments')).map((a) => a.width), [800]);
  await full(); await t.click('.editor-actions .button'); await t.click('.dialog .danger'); await t.until(closed);
  const rows = await t.rows('attachments'); assert.deepEqual(rows.map((a) => [a.id, a.width, a.blob]), [[first.id, 2560, first.blob]]);
});

await check('не картинка: сообщение, заметка цела', async () => {
  await create('image'); await t.eval("const d = new DataTransfer(); d.items.add(new File(['x'], 'a.jpg', { type: 'image/jpeg' })); const i = document.querySelector('[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change'));");
  await t.until("document.querySelector('.toast.on')"); await done(); assert.equal((await t.rows('notes')).length, 4);
  const at = problems.findIndex((p) => p.startsWith('Картинка не подошла')); assert.ok(at >= 0); problems.splice(at, 1);
});

await check('пустая новая не остаётся, Escape и «Назад» закрывают', async () => {
  await create('text'); await t.key('Escape'); await t.until(closed);
  await create('text'); await t.type('Через назад'); await t.eval('history.back()'); await t.until(closed);
  const notes = await t.rows('notes'); assert.equal(notes.length, 5); assert.ok(notes.some((n) => n.content === 'Через назад'));
  assert.equal(await t.eval('return location.hash'), '#/notes');
});

await check('поиск, избранное, архив, вид списком', async () => {
  await t.click('.search input'); await t.type('дача'); assert.equal((await t.texts('.card')).length, 1); assert.equal(await t.eval("return document.activeElement.type"), 'search');
  await t.type(' ыыы'); assert.deepEqual(await t.texts('.empty-title'), ['Ничего не нашлось']); await t.click('.empty .button'); assert.equal((await t.texts('.card')).length, 5);
  await t.click('.card:nth-child(2) .card-star'); await t.click('.segmented label:nth-child(2)'); assert.equal((await t.texts('.card')).length, 1);
  await t.click('.card-open'); await t.until(`!${closed}`); await full(); await t.click('.editor-actions .button:nth-child(2)'); await done(); assert.equal((await t.texts('.card')).length, 0);
  await t.click('.segmented label:nth-child(3)'); assert.equal((await t.texts('.card')).length, 1);
  await t.click('.card-open'); await t.until(`!${closed}`); await full(); await t.click('.editor-actions .button:nth-child(2)'); await done(); await t.click('.segmented label:nth-child(1)');
  await t.shot('05-заметки'); await t.click('[data-key=view]'); await t.shot('06-списком'); await t.click('[data-key=view]');
});

await check('две вкладки видят правки друг друга', async () => {
  const other = await openTab(`${URL_}#/notes`); assert.equal((await other.texts('.card')).length, 5);
  await t.send('Page.bringToFront'); await create('text'); await t.type('Из первой вкладки'); await done(); await other.until("document.querySelectorAll('.card').length === 6"); await other.close();
});

await check('сбой записи: редактор не закрывается, текст цел', async () => {
  await create('text'); await t.eval("window.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('нет места', 'QuotaExceededError'); };");
  await t.type('Важное'); await t.click('.editor-head .primary'); await t.until("document.querySelector('.editor-status').dataset.status === 'error'"); assert.equal(await t.eval(`return ${closed}`), false); await t.shot('07-сбой');
  await t.eval('IDBObjectStore.prototype.put = window.realPut;'); await done(); assert.ok((await t.rows('notes')).some((n) => n.content === 'Важное'));
  for (let i = problems.length - 1; i >= 0; i -= 1) if (problems[i].startsWith('Заметка не сохранилась')) problems.splice(i, 1);
});

await check('удаление заметки убирает картинку, удаление пространства оставляет заметки', async () => {
  await t.click('.card:has(.card-image) .card-open'); await t.until(`!${closed}`); await full(); await t.click('.editor-actions .danger'); await t.click('.dialog .danger'); await t.until(closed); assert.equal((await t.rows('attachments')).length, 0);
  const before = (await t.rows('notes')).length; await t.click('.nav [data-route="spaces"]'); await t.shot('08-пространства'); await t.click('.space'); assert.equal((await t.texts('.card')).length, 1);
  await create('text'); await t.type('В пространстве'); await done(); assert.equal((await t.texts('.card')).length, 2); await t.shot('09-пространство');
  await t.click('.screen-head .icon-button:nth-child(4)'); await t.click('.dialog .danger'); await t.until("location.hash === '#/spaces'");
  const notes = await t.rows('notes'); assert.equal(notes.length, before + 1); assert.ok(notes.every((n) => n.spaceId === null));
});

await check('тема переключается и запоминается', async () => {
  await t.click('.nav [data-route="settings"]'); await t.click('.segmented label:nth-child(3)'); await t.shot('10-настройки'); await t.send('Page.reload'); await t.until("document.documentElement.dataset.theme === 'dark'");
});

} else if (PART === 'backup') {
const downloads = join(profile, 'загрузки'); mkdirSync(downloads); await t.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
const settings = async () => { await t.eval("location.hash = '#/settings'"); await t.until("document.querySelector('.pane .manage-list li')"); };
const choose = async (path) => { const { root } = await t.send('DOM.getDocument'), { nodeId } = await t.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.pane [type=file]' }); await t.send('DOM.setFileInputFiles', { nodeId, files: [path] }); };
const titles = async () => (await t.rows('notes')).map((n) => n.title).sort();
const picture = "const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 300, 200); const b = await new Promise((r) => c.toBlob(r, 'image/png')); const d = new DataTransfer(); d.items.add(new File([b], 'a.png', { type: 'image/png' })); const i = document.querySelector('.editor [type=file]'); i.files = d.files; i.dispatchEvent(new Event('change'));";
let saved;

await check('база прошлой версии обновилась, заметка цела, снимок сделан сам', async () => {
  assert.deepEqual(await t.texts('.card-title'), ['Из прошлой версии']); await settings(); await t.until("document.querySelectorAll('.pane .manage-list button').length === 1");
});

await check('напоминание о копии появляется и ведёт в настройки', async () => {
  await t.eval("location.hash = '#/home'"); assert.equal((await t.texts('.reminder')).length, 0);
  await create('image'); await t.eval(picture); await t.until("document.querySelector('.editor-status').dataset.status === 'saved'"); await t.type('Фото'); await done();
  await create('text'); await t.click('.editor-title'); await t.type('Третья'); await done(); await t.until("document.querySelector('.reminder')"); await t.shot('13-напоминание'); await t.click('.reminder a'); await t.until("location.hash === '#/settings'");
});

await check('копия скачивается и читается', async () => {
  await t.click('.pane .button.primary'); for (let i = 0; i < 60 && !saved; i += 1) { await sleep(50); saved = readdirSync(downloads).find((f) => /^ARNotepad_Backup_\d{4}-\d\d-\d\d\.zip$/.test(f)); }
  assert.ok(saved, 'файл не появился'); saved = join(downloads, saved); await sleep(100);
  const data = await unpackBackup(new Blob([readFileSync(saved)])); assert.deepEqual(data.notes.map((n) => n.title).sort(), ['Из прошлой версии', 'Третья', 'Фото']); assert.equal(data.attachments[0].width, 300);
  await t.until("document.querySelector('.pane .muted').textContent.startsWith('Последняя копия')"); await t.shot('14-настройки'); await t.eval("location.hash = '#/home'"); await sleep(50); assert.equal((await t.texts('.reminder')).length, 0);
});

await check('объединение: удалённое возвращается, более поздняя правка побеждает', async () => {
  await t.eval("location.hash = '#/notes'"); await t.until("document.querySelector('.card-image')");
  await t.click('.card:has(.card-image) .card-open'); await t.until(`!${closed}`); await full(); await t.click('.editor-actions .danger'); await t.click('.dialog .danger'); await t.until(closed); assert.equal((await t.rows('attachments')).length, 0);
  await t.eval("[...document.querySelectorAll('.card-open')].find((el) => el.textContent.includes('Третья')).click()"); await t.until(`!${closed}`); await t.click('.editor-title'); await t.type(' поправленная'); await done();
  await settings(); await choose(saved); await t.until("document.querySelector('.choice')"); await t.shot('15-загрузка'); await t.click('.choice'); await t.until("document.querySelector('.toast.on')");
  const now = await titles(); assert.equal(now.length, 3); assert.ok(now.includes('Фото') && now.some((x) => x.includes('поправленная')), now.join()); assert.equal((await t.rows('attachments')).length, 1);
});

await check('сбой снимка: замена отменяется, заметки целы', async () => {
  const before = await titles(); await t.eval("window.realPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'backupSnapshots') throw new DOMException('нет места', 'QuotaExceededError'); return window.realPut.apply(this, a); };");
  await choose(saved); await t.until("document.querySelector('.choice')"); await t.click('.choice.danger'); await t.until("document.querySelector('.toast').textContent.includes('кончилось место')"); await t.eval('IDBObjectStore.prototype.put = window.realPut;');
  assert.deepEqual(await titles(), before); const at = problems.findIndex((p) => p.includes('нет места')); assert.ok(at >= 0); problems.splice(at, 1);
});

await check('замена и возврат к снимку вместе с картинкой', async () => {
  await choose(saved); await t.until("document.querySelector('.choice')"); await t.click('.choice.danger'); await t.until("document.querySelector('.toast').textContent.includes('Загружено')"); assert.deepEqual(await titles(), ['Из прошлой версии', 'Третья', 'Фото']);
  await t.eval("location.hash = '#/notes'"); await t.until("document.querySelector('.card-image')"); await t.click('.card:has(.card-image) .card-open'); await t.until(`!${closed}`); await full(); await t.click('.editor-actions .danger'); await t.click('.dialog .danger'); await t.until(closed);
  assert.equal((await t.rows('attachments')).length, 1, 'картинка нужна снимку'); await settings(); await t.until("document.querySelectorAll('.pane .manage-list button').length === 2"); await t.shot('16-снимки');
  await t.click('.pane .manage-list button'); await t.click('.dialog .danger'); await t.until("document.querySelector('.toast').textContent.includes('возвращены')");
  assert.ok((await titles()).some((x) => x.includes('поправленная'))); await t.eval("location.hash = '#/notes'"); await t.until("document.querySelector('.card-image')?.naturalWidth === 300");
});

await check('чужой файл не загружается', async () => { await settings(); await choose(join(ROOT, 'package.json')); await t.until("document.querySelector('.toast').textContent.includes('не копия')"); assert.equal((await t.rows('notes')).length, 3); });

await check('без интернета приложение открывается, заметки пишутся', async () => {
  await t.eval('await navigator.serviceWorker.ready'); await t.until('navigator.serviceWorker.controller'); assert.equal((await t.eval("return (await (await caches.open((await caches.keys())[0])).keys()).length")) >= 30, true);
  network = 'off'; server.closeAllConnections(); await t.go(`${URL_}#/home`); await t.send('Page.reload'); await t.until("document.querySelectorAll('.card').length === 3"); await create('text'); await t.type('Без сети'); await done(); assert.equal((await t.rows('notes')).length, 4);
});

await check('при зависшей связи открывается за несколько секунд', async () => {
  network = 'hang'; const from = Date.now(); await t.send('Page.reload'); await sleep(200);
  while (!await t.eval("return document.querySelectorAll('.card').length === 4").catch(() => false)) { assert.ok(Date.now() - from < 8000, 'дольше 8 секунд'); await sleep(100); }
  network = 'on'; server.closeAllConnections();
  // Обрывы сети браузер сам пишет в консоль: в этих двух проверках они и нужны
  for (let i = problems.length - 1; i >= 0; i -= 1) if (problems[i].includes('net::ERR_') || problems[i].includes('Работа без интернета')) problems.splice(i, 1);
});
} else {
// Неудобные данные: длинные слова, много пунктов, пустые названия, все цвета
await t.eval(`const db = await new Promise((ok) => { const r = indexedDB.open('ar-notepad'); r.onsuccess = () => ok(r.result); });
  const { COLORS } = await import('./src/data/schema.js'), tx = db.transaction(['notes', 'spaces', 'categories'], 'readwrite'), long = 'Рентгеноэлектрокардиографического'.repeat(3);
  const base = { description: '', createdAt: 1, updatedAt: 1 };
  tx.objectStore('spaces').put({ ...base, id: 's1', name: 'Ремонт на кухне', description: 'Сметы, мастера, сроки', color: COLORS[4] }); tx.objectStore('spaces').put({ ...base, id: 's2', name: long.slice(0, 80), color: COLORS[2] }); tx.objectStore('categories').put({ ...base, id: 'c1', name: 'Покупки', color: COLORS[1] });
  const add = (i, note) => tx.objectStore('notes').put({ id: 'n' + i, type: 'text', title: '', content: '', color: COLORS[i % 8], categoryId: null, spaceId: null, isFavorite: false, isArchived: false, createdAt: 1000 - i, updatedAt: 1e12 - i, ...note });
  add(0, { title: 'Замеры', content: 'Стена у окна 2,74 м\\nНиша под холодильник 61 см\\nВысота фартука 58 см', spaceId: 's1', isFavorite: true });
  add(1, { type: 'checklist', title: 'Заказать до пятницы', items: ['Столешница', 'Смеситель', 'Вытяжка', 'Плитка', 'Затирка', 'Плинтус'].map((text, n) => ({ id: 'i' + n, text, done: n < 2 })), spaceId: 's1', categoryId: 'c1', isFavorite: true });
  add(2, { type: 'link', title: 'Фасады, которые понравились', url: 'https://example.com/' + 'a'.repeat(200) }); add(3, { content: 'Спросить у Нины рецепт пирога' }); add(4, { title: long, content: long, spaceId: 's2' });
  for (let i = 5; i < 160; i += 1) add(i, { title: 'Заметка ' + i, content: 'Текст '.repeat(i % 40) });
  await new Promise((ok) => { tx.oncomplete = ok; }); db.close();`);
await t.send('Page.reload'); await t.until("document.querySelector('.card')");

const SIZES = { phones: [[320, 568, 'dark'], [390, 844, 'light'], [844, 390, 'dark']], large: [[820, 1180, 'light'], [1440, 900, 'light'], [1441, 900, 'dark']] };
for (const [w, h, theme] of SIZES[PART]) await check(`${w}×${h}: ничего не вылезает за край`, async () => {
  await t.size(w, h); await t.eval(`document.documentElement.dataset.theme = '${theme}'`);
  for (const hash of ['home', 'notes', 'spaces', 'space/s2', 'settings']) {
    await t.eval(`location.hash = '#/${hash}'; await new Promise((r) => setTimeout(r, 50)); ${SETTLED}`);
    const wide = await t.eval("return [...document.querySelectorAll('#view *, .nav *')].filter((el) => { const b = el.getBoundingClientRect(); return b.width && !el.closest('svg') && (b.right > innerWidth + 1 || b.left < -1); }).slice(0, 3).map((el) => el.outerHTML.slice(0, 90)).concat(document.documentElement.scrollWidth > innerWidth ? ['прокрутка вбок'] : [])");
    assert.deepEqual(wide, [], hash); await t.shot(`размер-${w}-${hash.replace('/', '-')}`);
  }
  await create('checklist'); await t.eval(SETTLED);
  assert.ok(await t.eval("const b = document.querySelector('.editor').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 0.5 && b.top >= 0 && b.bottom <= innerHeight + 0.5"), 'редактор'); await full(); await t.shot(`размер-${w}-редактор`); await done();
});

await check('длинный список открывается частями', async () => {
  await t.eval("location.hash = '#/notes'"); await t.until("document.querySelectorAll('.card').length === 100"); await t.click('.more'); assert.equal((await t.texts('.card')).length, 160);
});
}

await check(`ошибок в консоли нет (${PART})`, async () => assert.deepEqual(problems, []));

await t.send('Browser.close').catch(() => {}); server.closeAllConnections(); server.close(); chrome.kill();
await sleep(500); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { console.log(`Не удалось убрать временный профиль: ${profile}`); }
console.log(`${PART}: ${failed ? `не прошло ${failed}` : 'всё прошло'}`);
process.exit(failed ? 1 : 0);
