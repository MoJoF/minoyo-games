// --- ИНТЕРФЕЙС: панель статистики, меню и экраны ---
import { DIFFICULTY_CONFIGS, getDifficulty, IMPOSSIBLE_UNLOCK_HARD_LEVELS } from './config.js';
import { WORLDS, LEVELS_PER_WORLD } from './levels/index.js';
import { canvas, state } from './state.js';
import {
  settings, getStars, worldStars, worldCompletedCount, isWorldUnlocked, isLevelUnlocked,
  isImpossibleUnlocked, hardDoneCount, getRecord, submitRecord, WORLD_UNLOCK_REQUIREMENT
} from './storage.js';
import { todayKey } from './generator.js';
import { sound } from './sound.js';
import { music } from './music.js';
import {
  startRun, continueRun, hasContinue, goToMenu, setDifficulty, togglePause,
  toggleSound, toggleMusic, recordKey, levelLabel
} from './game.js';
import { openEditor, openCustom } from './editor.js';
import { openOnline } from './online/lobby.js';
import { cardWindow } from './card.js';

const $ = (id) => document.getElementById(id);

const scoreDisplay = $('scoreDisplay');
const highScoreDisplay = $('highScoreDisplay');
const levelDisplay = $('levelDisplay');
const diffDisplay = $('diffDisplay');
const livesDisplay = $('livesDisplay');

const overlays = ['mainMenuOverlay', 'worldSelectOverlay', 'levelSelectOverlay', 'helpOverlay', 'aboutOverlay',
  'messageOverlay', 'cardOverlay', 'editorOverlay', 'customOverlay', 'onlineOverlay'].map($);

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const starsText = (n, max = 3) => '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));

// Будит звук и музыку: браузеры разрешают их только после жеста пользователя.
export function wakeAudio() {
  sound.init();
  music.ensure();
}

// --- Панель статистики ---

export function updateUI() {
  const diff = getDifficulty(state.difficulty);
  const key = recordKey();
  if (state.runActive) submitRecord(key, state.score);

  scoreDisplay.textContent = state.score;
  highScoreDisplay.textContent = getRecord(key);
  levelDisplay.textContent = state.runActive || state.levelConfig ? levelLabel() : '—';
  diffDisplay.textContent = diff.name;
  diffDisplay.style.color = diff.color;
  livesDisplay.textContent = '❤'.repeat(Math.max(0, state.lives));

  const accent = state.levelConfig ? state.levelConfig.accent : '#6366f1';
  canvas.style.borderColor = accent + '55';
}

export function setPauseIcon(paused) {
  $('btnHeaderPause').textContent = paused ? '▶️' : '⏸️';
}

export function setSoundIcon(enabled) {
  $('btnHeaderSound').textContent = enabled ? '🔊' : '🔇';
}

export function setMusicIcon(enabled) {
  const btn = $('btnHeaderMusic');
  btn.textContent = '🎵';
  btn.classList.toggle('off', !enabled);
  btn.title = enabled ? 'Музыка вкл. (N)' : 'Музыка выкл. (N)';
}

export function setActiveDifficultyButton(diffKey) {
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.diff === diffKey);
  });
}

// --- Экраны ---

export function closeAllOverlays() {
  overlays.forEach(o => o.classList.add('hidden'));
}

export function openOverlay(id) {
  closeAllOverlays();
  $(id).classList.remove('hidden');
}

// Без id — открыто ли хоть одно окно поверх поля
export function isOverlayOpen(id) {
  if (!id) return !!document.querySelector('.overlay:not(.hidden)');
  return !$(id).classList.contains('hidden');
}

