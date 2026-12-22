// Что под ногами в точке (x, z): от этого зависит звук шага. Названия земель — из STEP в synth.js. Браузер не нужен.
import { LAND, REACH } from './places.js';

// По номеру земли места (ground): [тропа, остальное]
const GROUND = { 3: ['dirt', 'grass'], 4: ['dirt', 'grass'], 5: ['dirt', 'grass'], 6: ['dirt', 'mud'], 7: ['gravel', 'grass'], 8: ['dirt', 'grass'], 9: ['stone', 'grass'], 10: ['dirt', 'sand'], 11: ['snow', 'snow'], 12: ['snow', 'snow'], 13: ['stone', 'stone'], 14: ['stone', 'stone'], 15: ['stone', 'stone'], 16: ['gravel', 'grass'], 17: ['gravel', 'grass'], 18: ['dirt', 'grass'], 19: ['gravel', 'gravel'], 20: ['dirt', 'grass'], 21: ['stone', 'stone'], 22: ['dirt', 'grass'], 23: ['sand', 'sand'], 28: ['snow', 'snow'], 29: ['snow', 'snow'], 30: ['snow', 'snow'], 31: ['snow', 'snow'], 24: ['stone', 'stone'], 25: ['dirt', 'grass'], 26: ['gravel', 'grass'], 27: ['dirt', 'grass'] };
const decks = new WeakMap();
/** Деревянные настилы места: мосты, пирсы, полы — [x0, z0, x1, z1]. */
function decksOf(room) {
  let list = decks.get(room); if (list) return list; const box = (x, z, w, d) => [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; list = [];
  for (const [k, x, z, a, b, c] of room.props) if (k === 'bridge' || k === 'arch') list.push(c ? box(x, z, a, b) : box(x, z, b, a)); else if (k === 'pier' || k === 'boards') list.push(box(x, z, a, b)); else if (k === 'pavilion') list.push(box(x, z, a + 1, a + 1)); else if (k === 'home') list.push([...box(x, z, a, b), ['house', 'villa'].includes(c.skin) ? 'mat' : 'wood']);
  decks.set(room, list); return list;
}
/** Расстояние до края слоя k (0 — тропа, 2 — поле): больше нуля — внутри. */
function layer(L, x, z, k) {
  const at = (v) => Math.max(0, Math.min(LAND - 1, Math.floor((v / L.span + 1) / 2 * LAND))); return (L.map[(at(z) * LAND + at(x)) * 4 + k] / 255 * 2 - 1) * REACH;
}
export function underfoot(room, x, z) {
  if (!room.land) {   // двор, роща и замок свободного боя
    if (room.theme === 'castle') return Math.abs(x) < 1.75 ? 'mat' : 'wood';
    if (room.theme === 'grove') return Math.abs(x + Math.sin(z * 0.45) * 1.6) < 1.7 ? 'dirt' : 'grass';
    return Math.abs(x) < 1.95 || (Math.abs(z) < 1.45 && Math.abs(x) < 8) ? 'stone' : 'gravel';
  }
  const deck = decksOf(room).find(([a, b, c, d]) => x > a && x < c && z > b && z < d); if (deck) return deck[4] || 'wood';
  if (room.land.deep(x, z) > -0.1) return 'water'; const n = room.P.ground, [path, rest] = GROUND[n];
  if (layer(room.land, x, z, 0) > 0) return path; if (n === 16 && layer(room.land, x, z, 2) > 0) return 'mat';
  return rest;
}
