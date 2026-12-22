// Простой бот: играет за героинь на заставке и в проверках. Случайности нет — партия повторяема.
import { HEROES } from './heroes.js';

export function botInput(w, h, ults = true) {
  const inp = { mx: 0, mz: 0, aim: null, run: false, block: false, atk: false, dodge: false, skill: false, ult: false };
  let f = null, d = 99, near = 0;
  for (const e of w.ents) {
    if (e.player !== undefined || e.hp <= 0) continue;
    const k = Math.hypot(e.x - h.x, e.z - h.z); if (k < 4) near++;
    if (k < d) { f = e; d = k; }
  }
  const tick = Math.round(w.time * 60) + h.id * 7;
  if (!f) { const a = Math.atan2(-h.x, 1 - h.z), m = Math.hypot(h.x, h.z - 1) > 3 ? 0.6 : 0; inp.mx = Math.sin(a) * m; inp.mz = Math.cos(a) * m; return inp; }
  const dx = (f.x - h.x) / (d || 1), dz = (f.z - h.z) / (d || 1), far = h.kind === 'luna' ? 7 : h.kind === 'aurora' ? 2.4 : 1.6;
  const go = d > far ? 1 : h.kind === 'luna' && d < 4.5 ? -1 : 0;
  inp.mx = dx * go; inp.mz = dz * go; inp.run = d > far + 2 || go < 0; inp.aim = Math.atan2(dx, dz);
  inp.atk = d < (h.kind === 'luna' ? 11 : far + 0.8) && tick % 9 === 0;
  if (f.st === 'wind' && f.t > 0.48 && d < 3 && tick % 4 === 0) { if (h.id % 2) inp.dodge = true; else inp.block = true; }
  if (f.st === 'wind' && f.t > 0.5 && d < 3 && h.id % 2 === 0) inp.block = true;
  inp.skill = d < (HEROES[h.kind].skill === 'iai' ? 4 : 8) && tick % 50 === 0;
  inp.ult = ults && (near >= 2 || (h.kind === 'luna' && d < 9));
  return inp;
}
