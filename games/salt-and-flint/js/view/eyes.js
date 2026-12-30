// Глаза игрока: что из матча можно показать. Своё и союзное видно всегда, чужое только на виду, остальное по памяти команды.
import { wasSeen } from '../sim/vision.js';

/** Что игрок знает о клетке: не видел, видел раньше, видит сейчас. */
export const SIGHT = { never: 0, once: 1, now: 2 };

/**
 * @param {object} match - Матч из createMatch.
 * @param {number} me - Сторона игрока.
 */
export function createEyes(match, me) {
  const { grid, state } = match, n = grid.n, levels = new Uint8Array(n * n), roads = new Uint8Array(n * n), friend = (side) => !match.foe(me, side); let tick = -1, size = -1;
  const inside = (x, y) => x >= 0 && y >= 0 && x < n && y < n, cellAt = (x, y) => Math.floor(y) * n + Math.floor(x);

  const eyes = {
    me, friend, n,
    /** Уровень каждой клетки из SIGHT. Меняется на месте. */
    levels,
    /** Готовые дороги, о которых игрок знает: 1 на клетку. */
    roads,
    /** Постройки, которые можно рисовать: настоящие или такие, какими их запомнили (у запомненных есть old: true). */
    buildings: [],
    /** Растёт, когда поменялся обзор; roadStamp — когда поменялись известные дороги. */
    stamp: 0, roadStamp: 0,
    /** Видна ли точка карты прямо сейчас. */
    sees: (x, y) => inside(x, y) && levels[cellAt(x, y)] === SIGHT.now,
    /** Видна ли точка своей стороны или место на виду: так отбираются звуки и искры. */
    shows: (u) => friend(u.side) || eyes.sees(u.x, u.y),
    /** Зовётся перед каждым кадром; работает, только если матч шагнул или изменилось число построек. */
    refresh() {
      if (tick === state.tick && size === state.buildings.length) return; tick = state.tick; size = state.buildings.length;
      const { now, memory } = match.view(me); let changed = false;
      for (let c = 0; c < n * n; c++) { const level = now[c] ? SIGHT.now : wasSeen(memory, c) ? SIGHT.once : SIGHT.never; if (levels[c] !== level) { levels[c] = level; changed = true; } }
      if (changed || !eyes.stamp) eyes.stamp++;
      const known = new Set(memory.known.map((b) => b.id)), alive = state.buildings.filter((b) => friend(b.side) || (known.has(b.id) && match.world.seesBuilding(me, b))), live = new Set(alive.map((b) => b.id));
      eyes.buildings = [...alive, ...memory.known.filter((b) => !live.has(b.id)).map((b) => ({ ...b, old: true }))];
      const next = new Uint8Array(n * n); for (const b of eyes.buildings) if (b.kind === 'road' && b.done) next[b.y * n + b.x] = 1;
      if (next.some((v, c) => v !== roads[c])) { roads.set(next); eyes.roadStamp++; }
    },
  };
  eyes.refresh(); return eyes;
}
