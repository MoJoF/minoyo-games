// Обзор: что команда видит сейчас, что видела раньше и какие чужие постройки помнит.
import { BUILDINGS, UNITS } from '../data/rules.js';
import { highBonus } from './battle.js';
import { footprint } from './grid.js';

/** Пустая память команды: карта хранится битами, по 32 клетки в числе. */
export const freshMemory = (n) => ({ seen: new Array(Math.ceil((n * n) / 32)).fill(0), known: [] });
/** Была ли клетка когда-нибудь видна. */
export const wasSeen = (memory, cell) => (memory.seen[cell >> 5] >>> (cell & 31) & 1) === 1;

/**
 * Закрашивает круг обзора.
 * @param {Uint8Array} now - Видимые клетки, меняются на месте.
 * @param {number} n - Сторона карты.
 * @param {number} x - Середина x.
 * @param {number} y - Середина y.
 * @param {number} r - Радиус в клетках.
 */
export function light(now, n, x, y, r) {
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let j = Math.max(-r, -cy); j <= r && cy + j < n; j++) { const wide = Math.floor(Math.sqrt(r * r - j * j + r * 0.8)), from = Math.max(0, cx - wide), to = Math.min(n - 1, cx + wide); if (from <= to) now.fill(1, (cy + j) * n + from, (cy + j) * n + to + 1); }
}

/** Пересчитывает обзор команды. Меняет now и memory. */
export function look(state, grid, friend, now, memory) {
  const { n, high } = grid, up = (x, y) => highBonus(high[Math.floor(y) * n + Math.floor(x)]); now.fill(0);
  for (const u of state.units) if (friend(u.side)) light(now, n, u.x, u.y, UNITS[u.kind].sight + up(u.x, u.y));
  for (const b of state.buildings) { const { sight, size } = BUILDINGS[b.kind]; if (sight && friend(b.side)) light(now, n, b.x + size / 2, b.y + size / 2, b.done ? sight + up(b.x, b.y) : 2); }
  for (let c = 0; c < n * n; c++) if (now[c]) memory.seen[c >> 5] |= 1 << (c & 31);
  remember(state, n, friend, now, memory);
}

/** Чужие постройки запоминаются такими, какими их видели в последний раз. */
function remember(state, n, friend, now, memory) {
  const visible = (b) => footprint(b.x, b.y, BUILDINGS[b.kind].size, n).some((c) => now[c]), kept = memory.known.filter((b) => !visible(b));
  for (const b of state.buildings) if (!friend(b.side) && b.hp > 0 && visible(b)) kept.push({ id: b.id, kind: b.kind, side: b.side, x: b.x, y: b.y, hp: b.hp, done: b.done, work: b.work });
  memory.known = kept.sort((a, b) => a.id - b.id);
}
