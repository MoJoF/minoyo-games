// Монополия — сервер сетевой игры (WebSocket, Node.js + ws). Запуск: npm run start [-- --port 8084].
//
// Комната по коду (6 символов), хост (создатель комнаты, seat 0) ведёт партию сам:
// он присылает снимок состояния, сервер рассылает его остальным; намерения игроков
// (бросок, ответ в модальном окне, постройка) идут обратно хосту. Сервер не считает
// правила — он лишь проверяет, кто что может слать, и поддерживает состав комнаты.
//
// Клиент → сервер (JSON { t, ... }):
//   hello   { v }                      — представиться; ответ welcome { id }
//   create  { name }                   — открыть комнату (хост, seat 0); ответ opened { code, seat }
//   match   { name }                   — подбор игры: сервер соберёт комнату из желающих
//   unmatch {}                         — выйти из очереди подбора
//   join    { code, name }             — войти по коду; ответ joined { code, seat } | fail { reason }
//   leave   {}                         — выйти из комнаты
//   start   { names }                  — хост: начать игру, names — имена игроков (2..6)
//   reset   {}                         — хост: вернуться в меню (состав комнаты сохраняется)
//   state   { s }                      — хост: снимок состояния игры для остальных
//   intent  { k, v }                   — игрок: намерение (action/modal/build/sell/mort/unmort/trade) → хосту
//   ping    {}                         — ответ pong {}
//
// Сервер → клиент:
//   welcome { id } | opened { code, seat } | joined { code, seat } | fail { reason }
//   roster  { players:[{ seat, name, connected, spectator }], started, count } — состав комнаты
//   started { names, count }           — игра началась
//   state   { s }                      — снимок состояния (от хоста)
//   intent  { from, k, v }             — намерение игрока (только хосту)
//   closed  { reason }                 — комната закрыта (хост вышел)
//   pong    {}

import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve as resolvePath } from 'node:path';
import { WebSocketServer } from 'ws';

/** Порт по умолчанию: 8081 — Supermarket, 8082 — Арканоид, 8083 — Capture. */
export const DEFAULT_PORT = 8084;
const PROTOCOL_VERSION = 1;
/** Код комнаты: 6 символов без похожих (0/O, 1/I). */
export const ROOM_CODE_LENGTH = 6;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 6;
/** Наибольшее сообщение, байт (снимок состояния с запасом). */
const MAX_MESSAGE_BYTES = 64 * 1024;
/** Сколько неверных сообщений подряд терпит сервер, потом отключает. */
const MAX_BAD_MESSAGES = 20;
/** Проверочные pong'и, чтобы мёртвые соединения закрывались. */
const PING_INTERVAL_MS = 30000;
const MAX_NAME_LENGTH = 16;
/** Управляющие символы запрещены в именах. */
const CONTROL_CHARS = new RegExp('[\\u0000-\\u001f\\u007f]');

const newId = () => Math.random().toString(36).slice(2, 10);

/**
 * Можно ли подключаться со страницы этого сайта: allowed — список адресов;
 * '*.домен' — домен и все его поддомены (как в arkanoid/capture);
 * 'http://localhost:*' — любой порт. null — без проверки (разработка, тесты).
 * Без заголовка Origin (не браузер) — пускаем: проверка защищает от чужих сайтов,
 * которые открыли бы игру с этим сервером в браузере игрока.
 */
export function isAllowedOrigin(origin, allowed) {
  if (!allowed || !origin) return true;
  const host = origin.split('://')[1] || origin;
  return allowed.some((rule) => {
    if (rule.startsWith('*.')) {
      const suffix = rule.slice(2);
      return host === suffix || host.endsWith('.' + suffix);
    }
    if (rule.endsWith(':*')) {
      const base = rule.slice(0, -2);
      return origin === base || (origin.startsWith(`${base}:`) && /^\d+$/.test(origin.slice(base.length + 1)));
    }
    return origin === rule;
  });
}

