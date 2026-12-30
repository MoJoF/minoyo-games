// Плитки земли 32×16, стены обрывов 64×32, мелочи 16×16.
import { Pic, P, rnd, sheet, hash } from './px.mjs';
const G = { g0: '#17303c', g1: '#1d3a45', g2: '#27494f', g3: '#35625a', s0: '#271f3d', s1: '#302748', s2: '#3b3157', s3: '#4c3f6c', d0: '#54375a', d1: '#633f64', d2: '#754d70', d3: '#8d6080', d4: '#ab7a90', w0: '#0a2a50', w1: '#0e3a68', w2: '#155488', h1: '#1b6484', h2: '#2784a0', h3: '#4fb8c4', c0: '#262d49', c1: '#313a5b', c2: '#3f4a6f', c3: '#566489', e0: '#232642', e1: '#2b2f4e', e2: '#363b5e', q0: '#4a2f4c', q1: '#5c3a56', q2: '#75495f', q3: '#96626c' };
Object.assign(P, G);
const inside = (x, y) => { const e = 2 * Math.min(y, 15 - y); return x >= 14 - e && x <= 17 + e; };
const tile = (seed, paint) => { const p = new Pic(32, 16), r = rnd(seed); paint(p, r); for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) if (!inside(x, y)) p.clear(x, y); return p; };
/** Пятна по два-три пикселя: спокойная земля. */
const field = (p, r, base, list, count) => { p.rect(0, 0, 32, 16, base); for (let k = 0; k < count; k++) { const c = list[Math.floor(r() * list.length)], x = Math.floor(r() * 30), y = Math.floor(r() * 16), w = 2 + Math.floor(r() * 3); p.rect(x, y, w, 1, c); if (r() < 0.35) p.rect(x + 1, y + 1, w - 1, 1, c); } };
const mid = (r, far = 0.55) => { for (;;) { const x = 3 + Math.floor(r() * 26), y = 2 + Math.floor(r() * 12); if (Math.abs(x - 15.5) / 16 + Math.abs(y - 7.5) / 8 < far) return [x, y]; } };
const grass = (s, extra) => tile(s, (p, r) => { field(p, r, 'g1', ['g0', 'g2', 'g0', 'g2', 'g1'], 15); for (let k = 0; k < 2; k++) { const [x, y] = mid(r, 0.8); p.set(x, y, 'g3'); p.set(x + 1, y - 1, 'g3'); } extra?.(p, r); });
const steppe = (s) => tile(s, (p, r) => { field(p, r, 's1', ['s0', 's2', 's0', 's1'], 12); if (r() < 0.6) { const [x, y] = mid(r); p.line(x - 4, y, x, y + 1, 's0'); p.line(x, y + 1, x + 3, y - 1, 's0'); } const [a, b] = mid(r, 0.7); p.set(a, b, 's3'); });
const sand = (s, extra) => tile(s, (p, r) => { p.rect(0, 0, 32, 16, 'd1'); for (let y = 1; y < 16; y += 3) { let x = -Math.floor(r() * 8); while (x < 32) { const w = 4 + Math.floor(r() * 7); p.rect(x, y + (r() < 0.4 ? 1 : 0), w, 1, r() < 0.5 ? 'd2' : 'd0'); x += w + 3 + Math.floor(r() * 5); } } extra?.(p, r); });
const crystal = (p, x, y, t, c = ['cyD', 'cy', 'cyL']) => { for (let k = 0; k < t; k++) { p.set(x, y - k, k === t - 1 ? c[2] : c[1]); p.set(x + 1, y - k + 1, c[0]); } p.set(x, y - 1, 'white'); };
const slab = (s, extra) => tile(s, (p, r) => { field(p, r, 'c1', ['c0', 'c1', 'c2'], 9); // швы плит идут по осям карты
  for (let k = 0; k < 16; k++) { p.set(k, 7 - (k >> 1) + 0, 'c0'); p.set(16 + k, 15 - (k >> 1), 'c0'); } for (let k = 0; k < 16; k++) { p.set(8 + k, 4 + (k >> 1), 'c0'); } extra?.(p, r); });
