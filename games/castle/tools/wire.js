const key = 'castle.match.v1';
const encoder = new TextEncoder();

/** Сохраняет право на место только до закрытия вкладки.
 * @param {object|null} session Код и токен либо удаление. @returns {void} */
function remember(session) {
  try {
    if (session) sessionStorage.setItem(key, JSON.stringify(session));
    else sessionStorage.removeItem(key);
  } catch { /* При запрете хранилища возврат работает до перезагрузки. */ }
}

/** Канал матча. Подключение начинается по запросу, повторяются только попытки возврата.
 * @param {Function} onChange Публичное состояние и размеры JSON в байтах UTF-8.
 * @param {Function} makeSocket Фабрика одного соединения.
 * @returns {object} Управление входом, командами и отключением. */
export function connectMatch(onChange, makeSocket = () => new WebSocket('/castle/ws')) {
  let socket, session, retry, heartbeat, timeout, attempts = 0, pingId = 0;
  let status = 'closed', code = null, slot = null, state = null, error = null;
  const pings = new Map();
  const metrics = { rtt: null, drift: null, sent: 0, received: 0, snapshot: null, delta: null };

  /** Передаёт интерфейсу копию счётчиков без данных авторизации. @returns {void} */
  function publish() {
    onChange({ status, code, slot, state, error, metrics: { ...metrics, queue: socket?.bufferedAmount ?? 0 } });
  }

  /** Отвязывает обработчики до закрытия сокета, чтобы поздние события не меняли новый матч.
   * @returns {void} */
  function stop() {
    clearTimeout(retry);
    clearInterval(heartbeat);
    clearTimeout(timeout);
    pings.clear();
    metrics.rtt = metrics.drift = null;
    const old = socket;
    socket = null;
    old?.close();
  }

  /** Завершает попытки возврата. @param {string|null} reason Отказ или нормальное завершение.
   * @returns {void} */
  function finish(reason) {
    stop();
    remember(null);
    session = null;
    status = 'closed';
    error = reason;
    publish();
  }

  /** Сохраняет последний снимок и пытается занять прежнее место.
   * @param {boolean} auto Повторять подключение. @returns {void} */
  function lost(auto) {
    if (!session) return finish('network');
    stop();
    status = 'offline';
    error = null;
    if (auto) retry = setTimeout(restore, Math.min(4000, 500 * 2 ** attempts++));
    publish();
  }

  /** Отправляет сообщение без накопления команд при обрыве.
   * @param {object} body Сообщение протокола. @returns {boolean} Передано в сокет. */
  function write(body) {
    if (socket?.readyState !== 1) return false;
    const json = JSON.stringify(body);
    const size = encoder.encode(json).length;
    if (size > 1024 || socket.bufferedAmount + size > 16384) return false;
    socket.send(json);
    metrics.sent += size;
    return true;
  }

  /** Проверяет живость даже при пропаже сети без события закрытия. @returns {void} */
  function ping() {
    const now = performance.now();
    if (pings.size && now - pings.values().next().value > 8000) return lost(true);
    if (!write({ op: 'ping', id: ++pingId })) return lost(true);
    pings.set(pingId, now);
  }

  /** Применяет только сообщения актуального подключения. Тик может совпадать в лобби.
   * @param {string} data Текст полученного кадра. @returns {void} */
  function receive(data) {
    let msg;
    try { msg = JSON.parse(data); }
    catch { return finish('invalid'); }
    const bytes = encoder.encode(data).length;
    metrics.received += bytes;
    if (msg?.op === 'error') {
      if (msg.reason === 'expired' || msg.reason === 'missing') return finish(msg.reason);
      if (status !== 'online') {
        if (session && msg.reason === 'busy') return lost(true);
        return finish(msg.reason);
      }
      error = msg.reason;
    } else if (status === 'connecting') {
      if (msg?.op !== 'welcome' || !msg.token || !msg.state || (code && code !== msg.code) ||
          (slot !== null && slot !== msg.slot)) return finish('invalid');
      clearTimeout(timeout);
      code = msg.code;
      slot = msg.slot;
      session = { code, token: msg.token };
      remember(session);
      status = 'online';
      state = msg.state;
      metrics.snapshot = bytes;
      metrics.delta = null;
      attempts = 0;
      heartbeat = setInterval(ping, 1000);
    } else if (msg?.op === 'pong' && pings.has(msg.id)) {
      metrics.rtt = Math.round(performance.now() - pings.get(msg.id));
      metrics.drift = msg.tick - state.tick;
      for (const id of pings.keys()) if (id <= msg.id) pings.delete(id);
    } else if (msg?.op === 'delta' || msg?.op === 'snapshot') {
      const full = msg.op === 'snapshot';
      const next = full ? msg.state : msg.patch;
      if (!Number.isSafeInteger(next?.tick) || next.tick < state.tick) return;
      state = full ? next : { ...state, ...next };
      metrics[msg.op] = bytes;
    } else return;
    if (state?.phase === 'ended') return finish(null);
    publish();
  }

  /** Открывает отдельный сокет с ограничением времени на вход.
   * @param {object} hello Создание, вход по коду или возврат. @returns {void} */
  function dial(hello) {
    stop();
    status = 'connecting';
    error = null;
    let active;
    try { active = socket = makeSocket(); }
    catch { return lost(true); }
    timeout = setTimeout(() => lost(true), 8000);
    active.onopen = () => { if (socket === active && !write(hello)) lost(true); };
    active.onmessage = event => { if (socket === active) receive(event.data); };
    active.onclose = () => { if (socket === active) lost(true); };
    publish();
  }

  /** Возвращается по токену, не создавая заново комнату. @returns {boolean} Начата попытка. */
  function restore() {
    if (!session || socket) return false;
    dial({ op: 'resume', ...session });
    return true;
  }

  return {
    /** @param {object} hello Запрос create или join. @returns {void} */
    start(hello) {
      if (status !== 'closed') return;
      metrics.sent = metrics.received = attempts = 0;
      metrics.snapshot = metrics.delta = null;
      slot = state = null;
      code = hello.code ?? null;
      dial(hello);
    },
    /** @param {object} command Игровая команда. @returns {boolean} Передана в сокет. */
    send(command) {
      if (status !== 'online' || !write(command)) return false;
      error = null;
      return true;
    },
    /** Освобождает место без возврата. @returns {void} */
    leave() {
      if (status === 'online') write({ op: 'leave' });
      code = state = slot = null;
      finish(null);
    },
    /** Приостанавливает подключение до restore. @returns {void} */
    drop() { if (session) lost(false); },
    restore,
    /** Восстанавливает сессию вкладки после перезагрузки. @returns {boolean} Попытка начата. */
    resume() {
      if (status !== 'closed') return false;
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(key)); }
      catch { remember(null); return false; }
      if (!/^\d{6}$/.test(saved?.code) || typeof saved.token !== 'string' || !saved.token) return false;
      code = saved.code;
      session = { code, token: saved.token };
      return restore();
    },
  };
}
