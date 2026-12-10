// --- ОНЛАЙН: игра на одном поле до 4 игроков ---
//
// Хост (создатель комнаты) ведёт всю игру тем же движком, что и одиночная игра:
// физика, блоки, бонусы, босс. 30 раз в секунду он рассылает снимок поля и события
// (частицы, звуки), а гости только рисуют снимок и присылают своё управление:
// положение платформы, прицел, запуск мяча.
//
// Отбой мяча своей платформой гость видит сразу: он сам отражает мяч у себя и
// сообщает хосту («claim»). Хост проверяет, что мяч действительно прошёл линию
// платформ рядом с этой платформой недавно (в пределах lossGraceSteps), и отбивает
// мяч у себя так же. Поэтому сетевая задержка не крадёт отбои у гостей.
import { PADDLE, POWERUPS, getDifficulty } from '../config.js';
import { WORLDS } from '../levels/index.js';
import { field, state, paddle, isHost, isGuest } from '../state.js';
import { net } from './net.js';
import { netEvents, takeEvents } from './events.js';
import { loadLevel, launchFor, togglePause } from '../game.js';
import { placeAttached, ownerOf, createBall, clampAim } from '../balls.js';
import { bounceFromPaddle, movePaddleByKeys, rotateAimByKeys } from '../physics.js';
import { updatePaddleWidth } from '../powerups.js';
import { decodeLevel, customLevelConfig } from '../custom-level.js';
import { spawnParticles, addFloater, showNotice, shake, updateEffects } from '../effects.js';
import { sound, NET_SOUNDS } from '../sound.js';
import { updateUI, closeAllOverlays, setPauseIcon } from '../ui.js';

const LOSS_GRACE_STEPS = 24;      // ~0,4 с: столько хост ждёт отбоя от гостя
const SNAPSHOT_EVERY_STEPS = 2;   // 30 снимков в секунду
const IDLE_SNAPSHOT_MS = 100;     // на паузе — 10 в секунду
const INPUT_EVERY_STEPS = 2;
const PREDICT_HOLD_MS = 700;      // сколько гость верит своему отбою без ответа хоста
const STALL_MS = 3000;
const CAPSULE_KEYS = Object.keys(POWERUPS);
const CAPSULE_SPEED = 2.2;
const LASER_SPEED = 10;

const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const session = state.online;
Object.assign(session, {
  role: null,          // 'host' | 'guest'
  inGame: false,
  spectator: false,    // гость вошёл посреди уровня — смотрит до следующего
  levelConfig: null,
  music: null,
  label: '',
  settings: null,      // что выбрал хост: { source, world, level, code, difficulty }
  seq: 0,
  lastSent: 0,
  stepsSinceSnap: 0,
  lastSnapAt: 0,
  lastBricks: '',
  localSteps: 0,       // гость: шаги с последнего снимка (для движущихся блоков)
  inputSteps: 0,
  lastInput: '',
  stallShown: false,
  result: null
});

// --- Платформы игроков ---

function makeRemotePaddle(pl) {
  return {
    width: PADDLE.width, height: PADDLE.height, x: (field.w - PADDLE.width) / 2, y: paddle.y,
    speed: 0, color: '#38bdf8', radius: 7, stun: 0, laserCooldown: 0,
    slot: pl.slot, name: pl.name, playerId: pl.id, remote: true, aim: 0.45, aimTouched: false
  };
}

// Платформы по местам в комнате; своя — объект paddle (им управляют мышь, тач, клавиши)
function setupPaddles(players) {
  state.paddles = players.slice().sort((a, b) => a.slot - b.slot).map(pl => {
    if (pl.id === net.you) {
      Object.assign(paddle, { slot: pl.slot, name: pl.name, playerId: pl.id, remote: false });
      return paddle;
    }
    return makeRemotePaddle(pl);
  });
  session.spectator = !state.paddles.includes(paddle);
}

