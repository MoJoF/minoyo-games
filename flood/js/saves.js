// Сохранение: рекорды и настройки. Лежит в браузере, переносится картой памяти. Чужое и испорченное отбрасывается.
const KEY = 'flood:save';
export const fresh = () => ({ v: 1, best: 0, duo: 0, coins: 0, runs: 0, set: { sound: 8, music: 6 } });
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.floor(Math.max(lo, Math.min(hi, v))) : d);

/**
 * Разбирает сохранение.
 *
 * @param {string|object} text - JSON или уже разобранный объект.
 * @returns {?object} Проверенное сохранение или null, если это не оно.
 */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  return {
    v: 1, best: num(o.best, 0, 1e9, 0), duo: num(o.duo, 0, 1e9, 0), coins: num(o.coins, 0, 1e9, 0), runs: num(o.runs, 0, 1e9, 0),
    set: { sound: num(o.set?.sound, 0, 10, 8), music: num(o.set?.music, 0, 10, 6) },
  };
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
