// Smoke-тест сервера: поднимает его на свободном порту и проходит весь путь
// create → join → start → state → intent → disconnect.
import WebSocket from 'ws';
import { startServer } from './server/index.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  PASS', name); } else { fail++; console.log('  FAIL', name, extra); } };
const connect = (url) => new Promise((res, rej) => {
  const ws = new WebSocket(url);
  ws.queue = [];
  ws.waiters = [];
  ws.on('message', data => {
    let m; try { m = JSON.parse(data); } catch { return; }
    const i = ws.waiters.findIndex(w => w.pred(m));
    if (i >= 0) { const w = ws.waiters.splice(i, 1)[0]; clearTimeout(w.timer); w.res(m); return; }
    ws.queue.push(m);
  });
  ws.on('open', () => res(ws));
  ws.on('error', rej);
});
const waitMsg = (ws, pred, ms = 4000) => new Promise((res, rej) => {
  const i = ws.queue.findIndex(pred);
  if (i >= 0) return res(ws.queue.splice(i, 1)[0]);
  const w = { pred, res, rej, timer: setTimeout(() => {
    const j = ws.waiters.indexOf(w);
    if (j >= 0) ws.waiters.splice(j, 1);
    rej(new Error('timeout waiting message'));
  }, ms) };
  ws.waiters.push(w);
});

