// Бот: проходит уровень честно, ногами и теми же действиями, что и человек. Нужен тестам.
import { act, DT, HEROES, createWorld, mapOf, step, target, walk } from '../js/sim.js';
import { cellOf, downhill, field, midOf, solid, straight } from '../js/map.js';
import { heading, turn } from '../js/math.js';
import { LEVELS } from '../js/levels/index.js';

/** careful — умеет ли бот вести себя тихо рядом с существом. */
export function createBot(id, careful = true) {
  let P = null, stuck = 0, last = [0, 0], goal = null, till = 0;
  const plan = (w, m, p) => {
    if (p.lost) { const f = w.pl.find((q) => q !== p && !q.lost && !q.out); return f ? { kind: 'friend', x: f.x, z: f.z } : null; }
    const lost = w.pl.find((q) => q.lost && !q.out); if (lost && w.pl.filter((q) => !q.lost)[0] === p) return { kind: 'friend', x: lost.x, z: lost.z };
    const free = w.it.filter((i) => !i.by && !i.on); if (free.length) { let b = null, v = 1e9; const F = field(m, w.dr, p.x, p.z); free.forEach((i, k) => { const d = F[cellOf(m, i.x, i.z)] + ((k + id) % 3) * 40 * (w.pl.length - 1); if (d < v) { v = d; b = i; } }); return { kind: 'item', id: b.id, x: b.x, z: b.z }; }
    if (!w.task.power && (w.it.some((i) => i.by === p.id) || w.task.in >= 3)) { const s = m.spots.panel; return { kind: 'panel', id: 0, x: s.x, z: s.z, go: s.out }; }
    const s = w.task.power ? m.spots.exit : m.spots.panel; return { kind: w.task.power ? 'exit' : 'friend', id: 0, x: s.x, z: s.z, go: s.out };
  };
  return (w, m, p) => {
    const c = { mx: 0, mz: 0, a: p.a, pi: 0, run: 0, low: 0, li: 0 }; if (p.out || w.done || w.over) return c;
    const near = w.en.map((e) => [Math.hypot(e.x - p.x, e.z - p.z), e]).sort((a, b) => a[0] - b[0])[0];
    if (careful && near && near[0] < 3.4 && near[1].st !== 'near') return c;                          // замерли
    if (careful && near && (near[0] < 8 || (near[1].st === 'go' && near[0] < 14))) c.low = 1;           // крадёмся
    if (w.t > till || w.t < till - 1) { goal = plan(w, m, p); till = w.t + 0.4; } const g = goal; if (!g) return c; const [gx, gz] = g.go || [g.x, g.z], key = cellOf(m, gx, gz);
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
/** Играет уровень до выхода. Возвращает, сколько минут ушло и сколько раз поймали; after(w, m) — проверка на каждом шаге. */
export function play(lv, seed, n = 1, { limit = 30, careful = true, after } = {}) {
  let tries = 0, w = createWorld(lv, seed, HEROES.slice(0, n).map((hero, i) => ({ id: i + 1, hero }))), time = 0, got = 0; const m = mapOf(lv, seed), bots = [1, 2, 3].map((i) => createBot(i, careful));
  while (time < limit * 60) {
    for (const p of w.pl) walk(w, m, p, bots[p.id - 1](w, m, p)); step(w, m); if (after) after(w, m); w.ev.length = 0; time += DT;
    if (w.done > 0.5) return { ok: true, min: time / 60, tries, got: got + w.got, w }; if (w.over > 0.5) { got += w.got; w = createWorld(lv, seed, w.pl.map((p) => ({ id: p.id, hero: p.hero })), ++tries); }
  }
  return { ok: false, min: time / 60, tries, got, w };
}
