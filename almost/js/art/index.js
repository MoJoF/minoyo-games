// Кто как рисуется: по имени фигуры, стороне и кадру.
import { skeleton } from './body.js';
import { aurora } from './aurora.js';
import { richard } from './richard.js';
import { rachel } from './rachel.js';
import { tenant } from './tenant.js';
import { THINGS } from './things.js';
const WHO = {
  aurora: [aurora, { head: 137, sh: 206, hip: 340, knee: 480, ankle: 602, wide: 40, hipw: 18, arm: [78, 66], sit: 178, stride: 0.9 }],
  richard: [richard, { head: 96, sh: 168, hip: 350, knee: 482, ankle: 598, wide: 51, hipw: 20, arm: [94, 82], sit: 176 }],
  rachel: [rachel, { head: 159, sh: 226, hip: 336, knee: 488, ankle: 603, wide: 36, hipw: 14, arm: [66, 60], sit: 172 }],
};
export function draw(g, id, view, frame) { if (THINGS[id]) { g.save(); THINGS[id](g); g.restore(); return; } if (id === 'tenant') { g.save(); tenant(g, view, frame); g.restore(); return; } const [f, M] = WHO[id]; g.save(); f(g, view, skeleton(M, view, frame)); g.restore(); }
