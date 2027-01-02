import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createNetwork } from '../../games/gravedigger/js/network.js';
import { createGame } from '../../games/gravedigger/js/game.js';

// Запуск из корня после cargo run --locked --manifest-path server/gravedigger/Cargo.toml
const sockets = [], peers = [], errors = [], messages = [];
const url = process.env.GRAVEDIGGER_SERVER || 'ws://127.0.0.1:8094/ws';
globalThis.location = new URL('http://localhost/?server=' + encodeURIComponent(url));
globalThis.addEventListener = () => {};
globalThis.WebSocket = class extends WebSocket {
  constructor(address) { super(address); sockets.push(this); }
};
async function until(check) {
  for (let i = 0; i < 300; i++) {
    if (check()) return;
    await wait(10);
  }
  assert.fail(String(check));
}
const input = {mx:1,my:0,attack:true,heavy:false,guard:false,use:false,roll:false,heal:false};
try {
  for (let i = 0; i < 5; i++) {
    const net = createNetwork({ full:'full' }, {
      room() {}, lost() {}, close() {}, error(e) { errors.push(e); },
      msg(from, data) { messages.push({i, from, data}); },
    });
    peers.push(net);
    net.enter('P'+i, peers[0].room || '');
    await until(() => i < 4 ? net.room : errors.length);
  }
  const [a,b,c,d] = peers;
  assert.deepEqual(errors,['full']);
  assert.deepEqual(a.ids,[0,1,2,3]);
  sockets[2].close();
  await until(() => c.lost && a.ids.length === 3);
  await until(() => !c.lost && a.ids.length === 4);
  assert.equal(c.you,2);
  c.say({input});
  await until(() => messages.length);
  assert.deepEqual(messages.pop(),{i:0,from:2,data:{input}});
  const state = createGame(a.ids);
  a.say({state},3);
  await until(() => messages.length);
  assert.deepEqual(messages.pop(),{i:3,from:0,data:{state}});
  a.leave();
  await until(() => b.isHost);
  assert.deepEqual(b.ids,[1,2,3]);
  c.leave();
  await until(() => b.ids.length === 2);
  // Имитация пропуска каждого второго снимка и задержки оставшихся на 200 мс.
  for (let n = 0; n < 6; n++) if (n % 2) setTimeout(() => b.say({state:{...state,deaths:n}}),200);
  await until(() => messages.length === 3);
  assert.deepEqual(messages.map(m => [m.i,m.from,m.data.state.deaths]), [[3,1,1],[3,1,3],[3,1,5]]);
  const burst = new WebSocket(url);
  const ping = () => burst.send('{"t":"ping"}');
  burst.onopen = ping;
  let limited = false;
  burst.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'pong') ping();
    if (m.code === 'rate_limited') limited = true;
  };
  await until(() => limited);
  burst.close();
  console.log('OK: 4 места, отказ пятому, возврат на место, команды, личный снимок, смена ведущего, задержка, лимит частоты');
} finally {
  for (const net of peers) net.leave();
  for (const socket of sockets) socket.close();
}
