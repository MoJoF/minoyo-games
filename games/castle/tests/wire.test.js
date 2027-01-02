import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectMatch } from '../tools/wire.js';
import { delayedSocket } from '../tools/dev/lag.js';

const code = '012345';
const token = '9'.repeat(64);
const welcome = { op: 'welcome', code, token, slot: 0, state: { tick: 10, seed: 7, phase: 'play' } };

/** Сокет позволяет доставить даже позднее событие после закрытия. */
class Socket {
  readyState = 1;
  bufferedAmount = 0;
  sent = [];
  send(text) { this.sent.push(JSON.parse(text)); }
  close() { this.readyState = 3; }
  receive(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
}

/** Общее хранилище вкладки и управляемые часы.
 * @param {object} t Контекст теста. @returns {object} Наблюдаемые сообщения и подключения. */
function setup(t) {
  const storage = new Map(), sockets = [], events = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k),
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else delete globalThis.sessionStorage;
  });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const create = () => connectMatch(event => events.push(event), () => {
    const socket = new Socket();
    sockets.push(socket);
    return socket;
  });
  const link = create();
  link.start({ op: 'join', code });
  sockets[0].onopen();
  return { create, link, storage, events, sockets, view: () => events.at(-1), socket: sockets[0] };
}

test('размеры сообщений, пинг, обновление и принудительный снимок без утечки токена', t => {
  const { link, events, view, socket } = setup(t);
  assert.equal(link.send({ op: 'ready', ready: true }), false);
  socket.receive(welcome);
  assert.equal(view().metrics.snapshot, Buffer.byteLength(JSON.stringify(welcome)));
  const patch = { op: 'delta', patch: { tick: 18, players: [{ x: 9, y: 3 },null] } };
  socket.receive(patch);
  assert.equal(view().state.seed, 7);
  assert.equal(view().metrics.delta, Buffer.byteLength(JSON.stringify(patch)));
  socket.receive({ op: 'snapshot', state: { tick: 17 } });
  assert.equal(view().state.tick, 18);
  t.mock.timers.tick(1000);
  assert.deepEqual(socket.sent.at(-1), { op: 'ping', id: 1 });
  socket.receive({ op: 'pong', id: 1, tick: 20 });
  assert.equal(view().metrics.drift, 2);
  assert.ok(Number.isFinite(view().metrics.rtt));
  link.send({ op: 'sync' });
  socket.receive({ op: 'snapshot', state: { tick: 21, seed: 7 } });
  assert.deepEqual(view().state, { tick: 21, seed: 7 });
  assert.equal(view().metrics.sent, socket.sent.reduce((n,m) => n + Buffer.byteLength(JSON.stringify(m)),0));
  assert.ok(!JSON.stringify(events).includes(token));
  link.leave();
  assert.deepEqual(socket.sent.at(-1), { op: 'leave' });
});

test('ручной обрыв ждёт восстановления, не повторяет приказы и игнорирует старый сокет', t => {
  const { link, view, socket, sockets, storage } = setup(t);
  socket.receive(welcome);
  assert.ok(link.send({ op: 'move', x: 3, y: 4 }));
  link.drop();
  t.mock.timers.tick(10000);
  assert.equal(view().status, 'offline');
  assert.equal(sockets.length, 1);
  assert.ok(link.restore());
  sockets[1].onopen();
  assert.deepEqual(sockets[1].sent, [{ op: 'resume', code, token }]);
  sockets[1].receive({ ...welcome, state: { tick: 111, seed: 7 } });
  socket.receive({ op: 'error', reason: 'expired' });
  socket.onclose();
  assert.equal(view().state.tick, 111);
  assert.equal(view().status, 'online');
  sockets[1].receive({ op: 'delta', patch: { tick: 200, phase: 'ended' } });
  assert.equal(view().status, 'closed');
  assert.equal(storage.size, 0);
});

test('повтор после обрыва и после перезагрузки прекращается при истечении резерва', t => {
  const { socket, sockets, view, create, link, storage } = setup(t);
  socket.receive(welcome);
  socket.onclose();
  t.mock.timers.tick(500);
  sockets[1].onopen();
  assert.deepEqual(sockets[1].sent, [{ op: 'resume', code, token }]);
  link.drop();
  const reloaded = create();
  assert.ok(reloaded.resume());
  sockets[2].onopen();
  assert.deepEqual(sockets[2].sent, sockets[1].sent);
  sockets[2].receive({ op: 'error', reason: 'expired' });
  sockets[2].onclose();
  t.mock.timers.tick(30000);
  assert.equal(view().error, 'expired');
  assert.equal(view().status, 'closed');
  assert.equal(storage.size, 0);
  assert.equal(sockets.length, 3);
});

test('ошибки входа закрывают соединение, отказы в приказе сохраняют его', t => {
  const { socket, view, link, sockets } = setup(t);
  socket.receive({ op: 'error', reason: 'full' });
  assert.equal(view().error, 'full');
  link.start({ op: 'create' });
  sockets[1].onopen();
  sockets[1].receive(welcome);
  sockets[1].receive({ op: 'error', reason: 'occupied' });
  assert.equal(view().status, 'online');
  assert.equal(view().error, 'occupied');
  sockets[1].bufferedAmount = 65536;
  assert.equal(link.send({ op: 'sync' }), false);
  link.leave();
});

test('задержка в обе стороны не меняет порядок, обрыв очищает очередь', t => {
  let raw, now = 0;
  const prior = globalThis.WebSocket;
  globalThis.WebSocket = class extends Socket { constructor() { super(); raw = this; } };
  t.after(() => { globalThis.WebSocket = prior; });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(performance, 'now', () => now);
  const settings = { delay: 500, jitter: 0 };
  const socket = delayedSocket(settings), received = [];
  socket.onmessage = e => received.push(e.data);
  socket.send('1');
  raw.receive(3);
  settings.delay = 0;
  socket.send('2');
  raw.receive(4);
  assert.equal(socket.bufferedAmount, 2);
  assert.equal(raw.sent.length, 0);
  now = 500;
  t.mock.timers.tick(500);
  assert.deepEqual(raw.sent,[1,2]);
  assert.deepEqual(received,['3','4']);
  settings.delay = 50;
  socket.send('5');
  socket.close();
  now += 100;
  t.mock.timers.tick(100);
  assert.deepEqual(raw.sent,[1,2]);
  assert.equal(socket.bufferedAmount, 0);
});