const paddleBySlot = (slot) => state.paddles.find(p => p.slot === slot) || null;
const paddleByPlayer = (id) => state.paddles.find(p => p.playerId === id) || null;

// --- Выбор уровня ---

// settings: { source: 'campaign' | 'custom', world, level, code, difficulty }
export function resolveOnlineLevel(settings) {
  if (settings.source === 'custom') {
    const lvl = decodeLevel(settings.code); // бросает ошибку с понятным текстом
    const world = WORLDS[lvl.theme] || WORLDS[0];
    return { cfg: customLevelConfig(lvl), music: world.music, label: `Уровень игрока «${lvl.name}»` };
  }
  const world = WORLDS[settings.world] || WORLDS[0];
  const cfg = world.levels[settings.level] || world.levels[0];
  return { cfg, music: world.music, label: `Мир ${settings.world + 1}-${settings.level + 1} «${cfg.name}»` };
}

// Общая подготовка уровня у хоста и гостя
function beginLevel({ cfg, music, label, difficulty, lives, players }) {
  state.mode = 'online';
  state.difficulty = getDifficulty(difficulty).key;
  state.lives = lives;
  state.score = 0;
  state.contrib = [0, 0, 0, 0];
  state.runActive = false;
  state.resumeState = null;
  state.customLevel = null;
  session.levelConfig = cfg;
  session.music = music;
  session.label = label;
  session.inGame = true;
  session.result = null;
  session.seq = 0;
  session.lastBricks = '';
  session.lastSnapAt = performance.now();
  session.stallShown = false;
  setupPaddles(players);
  loadLevel();
  closeAllOverlays();
}

// --- Хост ---

export function hostStart(settings) {
  const level = resolveOnlineLevel(settings);
  const diff = getDifficulty(settings.difficulty);
  session.role = 'host';
  const players = net.players.map(p => ({ id: p.id, name: p.name, slot: p.slot }));
  const start = { t: 'start', ...level, difficulty: diff.key, lives: diff.lives, players };
  beginLevel(start);
  state.lossGraceSteps = LOSS_GRACE_STEPS;
  netEvents.recording = true;
  takeEvents();
  net.toAll(start);
  sendSnapshot();
}

// Гость вошёл посреди игры — смотрит этот уровень, играет со следующего
function sendSpectatorStart(playerId) {
  const players = state.paddles.map(p => ({ id: p === paddle ? net.you : p.playerId, name: p.name, slot: p.slot }));
  net.toPlayer(playerId, {
    t: 'start', cfg: session.levelConfig, music: session.music, label: session.label,
    difficulty: state.difficulty, lives: state.lives, players
  });
}

function bricksCode() {
  let s = '';
  for (const row of state.bricks) {
    for (const b of row) {
      if (!b || b.hp <= 0) s += '.';
      else s += (b.revealed === false ? 'abcdefghij' : '0123456789')[Math.min(9, b.hp)];
    }
    s += '/';
  }
  return s;
}

function makeSnapshot() {
  const fx = state.effects;
  const snap = {
    t: 's',
    q: ++session.seq,
    g: state.gameState,
    ls: state.levelSteps,
    sc: state.score,
    lv: state.lives,
    cb: state.combo,
    ct: state.contrib,
    fx: [fx.wide, fx.shrink, fx.laser, fx.catch, fx.slow, fx.fire],
    ku: state.keysUnlocked ? 1 : 0,
    p: state.paddles.map(p => [p.slot, r1(p.x), p.width, p.stun, r3(p.aim), p.aimTouched ? 1 : 0]),
    b: state.balls.map(b => [b.id, r1(b.x), r1(b.y), r3(b.dx), r3(b.dy), b.attached ? 1 : 0, ownerOf(b).slot, r1(b.attachOffset)]),
    c: state.capsules.map(c => [CAPSULE_KEYS.indexOf(c.type), r1(c.x), r1(c.y)]),
    l: state.lasers.map(l => [r1(l.x), r1(l.y)]),
    j: state.projectiles.map(p => [r1(p.x), r1(p.y), r3(p.vx), r3(p.vy)]),
    o: state.boss ? [r1(state.boss.x), state.boss.hp, state.boss.flash, state.boss.dead ? 1 : 0] : 0,
    e: takeEvents()
  };
  const bricks = bricksCode();
  if (bricks !== session.lastBricks) {
    snap.k = bricks;
    session.lastBricks = bricks;
  }
  if (state.gameState === 'CLEAR' && state.clearInfo) snap.ci = state.clearInfo;
  return snap;
}

