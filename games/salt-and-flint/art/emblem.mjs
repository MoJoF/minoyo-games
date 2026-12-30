// Эмблема 128×128: рисуется на 64×64 и увеличивается вдвое, чтобы пиксель был такой же крупный, как в игре.
import { Pic, rnd } from './px.mjs';
const p = new Pic(64, 64), inside = (x, y) => Math.abs(x - 31.5) <= 28 && Math.abs(x - 31.5) * 0.5 + Math.abs(y - 31.5) <= 30.5;
const SKY = ['#120b2e', '#1b1140', '#2a1657', '#451c6e', '#6b1f7c', '#93277f', '#bd3a7c'];
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (inside(x, y)) { const t = Math.max(0, Math.min(SKY.length - 1.01, (y - 4) / 5.6)), k = Math.floor(t); p.set(x, y, SKY[t - k > 0.5 && (x + y) % 2 ? k + 1 : k]); }
for (let y = 9; y < 42; y++) for (let x = 0; x < 64; x++) if ((x - 31.5) ** 2 + (y - 25.5) ** 2 < 15.6 ** 2 && !(y > 24 && (y - 25) % 4 === 0) && !(y > 33 && (y - 25) % 4 === 1)) p.set(x, y, y < 16 ? 'yeL' : y < 22 ? 'ye' : y < 28 ? 'or' : y < 34 ? 'mg' : 'mgD');
const r = rnd(9); for (let k = 0; k < 16; k++) { const x = Math.floor(r() * 64), y = 5 + Math.floor(r() * 16); if (inside(x, y) && (x - 31.5) ** 2 + (y - 25.5) ** 2 > 300) p.set(x, y, k % 3 ? 'mist' : 'white'); }
/** Дома: дальние и ближние. */
const house = (x, w, top, body, rim, lit, seed) => { const q = rnd(seed); for (let j = top; j < 60; j++) for (let i = x; i < x + w; i++) if (inside(i, j)) p.set(i, j, j === top || i === x ? rim : body); for (let j = top + 3; j < 58; j += 3) for (let i = x + 2; i < x + w - 1; i += 2) if (q() < 0.45 && inside(i, j)) p.set(i, j, lit[Math.floor(q() * lit.length)]); };
for (const [x, w, t, s] of [[4, 7, 34, 1], [11, 6, 28, 2], [17, 8, 36, 3], [40, 7, 33, 4], [47, 6, 26, 5], [53, 8, 35, 6]]) house(x, w, t, '#2a1657', '#57428c', ['mg', 'mgD', 'haze'], s);
for (const [x, w, t, s] of [[4, 9, 43, 11], [13, 8, 38, 12], [21, 7, 45, 13], [36, 8, 44, 14], [44, 7, 37, 15], [51, 9, 42, 16]]) house(x, w, t, 'night', 'plum', ['ye', 'cy', 'yeL', 'cyD'], s);
p.rect(14, 33, 1, 5, 'st4').set(14, 32, 'mg'); p.rect(47, 31, 1, 6, 'st4').set(47, 30, 'cy');
for (let y = 52; y < 64; y++) for (let x = 0; x < 64; x++) if (inside(x, y)) p.set(x, y, (y - 52) % 3 === 0 ? 'mgD' : Math.abs((x - 31.5) / (y - 46)) % 1.5 < 0.13 ? 'mgD' : 'night');
// Скрещённые световой клинок и бластер
for (let k = 0; k < 36; k++) { const x = 47 - k, y = 50 - k; const c = k < 8 ? 'st4' : 'white'; if (k >= 8) { p.set(x + 1, y - 1, 'cy').set(x - 1, y + 1, 'cy').set(x + 1, y, 'cyL').set(x, y + 1, 'cyL'); } else { p.set(x + 1, y, 'st2').set(x, y + 1, 'st2'); if (k % 3 === 1) p.set(x, y, 'a1'); } p.set(x, y, k < 8 && k % 3 === 1 ? 'a2' : c); } p.set(11, 14, 'cyL').set(10, 13, 'cy');
p.rows(44, 44, ['..kk.', '.kSSk', 'kSSSk', 'kSSk.', '.kk..'], { k: 'ink', S: 'st4' });
// Бластер нарисован лежачим и повёрнут на 45°: точка экрана сама спрашивает, что в ней
const GUN = ['.........sssssss..............', '........scccccSs..............', '..........s...s...............', '..SSSSSSSSSSSSSSSSSS..........', 'SSSLLLLLLLLLLLLLLLLLSSSSSSSSoo', 'SSSSSSSaSaSaSSSSSSSSssssssssoo', 'SSsssssssssssssssss...........', 'Sss...sss...ssss..............', '......sss...ssss..............', '.....sss.....sss..............', '.....ss.......................'], INK = { s: 'st1', S: 'st3', L: 'st5', c: 'cy', o: 'or', a: 'mg' };
const gun = new Pic(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const dx = x - 14, dy = y - 42, u = Math.floor((dx - dy) / 2), v = Math.floor((dx + dy) / 2), ch = GUN[v]?.[u]; if (ch && ch !== '.') gun.set(x, y, INK[ch]); } gun.outline('ink'); p.put(gun, 0, 0);
// Рамка: тёмный край, неон, свечение внутрь
const edge = (x, y) => inside(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => !inside(x + i, y + j)); const rim = [], next = []; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { if (edge(x, y)) rim.push([x, y]); else if (inside(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => edge(x + i, y + j))) next.push([x, y]); }
for (const [x, y] of rim) p.set(x, y, y < 32 ? 'mg' : 'cy'); for (const [x, y] of next) p.set(x, y, y < 32 ? 'mgD' : 'cyD'); p.outline('ink');
export const emblem = p.scale(2);
