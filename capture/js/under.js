// --- ПОДЗЕМЕЛЬЕ: скала с ходами и залами (второй слой карты, js/layers.js) ---
// Общее для свободного боя (js/arenas.js) и кампании («Наковальня», туннели под фортом — js/missions.js).
// Отдельный модуль без зависимостей: arenas.js и missions.js импортируют друг друга, а этот — оба.

// --- Подземелье (js/layers.js): скала, в ней ходы (tunnels — ширина и путь) и залы (halls — круги) ---
// Стены — клетки скалы, где нет ни одной открытой точки (центр и углы); подряд идущие клетки слиты в полосы.
const UNDER_CELL = 32;

function distanceToPolyline(x, y, path) {
  let best = Infinity;
  for (let index = 1; index < path.length; index += 1) {
    const a = path[index - 1];
    const b = path[index];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}

export function underOpenAt(under, x, y, pad = 0) {
  return under.halls.some((hall) => Math.hypot(x - hall.x, y - hall.y) < hall.r - pad) ||
    under.tunnels.some((tunnel) => distanceToPolyline(x, y, tunnel.path) < tunnel.width / 2 - pad);
}

export function buildUnder(plan, width, height) {
  const under = { halls: plan.halls, tunnels: plan.tunnels, pickups: plan.pickups, bossHall: plan.bossHall, obstacles: [] };
  const columns = Math.ceil(width / UNDER_CELL);
  const rows = Math.ceil(height / UNDER_CELL);
  const corners = [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]];
  const runs = [];
  let open = [];
  for (let row = 0; row < rows; row += 1) {
    let start = -1;
    const line = [];
    for (let col = 0; col <= columns; col += 1) {
      const rock = col < columns && !corners.some(([u, v]) => underOpenAt(under, (col + u) * UNDER_CELL, (row + v) * UNDER_CELL));
      if (rock && start < 0) start = col;
      if (!rock && start >= 0) {
        line.push({ start, end: col });
        start = -1;
      }
    }
    // Полосы, что совпадают с полосой строкой выше, удлиняют её вниз
    const next = [];
    for (const run of line) {
      const above = open.find((item) => item.start === run.start && item.end === run.end);
      if (above) {
        above.rect.h += UNDER_CELL;
        next.push(above);
      } else {
        const rect = { x: run.start * UNDER_CELL, y: row * UNDER_CELL, w: (run.end - run.start) * UNDER_CELL, h: UNDER_CELL, kind: "caveRock" };
        runs.push(rect);
        next.push({ ...run, rect });
      }
    }
    open = next;
  }
  under.obstacles = runs;
  return under;
}
