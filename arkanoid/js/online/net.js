// --- ОНЛАЙН: соединение с сервером комнат (WebSocket) ---
// Сервер (server/arkanoid, Rust) только держит комнаты и пересылает сообщения:
// хост пишет всем, гости — только хосту. Формат — см. комментарий в server/arkanoid/src/main.rs.

// Сервер игры. Для проверки другого сервера: …/arkanoid/?server=wss://host:port/ws
const DEFAULT_SERVER = 'wss://market.aurora-friend.store/arkanoid/ws';
const CONNECT_TIMEOUT_MS = 8000;
const PING_EVERY_MS = 10000;

export function serverUrl() {
  const fromQuery = new URLSearchParams(location.search).get('server');
  if (fromQuery) return fromQuery;
  // Разработка: страница открыта с этого компьютера — сервер тоже здесь
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return `ws://${location.hostname}:8082/ws`;
  return DEFAULT_SERVER;
}

class Net {
  constructor() {
    this.ws = null;
    this.status = 'idle';   // 'idle' | 'connecting' | 'open' | 'closed'
    this.room = null;
    this.you = null;
    this.host = null;
    this.players = [];      // [{ id, name, slot }]
    this.rtt = 0;           // задержка до сервера туда-обратно, мс
    this.listeners = {};
    this.pingTimer = null;
    this.pingSentAt = 0;
    this.opening = null;
  }

  on(event, fn) {
    (this.listeners[event] ||= []).push(fn);
  }

  emit(event, ...args) {
    (this.listeners[event] || []).forEach(fn => {
      try { fn(...args); } catch (e) { console.error(e); }
    });
  }

  get isHost() {
    return !!this.room && this.you === this.host;
  }

  me() {
    return this.players.find(p => p.id === this.you) || null;
  }

  connect(url = serverUrl()) {
    if (this.status === 'open') return Promise.resolve();
    if (this.opening) return this.opening;
    this.status = 'connecting';
    this.opening = new Promise((resolve, reject) => {
      let ws;
      try {
        ws = new WebSocket(url);
      } catch (e) {
        this.status = 'closed';
        this.opening = null;
        reject(new Error('Не удалось подключиться к серверу.'));
        return;
      }
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Сервер не отвечает. Проверьте интернет и попробуйте ещё раз.'));
      }, CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        clearTimeout(timer);
        this.status = 'open';
        this.opening = null;
        this.startPing();
        resolve();
      };
      ws.onmessage = (e) => this.onMessage(e.data);
      ws.onclose = () => {
        clearTimeout(timer);
        const wasOpen = this.status === 'open';
        this.status = 'closed';
        this.opening = null;
        this.stopPing();
        const hadRoom = !!this.room;
        this.room = null;
        this.players = [];
        if (!wasOpen) reject(new Error('Не удалось подключиться к серверу игры.'));
        this.emit('close', { hadRoom });
      };
      ws.onerror = () => { /* подробности придут в onclose */ };
    });
    return this.opening;
  }

  disconnect() {
    if (this.ws) this.ws.close();
  }

  send(obj) {
    if (this.status !== 'open' || !this.ws) return false;
    this.ws.send(JSON.stringify(obj));
    return true;
  }

  onMessage(raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    switch (m.t) {
      case 'room': {
        const prev = { room: this.room, host: this.host, players: this.players };
        this.room = m.room;
        this.you = m.you;
        this.host = m.host;
        this.players = m.players;
        this.emit('room', prev);
        break;
      }
      case 'msg':
        this.emit('msg', m.from, m.d);
        break;
      case 'left':
        this.room = null;
        this.players = [];
        this.emit('left');
        break;
      case 'error':
        this.emit('error', m);
        break;
      case 'pong':
        if (this.pingSentAt) this.rtt = Math.round(performance.now() - this.pingSentAt);
        this.pingSentAt = 0;
        break;
    }
  }

  startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      this.pingSentAt = performance.now();
      this.send({ t: 'ping' });
    }, PING_EVERY_MS);
  }

  stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  // --- Комнаты ---
  create(name) { return this.send({ t: 'create', name }); }
  join(room, name) { return this.send({ t: 'join', room, name }); }
  leave() { return this.send({ t: 'leave' }); }

  // --- Сообщения игры ---
  toAll(d) { return this.send({ t: 'send', d }); }            // хост → все гости
  toPlayer(id, d) { return this.send({ t: 'send', to: id, d }); } // хост → один гость
  toHost(d) { return this.send({ t: 'send', d }); }           // гость → хост
}

export const net = new Net();
