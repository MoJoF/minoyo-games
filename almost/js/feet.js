// Как звучит шаг: у каждой поверхности свой звук. Чего в списке нет — ковёр: мягкий шаг из жёлтых комнат.
import { LAYER as L } from './textures.js';
const KINDS = {
  tap: [L.tile, L.marble, L.white, L.blue, L.lino], stone: [L.concrete, L.asphalt, L.slab, L.brick, L.brink, L.plaster, L.felt], wood: [L.boards, L.oldwood, L.edge, L.shingle], iron: [L.metal, L.paintA, L.paintB, L.leaf, L.train, L.shutter, L.locker],
  grass: [L.turf], soil: [L.soil], sand: [L.sand], gravel: [L.gravel], splash: [L.water], snow: [L.snow], puff: [L.fluff],
};
const OF = Object.fromEntries(Object.entries(KINDS).flatMap(([k, list]) => list.map((l) => [l, k])));
export const SOFT = ['step', 'run'];
/** Громкость шага. Звонкие и шуршащие полы тише: при той же силе ухо слышит их громче ковра. */
const HUSH = { tap: 0.68, wood: 0.72, gravel: 0.72, splash: 0.72, grass: 0.8, soil: 0.85, iron: 0.85, sand: 0.88, snow: 0.88, stone: 1, puff: 1.1 };
export const loud = (kind) => 0.42 * (HUSH[kind] || 1);
/** floor — вид пола, grow — что растёт в этой клетке (plants.js), run — бегом ли. Возвращает имя звука из synth.js. */
export function footstep(floor, grow = 0, run = 0) { if (grow) return grow === 4 ? 'puff' : 'grass'; return OF[floor] || (run ? 'run' : 'step'); }
