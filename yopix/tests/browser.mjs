// Проверка редактора в настоящем браузере: node yopix/tests/browser.mjs [папка для снимков]
// Нужен Playwright с Chromium. В CI не входит: там проверяется логика (tests/*.test.js).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = fileURLToPath(new URL('../../', import.meta.url)), shots = process.argv[2];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp' };

const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html');
  try {
    const body = await readFile(join(site, path));
    response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
const url = `http://localhost:${server.address().port}/yopix/`, browser = await chromium.launch({ env: { ...process.env, LC_ALL: 'C.UTF-8' } });

/** Открывает редактор. Любая ошибка в консоли проваливает проверку. */
async function open({ context: given, ...options } = {}) {
  const context = given ?? await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU', serviceWorkers: 'block', ...options });
  const page = await context.newPage(), problems = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  await page.goto(url);
  await page.waitForSelector('body.ready');
  /** Точка на экране посреди пикселя рисунка. */
  const at = (x, y) => page.evaluate(([cx, cy]) => {
    const { view } = window.yopix.workspace.current, box = document.getElementById('canvas').getBoundingClientRect();
    return [box.left + (view.x + (cx + 0.5) * view.zoom) / devicePixelRatio, box.top + (view.y + (cy + 0.5) * view.zoom) / devicePixelRatio];
  }, [x, y]);
  /** Проводит мышью через пиксели. */
  const drag = async (points, button = 'left') => {
    await page.mouse.move(...await at(...points[0]));
    await page.mouse.down({ button });
    for (const point of points.slice(1)) await page.mouse.move(...await at(...point), { steps: 4 });
    await page.mouse.up({ button });
  };
  const info = () => page.evaluate(() => window.yopix.workspace.current.info);
  const pixel = (x, y) => page.evaluate(([px, py]) => { const p = window.yopix.workspace.current; return [...p.compose(p.frame, { x: px, y: py, width: 1, height: 1 })].join(); }, [x, y]);
  return { page, context, at, drag, info, pixel, problems };
}

/** Настоящий сервер YoPix с пустым хранилищем. null, если он не собран: cargo build в server/yopix/. */
async function startServer() {
  const program = join(site, 'server/yopix/target/debug/yopix-server');
  if (!await access(program).then(() => true, () => false)) return null;
  const data = await mkdtemp(join(tmpdir(), 'yopix-')), port = 20000 + Math.floor(Math.random() * 20000), token = 'browser-test-token-browser-test';
  let child;
  const run = async () => {
    child = spawn(program, { env: { PORT: port, BIND: '127.0.0.1', DATA_DIR: data, YOPIX_TOKEN: token, ALLOWED_ORIGINS: 'http://localhost:*', RUST_LOG: 'warn' }, stdio: ['ignore', 'inherit', 'inherit'] });
    for (let i = 0; i < 100; i++) {
      if (await fetch(`http://127.0.0.1:${port}/healthz`).then((r) => r.ok, () => false)) return;
      await sleep(50);
    }
    throw new Error('сервер не запустился');
  };
  const kill = () => new Promise((done) => { child.once('exit', done); child.kill(); });
  await run();
  const address = `http://127.0.0.1:${port}`;
  const ask = async (method, path, body) => (await fetch(`${address}/api/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'X-Client': 'claude' }, body: body && JSON.stringify(body) })).json();
  return { address, token, ask, run, kill, stop: async () => { await kill(); await rm(data, { recursive: true }); } };
}

const checks = {
  async 'сервер: перенос, чужие правки, обрыв связи, столкновение'() {
    const remote = await startServer();
    if (!remote) { console.log('  пропущено: сервер не собран'); return []; }
    try {
      const { page, context, drag, pixel, info, problems } = await open();
      const menu = async (name) => { await page.click('button[aria-label^="Меню"]'); await page.click(`.menu-item:has-text("${name}")`); };
      const state = (text) => page.waitForFunction((wanted) => document.querySelector('.kept').textContent === wanted, text);
      const only = async () => (await remote.ask('GET', '/projects'))[0];
      await drag([[3, 3], [9, 3]]);
      await menu('Сервер…');
      await page.fill('dialog input[type=url]', remote.address);
      await page.fill('dialog input[type=password]', 'не тот токен'.replace(/[^ -~]/g, 'x'));
      await page.click('dialog button[type=submit]');
      await page.waitForFunction(() => document.querySelector('dialog .hint').textContent === 'Неверный токен');
      problems.length = 0;                               // браузер сам пишет в консоль о каждом отказе сервера
      await page.fill('dialog input[type=password]', remote.token);
      await page.click('dialog button[type=submit]');
      await page.waitForSelector('dialog', { state: 'detached' });
      await menu('Перенести на сервер');
      await state('На сервере');
      await drag([[3, 5], [9, 5]]);
      await state('На сервере');
      const one = await only();
      const draw = async (points, color) => remote.ask('POST', `/projects/${one.id}/commands`, { revision: (await only()).revision, commands: [{ type: 'draw_path', layer: 2, frame: 1, points, color }] });

      await draw([[20, 20], [30, 20]], '#00ff00');       // рисует Claude
      await page.waitForFunction(() => window.yopix.workspace.current.colorAt([25, 20])[1] === 255);
      await page.keyboard.press('Control+z');            // а отменить может и человек
      await state('На сервере');
      assert.equal(await pixel(25, 20), '0,0,0,0');
      if (shots) await page.screenshot({ path: join(shots, 'server.png') });

      await remote.kill();
      await drag([[3, 9], [9, 9]]);
      await state('Нет связи с сервером, правки ждут');
      await page.waitForFunction(() => window.yopix.workspace.current.saved === 'saved');
      await page.reload();                               // очередь переживает перезагрузку страницы
      await page.waitForSelector('body.ready');
      assert.equal(await pixel(5, 9), '43,33,55,255');
      await remote.run();
      await state('На сервере');
      const doc = await remote.ask('GET', `/projects/${one.id}`);
      assert.equal(doc.revision, (await only()).revision);

      await context.setOffline(true);
      await drag([[3, 12], [9, 12]]);
      await draw([[3, 12], [9, 12]], '#ff0000');
      await context.setOffline(false);
      await page.waitForFunction(() => window.yopix.workspace.projects.length === 2);
      await state('На сервере');
      assert.equal(await pixel(5, 12), '255,0,0,255', 'на сервере вариант Claude');
      assert.match(await page.textContent('#tabs'), /мой вариант/);
      assert.equal(await page.evaluate(() => window.yopix.workspace.projects[1].colorAt([5, 12]).join()), '43,33,55,255', 'мой вариант рядом');

      const other = await open({ context: await browser.newContext({ viewport: { width: 1000, height: 700 }, locale: 'ru-RU', serviceWorkers: 'block' }) });
      await other.page.evaluate(([address, token]) => window.yopix.cloud.connect(address, token), [remote.address, remote.token]);
      await other.page.keyboard.press('Control+Shift+O');
      await other.page.click('.library:last-of-type .library-open');
      await other.page.waitForFunction(() => window.yopix.workspace.current.sync?.state === 'synced');
      assert.equal(await other.pixel(5, 12), '255,0,0,255');
      await other.drag([[40, 40], [50, 40]]);
      await page.waitForFunction(() => window.yopix.workspace.current.colorAt([45, 40])[3] === 255);
      await remote.ask('DELETE', `/projects/${one.id}`);
      await page.waitForFunction(() => !window.yopix.workspace.current.sync);
      assert.equal((await info()).width, 64);
      const usual = /Failed to load resource|ERR_/;       // обрыв связи мы устроили сами
      return [...problems, ...other.problems].filter((text) => !usual.test(text));
    } finally {
      await remote.stop();
    }
  },

  async 'мышь: рисование, правая кнопка, отмена, приближение'() {
    const { page, drag, info, pixel, problems } = await open();
    await drag([[3, 3], [20, 3]]);
    await drag([[3, 5], [9, 5]], 'right');
    assert.equal(await pixel(10, 3), '43,33,55,255');
    assert.equal(await pixel(5, 5), '246,237,212,255');
    await page.keyboard.press('Control+z');
    assert.deepEqual([(await info()).undo, await pixel(5, 5)], [1, '0,0,0,0']);
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await pixel(5, 5), '246,237,212,255');
    const zoom = () => page.evaluate(() => window.yopix.workspace.current.view.zoom), before = await zoom();
    await page.mouse.wheel(0, -100);
    assert.ok(await zoom() > before);
    if (shots) await page.screenshot({ path: join(shots, 'mouse.png') });
    return problems;
  },

  async 'инструменты: спрайт от начала до конца'() {
    const { page, drag, at, info, pixel, problems } = await open();
    const tool = (letter) => page.keyboard.press(letter), click = async (x, y, options) => page.mouse.click(...await at(x, y), options);
    const color = async (value) => { await page.fill('.hex', value); await page.press('.hex', 'Tab'); };
    await color('#649449');
    await tool('o');
    await drag([[10, 14], [53, 51]]);                       // тело контуром
    await tool('g');
    await click(30, 30);                                    // заливка внутри
    assert.equal(await pixel(30, 30), '100,148,73,255');
    assert.equal(await pixel(2, 2), '0,0,0,0', 'заливка не вытекла');
    await tool('b');
    await color('2b2137');
    await page.click('.options button[aria-label^="Зеркало слева"]');
    await click(20, 25);                                    // глаза сразу оба
    assert.deepEqual([await pixel(20, 25), await pixel(43, 25)], ['43,33,55,255', '43,33,55,255']);
    await page.click('.options button[aria-label^="Зеркало слева"]');
    await tool('p');
    for (const point of [[26, 38], [38, 38], [32, 44]]) await click(...point);
    await page.keyboard.press('Enter');
    assert.equal(await pixel(32, 38), '43,33,55,255');
    await tool('e');
    await click(32, 38);
    assert.equal(await pixel(32, 38), '0,0,0,0');
    await page.keyboard.press('Control+z');

    await tool('m');
    await drag([[18, 23], [22, 27]]);                       // глаз рамкой
    await drag([[20, 25], [25, 25]]);                       // тянем за выделение: пиксели едут
    await page.keyboard.press('ArrowDown');
    assert.equal(await pixel(25, 26), '100,148,73,255', 'пока подняты, документ прежний');
    await page.keyboard.press('Enter');
    assert.deepEqual([await pixel(25, 26), await pixel(20, 25)], ['43,33,55,255', '0,0,0,0']);
    await page.keyboard.press('Control+c');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+v');
    await page.keyboard.press('Shift+ArrowLeft');           // такого сочетания нет: ничего не случилось
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    assert.equal(await pixel(25, 25), '43,33,55,255');
    await page.keyboard.press('Alt+x');
    await tool('i');
    await click(30, 30);
    assert.equal(await page.inputValue('.hex'), '#649449', 'пипетка');
    if (shots) await page.screenshot({ path: join(shots, 'sprite.png') });

    await page.click('button[aria-label="Меню"]');
    await page.click('.menu-item:has-text("Растянуть картинку")');
    await page.click('.sizes button:has-text("×2")');
    await page.click('button[type=submit]');
    await page.waitForSelector('dialog', { state: 'detached' });
    assert.deepEqual([(await info()).width, await pixel(51, 51)], [128, '43,33,55,255']);
    return problems;
  },

  async 'профессиональные инструменты: группы, градиент, тени, кисть, ручки, без шва'() {
    const { page, drag, at, info, pixel, problems } = await open();
    const menu = async (name, label = 'Меню') => { await page.click(`button[aria-label="${label}"]`); await page.click(`.menu:popover-open .menu-item:has-text("${name}")`); };
    const submit = async () => { await page.click('button[type=submit]'); await page.waitForSelector('dialog', { state: 'detached' }); };
    const swatch = (color) => page.locator(`.swatch[data-color="${color}"]`);
    // Ряд цветов кнопкой: четыре зелёных. Градиент и тени берут его.
    await page.click('button[aria-label^="Ряд цветов"]');
    await swatch('#3c6b45').click();
    await swatch('#d3dc86').click();
    await page.keyboard.press('t');
    await page.selectOption('[name=dither]', 'bayer4');
    await drag([[4, 4], [60, 60]]);
    assert.deepEqual([await pixel(0, 0), await pixel(63, 63)], ['60,107,69,255', '211,220,134,255']);
    await page.keyboard.press('j');
    await drag([[0, 1], [0, 0]]);
    assert.equal(await pixel(0, 0), '100,148,73,255', 'тень сдвинула пиксель на один цвет');
    await drag([[0, 1], [0, 0]], 'right');
    assert.equal(await pixel(0, 0), '60,107,69,255', 'правая кнопка вернула');

    await page.selectOption('[name=blend]', 'multiply');
    await page.keyboard.press('Shift+N');
    await page.keyboard.press('u');
    await page.selectOption('[name=dither]', 'none');
    await page.click('.options button[aria-label="С заливкой"]');
    await drag([[10, 10], [19, 15]]);
    await page.keyboard.press('Shift+O');
    await submit();
    assert.equal(await pixel(9, 12), '43,33,55,255', 'обводка');
    await page.keyboard.press('Control+z');
    // Ручки: тянем угол, потом поворачиваем.
    await page.keyboard.press('m');
    await drag([[10, 10], [19, 15]]);
    await page.keyboard.press('v');
    const corner = async (x, y) => { const [px, py] = await at(x, y), zoom = await page.evaluate(() => window.yopix.workspace.current.view.zoom); return [px - zoom / 2, py - zoom / 2]; };
    const pull = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 5 }); await page.mouse.up(); };
    await pull(await corner(20, 16), await corner(30, 22));
    const place = () => page.evaluate(() => window.yopix.workspace.current.selection.floating.place);
    assert.deepEqual([(await place()).width, (await place()).height], [20, 12]);
    const top = await corner(20, 10);
    if (shots) await page.screenshot({ path: join(shots, 'handles.png') });
    await pull([top[0], top[1] - 26], [top[0] + 200, (await corner(20, 16))[1]]);
    assert.equal((await place()).angle, 90);
    await page.keyboard.press('Enter');
    assert.deepEqual([await pixel(20, 7), await pixel(11, 15)], ['43,33,55,255', await pixel(11, 15)]);
    await page.keyboard.press('Control+b');                 // кисть из выделенного
    assert.equal(await page.textContent('.option-tool'), 'Кисть-картинка');
    await page.keyboard.press('Control+d');

    await page.keyboard.press('Control+g');
    assert.equal(await page.locator('.layer').count(), 3);
    await page.click('button[aria-label="Группа: Группа 1"]');
    assert.equal(await page.locator('.layer').count(), 2, 'свёрнута');
    await page.keyboard.press('b');
    await drag([[1, 1], [2, 1]]);
    await page.waitForSelector('#toast.bad:has-text("Это группа")');
    await page.keyboard.press('Control+e');
    assert.deepEqual((await info()).layers.map((layer) => layer.kind), ['paint', 'paint'], 'группа сведена в слой');

    await page.keyboard.press('q');
    await page.click('.options button[aria-label^="По точкам"]');
    for (const point of [[40, 40], [50, 40], [50, 50]]) await page.mouse.click(...await at(...point));
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.yopix.workspace.current.selection.contains([49, 45])), true, 'лассо по точкам');
    await page.keyboard.press('Control+d');
    await page.keyboard.press('y');
    await page.fill('.options textarea', 'Да');
    await page.mouse.click(...await at(40, 40));
    assert.equal(await pixel(42, 40), '43,33,55,255', 'надпись');
    await page.keyboard.press('b');
    await menu('Без шва слева направо');
    await page.click('.options button[aria-label^="Ровная"]');
    await drag([[60, 30], [68, 30]]);
    assert.deepEqual([await pixel(62, 30), await pixel(3, 30)], ['43,33,55,255', '43,33,55,255'], 'мазок перешёл через край');
    if (shots) await page.screenshot({ path: join(shots, 'pro.png') });
    await menu('Цветовой режим', 'Палитра');
    await page.selectOption('dialog [name=mode]', 'indexed');
    await submit();
    assert.ok((await info()).mode.indexed);
    await menu('Готовые палитры', 'Палитра');
    if (shots) await page.screenshot({ path: join(shots, 'presets.png') });
    await page.click('.preset:has-text("Четыре зелёных")');
    await submit();
    assert.equal((await info()).palette.length, 5);
    assert.equal(await pixel(62, 30), '31,43,28,255', 'рисунок перешёл на новую палитру');
    await page.keyboard.press('Backquote');
    assert.equal(await page.isVisible('#side'), false);
    await page.keyboard.press('Backquote');
    await menu('Панели слева');
    await menu('Для анимации');
    if (shots) await page.screenshot({ path: join(shots, 'left.png') });
    return problems;
  },

  async 'анимация: кадры, теги, проигрывание, соседние кадры'() {
    const { page, drag, pixel, info, problems } = await open();
    const project = (what) => page.evaluate((what) => { const p = window.yopix.workspace.current; return what === 'cells' ? p.cells : p[what]; }, what);
    const cell = (layer, frame) => page.evaluate(([layer, frame]) => {
      const box = document.querySelector('.timeline-grid').getBoundingClientRect(), name = 120, size = 24, head = 40;
      return [box.left + name + (frame + 0.5) * size, box.top + head + (layer + 0.5) * size];
    }, [layer, frame]);
    const dragCell = async (from, to, modifier) => {
      if (modifier) await page.keyboard.down(modifier);
      await page.mouse.move(...await cell(...from));
      await page.mouse.down();
      await page.mouse.move(...await cell(...to), { steps: 3 });
      await page.mouse.up();
      if (modifier) await page.keyboard.up(modifier);
    };
    await drag([[4, 4], [8, 4]]);
    await page.keyboard.press('Shift+D');
    await page.keyboard.press('Shift+D');
    await page.keyboard.press('Shift+F');
    assert.equal((await info()).frames.length, 4);
    await dragCell([0, 0], [0, 3]);                          // содержимое первого кадра уехало в четвёртый
    assert.deepEqual((await info()).cels.map((one) => (one.frame)).length, 3);
    assert.equal(await pixel(4, 4), '43,33,55,255');
    await dragCell([0, 3], [0, 0], 'Control');               // и скопировано обратно
    assert.equal((await info()).cels.length, 4);
    await page.mouse.click(...await cell(0, 1));
    await page.keyboard.down('Shift');
    await page.mouse.click(...await cell(0, 2));
    await page.keyboard.up('Shift');
    assert.equal((await project('cells')).frames.length, 2);
    await page.click('button[aria-label="Кадры и клетки"]');
    await page.click('.menu-item:has-text("Связать")');
    assert.equal(await page.locator('.cel.linked').count(), 2);
    await page.click('button[aria-label="Кадры и клетки"]');
    await page.click('.menu-item:has-text("Новый тег")');
    await page.fill('[name=name]', 'Шаг');
    await page.selectOption('[name=direction]', 'ping_pong');
    await page.fill('[name=repeat]', '2');
    await page.click('button[type=submit]');
    assert.equal(await page.textContent('.tag'), 'Шаг');
    assert.deepEqual((await info()).tags.map(({ from, to }) => [from, to]), [(await project('cells')).frames], 'тег на оба выбранных кадра');

    const frame = await project('frame');
    await page.selectOption('#timeline select', { label: 'Шаг' });
    await page.keyboard.press('Enter');
    await page.waitForSelector('.playhead:not([hidden])');
    if (shots) await page.screenshot({ path: join(shots, 'animation.png') });
    await page.waitForSelector('.playhead', { state: 'hidden' });   // два прохода по два кадра кончились сами
    assert.equal(await project('frame'), frame, 'выбранный кадр прежний');

    await page.keyboard.press('Shift+N');
    assert.equal((await info()).layers.length, 2);
    await drag([[20, 20], [24, 20]]);
    await page.keyboard.press('Control+e');
    assert.deepEqual([(await info()).layers.length, await pixel(22, 20), await pixel(4, 4)], [1, '43,33,55,255', '43,33,55,255']);
    await page.click('.layer .mini');
    assert.equal(await pixel(22, 20), '0,0,0,0', 'слой скрыт');
    return problems;
  },

  async 'файлы Aseprite: открыть, узнать о потерянном, выгрузить'() {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU', serviceWorkers: 'block', acceptDownloads: true });
    const { page, info, problems } = await open({ context });
    const sample = (name) => fileURLToPath(new URL(`../../server/yopix/files/tests/aseprite/${name}.aseprite`, import.meta.url));
    // Через меню: перехват окна включается не мгновенно, и первое же нажатие клавиши могло его обогнать.
    const opening = page.waitForEvent('filechooser');
    await page.click('button[aria-label="Меню"]');
    await page.click('.menu-item:has-text("Открыть…")');
    await (await opening).setFiles([sample('groups3abc'), sample('file-tests-props')]);
    await page.waitForFunction(() => window.yopix.workspace.projects.length === 3);
    const { name, frames, layers, tilesets } = await info();
    assert.deepEqual([name, frames.length, layers.length, tilesets.length], ['file-tests-props', 6, 4, 1]);
    await page.waitForSelector('#toast:not(.bad):has-text("заметки и цвета меток")');
    if (shots) await page.screenshot({ path: join(shots, 'aseprite.png') });
    await page.keyboard.press('Control+Shift+E');
    await page.selectOption('[name=format]', 'aseprite');
    assert.equal(await page.isVisible('[name=scale]'), false, 'проект не увеличивают');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('button[type=submit]')]);
    assert.equal(file.suggestedFilename(), 'file-tests-props.aseprite');
    return problems;
  },

  async 'файлы: экспорт, сохранение, вкладки, восстановление'() {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU', serviceWorkers: 'block', acceptDownloads: true });
    await context.addInitScript(() => { delete window.showSaveFilePicker; });   // окно выбора места из проверки не нажать
    const { page, drag, pixel, info, problems } = await open({ context });
    const menu = async (name) => { await page.click('button[aria-label="Меню"]'); await page.click(`.menu-item:has-text("${name}")`); };
    const saved = async (action) => {
      const [file] = await Promise.all([page.waitForEvent('download'), action()]);
      return { name: file.suggestedFilename(), path: await file.path() };
    };
    const openFile = async (name, ...files) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), menu(name)]);
      await chooser.setFiles(files);
    };
    const submit = async () => { await page.click('button[type=submit]'); await page.waitForSelector('dialog', { state: 'detached' }); };
    const kept = () => page.waitForFunction(() => window.yopix.workspace.current.saved === 'saved');

    await drag([[4, 4], [8, 4]]);
    await page.keyboard.press('Shift+D');
    await menu('Переименовать');
    await page.fill('[name=name]', 'Жаба');
    await submit();
    const project = await saved(() => page.keyboard.press('Control+s'));
    assert.equal(project.name, 'Жаба.yopix');
    const gif = await saved(async () => { await page.keyboard.press('Control+Shift+E'); await page.click('.sizes button:has-text("×2")'); await submit(); });
    assert.equal(gif.name, 'Жаба.gif');
    const sheet = await saved(async () => { await page.keyboard.press('Control+Shift+E'); await page.selectOption('[name=format]', 'sheet'); if (shots) await page.screenshot({ path: join(shots, 'export.png') }); await submit(); });
    assert.equal(sheet.name, 'Жаба.zip');
    const png = await saved(async () => { await page.keyboard.press('Control+Shift+E'); await page.selectOption('[name=format]', 'png'); await submit(); });
    await kept();

    await openFile('Открыть…', project.path, gif.path);
    await page.waitForFunction(() => window.yopix.workspace.projects.length === 3);
    assert.deepEqual([(await info()).width, (await info()).frames.length, await pixel(9, 9)], [128, 2, '43,33,55,255'], 'GIF вдвое больше');
    await openFile('Открыть лист', png.path);
    await page.fill('[name=width]', '32');
    await submit();
    await page.waitForFunction(() => window.yopix.workspace.projects.length === 4);
    assert.deepEqual([(await info()).width, (await info()).frames.length], [32, 1], 'пустые клетки в конце отброшены');
    const broken = await page.evaluate(() => window.yopix.workspace.projects.length);
    await openFile('Открыть…', { name: 'битый.yopix', mimeType: 'application/zip', buffer: Buffer.from('PK\x03\x04 не архив') });
    await page.waitForSelector('#toast.bad:has-text("Файл повреждён")');
    assert.equal(await page.evaluate(() => window.yopix.workspace.projects.length), broken);
    await kept();
    if (shots) await page.screenshot({ path: join(shots, 'tabs.png') });

    // Перезагрузка возвращает вкладки, а испорченная последняя копия заменяется предыдущей.
    await page.click('.tab-name >> nth=0');
    await drag([[20, 20], [22, 20]]);
    await kept();
    await page.evaluate(() => new Promise((resolve) => {
      const request = indexedDB.open('yopix', 1);
      request.onsuccess = () => {
        const store = request.result.transaction('drafts', 'readwrite').objectStore('drafts'), all = store.getAll();
        all.onsuccess = () => { store.put({ ...all.result.find((draft) => draft.tab === 0), bytes: new Uint8Array([80, 75, 3, 4]) }).onsuccess = resolve; };
      };
    }));
    await page.reload();
    await page.waitForSelector('body.ready');
    assert.equal(await page.locator('.tab').count(), 4);
    await page.click('.tab-name >> nth=0');
    assert.deepEqual([await pixel(5, 4), (await info()).name], ['43,33,55,255', 'Жаба']);

    // Во второй вкладке браузера те же рисунки заняты.
    const second = await context.newPage();
    await second.goto(page.url());
    await second.waitForSelector('body.ready');
    assert.deepEqual(await second.evaluate(() => [window.yopix.workspace.projects.length, window.yopix.workspace.current.info.name]), [1, 'Без имени']);
    await second.close();

    while (await page.locator('.tab-close:visible').count()) await page.click('.tab-close >> nth=0');
    await page.keyboard.press('Alt+w');
    await page.waitForFunction(() => window.yopix.workspace.current?.info.name === 'Без имени');
    await menu('Мои рисунки');
    if (shots) await page.screenshot({ path: join(shots, 'library.png') });
    assert.equal(await page.locator('.library li').count(), 4);
    await page.click('.library li:has-text("Жаба") >> nth=0 >> text=Удалить');
    await page.click('text=Точно удалить?');
    await page.waitForFunction(() => document.querySelectorAll('.library li').length === 3);
    await page.click('.library-open >> nth=0');
    await page.waitForFunction(() => window.yopix.workspace.projects.length === 2);
    return problems.filter((text) => !/копия рисунка не открылась/.test(text));
  },

  async 'тайлы и области: набор, карта, узор, проверка, экспорт'() {
    const { page, drag, info, pixel, problems } = await open({ acceptDownloads: true });
    const run = (id) => page.evaluate((name) => { window.yopix.actions.run(name); }, id), closed = () => page.waitForSelector('dialog', { state: 'detached' });
    const map = () => page.evaluate(() => window.yopix.workspace.current.tiles.map.rows), pattern = () => page.evaluate(() => window.yopix.workspace.current.tiles.pattern);
    /** Щёлкает тайл на панели: 0 это пустая клетка. */
    const pick = async (index, to = index) => {
      const box = await page.locator('.tile-sheet').boundingBox(), spot = (n) => [box.x + 17 + n * 34, box.y + 17];
      await page.mouse.move(...spot(index));
      await page.mouse.down();
      await page.mouse.move(...spot(to), { steps: 3 });
      await page.mouse.up();
    };
    await page.keyboard.press('n');
    await drag([[5, 5]]);
    await page.waitForSelector('#toast.bad');
    assert.ok(await page.isHidden('.panel-tiles'), 'без наборов панели нет');
    // Новый набор 16×16 сразу с картой. Рисуем на карте карандашом: правится сам тайл.
    await run('newTileset');
    await page.click('button[type=submit]');
    await closed();
    let now = await info();
    assert.deepEqual([now.tilesets[0].tiles, now.layers.at(-1).kind], [[1], 'tilemap']);
    await drag([[2, 2], [40, 2]]);
    assert.deepEqual((await map())[0], [1, 1, 1, 0]);
    await page.keyboard.press('b');
    await drag([[17, 1]]);
    assert.deepEqual([await pixel(1, 1), await pixel(33, 1), await pixel(49, 1)], ['43,33,55,255', '43,33,55,255', '0,0,0,0'], 'правка видна везде, где стоит тайл');
    // Копия тайла другого цвета, узор из двух тайлов прямоугольником, поворот узора.
    await run('copyTile');
    assert.deepEqual(await pattern(), [[2]]);
    await pick(1, 2);
    assert.deepEqual(await pattern(), [[1, 2]]);
    await page.click('[aria-label="Прямоугольником"]');
    await drag([[1, 17], [63, 62]]);
    assert.deepEqual((await map()).slice(1), [[1, 2, 1, 2], [1, 2, 1, 2], [1, 2, 1, 2]]);
    await page.keyboard.press('Shift+h');
    assert.deepEqual((await pattern())[0].map((cell) => [cell.tile, cell.flip_x]), [[2, true], [1, true]]);
    // Взять с карты, стереть правой кнопкой и пустой клеткой, залить.
    await page.keyboard.down('Alt');
    await drag([[20, 20]]);
    await page.keyboard.up('Alt');
    assert.deepEqual(await pattern(), [[2]]);
    await page.click('[aria-label="Кистью"]');
    await drag([[1, 17]], 'right');
    await pick(0);
    await drag([[17, 17]]);
    assert.deepEqual((await map())[1], [0, 0, 1, 2]);
    await pick(2);
    await page.click('[aria-label^="Залить такие же"]');
    await drag([[50, 3]]);
    assert.deepEqual((await map())[0], [1, 1, 1, 2]);
    assert.equal((await info()).undo, 8, 'каждое действие отменяется одним шагом');
    // Повторы: оба тайла одинаковые, остаётся первый.
    await run('checkTiles');
    await page.waitForSelector('dialog :text("Повторы: 2")');
    await page.click('button[type=submit]');
    await closed();
    now = await info();
    assert.deepEqual([now.tilesets[0].tiles, (await map())[0]], [[1], [1, 1, 1, 1]]);
    // Области: обвести, потянуть за угол, точка опоры и середина.
    await page.keyboard.press('s');
    await drag([[4, 4], [19, 19]]);
    now = await info();
    const { x, y, width, height } = now.slices[0];
    assert.deepEqual([x, y, width, height], [4, 4, 16, 16]);
    await drag([[8, 8], [12, 10]]);
    const corner = await page.evaluate(() => { const { view } = window.yopix.workspace.current, box = document.getElementById('canvas').getBoundingClientRect(); return [box.left + view.x + 24 * view.zoom, box.top + view.y + 22 * view.zoom, view.zoom]; });
    await page.mouse.move(corner[0], corner[1]);
    await page.mouse.down();
    await page.mouse.move(corner[0] + 8 * corner[2], corner[1] + 2 * corner[2], { steps: 4 });
    await page.mouse.up();
    now = await info();
    assert.deepEqual([now.slices[0].x, now.slices[0].y, now.slices[0].width, now.slices[0].height], [8, 6, 24, 18]);
    if (shots) await page.screenshot({ path: join(shots, 'slices.png') });
    await run('sliceSettings');
    await page.check('[name=pivot]');
    await page.check('[name=center]');
    await page.fill('[name=left]', '3');
    await page.click('button[type=submit]');
    await closed();
    now = await info();
    assert.deepEqual([now.slices[0].pivot, now.slices[0].center], [[12, 17], [3, 6, 13, 6]]);
    // Экспорт карты: в архиве описание и картинка набора.
    await run('export');
    await page.selectOption('[name=format]', 'tilemap');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('button[type=submit]')]), bytes = await readFile(await file.path());
    assert.ok(bytes.includes('.tmj') && bytes.includes('.png'));
    await closed();
    // Обычный слой становится картой и обратно.
    await run('layerToPixels');
    assert.equal((await info()).layers.at(-1).kind, 'paint');
    await run('layerToTiles');
    await page.click('button[type=submit]');
    await closed();
    now = await info();
    assert.deepEqual([now.layers.at(-1).kind, now.tilesets[0].tiles.length], ['tilemap', 1], 'тайл нашёлся в наборе');
    // Картинка режется на тайлы нового набора.
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), run('importTiles')]);
    await chooser.setFiles(join(site, 'yopix/tests/tiles.png'));
    await page.selectOption('[name=tileset]', '');
    await page.click('.sizes button:has-text("8")');
    await page.click('button[type=submit]');
    await closed();
    now = await info();
    assert.deepEqual([now.tilesets[1].width, now.tilesets[1].tiles.length, now.tilesets[1].name, now.layers.length], [8, 3, 'tiles', 3]);
    assert.equal(await page.evaluate(() => window.yopix.workspace.current.tiles.set.name), 'tiles', 'карта для нового набора уже выбрана');
    if (shots) await page.screenshot({ path: join(shots, 'tiles.png') });
    return problems;
  },

  async 'пальцы: одним рисуют, двумя двигают и приближают'() {
    const { page, at, info, problems } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    const touch = await page.context().newCDPSession(page), send = (type, points) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const a = await at(10, 10), b = await at(30, 30), view = () => page.evaluate(() => ({ ...window.yopix.workspace.current.view }));
    await send('touchStart', [a]);
    await send('touchMove', [b]);
    await send('touchEnd', []);
    assert.equal((await info()).undo, 1);
    const before = await view();
    await send('touchStart', [a]);
    await send('touchStart', [a, b]);
    await send('touchMove', [[a[0] - 40, a[1] - 40], [b[0] + 40, b[1] + 40]]);
    await send('touchEnd', []);
    assert.equal((await info()).undo, 1, 'щипок не оставляет точку');
    assert.ok((await view()).zoom > before.zoom * 1.5);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'страница не шире экрана');
    if (shots) await page.screenshot({ path: join(shots, 'touch.png') });
    return problems;
  },

  async 'новый рисунок с палитрой'() {
    const { page, info, problems } = await open();
    await page.keyboard.press('Alt+n');
    await page.fill('[name=name]', 'Жаба');
    await page.click('.sizes button:has-text("32")');
    await page.selectOption('[name=mode]', 'indexed');
    await page.click('button[type=submit]');
    await page.waitForSelector('dialog', { state: 'detached' });
    const { name, width, height, mode, undo } = await info();
    assert.deepEqual({ name, width, height, mode, undo }, { name: 'Жаба', width: 32, height: 32, mode: { indexed: { transparent: 0 } }, undo: 0 });
    return problems;
  },

  async 'без интернета редактор открывается'() {
    const { page, context, problems } = await open({ serviceWorkers: 'allow' });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      const cached = async () => (await caches.match('/yopix/core.wasm')) && (await caches.match('/yopix/texts.js')) && (await caches.match('/yopix/'));
      while (!await cached()) await new Promise((next) => setTimeout(next, 100));
      if (!navigator.serviceWorker.controller) await new Promise((next) => navigator.serviceWorker.addEventListener('controllerchange', next, { once: true }));
    });
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('body.ready');
    return problems.filter((text) => !/ERR_INTERNET_DISCONNECTED/.test(text));
  },
};

const only = process.argv[3], results = await Promise.all(Object.entries(checks).filter(([name]) => !only || name.includes(only)).map(async ([name, check]) => {
  try {
    assert.deepEqual(await check(), [], 'ошибки в консоли');
    console.log(`✓ ${name}`);
    return true;
  } catch (error) {
    console.error(`✗ ${name}\n${error.stack}`);
    return false;
  }
}));
await browser.close();
server.close();
process.exitCode = results.every(Boolean) ? 0 : 1;
