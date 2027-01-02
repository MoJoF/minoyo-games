import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { controller } from '../castle/lab.mjs';

const host = '127.0.0.1:8171';
const headers = { host, 'sec-fetch-site': 'same-origin', origin: 'http://' + host, 'content-type': 'application/json' };

/** Подставляет запрос без открытия порта. @param {Function} handler Контроллер.
 * @param {object} extra Заголовки. @param {string} [body] Команда. @returns {Promise<object>} Ответ. */
async function request(handler, extra, body) {
  const req = Readable.from(body ? [Buffer.from(body)] : []);
  req.headers = { ...headers, ...extra };
  req.method = body ? 'POST' : 'GET';
  const res = {
    status: 200, setHeader() {},
    writeHead(status) { this.status = status; return this; },
    end(data) { this.data = data; },
  };
  await handler(req, res);
  return res;
}

test('панель не отдаёт ключи Rust и отклоняет чужие страницы и сессии', async () => {
  const lab = { alive: () => true, url: 'http://127.0.0.1:1234', keys: { a: 'private-a', b: 'private-b' } };
  const handle = controller(lab, 'a');
  const { data } = await request(handle, {});
  assert.doesNotMatch(data, /private/);
  const { room, session } = JSON.parse(data);
  assert.equal(room, 'a');
  assert.ok(session);
  const auth = { 'x-castle-session': session };
  const command = '{"op":"pause"}';
  assert.equal((await request(handle, { host: 'untrusted' })).status, 403);
  assert.equal((await request(handle, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await request(handle, {}, command)).status, 403);
  assert.equal((await request(handle, { ...auth, origin: 'http://127.0.0.1:8172' }, command)).status, 403);
  assert.equal((await request(controller(lab, 'b'), auth, command)).status, 403);
  assert.equal((await request(handle, auth, 'x'.repeat(1025))).status, 413);
  lab.alive = () => false;
  assert.equal((await request(handle, auth, command)).status, 503);
});