function refreshMainMenu() {
  $('btnContinue').classList.toggle('hidden', !hasContinue());

  const impossibleBtn = document.querySelector('.diff-btn[data-diff="impossible"]');
  const unlocked = isImpossibleUnlocked();
  impossibleBtn.classList.toggle('locked', !unlocked);
  impossibleBtn.querySelector('.diff-info').textContent = unlocked
    ? '2 мяча · ❤ · 2.0x'
    : `🔒 ${Math.min(hardDoneCount(), IMPOSSIBLE_UNLOCK_HARD_LEVELS)}/${IMPOSSIBLE_UNLOCK_HARD_LEVELS}`;
  setActiveDifficultyButton(settings.difficulty);
  $('diffHint').textContent = '';

  const d = settings.difficulty;
  const diffName = DIFFICULTY_CONFIGS[d].name;
  $('menuHighScore').textContent =
    `Рекорды (${diffName}): кампания ${getRecord(`campaign:${d}`)} · бесконечный ${getRecord(`endless:${d}`)}`;
  const daily = getRecord(`daily:${todayKey()}:${d}`);
  $('btnDaily').textContent = daily > 0 ? `📅 Испытание дня · лучший ${daily}` : '📅 Испытание дня';
}

export function showMainMenu() {
  state.gameState = 'MENU';
  refreshMainMenu();
  openOverlay('mainMenuOverlay');
  updateUI();
}

export function showWorldSelect() {
  const grid = $('worldGrid');
  grid.innerHTML = '';
  WORLDS.forEach((world, w) => {
    const unlocked = isWorldUnlocked(w);
    const done = worldCompletedCount(w);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `world-card ${unlocked ? 'unlocked' : 'locked'}`;
    card.style.setProperty('--accent', world.accent);
    card.innerHTML = unlocked
      ? `<span class="world-icon">${world.icon}</span>
         <span class="world-num">Мир ${w + 1}</span>
         <span class="world-name">${escapeHtml(world.name)}</span>
         <span class="world-progress"><span style="width:${(done / LEVELS_PER_WORLD) * 100}%"></span></span>
         <span class="world-stars">★ ${worldStars(w)}/${LEVELS_PER_WORLD * 3}</span>`
      : `<span class="world-icon">🔒</span>
         <span class="world-num">Мир ${w + 1}</span>
         <span class="world-name">${escapeHtml(world.name)}</span>
         <span class="world-lock">Пройди ${WORLD_UNLOCK_REQUIREMENT} ур. мира ${w}</span>`;
    if (unlocked) {
      card.addEventListener('click', () => {
        wakeAudio();
        showLevelSelect(w);
      });
    } else {
      card.disabled = true;
    }
    grid.appendChild(card);
  });
  const total = WORLDS.reduce((s, _, w) => s + worldStars(w), 0);
  $('worldSelectSubtitle').textContent = `Собрано звёзд: ${total} из ${WORLDS.length * LEVELS_PER_WORLD * 3}`;
  openOverlay('worldSelectOverlay');
}

function showLevelSelect(w) {
  const world = WORLDS[w];
  const grid = $('levelGrid');
  grid.innerHTML = '';
  $('levelSelectTitle').textContent = `${world.icon} ${world.name.toUpperCase()}`;
  $('levelSelectSubtitle').textContent =
    `Пройдено уровней: ${worldCompletedCount(w)} из ${LEVELS_PER_WORLD} · ★ ${worldStars(w)}/${LEVELS_PER_WORLD * 3}`;
  grid.dataset.world = w;

  world.levels.forEach((cfg, idx) => {
    const unlocked = isLevelUnlocked(w, idx);
    const stars = getStars(w, idx);
    const isBoss = !!cfg.boss;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `level-card ${unlocked ? 'unlocked' : 'locked'}${isBoss ? ' boss' : ''}`;

    if (unlocked) {
      card.style.borderColor = `${cfg.accent}88`;
      card.innerHTML = `
        <span class="level-card-num" style="color: ${cfg.accent}">${isBoss ? '👑 ' : ''}${idx + 1}</span>
        <span class="level-card-name" title="${escapeHtml(cfg.name)}">«${escapeHtml(cfg.name)}»</span>
        <span class="level-card-stars${stars ? '' : ' empty'}">${starsText(stars)}</span>`;
      card.addEventListener('click', () => {
        wakeAudio();
        startRun('campaign', { world: w, levelIndex: idx });
      });
    } else {
      card.disabled = true;
      card.innerHTML = `
        <span class="level-card-lock">🔒</span>
        <span class="level-card-num" style="color: #64748b">${idx + 1}</span>
        <span class="level-card-name" style="color: #64748b">${isBoss ? 'Босс' : 'Закрыт'}</span>`;
    }
    grid.appendChild(card);
  });
  openOverlay('levelSelectOverlay');
}

