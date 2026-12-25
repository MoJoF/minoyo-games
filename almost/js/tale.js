// Истории героев: где в месте ждёт глава и в каком порядке идут её строки. Экрана здесь нет, поэтому всё проверяется тестами.
// Место главы выводится из зерна уровня и героя: у каждого своё, и по сети о нём ничего не говорят.
import { blocked, cellOf, CELL, downhill, field, floorAt, midOf, ray, straight, towards } from './map.js';
import { heading, makeRng } from './math.js';
import { LEVELS } from './levels/index.js';

export const KIND = { aurora: 'camera', richard: 'dial', rachel: 'stool' }, NEAR = 1.7, FINALE = 'nobody', BEFORE = 'district';
/** Главы по порядку мест. */
export const CHAPTERS = LEVELS.map((L) => L.id);
/** Открыта ли глава: последняя ждёт, пока прочтут предпоследнюю. read — что уже прочитано этим героем. */
export const waits = (id, read) => id !== FINALE || read.includes(BEFORE);

/** Все точки, где у места свои дела: к ним главу не ставим, чтобы кнопка не путалась. */
function busy(w, m) {
  const P = [...w.it.map((i) => [i.x, i.z]), ...m.doors.map((d) => [d.x, d.z])], add = (v) => { if (!v || typeof v !== 'object' || v.length > 400) return; if (Array.isArray(v) && typeof v[0] === 'number') { if (v.length < 4) P.push(v); return; } if (typeof v.x === 'number') { P.push([v.x, v.z]); return; } for (const q of Object.values(v)) add(q); };
  for (const [k, v] of Object.entries(m.spots)) if (!['mids', 'way', 'start', 'crowd', 'queue'].includes(k)) add(v); return P;
}
/** Куда игрок пойдёт в любом случае: вещи, дела, выход. */
function errands(w, m) { const s = m.spots, L = [...w.it, ...(s.marks || []), s.panel, s.exit].filter(Boolean).map((q) => (q.out ? q.out : [q.x, q.z])); return L.length > 6 ? L.filter((_, i) => i % Math.ceil(L.length / 6) === 0) : L; }
const thick = (m, c) => { for (const k of [0, 1, -1, m.w, -m.w]) { const g = m.grow[c + k]; if (g && g !== 2) return true; } return false; };

/**
 * Где стоит глава: { x, z, a — куда вещь повёрнута лицом, stage: где стоит Лев и куда смотрит камера, trail: вертушки }.
 * Недалеко от дороги, по которой всё равно идти, но не вплотную к делам места.
 */
