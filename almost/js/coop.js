// Игра по сети. Мир считает хозяин комнаты, гости получают его снимок 15 раз в секунду. Каждый сам ходит за себя и присылает,
// где стоит: свои шаги не ждут сети. Перенесли игрока (поймали, начали заново) — растёт tp, и старые места уже не принимаются.
import { act, HEROES, join, leave } from './sim.js';
import { floorAt } from './map.js';
import { clamp } from './math.js';

export const SEATS = 3, SNAP = 4, TELL = 3;   // снимок раз в 4 шага, гость пишет раз в 3 шага
const MINE = ['x', 'y', 'z', 'vy', 'a', 'pi', 'mv', 'run', 'low', 'li', 'st', 'tired', 'vx', 'vz'];   // это о себе гость знает лучше хозяина
const short = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);
/** Мир для гостей: короткие числа, без того, что им не нужно. ev — что случилось с прошлого снимка. */
export const pack = (w, ev) => ({ k: 's', e: ev, w: JSON.parse(JSON.stringify({ ...w, ev: undefined, noise: undefined }, short)) });
/** Гость принимает снимок. Возвращает мир: прежний объект с новыми значениями. */
export function unpack(old, s, me) {
  const n = { ...s.w, ev: [], noise: [] }; if (!old || old.lv !== n.lv || old.seed !== n.seed || old.tries !== n.tries) return n;
  const p = n.pl.find((q) => q.id === me), o = old.pl.find((q) => q.id === me); if (p && o && p.tp === o.tp) for (const k of MINE) if (o[k] !== undefined) p[k] = o[k];
  n.dr.forEach((d, i) => { if (old.dr[i]) d.k = old.dr[i].k; }); return Object.assign(old, n);   // двери у гостя открываются сами, плавно
}
/** Что гость рассказывает о себе. */
export const tell = (p) => ({ k: 'p', tp: p.tp, x: short('', p.x), z: short('', p.z), a: short('', p.a), pi: short('', p.pi), mv: short('', p.mv), f: p.run | p.low << 1 | p.li << 2 });
const ok = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : null);
/** Хозяин слушает гостя. */
export function hear(w, m, id, d) {
  const p = w.pl.find((q) => q.id === id); if (!p || !d) return;
  if (d.k === 'p') { if (d.tp !== p.tp || p.out) return; const x = ok(d.x, 0, m.w / 2), z = ok(d.z, 0, m.h / 2), a = ok(d.a, -1e6, 1e6), v = ok(d.mv, 0, 6); if (x === null || z === null || a === null || v === null) return; p.x = x; p.z = z; p.y = floorAt(m, x, z); p.a = a; p.pi = ok(d.pi, -1.5, 1.5) || 0; p.mv = v; p.run = d.f & 1; p.low = d.f >> 1 & 1; p.li = d.f >> 2 & 1; }
  else if (d.k === 'use' && d.t && typeof d.t.kind === 'string') act(w, m, id, 'use', { kind: d.t.kind, id: d.t.id }); else if (d.k === 'call') act(w, m, id, 'call');
}
/** Раздаёт героев: у каждого свой, занятый не взять. old — { id: герой }, players — кто в комнате, wish — { id: чего хочет }. */
export function cast(old, players, wish = {}) {
  const r = {}; for (const p of players) if (HEROES.includes(old[p.id])) r[p.id] = old[p.id];
  for (const p of players) { const h = wish[p.id]; if (HEROES.includes(h) && !Object.entries(r).some(([i, q]) => q === h && +i !== p.id)) r[p.id] = h; if (!r[p.id]) r[p.id] = HEROES.find((q) => !Object.values(r).includes(q)) || HEROES[0]; } return r;
}
/** Сверяет мир со списком комнаты: кто пришёл, кто ушёл, у кого пропала связь. Возвращает, что изменилось. */
export function roll(w, players, heroes) {
  const news = []; for (const p of w.pl.slice()) if (!players.some((q) => q.id === p.id)) { leave(w, p.id); news.push(['left', p.hero]); }
  for (const q of players) { let p = w.pl.find((x) => x.id === q.id); if (!p) { p = join(w, q.id, heroes[q.id]); news.push(['came', p.hero]); } if (!!p.away !== !!q.away) { p.away = q.away ? 1 : 0; if (q.away) { p.mv = p.run = 0; news.push(['away', p.hero]); } } } return news;
}
