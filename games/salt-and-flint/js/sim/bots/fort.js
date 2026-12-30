// Крепость: кольцо стен вокруг штаба с воротами посередине сторон и башнями по углам, и починка.
import { BUILDINGS } from '../../data/rules.js';
import { footprint } from '../grid.js';

const BATCH = 4;          // столько клеток стены заложено одновременно, не больше
const SPARE = 30;         // этот запас дерева и камня на стены не тратится

/**
 * Разметка крепости.
 * @param {{ x: number, y: number }} keep - Штаб.
 * @param {{ kind: string, r: number, towers: boolean }} fort - Поле fort командира.
 * @param {number} n - Сторона карты.
 * @returns {{ big: { kind: string, x: number, y: number }[], cells: number[][], reserved: Set<number> }} Ворота и башни, клетки стены и всё занятое разметкой.
 */
export function ringPlan(keep, fort, n) {
  const x0 = keep.x + 2 - fort.r, x1 = keep.x + 1 + fort.r, y0 = keep.y + 2 - fort.r, y1 = keep.y + 1 + fort.r;
  const gates = [{ kind: 'gatey', x: keep.x + 1, y: y1 - 1 }, { kind: 'gatey', x: keep.x + 1, y: y0 }, { kind: 'gatex', x: x0, y: keep.y + 1 }, { kind: 'gatex', x: x1 - 1, y: keep.y + 1 }];
  const towers = fort.towers ? [[x0, y0], [x1 - 1, y0], [x0, y1 - 1], [x1 - 1, y1 - 1]].map(([x, y]) => ({ kind: 'tower', x, y })) : [];
  const big = [...gates, ...towers].filter((o) => o.x >= 0 && o.y >= 0 && o.x + 2 <= n && o.y + 2 <= n), taken = new Set(big.flatMap((o) => footprint(o.x, o.y, 2, n))), cells = [];
  const add = (x, y) => { if (x >= 0 && y >= 0 && x < n && y < n && !taken.has(y * n + x)) cells.push([x, y]); };
  for (let x = x0; x <= x1; x++) { add(x, y0); add(x, y1); }
  for (let y = y0 + 1; y < y1; y++) { add(x0, y); add(x1, y); }
  return { big, cells, reserved: new Set([...taken, ...cells.map(([x, y]) => y * n + x)]) };
}

/**
 * Один ход стройки крепости: сначала ворота, потом башни, потом стена кусками.
 * @param {object} ctx - Ход командира.
 */
export function fortStep(ctx) {
  const { w, side, commander: { fort }, brain, ring, own, command, place } = ctx; if (brain.step < fort.after) return;
  const stock = w.s.sides[side].stock, at = w.grid.at, n = w.grid.n;
  if (own.some((b) => !b.done && (b.kind === 'gatex' || b.kind === 'gatey' || b.kind === 'tower'))) return;
  for (const o of ring.big) {
    const there = w.building(at[o.y * n + o.x]); if (there && there.side === side && there.kind === o.kind) continue;
    if (place(o.kind, o.x, o.y)) continue;                                                    // здесь не встанет: проход остаётся
    if (Object.entries(BUILDINGS[o.kind].cost).every(([k, v]) => stock[k] >= v)) command({ t: 'build', kind: o.kind, cells: [[o.x, o.y]] });
    if (o.kind !== 'tower') return;                                                           // пока нет ворот, стену не тянем
    break;
  }
  const [[what, price]] = Object.entries(BUILDINGS[fort.kind].cost), busy = own.filter((b) => b.kind === fort.kind && !b.done).length;
  const count = Math.min(BATCH - busy, Math.floor((stock[what] - SPARE) / price)); if (count <= 0) return;
  const cells = [];
  for (const [x, y] of ring.cells) { if (at[y * n + x] || place(fort.kind, x, y)) continue; cells.push([x, y]); if (cells.length >= count) break; }
  if (cells.length) command({ t: 'build', kind: fort.kind, cells });
}

/** Чинит самое важное из повреждённого, когда стало тихо. */
export function mendStep(ctx) {
  const { w, side, own, command } = ctx; if (w.s.sides[side].alarm && w.s.tick - w.s.sides[side].alarm < 300) return;
  const share = (b) => b.hp / BUILDINGS[b.kind].hp - (b.kind === 'keep' ? 1 : 0);
  const hurt = own.filter((b) => b.done && !b.mend && b.kind !== 'road' && b.hp < BUILDINGS[b.kind].hp * 0.8).sort((a, b) => share(a) - share(b) || a.id - b.id);
  for (const b of hurt.slice(0, 3)) if (command({ t: 'mend', building: b.id }).ok) return;
}
