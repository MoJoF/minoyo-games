// Сохранение: лежит в браузере, на другое устройство переносится картой памяти. Чужое и испорченное отбрасывается.
import { readMatch } from '../sim/state-check.js';

const KEY = 'salt-and-flint:save', VERSION = 2, OLD = 1;   // в первой версии матч был устроен иначе: из неё берутся только победы и настройки
export const fresh = () => ({ v: VERSION, match: null, won: 0, lost: 0, set: { sound: 8, edge: true, seen: false } });
const count = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0);

/**
 * Разбирает сохранение.
 * @param {string|object} text - Текст из браузера или с карты памяти.
 * @returns {object|null} Проверенное сохранение; null — это не оно или оно испорчено.
 */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  if (!o || typeof o !== 'object' || (o.v !== VERSION && o.v !== OLD)) return null; if (o.v === OLD) o = { ...o, match: null };
  const match = o.match == null ? null : readMatch(o.match); if (o.match != null && !match) return null;
  const s = fresh(), v = o.set?.sound; return { ...s, match, won: count(o.won), lost: count(o.lost), set: { sound: Number.isInteger(v) && v >= 0 && v <= 10 ? v : s.set.sound, edge: o.set?.edge !== false, seen: o.set?.seen === true } };
}

/**
 * Читает из браузера. Испорченный матч не мешает открыть игру: настройки остаются, матч пропадает.
 * @returns {{ save: object, broken: boolean }} broken — сохранение было, но не прочиталось: игроку об этом говорят.
 */
export function load() {
  try { const text = localStorage.getItem(KEY); if (!text) return { save: fresh(), broken: false }; const s = readSave(text); if (s) return { save: s, broken: false }; console.warn('Salt & Flint: сохранённый матч не прочитался'); return { save: rest(text) ?? fresh(), broken: true }; } catch (error) { console.warn('Salt & Flint: сохранение недоступно', error); return { save: fresh(), broken: false }; }
}
/** То, что уцелело без матча. */
function rest(text) { try { return readSave({ ...JSON.parse(text), match: null }); } catch { return null; } }   // не разобрался даже JSON: спасать нечего
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (error) { console.warn('Salt & Flint: не сохранилось', error); return false; } }