const rubble = (s, t, extra) => tile(s, (p, r) => { p.rect(0, 0, 32, 16, t[1]); for (let k = 0; k < 13; k++) { const x = Math.floor(r() * 30), y = Math.floor(r() * 15), w = 3 + Math.floor(r() * 5); p.rect(x, y, w, 2, t[2]); p.rect(x, y, w - 1, 1, t[3]); p.rect(x + 1, y + 2, w, 1, t[0]); } extra?.(p, r); });
const water = (f) => tile(500, (p, r) => { p.rect(0, 0, 32, 16, 'w1'); for (let k = 0; k < 9; k++) { const x = Math.floor(r() * 32), y = Math.floor(r() * 16), w = 3 + Math.floor(r() * 5), sh = (x + f * 2) % 32; p.rect(sh, y, w, 1, k % 3 ? 'w0' : 'w2'); p.rect(sh - 32, y, w, 1, k % 3 ? 'w0' : 'w2'); } const [x, y] = [[9, 6], [11, 6], [13, 6], [11, 6]][f]; p.rect(x, y, 3 + (f % 2), 1, 'cy'); p.rect(19 - f, 11, 2 + ((f + 1) % 2), 1, 'mg'); });
const shallow = (s) => tile(s, (p, r) => { field(p, r, 'h1', ['h2', 'h1', 'w2'], 10); const [x, y] = mid(r); p.rect(x - 1, y, 3, 1, 'h3'); });
/** Дорога: асфальт, вдоль оси светящаяся линия. way: 0 — вниз-вправо, 1 — вниз-влево, 2 — без линии. */
const road = (way) => tile(700 + way, (p, r) => { field(p, r, 'e1', ['e0', 'e2', 'e1'], 9); if (way < 2) for (let k = 0; k < 16; k++) { if (k % 8 > 4) continue; const x = way ? 23 - k : 8 + k; p.set(x, 4 + (k >> 1), 'cy'); } else { p.rect(14, 7, 4, 1, 'cyD'); p.rect(15, 6, 2, 3, 'cyD'); p.rect(15, 7, 2, 1, 'cy'); } });
const bits = (p, r, n, cs) => { for (let k = 0; k < n; k++) { const [x, y] = mid(r, 0.75), c = cs[Math.floor(r() * cs.length)]; p.rect(x, y, 2, 1, c); p.set(x + 1, y + 1, 'ink'); } };
const flower = (p, x, y, c) => { p.set(x, y + 1, 'gnD'); p.set(x, y, c); p.set(x, y - 1, 'white'); p.set(x - 1, y, c); p.set(x + 1, y, c); };
const list = [
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((k) => grass(k * 31)),
  ...[0, 1, 2, 3].map(water), shallow(601), shallow(602), rubble(650, ['st0', 'c1', 'c2', 'c3']),
  grass(77, (p) => { p.disc(16, 8, 6, 3, 's0'); p.rect(12, 7, 3, 1, 'ru2'); p.rect(17, 9, 4, 1, 'ru1'); p.set(15, 6, 'ru3'); p.set(19, 7, 'or'); }),
  road(0), road(1), road(2), slab(801), slab(802, (p) => { p.rect(18, 6, 4, 1, 'yeD'); p.set(20, 9, 'c3'); }), slab(803, (p) => p.disc(12, 9, 3, 1.5, 'c0')),
  grass(901, (p) => { flower(p, 11, 6, 'mg'); flower(p, 20, 9, 'cy'); flower(p, 16, 11, 'mg'); }), grass(902, (p, r) => bits(p, r, 4, ['c3', 'st3', 'c2'])),
  ...[1, 2, 3].map((k) => tile(950 + k, (p, r) => { field(p, r, 'c0', ['st0', 'c1', 'cyD'], 12); const at = [[[10, 8, 5], [19, 11, 4], [16, 5, 3]], [[13, 6, 4], [20, 8, 5], [9, 10, 3]], [[8, 9, 4], [16, 10, 6], [22, 7, 3]]][k - 1]; for (const [x, y, t] of at) crystal(p, x, y, t, x === 16 ? ['mgD', 'mg', 'mgL'] : undefined); })),
  rubble(970, ['st0', 'c1', 'c2', 'c3'], (p) => { p.line(7, 8, 13, 6, 'or'); p.line(13, 6, 18, 9, 'or'); p.line(18, 9, 24, 8, 'orD'); p.set(13, 6, 'yeL'); p.line(12, 11, 16, 13, 'orD'); p.set(18, 9, 'ye'); }),
];
while (list.length < 32) list.push(null);
export const ground = sheet(list, 8, 32, 16);
export const sands = sheet([
  ...[1, 2, 3, 4, 5, 6].map((k) => sand(k * 57 + 1100)), sand(1201, (p, r) => bits(p, r, 4, ['d4', 'st3'])), sand(1202, (p) => { for (const [x, y] of [[10, 9], [18, 7], [21, 10]]) { p.line(x, y, x - 1, y - 3, 'mg'); p.line(x, y, x + 1, y - 2, 'mgD'); } }),
  ...[1, 2, 3, 4].map((k) => steppe(k * 83 + 1300)),
  ...[1, 2].map((k) => tile(1400 + k, (p, r) => { field(p, r, 'd0', ['s2', 'd1', 'd0'], 8); for (const [a, b, c, d] of k === 1 ? [[4, 8, 13, 5], [13, 5, 24, 9], [13, 5, 17, 12], [24, 9, 28, 7]] : [[8, 5, 16, 9], [16, 9, 25, 6], [16, 9, 13, 13], [8, 5, 5, 8]]) p.line(a, b, c, d, 's0'); })),
  rubble(1500, ['st0', 'c1', 'c2', 'c3']), rubble(1501, ['q0', 'q1', 'q2', 'q3']),
], 8, 32, 16);

