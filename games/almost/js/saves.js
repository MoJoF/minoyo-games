// Сохранение: какие уровни открыты, кем играли, какие подсказки показали, настройки. Лежит в браузере; на другое устройство переносится картой памяти.
import { HEROES } from './sim.js';
import { LEVELS } from './levels/index.js';
import { clamp } from './math.js';
const KEY = 'almost:save';
export const DEFAULTS = { sens: 1, fov: 84, bright: 1, sfx: 0.8, music: 0.7, lines: 0, bob: true, invert: false, nudge: true, fps: false };
export const RANGES = { sens: [0.3, 3, 0.1], fov: [65, 110, 1], bright: [0.6, 1.8, 0.05], sfx: [0, 1, 0.05], music: [0, 1, 0.05] };
/** Сколько строк в кадре; 0 — игра подбирает сама. */
export const LINES = [0, 540, 720, 1080];
export const fresh = () => ({ v: 1, open: 1, hero: 'aurora', name: '', tips: [], best: {}, played: false, tales: Object.fromEntries(HEROES.map((h) => [h, []])), said: {}, four: false, set: { ...DEFAULTS } });
const num = (v, [a, b], d) => (Number.isFinite(v) ? clamp(v, a, b) : d), words = (l, max) => (Array.isArray(l) ? [...new Set(l.filter((s) => typeof s === 'string' && /^[a-z]{1,20}$/i.test(s)))].slice(0, max) : []);
/** Разбирает сохранение и отбрасывает всё лишнее; null — это не оно. */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; } if (!o || typeof o !== 'object' || o.v !== 1 || !Number.isInteger(o.open) || o.open < 1) return null; const s = fresh(), t = o.set || {};
  s.open = Math.min(LEVELS.length, o.open); if (HEROES.includes(o.hero)) s.hero = o.hero; s.name = String(o.name || '').slice(0, 16); s.tips = words(o.tips, 40); s.played = !!o.played;
  for (const [k, v] of Object.entries(o.best || {})) if (/^[a-z]{1,20}$/.test(k) && Number.isFinite(v) && v > 0) s.best[k] = Math.round(v);
  for (const h of HEROES) s.tales[h] = words(o.tales?.[h], 99).filter((id) => LEVELS.some((L) => L.id === id)); s.four = o.four === true; for (const { id } of LEVELS) if (/^[12]{1,9}$/.test(o.said?.[id])) s.said[id] = o.said[id];   // прочитанные главы; ответы Ричарда
  for (const k in RANGES) s.set[k] = num(t[k], RANGES[k], DEFAULTS[k]); s.set.lines = LINES.includes(t.lines) ? t.lines : DEFAULTS.lines; s.set.bob = t.bob !== false; s.set.invert = t.invert === true; s.set.nudge = t.nudge !== false; s.set.fps = t.fps === true; return s;
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
