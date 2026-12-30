// Украшения: искры, пыль, павшие, метки приказов. На ход матча не влияют, число частиц ограничено.

const LIMIT = 140, FALLEN = 7000;

/**
 * @param {object} bus - Шина событий матча.
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока: чего не видно, то не искрит.
 */
export function createEffects(bus, relief, eyes) {
  let bits = [], fallen = [], marks = [], notes = [];
  const spray = (x, y, colors, count, up = 0.06, life = 420) => { if (!eyes.sees(x, y)) return; const [px, py] = relief.point(x, y); for (let i = 0; i < count && bits.length < LIMIT; i++) bits.push({ x: px + Math.random() * 16 - 8, y: py - 12 - Math.random() * 12, vx: (Math.random() - 0.5) * 0.1, vy: -Math.random() * up * 2, g: 0.00032, color: colors[i % colors.length], left: life * (0.6 + Math.random() * 0.6) }); };
  const off = [
    bus.on('battle:hit', (e) => spray(e.x, e.y, e.building ? ['#d19a4e', '#7a4a32'] : ['#e9dfc2', '#ffc94a'], e.building ? 4 : 3)),
    bus.on('battle:death', (e) => { if (!eyes.shows(e)) return; fallen.push({ ...e, left: FALLEN }); if (fallen.length > 80) fallen.shift(); }),
    bus.on('building:lost', (e) => { if (e.kind !== 'road') spray(e.x + 1, e.y + 1, ['#9a938c', '#6f6a74', '#a8703f', '#4a2f2a'], 26, 0.12, 900); }),
    bus.on('economy:delivered', (e) => { if (e.side === eyes.me && notes.length < 12) notes.push({ ...toPoint(e.x, e.y), icon: e.stock, text: `+${e.amount}`, left: 1100 }); }),
  ];
  function toPoint(x, y) { const [px, py] = relief.point(x, y); return { px, py }; }
  return {
    get fallen() { return fallen; }, get marks() { return marks; }, get notes() { return notes; }, get bits() { return bits; },
    /** Метка приказа на земле: kind — move или attack. */
    mark(x, y, kind) { marks.push({ x, y, kind, left: 600 }); },
    /** Дым и огонь над повреждённым зданием. */
    smoke(px, py, fire, wide = 14) { if (bits.length < LIMIT) bits.push({ x: px + (Math.random() - 0.5) * wide, y: py, vx: 0.012, vy: -0.036, g: 0, size: fire ? 2 : 3, color: fire ? ['#e0602f', '#ffc94a'][Math.random() < 0.5 ? 0 : 1] : ['#6f6a74', '#48507a'][Math.random() < 0.5 ? 0 : 1], left: fire ? 380 : 1100 }); },
    /** ms — сколько прошло у матча, на паузе 0; real — сколько прошло на самом деле: метки приказов тают и на паузе. */
    update(ms, real) {
      for (const b of bits) { b.x += b.vx * ms; b.vy += b.g * ms; b.y += b.vy * ms; b.left -= ms; }
      for (const list of [fallen, notes]) for (const o of list) o.left -= ms; for (const o of marks) o.left -= real;
      bits = bits.filter((o) => o.left > 0); fallen = fallen.filter((o) => o.left > 0); marks = marks.filter((o) => o.left > 0); notes = notes.filter((o) => o.left > 0);
    },
    destroy() { for (const stop of off) stop(); },
  };
}