function sendSnapshot() {
  session.stepsSinceSnap = 0;
  session.lastSent = performance.now();
  net.toAll(makeSnapshot());
}

// После каждого шага симуляции у хоста
export function hostAfterStep() {
  if (!session.inGame) return;
  if (++session.stepsSinceSnap >= SNAPSHOT_EVERY_STEPS) sendSnapshot();
}

// Отбой мяча платформой гостя: проверить и повторить у себя
function onClaim(p, m) {
  if (state.gameState !== 'PLAYING' || p.stun > 0) return;
  const ball = state.balls.find(b => b.id === m.id);
  if (!ball || ball.attached || ball.dy <= 0) return;
  const r = ball.radius;
  let elapsed = 0;
  let x = ball.x;
  if (ball.crossStep !== null) {
    elapsed = state.levelSteps - ball.crossStep;
    if (elapsed > state.lossGraceSteps) return;
    x = ball.crossX;
  } else if (p.y - (ball.y + r) > 90) {
    return; // мяч ещё высоко — гость поторопился
  }
  const cx = Number(m.cx);
  const px = clamp(Number(m.px), 0, field.w - p.width);
  if (!Number.isFinite(cx) || Math.abs(x - cx) > 80) return;
  if (cx < px - r - 6 || cx > px + p.width + r + 6) return;

  p.x = px;
  netEvents.recording = false; // звук отбоя гость уже сыграл сам
  const flying = bounceFromPaddle(ball, p, cx);
  netEvents.recording = true;
  ball.trail.length = 0;
  if (flying && elapsed > 0) {
    // Догоняем время, прошедшее с момента отбоя
    ball.x += ball.dx * elapsed;
    ball.y += ball.dy * elapsed;
    if (ball.x < r) { ball.x = 2 * r - ball.x; ball.dx = Math.abs(ball.dx); }
    if (ball.x > field.w - r) { ball.x = 2 * (field.w - r) - ball.x; ball.dx = -Math.abs(ball.dx); }
  }
}

function onGuestMessage(from, m) {
  if (!m || typeof m !== 'object' || !session.inGame) return;
  const p = paddleByPlayer(from);
  if (!p) return;
  switch (m.t) {
    case 'i': // управление: платформа и прицел
      if (p.stun === 0 && Number.isFinite(m.x)) p.x = clamp(m.x, 0, field.w - p.width);
      if (Number.isFinite(m.a)) p.aim = clampAim(m.a);
      p.aimTouched = !!m.at;
      break;
    case 'go':
      launchFor(p);
      break;
    case 'pause':
      togglePause();
      break;
    case 'claim':
      onClaim(p, m);
      break;
  }
}

// Игрок ушёл посреди игры — его платформа исчезает, мячи остаются в игре
function hostRoomChanged(prev) {
  if (!session.inGame) return;
  const ids = new Set(net.players.map(p => p.id));
  const gone = state.paddles.filter(p => p.remote && !ids.has(p.playerId));
  if (gone.length) {
    state.paddles = state.paddles.filter(p => !gone.includes(p));
    state.balls.forEach(b => { if (gone.includes(b.owner)) b.owner = null; });
    gone.forEach(p => showNotice(`${p.name} вышел из игры`, 150));
    updatePaddleWidth();
  }
  const before = new Set(prev.players.map(p => p.id));
  net.players.filter(p => !before.has(p.id) && p.id !== net.you).forEach(p => sendSpectatorStart(p.id));
}

