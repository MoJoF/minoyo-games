// Соединение с сервером комнат (server/shared/src/rooms.rs). Общее для Onoyo, Almost и «Буквально на час».
// Сервер только держит комнаты и пересылает сообщения: хозяин комнаты пишет всем, гости — только ему.
// Связь оборвалась — сервер 20 секунд держит место, и мы сами возвращаемся на него по ключу.

const HOST = 'wss://market.aurora-friend.store', HOLD = 18e3, DEAF = 6e3;   // сколько мс возвращаемся; сколько ждём ответа на ping, пока не решим, что связи нет

/**
 * Адрес сервера игры.
 *
 * @param {string} game - Папка игры, она же путь на сервере: 'onoyo'.
 * @param {number} port - Порт сервера на своём компьютере.
 * @param {{hostname: string, search: string}} at - Адрес страницы. ?server=wss://host:port/ws — другой сервер для проверки.
 * @returns {string} Адрес WebSocket.
 */
export function serverUrl(game, port, at) {
  const asked = new URLSearchParams(at.search).get('server'); if (asked) return asked;
  return ['localhost', '127.0.0.1'].includes(at.hostname) ? `ws://${at.hostname}:${port}/ws` : `${HOST}/${game}/ws`;
}

/**
 * Комната игры по сети.
 *
 * @param {{game: string, port: number, noAnswer: string, noConnect: string, refusal: (m: {code: string, text: string}) => string}} about
 *   Папка игры и порт (см. serverUrl); слова, если сервер молчит и если соединиться нельзя; ответ на отказ сервера.
 * @param {{room: Function, msg: Function, lost: Function, close: Function, error: Function}} on
 *   room(старый хозяин, вернулись ли после обрыва), msg(from, d), lost(), close(), error(text).
 */
export function createRooms(about, on) {
  const url = serverUrl(about.game, about.port, location), MEMO = `${about.game}:room`;
  let ws = null, timer = 0, again = 0, sent = 0, asked = 0, key = '', name = '', lostAt = 0;
  const now = () => performance.now();
  const net = {
    room: null, you: 0, host: 0, players: [], rtt: 0,
    get isHost() { return !!net.room && net.you === net.host; },
    get open() { return !!ws && ws.readyState === 1; },
    /** Связь оборвалась, возвращаемся в ту же комнату. */
    get lost() { return lostAt > 0; },
    /** Подключиться и сразу создать комнату (code пуст) или войти в неё; с ключом — вернуться на своё место. */
    enter(who, code, old = '') { net.leave(); name = who; dial(old ? { t: 'resume', room: code, key: old, name } : code ? { t: 'join', room: code, name } : { t: 'create', name }); },
    leave() { net.send({ t: 'leave' }); drop(); key = ''; memo(null); },
    send(m) { if (net.open) ws.send(JSON.stringify(m)); },
    say(d, to) { net.send(to === undefined ? { t: 'send', d } : { t: 'send', to, d }); },
    /** Страницу только что перезагрузили посреди игры: { room, key, name } — куда вернуться. */
    back() { try { const m = JSON.parse(sessionStorage.getItem(MEMO)); return m && m.key && Date.now() - m.at < HOLD ? m : null; } catch { return null; } },
  };
  const memo = (m) => { try { if (m) sessionStorage.setItem(MEMO, JSON.stringify(m)); else sessionStorage.removeItem(MEMO); } catch { /* память закрыта — просто не вернёмся сами */ } };
  addEventListener('pagehide', () => { if (net.room && key) memo({ room: net.room, key, name, at: Date.now() }); });
  function drop() { clearInterval(timer); clearTimeout(again); lostAt = asked = 0; const s = ws; ws = null; net.room = null; net.players = []; if (s) s.close(); }
  function gone(sock) {
    if (ws !== sock) return; clearInterval(timer); ws = null; asked = 0;
    if (net.room && !lostAt && (key || !net.isHost)) { lostAt = now(); on.lost(); }   // старый сервер ключей не даёт: гость войдёт заново, а хозяина уже сменили
    if (lostAt && now() - lostAt < HOLD) { again = setTimeout(() => dial(key ? { t: 'resume', room: net.room, key, name } : { t: 'join', room: net.room, name }), 700); return; }
    const was = net.room; drop(); if (was) on.close(); else on.error(about.noAnswer);
  }
  function dial(hello) {
    let sock; try { sock = new WebSocket(url); } catch { drop(); on.error(about.noConnect); return; }
    ws = sock; let live = false; const slow = setTimeout(() => { if (!live) { gone(sock); sock.close(); } }, lostAt ? 4000 : 8000);
    const ping = () => { if (asked && now() - asked > DEAF) { gone(sock); sock.close(); return; } sent = now(); asked ||= sent; net.send({ t: 'ping' }); };
    sock.onopen = () => { if (ws !== sock) return; live = true; clearTimeout(slow); net.send(hello); ping(); timer = setInterval(ping, 2500); };
    sock.onclose = () => { clearTimeout(slow); gone(sock); };
    sock.onmessage = (e) => {
      if (ws !== sock) return; let m; try { m = JSON.parse(e.data); } catch { return; } asked = 0;
      if (m.t === 'room') { const old = net.host, back = lostAt > 0; lostAt = 0; key = m.key || ''; Object.assign(net, { room: m.room, you: m.you, host: m.host, players: m.players }); on.room(old, back); }
      else if (m.t === 'msg') on.msg(m.from, m.d);
      else if (m.t === 'pong') net.rtt = Math.round(now() - sent);
      else if (m.t === 'error') { if (lostAt) { drop(); on.close(); return; } on.error(about.refusal(m)); if (!net.room) net.leave(); }
    };
  }
  return net;
}
