// Проверка редактора в настоящем браузере: node yopix/tests/browser.mjs [папка для снимков]
// Нужен Playwright с Chromium. В CI не входит: там проверяется логика (tests/*.test.js).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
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
const url = `http://localhost:${server.address().port}/yopix/`, browser = await chromium.launch();

/** Открывает редактор. Любая ошибка в консоли проваливает проверку. */
async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU', serviceWorkers: 'block', ...options });
  const page = await context.newPage(), problems = [];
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

const checks = {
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
