// Соединение Арканоида: комната, сообщения, обрыв
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

let sock;
globalThis.location = { hostname: 'localhost', search: '' };
globalThis.WebSocket = class { constructor(url) { this.url = url; this.sent = []; sock = this; } send(t) { this.sent.push(JSON.parse(t)); } close() { this.onclose?.(); } };
const { net, serverUrl } = await import('../js/online/net.js');
const say = (m) => sock.onmessage({ data: typeof m === 'string' ? m : JSON.stringify(m) });
beforeEach(async () => { const ready = net.connect(); sock.onopen(); await ready; });
afterEach(() => { net.disconnect(); net.listeners = {}; });

test('адрес сервера', () => { assert.equal(serverUrl(), 'ws://localhost:8082/ws'); location.hostname = 'minoyo-games.pages.dev'; assert.equal(serverUrl(), 'wss://market.aurora-friend.store/arkanoid/ws'); location.search = '?server=ws://x/ws'; assert.equal(serverUrl(), 'ws://x/ws'); Object.assign(location, { hostname: 'localhost', search: '' }); });
test('комната и сообщения', () => {
  const got = []; net.on('msg', (from, d) => got.push([from, d])); say({ t: 'room', room: 'AB3CD', you: 1, host: 1, max: 4, players: [{ id: 1, name: 'А', slot: 0 }, { id: 2, name: 'Б', slot: 1 }] });
  assert.ok(net.isHost && net.me().name === 'А'); say({ t: 'msg', from: 2, d: { x: 1 } }); say('не json'); say({ t: 'новое' }); assert.deepEqual(got, [[2, { x: 1 }]]);
});
test('обрыв посреди игры и подключение заново', async () => {
  const closed = []; net.on('close', (e) => closed.push(e)); say({ t: 'room', room: 'AB3CD', you: 1, host: 1, players: [] }); net.disconnect();
  assert.deepEqual(closed, [{ hadRoom: true }]); assert.ok(net.room === null && !net.isHost && net.send({ t: 'ping' }) === false);
  const again = net.connect(); sock.onopen(); await again; assert.equal(net.status, 'open');
});
test('сервер недоступен — понятный отказ', async () => { net.disconnect(); const failed = net.connect(); sock.onclose(); await assert.rejects(failed, /подключиться/); });
