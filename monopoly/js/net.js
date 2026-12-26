/* ============================================================================
   МОНОПОЛИЯ — сетевая игра (WebSocket): связь, сообщения, синхронизация, лобби
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { BOARD, PCOLORS, applyBoard, seasonInfo } from './data.js';
import { drawButton, drawIcon, ellipsis, fillRR, fitSize, mw, rrPath, sp, spaced, tokenXY, txt } from './engine.js';
import { Sfx, ensureMusic } from './audio.js';
import { addLog, animToken, canBuild, canMortgage, canSell, canUnmortgage, checkMonopoly, houseCost, mortgageValue, tokenAnimGen, unmortgageCost } from './rules.js';
import { onAction, resolveModal } from './turn.js';
import { tradeOfferFlow } from './trade.js';
import { debtIntent } from './debt.js';
import { openSetup, startGame } from './setup.js';
import { closeField } from './field.js';
import { fxToast } from './fx.js';
import { invalidate, updateUI } from './state.js';
/* ---------------------------- network: connection ---------------------------- */
export function serverUrl() {
  try {
    const q = new URLSearchParams(location.search).get('server');
    if (q) return q;
    const saved = localStorage.getItem('monopolyServer');
    if (saved) return saved;
  } catch (e) { /* ignore */ }
  // Фронт и бэкенд живут на разных серверах — всегда боевой адрес Caddy.
  // Локальная разница/отладка: ?server=wss://... или localStorage.monopolyServer
  return 'wss://market.aurora-friend.store/monopoly/ws';
}

export function netSend(msg) {
  if (net.ws && net.ws.readyState === 1) {
    try { net.ws.send(JSON.stringify(msg)); } catch (e) { /* ignore */ }
  }
}

/* ---------------------------- network: player name ---------------------------- */
const NAME_KEY = 'monopolyNetName';
function loadNetName() {
  try { return (localStorage.getItem(NAME_KEY) || '').trim().slice(0, 16); } catch (e) { return ''; }
}
export function saveNetName(v) {
  net.name = v;
  try { localStorage.setItem(NAME_KEY, v); } catch (e) { /* ignore */ }
}
/* своё имя, каким его знает комната */
export function netOwnName() {
  const r = net.roster.find(p => p.seat === net.seat);
  return r ? r.name : net.name;
}
/* имя меняется, только когда сервер подтвердит его новым составом комнаты */
export function netRename(v) {
  const name = (v || '').trim();
  if (!net.role || !name || name === netOwnName()) return;
  net.renaming = true;
  if (activeModal && activeModal.type === 'net') activeModal.errText = null;
  netSend({ t: 'rename', name });
}
function netApplyRoster(list) {
  const before = netOwnName();
  net.roster = list;
  const own = netOwnName();
  if (net.renaming && own !== before) {
    net.renaming = false;
    saveNetName(own);
  }
  /* посреди партии имена живут в состоянии хоста: обновляем и рассылаем снимком */
  if (net.role !== 'host' || !net.started) return;
  for (const r of list) {
    const p = players[r.seat];
    if (!p || !r.connected || !r.name || p.name === r.name) continue;
    addLog(`${p.name} теперь играет под именем ${r.name}.`, '#93c5fd');
    p.name = r.name;
  }
}

export function netDrop() {
  const ws = net.ws;
  net.ws = null;
  net.role = null; net.code = null; net.seat = -1;
  net.roster = []; net.started = false; net.conn = false; net.renaming = false;
  if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
}