// Уровень закончился у хоста: победа или поражение
export function onlineFinish(won) {
  if (!isHost()) return;
  const result = {
    won,
    label: session.label,
    score: state.score,
    stars: won && state.clearInfo ? state.clearInfo.stars : 0,
    difficulty: state.difficulty,
    players: state.paddles.map(p => ({ name: p.name, slot: p.slot, points: state.contrib[p.slot] || 0 }))
  };
  sendSnapshot();
  net.toAll({ t: 'end', result });
  endGame(result);
}

// --- Гость ---

function applyBricks(code) {
  const rows = code.split('/');
  state.bricks.forEach((row, r) => {
    const line = rows[r] || '';
    row.forEach((b, c) => {
      if (!b || b.maxHp === undefined) return;
      const ch = line[c] || '.';
      let hp = 0;
      let revealed = true;
      if (ch !== '.') {
        const digit = '0123456789'.indexOf(ch);
        if (digit >= 0) hp = digit;
        else { hp = 'abcdefghij'.indexOf(ch); revealed = false; }
        if (hp >= 9 && b.maxHp >= 9) hp = b.maxHp; // сталь и порталы
      }
      if (hp < b.hp) b.flash = 6;
      b.hp = hp;
      b.revealed = revealed;
    });
  });
}

function applyBalls(list) {
  const byId = new Map(state.balls.map(b => [b.id, b]));
  const now = performance.now();
  state.balls = list.map(([id, x, y, dx, dy, att, slot, off]) => {
    let b = byId.get(id);
    if (!b) {
      b = createBall(x, y, dx, dy);
      b.id = id;
    }
    // Свой отбой ещё не подтверждён хостом — верим себе, пока снимок не догонит
    if (b.predicted && now - b.predicted < PREDICT_HOLD_MS && !(dy < 0 || att)) return b;
    b.predicted = 0;
    b.owner = paddleBySlot(slot);
    b.attached = !!att;
    b.attachOffset = off;
    b.x = x;
    b.y = y;
    b.dx = dx;
    b.dy = dy;
    if (b.attached) placeAttached(b);
    return b;
  });
}

function playEvents(list) {
  for (const e of list || []) {
    switch (e[0]) {
      case 'p': spawnParticles(e[1], e[2], e[3], e[4], e[5]); break;
      case 'f': addFloater(e[1], e[2], e[3], e[4], e[5]); break;
      case 'n': showNotice(e[1], e[2]); break;
      case 'k': shake(e[1]); break;
      case 's':
        if (NET_SOUNDS.includes(e[1])) sound[e[1]].local(...e.slice(2));
        break;
    }
  }
}

function applySnapshot(s) {
  if (s.q <= session.seq) return;
  session.seq = s.q;
  session.lastSnapAt = performance.now();
  session.localSteps = 0;
  if (session.stallShown) {
    session.stallShown = false;
    state.notice = null;
  }

  const stateChanged = state.gameState !== s.g;
  state.gameState = s.g;
  if (stateChanged) setPauseIcon(s.g === 'PAUSED');
  state.levelSteps = s.ls;
  const uiChanged = state.score !== s.sc || state.lives !== s.lv;
  state.score = s.sc;
  state.lives = s.lv;
  state.combo = s.cb;
  state.contrib = s.ct;
  const fx = state.effects;
  [fx.wide, fx.shrink, fx.laser, fx.catch, fx.slow, fx.fire] = s.fx;
  state.keysUnlocked = !!s.ku;

  s.p.forEach(([slot, x, w, stun, aim, touched]) => {
    const p = paddleBySlot(slot);
    if (!p) return;
    p.width = w;
    p.stun = stun;
    if (p !== paddle) {
      p.x = x;
      p.aim = aim;
      p.aimTouched = !!touched;
    } else {
      p.x = clamp(p.x, 0, field.w - p.width);
    }
  });

  if (s.k) applyBricks(s.k);
  applyBalls(s.b);
  state.capsules = s.c.map(([t, x, y]) => ({ type: CAPSULE_KEYS[t], x, y, w: 38, h: 16 }));
  state.lasers = s.l.map(([x, y]) => ({ x, y }));
  state.projectiles = s.j.map(([x, y, vx, vy]) => ({ x, y, vx, vy }));
  if (state.boss && s.o) {
    [state.boss.x, state.boss.hp, state.boss.flash] = s.o;
    state.boss.dead = !!s.o[3];
  }
  state.clearInfo = s.ci || null;
  playEvents(s.e);
  if (uiChanged) updateUI();
}

