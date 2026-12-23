// --- СОХРАНЕНИЯ: настройки, прогресс по мирам, рекорды, незаконченная игра ---
import { DIFFICULTY_CONFIGS, IMPOSSIBLE_UNLOCK_HARD_LEVELS } from './config.js';

const KEY = 'arkanoid_save_v2';
export const DRAFT_KEY = 'arkanoid_editor_draft'; // черновик редактора (editor.js)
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

// --- Карта памяти (card.js): сохранение целиком — наружу и обратно ---

// null — сохранять пока нечего. Звук и музыка — настройки устройства, на карту не идут.
export function packSave() {
  const { stars, hardDone, records, run } = data;
  const draft = safeGet(DRAFT_KEY);
  const scored = Object.values(records).some(score => score > 0);
  if (!run && !draft && !scored && !Object.keys(stars).length) return null;
  return { v: 1, save: { difficulty: settings.difficulty, stars, hardDone, records, run }, draft };
}

const isMap = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const LEVEL_ID = /^([1-9]|10)-([1-9]|1\d|20)$/;
const pick = (map, key, value) => Object.fromEntries(Object.entries(map).filter(([k, v]) => key.test(k) && value(v)));

function cleanRun(run) {
  if (!isMap(run) || !['campaign', 'endless', 'daily', 'custom'].includes(run.mode)) return null;
  if (![run.world, run.levelIndex, run.endlessLevel, run.runSeed, run.score, run.lives].every(isCount)) return null;
  if (run.world > 9 || run.levelIndex >= LEVELS_PER_WORLD || run.lives > 99 || !Object.hasOwn(DIFFICULTY_CONFIGS, run.difficulty)) return null;
  return run;
}

// Сохранение с карты: проверяем каждое поле — код могли испортить по дороге. null — не наше.
export function readPack(text) {
  let pack;
  try { pack = JSON.parse(text); } catch { return null; }
  if (!isMap(pack) || pack.v !== 1 || !isMap(pack.save)) return null;
  const { difficulty, stars, hardDone, records, run } = pack.save;
  if (!isMap(stars) || !isMap(hardDone) || !isMap(records)) return null;
  return {
    v: 1,
    save: {
      difficulty: Object.hasOwn(DIFFICULTY_CONFIGS, difficulty) ? difficulty : 'easy',
      stars: pick(stars, LEVEL_ID, n => n === 1 || n === 2 || n === 3),
      hardDone: pick(hardDone, LEVEL_ID, done => done === true),
      records: pick(records, /^[a-z]+:[\w:.-]+$/, isCount),
      run: cleanRun(run)
    },
    draft: typeof pack.draft === 'string' ? pack.draft : null // содержимое проверит редактор
  };
}

// Заменить сохранение тем, что на карте. false — браузер не дал записать, всё осталось как было.
export function putSave({ save: from, draft }) {
  const next = { ...data, settings: { ...settings, difficulty: from.difficulty }, stars: from.stars, hardDone: from.hardDone, records: from.records, run: from.run };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    if (draft) localStorage.setItem(DRAFT_KEY, draft);
    else localStorage.removeItem(DRAFT_KEY);
  } catch { return false; }
  settings.difficulty = from.difficulty;
  Object.assign(data, { stars: from.stars, hardDone: from.hardDone, records: from.records, run: from.run });
  return true;
}