export function netConnect(onOpen) {
  if (net.conn) return;
  if (net.ws && net.ws.readyState === 1) { if (onOpen) onOpen(); return; }
  net.conn = true;
  net.err = null;
  let ws;
  try { ws = new WebSocket(serverUrl()); } catch (e) {
    net.conn = false;
    const m = activeModal;
    if (m && m.type === 'net') { m.mode = m.prevMode || 'menu'; m.errText = 'Не удалось открыть соединение'; }
    invalidate();
    return;
  }
  net.ws = ws;
  ws.onopen = () => {
    if (net.ws !== ws) return;
    net.conn = false;
    netSend({ t: 'hello', v: 1 });
    if (onOpen) onOpen();
    invalidate();
  };
  ws.onmessage = e => {
    if (net.ws !== ws) return;
    let m;
    try { m = JSON.parse(e.data); } catch (err) { return; }
    netMessage(m);
  };
  ws.onerror = () => { /* ошибка обрабатывается закрытием */ };
  ws.onclose = () => {
    if (net.ws !== ws) return;
    net.ws = null;
    net.conn = false;
    const role = net.role, started = net.started;
    net.role = null; net.code = null; net.seat = -1; net.roster = []; net.started = false; net.renaming = false;
    const m = activeModal;
    if (role === 'host') {
      if (started) addLog('Связь с сервером потеряна — игра продолжается локально.', '#fcd34d');
      else if (m && m.type === 'net') m.errText = 'Нет связи с сервером';
    } else if (role === 'guest') {
      if (started) { addLog('Соединение потеряно — вы вышли из партии.', '#f87171'); openSetup(); }
      else if (m && m.type === 'net') m.errText = 'Нет связи с сервером';
    }
    invalidate();
  };
}

/* ---------------------------- network: messages ---------------------------- */
export function netMessage(m) {
  switch (m.t) {
    case 'welcome':
      break;

    case 'opened':
      net.role = 'host';
      net.code = m.code;
      net.seat = m.seat | 0;
      net.err = null;
      if (activeModal && activeModal.type === 'net') { activeModal.mode = 'lobby'; activeModal.errText = null; }
      addLog(`Комната ${m.code} открыта — ждём игроков.`, '#86efac');
      invalidate();
      break;

    case 'joined':
      net.role = 'guest';
      net.code = m.code;
      net.seat = m.seat | 0;
      net.err = null;
      if (activeModal && activeModal.type === 'net') { activeModal.mode = 'lobby'; activeModal.errText = null; }
      addLog(`Вы вошли в комнату ${m.code} (место ${m.seat + 1}).`, '#86efac');
      invalidate();
      break;

    case 'fail': {
      net.err = m.reason;
      const text = m.reason === 'no-room' ? 'Комната с таким кодом не найдена'
        : m.reason === 'full' ? 'В комнате уже 6 игроков'
        : m.reason === 'bad-name' ? 'Проверьте имя игрока'
        : m.reason === 'name-taken' ? 'Это имя уже занято в комнате'
        : 'Ошибка входа в комнату';
      const cm = activeModal;
      if (net.role) {   /* отказ уже внутри комнаты (смена имени): остаёмся на месте */
        net.renaming = false;
        if (cm && cm.type === 'net') cm.errText = text;
        else fxToast(text, '#fca5a5');
      } else if (cm && cm.type === 'net') { cm.mode = cm.prevMode || 'menu'; cm.errText = text; }
      invalidate();
      break;
    }

    case 'roster':
      netApplyRoster(m.players || []);
      /* вернувшийся посреди партии не получает started — берём признак из состава,
         иначе он считает игру локальной и жмёт кнопки за всех */
      if (net.role === 'guest') {
        net.started = !!m.started;
        if (net.started && activeModal && activeModal.type === 'net') activeModal = null;
      }
      invalidate();
      break;

    case 'started':
      net.started = true;
      closeField();
      if (m.names && m.names.length >= 2 && m.names.length <= 6) startGame(m.names.length, m.names);
      if (activeModal && activeModal.type === 'net') activeModal = null;
      invalidate();
      break;

    case 'state':
      netApplyState(m.s);
      break;

    case 'intent':
      netHostIntent(m);
      break;

    case 'closed':
      closeField();
      netDrop();
      addLog('Комната закрыта — хост вышел из игры.', '#f87171');
      openSetup();
      break;

    case 'pong':
      break;

    default:
      break;
  }
}

