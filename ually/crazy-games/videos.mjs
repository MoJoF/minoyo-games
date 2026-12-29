// Ролики-превью для CrazyGames: сначала node build.mjs --check, потом node videos.mjs.
// Получаются videos/preview-landscape.mp4 (1920×1080) и videos/preview-portrait.mp4 (1080×1620): около 18 секунд настоящей игры без звука.
// Нужен установленный Chrome (другой путь — в переменной CHROME). Пишет сам браузер, ffmpeg не нужен.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, 'videos'), PORT = 8766, DEBUG = 9334;
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = [['preview-landscape.mp4', 1920, 1080, 'cover-1920x1080.png'], ['preview-portrait.mp4', 1080, 1620, 'cover-800x1200.png']];

// SDK из страницы убран: для записи он не нужен, а сохранение так проще подложить
const files = {
  '/': () => '<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;background:#000">',
  '/game.html': () => readFileSync(join(HERE, 'dist-check/index.html'), 'utf8').replace(/<script src="https:[^"]*"><\/script>\n/, ''),
  '/ually.js': () => readFileSync(join(HERE, 'dist-check/ually.js')),
};
for (const [, , , cover] of SIZES) files[`/${cover}`] = () => readFileSync(join(HERE, 'images', cover));
const TYPES = { '/': 'text/html; charset=utf-8', '/game.html': 'text/html; charset=utf-8', '/ually.js': 'text/javascript' };

/** Всё это выполняется на странице: в рамке игра, рядом — холст, с которого пишется ролик. */
async function film(w, h, cover) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = canvas.getContext('2d');
  const frame = document.createElement('iframe'); frame.style.cssText = `border:0;width:${w}px;height:${h}px;display:block`; document.body.append(frame);
  const still = new Image(); still.src = cover; await still.decode();
  let live = false;
  const paint = () => {
    requestAnimationFrame(paint); c.imageSmoothingEnabled = false;
    if (!live) { c.drawImage(still, 0, 0, w, h); return; }
    const game = frame.contentDocument.getElementById('game'); c.drawImage(game, 0, 0, parseFloat(game.style.width), parseFloat(game.style.height));
  };
  paint();
  const type = 'video/mp4;codecs=avc1.640028', tape = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 }), parts = [];
  tape.ondataavailable = (e) => parts.push(e.data);

  /** Открывает место с готовым сохранением; пока грузится и проступает, запись стоит. */
  async function scene(place, flags, on) {
    const st = { room: {}, stairs: {}, cafe: {}, metro: {}, park: {}, forest: {}, home: {} };
    st.room = { awake: 1, blinds: 1, phones: 1, heard: 1 }; Object.assign(st[place], flags);
    // прежняя игра, уходя, сохраняется: сначала убираем её, потом кладём своё сохранение
    await new Promise((r) => { frame.onload = r; frame.src = 'about:blank'; });
    localStorage.setItem('ually:lang', 'en');
    localStorage.setItem('ually:save', JSON.stringify({ v: 1, place, at: null, on, st, hints: ['walk', 'phones'], end: false, done: false, met: false, set: { music: 0.8, sfx: 0.8, calm: false } }));
    await new Promise((r) => { frame.onload = r; frame.src = `game.html?${place}`; });
    while (!frame.contentWindow.ually) await wait(50);
    const game = frame.contentWindow.ually; game.press('use'); await wait(800); game.press('use'); await wait(1200);
    return game;
  }
  /** Подержать клавишу — так Юна идёт. */
  async function walk(code, ms) {
    const send = (type) => frame.contentWindow.dispatchEvent(new frame.contentWindow.KeyboardEvent(type, { code }));
    send('keydown'); await wait(ms); send('keyup');
  }

  tape.start(); await wait(1500); tape.pause();
  for (const [place, flags, moves] of [
    ['room', {}, async (g) => { await walk('ArrowUp', 900); await walk('ArrowLeft', 900); g.press('phones'); await wait(2200); await walk('ArrowRight', 900); }],
    ['cafe', { seen: 1 }, async (g) => { await walk('ArrowUp', 1100); g.press('phones'); await wait(2600); await walk('ArrowRight', 1100); }],
    ['park', { seen: 1 }, async (g) => { await walk('ArrowUp', 1200); g.press('phones'); await wait(2600); await walk('ArrowLeft', 1200); }],
  ]) {
    const game = await scene(place, flags, false); live = true; await wait(100); tape.resume(); await moves(game); tape.pause();
  }
  await new Promise((r) => { tape.onstop = r; tape.stop(); });
  const bytes = new Uint8Array(await new Blob(parts).arrayBuffer()); let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (!files[path]) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path] || 'image/png' }); r.end(files[path]());
}).listen(PORT, '127.0.0.1');
mkdirSync(OUT, { recursive: true });
for (const [name, w, h, cover] of SIZES) {
  const profile = mkdtempSync(join(tmpdir(), 'ually-video-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, `--window-size=${w},${h}`, '--hide-scrollbars', 'about:blank']);
  let page;
  for (let i = 0; i < 100 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find((t) => t.type === 'page'); } catch { /* браузер ещё запускается */ } await sleep(100); }
  if (!page) throw new Error('Chrome не запустился');
  const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(); let id = 0;
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, (d) => (d.error ? no(new Error(d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://localhost:${PORT}/` }); await sleep(800);
  const got = await send('Runtime.evaluate', { expression: `(${film})(${w}, ${h}, '${cover}')`, awaitPromise: true, returnByValue: true });
  if (got.exceptionDetails) throw new Error(got.exceptionDetails.exception?.description);
  const data = Buffer.from(got.result.value, 'base64'); writeFileSync(join(OUT, name), data);
  console.log(name, `${w}×${h}`, `${Math.round(data.length / 1024)} КБ`);
  ws.close(); await new Promise((r) => { chrome.once('exit', r); chrome.kill(); });
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome ещё держит файлы: останутся во временной папке */ }
}
server.close();