/** Полоса стены: бетонные панели со швами, сверху светящаяся линия; у песков слоёная порода. */
function strip(lit, sandy) {
  const p = new Pic(64, 32), r = rnd(sandy ? 71 : 70), c = sandy ? (lit ? ['q0', 'q2', 'q3', 'd4'] : ['ru0', 'q0', 'q1', 'q2']) : lit ? ['st0', 'c2', 'c3', 'st3'] : ['ink', 'c0', 'c1', 'c2'];
  if (sandy) { for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) { const wave = y + Math.round(Math.sin((x / 64) * Math.PI * 4) * 1.4), band = [1, 2, 1, 1, 0, 1, 2, 3, 1, 0][wave < 0 ? 0 : wave % 10]; p.set(x, y, c[hash(x >> 1, y, 5) > 0.9 ? Math.max(0, band - 1) : band]); } for (let k = 0; k < 5; k++) { const x = Math.floor(r() * 62), y = Math.floor(r() * 24) + 3; p.rect(x, y, 1, 5, c[0]); p.set(x + 1, y + 4, c[0]); } p.rect(10, 13, 5, 1, lit ? 'mg' : 'mgD'); p.rect(43, 20, 4, 1, lit ? 'mg' : 'mgD'); return p; }
  p.rect(0, 0, 64, 32, c[1]);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) { const x = k * 16, y = j * 9 - 2; if (hash(k, j, 3) > 0.6) p.rect(x + 1, y + 1, 14, 7, hash(k, j, 4) > 0.5 ? c[2] : c[1]); p.rect(x, y, 16, 1, c[0]); p.rect(x, y + 1, 1, 8, c[0]); p.rect(x + 1, y + 1, 15, 1, c[2]); p.set(x + 3, y + 3, c[3]); p.set(x + 13, y + 3, c[3]); }
  for (let k = 0; k < 22; k++) { const x = Math.floor(r() * 62), y = 3 + Math.floor(r() * 27); p.rect(x, y, 1 + Math.floor(r() * 3), 1, c[r() < 0.6 ? 0 : 2]); }
  for (let x = 0; x < 64; x++) if (x % 16 > 2 && x % 16 < 13) p.set(x, 3, lit ? 'cy' : 'cyD'); return p;
}
export const cliff = sheet([strip(true, false), strip(false, false), strip(true, true), strip(false, true)], 1);

