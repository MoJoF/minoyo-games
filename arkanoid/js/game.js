// --- ХОД ИГРЫ: режимы, уровни, жизни, звёзды, пауза, продолжение ---
import {
  DIFFICULTY_CONFIGS, getDifficulty, BRICK_LAYOUT, PADDLE,
  LEVEL_CLEAR_STEPS, LIVES_BONUS, STEPS_PER_SECOND
} from './config.js';
import { WORLDS, LEVELS_PER_WORLD } from './levels/index.js';
import { generateLevel, dailySeed, todayKey } from './generator.js';
import { field, state, paddle, isOnline, isHost, isGuest } from './state.js';
import { onlineFinish, guestAction, guestPause } from './online/session.js';
import { openOnlineRoom } from './online/lobby.js';
import {
  settings, save, recordLevelResult, submitRecord, isWorldUnlocked,
  isImpossibleUnlocked, getSavedRun, saveRun, clearRun
} from './storage.js';
import { initBricks, totalRequiredHp } from './bricks.js';
import { createBoss, bossBottom } from './boss.js';
import { serveBalls, launchServe, releaseAllCaught } from './balls.js';
import { clearPowerups, paddleScale } from './powerups.js';
import { addScore, resetCombo } from './scoring.js';
import { decodeLevel, customLevelConfig, codeId } from './custom-level.js';
import { openEditor } from './editor.js';
import { sound } from './sound.js';
import { music } from './music.js';
import {
  updateUI, closeAllOverlays, showMessage, showMainMenu, showWorldSelect,
  setPauseIcon, setSoundIcon, setMusicIcon, setActiveDifficultyButton
} from './ui.js';

// --- Сведения о текущей партии ---

export const MODE_NAMES = { campaign: 'Кампания', endless: 'Бесконечный', daily: 'Испытание дня', custom: 'Уровень игрока', online: 'Онлайн' };

export function recordKey(mode = state.mode, difficulty = state.difficulty) {
  if (mode === 'daily') return `daily:${todayKey()}:${difficulty}`;
  if (mode === 'custom' && state.customLevel) {
    // Проверка из редактора не ставит рекордов
    return state.customTest ? 'custom-test' : `custom:${codeId(state.customLevel.code)}:${difficulty}`;
  }
  return `${mode}:${difficulty}`;
}

export function levelLabel() {
  if (state.mode === 'endless') return `∞ ${state.endlessLevel}`;
  if (state.mode === 'daily') return 'День';
  if (state.mode === 'custom') return 'Свой';
  if (state.mode === 'online') return 'Онлайн';
  return `${state.world + 1}-${state.levelIndex + 1}`;
}

export function levelHeading() {
  if (state.mode === 'endless') return `БЕСКОНЕЧНЫЙ РЕЖИМ · УРОВЕНЬ ${state.endlessLevel}`;
  if (state.mode === 'daily') return `ИСПЫТАНИЕ ДНЯ · ${todayKey()}`;
  if (state.mode === 'custom') return state.customTest ? 'ПРОВЕРКА УРОВНЯ ИЗ РЕДАКТОРА' : 'УРОВЕНЬ ИГРОКА';
  if (state.mode === 'online') return `ОНЛАЙН · ИГРОКОВ: ${state.paddles.length}`;
  const world = WORLDS[state.world];
  return `МИР ${state.world + 1} «${world.name.toUpperCase()}» · УРОВЕНЬ ${state.levelIndex + 1} ИЗ ${LEVELS_PER_WORLD}`;
}

function resolveLevelConfig() {
  if (state.mode === 'endless') {
    return generateLevel(state.runSeed + state.endlessLevel * 7919, state.endlessLevel);
  }
  if (state.mode === 'daily') {
    return { ...generateLevel(dailySeed(), 10), name: 'Испытание дня', subtitle: 'Один уровень на всех — сегодня' };
  }
  if (state.mode === 'custom') return customLevelConfig(state.customLevel);
  if (state.mode === 'online') return state.online.levelConfig;
  return WORLDS[state.world].levels[state.levelIndex];
}

