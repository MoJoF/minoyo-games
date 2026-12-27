// Сохранение: лежит в браузере, на другое устройство переносится картой памяти. Чужое и испорченное отбрасывается.
const KEY = '__ID__:save';
export const fresh = () => ({ v: 1, begun: false, x: 0.5, y: 0.5, steps: 0, set: { sound: 8 } });
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** Разбирает сохранение; null — это не оно. */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  const s = fresh();
  s.begun = o.begun === true; s.x = num(o.x, 0, 1, 0.5); s.y = num(o.y, 0, 1, 0.5); s.steps = Math.floor(num(o.steps, 0, 1e9, 0));
  s.set.sound = Math.round(num(o.set?.sound, 0, 10, 8));
  return s;
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
