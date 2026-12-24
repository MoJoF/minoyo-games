// Существа. Их нельзя победить, но у каждого своё правило.
import { cellOf, downhill, field, midOf, move, sees, solid, straight } from './map.js';
import { heading, turn } from './math.js';

const paths = new WeakMap();   // куда идёт существо: поле расстояний до цели. В снимок не попадает, при нужде считается заново
/** Шаг к точке по коридорам. Возвращает true, когда пришли. Закрытую дверь открывает: api.door. */
export function goTo(e, w, m, x, z, v, dt, api, r = 0.22) {
  const goal = cellOf(m, x, z); let P = paths.get(e); if (!P || P.goal !== goal) { P = { goal, F: field(m, w.dr, x, z) }; paths.set(e, P); }
  if (Math.hypot(x - e.x, z - e.z) < 0.25) return true;
  let c = cellOf(m, e.x, e.z), tx = x, tz = z; if (c < 0 || P.F[c] === 65535) return true;
  if (!straight(m, w.dr, e.x, e.z, x, z, r - 0.02)) {
    let best = null; for (let k = 0; k < 9; k++) {
      const n = downhill(m, P.F, c); if (n === c) break; const d = m.doorAt[n];
      if (d && solid(m, w.dr, n)) { if (k < 3) { const [dx, dz] = midOf(m, n); face(e, dx - e.x, dz - e.z, dt); e.dw = (e.dw || 0) + dt; if (e.dw > 0.9) { e.dw = 0; api.door(d - 1, 1, null); } if (Math.hypot(dx - e.x, dz - e.z) < 0.75) return false; } break; }
      const [a, b] = midOf(m, n); if (k && !straight(m, w.dr, e.x, e.z, a, b, r - 0.02)) break; best = [a, b]; c = n;
    }
    if (best) [tx, tz] = best;
  } else e.dw = 0;
  const dx = tx - e.x, dz = tz - e.z, l = Math.hypot(dx, dz); if (l > 0.001) { const s = Math.min(l, v * dt); face(e, dx, dz, dt); move(m, w.dr, e, dx / l * s, dz / l * s, r - 0.02); e.v = v; }
  return false;
}
const face = (e, dx, dz, dt) => { e.a += turn(e.a, heading(dx, dz)) * Math.min(1, dt * 6); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Случайное место в кольце вокруг точки. */
function around(m, rng, x, z, lo, hi) { const L = m.spots.mids.filter(([a, b]) => { const d = Math.hypot(a - x, b - z); return d >= lo && d <= hi; }); return L.length ? L[Math.floor(rng() * L.length)] : m.spots.mids[Math.floor(rng() * m.spots.mids.length)]; }

export const ROAM = 1.15, STALK = 2.1, RUSH = 3.75, EAR = 1;   // шаг жильца, шаг на звук, бег на громкий звук (игрок бежит быстрее, но выдыхается); сколько секунд он помнит, кто шумел рядом
/**
 * Жилец. Не видит, но слышит. Идёт туда, где шумели. Подошёл к тому, кто стоит тихо, — прислушается и уйдёт.
 * st: roam бродит, heard прислушался, go идёт на звук, seek ищет на месте, near стоит рядом и слушает.
 */
function tenant(e, w, m, dt, api) {
  e.t += dt; e.v = 0; e.hot = Math.max(0, (e.hot || 0) - dt / 4);
  const live = w.pl.filter((p) => !p.away && !p.out);
  let best = null; for (const n of w.noise) { const d = Math.hypot(n.x - e.x, n.z - e.z), k = 1 - d / n.r; if (k > 0 && (!best || k > best.k)) best = { ...n, k, d }; }
  if (best) {
    const calm = e.st === 'roam'; e.hot = Math.min(1, e.hot + (best.r > 9 ? 0.55 : 0.12)); if (e.st === 'near' && best.d < 1.9 && best.by) return grab(w.pl.find((p) => p.id === best.by));
    const miss = calm ? (1 - best.k) * 1.6 : 0; e.gx = best.x + (api.rng() - 0.5) * miss * 2; e.gz = best.z + (api.rng() - 0.5) * miss * 2; if (cellOf(m, e.gx, e.gz) < 0 || m.wall[cellOf(m, e.gx, e.gz)]) { e.gx = best.x; e.gz = best.z; }
    if (calm) { e.st = 'heard'; e.t = 0; api.event('heard', null, { x: e.x, z: e.z, id: e.id }); } else if (e.st !== 'heard') { e.st = 'go'; e.t = 0; }
  }
  // коснулся: шумел только что — утащит, стоит тихо — остановится и послушает
  for (const p of live) {
    if (dist(p, e) > 0.85 || !sees(m, w.dr, e.x, e.z, p.x, p.z)) continue;
    if (w.t - p.loud < EAR && e.st !== 'near') return grab(p);
    if (e.st !== 'near' && !(w.t < e.skipTill)) { e.st = 'near'; e.t = 0; e.at = p.id; api.event('near', p, { x: e.x, z: e.z, id: e.id }); }
  }
  function grab(p) {
    if (!p || p.out) return; api.caught(p, e); const [x, z] = around(m, api.rng, p.x, p.z, 20, 99); e.x = x; e.z = z; e.st = 'roam'; e.t = 0; e.hot = 0; e.gx = undefined; paths.delete(e);
  }
  if (e.st === 'near') {
    const p = live.find((q) => q.id === e.at); if (p) face(e, p.x - e.x, p.z - e.z, dt * 0.5);
    if (!p || e.t > 3.2 || dist(p, e) > 2.6) { e.st = 'roam'; e.t = 0; e.skipTill = w.t + 9; [e.gx, e.gz] = around(m, api.rng, e.x, e.z, 11, 24); if (p) api.event('leaves', p, { x: e.x, z: e.z, id: e.id }); }   // послушал и ушёл подальше
  } else if (e.st === 'heard') { face(e, e.gx - e.x, e.gz - e.z, dt * 0.5); if (e.t > 0.8) { e.st = 'go'; e.t = 0; } }
  else if (e.st === 'go') { if (goTo(e, w, m, e.gx, e.gz, STALK + (RUSH - STALK) * Math.min(1, e.hot * 1.2), dt, api) || e.t > 25) { e.st = 'seek'; e.t = 0; e.hx = e.x; e.hz = e.z; e.gx = undefined; } }
  else if (e.st === 'seek') {
    if (e.t > 7) { e.st = 'roam'; e.gx = undefined; e.t = 0; }
    else if (e.gx === undefined || goTo(e, w, m, e.gx, e.gz, 1.4, dt, api)) { const a = api.rng() * 6.28, d = 1.5 + api.rng() * 2.5, x = e.hx + Math.sin(a) * d, z = e.hz + Math.cos(a) * d, c = cellOf(m, x, z); if (c >= 0 && !m.wall[c] && !m.doorAt[c]) { e.gx = x; e.gz = z; } }
  } else {   // roam: бродит неподалёку от людей, но не знает, где они
    if (e.gx === undefined || e.t > 40 || goTo(e, w, m, e.gx, e.gz, ROAM, dt, api)) { const p = live.length ? live[Math.floor(api.rng() * live.length)] : e; [e.gx, e.gz] = around(m, api.rng, p.x, p.z, w.t < 30 ? 16 : 7, w.t < 30 ? 40 : 22); e.t = 0; }
  }
}
export const KINDS = { tenant };
