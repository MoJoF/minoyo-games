// Автопилот: проходит место так, как прошёл бы человек, — только направлением и двумя кнопками.
import { ground, level } from '../js/levels.js';
import { SLOTS, begin, offer, spot, step } from '../js/sim.js';

const DT = 1 / 60, ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const crewOf = (people, bots = people === 1 ? 2 : 0) => [...Array.from({ length: people }, (_, i) => ({ id: i + 1, look: i })), ...Array.from({ length: bots }, (_, i) => ({ id: -1 - i, look: people + i, bot: 1 }))];
export function pilot(place, people, bots, keep) {
  const s = begin(place, crewOf(people, bots), keep), inp = {}, seen = []; let last = 0; const man = (i) => s.men.find((m) => m.id === i + 1); for (let i = 0; i < people; i++) inp[i + 1] = { x: 0, y: 0, l: 0, n: 0 };
  const g = { s, inp, seen, log: null,
    tick(n = 1) { for (let i = 0; i < n; i++) { step(s, inp, DT); for (const e of s.ev) if (e.n > last) { last = e.n; seen.push(e.k); } g.log?.(s); } },
    press(i) { inp[i + 1].n++; g.tick(2); },
    stop() { for (const q of Object.values(inp)) q.x = q.y = q.l = 0; },
    /** Дойти без рояля. */
    walk(i, x, y, near = 5) { const m = man(i), q = inp[i + 1]; for (let k = 0; k < 900; k++) { const dx = x - m.x, dy = y - m.y, d = Math.hypot(dx, dy); if (d < near) { q.x = q.y = 0; return true; } q.x = dx / d; q.y = dy / d; g.tick(); } q.x = q.y = 0; return false; },
    want(i, k) { const o = offer(s, man(i)); if (o?.k !== k) throw new Error(`${place}: вместо «${k}» предлагают «${o?.k}» в ${man(i).x | 0}, ${man(i).y | 0}`); g.press(i); },
    grab(i, slot) { const m = man(i), p = s.piano; if (slot === 2 || slot === 3) { const e = Math.sin(p.a - Math.PI / 2) > 0.5 || slot === 3 ? 1 : -1; for (const [a, b] of [[-32, e * 29], [30, e * 29]]) { const c = Math.cos(p.a), d = Math.sin(p.a), x = p.x + a * c - b * d, y = p.y + a * d + b * c; for (let k = 0; k < 160 && Math.hypot(x - m.x, y - m.y) > 7; k++) { const q = inp[i + 1], l = Math.hypot(x - m.x, y - m.y); q.x = (x - m.x) / l; q.y = (y - m.y) / l; g.tick(); } } } for (let k = 0; k < 400 && m.slot < 0; k++) { const [x, y] = spot(s.piano, slot), d = Math.hypot(x - m.x, y - m.y); if ((d < 9 || k > 100) && offer(s, m)?.k === 'grab') { g.press(i); break; } inp[i + 1].x = (x - m.x) / d; inp[i + 1].y = (y - m.y) / d; g.tick(); } inp[i + 1].x = inp[i + 1].y = 0; return m.slot; },
    /** Вести рояль: середина в (x, y), конец клавиш смотрит под углом face. Каждый тянет так, чтобы получилось и то и другое. Один — ведёт за конец, остальное делают боты. */
    haul(x, y, face, o = {}) {
      const p = s.piano, L = level(place), max = (o.sec || 60) * 60;
      let fed = 1; for (let k = 0; k < max && !s.end; k++) {
        const loose = o.free ? [] : s.men.filter((m) => !m.bot && m.slot < 0);   // сбило с ног — встаём и берёмся снова; перевернули — поднимаем
        if (loose.length || p.over) { for (const m of s.men) { if (m.bot) continue; const q = inp[m.id]; q.x = q.y = 0; q.l = p.over && m.slot >= 0 ? 1 : 0; if (m.slot >= 0 || m.down > 0) continue; if (offer(s, m)?.k === 'grab') { if (k % 6 === 0) q.n++; continue; } if (m.item >= 0) { q.n++; continue; } const w = SLOTS.map((_, i) => i).filter((i) => !s.men.some((z) => z.slot === i) && (people > 1 || p.over || SLOTS[i][2])).map((i) => spot(p, i)).sort((a, b) => Math.hypot(a[0] - m.x, a[1] - m.y) - Math.hypot(b[0] - m.x, b[1] - m.y))[(k / 240 | 0) % 2] || [p.x, p.y], l = Math.hypot(w[0] - m.x, w[1] - m.y) || 1; q.x = (w[0] - m.x) / l; q.y = (w[1] - m.y) / l; } g.tick(); continue; }
        const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), off = face === null ? 0 : ang(face - (p.a + Math.PI)); if (d < (o.near || 7) && Math.abs(off) < (o.turn || 0.2)) { g.stop(); return true; }
        fed = Math.hypot(p.vx, p.vy) < 3 ? Math.min(6, fed + 0.03) : Math.max(1, fed - 0.1); const v = Math.min(o.v || 22, d * 2) * Math.sqrt(fed), vx = (dx / (d || 1)) * v, vy = (dy / (d || 1)) * v;
        s.men.forEach((m) => { if (m.bot || m.slot < 0) return; const [sx, sy] = spot(p, m.slot), rx = sx - p.x, ry = sy - p.y, w = Math.max(-0.6, Math.min(0.6, off * 1.6)) - p.w * 0.4, slope = Math.hypot(p.pitch || 0, p.roll || 0) > 0.1 ? 1 : 0, solo = people === 1; let ax = (vx - p.vx) * 0.12 + vx * 0.05, ay = (vy - p.vy) * 0.12 + vy * 0.05; if (slope) { ax += (dx / (d || 1)) * 0.6; ay += (dy / (d || 1)) * 0.6; } if (solo) { const c = Math.cos(p.a), e = Math.sin(p.a), al = ax * c + ay * e; ax += al * c * 0.3; ay += al * e * 0.3; } const turnK = (solo ? 0.11 : 0.06) * fed; ax += -ry * w * turnK; ay += rx * w * turnK; let h = Math.max(1, Math.hypot(ax, ay)); if (solo && fed > 2.5 && o.hard) h = Math.hypot(ax, ay) / 0.9 || 1;   // упёрлись — человек давит до отказа
          const q = inp[m.id]; q.x = ax / h; q.y = ay / h; const end = SLOTS[m.slot][2]; q.l = end && L.walls.some((b) => b.low && sx > b.x0 - 24 && sx < b.x1 + 24 && sy > b.y0 - 24 && sy < b.y1 + 24) ? 1 : 0; });
        g.tick();
      }
      g.stop(); return !!s.end;
    } };
  return g;
}
/** Пройти двор. */
export function yard(people, bots, seed) {
  const g = pilot('yard', people, bots, { seed }), up = -Math.PI / 2, ok = [], at = (n, v) => ok.push([n, v]); g.tick(60);
  // сначала дверь и кирпич
  const w = people - 1; at('к кирпичу', [[240, 240], [340, 206], [356, 194]].every(([x, y]) => g.walk(w, x, y, 8))); g.want(w, 'take'); at('к двери', [[372, 160], [345, 80], [318, 56]].every(([x, y]) => g.walk(w, x, y, 8))); g.press(w); g.walk(w, 292, 60, 5); if (g.s.men.find((m) => m.id === w + 1).item >= 0) { g.walk(w, 296, 54, 3); g.press(w); }
  if (g.s.door < 0.5) { g.walk(w, 314, 56, 5); g.want(w, 'door'); } g.tick(40); g.seen.push(`дверь ${g.s.f.propped ? 'подпёрта' : 'закроется'}`); for (const [x, y] of [[345, 80], [372, 160], [340, 214], [240, 236]]) g.walk(w, x, y, 8);
  [0, 1, 2, 3].slice(0, people).forEach((i) => g.grab(i, [1, 2, 0, 3][i])); at('рояль', g.haul(200, 246, 0)); at('поворот', g.haul(236, 210, up / 2)); at('мимо клумбы', g.haul(248, 170, up)); at('выше', g.haul(262, 126, up / 2, { near: 9, turn: 0.35 })); at('к двери', g.haul(312, 112, up, { near: 6, turn: 0.14 })); at('бордюр', g.haul(314, 72, up, { near: 5, turn: 0.1 })); for (let k = 0; k < 5 && !g.s.end; k++) { if (g.haul(314, 10, up, { sec: 14 })) break; g.haul(316, 104, up, { sec: 14, near: 5, turn: 0.08 }); g.haul(315, 74, up, { sec: 8, near: 4, turn: 0.08 }); } at('внутрь', !!g.s.end); return { ...g, ok };
}
/** Пройти подъезд. */
export function stairs(people, bots, seed) {
  const g = pilot('stairs', people, bots, { seed }), up = -Math.PI / 2, ok = [], at = (n, v) => ok.push([n, v]), w = people - 1; g.tick(60); at('к санкам', g.walk(w, 306, 226, 8) && g.walk(w, 324, 214, 5)); g.want(w, 'take'); g.walk(w, 230, 260, 6); g.press(w); g.walk(w, 262, 250, 8);
  [0, 1, 2, 3].slice(0, people).forEach((i) => g.grab(i, [1, 2, 0, 3][i])); at('к лестнице', g.haul(300, 270, up / 2, { near: 9, turn: 0.4 }));
  // уехал вниз — начинаем с того марша, где он остановился
  const climb = (name, ways, done) => { for (let k = 0; k < 6 && !done(); k++) for (const [far, ...way] of ways) if (!far()) g.haul(...way); at(name, done()); }, p = g.s.piano, z = () => ground(level('stairs'), p.x, p.y);
  climb('второй марш', [[() => z() > 45, 341, 226, up, { turn: 0.15, sec: 40 }], [() => z() > 45, 341, 62, up, { sec: 40, near: 8 }], [() => z() > 55, 336, 44, Math.PI, { sec: 40, turn: 0.2 }], [() => p.x < 178 && z() > 95, 168, 44, Math.PI, { sec: 45, near: 8 }]], () => p.x < 180 && z() > 95);
  const m = w; if (g.s.men.find((q) => q.id === m + 1).slot >= 0) g.press(m); for (const [x, y] of [[210, 14], [150, 20]]) g.walk(m, x, y, 14); for (let k = 0; k < 4 && !g.s.f.talked; k++) { if (offer(g.s, g.s.men.find((q) => q.id === m + 1))?.k === 'talk') g.press(m); else { g.tick(60); g.walk(m, 210, 14, 14); g.walk(m, 150, 20, 10); } } at('сосед', !!g.s.f.talked); g.grab(m, [1, 2, 0, 3][m]); at('второй поворот', g.haul(140, 48, Math.PI / 2, { sec: 80, turn: 0.2 })); at('третий марш', g.haul(138, 205, Math.PI / 2, { sec: 90, near: 7 }));
  g.press(m); for (const [x, y] of [[166, 236], [128, 262], [112, 268]]) g.walk(m, x, y, 9); for (let k = 0; k < 4 && !g.s.f.lift; k++) { if (offer(g.s, g.s.men.find((q) => q.id === m + 1))?.k === 'call') g.press(m); else { g.tick(60); g.walk(m, 128, 262, 9); g.walk(m, 112, 268, 7); } } g.tick(30); g.walk(m, 138, 262, 9); g.grab(m, [1, 2, 0, 3][m]); for (let k = 0; k < 4 && !g.s.end; k++) { g.haul(138, 205, Math.PI / 2, { sec: 30, near: 7 }); g.haul(138, 290, Math.PI / 2, { sec: 40 }); } at('мимо лифта', !!g.s.end); return { ...g, ok };
}
/** Пройти третий этаж: наверх, обратно вниз, вернуть зайца и снова наверх. */
export function pram(people, bots, seed, keep = {}) {
  const g = pilot('pram', people, bots, { seed, ...keep }), up = -Math.PI / 2, ok = [], at = (n, v) => ok.push([n, v]), w = people - 1, p = g.s.piano, f = g.s.f, man = () => g.s.men.find((m) => m.id === w + 1); g.tick(60);
  [0, 1, 2, 3].slice(0, people).forEach((i) => g.grab(i, [1, 2, 0, 3][i]));
  const foot = () => p.z > 6 || g.haul(262, 241, Math.PI, { near: 9, turn: 0.35, sec: 30, hard: 1 }) || true;
  for (let k = 0; k < 6 && !f.met; k++) { foot(); g.haul(262, 242, Math.PI, { sec: 12, turn: 0.25, hard: 1 }); g.haul(100, 242, Math.PI, { sec: 40, near: 8 }); } at('наверх', !!f.met);
  for (let k = 0; k < 6 && !(g.s.mom?.leg >= 3); k++) { if (p.z > 6) g.haul(250, 242, Math.PI, { sec: 40, turn: 0.4, hard: 1 }); g.haul(262, 146, Math.PI, { sec: 30, near: 12, turn: 0.6, hard: 1 }); for (let i = 0; i < 20 && !(g.s.mom?.leg >= 3) && !(g.s.mom?.wait > 2); i++) g.tick(60); } at('пропустили коляску', g.s.mom?.leg >= 3);
  if (man().slot >= 0) g.press(w); const toy = g.s.items.find((i) => i.kind === 'bunny'); for (let k = 0; k < 5 && !f.given; k++) { g.tick(40); if (toy.held < 0 || man().item < 0) { for (const [x, y] of [[230, 200], [204, 212], [130, 214], [60, 240]]) g.walk(w, x, y, 9); g.walk(w, toy.x + 4, toy.y - 3, 5); if (offer(g.s, man())?.k === 'take') g.press(w); } for (const [x, y] of [[60, 240], [130, 214], [204, 214]]) g.walk(w, x, y, 9); if (offer(g.s, man())?.k === 'give') g.press(w); } at('заяц', !!f.given);
  for (let i = 0; i < 30 && !f.gone; i++) g.tick(60); at('уехали', !!f.gone); if (man().slot < 0) { g.walk(w, 236, 200, 9); g.grab(w, [1, 2, 0, 3][w]); }
  const high = () => p.z > 45; for (let k = 0; k < 8 && !g.s.end; k++) {
    if (!high()) { foot(); g.haul(262, 242, Math.PI, { sec: 12, turn: 0.25, hard: 1 }); g.haul(42, 242, Math.PI, { sec: 40, near: 8, turn: 0.35, hard: 1 }); } if (high() && p.y > 90 && p.x < 90) { g.haul(44, 236, up, { sec: 40, near: 9, turn: 0.25, hard: 1 }); g.haul(43, 90, up, { sec: 40, near: 9 }); }
    if (high() && p.y < 110) { g.haul(44, 44, 0, { sec: 40, near: 7, turn: 0.2, hard: 1 }); g.haul(210, 42, 0, { sec: 40, near: 8, turn: 0.35, hard: 1 }); g.haul(290, 42, 0, { sec: 30 }); } } at('к четвёртому', !!g.s.end); return { ...g, ok };
}