// ------------------------------------------------------------ мелочи: низ в (8, 14)
const small = (paint) => { const p = new Pic(16, 16); paint(p); return p.outline('ink'); };
const L = { r: 'ru1', R: 'ru2', o: 'ru3', s: 'st1', S: 'st3', l: 'st5', c: 'cy', C: 'cyL', m: 'mg', M: 'mgL', g: 'gnD', G: 'gn', y: 'ye', Y: 'yeL', k: 'ink', v: 'plum', V: 'haze', d: 'q1', D: 'q2', e: 'd4', w: 'white', t: 'g3', T: 'g2', p: 'st2' };
const rows = (list, dy = 0) => small((p) => p.rows(8 - Math.floor(list[0].length / 2), 14 - list.length + dy, list, L));
export const decor = sheet([
  rows(['..t.t..', '.tGt.t.', 'tTtTtTt', '.TTtTT.']), rows(['..G...', '.gGg.G', 'gTgTgG', '.TTTg.']), rows(['.mMm.', 'mMwMm', '.vvv.', '..V..', '..V..']), rows(['.cC...', 'cCwC..', '.V.cC.', '.VcCwC', '.V.V..']),
  rows(['.SSl..', 'sSSSl.', 'spSSSs']), rows(['..Sl.', '.sSSl', 'spsSS']), rows(['.t..t.', '.tt.t.', '.TtTt.']), rows(['m...c', 'g.m.g', 'gg.gg']), rows(['..y..', '.y.y.', 'g.g.g', '.ggg.']),
  rows(['.RRo...', 'rRrRo..', 'rrRrrRo', '.rr.rr.']), rows(['yYyYy', 'sssss', 's...s', 's...s']), rows(['.oo..', 'yRRy.', 'rRRr.', 'rrrr.']), rows(['.SlS.', 'SpppS', 'SpkpS', '.SSS.']), rows(['..l...', '..S...', '.Sc...', '..S...', '..S.r.', '.sssrr']),
  rows(['.....l.', '...lS..', '.rSS...', 'rRRrRr.', '.rrrrRr']), rows(['.G..G.', '.g.Gg.', '.g.g.g', 'Gg.g.g', '.g.gg.', '.gggg.']),
], 16);
export const wild = sheet([
  rows(['..G...', '.gGg..', 'GgGgG.', 'ggGgg.', '..Gg..', '..gg..']), rows(['...G..', 'G.gGg.', 'gggGgG', '..gGgg', '..gg..']), rows(['.m.m.', 'mvmvm', '.vvv.', '..v..']), rows(['e.e..e', '.ee.e.', '.dede.', '..dd..']), rows(['.D.D..', 'D.DD.D', '.DdDd.', '..dd..']),
  rows(['.dDd.', 'dDdDd', 'DdDdD', 'dDdDd', '.dDd.']), rows(['l.l.l.', 'SlSlSl', '.S.S..', 'S...S.']), rows(['.lll..', 'lklkl.', 'lllll.', '.lkl..']), rows(['.eD..', 'eDDd.', 'DDddd']), rows(['..eD.', '.eDDd', 'dDddd']), rows(['c..C..c', '.c.C.c.', '.ccCcc.', '..ccc..']),
  rows(['e..e.', '.e.e.', '.dede']), rows(['..e..', 'e.e.e', '.eee.']), rows(['.oo.', 'oRRo', 'rRkr', '.rr.']), rows(['G.G.G', '.GgG.', '..g..', '..g..', '..g..']), rows(['.G..G', 'Gg.Gg', 'ggggg', '.ggg.']),
], 16);
