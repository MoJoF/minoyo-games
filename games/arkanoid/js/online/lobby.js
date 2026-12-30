// --- ОНЛАЙН: окно «Игра по сети» — подключение, комната, выбор уровня, итоги ---
import { WORLDS, LEVELS_PER_WORLD } from '../levels/index.js';
import { DIFFICULTY_ORDER, getDifficulty, PLAYER_COLORS } from '../config.js';
import { state, isHost } from '../state.js';
import { settings, isWorldUnlocked, isLevelUnlocked, isImpossibleUnlocked } from '../storage.js';
import { extractCode } from '../custom-level.js';
import { togglePause } from '../game.js';
import { openOverlay, closeAllOverlays, isOverlayOpen, wakeAudio } from '../ui.js';
import { net } from './net.js';
import { hostStart, onSession, resolveOnlineLevel } from './session.js';

const $ = (id) => document.getElementById(id);
const NAME_KEY = 'arkanoid_online_name';
const MAX_PLAYERS = 4;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Что выбрал хост
const lobby = { source: 'campaign', world: 0, level: 0, code: '', difficulty: 'easy' };
let lastReason = '';

function savedName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}

function playerName() {
  const name = $('onName').value.trim().slice(0, 16);
  try { localStorage.setItem(NAME_KEY, name); } catch { /* не критично */ }
  return name;
}

function status(text, error = false) {
  const el = $('onStatus');
  el.textContent = text;
  el.classList.toggle('error', error);
}

// --- Отрисовка окна ---

function difficultyAllowed(key) {
  return key !== 'impossible' || isImpossibleUnlocked();
}

function fillHostSelects() {
  const world = $('onWorld');
  world.innerHTML = '';
  WORLDS.forEach((w, i) => {
    const opt = new Option(`${i + 1}. ${w.icon} ${w.name}`, String(i));
    opt.disabled = !isWorldUnlocked(i);
    world.appendChild(opt);
  });
  world.value = String(lobby.world);

  const level = $('onLevel');
  level.innerHTML = '';
  WORLDS[lobby.world].levels.forEach((cfg, i) => {
    const opt = new Option(`${i + 1}. ${cfg.boss ? '👑 ' : ''}${cfg.name}`, String(i));
    opt.disabled = !isLevelUnlocked(lobby.world, i);
    level.appendChild(opt);
  });
  level.value = String(lobby.level);

  const diff = $('onDiff');
  diff.innerHTML = '';
  DIFFICULTY_ORDER.forEach(key => {
    const d = getDifficulty(key);
    const opt = new Option(difficultyAllowed(key) ? d.name : `${d.name} 🔒`, key);
    opt.disabled = !difficultyAllowed(key);
    diff.appendChild(opt);
  });
  diff.value = lobby.difficulty;

  $('onSource').value = lobby.source;
  $('onCampaignBox').classList.toggle('hidden', lobby.source !== 'campaign');
  $('onCustomBox').classList.toggle('hidden', lobby.source !== 'custom');
}

function summaryText() {
  try {
    const { label } = resolveOnlineLevel(lobby);
    return `${label} · ${getDifficulty(lobby.difficulty).name}`;
  } catch (e) {
    return '';
  }
}

function validateHostChoice() {
  try {
    resolveOnlineLevel(lobby);
    $('onLevelError').textContent = '';
    return true;
  } catch (e) {
    $('onLevelError').textContent = lobby.code.trim() ? `⚠️ ${e.message}` : 'Вставьте код уровня друга (ARK-…).';
    return false;
  }
}

function renderPlayers() {
  const list = $('onPlayers');
  list.innerHTML = '';
  const bySlot = new Map(net.players.map(p => [p.slot, p]));
  for (let slot = 0; slot < MAX_PLAYERS; slot++) {
    const p = bySlot.get(slot);
    const li = document.createElement('li');
    li.className = `player-row${p ? '' : ' empty'}`;
    li.style.setProperty('--pc', PLAYER_COLORS[slot]);
    li.innerHTML = p
      ? `<span class="player-dot"></span><span class="player-name">${escapeHtml(p.name)}</span>` +
        `${p.id === net.you ? '<span class="player-tag">вы</span>' : ''}` +
        `${p.id === net.host ? '<span class="player-tag host">👑 хост</span>' : ''}`
      : `<span class="player-dot"></span><span class="player-name">Свободно</span>`;
    list.appendChild(li);
  }
}

function renderResult() {
  const box = $('onResult');
  const result = state.online.result;
  if (!result && !lastReason) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  if (!result) {
    box.className = 'online-result';
    box.innerHTML = `<div>${escapeHtml(lastReason)}</div>`;
    return;
  }
  box.className = `online-result ${result.won ? 'won' : 'lost'}`;
  const stars = result.won ? `<div class="result-stars">${'★'.repeat(result.stars)}${'☆'.repeat(3 - result.stars)}</div>` : '';
  const rows = result.players.slice().sort((a, b) => b.points - a.points)
    .map(p => `<li style="--pc:${PLAYER_COLORS[p.slot]}"><span class="player-dot"></span>${escapeHtml(p.name)}<b>${p.points}</b></li>`)
    .join('');
  box.innerHTML = `
    <div class="result-title">${result.won ? '🏆 Уровень пройден!' : '💥 Не получилось'}</div>
    ${stars}
    <div>${escapeHtml(result.label)} · ${escapeHtml(getDifficulty(result.difficulty).name)} · общий счёт ${result.score}</div>
    <ol class="result-list">${rows}</ol>`;
}

