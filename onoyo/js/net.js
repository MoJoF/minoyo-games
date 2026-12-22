// Соединение с сервером комнат (server/onoyo, Rust). Сервер только держит комнаты и пересылает сообщения:
// хозяин комнаты пишет всем, гости — только ему.
// Другой сервер для проверки: /onoyo/?server=wss://host:port/ws
const DEFAULT = 'wss://market.aurora-friend.store/onoyo/ws';
export function serverUrl() {
  const q = new URLSearchParams(location.search).get('server'); if (q) return q;
  return ['localhost', '127.0.0.1'].includes(location.hostname) ? `ws://${location.hostname}:8085/ws` : DEFAULT;
}

/** on: { room(m), msg(from, d), close(), error(text) } */
export function createNet(on) {
  let ws = null, timer = 0, sent = 0;
  const net = {
    room: null, you: 0, host: 0, players: [], rtt: 0,
    get isHost() { return !!net.room && net.you === net.host; },
    get open() { return !!ws && ws.readyState === 1; },
    /** Подключиться и сразу создать комнату (code пуст) или войти в неё. */
    enter(name, code) {
      net.leave(); let sock; try { sock = new WebSocket(serverUrl()); } catch { on.error('Не удалось подключиться к серверу.'); return; }
      ws = sock; let live = false; const slow = setTimeout(() => { if (!live) sock.close(); }, 8000);
      sock.onopen = () => { if (ws !== sock) return; live = true; clearTimeout(slow); net.send(code ? { t: 'join', room: code, name } : { t: 'create', name }); timer = setInterval(() => { sent = performance.now(); net.send({ t: 'ping' }); }, 5000); };
      sock.onclose = () => { clearTimeout(slow); if (ws !== sock) return; clearInterval(timer); ws = null; const was = net.room; net.room = null; net.players = []; if (!live) on.error('Сервер игры не отвечает. Попробуй позже.'); else if (was) on.close(); };
      sock.onmessage = (e) => {
        if (ws !== sock) return; let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === 'room') { const old = net.host; Object.assign(net, { room: m.room, you: m.you, host: m.host, players: m.players }); on.room(old); }
        else if (m.t === 'msg') on.msg(m.from, m.d);
        else if (m.t === 'pong') net.rtt = Math.round(performance.now() - sent);
        else if (m.t === 'error') { on.error(m.text); if (!net.room) net.leave(); }
      };
    },
    leave() { clearInterval(timer); const s = ws; ws = null; net.room = null; net.players = []; if (s) s.close(); },
    send(m) { if (net.open) ws.send(JSON.stringify(m)); },
    say(d, to) { net.send(to === undefined ? { t: 'send', d } : { t: 'send', to, d }); },
  };
  return net;
}
