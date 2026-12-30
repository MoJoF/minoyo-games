// Лев, брат Авроры: рост и крой Ричарда, но другие краски, наушники на шее, ремень камеры и красный шнурок.
import { DYE, parts as richard } from './richard.js';
import { EYES } from './face.js';
import { fill, form, line, oval, path, tube, within } from './kit.js';

const LOOK = {
  H: { shine: '#d2efff', top: '#8fd0f2', mid: '#57aede', low: '#2f84c0', deep: '#1d5f9a', line: '#143f66' }, COAT: { base: '#c98f2a', shade: '#8a5d16', deep: '#5e3e0c', light: '#f8dc94', line: '#3a2607' }, TEE: { base: '#a7abb5', shade: '#7a7f8c', deep: '#565b68', light: '#d8dbe2', line: '#3a3e48' },
  HIDE: { sheen: ['#dba63c', '#ecc05c', '#f8dc94', '#fff3cc'], grain: ['#f0cd80', '#5a3c0c', '#a87420'], crack: ['#6b480f', '#f0cd80'], round: ['#a8741c', '#d89f34', '#c98f2a', '#8f6015'], left: ['#a8741c', '#dda53a', '#b98122'], right: ['#d39a30', '#b98122', '#855811'], back: ['#a06d18', '#dda53a', '#c98f2a', '#855811'], side: ['#a06d18', '#dba338', '#94641a'], flap: ['#e2ad44', '#bd8626'], collar: ['#e6b34c', '#c38b2a', '#dca640', '#dca640'] },
  BOOT: { base: '#e9e4da', shade: '#a9a294', deep: '#6f695d', light: '#ffffff', line: '#3b372f' }, SOLE: { base: '#d8d3c6', shade: '#8f897b', deep: '#5c574c', light: '#f4f1e8', line: '#3b372f' }, JEAN: { base: '#56708f', shade: '#33475f', deep: '#1f2d3f', light: '#8fa8c4', line: '#141d29', stitch: '#c9a868', round: ['#465d79', '#64809f', '#5d7796', '#415670'], worn: '180,200,222', dark: '#223144', pale: '#aebfd2' },
  EYE: { ...EYES.aurora, brow: '#2a6a9c' },
};
/** На время рисования подменяет краски Ричарда. */
const worn = (f) => (g) => { const was = Object.entries(LOOK).map(([k, v]) => { const old = { ...DYE[k] }; Object.assign(DYE[k], v); return [k, old]; }); try { f(g); } finally { for (const [k, old] of was) Object.assign(DYE[k], old); } };
const BLACK = { base: '#2d3037', shade: '#16181d', deep: '#08090b', light: '#8a919e', line: '#050608' }, RED = '#c8372b', STRAP = { base: '#4a3a2a', shade: '#2c2117', deep: '#170f09', light: '#8d755a', line: '#0f0a06' };
/** Наушники лежат на шее: дужка сзади, чашки на ключицах. */
function phones(g, view) {
  const cup = (x, y, w) => { form(g, oval(x, y, w, 15, x < 0 ? 0.2 : -0.2), BLACK, { d: 5 }); form(g, oval(x + (x < 0 ? 2 : -2), y, w * 0.6, 10, x < 0 ? 0.2 : -0.2), { ...BLACK, base: '#4a4e58' }, { d: 3 }); fill(g, oval(x, y - 1, 2.6), RED); };
  if (view === 0) { cup(-27, 190, 11); cup(27, 190, 11); } else if (view === 1) form(g, tube([[-31, 190, 4], [-24, 166, 4.6], [0, 158, 5], [24, 166, 4.6], [31, 190, 4]], 2), BLACK, { d: 3 }); else { form(g, tube([[-22, 172, 4], [-8, 164, 4.4], [8, 176, 4]], 2), BLACK, { d: 3 }); cup(12, 190, 12); }
}
/** Ремень от камеры через плечо и нашивка. */
function strap(g, view) {
  const p = view === 2 ? tube([[-4, 176, 4.4], [6, 250, 4.8], [-4, 336, 4.4]], false) : tube([[view ? 40 : -40, 178, 4.6], [0, 262, 5], [view ? -44 : 44, 340, 4.6]], false); form(g, p, STRAP, { d: 3, lw: 0.9 }); within(g, p, () => { for (let k = 0; k < 24; k++) line(g, [[-60, 170 + k * 8], [60, 176 + k * 8]], 'rgba(200,170,130,0.22)', 0.6); });
  if (view === 0) { form(g, path([[17, 226, 1], [41, 222, 1], [43, 241, 1], [19, 245, 1]]), { base: '#f2ead2', shade: '#c4b890', deep: '#8d8260', light: '#ffffff', line: '#4a4128' }, { d: 2, lw: 0.8 }); fill(g, oval(27, 233.6, 3.6), RED); line(g, [[33, 231], [39, 230]], '#4a4128', 1.3); line(g, [[33, 235.4], [39, 234.4]], '#4a4128', 1.3); }
}
/** Красный шнурок — только на левой кроссовке. */
const lace = (g) => { for (const y of [-2, 3, 8]) line(g, [[-6, y], [6, y + 2.4]], RED, 1.9); line(g, [[0, 9], [-9, 14]], RED, 1.7); line(g, [[0, 9], [8, 15]], RED, 1.7); };
export function parts(view) {
  return richard(view).map((p) => ({ ...p, paint: (g) => { worn(p.paint)(g); if (p.id === 'torso') { strap(g, view); phones(g, view); } if (p.id === 'footB' && view === 0) lace(g); } }));
}