/* ---------------------------- network: state sync ---------------------------- */
export function netSnapshot() {
  return {
    players: players.map(p => Object.assign({}, p)),
    current, phase, busy, gameOver,
    dice: dice.slice(), doublesCount,
    cells: BOARD.map(c => ({ owner: c.owner, houses: c.houses, mort: !!c.mort })),
    log: logLines.map(l => ({ t: l.t, c: l.c })),
    gameMode, teams, goBonus, crazyMult, turnCount, turnDeadline: timerOn ? turnDeadline : 0,
    modal: (activeModal && activeModal.type === 'choice' && !activeModal.local)
      ? { id: activeModal.id, spec: activeModal.spec, askSeat: activeModal.askSeat != null ? activeModal.askSeat : null } : null,
    debt: debt ? { payer: debt.payer, amount: debt.amount, creditor: debt.creditor != null ? debt.creditor : null } : null,
  };
}
export function netSendState() {
  if (net.role !== 'host' || !net.started) return;
  netSend({ t: 'state', s: netSnapshot() });
}

export let netPrevBusy = false;
export let netPrevPos = [];
export function netApplyState(s) {
  if (net.role !== 'guest' || !s) return;
  const prevPos = netPrevPos;
  players = (s.players || []).map(p => Object.assign({}, p));
  current = s.current | 0;
  phase = s.phase;
  busy = !!s.busy;
  gameOver = !!s.gameOver;
  dice = (s.dice || [0, 0]).slice();
  doublesCount = s.doublesCount | 0;
  if (s.gameMode) gameMode = s.gameMode;
  teams = !!s.teams;
  if (s.goBonus) goBonus = s.goBonus;
  if (s.crazyMult) crazyMult = s.crazyMult;
  if (s.turnCount != null) turnCount = s.turnCount | 0;
  turnDeadline = s.turnDeadline || 0;
  timerOn = !!s.turnDeadline;
  const cells = s.cells || [];
  /* доску выбирает хост: гость не знает режим, пока не получит снимок */
  if (cells.length && cells.length !== BOARD.length) {
    applyBoard(cells.length === 20 ? 'quick' : 'full');
    boardCacheKey = '';
    tokenVisual = players.map((p, i) => tokenXY(i, p.pos));
    prevPos.length = 0;                 /* на новой доске без анимации со старых клеток */
  }
  /* вернувшийся посреди партии не проходил startGame: сезон берём по календарю */
  if (!seasonFx && s.phase !== 'setup') seasonFx = seasonInfo();
  BOARD.forEach((c, i) => {
    if (cells[i]) { c.owner = cells[i].owner; c.houses = cells[i].houses; c.mort = !!cells[i].mort; }
  });
  logLines = (s.log || []).map(l => ({ t: l.t, c: l.c }));
  netPrevPos = players.map(p => p.pos);
  /* движение фишек у гостя: анимация по клеткам + звук шагов */
  players.forEach((p, i) => {
    const from = prevPos[i];
    if (from === undefined || from === p.pos) return;
    const steps = (p.pos - from + 40) % 40;
    if (!steps || steps > 20) {   /* телепорт (тюрьма, карта) — без шагов */
      tokenAnimGen[i] = (tokenAnimGen[i] || 0) + 1;
      tokenVisual[i] = tokenXY(i, p.pos);
      return;
    }
    for (let k = 1; k <= steps; k++) setTimeout(() => Sfx.step(), Math.round(k * 130 * sp()));
    animToken(i, from, p.pos, Math.min(165 * steps, 1200) * sp(), 14, tokenVisual[i] || tokenXY(i, from));
  });
  if (!netPrevBusy && busy && phase === 'roll') Sfx.dice();
  netPrevBusy = busy;

  if (phase === 'setup') {
    netPrevPos = players.map(p => p.pos);            /* новая партия — без анимации */
    tokenVisual = players.map((p, i) => tokenXY(i, p.pos));
    if (!(activeModal && activeModal.type === 'setup')) openSetup();
    invalidate();
    return;
  }
  const rm = s.modal;
  if (rm && rm.id) {
    if (!(activeModal && activeModal.type === 'choice' && activeModal.remote && activeModal.id === rm.id)) {
      activeModal = { type: 'choice', spec: rm.spec, remote: true, id: rm.id, resolve: null, askSeat: rm.askSeat != null ? rm.askSeat : null, t0: 0 };
    }
  } else if (activeModal && activeModal.type === 'choice' && activeModal.remote) {
    activeModal = null;
  }
  /* окно «не хватает денег»: гость видит его и действует через намерения */
  if (s.debt) {
    if (!(debt && debt.remote && debt.payer === s.debt.payer && debt.amount === s.debt.amount)) {
      debt = { payer: s.debt.payer | 0, amount: s.debt.amount | 0, creditor: s.debt.creditor != null ? s.debt.creditor | 0 : null, page: debt ? debt.page : 0, remote: true };
    }
    if (!activeModal) activeModal = { type: 'debt', remote: true };
  } else if (debt && debt.remote) {
    debt = null;
    if (activeModal && activeModal.type === 'debt') activeModal = null;
  }
  invalidate();
}

