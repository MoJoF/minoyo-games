// --- СОХРАНЕНИЯ: настройки, прогресс по мирам, рекорды, незаконченная игра ---
import { DIFFICULTY_CONFIGS, IMPOSSIBLE_UNLOCK_HARD_LEVELS } from './config.js';

const KEY = 'arkanoid_save_v2';
const LEVELS_PER_WORLD = 20;
const WORLD_UNLOCK_LEVELS = 10; // столько уровней прошлого мира нужно пройти, чтобы открыть следующий

function defaults() {
  return {
    settings: { difficulty: 'easy', sound: true, music: true },
    stars: {},    // '1-5' → лучшие звёзды (1..3)
    hardDone: {}, // уровни, пройденные на «Сложном»
    records: {},  // 'campaign:easy' → очки
    run: null     // незаконченная игра для «Продолжить»
  };
}

function safeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

// Перенос прогресса из первой версии игры (до миров).
function migrateV1(data) {
  const oldDiff = safeGet('arkanoid_difficulty');
  if (oldDiff && DIFFICULTY_CONFIGS[oldDiff]) data.settings.difficulty = oldDiff;

  const oldHigh = parseInt(safeGet('arkanoid_high_score') || '0', 10);
  if (oldHigh > 0) data.records[`campaign:${data.settings.difficulty}`] = oldHigh;

  const oldMax = parseInt(safeGet('arkanoid_max_unlocked') || '1', 10);
  for (let lvl = 1; lvl < Math.min(oldMax, LEVELS_PER_WORLD + 1); lvl++) {
    data.stars[`1-${lvl}`] = 1;
  }
  return data;
}

function load() {
  const raw = safeGet(KEY);
  if (!raw) return migrateV1(defaults());
  try {
    const parsed = JSON.parse(raw);
    const d = defaults();
    return {
      settings: { ...d.settings, ...(parsed.settings || {}) },
      stars: parsed.stars || {},
      hardDone: parsed.hardDone || {},
      records: parsed.records || {},
      run: parsed.run || null
    };
  } catch (e) {
    return defaults();
  }
}

const data = load();
if (!DIFFICULTY_CONFIGS[data.settings.difficulty]) data.settings.difficulty = 'easy';

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { }
}
save();

export const settings = data.settings;

export const levelId = (world, levelIndex) => `${world + 1}-${levelIndex + 1}`;

export function getStars(world, levelIndex) {
  return data.stars[levelId(world, levelIndex)] || 0;
}

export function recordLevelResult(world, levelIndex, stars, difficulty) {
  const id = levelId(world, levelIndex);
  data.stars[id] = Math.max(data.stars[id] || 0, stars);
  if (difficulty === 'hard' || difficulty === 'impossible') data.hardDone[id] = true;
  save();
}

export function worldCompletedCount(world) {
  let n = 0;
  for (let l = 0; l < LEVELS_PER_WORLD; l++) if (getStars(world, l) > 0) n++;
  return n;
}

export function worldStars(world) {
  let n = 0;
  for (let l = 0; l < LEVELS_PER_WORLD; l++) n += getStars(world, l);
  return n;
}

export function isWorldUnlocked(world) {
  return world === 0 || worldCompletedCount(world - 1) >= WORLD_UNLOCK_LEVELS;
}

export function isLevelUnlocked(world, levelIndex) {
  if (!isWorldUnlocked(world)) return false;
  return levelIndex === 0 || getStars(world, levelIndex - 1) > 0;
}

export const WORLD_UNLOCK_REQUIREMENT = WORLD_UNLOCK_LEVELS;

export function hardDoneCount() {
  return Object.keys(data.hardDone).length;
}

export function isImpossibleUnlocked() {
  return hardDoneCount() >= IMPOSSIBLE_UNLOCK_HARD_LEVELS;
}

export function getRecord(key) {
  return data.records[key] || 0;
}

// Сохраняет рекорд, если он побит. Возвращает true при новом рекорде.
export function submitRecord(key, score) {
  if (score > (data.records[key] || 0)) {
    data.records[key] = score;
    save();
    return true;
  }
  return false;
}

export function getSavedRun() {
  return data.run;
}

export function saveRun(run) {
  data.run = run;
  save();
}

export function clearRun() {
  data.run = null;
  save();
}