function currentTheme() {
  if (state.mode === 'endless') return WORLDS[(state.endlessLevel - 1) % WORLDS.length].music;
  if (state.mode === 'daily') return WORLDS[dailySeed() % WORLDS.length].music;
  if (state.mode === 'custom') return (WORLDS[state.customLevel.theme] || WORLDS[0]).music;
  if (state.mode === 'online') return state.online.music || WORLDS[0].music;
  return WORLDS[state.world].music;
}

// --- Подготовка уровня ---

// Платформы по местам: одна — по центру, несколько — равномерно по ширине поля.
function resetPaddle() {
  const diff = getDifficulty(state.difficulty);
  const n = state.paddles.length;
  const width = Math.round(PADDLE.width * paddleScale());
  state.paddles.forEach((p, i) => {
    p.width = width;
    p.x = (field.w * (i + 1)) / (n + 1) - width / 2;
    p.stun = 0;
  });
  // Скорость стрелок подстраивается под скорость мяча
  paddle.speed = PADDLE.keySpeed * (diff.speedMult >= 2.0 ? 1.35 : diff.speedMult >= 1.5 ? 1.18 : 1.0);
}

function persistRun() {
  if (state.customTest || state.mode === 'online') return; // не затирать сохранённую одиночную партию
  saveRun({
    custom: state.mode === 'custom' ? state.customLevel.code : undefined,
    mode: state.mode,
    difficulty: state.difficulty,
    world: state.world,
    levelIndex: state.levelIndex,
    endlessLevel: state.endlessLevel,
    runSeed: state.runSeed,
    score: state.score,
    lives: state.lives,
    date: todayKey()
  });
}

export function loadLevel() {
  const cfg = resolveLevelConfig();
  state.levelConfig = cfg;
  state.levelSteps = 0;
  state.lifeLostThisLevel = false;
  state.speedRamp = 0;
  state.scheduled = [];
  state.keysUnlocked = false;
  state.projectiles = [];
  state.particles = [];
  state.floaters = [];
  state.notice = null;
  state.clearInfo = null;
  state.hitStop = 0;
  state.screenShake = 0;
  resetCombo();
  clearPowerups();

  state.boss = cfg.boss ? createBoss(cfg.boss) : null;
  const top = cfg.boss ? bossBottom(cfg.boss) + 24 : BRICK_LAYOUT.offsetTop + field.top;
  initBricks(cfg.grid, top);

  // Время на 3-ю звезду растёт с общей прочностью блоков и босса
  const hp = totalRequiredHp() + (cfg.boss ? cfg.boss.hp * 2 : 0);
  state.parSteps = Math.round((25 + hp * 1.2) * STEPS_PER_SECOND);

  resetPaddle();
  serveBalls();
  state.gameState = 'SERVE';
  setPauseIcon(false);
  music.setTheme(currentTheme());
  persistRun();
  updateUI();
}

// --- Старт партии ---

// Одиночная игра: одна своя платформа, без онлайн-ожиданий
function resetSinglePlayer() {
  state.paddles = [paddle];
  Object.assign(paddle, { slot: 0, remote: false });
  state.lossGraceSteps = 0;
  state.contrib = [0, 0, 0, 0];
  state.online.role = null;
  state.online.inGame = false;
}

// custom — свой уровень { name, theme, grid, code }, test — проверка из редактора
export function startRun(mode, { world = 0, levelIndex = 0, custom = null, test = false } = {}) {
  resetSinglePlayer();
  const diff = getDifficulty(settings.difficulty);
  state.mode = mode;
  state.customLevel = mode === 'custom' ? custom : null;
  state.customTest = mode === 'custom' && test;
  state.difficulty = diff.key;
  state.world = world;
  state.levelIndex = levelIndex;
  state.endlessLevel = 1;
  state.runSeed = Math.floor(Math.random() * 1e9);
  state.score = 0;
  state.lives = diff.lives;
  state.runActive = true;
  state.resumeState = null;
  closeAllOverlays();
  loadLevel();
}

