// Сохранение: где Юна, что уже сделано, настройки. Лежит в браузере; на другое устройство переносится картой памяти.
const KEY = 'ually:save', PLACES = ['room', 'stairs', 'cafe'];
const FLAGS = { room: ['awake', 'blinds', 'can', 'watered', 'phones', 'heard', 'heard2', 'key'], stairs: ['seen', 'lamp', 'heardLamp', 'heardLamp2', 'heardTim', 'heardTim2', 'heardOld', 'open'], cafe: ['seen', 'heard', 'sign', 'guests', 'chairA', 'chairB', 'order', 'tea', 'coffee', 'whose', 'cocoa', 'mom'] };
export const fresh = () => ({ v: 1, place: 'room', at: null, on: false, st: { room: {}, stairs: {}, cafe: {} }, hints: [], end: false, set: { music: 0.8, sfx: 0.8, calm: false } });
const num = (v, d) => (Number.isFinite(v) ? Math.round(Math.max(0, Math.min(1, v)) * 10) / 10 : d);
/** Разбирает сохранение и отбрасывает лишнее; null — это не оно. */
export function readSave(text) {
  let o; try { o = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; } if (!o || typeof o !== 'object' || o.v !== 1 || !PLACES.includes(o.place)) return null; const s = fresh(), set = o.set || {};
  s.place = o.place; s.at = Array.isArray(o.at) && o.at.length === 3 && o.at.every((v) => Number.isFinite(v) && Math.abs(v) < 1000) ? o.at.map((v) => Math.round(v * 10) / 10) : null;
  for (const p of PLACES) for (const f of FLAGS[p]) if (o.st?.[p]?.[f]) s.st[p][f] = 1; if (['hand', 'hung'].includes(o.st?.stairs?.umbrella)) s.st.stairs.umbrella = o.st.stairs.umbrella; if (['tea', 'coffee', 'cocoa'].includes(o.st?.cafe?.cup)) s.st.cafe.cup = o.st.cafe.cup;
  s.on = !!o.on && !!s.st.room.phones; s.end = !!o.end; s.hints = ['walk', 'phones'].filter((h) => Array.isArray(o.hints) && o.hints.includes(h));
  s.set.music = num(set.music, 0.8); s.set.sfx = num(set.sfx, 0.8); s.set.calm = set.calm === true; return s;
}
export function load() { try { return readSave(localStorage.getItem(KEY)) || fresh(); } catch { return fresh(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }
/** Есть ли что продолжать. */
export const begun = (s) => !!s.st.room.awake;
