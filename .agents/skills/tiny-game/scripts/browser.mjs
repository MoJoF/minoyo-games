// Chrome без окна, без установки пакетов: нужен только Node 22+ и сам Chrome (другой путь — в переменной CHROME).
// const b = await open({ game: 'ually', w, h, dpr, touch, port, save: ['ключ', {…}] }) → eval, until, key, tap, pad, press, slow, shot, errors, close
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = () => [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const PADS = { xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', ps: 'DualSense Wireless Controller (Vendor: 054c)' };

export async function open({ game = '', w = 1280, h = 720, dpr = 1, touch = false, port = 9401, site = 'http://127.0.0.1:8137', url = `${site}/${game ? `${game}/` : ''}`, save = null, before = '', calm = false }) {
  const exe = chrome(); if (!exe) throw new Error('не нашёл Chrome: укажи путь в переменной CHROME');
  const dir = mkdtempSync(join(tmpdir(), 'tiny-game-')), p = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let page; for (let i = 0; i < 80 && !page; i++) { await sleep(150); try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch { /* ещё не поднялся */ } }
  if (!page) { p.kill(); throw new Error(`Chrome не ответил на порту ${port}`); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); return; }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(`${d.params.entry.text} ${d.params.entry.url || ''}`);
  };
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; wait.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  for (const m of ['Runtime.enable', 'Log.enable', 'Page.enable']) await send(m);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (calm) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // заставку студии пропускаем; сохранение кладём только один раз, чтобы перезагрузка страницы проверялась по-настоящему
  const put = save ? `if(!localStorage.getItem(${JSON.stringify(save[0])}))localStorage.setItem(${JSON.stringify(save[0])},${JSON.stringify(JSON.stringify(save[1]))});` : '';
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{sessionStorage.setItem('minoyo-splash','1');${put}}catch{};${before}` });
  await send('Page.navigate', { url }); await sleep(700);

  const NAMES = { Enter: 'Enter', Space: ' ', Escape: 'Escape', Backspace: 'Backspace' };
  const b = {
    send, errors,
    async eval(e) { const { result: r } = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    /** Ждать, пока условие на странице не станет верным. */
    async until(e, ms = 10000) { for (const t = Date.now(); Date.now() - t < ms;) { if (await b.eval(`!!(${e})`)) return true; await sleep(60); } throw new Error(`не дождались: ${e}`); },
    /** Клавиша по её месту: KeyW, Enter, Escape. ms — сколько держать. */
    async key(code, ms = 60) { const key = NAMES[code] || code.replace(/^Key/, '').toLowerCase(), o = { code, key }; await send('Input.dispatchKeyEvent', { type: 'keyDown', ...o }); await sleep(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); await sleep(40); },
    /** Касание в пикселях страницы. */
    async tap(x, y) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(50); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(40); },
    /** Подключить ненастоящий геймпад: 'xbox' или 'ps'. Дальше b.press(кнопка) и b.stick(x, y). */
    async pad(brand = 'xbox') { await b.eval(`(()=>{window.__pad={id:${JSON.stringify(PADS[brand])},index:0,connected:true,mapping:'standard',timestamp:1,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};navigator.getGamepads=()=>[window.__pad];})()`); },
    async press(i, ms = 80) { const set = (v) => b.eval(`(()=>{__pad.timestamp++;__pad.buttons[${i}]={pressed:${v},touched:${v},value:${v ? 1 : 0}}})()`); await set(true); await sleep(ms); await set(false); await sleep(80); },
    async stick(x, y, ms = 300) { await b.eval(`(()=>{__pad.timestamp++;__pad.axes=[${x},${y},0,0]})()`); await sleep(ms); await b.eval('(()=>{__pad.timestamp++;__pad.axes=[0,0,0,0]})()'); },
    slow: (rate) => send('Emulation.setCPUThrottlingRate', { rate }),
    async shot(file) { const { result } = await send('Page.captureScreenshot', { format: 'png' }), data = Buffer.from(result.data, 'base64'); if (file) writeFileSync(file, data); return data; },
    async close() { try { await Promise.race([send('Browser.close'), sleep(2000)]); } catch { p.kill(); } try { ws.close(); } catch { /* уже закрыт */ } await sleep(400); try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* профиль ещё занят */ } },
  };
  return b;
}
