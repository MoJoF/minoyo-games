// Отдельные адреса для панели с локальным Rust-стендом и для релиза.
import { createServer, request } from 'node:http';
import { compile, common, game, read } from './build.mjs';
import { launch, controller } from './lab.mjs';

const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
  webp: 'image/webp', png: 'image/png', webmanifest: 'application/manifest+json', wasm: 'application/wasm', json: 'application/json' };
const release = await compile();
const lab = await launch();
const clock = controller(lab, process.argv.includes('--room=b') ? 'b' : 'a');
for (const dev of [true, false]) {
  const port = dev ? 8171 : 8172;
  const files = dev ? (await compile(true)).files : new Map([...release.files.keys()].map(path => [path, read(path)]));
  if (dev) files.set(game + 'atlas.png', read(game + 'tools/art/indexed.png'));
  if (dev) for (const name of ['meadow.png','buildings.png','people.png','siege.png']) files.set(game + name, read(game + 'tools/art/' + name));
  for (const path of common) {
    if (dev && (path === 'sw.js' || path.startsWith('splash/'))) continue;
    files.set(path, read(path));
  }
  if (!dev) {
    // Оригинальный SW запрашивает весь сайт. Разрешаем только адреса из его списка.
    const list = read('sw.js').toString().match(/const PRECACHE = \[([\s\S]*?)\n\];/)[1];
    for (const [, path] of list.replace(/^\s*\/\/.*$/gm, '').matchAll(/'\/([^']*)'/g)) {
      const name = !path || path.endsWith('/') ? path + 'index.html' : path;
      files.set(path, read(name));
    }
  }
  createServer(async (req, res) => {
    const path = req.url.split('?')[0].slice(1);
    res.setHeader('Cache-Control', 'no-store');
    if (dev) {
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      if (path === 'clock') return clock(req, res);
    }
    if (dev && path === 'budget.json') {
      try {
        const { report } = await compile();
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(report));
      } catch (error) {
        console.error(error);
        res.writeHead(500).end();
      }
      return;
    }
    const name = path === game ? game + 'index.html' : path;
    if (!files.has(name)) return res.writeHead(404).end();
    const mime = !name || name.endsWith('/') ? types.html : types[name.split('.').pop()];
    res.setHeader('Content-Type', (mime || 'application/octet-stream') + '; charset=utf-8');
    res.end(files.get(name));
  }).on('upgrade', (req, client, head) => {
    const host = '127.0.0.1:' + port;
    if (req.url !== '/castle/ws' || req.headers.host !== host || req.headers.origin !== 'http://' + host ||
        req.headers.upgrade?.toLowerCase() !== 'websocket') return client.destroy();
    const upstream = request(lab.url + '/castle/ws', { headers: {
      connection: 'Upgrade', upgrade: 'websocket', origin: req.headers.origin,
      'sec-websocket-version': '13', 'sec-websocket-key': req.headers['sec-websocket-key'] || '',
    } });
    client.on('error', () => client.destroy());
    upstream.on('error', () => client.destroy());
    upstream.on('response', res => { res.resume(); client.destroy(); });
    upstream.on('upgrade', (res, socket, rest) => {
      if (client.destroyed) return socket.destroy();
      socket.on('error', () => client.destroy());
      socket.on('close', () => client.destroy());
      client.on('close', () => socket.destroy());
      client.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
        res.headers['sec-websocket-accept'] + '\r\n\r\n');
      if (head.length) socket.write(head);
      if (rest.length) client.write(rest);
      socket.pipe(client).pipe(socket);
    });
    upstream.end();
  }).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/${game}`));
}
