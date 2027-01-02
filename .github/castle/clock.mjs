// Локальный контроллер стенда. Ключи живут только в памяти запуска, в URL и лог не попадают.
import assert from 'node:assert/strict';
import { launch } from './lab.mjs';
import { once } from 'node:events';
import { createInterface } from 'node:readline/promises';
import { setTimeout as wait } from 'node:timers/promises';
const interactive = process.argv.includes('--interactive');
const { url, keys, stop } = await launch(interactive ? 8173 : 0);
let socket, terminal;

/** Запрашивает снимок или команду с проверкой кода ответа.
 * @param {string} room Комната. @param {object} [body] Команда.
 * @param {string} [key] Ключ контроллера. @param {number} [status] Ожидаемый статус.
 * @returns {Promise<object|string>} Подтверждённый снимок либо причина отказа. */
async function request(room, body, key, status = 200) {
  const headers = { 'content-type': 'application/json' };
  if (key) headers.authorization = 'Bearer ' + key;
  const response = await fetch(url + '/lab/' + room + (body ? '/control' : ''), {
    headers, method: body ? 'POST' : 'GET', body: JSON.stringify(body), signal: AbortSignal.timeout(3000),
  });
  assert.equal(response.status, status);
  return response.ok ? response.json() : response.text();
}

/** Проверяет ход часов через HTTP и наблюдение через WebSocket. @returns {Promise<void>} */
async function demo() {
  const pause = { op: 'pause' }, step = count => ({ op: 'step', count });
  assert.equal(await request('a', pause, null, 403), 'forbidden');
  assert.equal(await request('b', pause, keys.a, 403), 'forbidden');
  assert.equal(await request('a', step(1), keys.a, 409), 'pause_required');
  const a = await request('a', pause, keys.a), b = await request('b');
  assert.equal(a.paused, true);
  assert.equal(await request('a', step(2), keys.a, 422), 'invalid_count');
  await request('a', { op: 'pause', extra: 'x'.repeat(1500) }, keys.a, 413);
  socket = new WebSocket(url.replace('http:', 'ws:') + '/lab/a/ws');
  const next = async () => JSON.parse((await once(socket, 'message', { signal: AbortSignal.timeout(3000) }))[0].data);
  assert.deepEqual(await next(), a);
  await wait(350);
  assert.deepEqual(await request('a'), a);
  const later = await request('b');
  assert(later.tick > b.tick && !later.paused);
  console.log(`Пауза A на тике ${a.tick}. Комната B продолжила ход с тика ${b.tick} до ${later.tick}.`);
  let tick = a.tick;
  for (const count of [1, 10]) {
    const update = next();
    const state = await request('a', step(count), keys.a);
    tick += count;
    assert.equal(state.room, 'a');
    assert.equal(state.paused, true);
    assert.equal(state.tick, tick);
    assert.equal(state.elapsed_ms, tick * 100);
    assert.equal(state.speed, 1);
    assert(state.revision > a.revision);
    assert.deepEqual(await update, state);
    console.log(`Шаг ${count}. Сервер и наблюдатель видят тик ${tick}, время ${state.elapsed_ms} мс.`);
  }
  const closed = once(socket, 'close', { signal: AbortSignal.timeout(3000) });
  socket.send(JSON.stringify({ op: 'resume' }));
  await closed;
  assert.equal((await request('a')).paused, true);
  assert.equal((await request('a', { op: 'resume' }, keys.a)).paused, false);
  await wait(350);
  assert((await request('a')).tick > tick);
  console.log('Ход времени восстановлен. Проверки пройдены.');
}

/** Ручная проверка комнаты A, B служит для сравнения. @returns {Promise<void>} */
async function manual() {
  terminal = createInterface({ input: process.stdin, output: process.stdout });
  console.log(url + '/lab/a', url + '/lab/b');
  console.log('p — пауза A, 1 или 10 — шаг, r — продолжить, Enter — снимки, q — выход.');
  const commands = new Map([['p', { op: 'pause' }], ['r', { op: 'resume' }],
    ['1', { op: 'step', count: 1 }], ['10', { op: 'step', count: 10 }]]);
  while (!terminal.closed) {
    const name = (await terminal.question('Castle > ')).trim();
    if (name === 'q') break;
    if (commands.has(name)) {
      if (commands.get(name).op === 'step' && !(await request('a')).paused) {
        console.log('Сначала поставьте A на паузу.');
        continue;
      }
      console.log(await request('a', commands.get(name), keys.a));
    }
    console.table(await Promise.all([request('a'), request('b')]));
  }
}

try {
  if (interactive) await manual();
  else await demo();
} finally {
  terminal?.close();
  socket?.close();
  stop();
}
