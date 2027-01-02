/** Форматирует игровое время с точностью до тика.
 * @param {number} ms Миллисекунды от сервера. @returns {string} Минуты, секунды и десятые доли. */
export function elapsed(ms) {
  const pad = n => String(n).padStart(2, '0');
  return pad(Math.floor(ms / 60000)) + ':' + pad(Math.floor(ms / 1000) % 60) + ',' + Math.floor(ms / 100) % 10;
}

/** Отбрасывает запоздалые ответы и чужие комнаты. Номер тика при рестарте обнуляется.
 * @param {string} room Комната. @param {object|null} current Последний снимок.
 * @param {object} next Ответ HTTP или снимок WebSocket. @returns {boolean} Можно отобразить. */
export function newer(room, current, next) {
  return next.room === room && (!current || next.revision > current.revision);
}

/** Одно подключение панели. При закрытии отменяет повторы, команды никогда не повторяются.
 * @param {Function} render Обновление представления. @param {Function} log Результат команды.
 * @returns {object} Методы отправки и остановки. */
export function connect(render, log) {
  let session, retry, closed = false, pending = false;
  const sockets = new Map();
  const state = { room: '', live: null, other: null, pending, latency: null };
  const draw = () => { if (!closed) render({ ...state, pending }); };

  /** Сбрасывает старые каналы при обрыве. @returns {void} */
  function reconnect() {
    if (closed || retry) return;
    session = null;
    for (const socket of sockets.values()) socket.close();
    sockets.clear();
    state.live = state.other = state.latency = null;
    draw();
    retry = setTimeout(start, 1500);
  }

  /** Открывает два потока только для чтения. @returns {Promise<void>} */
  async function start() {
    retry = null;
    try {
      const response = await fetch('/clock', { cache: 'no-store', signal: AbortSignal.timeout(3500) });
      if (!response.ok) return reconnect();
      const config = await response.json();
      if (closed) return;
      session = config.session;
      state.room = config.room;
      const other = state.room === 'a' ? 'b' : 'a';
      for (const [field, room] of [['live', state.room], ['other', other]]) {
        const socket = new WebSocket(config.ws + '/lab/' + room + '/ws');
        sockets.set(room, socket);
        socket.onmessage = e => {
          if (sockets.get(room) !== socket) return;
          const next = JSON.parse(e.data);
          if (!newer(room, state[field], next)) return;
          state[field] = next;
          draw();
        };
        socket.onclose = () => { if (sockets.get(room) === socket) reconnect(); };
      }
    } catch { reconnect(); }
  }

  /** Подтверждает команду по ответу Rust. @param {object} body Команда. @returns {Promise<void>} */
  async function send(body) {
    if (closed || !state.live || pending) return;
    const token = session, channel = sockets.get(state.room), started = performance.now();
    pending = true;
    draw();
    try {
      const response = await fetch('/clock', {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-castle-session': token },
        body: JSON.stringify(body), signal: AbortSignal.timeout(4000),
      });
      const data = response.ok ? await response.json() : await response.text();
      if (closed || session !== token || sockets.get(state.room) !== channel) return;
      state.latency = Math.round(performance.now() - started);
      if (!response.ok) {
        log(body, null, data || response.status);
        if ([403, 503].includes(response.status)) reconnect();
        return;
      }
      if (newer(state.room, state.live, data)) state.live = data;
      log(body, data);
    } catch {
      if (!closed && sockets.get(state.room) === channel) { log(body, null, 'lost'); reconnect(); }
    } finally { pending = false; draw(); }
  }

  draw();
  addEventListener('offline', reconnect);
  start();
  return { send, close() {
    closed = true;
    removeEventListener('offline', reconnect);
    clearTimeout(retry);
    for (const socket of sockets.values()) socket.close();
    sockets.clear();
  } };
}
