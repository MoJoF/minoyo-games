// Бот: проходит уровень честно, ногами и теми же действиями, что и человек. Нужен тестам.
import { act, DT, HEROES, createWorld, mapOf, step, target, walk } from '../js/sim.js';
import { cellOf, downhill, field, midOf, solid, straight } from '../js/map.js';
import { heading, turn } from '../js/math.js';
import { LEVELS } from '../js/levels/index.js';

export function createBot(id) {
  let P = null, stuck = 0, last = [0, 0], goal = null, till = 0;
  const plan = (w, m, p) => {
    const N = LEVELS[w.lv].next; if (N) { const L = N(w, m, p); if (L.length < 2) return L[0]; const F = field(m, w.dr, p.x, p.z); let b = null, v = 1e9; L.forEach((q, k) => { const d = F[cellOf(m, ...(q.go || [q.x, q.z]))] + ((k + id) % 3) * 60 * (w.pl.length - 1); if (d < v) { v = d; b = q; } }); return b; }
    const free = w.it.filter((i) => !i.by && !i.on); if (free.length) { let b = null, v = 1e9; const F = field(m, w.dr, p.x, p.z); free.forEach((i, k) => { const d = F[cellOf(m, i.x, i.z)] + ((k + id) % 3) * 40 * (w.pl.length - 1); if (d < v) { v = d; b = i; } }); return { kind: 'item', id: b.id, x: b.x, z: b.z }; }
    if (!w.task.power && (w.it.some((i) => i.by === p.id) || w.task.in >= 3)) { const s = m.spots.panel; return { kind: 'panel', id: 0, x: s.x, z: s.z, go: s.out }; }
    const s = w.task.power ? m.spots.exit : m.spots.panel; return { kind: w.task.power ? 'exit' : 'friend', id: 0, x: s.x, z: s.z, go: s.out };
  };
  return (w, m, p) => {
    const c = { mx: 0, mz: 0, a: p.a, pi: 0, run: 0, low: 0, li: 0 }; if (w.done) return c;
    if (w.t > till || w.t < till - 2) { goal = plan(w, m, p); till = w.t + (m.w > 200 ? 1.5 : 0.4); } const g = goal; if (!g) return c; const [gx, gz] = g.go || [g.x, g.z], key = cellOf(m, gx, gz);
    if (Math.hypot(g.x - p.x, g.z - p.z) < 1.4) { c.a = heading(g.x - p.x, g.z - p.z); p.a = c.a; if (g.kind !== 'friend') { const t = target(w, m, p); if (t && t.kind === g.kind && Math.floor(w.t / DT) % 20 === 0) act(w, m, p.id, 'use', t); if (t && t.kind === g.kind) return c; } else if (Math.hypot(g.x - p.x, g.z - p.z) < 1) return c; }
    if (!P || P.key !== key || w.t - P.at > (m.w > 200 ? 40 : 3)) P = { key, F: field(m, w.dr, gx, gz), at: w.t };
    let q = cellOf(m, p.x, p.z), to = [gx, gz];
    if (!straight(m, w.dr, p.x, p.z, gx, gz)) for (let k = 0; k < 8; k++) {
      const n = downhill(m, P.F, q); if (n === q) break;
      if (m.doorAt[n] && solid(m, w.dr, n)) { const i = m.doorAt[n] - 1, d = m.doors[i]; if (Math.hypot(d.x - p.x, d.z - p.z) < 1.3 && !w.dr[i].o) { p.a = heading(d.x - p.x, d.z - p.z); act(w, m, p.id, 'use', { kind: 'door', id: i }); } if (Math.hypot(d.x - p.x, d.z - p.z) < 0.8) { c.a = p.a; return c; } to = [d.x, d.z]; break; }
      const [a, b] = midOf(m, n); if (k && !straight(m, w.dr, p.x, p.z, a, b)) break; to = [a, b]; q = n;
    }
    c.a = heading(to[0] - p.x, to[1] - p.z); c.mz = 1;
    if (Math.floor(w.t) % 2 === 0) { if (Math.hypot(p.x - last[0], p.z - last[1]) < 0.02) stuck++; else stuck = 0; last = [p.x, p.z]; } if (stuck > 40) { c.a += 1.7; if (stuck > 70) stuck = 0; }
    return c;
  };
}
/** Играет уровень до выхода. Возвращает, сколько минут ушло; after(w, m) — проверка на каждом шаге. */
export function play(lv, seed, n = 1, { limit = 30, after } = {}) {
  const w = createWorld(lv, seed, HEROES.slice(0, n).map((hero, i) => ({ id: i + 1, hero }))), m = mapOf(lv, seed), bots = [1, 2, 3].map((i) => createBot(i)); let time = 0;
  while (time < limit * 60) { for (const p of w.pl) walk(w, m, p, bots[p.id - 1](w, m, p)); step(w, m); if (after) after(w, m); w.ev.length = 0; time += DT; if (w.done > 0.5) return { ok: true, min: time / 60, w }; }
  return { ok: false, min: time / 60, w };
}