function retryRun() {
  if (state.mode === 'campaign') startRun('campaign', { world: state.world, levelIndex: state.levelIndex });
  else if (state.mode === 'custom') startRun('custom', { custom: state.customLevel, test: state.customTest });
  else startRun(state.mode);
}

// Сохранение заменили картой памяти: игра, стоящая на паузе за меню, больше не считается (в комнате — не трогаем)
export function dropPausedRun() {
  if (state.online.inGame) return;
  state.runActive = false;
  state.resumeState = null;
}

export function hasContinue() {
  if (state.runActive && state.resumeState) return true;
  const run = getSavedRun();
  if (!run) return false;
  if (run.mode === 'daily' && run.date !== todayKey()) return false;
  if (run.mode === 'custom' && !savedCustomLevel(run)) return false;
  return true;
}

function savedCustomLevel(run) {
  try {
    return decodeLevel(run.custom);
  } catch {
    return null;
  }
}

export function continueRun() {
  if (state.runActive && state.resumeState) {
    closeAllOverlays();
    state.gameState = state.resumeState;
    state.resumeState = null;
    setPauseIcon(state.gameState === 'PAUSED');
    updateUI();
    return;
  }
  const run = getSavedRun();
  if (!run) return;
  resetSinglePlayer();
  state.mode = run.mode;
  state.customLevel = run.mode === 'custom' ? savedCustomLevel(run) : null;
  state.customTest = false;
  if (run.mode === 'custom' && !state.customLevel) return;
  state.difficulty = DIFFICULTY_CONFIGS[run.difficulty] ? run.difficulty : 'easy';
  state.world = run.world || 0;
  state.levelIndex = run.levelIndex || 0;
  state.endlessLevel = run.endlessLevel || 1;
  state.runSeed = run.runSeed || 0;
  state.score = run.score || 0;
  state.lives = run.lives || getDifficulty(state.difficulty).lives;
  state.runActive = true;
  state.resumeState = null;
  closeAllOverlays();
  loadLevel();
}

// Кнопка 🏠: партия не теряется, в меню появляется «Продолжить».
export function goToMenu() {
  // Онлайн: 🏠 открывает комнату; хост ставит игру на паузу, у гостей она идёт дальше
  if (isOnline() && state.online.inGame) {
    if (isHost()) pauseIfPlaying();
    openOnlineRoom();
    return;
  }
  const gs = state.gameState;
  if (state.runActive && ['SERVE', 'PLAYING', 'PAUSED', 'CLEAR'].includes(gs)) {
    state.resumeState = gs === 'PLAYING' ? 'PAUSED' : gs;
  }
  showMainMenu();
}

// --- Ход игры ---

// Главное действие игрока (клик, тап, пробел): подача мяча или отрыв прилипших мячей.
export function primaryAction() {
  if (isGuest()) return guestAction();
  if (isHost()) {
    if (state.gameState === 'CLEAR' && state.clearInfo) {
      state.clearInfo.steps = 0;
      return true;
    }
    return launchFor(paddle);
  }
  if (state.gameState === 'SERVE') {
    launchServe();
    state.gameState = 'PLAYING';
    sound.hitPaddle();
    return true;
  }
  if (state.gameState === 'PLAYING') {
    return releaseAllCaught();
  }
  if (state.gameState === 'CLEAR' && state.clearInfo) {
    state.clearInfo.steps = 0; // пропустить баннер
    return true;
  }
  return false;
}

