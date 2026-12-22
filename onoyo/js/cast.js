// Труппа: сетки героинь, дракона и луны. Лепятся в фоновом потоке, чтобы заставка не дёргалась.
import { heroParts, dragonParts, paintFace } from './sculpt.js';
import { HERO_IDS } from './heroes.js';

export function createCast(R) {
  const near = {}, far = {}, face = {}, extra = {};
  const put = ({ kind, fine, parts }) => { const m = {}; for (const n in parts) m[n] = n === 'atlas' ? R.clothTexture(parts[n]) : R.mesh(parts[n]); if (kind === 'extra') Object.assign(extra, m); else (fine ? near : far)[kind] = m; };
  const jobs = [...HERO_IDS.map((kind) => ({ kind, fine: false })), ...HERO_IDS.map((kind) => ({ kind, fine: true })), { kind: 'extra' }];
  const has = (j) => (j.kind === 'extra' ? extra.moon : (j.fine ? near : far)[j.kind]);
  const here = () => { const j = jobs.find((q) => !has(q)); if (j) { put({ ...j, parts: j.kind === 'extra' ? dragonParts() : heroParts(j.kind, !j.fine) }); setTimeout(here, 30); } };   // запасной путь — в этом же потоке
  try {
    const w = new Worker(new URL('./sculptor.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { put(e.data); if (jobs.every(has)) w.terminate(); }; w.onerror = () => { w.terminate(); here(); };
    for (const j of jobs) w.postMessage(j);
  } catch { here(); }
  return {
    extra, figs: R.figs,
    /** Сетки героини; пока подробных нет — облегчённые, пока нет никаких — null. */
    get: (kind, fine) => (fine && near[kind]) || far[kind] || near[kind] || null,
    face: (kind) => (face[kind] ||= R.faceTexture(paintFace(kind))),
  };
}
