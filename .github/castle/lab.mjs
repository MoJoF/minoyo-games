import { randomBytes } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const cwd = fileURLToPath(new URL('../../server/castle/', import.meta.url));

/** Запускает локальный Rust-стенд с новыми ключами. @param {number} port 0 для свободного порта.
 * @returns {Promise<object>} Адрес, ключи и функция остановки только для локального процесса. */
export async function launch(port = 0) {
  const keys = { a: randomBytes(32).toString('hex'), b: randomBytes(32).toString('hex') };
  execFileSync('cargo', ['build', '--locked', '--features', 'test-room'], { cwd, stdio: 'inherit' });
  const target = JSON.parse(execFileSync('cargo', ['metadata', '--format-version=1', '--no-deps'], { cwd })).target_directory;
  const server = spawn(join(target, 'debug', process.platform === 'win32' ? 'castle-server.exe' : 'castle-server'), [], {
    cwd, stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, CASTLE_KEY_A: keys.a, CASTLE_KEY_B: keys.b, CASTLE_PORT: String(port) },
  });
  const output = createInterface({ input: server.stdout });
  const stop = () => {
    output.close();
    if (server.exitCode === null && !server.killed) server.kill();
  };
  process.once('exit', stop);
  process.once('SIGINT', () => process.exit(0));
  process.once('SIGTERM', () => process.exit(0));
  const first = await output[Symbol.asyncIterator]().next();
  if (first.done || !/^http:\/\/127\.0\.0\.1:\d+$/.test(first.value)) {
    stop();
    throw Error('Не удалось запустить сервер Castle. Проверьте порт.');
  }
  return { url: first.value, keys, stop, alive: () => server.exitCode === null && server.signalCode === null };
}

/** Пропускает команды только от панели текущего запуска и только в назначенную комнату.
 * @param {object} lab Локальный процесс. @param {string} room Имя управляемой комнаты.
 * @returns {Function} Обработчик служебного пути стенда. */
export function controller(lab, room) {
  const session = randomBytes(24).toString('hex');
  return async (req, res) => {
    const host = '127.0.0.1:8171';
    if (req.headers.host !== host || req.headers['sec-fetch-site'] !== 'same-origin') {
      return res.writeHead(403).end();
    }
    if (!lab.alive()) return res.writeHead(503).end();
    if (req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ room, session, ws: lab.url.replace('http:', 'ws:') }));
    }
    if (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
        req.headers['x-castle-session'] !== session || req.headers['content-type'] !== 'application/json') {
      return res.writeHead(403).end();
    }
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const response = await fetch(lab.url + '/lab/' + room + '/control', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3000), body: Buffer.concat(chunks),
        headers: { authorization: 'Bearer ' + lab.keys[room], 'content-type': 'application/json' },
      });
      const data = await response.text();
      res.writeHead(response.status, { 'content-type': response.ok ? 'application/json' : 'text/plain' }).end(data);
    } catch (error) {
      console.error(error.message);
      res.writeHead(503).end();
    }
  };
}