// Онлайн: игрок p запускает свои мячи. Первый запуск начинает уровень,
// мячи остальных сорвутся сами через 5 секунд, если хозяин не запустит раньше.
export function launchFor(p) {
  if (state.gameState === 'SERVE') {
    if (!state.balls.some(b => b.attached && (b.owner || paddle) === p)) return false;
    launchServe(p);
    state.gameState = 'PLAYING';
    sound.hitPaddle();
    state.balls.forEach(b => { if (b.attached && b.stickSteps === 0) b.stickSteps = 300; });
    return true;
  }
  if (state.gameState === 'PLAYING') return releaseAllCaught(p);
  return false;
}

function serveAfterLifeLoss() {
  clearPowerups();
  state.projectiles = [];
  state.speedRamp = 0;
  resetCombo();
  resetPaddle();
  serveBalls();
  state.gameState = 'SERVE';
}

export function loseLife() {
  state.lives--;
  state.lifeLostThisLevel = true;
  sound.loseLife();
  sound.vibrate(200);
  updateUI();

  if (state.lives <= 0) {
    gameOver();
  } else {
    serveAfterLifeLoss();
  }
}

function finishRun() {
  submitRecord(recordKey(), state.score);
  state.runActive = false;
  state.resumeState = null;
  clearRun();
  updateUI();
}

function gameOver() {
  state.gameState = 'GAMEOVER';
  sound.gameOver();
  if (isOnline()) {
    onlineFinish(false);
    return;
  }
  const isRecord = submitRecord(recordKey(), state.score);
  finishRun();
  const diff = getDifficulty(state.difficulty);
  const cfg = state.levelConfig;
  showMessage({
    title: 'ИГРА ОКОНЧЕНА',
    subtitle: `Итоговый счёт: ${state.score}${isRecord ? ' — новый рекорд!' : ''}\n` +
      `${MODE_NAMES[state.mode]} · ${diff.name} · Уровень ${levelLabel()}${cfg ? ` «${cfg.name}»` : ''}`,
    primary: { label: 'ЕЩЁ РАЗ', action: retryRun },
    secondary: state.customTest
      ? { label: 'В РЕДАКТОР', action: openEditor }
      : { label: 'ГЛАВНОЕ МЕНЮ', action: showMainMenu }
  });
}

// Все разрушаемые блоки сбиты (и босс повержен).
export function levelCleared() {
  sound.win();
  const bonus = state.lives * LIVES_BONUS; // бонус за жизни — на каждом уровне, включая последний
  addScore(bonus, field.w / 2, field.h / 2 - 40, '#4ade80');

  let stars = 1;
  if (!state.lifeLostThisLevel) {
    stars = 2;
    if (state.levelSteps <= state.parSteps) stars = 3;
  }
  if (state.mode === 'campaign') {
    recordLevelResult(state.world, state.levelIndex, stars, state.difficulty);
  }
  submitRecord(recordKey(), state.score);

  state.capsules = [];
  state.lasers = [];
  state.projectiles = [];
  state.clearInfo = {
    stars,
    steps: LEVEL_CLEAR_STEPS,
    seconds: Math.round(state.levelSteps / STEPS_PER_SECOND),
    parSeconds: Math.round(state.parSteps / STEPS_PER_SECOND),
    bonus
  };
  state.gameState = 'CLEAR';
}

export function advanceAfterClear() {
  if (state.mode === 'online') {
    onlineFinish(true);
  } else if (state.mode === 'endless') {
    state.endlessLevel++;
    loadLevel();
  } else if (state.mode === 'daily') {
    dailyComplete();
  } else if (state.mode === 'custom') {
    customComplete();
  } else if (state.levelIndex < LEVELS_PER_WORLD - 1) {
    state.levelIndex++;
    loadLevel();
  } else {
    worldComplete();
  }
}