// Свой отбой: гость сразу отражает мяч у себя и сообщает хосту
function predictBounce(ball, prevY) {
  const p = paddle;
  if (session.spectator || p.stun > 0 || ball.dy <= 0 || ball.predicted) return;
  const r = ball.radius;
  if (!(prevY + r <= p.y + p.height / 2 && ball.y + r >= p.y)) return;
  if (ball.x < p.x - r || ball.x > p.x + p.width + r) return;

  const center = p.x + p.width / 2;
  ball.owner = p;
  ball.predicted = performance.now();
  if (state.effects.catch > 0) {
    ball.attached = true;
    ball.attachOffset = ball.x - center;
    placeAttached(ball);
  } else {
    const speed = Math.hypot(ball.dx, ball.dy);
    const hit = clamp((ball.x - center) / (p.width / 2 + r), -1, 1) * (75 * Math.PI) / 180;
    ball.dx = speed * Math.sin(hit);
    ball.dy = -speed * Math.cos(hit);
    ball.y = p.y - r - 0.1;
  }
  sound.hitPaddle.local();
  net.toHost({ t: 'claim', id: ball.id, cx: r1(ball.x), px: r1(p.x) });
}

function sendInput(force = false) {
  if (session.spectator) return;
  const msg = { t: 'i', x: r1(paddle.x), a: r3(paddle.aim), at: paddle.aimTouched ? 1 : 0 };
  const key = `${msg.x}|${msg.a}|${msg.at}`;
  if (!force && key === session.lastInput) return;
  session.lastInput = key;
  net.toHost(msg);
}

// Шаг гостя (60 раз в секунду): своя платформа, эффекты и плавное движение между снимками
export function guestStep() {
  updateEffects();
  const gs = state.gameState;
  if (gs !== 'SERVE' && gs !== 'PLAYING') return;

  if (!session.spectator) {
    movePaddleByKeys();
    rotateAimByKeys();
  }
  state.paddles.forEach(p => { if (p.stun > 0) p.stun--; });

  if (gs === 'PLAYING') {
    session.localSteps++;
    const t = state.levelSteps + session.localSteps;
    state.bricks.forEach(row => row.forEach(b => {
      if (b.flash > 0) b.flash--;
      if (b.isMoving && b.hp > 0 && b.moveMax > b.moveMin) {
        const mid = (b.moveMin + b.moveMax) / 2;
        const amp = (b.moveMax - b.moveMin) / 2;
        b.x = mid + Math.sin(t * 0.025 + b.movePhase) * amp;
      }
    }));
  }

  for (const ball of state.balls) {
    if (ball.attached) {
      placeAttached(ball);
      continue;
    }
    if (gs !== 'PLAYING') continue;
    const prevY = ball.y;
    ball.x += ball.dx;
    ball.y += ball.dy;
    const r = ball.radius;
    if (ball.x < r) { ball.x = r; ball.dx = Math.abs(ball.dx); }
    if (ball.x > field.w - r) { ball.x = field.w - r; ball.dx = -Math.abs(ball.dx); }
    if (ball.y < r) { ball.y = r; ball.dy = Math.abs(ball.dy); }
    predictBounce(ball, prevY);
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 8) ball.trail.shift();
  }
  if (gs === 'PLAYING') {
    state.capsules.forEach(c => { c.y += CAPSULE_SPEED; });
    state.lasers.forEach(l => { l.y -= LASER_SPEED; });
    state.projectiles.forEach(p => { p.x += p.vx; p.y += p.vy; });
  }

  if (++session.inputSteps >= INPUT_EVERY_STEPS) {
    session.inputSteps = 0;
    sendInput();
  }
}

