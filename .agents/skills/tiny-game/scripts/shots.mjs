// Заставка и меню игры на пяти экранах, ошибки и общий лист. Сервер (serve.mjs) уже должен работать.
// shots.mjs <игра> <куда> [--save=ключ:файл.json] [--keys=Escape,Enter] [--ready=условие] [--wait=4000]
//   --keys — что нажать после заставки, снимок после каждой клавиши (обычно Escape: меню)
//   --ready — чего дождаться перед каждым таким снимком, например "ually.mode!=='play'||ually.part>=1": иначе место попадёт в кадр недорисованным
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, sleep } from './browser.mjs';

const [, , game, out, ...rest] = process.argv; if (!game || !out) { console.log('shots.mjs <игра> <куда> [--save=ключ:файл.json] [--keys=Escape] [--ready=условие] [--wait=4000]'); process.exit(1); }
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; })), keys = (opt.keys || 'Escape').split(',').filter(Boolean), pause = +(opt.wait || 4000);
const cut = opt.save ? opt.save.search(/:(?=[^:]*\.json$|[A-Za-z]:[\\/])/) : -1, save = opt.save ? [opt.save.slice(0, cut), JSON.parse(readFileSync(opt.save.slice(cut + 1), 'utf8'))] : null;
const SCREENS = [['computer', 1280, 720, 1], ['tablet', 820, 1180, 2], ['phone', 390, 844, 3], ['phone-side', 844, 390, 3], ['small', 320, 568, 2]];
mkdirSync(out, { recursive: true }); const pics = []; let bad = 0;

async function look([name, w, h, dpr], port) {
  const b = await open({ game, w, h, dpr, touch: dpr > 1, port, save }), mine = [];
  try { await sleep(pause); mine.push(['title', await b.shot(join(out, `${name}-title.png`))]); for (const k of keys) { await b.key(k); await sleep(500); if (opt.ready) { await b.until(opt.ready, 20000); await sleep(200); } mine.push([k, await b.shot(join(out, `${name}-${k}.png`))]); } } catch (e) { b.errors.push(String(e)); }
  bad += b.errors.length; console.log(name.padEnd(11), b.errors.length ? b.errors : 'ошибок нет'); await b.close(); pics.push(...mine.map(([k, d]) => ({ name, k, d, at: SCREENS.findIndex((s) => s[0] === name) })));
}
// по два-три окна сразу: больше — уже мешают друг другу
await Promise.all(SCREENS.slice(0, 2).map((s, i) => look(s, 9421 + i))); await Promise.all(SCREENS.slice(2).map((s, i) => look(s, 9425 + i)));

// общий лист рисует сам Chrome
const row = (k) => `<div>${pics.filter((p) => p.k === k).sort((a, c) => a.at - c.at).map((p) => `<figure><img src="data:image/png;base64,${p.d.toString('base64')}"><figcaption>${p.name} · ${k}</figcaption></figure>`).join('')}</div>`;
const page = `<meta charset="utf-8"><style>body{margin:8px;background:#888;font:12px sans-serif}div{display:flex;gap:8px;margin-bottom:8px}figure{margin:0}img{height:380px;display:block}</style>${['title', ...keys].map(row).join('')}`;
const s = await open({ url: 'about:blank', w: Math.ceil(SCREENS.reduce((n, [, w, h]) => n + 380 * w / h + 8, 16)), h: 410 * (keys.length + 1) + 8, port: 9430 }), { result: { frameTree } } = await s.send('Page.getFrameTree');
await s.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: page }); await sleep(600); await s.shot(join(out, 'sheet.png')); await s.close();
console.log(join(out, 'sheet.png')); process.exit(bad ? 1 : 0);
