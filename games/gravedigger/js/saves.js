const KEY = 'gravedigger:save';
const FLAGS = ['shortcut', 'veil', 'bell', 'cache', 'lift', 'seal'];

/** Копирует только постоянные достижения отряда. Поля, которых не было
 * в первых картах версии 2, получают безопасные начальные значения.
 * @param {object} s Снимок боя или прежний профиль.
 * @returns {object} Счёт, карта и способности без временных полей. */
export function progress(s) {
  const result = { deaths: s.deaths ?? 0, wins: s.wins ?? 0, visited: s.visited ?? 1 };
  for (const key of FLAGS) result[key] = s[key] === true;
  return result;
}

/** @returns {object} Первая смена караула. */
export const fresh = () => ({ v: 2, game: 'gravedigger', begun: false, ...progress({}), set: { sound: 6 } });

/** Проверка перед заменой прогресса. @param {string|object} raw Данные карты. @returns {object|null} Чистая копия либо отказ. */
export function readSave(raw) {
  let s;
  try { s = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  if (s?.v !== 2 || s.game !== 'gravedigger' || typeof s.begun !== 'boolean' || typeof s.shortcut !== 'boolean'
    || FLAGS.some(key => key in s && typeof s[key] !== 'boolean')
    || ('visited' in s && (!Number.isInteger(s.visited) || s.visited < 1 || s.visited > 255 || !(s.visited & 1)))
    || ![s.deaths, s.wins, s.set?.sound].every(n => Number.isSafeInteger(n) && n >= 0) || s.set.sound > 10) return null;
  return { ...fresh(), begun: s.begun, ...progress(s), set: { sound: s.set.sound } };
}

/** @returns {object} Профиль, при недоступном хранилище пустой. */
export function load() {
  try { return readSave(localStorage.getItem(KEY)) || fresh(); }
  catch (error) { console.warn(error); return fresh(); }
}

/** @param {object} save Профиль. @returns {boolean} Записан ли профиль. */
export function store(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; }
  catch (error) { console.warn(error); return false; }
}
