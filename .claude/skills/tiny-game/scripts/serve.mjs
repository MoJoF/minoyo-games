// Сервер для проверок: отдаёт корень репозитория. serve.mjs [порт, обычно 8137]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = normalize(fileURLToPath(new URL('../../../../', import.meta.url))), port = +(process.argv[2] || 8137);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };

createServer(async (q, r) => {
  try {
    let p = normalize(join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
    if (!(p + sep).startsWith(root)) throw new Error('вне репозитория');
    if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
    const body = await readFile(p); r.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(body);
  } catch { r.writeHead(404); r.end(); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