export function placeTale(w, m, lv, hero) {
  const rnd = makeRng((w.seed ^ (lv * 7919) ^ (hero.length * 104729 + hero.charCodeAt(1) * 31)) >>> 0), [sx, sz] = m.spots.start, S = field(m, null, sx, sz), near = busy(w, m), goals = errands(w, m).map(([x, z]) => { const F = field(m, null, x, z), c = cellOf(m, sx, sz); return { F, d: F[c] }; }).filter((q) => q.d < 60000);
  const far = Math.max(150, ...goals.map((q) => q.d)), want = Math.min(400, Math.max(130, far * 0.36)) * { aurora: 1, richard: 1.25, rachel: 0.8 }[hero], n = m.w * m.h; let best = null, v = 1e9;
  for (const [gap, wide, tries] of [[3, 1, 5000], [2.2, 1, 5000], [1.6, 0, 9000]]) {
    for (let k = 0; k < tries; k++) {
      const c = Math.floor(rnd() * n), s = S[c]; if (s < 90 || s > 60000 || m.wall[c] || m.stuff[c] || m.doorAt[c] || m.rise[c] || thick(m, c)) continue; let d = 1e9; for (const g of goals) d = Math.min(d, s + g.F[c] - g.d); const q = Math.abs(d / 10 - 3) + Math.abs(s - want) * 0.03 + rnd() * 5; if (q >= v) continue;
      const [x, z] = midOf(m, c); if (blocked(m, null, x, z, 0.42) || near.some((p) => Math.hypot(p[0] - x, p[1] - z) < gap) || m.props.some((p) => Math.hypot(p.x - x, p.z - z) < 1.1)) continue;
      const stage = hero === 'aurora' || wide ? scene(m, x, z, wide ? 2.7 : 1.9) : null; if (hero === 'aurora' && stage?.tall && q + stage.tall * 14 >= v) continue; if (hero === 'aurora' ? !stage : wide && !straight(m, null, x, z, x + (rnd() - 0.5), z + (rnd() - 0.5), 0.3)) continue; best = { x, z, s, stage }; v = q + (hero === 'aurora' ? stage.tall * 14 : 0);
    }
    if (best) break;
  }
  if (!best) return null; const F = field(m, null, best.x, best.z), to = towards(m, S, best.x, best.z) || [sx, sz]; return { hero, kind: KIND[hero], x: best.x, z: best.z, a: best.stage && hero === 'aurora' ? best.stage.a : heading(to[0] - best.x, to[1] - best.z), far: best.s / 10, stage: best.stage, trail: hero === 'rachel' ? trail(m, S, F, cellOf(m, sx, sz), best) : [] };
}
/** Свободное место перед камерой: брат стоит в d метрах, и за спиной у него как можно дальше видно. side — куда ему уйти из кадра. */
function scene(m, x, z, d) {
  let best = null, v = 0; for (let k = 0; k < 16; k++) { const a = k / 8 * Math.PI, dx = Math.sin(a), dz = -Math.cos(a), px = x + dx * d, pz = z + dz * d; if (!straight(m, null, x, z, px, pz, 0.34) || !straight(m, null, px, pz, x, z, 0.34) || Math.abs(floorAt(m, px, pz) - floorAt(m, x, z)) > 0.35) continue; const deep = Math.min(40, ray(m, null, x, z, dx, dz, 40)), tall = [0.6, 1.2, 1.8, 2.4, 3, 3.8].filter((l) => { const c = cellOf(m, x + dx * l, z + dz * l); return c >= 0 && (m.grow[c] === 1 || m.grow[c] === 3); }).length, room = [1, -1].map((s) => side(m, px, pz, a, s)); const q = 60 + Math.min(deep, 16) + deep * 0.3 + Math.max(...room) * 1.5 - tall * 9; if (q > v) { v = q; best = { a, x: px, z: pz, side: room[0] >= room[1] ? 1 : -1, room: Math.max(...room), deep, tall }; } } return best;
}
/** Сколько свободного места сбоку: шагами по полметра, не больше трёх метров. */
function side(m, x, z, a, s) { let r = 0; for (let q = 0.5; q <= 3; q += 0.5) { if (!straight(m, null, x, z, x + Math.cos(a) * s * q, z + Math.sin(a) * s * q, 0.28)) break; r = q; } return r; }
/** Вертушки вдоль пути от начала до рисунка: по одной через несколько шагов, сбоку от дороги. */
function trail(m, S, F, from, goal) {
  const P = []; let c = from; for (let k = 0; k < 4000 && F[c] > 0; k++) { P.push(c); const n = downhill(m, F, c); if (n === c) break; c = n; }
  const len = P.length * CELL, step = Math.max(4.5, len / 11), T = []; let next = 4, walked = 0; for (let i = 1; i < P.length; i++) { const [x0, z0] = midOf(m, P[i - 1]), [x, z] = midOf(m, P[i]); walked += Math.hypot(x - x0, z - z0); if (walked < next || Math.hypot(x - goal.x, z - goal.z) < 1.6) continue; const a = heading(x - x0, z - z0); for (const [s, q] of [[1, 0.75], [-1, 0.75], [1, 0.4], [-1, 0.4], [0, 0]]) { const px = x + Math.cos(a) * s * q, pz = z + Math.sin(a) * s * q, k = cellOf(m, px, pz); if (m.doorAt[k] || blocked(m, null, px, pz, 0.14) || Math.abs(floorAt(m, px, pz) - floorAt(m, x, z)) > 0.2) continue; T.push({ x: px, z: pz, up: thick(m, k) ? 0.45 : 0 }); next = walked + step; break; } } return T;
}

/** Строки главы по порядку: сперва перед обратной стороной, потом она, потом остальное. */
const whole = (T) => [...(T.front || []), ...(T.back ? T.back.text.map((text, i) => ({ flip: i ? '' : T.back.title, text })) : []), ...T.lines];
/**
 * Чтение главы шаг за шагом. said — { место: '21' } прежние ответы Ричарда. next() → что показать:
 * { who, text, cue } — строка, { flip, text } — оборот листа (flip — заголовок, если это его начало), { ask } — ответы на выбор, null — конец.
 */
export function reader(T, said = {}, id = '') {
  const Q = whole(T).slice(), R = { picks: '', done: 0, all: Q.length, now: null };
  R.next = () => {
    if (R.now?.ask) return R.now; const q = Q.shift(); if (!q) return (R.now = null); R.done++;
    if (q.when) { const at = q.when.slice(0, -1), n = q.when.slice(-1), mine = at === id ? R.picks : said[at] || ''; Q.unshift(...(mine[0] === n ? q.then : q.or || [])); return R.next(); }
    return (R.now = q.ask ? { ask: q.ask.map((a) => a.say) } : Array.isArray(q) ? { who: q[0], text: q[1], cue: q[2] || '' } : q.text !== undefined ? q : null, q.ask && (R.asks = q.ask), R.now);
  };
  R.pick = (i) => { const a = R.asks?.[i]; if (!a) return null; R.picks += i + 1; Q.unshift(['richard', a.say.replace(/^[«"]|[»"](?=\.?$)/g, '').replace(/\.$/, '') + (/[.!?…]$/.test(a.say.replace(/[»"]\.?$/, '')) ? '' : '.')], ...a.then); R.asks = null; R.now = null; return R.next(); };
  return R;
}
/** Вся глава разом: для журнала. */
export function retell(T, said = {}, id = '') { const R = reader(T, said, id), old = said[id] || '', L = []; for (let q = R.next(), k = 0; q; ) { if (q.ask) { q = R.pick(Math.max(0, (+old[k++] || 1) - 1)); continue; } L.push(q); q = R.next(); } return L; }
/** Сколько секунд строка висит на экране, если её не торопят. */
export const hold = (text) => 1.5 + text.length * 0.058;