const srv = await startServer({ port: 0, log: () => {} });
const url = `ws://127.0.0.1:${srv.port}`;
try {
  const health = await fetch(`http://127.0.0.1:${srv.port}/`).then(r => r.text());
  ok('health endpoint', health.includes('monopoly-server ok'), health);

  const a = await connect(url), b = await connect(url);
  a.send(JSON.stringify({ t: 'hello', v: 1 }));
  ok('welcome', (await waitMsg(a, m => m.t === 'welcome')).v === 1);

  a.send(JSON.stringify({ t: 'create', name: 'Хост' }));
  const opened = await waitMsg(a, m => m.t === 'opened');
  ok('room opened', /^[A-Z2-9]{6}$/.test(opened.code) && opened.seat === 0, JSON.stringify(opened));
  const rosterA = await waitMsg(a, m => m.t === 'roster');
  ok('roster after create', rosterA.players[0].name === 'Хост' && !rosterA.started, JSON.stringify(rosterA));

  b.send(JSON.stringify({ t: 'join', code: opened.code, name: 'Гость' }));
  const joined = await waitMsg(b, m => m.t === 'joined');
  ok('guest joined seat 1', joined.seat === 1, JSON.stringify(joined));
  const rosterB = await waitMsg(b, m => m.t === 'roster');
  ok('roster shows guest', rosterB.players[1].name === 'Гость' && rosterB.players[1].connected, JSON.stringify(rosterB));

  // bad code
  const c = await connect(url);
  c.send(JSON.stringify({ t: 'join', code: 'ZZZZZZ', name: 'X' }));
  ok('bad code rejected', (await waitMsg(c, m => m.t === 'fail')).reason === 'no-room');
  c.close();

  // host starts
  a.send(JSON.stringify({ t: 'start', names: ['Хост', 'Гость'] }));
  const started = await waitMsg(b, m => m.t === 'started');
  ok('started broadcast', started.count === 2 && started.names[1] === 'Гость', JSON.stringify(started));

  // host state → guest
  a.send(JSON.stringify({ t: 'state', s: { phase: 'roll', current: 0, players: [{ money: 1500 }, { money: 1500 }] } }));
  const st = await waitMsg(b, m => m.t === 'state');
  ok('state relayed to guest', st.s.current === 0 && st.s.players.length === 2, JSON.stringify(st.s));

  // guest intent → host
  b.send(JSON.stringify({ t: 'intent', k: 'action', v: 'roll' }));
  const it = await waitMsg(a, m => m.t === 'intent');
  ok('intent relayed to host with seat', it.from === 1 && it.k === 'action' && it.v === 'roll', JSON.stringify(it));

  // host cannot send intents, guest cannot send state
  let leaked = false;
  const spyA = d2 => { if (String(d2).includes('hacked') || String(d2).includes('"k":"action"')) leaked = true; };
  const spyB = d2 => { if (String(d2).includes('hacked') || String(d2).includes('"from":0')) leaked = true; };
  a.on('message', spyA);
  b.on('message', spyB);
  a.send(JSON.stringify({ t: 'intent', k: 'action', v: 'roll' }));
  b.send(JSON.stringify({ t: 'state', s: { hacked: true } }));
  await new Promise(r => setTimeout(r, 250));
  a.off('message', spyA);
  b.off('message', spyB);
  ok('host intent & guest state ignored', !leaked);

  // late joiner gets last state
  const d = await connect(url);
  d.send(JSON.stringify({ t: 'join', code: opened.code, name: 'Наблюдатель' }));
  await waitMsg(d, m => m.t === 'joined');
  const late = await waitMsg(d, m => m.t === 'state');
  ok('late joiner gets cached state', late.s.phase === 'roll', JSON.stringify(late.s));

  // комната на 6 игроков: шестой занимает место, седьмому — full
  const h6 = await connect(url);
  h6.send(JSON.stringify({ t: 'create', name: 'И1' }));
  const opened6 = await waitMsg(h6, m => m.t === 'opened');
  const seats6 = [h6];
  for (let i = 2; i <= 6; i++) {
    const w = await connect(url);
    w.send(JSON.stringify({ t: 'join', code: opened6.code, name: 'И' + i }));
    const j = await waitMsg(w, m => m.t === 'joined');
    ok('6-room: player ' + i + ' on seat ' + (i - 1), j.seat === i - 1, JSON.stringify(j));
    seats6.push(w);
  }
  h6.send(JSON.stringify({ t: 'start', names: ['И1', 'И2', 'И3', 'И4', 'И5', 'И6'] }));
  const started6 = await waitMsg(seats6[5], m => m.t === 'started');
  ok('6-player game started', started6.count === 6 && started6.names.length === 6, JSON.stringify(started6));
  const w7 = await connect(url);
  w7.send(JSON.stringify({ t: 'join', code: opened6.code, name: 'И7' }));
  ok('7th player refused (full)', (await waitMsg(w7, m => m.t === 'fail')).reason === 'full');
  w7.close();
  for (const w of seats6) w.close();
  await new Promise(r => setTimeout(r, 250));

  // подбор игры: двое попадают в одну комнату, третий спокойно выходит из очереди
  const m1 = await connect(url), m2 = await connect(url), m3 = await connect(url);
  m1.send(JSON.stringify({ t: 'match', name: 'М1' }));
  m2.send(JSON.stringify({ t: 'match', name: 'М2' }));
  const m1o = await waitMsg(m1, m => m.t === 'opened');
  const m2j = await waitMsg(m2, m => m.t === 'joined');
  ok('matchmaking: pair in one room', m1o.code === m2j.code && m1o.seat === 0 && m2j.seat === 1, JSON.stringify([m1o, m2j]));
  m3.send(JSON.stringify({ t: 'match', name: 'М3' }));
  await new Promise(r => setTimeout(r, 150));
  m3.send(JSON.stringify({ t: 'unmatch' }));
  m1.close(); m2.close(); m3.close();
  await new Promise(r => setTimeout(r, 250));

  // guest leaves → roster
  b.close();
  const roster2 = await waitMsg(a, m => m.t === 'roster' && !m.players[1].connected);
  ok('guest disconnect in roster', roster2.players[1].connected === false, JSON.stringify(roster2));

  // host leaves → room closed for others
  a.close();
  const closed = await waitMsg(d, m => m.t === 'closed');
  ok('host leaves closes room', closed.reason === 'host', JSON.stringify(closed));
  d.close();

  // origins
  const { isAllowedOrigin, parseOrigins, cleanName } = await import('./server/index.mjs');
  const allowed = parseOrigins('https://site.dev,*.site.dev,http://localhost:*');
  ok('origin rules',
    isAllowedOrigin('https://site.dev', allowed) &&
    isAllowedOrigin('http://localhost:3000', allowed) &&
    isAllowedOrigin('https://branch.site.dev', allowed) &&
    !isAllowedOrigin('https://evil.dev', allowed) &&
    !isAllowedOrigin('https://site.dev.evil.example', allowed) &&
    !isAllowedOrigin('http://localhost.evil.example', allowed));
  ok('cleanName', cleanName('  Игорь  ', null) === 'Игорь' && cleanName('', 'X') === 'X');
} catch (e) {
  fail++;
  console.log('SMOKE CRASH:', e.message);
} finally {
  await srv.close();
}
console.log(`RESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
