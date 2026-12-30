// Сохранение: лежит в браузере, на другое устройство переносится картой памяти. Чужое и испорченное отбрасывается.
import { across, clamp, unit } from '../core/vector.js';
import { HIGHEST, LOWEST, start } from '../flight/drift.js';
import { defaults, readBindings } from '../input/bindings.js';

const KEY = 'beyond-the-void:save';
/** Номер формата. Меняется вид сохранения — номер растёт, а в MOVES появляется шаг со старого на новый. */
export const VERSION = 1;
const MOVES = {};   // { 1: (старое) => новое с v: 2 }

/** Чистое сохранение. */
export const fresh = () => ({ v: VERSION, begun: false, seconds: 0, at: { body: 'moon', ...start() }, set: { sound: 7, sens: 5, invert: false, lefty: false, quality: 'auto', bind: defaults() } });

const num = (v, low, high, or) => (Number.isFinite(v) ? clamp(v, low, high) : or);
const vec = (v, or) => (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) && Math.hypot(...v) > 1e-6 ? unit(v) : or);

/**
 * Разбирает сохранение.
 *
 * @param {string|object} text - Текст или готовый объект.
 * @returns {object|null} Проверенное сохранение нынешнего формата или null, если это не оно.
 */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  if (!o || typeof o !== 'object' || !Number.isInteger(o.v) || o.v < 1 || o.v > VERSION) return null;
  while (o.v < VERSION) o = MOVES[o.v](o);
  const s = fresh(), at = o.at ?? {}, set = o.set ?? {}, up = vec(at.up, s.at.up), ahead = across(vec(at.ahead, s.at.ahead), up);
  s.begun = o.begun === true; s.seconds = num(o.seconds, 0, 1e9, 0);
  s.at = { body: 'moon', up, ahead: Math.hypot(...ahead) > 0.9 ? ahead : across(Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], up), pitch: num(at.pitch, -1.5, 1.5, s.at.pitch), high: num(at.high, LOWEST, HIGHEST, s.at.high), pace: [0, 0, 0] };
  s.set = { sound: Math.round(num(set.sound, 0, 10, 7)), sens: Math.round(num(set.sens, 1, 10, 5)), invert: set.invert === true, lefty: set.lefty === true, quality: ['auto', 'low', 'mid', 'high'].includes(set.quality) ? set.quality : 'auto', bind: readBindings(set.bind) };
  return s;
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