function worldComplete() {
  const world = WORLDS[state.world];
  const stars = state.clearInfo ? state.clearInfo.stars : 1;
  state.gameState = 'WIN';
  finishRun();
  const next = state.world + 1;

  if (next < WORLDS.length) {
    const nextOpen = isWorldUnlocked(next);
    showMessage({
      title: 'МИР ПРОЙДЕН!',
      subtitle: `${world.icon} «${world.name}» пройден со счётом ${state.score}.`,
      stars,
      primary: nextOpen
        ? { label: `СЛЕДУЮЩИЙ МИР ${WORLDS[next].icon}`, action: () => startRun('campaign', { world: next }) }
        : { label: 'ВЫБРАТЬ МИР', action: showWorldSelect },
      secondary: { label: 'ГЛАВНОЕ МЕНЮ', action: showMainMenu }
    });
  } else {
    showMessage({
      title: 'ПОБЕДА!',
      subtitle: `Поздравляем! Все ${WORLDS.length} миров пройдены. Последний мир — со счётом ${state.score}.`,
      stars,
      primary: { label: 'ВЫБРАТЬ МИР', action: showWorldSelect },
      secondary: { label: 'ГЛАВНОЕ МЕНЮ', action: showMainMenu }
    });
  }
}

function dailyComplete() {
  const stars = state.clearInfo ? state.clearInfo.stars : 1;
  state.gameState = 'WIN';
  finishRun();
  showMessage({
    title: 'ИСПЫТАНИЕ ПРОЙДЕНО!',
    subtitle: `Счёт: ${state.score}. Завтра будет новый уровень.`,
    stars,
    primary: { label: 'ЕЩЁ РАЗ', action: () => startRun('daily') },
    secondary: { label: 'ГЛАВНОЕ МЕНЮ', action: showMainMenu }
  });
}

function customComplete() {
  const stars = state.clearInfo ? state.clearInfo.stars : 1;
  const test = state.customTest;
  const name = state.customLevel.name;
  state.gameState = 'WIN';
  finishRun();
  showMessage({
    title: test ? 'УРОВЕНЬ ПРОХОДИМ!' : 'УРОВЕНЬ ПРОЙДЕН!',
    subtitle: test
      ? `«${name}» пройден со счётом ${state.score}. Можно получать код и отправлять другу.`
      : `«${name}» пройден со счётом ${state.score}.`,
    stars,
    primary: test
      ? { label: 'В РЕДАКТОР', action: openEditor }
      : { label: 'ЕЩЁ РАЗ', action: retryRun },
    secondary: test
      ? { label: 'ЕЩЁ РАЗ', action: retryRun }
      : { label: 'ГЛАВНОЕ МЕНЮ', action: showMainMenu }
  });
}

// --- Настройки ---

export function setDifficulty(diffKey) {
  if (!DIFFICULTY_CONFIGS[diffKey]) return false;
  if (diffKey === 'impossible' && !isImpossibleUnlocked()) return false;
  settings.difficulty = diffKey;
  save();
  setActiveDifficultyButton(diffKey);
  if (!state.runActive) {
    state.difficulty = diffKey;
    state.lives = DIFFICULTY_CONFIGS[diffKey].lives;
  }
  updateUI();
  return true;
}

export function togglePause() {
  if (isGuest()) {
    if (state.online.inGame) guestPause(); // паузу ставит хост для всех
    return;
  }
  if (state.gameState === 'PLAYING') {
    state.gameState = 'PAUSED';
    setPauseIcon(true);
  } else if (state.gameState === 'PAUSED') {
    state.gameState = 'PLAYING';
    setPauseIcon(false);
  }
}

// Автопауза, когда вкладка скрыта или окно потеряло фокус.
export function pauseIfPlaying() {
  if (isGuest()) return; // гость свернул вкладку — остальные играют дальше
  if (state.gameState === 'PLAYING') togglePause();
}

export function toggleSound() {
  sound.enabled = !sound.enabled;
  settings.sound = sound.enabled;
  save();
  setSoundIcon(sound.enabled);
}

export function toggleMusic() {
  music.enabled = !music.enabled;
  settings.music = music.enabled;
  save();
  if (music.enabled) music.ensure();
  else music.stop();
  setMusicIcon(music.enabled);
}