function render() {
  const inRoom = !!net.room;
  $('onConnect').classList.toggle('hidden', inRoom);
  $('onRoom').classList.toggle('hidden', !inRoom);
  if (!inRoom) return;

  $('onRoomCode').textContent = net.room;
  renderPlayers();
  renderResult();

  const host = net.isHost;
  const inGame = state.online.inGame;
  $('onHostSettings').classList.toggle('hidden', !host);
  $('onStart').classList.toggle('hidden', !host);
  $('onStart').textContent = inGame ? '↻ Начать заново' : '▶ Начать игру';
  $('onResume').classList.toggle('hidden', !inGame);
  if (host) {
    fillHostSelects();
    validateHostChoice();
    $('onSummary').textContent = net.players.length < 2
      ? 'Отправьте друзьям код или ссылку. Можно начать и одному.'
      : 'Все в сборе? Жмите «Начать игру».';
  } else {
    const s = state.online.summary;
    $('onSummary').textContent = inGame
      ? 'Игра идёт.'
      : s ? `Хост выбрал: ${s}. Ждём, пока он начнёт игру.` : 'Ждём, пока хост выберет уровень и начнёт игру.';
  }
}

// Хост рассказывает гостям, что выбрано
function broadcastLobby() {
  if (!net.isHost) return;
  net.toAll({ t: 'lobby', settings: { ...lobby }, summary: summaryText() });
}

// --- Действия ---

async function connectAnd(action) {
  status('Подключаюсь к серверу…');
  try {
    await net.connect();
    status('');
    action();
  } catch (e) {
    status(e.message, true);
  }
}

function createRoom() {
  wakeAudio();
  const name = playerName();
  lastReason = '';
  state.online.result = null;
  connectAnd(() => net.create(name));
}

function joinRoom() {
  wakeAudio();
  const code = $('onCode').value.trim().toUpperCase();
  if (code.length !== 5) {
    status('Код комнаты — 5 символов.', true);
    return;
  }
  const name = playerName();
  lastReason = '';
  state.online.result = null;
  connectAnd(() => net.join(code, name));
}

function leaveRoom() {
  net.leave();
  lastReason = '';
  state.online.result = null;
  render();
}

function startGame() {
  wakeAudio();
  if (!validateHostChoice()) return;
  try {
    lastReason = '';
    hostStart({ ...lobby });
  } catch (e) {
    status(e.message, true);
  }
}

function resumeGame() {
  closeAllOverlays();
  if (isHost() && state.gameState === 'PAUSED') togglePause();
}

function inviteLink() {
  return `${location.origin}${location.pathname}#room=${net.room}`;
}

async function invite(e) {
  const link = inviteLink();
  const text = `Играем в Арканоид вместе! Код комнаты: ${net.room}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Арканоид онлайн', text, url: link });
      return;
    } catch { /* закрыли окно — скопируем ссылку */ }
  }
  const btn = e.currentTarget;
  try {
    await navigator.clipboard.writeText(link);
    btn.textContent = '✅ Ссылка скопирована';
  } catch {
    btn.textContent = `Код: ${net.room}`;
  }
  setTimeout(() => { btn.textContent = '🔗 Пригласить'; }, 2000);
}

// --- Открытие окна ---

export function openOnline(code = '') {
  if (!$('onName').value) $('onName').value = savedName();
  if (code) $('onCode').value = code.toUpperCase();
  status('');
  render();
  openOverlay('onlineOverlay');
  // По ссылке-приглашению с уже известным именем — сразу в комнату
  if (code && !net.room && $('onName').value.trim()) joinRoom();
}

export function openOnlineRoom() {
  render();
  openOverlay('onlineOverlay');
}

// …/arkanoid/#room=AB3CD — приглашение в комнату
export function openOnlineFromHash() {
  const m = location.hash.match(/room=([A-Za-z0-9]{5})/);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  openOnline(m[1]);
  return true;
}

export function bindOnline() {
  lobby.difficulty = difficultyAllowed(settings.difficulty) ? settings.difficulty : 'easy';

  $('onCreate').addEventListener('click', createRoom);
  $('onJoin').addEventListener('click', joinRoom);
  $('onCode').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  });
  $('onCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
  $('onLeave').addEventListener('click', leaveRoom);
  $('onStart').addEventListener('click', startGame);
  $('onResume').addEventListener('click', resumeGame);
  $('onInvite').addEventListener('click', invite);

  const changed = () => {
    render();
    broadcastLobby();
  };
  $('onSource').addEventListener('change', (e) => { lobby.source = e.target.value; changed(); });
  $('onWorld').addEventListener('change', (e) => {
    lobby.world = Number(e.target.value);
    lobby.level = 0;
    changed();
  });
  $('onLevel').addEventListener('change', (e) => { lobby.level = Number(e.target.value); changed(); });
  $('onDiff').addEventListener('change', (e) => { lobby.difficulty = e.target.value; changed(); });
  $('onCustomCode').addEventListener('input', (e) => {
    lobby.code = extractCode(e.target.value) || e.target.value.trim();
    validateHostChoice();
    broadcastLobby();
  });

  net.on('room', () => {
    if (net.isHost) broadcastLobby();
    render();
  });
  net.on('error', (m) => status(m.text || 'Ошибка сервера.', true));
  net.on('close', ({ hadRoom }) => {
    if (hadRoom) status('Связь с сервером потеряна. Подключитесь заново.', true);
    render();
    if (hadRoom && !isOverlayOpen('onlineOverlay')) openOverlay('onlineOverlay');
  });
  net.on('left', render);
  onSession('lobby', render);
  onSession('end', (result, reason) => {
    lastReason = reason;
    openOnlineRoom();
  });
}
