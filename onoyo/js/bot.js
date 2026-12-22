// Простой бот: играет за героинь на заставке и в проверках. Случайности нет — партия повторяема.
import { HEROES } from './heroes.js';
import { FOES, ACTS } from './foes.js';

export function botInput(w, h, ults = true) {
  const inp = { mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false, next: w.phase === 'story', skip: false, pick: h.offer ? 1 + (w.depth + h.player) % h.offer.length : 0 };
  let f = null, d = 99, near = 0;
  for (const e of w.ents) {
    if (e.player !== undefined || e.hp <= 0) continue;
    const k = Math.hypot(e.x - h.x, e.z - h.z); if (k < 4) near++;
    if (k < d) { f = e; d = k; }
  }
  const tick = Math.round(w.time * 60) + h.id * 7;
  if (!f) { const a = Math.atan2(-h.x, 1 - h.z), m = Math.hypot(h.x, h.z - 1) > 3 ? 0.6 : 0; inp.mx = Math.sin(a) * m; inp.mz = Math.cos(a) * m; return inp; }
  const dx = (f.x - h.x) / (d || 1), dz = (f.z - h.z) / (d || 1), far = (h.kind === 'luna' ? 7 : h.kind === 'aurora' ? 2.4 : 1.6) + f.r - 0.42;
  const go = d > far ? 1 : h.kind === 'luna' && d < 4.5 ? -1 : 0;
  inp.mx = dx * go; inp.mz = dz * go; inp.run = d > far + 2 || go < 0; inp.aim = Math.atan2(dx, dz);
  inp.atk = d < (h.kind === 'luna' ? 11 : far + 0.8) && tick % 9 === 0;
  const boss = FOES[f.kind].boss, W = FOES[f.kind].wind;
  if (f.st === 'guard') { inp.atk = false; inp.block = true; }   // закрылся — ждём ответного удара
  const D = (FOES[f.kind].reach || 2.15) + 0.9;
  if (f.st === 'wind' && f.t > W - 0.14 && d < D && tick % 4 === 0) { if (h.id % 2) inp.dodge = true; else inp.block = true; }
  if (f.st === 'wind' && f.t > W - 0.12 && d < D && h.id % 2 === 0) inp.block = true;
  if (boss && f.st === 'act' && d < 4.5 && ACTS[f.act].melee && f.t > ACTS[f.act].at - 0.1 && f.t < ACTS[f.act].dur - 0.4) { inp.block = true; inp.atk = false; }
  // стрелы и огонь — уворот в сторону, из опасного круга — бегом
  for (const s of w.shots) if (s.foe) { const x = h.x - s.x, z = h.z - s.z, along = (x * s.vx + z * s.vz) / Math.hypot(s.vx, s.vz), side = Math.abs(x * Math.cos(s.f) - z * Math.sin(s.f)); if (along > 0 && along < 2.4 && side < 0.8 && (tick + s.id) % 3 === 0) { inp.dodge = true; inp.mx = Math.cos(s.f); inp.mz = -Math.sin(s.f); } }
  for (const q of w.zones) {
    const x = h.x - q.x, z = h.z - q.z, r = Math.hypot(x, z) || 0.01;
    if (q.k === 'ring') { if (r > q.r && r - q.r < q.v * 0.1) inp.dodge = true; }
    else if (q.k === 'band') { if (r > q.r0 - 0.6 && r < q.r + 0.6) { const s = r < (q.r0 + q.r) / 2 ? -1 : 1; inp.mx = s * x / r; inp.mz = s * z / r; inp.run = true; inp.atk = false; if (q.at - q.t < 0.12) inp.dodge = true; } }
    else if (q.k === 'blast') { if (r < q.r + 0.6) { inp.mx = x / r; inp.mz = z / r; inp.run = true; inp.atk = false; if (q.at - q.t < 0.12) inp.dodge = true; } }
    else if (Math.abs(x * Math.cos(q.f) - z * Math.sin(q.f)) < q.w + 0.6 && q.at - q.t < 0.18) { inp.mx = Math.cos(q.f); inp.mz = -Math.sin(q.f); inp.dodge = true; }
  }
  inp.skill = d < (HEROES[h.kind].skill === 'iai' ? 4 : 8) && tick % 50 === 0;
  inp.ult = ults && (near >= 2 || boss || (h.kind === 'luna' && d < 9));
  return inp;
}
