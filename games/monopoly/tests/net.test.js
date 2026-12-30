// Сетевая партия: снимок хоста доходит до гостя целым, чужое и лишнее не ломает игру
import './page.js';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { BOARD, applyBoard } = await import('../js/data.js');
await import('../js/state.js');
const { controlsSeat, netApplyState, netMessage, netSnapshot } = await import('../js/net.js');

const player = (id, pos = 0) => ({ id, name: `Игрок ${id}`, money: 1000 + id, pos, bot: false, bankrupt: false });
beforeEach(() => {
  applyBoard('full');
  Object.assign(globalThis, { players: [player(0), player(1)], current: 1, phase: 'roll', busy: false, gameOver: false, dice: [3, 4], logLines: [], activeModal: null, debt: null, timerOn: false, tokenVisual: [] });
  Object.assign(net, { role: 'guest', seat: 1, started: true, roster: [] });
});
/** Снимок, прошедший через сеть. */
const sent = (change) => { change?.(); return JSON.parse(JSON.stringify(netSnapshot())); };
const clear = () => { applyBoard('full'); players = []; current = 0; dice = [0, 0]; };

test('гость получает то же, что у хоста', () => {
  const s = sent(() => { BOARD[1].owner = 1; BOARD[1].houses = 3; BOARD[3].mort = true; }); clear(); netApplyState(s);
  assert.deepEqual(sent(), s); assert.deepEqual([BOARD[1].owner, BOARD[1].houses, BOARD[3].mort, players[1].money, current], [1, 3, true, 1001, 1]);
});
test('быстрая доска хоста открывается и у гостя', () => {
  const s = sent(() => { applyBoard('quick'); BOARD[1].owner = 0; }); clear(); netApplyState(s); assert.equal(BOARD.length, 20); assert.equal(BOARD[1].owner, 0);
});
test('хосту чужой снимок не навязать', () => { const s = sent(); s.players[0].money = 999999; net.role = 'host'; netApplyState(s); assert.equal(players[0].money, 1000); });
test('пустой снимок и неизвестные сообщения не роняют игру', () => {
  for (const m of [{ t: 'state' }, { t: 'state', s: null }, { t: 'pong' }, { t: 'новое' }, {}]) assert.doesNotThrow(() => netMessage(m), JSON.stringify(m));
});
test('кто чем управляет', () => {
  assert.deepEqual([controlsSeat(0), controlsSeat(1)], [false, true]);
  Object.assign(net, { role: 'host', roster: [{ seat: 0, connected: true }, { seat: 1, connected: true }, { seat: 2, connected: false }] }); assert.deepEqual([0, 1, 2].map(controlsSeat), [true, false, true], 'за отключившегося ходит хост');
  net.started = false; assert.ok(controlsSeat(1));
});
