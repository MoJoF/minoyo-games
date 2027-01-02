import test from 'node:test';
import assert from 'node:assert/strict';
import { createNetwork } from '../js/network.js';
import { createGame, step } from '../js/game.js';

test('Снимки принимаем только от ведущего, команды — от активного гостя', t => {
  let socket;
  globalThis.location = new URL('http://localhost/');
  globalThis.addEventListener = () => {};
  globalThis.WebSocket = class {
    constructor() { socket = this; }
    close() { this.onclose?.(); }
    receive(m) { this.onmessage({ data: JSON.stringify(m) }); }
  };
  const log = [];
  const net = createNetwork({}, { room() {}, msg(from, d) { log.push([from,d]); } });
  t.after(() => net.leave());
  net.enter('А', 'AB2CD');
  const room = {t:'room',room:'AB2CD',you:7,host:9,players:[
    {id:7,slot:1},{id:9,slot:3},{id:12,slot:0,away:true},
  ]};
  socket.receive(room);
  assert.deepEqual(net.ids,[1,3]);
  assert.equal(net.you,1);
  const send = (d, from=9) => socket.receive({t:'msg',from,d});
  let state = createGame(net.ids);
  send({state},12);
  send({state:{...state,players:[null]}});
  send({state:{...state,room:4}});
  send({state:{...state,players:[state.players[0],state.players[0]]}});
  assert.equal(log.length,0);
  for (const phase of ['play','dead','won']) {
    send({state:{...state,phase}});
    assert.equal(log.pop()[1].state.phase,phase);
  }
  Object.assign(state.players[0],{x:1070,y:300});
  state = step(state,{1:{use:true}},1/60);
  send({state});
  assert.equal(log.pop()[1].state.room,6);
  Object.assign(state.players[0],{x:2085,y:487});
  state = step(state,{1:{use:true}},1/60);
  assert.equal(state.room,1);
  for (let i=0;i<600;i++) {
    state = step(state,{1:{guard:true}},1/60);
    send({state});
    assert.equal(log.pop()[1].state.room,1);
  }
  socket.receive({...room,host:7});
  send({state});
  const input = {mx:0,my:1,guard:true};
  send({input},12);
  send({input:{...input,mx:2}});
  send({input:{...input,roll:'yes'}});
  send({input:{...input,id:1}});
  send({input});
  assert.deepEqual(log,[[3,{input}]]);
});