/* ---------------------------- network: who controls what ---------------------------- */
export function controlsSeat(i) {
  if (!net.started) return true;
  if (net.role === 'guest') return net.seat === i;
  const r = net.roster.find(p => p.seat === i);
  /* хост ведёт свои места и освободившиеся (отключившиеся) — гостей нет */
  return !(r && r.connected && r.seat !== 0);
}
export function canControlTurn() {
  return controlsSeat(current);
}
/* чьё это окно: того, кого спрашивают (аукцион, обмен), иначе — того, чей ход */
export function modalSeat(m) {
  return m.askSeat != null ? m.askSeat : current;
}
/* отвечать может только он; за отключившегося — хост, итоги и «заново» — только хост */
export function canAnswer(m) {
  if (m.local || !net.started) return true;
  if (m.spec.hostOnly) return net.role === 'host';
  return controlsSeat(modalSeat(m));
}
export function netGuestOwns(seat) {
  const r = net.roster.find(p => p.seat === seat);
  return !!(r && r.connected && r.seat !== 0);
}

/* хост применяет намерения гостей к общей партии */
export function netHostIntent(m) {
  if (net.role !== 'host' || !net.started) return;
  const from = m.from;
  if (typeof from !== 'number' || !netGuestOwns(from)) return;
  if (m.k === 'action') {
    if (from !== current || busy || gameOver || phase === 'setup' || phase === 'over') return;
    onAction(m.v);
  } else if (m.k === 'modal') {
    if (!m.v || typeof m.v !== 'object') return;
    const am = activeModal;
    if (!am || am.type !== 'choice' || am.local || am.id !== m.v.id) return;
    if (am.spec.hostOnly || from !== modalSeat(am)) return;
    resolveModal(m.v.value);
  } else if (m.k === 'trade') {
    /* гость предлагает обмен: хост проверяет сделку и спрашивает партнёра */
    if (gameOver || (busy && !debt)) return;
    const o = m.v;
    if (!o || o.from !== from || typeof o.to !== 'number') return;
    if (debt && from !== debt.payer) return;
    if (!players[o.to] || players[o.to].bankrupt) return;
    tradeOfferFlow({
      from: o.from, to: o.to,
      give: { money: Math.max(0, o.give && o.give.money | 0), cells: (o.give && o.give.cells || []).filter(i => BOARD[i]) },
      get: { money: Math.max(0, o.get && o.get.money | 0), cells: (o.get && o.get.cells || []).filter(i => BOARD[i]) },
    });
  } else if (m.k === 'debt') {
    /* гость выбирает, что продать в окне нехватки денег */
    debtIntent(from, m.v);
  } else if (m.k === 'build' || m.k === 'sell' || m.k === 'mort' || m.k === 'unmort') {
    if (from !== current || busy || gameOver) return;
    const c = BOARD[m.v && m.v.cell | 0];
    const p = players[from];
    if (!c || !p) return;
    if (m.k === 'build' && canBuild(p, c)) {
      p.money -= houseCost(c);
      c.houses++;
      addLog(`${p.name} строит ${c.houses === 5 ? 'отель' : 'дом'} на «${c.name}» (${houseCost(c)} $).`, '#86efac');
      checkMonopoly(p);
      updateUI();
    } else if (m.k === 'sell' && canSell(p, c)) {
      const wasHotel = c.houses === 5;
      c.houses--;
      const back = Math.floor(c.house / 2);
      p.money += back;
      addLog(`${p.name} продаёт ${wasHotel ? 'отель' : 'дом'} на «${c.name}» (+${back} $).`, '#fcd34d');
      updateUI();
    } else if (m.k === 'mort' && canMortgage(p, c)) {
      c.mort = true;
      const got = mortgageValue(c);
      p.money += got;
      addLog(`${p.name} берёт ипотеку под «${c.name}» (+${got} $).`, '#c084fc');
      updateUI();
    } else if (m.k === 'unmort' && canUnmortgage(p, c)) {
      const cost = unmortgageCost(c);
      p.money -= cost;
      c.mort = false;
      addLog(`${p.name} выкупает «${c.name}» из ипотеки (${cost} $).`, '#86efac');
      updateUI();
    }
  }
}