// Экран итога. opts: { title, subtitle, stars, primary: {label, action}, secondary: {label, action} }
export function showMessage(opts) {
  $('overlayTitle').textContent = opts.title;
  $('overlaySubtitle').textContent = opts.subtitle || '';
  const starsEl = $('overlayStars');
  starsEl.textContent = opts.stars ? starsText(opts.stars) : '';
  starsEl.classList.toggle('hidden', !opts.stars);

  const setup = (id, btnOpts) => {
    const btn = $(id);
    btn.classList.toggle('hidden', !btnOpts);
    if (!btnOpts) return;
    btn.textContent = btnOpts.label;
    btn.onclick = () => {
      wakeAudio();
      btnOpts.action();
    };
  };
  setup('msgPrimary', opts.primary);
  setup('msgSecondary', opts.secondary);
  openOverlay('messageOverlay');
}

// Escape: шаг назад по меню или пауза в игре.
export function handleEscape() {
  if (isOverlayOpen('onlineOverlay')) {
    // Посреди онлайн-игры Esc возвращает к игре, иначе — в главное меню
    if (state.online.inGame) return $('onResume').click();
    return showMainMenu();
  }
  if (isOverlayOpen('levelSelectOverlay')) return showWorldSelect();
  if (['worldSelectOverlay', 'cardOverlay', 'helpOverlay', 'aboutOverlay', 'editorOverlay', 'customOverlay'].some(isOverlayOpen)) {
    return showMainMenu();
  }
  if (isOverlayOpen('mainMenuOverlay')) {
    if (hasContinue()) continueRun();
    return;
  }
  togglePause();
}

// --- Кнопки меню и навигации ---

function onClick(id, handler) {
  $(id).addEventListener('click', () => {
    wakeAudio();
    handler();
  });
}

export function bindMenuButtons() {
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      wakeAudio();
      // Подсказка — в том окне, где нажали (главное меню или «Уровень друга»)
      const hint = btn.closest('.overlay')?.querySelector('.diff-hint') || $('diffHint');
      if (!setDifficulty(btn.dataset.diff)) {
        hint.textContent =
          `«Невозможный» откроется после ${IMPOSSIBLE_UNLOCK_HARD_LEVELS} уровней, пройденных на «Сложном» (сейчас ${hardDoneCount()}).`;
        return;
      }
      hint.textContent = '';
      refreshMainMenu();
    });
  });

  onClick('btnContinue', continueRun);
  onClick('btnCampaign', showWorldSelect);
  onClick('btnEndless', () => startRun('endless'));
  onClick('btnDaily', () => startRun('daily'));
  onClick('btnOnline', () => openOnline());
  onClick('btnBackFromOnline', () => (state.online.inGame ? $('onResume').click() : showMainMenu()));
  onClick('btnEditor', openEditor);
  onClick('btnCustom', () => openCustom());
  onClick('btnBackFromEditor', showMainMenu);
  onClick('btnBackFromCustom', showMainMenu);
  $('cardBox').append(cardWindow.root);
  onClick('btnCard', () => {
    openOverlay('cardOverlay');
    cardWindow.open();
  });
  onClick('btnBackFromCard', showMainMenu);
  onClick('btnHelp', () => openOverlay('helpOverlay'));
  onClick('btnAbout', () => openOverlay('aboutOverlay'));
  onClick('btnBackFromWorlds', showMainMenu);
  onClick('btnBackFromLevels', showWorldSelect);
  onClick('btnBackFromHelp', showMainMenu);
  onClick('btnBackFromAbout', showMainMenu);
  onClick('btnHeaderPause', togglePause);
  onClick('btnHeaderSound', toggleSound);
  onClick('btnHeaderMusic', toggleMusic);
  onClick('btnHeaderMenu', goToMenu);
}
