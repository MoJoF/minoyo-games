// Снимок боя из сети: целый читаем, обрезанный и испорченный — отбрасываем
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACK_BYTES, ACTOR_BYTES, BULLET_BYTES, HOT_KIND, SHELL_EXTRA_BYTES, isWholeHotPacket } from '../js/hot-packet.js';

const PELLET = 1, SHELL = 2;
/** Снимок, как его пишет encodeHot: kinds — виды снарядов, acks — null: старый снимок без пультов. */
function packet({ actors = 2, kinds = [PELLET, SHELL, PELLET], acks = 1, time = 12.5 } = {}) {
  const shells = kinds.filter((k) => (k & 7) === SHELL).length;
  const bytes = new Uint8Array(7 + actors * ACTOR_BYTES + 2 + kinds.length * BULLET_BYTES + shells * SHELL_EXTRA_BYTES + (acks === null ? 0 : 1 + acks * ACK_BYTES)), view = new DataView(bytes.buffer);
  bytes[0] = HOT_KIND; view.setFloat32(1, time); view.setUint16(5, actors);
  let at = 7 + actors * ACTOR_BYTES; view.setUint16(at, kinds.length); at += 2;
  for (const kind of kinds) { bytes[at + BULLET_BYTES - 1] = kind; at += BULLET_BYTES + ((kind & 7) === SHELL ? SHELL_EXTRA_BYTES : 0); }
  if (acks !== null) bytes[at] = acks;
  return bytes;
}

test('целый снимок принимается', () => {
  for (const what of [{}, { actors: 0, kinds: [], acks: 0 }, { acks: null }, { acks: 3 }, { kinds: Array(600).fill(SHELL | 8 | 32) }]) assert.ok(isWholeHotPacket(packet(what)), JSON.stringify(what).slice(0, 60));
});
test('снимок внутри чужого буфера читается со своего места', () => {
  const inner = packet(), outer = new Uint8Array(inner.length + 9).fill(255); outer.set(inner, 4);
  assert.ok(isWholeHotPacket(outer.subarray(4, 4 + inner.length)));
});
test('обрезанный в любом месте — нет', () => {
  const whole = packet(), noAcks = whole.length - 1 - ACK_BYTES;
  for (let n = 0; n < whole.length; n++) assert.equal(isWholeHotPacket(whole.subarray(0, n)), n === noAcks, `длина ${n}`);   // ровно без пультов — это прежний вид снимка
});
test('пустой, чужой и с невозможными числами — нет', () => {
  assert.equal(isWholeHotPacket(new Uint8Array(0)), false);
  const alien = packet(); alien[0] = 9; assert.equal(isWholeHotPacket(alien), false);
  assert.equal(isWholeHotPacket(packet({ time: NaN })), false); assert.equal(isWholeHotPacket(packet({ time: Infinity })), false);
  const crowd = packet(); new DataView(crowd.buffer).setUint16(5, 65535); assert.equal(isWholeHotPacket(crowd), false, 'обещано танков больше, чем пришло');
  const salvo = packet({ actors: 0 }); new DataView(salvo.buffer).setUint16(7, 65535); assert.equal(isWholeHotPacket(salvo), false, 'снарядов больше, чем пришло');
});
test('лишние байты в конце не мешают', () => { const long = new Uint8Array(packet().length + 5); long.set(packet()); assert.ok(isWholeHotPacket(long)); });
test('случайный мусор не роняет проверку', () => {
  let seed = 7; const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8;
  for (let i = 0; i < 5000; i++) { const junk = Uint8Array.from({ length: random() % 200 }, () => random() & 255); junk[0] = HOT_KIND; assert.equal(typeof isWholeHotPacket(junk), 'boolean'); }
});