/* ---------------------------- network: lobby actions ---------------------------- */
export function openNetModal() {
  ensureMusic();
  if (!net.name) net.name = loadNetName() || setupNames[0] || 'Игрок';
  activeModal = { type: 'net', mode: net.code ? 'lobby' : 'menu', errText: null };
  invalidate();
}

export function startNetworkGame() {
  const m = activeModal;
  if (!m || m.type !== 'net' || net.role !== 'host') return;
  const connected = net.roster.filter(p => p.connected);
  if (connected.length < 2) {
    m.errText = 'Нужно минимум 2 игрока в комнате';
    invalidate();
    return;
  }
  const maxSeat = Math.max.apply(null, connected.map(p => p.seat));
  const names = [];
  for (let i = 0; i <= maxSeat; i++) {
    const r = net.roster.find(p => p.seat === i);
    names.push(r && r.name ? r.name : 'Игрок ' + (i + 1));
  }
  m.errText = null;
  netSend({ t: 'start', names });
  invalidate();
}

export function netLeave() {
  netSend({ t: 'leave' });
  netDrop();
  addLog('Вы вышли из сетевой комнаты.', '#94a3b8');
}

export function netAction(v) {
  const m = activeModal;
  if (!m || m.type !== 'net') return;
  switch (v) {
    case 'back':
      if (m.mode === 'connecting') netDrop();
      activeModal = { type: 'setup', count: lastCount };
      invalidate();
      break;
    case 'create':
      m.prevMode = 'menu';
      m.mode = 'connecting';
      m.errText = null;
      invalidate();
      net.name = (net.name || '').trim() || setupNames[0] || 'Хост';
      netConnect(() => netSend({ t: 'create', name: net.name }));
      break;
    case 'joinMode':
      m.mode = 'join';
      m.errText = null;
      invalidate();
      break;
    case 'join':
      if (net.joinCode.length < 6) {
        m.errText = 'Код комнаты состоит из 6 символов';
        invalidate();
        break;
      }
      m.prevMode = 'join';
      m.mode = 'connecting';
      m.errText = null;
      invalidate();
      net.name = (net.name || '').trim() || setupNames[1] || 'Гость';
      netConnect(() => netSend({ t: 'join', code: net.joinCode, name: net.name }));
      break;
    case 'match':
      m.prevMode = 'menu';
      m.mode = 'connecting';
      m.errText = null;
      invalidate();
      net.name = (net.name || '').trim() || setupNames[0] || 'Игрок';
      netConnect(() => {
        netSend({ t: 'match', name: net.name });
        if (activeModal && activeModal.type === 'net') { activeModal.mode = 'matchmaking'; }
        invalidate();
      });
      break;
    case 'unmatch':
      netSend({ t: 'unmatch' });
      m.mode = 'menu';
      m.errText = null;
      invalidate();
      break;
    case 'leave':
      netLeave();
      activeModal = { type: 'setup', count: lastCount };
      invalidate();
      break;
    case 'startNet':
      startNetworkGame();
      break;
    default:
      break;
  }
}

