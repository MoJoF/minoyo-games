// Комнаты: вход, пересылка, возврат после обрыва и после перезагрузки страницы. Вместо сети — подставной WebSocket.
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRooms, serverUrl } from '../rooms.js';

let socks, memory, clock, pagehide;
class Sock {
  constructor(url) { this.url = url; this.readyState = 0; this.sent = []; socks.push(this); }
  send(t) { this.sent.push(JSON.parse(t)); }
  close() { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.(); }
  open() { this.readyState = 1; this.onopen(); }
  say(m) { this.onmessage({ data: JSON.stringify(m) }); }
}
const last = () => socks.at(-1), ROOM = { t: 'room', room: 'AB3CD', you: 2, key: 'ключ', host: 1, players: [{ id: 1 }, { id: 2 }] };
const pass = (ms) => { for (let left = ms; left > 0; left -= 100) { clock += Math.min(100, left); mock.timers.tick(Math.min(100, left)); } };
function start() {
  const log = [], on = Object.fromEntries(['room', 'msg', 'lost', 'close', 'error'].map((k) => [k, (...a) => log.push([k, ...a])]));
  return { log, net: createRooms({ game: 'onoyo', port: 8085, noAnswer: 'молчит', noConnect: 'нельзя', refusal: (m) => m.code }, on) };
}
function inRoom() { const s = start(); s.net.enter('Аня', 'AB3CD'); last().open(); last().say(ROOM); return s; }

beforeEach(() => {
  mock.timers.reset(); mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); mock.restoreAll(); mock.method(performance, 'now', () => clock);
  socks = []; memory = new Map(); clock = 1000;
  Object.assign(globalThis, { WebSocket: Sock, location: { hostname: 'localhost', search: '' }, addEventListener: (_, f) => { pagehide = f; },
    sessionStorage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } });
});

test('адрес сервера', () => {
  assert.equal(serverUrl('almost', 8087, { hostname: 'minoyo-games.pages.dev', search: '' }), 'wss://market.aurora-friend.store/almost/ws');
  assert.equal(serverUrl('almost', 8087, { hostname: 'localhost', search: '' }), 'ws://localhost:8087/ws');
  assert.equal(serverUrl('almost', 8087, { hostname: 'localhost', search: '?server=wss://x/ws' }), 'wss://x/ws');
});
test('создать комнату, войти, переслать', () => {
  const { log, net } = start(); net.enter('Аня'); last().open(); assert.deepEqual(last().sent, [{ t: 'create', name: 'Аня' }, { t: 'ping' }]);
  last().say({ ...ROOM, you: 1 }); assert.ok(net.isHost && net.room === 'AB3CD');
  net.say({ x: 1 }); net.say({ x: 2 }, 2); assert.deepEqual(last().sent.slice(2), [{ t: 'send', d: { x: 1 } }, { t: 'send', to: 2, d: { x: 2 } }]);
  last().say({ t: 'msg', from: 2, d: 'привет' }); last().onmessage({ data: 'не json' }); assert.deepEqual(log.at(-1), ['msg', 2, 'привет']);
});
test('обрыв: возвращается на своё место по ключу', () => {
  const { log, net } = inRoom(); last().close(); assert.ok(net.lost); assert.deepEqual(log.at(-1), ['lost']);
  pass(700); assert.equal(socks.length, 2); last().open(); assert.deepEqual(last().sent[0], { t: 'resume', room: 'AB3CD', key: 'ключ', name: 'Аня' });
  last().say(ROOM); assert.ok(!net.lost); assert.deepEqual(log.at(-1), ['room', 1, true]);
});
test('обрыв надолго: комната закрывается, попытки прекращаются', () => {
  const { log, net } = inRoom(); last().close(); for (let i = 0; i < 60; i++) { pass(700); if (last().readyState === 0) last().close(); }
  assert.deepEqual(log.at(-1), ['close']); assert.equal(net.room, null); const tries = socks.length; pass(20000); assert.equal(socks.length, tries);
});
test('сервер замолчал, а соединение не закрылось', () => { const { net } = inRoom(); pass(10000); assert.ok(net.lost); });
test('сервер не отвечает и отказывает', () => {
  const a = start(); a.net.enter('Аня'); pass(8000); assert.deepEqual(a.log, [['error', 'молчит']]);
  const b = start(); b.net.enter('Аня', 'ZZZZZ'); last().open(); last().say({ t: 'error', code: 'not_found', text: '…' }); assert.deepEqual(b.log, [['error', 'not_found']]); assert.ok(!b.net.open);
  globalThis.WebSocket = class { constructor() { throw new Error(); } }; const c = start(); c.net.enter('Аня'); assert.deepEqual(c.log, [['error', 'нельзя']]);
});
test('перезагрузка страницы: место помнится, но недолго; вышел сам — не помнится', () => {
  const { net } = inRoom(); pagehide(); const back = net.back(); assert.deepEqual([back.room, back.key, back.name], ['AB3CD', 'ключ', 'Аня']);
  memory.set('onoyo:room', JSON.stringify({ ...back, at: Date.now() - 19000 })); assert.equal(net.back(), null);
  memory.set('onoyo:room', 'мусор'); assert.equal(net.back(), null);
  pagehide(); net.leave(); assert.equal(net.back(), null); assert.equal(last().sent.at(-1).t, 'leave');
});
