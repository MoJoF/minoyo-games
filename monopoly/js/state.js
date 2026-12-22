/* ============================================================================
   МОНОПОЛИЯ — общее состояние
   Изменяемое состояние лежит в globalThis: все модули читают и меняют одни и те
   же переменные, как в исходном однофайловом скрипте (переприсваивания вроде
   phase = 'roll' работают через глобальную область имён модуля).
   ============================================================================ */
import { netSendState } from './net.js';

Object.assign(globalThis, {
  players: [],
  current: 0,
  phase: 'setup',            // setup | roll | end | over
  busy: false,
  gameOver: false,
  dice: [0, 0],
  doublesCount: 0,
  jailedThisTurn: false,
  logLines: [],
  lastCard: { chance: -1, chest: -1 },
  lastCount: 2,
  setupNames: ['Игрок 1', 'Игрок 2', 'Игрок 3', 'Игрок 4', 'Игрок 5', 'Игрок 6'],   // имена игроков, задаются в меню
  activeModal: null,         // {type:'choice', spec, resolve, id, local, remote} | {type:'setup', count} | {type:'net', mode}
  modalSeq: 0,               // счётчик игровых окон (id для сетевой синхронизации)
  musicOn: true,
  netTimer: 0,
  tokenVisual: [],
  hitAreas: [],
  needsDraw: true,
  boardCache: null,
  boardCacheKey: '',
  W: 800, H: 600, DPR: 1, VW: 1000, VH: 1000, scale: 1, offX: 0, offY: 0,
  L: {},
  testDice: null,
  netPrevBusy: false,
  netPrevPos: [],
  diceAnim: { active: false, a: 0, b: 0, rot: 0 },

  /* режимы и сезон (см. data.js, rules.js) */
  gameMode: 'normal',      // normal | quick | crazy
  teams: false,            // командная игра (по 2 команды)
  crazyMult: 1,            // множитель аренды в «безумном» режиме
  turnCount: 0,            // счётчик ходов (для инфляции)
  seasonFx: null,          // сезонное событие (см. data.js SEASONS)
  goBonus: 200,            // награда за проход «Старта» (сезон/режим)

  /* аукцион и обмены (см. auction.js, trade.js) */
  auction: null,           // {cell, price, highBid, highBy, order, idx, reason}
  trade: null,             // редактор обмена (локальное окно)
  debt: null,              // окно «не хватает денег» (см. debt.js): {payer, amount, creditor, page, remote, resolve}

  /* таймер хода */
  timerOn: false,          // таймер активен (сеть, боты, быстрый режим)
  turnDeadline: 0,         // performance.now() окончания хода (0 — выключен)

  /* эффекты (см. fx.js) */
  fxToasts: [],            // {text, color, t0, life}
  fxMoneyFx: [],           // {x, y, text, color, t0}
  fxConfetti: [],          // {x, y, vx, vy, rot, vr, color, t0}

  /* профиль и достижения (см. achv.js) */
  achv: null,              // {games, wins, ach: {}, ...} — грузится из localStorage
  cardSkin: 0,             // оформление карточек Шанс/Казна

  /* настройки сетапа */
  setupBots: [false, false, false, false, false, false],   // кто играет ботом
  setupSkins: [0, 1, 2, 3, 4, 5],                           // узоры фишек

  /* network state (протокол — см. net.js) */
  net: {
    ws: null,          // WebSocket | null
    role: null,        // 'host' | 'guest' | null
    code: null,        // код комнаты
    seat: -1,          // своё место за столом
    roster: [],        // состав комнаты от сервера
    started: false,    // идёт сетевая партия
    conn: false,       // идёт подключение
    err: null,         // последняя ошибка
    name: '',          // своё имя в сетевой игре
    renaming: false,   // смена имени отправлена, ждём ответа сервера
    joinCode: '',      // вводимый код для входа
  },
});

/* отложить снимок состояния: вызывается из invalidate() на каждой перерисовке */
export function netBroadcastSoon() {
  if (net.role !== 'host' || !net.started || netTimer) return;
  netTimer = setTimeout(() => {
    netTimer = 0;
    if (net.role === 'host' && net.started) netSendState();
  }, 120);
}

export function invalidate() { needsDraw = true; netBroadcastSoon(); }
export function updateUI() { needsDraw = true; netBroadcastSoon(); }