/* ---------------------------- network: lobby drawing ---------------------------- */
export function drawNetModal(c) {
  const m = activeModal;
  const mwCard = L.kind === 'land' ? Math.min(760, VW - 80) : 860;
  const cx = VW / 2, x = cx - mwCard / 2, pad = 44, innerW = mwCard - pad * 2;
  const titleH = 92, bh = 84, bgap = 14, lineH = 40, rosterH = 58;

  const items = [];
  if (m.mode === 'menu') {
    items.push({ k: 'text', t: 'Играйте вместе по коду комнаты.' });
    items.push({ k: 'text', t: 'Хост ведёт партию — все видят одно поле.', small: true });
    items.push({ k: 'row', act: 'netName', value: 'name', label: 'Имя: ' + (net.name || '—') });
    items.push({ k: 'btn', label: 'Создать комнату', value: 'create', fill: 'grad:gold', color: '#1f2937', stroke: 'rgba(255,255,255,.4)' });
    items.push({ k: 'btn', label: 'Войти по коду', value: 'joinMode', fill: '#334155', color: '#e2e8f0' });
    items.push({ k: 'btn', label: 'Найти игру с любыми', value: 'match', fill: '#0f766e', color: '#ffffff' });
    items.push({ k: 'btn', label: 'Назад', value: 'back', fill: '#24324d', color: '#94a3b8' });
  } else if (m.mode === 'matchmaking') {
    items.push({ k: 'text', t: 'Ищем соперников — это займёт меньше минуты.' });
    items.push({ k: 'text', t: 'Как только наберётся два игрока, откроется комната.', small: true });
    items.push({ k: 'btn', label: 'Отменить поиск', value: 'unmatch', fill: '#24324d', color: '#94a3b8' });
  } else if (m.mode === 'join') {
    items.push({ k: 'row', act: 'netCode', value: 'code', label: 'Код: ' + (net.joinCode || 'нажмите, чтобы ввести') });
    items.push({ k: 'row', act: 'netName', value: 'name', label: 'Имя: ' + (net.name || '—') });
    items.push({ k: 'btn', label: 'Войти', value: 'join', fill: 'grad:gold', color: '#1f2937', disabled: net.joinCode.length < 6, stroke: 'rgba(255,255,255,.4)' });
    items.push({ k: 'btn', label: 'Назад', value: 'back', fill: '#24324d', color: '#94a3b8' });
  } else if (m.mode === 'connecting') {
    items.push({ k: 'text', t: 'Подключение к серверу…' });
    items.push({ k: 'btn', label: 'Отмена', value: 'back', fill: '#24324d', color: '#94a3b8' });
  } else {
    items.push({ k: 'code', t: net.code || '' });
    if (m.errText) items.push({ k: 'text', t: m.errText, small: true, color: '#fca5a5' });
    else items.push({ k: 'text', t: (net.role === 'host' ? 'Поделитесь кодом с друзьями.' : 'Ждём начала игры.') + ' Своё имя можно сменить — нажмите на него.', small: true });
    for (const r of net.roster) items.push({ k: 'roster', r });
    if (net.role === 'host') {
      const conn = net.roster.filter(p => p.connected).length;
      items.push({ k: 'btn', label: 'Начать игру', value: 'startNet', fill: 'grad:gold', color: '#1f2937', disabled: conn < 2, stroke: 'rgba(255,255,255,.4)' });
      items.push({ k: 'btn', label: 'Выйти из комнаты', value: 'leave', fill: '#24324d', color: '#94a3b8' });
    } else {
      items.push({ k: 'btn', label: 'Выйти', value: 'leave', fill: '#24324d', color: '#94a3b8' });
    }
  }
  if (m.mode !== 'lobby' && m.errText) items.push({ k: 'err', t: m.errText });

  let contentH = 0;
  for (const it of items) {
    if (it.k === 'text') contentH += lineH + 4;
    else if (it.k === 'err') contentH += 36;
    else if (it.k === 'code') contentH += 84;
    else if (it.k === 'roster') contentH += rosterH + 8;
    else contentH += bh + bgap;
  }
  const totalH = titleH + 24 + contentH + 26;
  const y = Math.max(6, VH / 2 - totalH / 2);

  c.save();
  c.shadowColor = 'rgba(0,0,0,0.5)'; c.shadowBlur = 36; c.shadowOffsetY = 16;
  rrPath(c, x, y, mwCard, totalH, 28); c.fillStyle = '#14213b'; c.fill();
  c.restore();
  rrPath(c, x, y, mwCard, totalH, 28); c.strokeStyle = '#38507a'; c.lineWidth = 2; c.stroke();

  c.save();
  rrPath(c, x, y, mwCard, titleH, 28); c.fillStyle = '#0f3d66'; c.fill();
  c.fillStyle = '#0f3d66'; c.fillRect(x, y + titleH - 30, mwCard, 30);
  c.restore();
  fillRR(c, x + 24, y + 4, mwCard - 48, 4, 2, 'rgba(255,255,255,0.22)');
  const tfs = fitSize(c, 'СЕТЕВАЯ ИГРА', 40, 900, mwCard - 150);
  const tw = mw(c, 'СЕТЕВАЯ ИГРА', tfs, 900);
  drawIcon(c, 'globe', cx - tw / 2 - 42, y + titleH / 2, 34, '#93c5fd');
  txt(c, 'СЕТЕВАЯ ИГРА', cx, y + titleH / 2, tfs, 900, '#ffffff');

  let cy = y + titleH + 24;
  for (const it of items) {
    if (it.k === 'text') {
      txt(c, it.t, cx, cy + lineH / 2, fitSize(c, it.t, it.small ? 23 : 26, 600, innerW), 600, it.color || (it.small ? '#94a3b8' : '#cbd5e1'));
      cy += lineH + 4;
    } else if (it.k === 'err') {
      txt(c, it.t, cx, cy + 18, fitSize(c, it.t, 24, 700, innerW), 700, '#fca5a5');
      cy += 36;
    } else if (it.k === 'code') {
      txt(c, 'КОМНАТА', cx, cy + 16, 20, 800, '#8fa3c7');
      spaced(c, it.t, cx, cy + 56, 52, 900, '#ffd166', 10, 'center');
      cy += 84;
    } else if (it.k === 'roster') {
      const r = it.r;
      fillRR(c, x + pad, cy, innerW, rosterH, 14, '#1b2a45', r.connected ? '#38507a' : '#334155', 2);
      c.beginPath(); c.arc(x + pad + 28, cy + rosterH / 2, 14, 0, Math.PI * 2);
      c.fillStyle = PCOLORS[r.seat] || '#64748b';
      c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.stroke();
      const own = r.seat === net.seat;
      const nm = ellipsis(c, r.name, 25, 700, innerW - (own ? 205 : 170));
      txt(c, nm, x + pad + 52, cy + rosterH / 2, 25, 700, '#f1f5f9', 'start');
      if (own) {
        drawIcon(c, 'pencil', x + pad + 52 + mw(c, nm, 25, 700) + 22, cy + rosterH / 2, 24, '#93c5fd');
        hitAreas.push({ x: x + pad, y: cy, w: innerW, h: rosterH, act: 'netRename', value: r.seat });
      }
      const st = !r.connected ? 'не в сети' : (r.seat === 0 ? 'хост' : 'на связи');
      txt(c, st, x + pad + innerW - 16, cy + rosterH / 2, 22, 600, r.connected ? '#86efac' : '#64748b', 'end');
      cy += rosterH + 8;
    } else if (it.k === 'row') {
      drawButton(c, {
        x: x + pad, y: cy, w: innerW, h: bh, label: it.label, act: it.act, value: it.value,
        fill: '#1b2a45', color: '#e2e8f0', fontSize: 30, stroke: '#38507a',
      });
      cy += bh + bgap;
    } else {
      drawButton(c, {
        x: x + pad, y: cy, w: innerW, h: bh, label: it.label, act: 'net', value: it.value,
        fill: it.fill, color: it.color, disabled: it.disabled, fontSize: 34, stroke: it.stroke,
      });
      cy += bh + bgap;
    }
  }
}