// Главное действие гостя (клик, тап, пробел). true — действие было (запуск мяча).
export function guestAction() {
  const gs = state.gameState;
  if (session.spectator || (gs !== 'SERVE' && gs !== 'PLAYING')) return false;
  if (!state.balls.some(b => b.attached && b.owner === paddle)) return false;
  sendInput(true); // сначала точное место и прицел
  net.toHost({ t: 'go' });
  return true;
}

export function guestPause() {
  net.toHost({ t: 'pause' });
}

function onHostMessage(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'start':
      session.role = 'guest';
      state.lossGraceSteps = 0;
      netEvents.recording = false;
      beginLevel(m);
      session.lastInput = '';
      sendInput(true);
      break;
    case 's':
      if (session.inGame) applySnapshot(m);
      break;
    case 'end':
      if (session.inGame) endGame(m.result);
      break;
    case 'lobby':
      session.settings = m.settings;
      session.summary = m.summary;
      listeners.lobby.forEach(fn => fn());
      break;
  }
}

// --- Общее ---

const listeners = { end: [], lobby: [], abort: [] };
export function onSession(event, fn) {
  listeners[event].push(fn);
}

// Конец уровня (или прерывание): игра останавливается, все возвращаются в комнату
export function endGame(result, reason = '') {
  session.inGame = false;
  session.result = result;
  netEvents.recording = false;
  takeEvents();
  state.lossGraceSteps = 0;
  if (result) {
    if (result.won) sound.win.local();
  }
  state.gameState = 'MENU';
  listeners.end.forEach(fn => fn(result, reason));
}

// Кадр (вызывается каждый кадр): снимки на паузе и признаки потери связи
export function onlineFrame(now) {
  if (!session.inGame) return;
  if (isHost() && state.gameState !== 'PLAYING' && state.gameState !== 'SERVE' && now - session.lastSent > IDLE_SNAPSHOT_MS) {
    sendSnapshot();
  }
  if (isGuest() && now - session.lastSnapAt > STALL_MS && !session.stallShown) {
    session.stallShown = true;
    showNotice('Нет связи с хостом…', 100000);
  }
}

export function guestInGame() {
  return isGuest() && session.inGame;
}

net.on('msg', (from, d) => {
  if (net.isHost) onGuestMessage(from, d);
  else if (from === net.host) onHostMessage(d);
});

net.on('room', (prev) => {
  if (net.isHost) {
    // Хостом стали только что (прежний ушёл): игра гостя остановлена, комната ждёт нового старта
    if (session.role === 'guest' && session.inGame) endGame(null, 'Хост вышел — теперь хост вы. Запустите игру заново.');
    session.role = 'host';
    hostRoomChanged(prev);
  } else {
    if (session.inGame && prev.host !== null && prev.host !== net.host && prev.room === net.room) {
      endGame(null, 'Хост вышел из комнаты. Ждём, пока новый хост запустит игру.');
    }
    session.role = 'guest';
  }
});

net.on('close', () => {
  if (session.inGame) endGame(null, 'Связь с сервером потеряна.');
  session.role = null;
});

net.on('left', () => {
  if (session.inGame) endGame(null, '');
  session.role = null;
});