/** Список сайтов из строки «адрес,адрес» (MONOPOLY_ORIGINS, --origins); пусто — без проверки. */
export function parseOrigins(text) {
  const list = String(text ?? '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
  return list.length ? list : null;
}

/** Имя игрока: обрезанные пробелы, без управляющих символов; пусто — fallback или null. */
export function cleanName(value, fallback) {
  if (typeof value !== 'string') return fallback ?? null;
  const name = value.trim().slice(0, MAX_NAME_LENGTH);
  if (!name || CONTROL_CHARS.test(name)) return fallback ?? null;
  return name;
}

/**
 * @param {{ port?: number, host?: string, log?: (text: string) => void, allowedOrigins?: string[] | null,
 *   pingMs?: number }} [options] port 0 — любой свободный (тесты)
 * @returns {Promise<{ port: number, close: () => Promise<void>, rooms: Map<string, object> }>}
 */
export function startServer({
  port = DEFAULT_PORT,
  host = '0.0.0.0',
  log = console.log,
  allowedOrigins = null,
  pingMs = PING_INTERVAL_MS,
} = {}) {
  /** @type {Map<string, object>} код → комната */
  const rooms = new Map();
  /** Очередь подбора игры: сервер собирает комнату из желающих (2..MAX_PLAYERS). */
  const matchQueue = [];
  /** @type {Set<import('ws').WebSocket>} все соединения */
  const sockets = new Set();

  const send = (ws, msg) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  };

  /** Состав комнаты: место, имя, на связи, наблюдатель (не попал в состав партии). */
  function rosterOf(room) {
    return {
      players: room.seats.map((ws, i) => ({
        seat: i,
        name: room.names[i] || 'Игрок ' + (i + 1),
        connected: !!ws,
        spectator: room.started && i >= room.count,
      })),
      started: room.started,
      count: room.count,
    };
  }
  const broadcast = (room, msg) => {
    for (const ws of room.seats) if (ws) send(ws, msg);
  };
  const broadcastRoster = (room) => broadcast(room, { t: 'roster', ...rosterOf(room) });
  const roomSockets = (room) => room.seats.filter(Boolean);

  function newCode() {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
  }

  /** Соединение покидает комнату. Хост вышел — комната закрывается для всех. */
  function leave(ws) {
    const room = ws.room;
    if (!room) return;
    const seat = room.seats.indexOf(ws);
    ws.room = null;
    ws.seat = -1;
    if (seat < 0) return;
    if (seat === 0) {
      closeRoom(room, 'host');
      return;
    }
    room.seats[seat] = null;
    if (roomSockets(room).length === 0) {
      rooms.delete(room.code);
      log(`комната ${room.code} пуста — закрыта`);
      return;
    }
    broadcastRoster(room);
    log(`комната ${room.code}: игрок ${seat + 1} вышел (${roomSockets(room).length} на связи)`);
  }

  function closeRoom(room, reason) {
    rooms.delete(room.code);
    for (const ws of roomSockets(room)) {
      ws.room = null;
      ws.seat = -1;
      send(ws, { t: 'closed', reason });
      ws.close(1001, 'room closed');
    }
    log(`комната ${room.code} закрыта (${reason})`);
  }

  /** Игрок выходит из очереди подбора (если был в ней). */
  function unmatch(ws) {
    const at = matchQueue.indexOf(ws);
    if (at >= 0) matchQueue.splice(at, 1);
  }

  /** Подбор игры: собирает комнату из очереди (первый в очереди — хост). */
  function matchTick() {
    if (matchQueue.length < 2) return;
    const count = Math.min(matchQueue.length, MAX_PLAYERS);
    const wsList = matchQueue.splice(0, count);
    const names = wsList.map((ws, i) => cleanName(ws.matchName, 'Игрок ' + (i + 1)));
    const code = newCode();
    const room = {
      code,
      seats: [...wsList, ...Array(MAX_PLAYERS - count).fill(null)],
      names: [...names, ...Array(MAX_PLAYERS - count).fill('')],
      started: false,
      count: 0,
      lastState: null,
    };
    rooms.set(code, room);
    wsList.forEach((ws, i) => {
      ws.room = room;
      ws.seat = i;
      ws.matchName = undefined;
      send(ws, { t: i === 0 ? 'opened' : 'joined', code, seat: i });
    });
    broadcastRoster(room);
    log(`подбор игры: комната ${code} собрана из ${count} игроков`);
  }

  const httpServer = createServer((req, res) => {
    // Health для docker и curl: состав и число соединений.
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`monopoly-server ok: rooms ${rooms.size}, connections ${sockets.size}\n`);
  });

  const wss = new WebSocketServer({ server: httpServer, maxPayload: MAX_MESSAGE_BYTES });

  wss.on('connection', (ws, req) => {
    if (!isAllowedOrigin(req.headers.origin, allowedOrigins)) {
      log(`отклонён Origin: ${req.headers.origin ?? '—'}`);
      ws.close(4403, 'origin not allowed');
      return;
    }
    sockets.add(ws);
    ws.room = null;
    ws.seat = -1;
    ws.bad = 0;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (data) => {
      let msg;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        if (text.length > MAX_MESSAGE_BYTES) throw new Error('too large');
        msg = JSON.parse(text);
        if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') throw new Error('bad');
      } catch {
        ws.bad += 1;
        if (ws.bad > MAX_BAD_MESSAGES) ws.close(1008, 'bad messages');
        return;
      }
      try {
        handle(ws, msg);
      } catch (error) {
        log('ошибка сообщения: ' + (error && error.message));
        ws.bad += 1;
        if (ws.bad > MAX_BAD_MESSAGES) ws.close(1011, 'error');
      }
    });

    ws.on('close', () => {
      sockets.delete(ws);
      unmatch(ws);
      leave(ws);
    });
    ws.on('error', () => { /* ошибка соединения обрабатывается закрытием */ });
  });

  function handle(ws, msg) {
    switch (msg.t) {
      case 'hello':
        send(ws, { t: 'welcome', id: newId(), v: PROTOCOL_VERSION });
        return;

      case 'ping':
        send(ws, { t: 'pong' });
        return;

      case 'create': {
        unmatch(ws);
        if (ws.room) leave(ws);
        const name = cleanName(msg.name, 'Хост');
        const code = newCode();
        const room = {
          code,
          seats: [ws, ...Array(MAX_PLAYERS - 1).fill(null)],
          names: [name, ...Array(MAX_PLAYERS - 1).fill('')],
          started: false,
          count: 0,
          lastState: null,
        };
        rooms.set(code, room);
        ws.room = room;
        ws.seat = 0;
        send(ws, { t: 'opened', code, seat: 0 });
        broadcastRoster(room);
        log(`комната ${code} открыта (хост: ${name})`);
        return;
      }

      case 'join': {
        unmatch(ws);
        if (ws.room) leave(ws);
        const code = String(msg.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) { send(ws, { t: 'fail', reason: 'no-room' }); return; }
        const name = cleanName(msg.name, null);
        if (!name) { send(ws, { t: 'fail', reason: 'bad-name' }); return; }
        // Возвращающийся игрок занимает своё место по имени, иначе — первое свободное.
        let seat = room.seats.findIndex((s, i) => !s && room.names[i] === name);
        if (seat < 0) seat = room.seats.findIndex((s) => !s);
        if (seat < 0) { send(ws, { t: 'fail', reason: 'full' }); return; }
        room.seats[seat] = ws;
        room.names[seat] = name;
        ws.room = room;
        ws.seat = seat;
        send(ws, { t: 'joined', code, seat });
        if (room.lastState) send(ws, { t: 'state', s: room.lastState });
        broadcastRoster(room);
        log(`комната ${code}: игрок ${seat + 1} (${name}) вошёл (${roomSockets(room).length} на связи)`);
        return;
      }

      case 'leave':
        leave(ws);
        return;

      case 'match': {
        unmatch(ws);
        if (ws.room) leave(ws);
        ws.matchName = cleanName(msg.name, 'Игрок');
        matchQueue.push(ws);
        log(`подбор игры: в очереди ${matchQueue.length}`);
        matchTick();
        return;
      }

      case 'unmatch':
        unmatch(ws);
        return;

      case 'start': {
        const room = ws.room;
        if (!room || ws.seat !== 0) return;
        const names = Array.isArray(msg.names) ? msg.names.slice(0, MAX_PLAYERS) : [];
        const cleaned = names.map((n, i) => cleanName(n, room.names[i] || 'Игрок ' + (i + 1)));
        if (cleaned.length < 2) { send(ws, { t: 'fail', reason: 'bad-names' }); return; }
        room.names = [...cleaned, ...room.names.slice(cleaned.length)];
        room.started = true;
        room.count = cleaned.length;
        broadcast(room, { t: 'started', names: cleaned, count: cleaned.length });
        broadcastRoster(room);
        log(`комната ${room.code}: игра начата для ${cleaned.length} игроков`);
        return;
      }

      case 'reset': {
        const room = ws.room;
        if (!room || ws.seat !== 0) return;
        room.started = false;
        room.count = 0;
        broadcastRoster(room);
        return;
      }

      case 'state': {
        const room = ws.room;
        if (!room || ws.seat !== 0 || !msg.s || typeof msg.s !== 'object') return;
        room.lastState = msg.s;
        for (const guest of roomSockets(room)) if (guest !== ws) send(guest, { t: 'state', s: msg.s });
        return;
      }

      case 'intent': {
        const room = ws.room;
        if (!room || ws.seat <= 0 || !room.started || ws.seat >= room.count) return;
        if (typeof msg.k !== 'string') return;
        const host = room.seats[0];
        if (host) send(host, { t: 'intent', from: ws.seat, k: msg.k, v: msg.v ?? null });
        return;
      }

      default:
        ws.bad += 1;
        if (ws.bad > MAX_BAD_MESSAGES) ws.close(1008, 'bad messages');
    }
  }

  const pingTimer = setInterval(() => {
    for (const ws of sockets) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, Math.max(5000, pingMs));

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      const actual = httpServer.address().port;
      log(`monopoly-server: порт ${actual} (по умолчанию ${DEFAULT_PORT})`);
      resolve({
        port: actual,
        rooms,
        close: () => new Promise((done) => {
          clearInterval(pingTimer);
          for (const ws of sockets) ws.terminate();
          wss.close(() => httpServer.close(() => done()));
        }),
      });
    });
  });
}

/* Запуск напрямую: node server/index.mjs [--port 8084] [--origins "адрес,адрес"] */
// Сравниваем нормализованные пути, а не URL-строки: import.meta.url — file:///app/server/index.mjs,
// а склейка new URL('file:///' + '/app/...') даёт file:////app/... (четыре слэша) и не совпадает,
// из-за чего в Docker сервер молча не стартовал и контейнер зацикливался на Restarting (0).
// argv[1] может быть относительным (npm/WORKDIR /app) — resolvePath поднимет его к абсолютному.
const invokedDirectly = (() => {
  if (!process.argv[1]) return false;
  try {
    return fileURLToPath(import.meta.url) === resolvePath(process.argv[1]);
  } catch {
    return false;
  }
})();
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const argOf = (name, def) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : def;
  };
  const port = Number(argOf('--port', process.env.PORT || DEFAULT_PORT));
  const origins = parseOrigins(argOf('--origins', process.env.MONOPOLY_ORIGINS || ''));
  startServer({ port, allowedOrigins: origins }).catch((error) => {
    console.error('не удалось запустить сервер:', error.message);
    process.exit(1);
  });
}
