const KEY = 'castle:profile';

/** Создаёт переносимый профиль. @param {number} [sound] Громкость 0–10. @returns {{v:1,sound:number}} Только настройки. */
export function profile(sound = 8) {
  return { v: 1, sound };
}

/** Проверяет версию и границы, отбрасывает посторонние поля. @param {string} text JSON. @returns {object|null} null при ошибке. */
export function parse(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  const n = data?.sound;
  return data?.v === 1 && Number.isInteger(n) && n >= 0 && n <= 10 ? profile(n) : null;
}

/** Читает локальные настройки. @returns {object} Новый профиль при запрете хранения или повреждении. */
export function load() {
  try { return parse(localStorage.getItem(KEY)) ?? profile(); }
  catch { return profile(); }
}

/** Сохраняет профиль до смены настроек. @param {object} value Проверенные данные. @returns {boolean} Успех записи. */
export function store(value) {
  try { localStorage.setItem(KEY, JSON.stringify(value)); return true; }
  catch { return false; }
}
