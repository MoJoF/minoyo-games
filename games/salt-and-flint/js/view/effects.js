// Украшения: искры, дым, волны взрывов, павшие, метки приказов. На ход матча не влияют, число частиц ограничено.

const LIMIT = 220, FALLEN = 7000, SPARK = 2;   // SPARK — сторона искры: размер микро-пикселя
const even = (v) => SPARK * Math.round(v / SPARK);

/**
 * @param {object} bus - Шина событий матча.
 * @param {object} relief - Рельеф из createRelief.
 * @param {object} eyes - Глаза игрока: чего не видно, то не искрит.
 */
export function createEffects(bus, relief, eyes) {
  let bits = [], fallen = [], marks = [], notes = [], waves = [];
  const spray = (x, y, colors, count, up = 0.06, life = 420) => { if (!eyes.sees(x, y)) return; const [px, py] = relief.point(x, y); for (let i = 0; i < count && bits.length < LIMIT; i++) bits.push({ x: px + Math.random() * 16 - 8, y: py - 12 - Math.random() * 12, vx: (Math.random() - 0.5) * 0.1, vy: -Math.random() * up * 2, g: 0.00032, color: colors[i % colors.length], left: life * (0.6 + Math.random() * 0.6) }); };
  const off = [
    bus.on('battle:hit', (e) => spray(e.x, e.y, e.building ? ['#ffb52e', '#6a80a8'] : ['#f6fcff', '#ffb52e'], e.building ? 4 : 3)),
    bus.on('battle:deflect', (e) => { if (!eyes.sees(e.x, e.y)) return; const [px, py] = relief.point(e.x, e.y), way = Math.random() < 0.5 ? -1 : 1, up = 0.25 + Math.random() * 0.2; for (let i = 0; i < 6 && bits.length < LIMIT; i++) bits.push({ x: px + way * i * 3, y: py - 26 - i * 3 * up * 3, vx: way * 0.42, vy: -0.42 * up * 3, g: 0, color: i > 3 ? '#f6fcff' : '#b0f8ff', left: 260 }); wave(px, py - 24, 12, '#b0f8ff', 170); spray(e.x, e.y, ['#f6fcff', '#b0f8ff'], 3, 0.09, 260); }),
    bus.on('battle:blast', (e) => boom(e, 62)), bus.on('battle:crash', (e) => boom(e, 40)),
    bus.on('battle:death', (e) => { if (!eyes.shows(e)) return; fallen.push({ ...e, left: FALLEN }); if (fallen.length > 80) fallen.shift(); }),
    bus.on('building:lost', (e) => { if (e.kind !== 'road') spray(e.x + 1, e.y + 1, ['#6a80a8', '#43557f', '#ff7431', '#16cdee'], 26, 0.12, 900); }),
    bus.on('economy:delivered', (e) => { if (e.side === eyes.me && notes.length < 12) notes.push({ ...toPoint(e.x, e.y), icon: e.stock, text: `+${e.amount}`, left: 1100 }); }),
  ];
  /** Волна от взрыва: растёт до far пикселей и гаснет. */
  function wave(px, py, far, color, life) { if (waves.length < 24) waves.push({ px, py, far, color, life, left: life }); }
  function boom(e, far) { if (!eyes.sees(e.x, e.y)) return; const [px, py] = relief.point(e.x, e.y); wave(px, py, far, '#ffb52e', 420); wave(px, py, far * 0.6, '#f6fcff', 260); spray(e.x, e.y, ['#ffeaa0', '#ff7431', '#ff3c9d', '#43557f'], 22, 0.14, 700); }
  function toPoint(x, y) { const [px, py] = relief.point(x, y); return { px, py }; }
  return {
    get fallen() { return fallen; }, get marks() { return marks; }, get notes() { return notes; }, get bits() { return bits; },
    /** Метка приказа на земле: kind — move или attack. */
    mark(x, y, kind) { marks.push({ x, y, kind, left: 600 }); },
    /** Дым и огонь над повреждённым зданием. */
    smoke(px, py, fire, wide = 14) { if (bits.length < LIMIT) bits.push({ x: px + (Math.random() - 0.5) * wide, y: py, vx: 0.012, vy: -0.036, g: 0, size: fire ? 2 : 4, color: fire ? ['#ff7431', '#ffb52e'][Math.random() < 0.5 ? 0 : 1] : ['#57428c', '#43557f'][Math.random() < 0.5 ? 0 : 1], left: fire ? 380 : 1100 }); },
    /** ms — сколько прошло у матча, на паузе 0; real — сколько прошло на самом деле: метки приказов тают и на паузе. */
    update(ms, real) {
      for (const b of bits) { b.x += b.vx * ms; b.vy += b.g * ms; b.y += b.vy * ms; b.left -= ms; }
      for (const list of [fallen, notes, waves]) for (const o of list) o.left -= ms; for (const o of marks) o.left -= real;
      bits = bits.filter((o) => o.left > 0); fallen = fallen.filter((o) => o.left > 0); marks = marks.filter((o) => o.left > 0); notes = notes.filter((o) => o.left > 0); waves = waves.filter((o) => o.left > 0);
    },
    /** Рисует волны точками по эллипсу: гладкая линия выбилась бы из пиксельной картинки. */
    rings(c) {
      for (const o of waves) { const part = 1 - o.left / o.life, r = o.far * (0.25 + 0.75 * part), count = Math.max(10, Math.round(r * 1.7)); c.fillStyle = o.color; c.globalAlpha = part < 0.55 ? 1 : 0.6; for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2; c.fillRect(even(o.px + Math.cos(a) * r), even(o.py + (Math.sin(a) * r) / 2), part < 0.4 ? SPARK * 2 : SPARK, SPARK); } }
      c.globalAlpha = 1;
    },
    destroy() { for (const stop of off) stop(); },
  };
}
