// Люди 24×24: ступни в ряду 20, контур в 21, середина x = 12. 13 кадров × 2 ряда (лицом вправо-вниз, спиной вправо-вверх).
import { Pic, P, sheet } from './px.mjs';
const NEAR = [[2, 0], [1, 0], [-1, 0], [-2, 0], [-1, 1], [1, 1]];
const STAND = [[0, 0], [0, 0]];
/** Нога: бедро в (x, 16), ступня со сдвигом dx и подъёмом. */
function leg(p, x, [dx, up], c, boot, w = 2) { for (let k = 0; k < 5; k++) { const y = 16 + k - (k > 2 ? up : 0), sx = Math.round(x + (dx * k) / 4); p.rect(sx, y, w, 1, k >= 4 ? boot : c); if (k === 4) p.set(sx + w, y, boot); } }
function legs(p, f, c0, c1, boot, wide = 0) { const walk = f >= 2 && f <= 7, i = f - 2, n = walk ? NEAR[i] : STAND[0], a = walk ? NEAR[(i + 3) % 6] : STAND[1]; leg(p, 12 + wide, walk ? a : [1, 0], c0, boot); leg(p, 9 - wide, walk ? n : [-0, 0], c1, boot); }
const bobOf = (f) => (f === 1 ? 1 : [2, 5].includes(f) ? 1 : 0);

/** Одно описание бойца: draw(p, f, back) рисует кадр без контура, late рисует свечение поверх контура. */
function strip(draw, late = () => {}, lying) {
  const out = []; for (const back of [0, 1]) for (let f = 0; f < 13; f++) {
    const p = new Pic(24, 24); if (f === 12) { lying(p, back); } else draw(p, f, back, bobOf(f)); p.outline('ink'); if (f < 12) late(p, f, back, bobOf(f)); out.push(p);
  } return sheet(out, 13);
}
/** Лежащий: голова слева. */
const lie = (head, body, side, legc, extra) => (p) => { p.rows(3, 16, ['.hhh........', 'hhhhssbbbb..', 'hHhhssbbbbll', '.hhhbbbbblll', '....bb...ll.'], { h: head, H: P.white, s: side, b: body, l: legc }); extra?.(p); };

// ------------------------------------------------------------ штурмовик с бластером
const trooperHead = { front: ['.hhhH.', 'hhhhHH', 'hkkkkk', 'hvvVVV', 'hhkkkk', '.hhhh.'], back: ['.hhhh.', 'hhhhhh', 'hhhhhH', 'hAAhhh', 'hhhhhh', '.kkkk.'] };
const th = { h: 'st4', H: 'white', k: 'st0', v: 'cy', V: 'cyL', A: 'a2' };
function blaster(p, x, y, up) { if (up) { p.line(x, y, x + 6, y - 3, 'st1'); p.line(x, y + 1, x + 5, y - 2, 'st0'); p.set(x + 6, y - 3, 'cy'); p.set(x + 2, y + 1, 'st0'); } else { p.rect(x, y, 8, 1, 'st4'); p.rect(x, y + 1, 7, 1, 'st1'); p.set(x + 2, y + 2, 'st1'); p.set(x + 4, y, 'cy'); p.set(x + 7, y, 'cyL'); } }
export const archer = strip((p, f, back, b) => {
  const fight = f >= 8 && f <= 11, kick = f === 9 ? -1 : 0; legs(p, f, 'st2', 'st3', 'st1');
  if (back) { blaster(p, 14 + kick, 13 + b, true); p.rows(8, 11 + b, ['ABssssBA', 'AsppppsA', '.sppPps.', '.sppppk.', '.kkkkkk.'], { A: 'a1', B: 'a2', s: 'st4', p: 'st2', P: 'cy', k: 'st0' }); p.rows(9, 5 + b, trooperHead.back, th); return; }
  p.rows(8, 11 + b, ['BBsssSBB', 'AAsaaSAA', '.sssssS.', '.kkkkkk.', '.ssssss.'], { A: 'a1', B: 'a2', s: 'st4', S: 'st5', a: 'a3', k: 'st1' }); p.rows(9, 5 + b, trooperHead.front, th);
  if (fight) { blaster(p, 12 + kick, 12 + b, false); p.rect(10 + kick, 13 + b, 3, 1, 'st3'); p.set(15 + kick, 14 + b, 'st3'); } else { p.line(12, 14 + b, 18, 17 + b, 'st4'); p.line(12, 15 + b, 17, 18 + b, 'st1'); p.set(18, 17 + b, 'cyL'); p.set(14, 15 + b, 'cy'); p.rect(11, 14 + b, 2, 1, 'st3'); }
}, (p, f, back, b) => { if (f === 9) { const [x, y] = back ? [20, 9] : [20, 12]; p.rows(x - 1, y - 2 + b, ['.c..', 'cwc.', 'wwwc', 'cwc.', '.c..'], { c: 'cy', w: 'white' }); } }, lie('st4', 'st4', 'a1', 'st2'));

// ------------------------------------------------------------ гвардеец: силовой щит и шоковая пика
const gh = { h: 'a1', H: 'a2', k: 'st0', v: 'yeL', c: 'a3', s: 'st3' };
export const spearman = strip((p, f, back, b) => {
  legs(p, f, 'st0', 'st1', 'st2'); const lunge = [0, 3, 2, 1][f - 8] ?? 0;
  const pike = () => { if (f >= 8 && f <= 11) { const y = back ? 11 : 13, d = back ? -2 : 1; p.line(7 + lunge, y - d + b, 18 + lunge, y + d + b, 'st4'); p.rect(18 + lunge, y + d + b, 2, 1, 'cyL'); } else { p.line(17, 5 + b, 17, 20, 'st4'); p.line(17, 2 + b, 17, 4 + b, 'cyL'); p.set(16, 5 + b, 'cy'); p.set(18, 5 + b, 'cy'); } };
  if (back) { pike(); p.rows(8, 11 + b, ['HhsssshH', 'hsskksss', '.sskkss.', '.kkkkkk.', '.hhhhhh.'], { ...gh, s: 'st2' }); p.rows(9, 5 + b, ['.hcch.', 'hhcchh', 'hhcchH', 'hhhhhh', 'shhhhs', '.kkkk.'], gh); return; }
  p.rows(8, 11 + b, ['HhsssshH', 'hssccssh', '.ssssss.', '.kkkkkk.', '.hhhhhh.'], gh); p.rows(9, 5 + b, ['.hccH.', 'hhccHH', 'hkkkkk', 'hkvkvk', 'hskkks', '.ssss.'], gh); pike();
}, (p, f, back, b) => { const x = back ? 3 : 4, y = 9 + b; if (back) { p.rows(x, y, ['.ff.', 'fee.', 'fee.', 'fee.', 'fee.', 'fee.', 'fee.', '.ff.'], { f: 'a3', e: 'a1' }); return; } p.rows(x, y, ['.ffff.', 'feeeef', 'feEEef', 'feEwef', 'feEEef', 'feeeef', 'feeeef', 'feeeef', '.feef.', '..ff..'], { f: 'a3', e: 'a1', E: 'a2', w: 'white' }); if (f === 9) p.rows(20, 12 + b, ['.c.c', 'cwc.', '.c.c'], { c: 'cy', w: 'white' }); }, lie('a1', 'st3', 'a2', 'st1'));

// ------------------------------------------------------------ клинок: капюшон, плащ, световой меч
const kh = { r: 'plum', R: 'haze', l: 'mist', k: 'ink', e: 'a3', c: 'night', a: 'a1', A: 'a2' };
/** Световой клинок: белая середина, свечение цвета стороны. */
function blade(p, x0, y0, x1, y1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), flat = Math.abs(x1 - x0) > Math.abs(y1 - y0); for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; if (flat) { p.set(x, y - 1, 'a2'); p.set(x, y + 1, 'a2'); } else { p.set(x - 1, y, 'a2'); p.set(x + 1, y, 'a2'); } } p.line(x0, y0, x1, y1, 'white'); p.set(x1 + Math.sign(x1 - x0) * (flat ? 1 : 0), y1 + Math.sign(y1 - y0) * (flat ? 0 : 1), 'a3'); }
const cloak = (p, f, back, b, sway) => {
  legs(p, f, 'ink', 'night', 'st1'); const s = sway ? 1 : 0;
  if (back) { p.rows(7, 11 + b, ['.rRRRRRr.', 'rRRrrRRRr', 'rRrrrrRRr', 'rRrrrrrRr', 'rrraarrRr'], kh); p.rows(7 - s, 16 + b, ['rrraaarRr', 'rrrrrrrrr', '.r.rrr.r.'], kh); p.rows(8, 4 + b, ['..rRR...', '.rRRRRr.', 'rRRRRRRr', 'rRRRRRRr', 'rrRRRRRr', '.rrRRRr.', '..rrrr..'], kh); return; }
  p.rows(7, 11 + b, ['.rAcccAr.', 'rrRAcARrr', 'rrRcccRrr', 'rrRaaaRrr', 'rrcccccrr'], kh); p.rows(7 - s, 16 + b, ['rrc...crr', 'rr.....rr', 'r.......r'], kh); p.rows(8, 4 + b, ['..rRR...', '.rRRRRr.', 'rRRRRRlr', 'rRkkkkkr', 'rRkekekr', '.rRkkkr.', '..rrrr..'], kh);
};
const BLADE = { 8: [15, 9, 9, 1], 9: [16, 12, 23, 10], 10: [16, 14, 22, 19], 11: [16, 12, 22, 5] };
export const swordsman = strip((p, f, back, b) => cloak(p, f, back, b, f > 1 && f < 8 && f % 2), (p, f, back, b) => {
  const [x0, y0, x1, y1] = BLADE[f] ?? (f >= 2 && f <= 7 ? [16, 14, 21, 7] : [17, 14, 19, 5]); p.rect(x0 - 1, y0 + b, 2, 2, 'st4'); blade(p, x0, y0 - 1 + b, x1, y1 + b);
  if (f === 9) for (const [x, y] of [[13, 1], [16, 2], [18, 3], [20, 5], [21, 6]]) { p.set(x, y + b, 'a3'); p.set(x + 1, y + b, 'a2'); }
  if (back && f < 8) p.rows(14, 12 + b, ['rr', 'rR', 'rr'], kh);
}, lie('plum', 'plum', 'a1', 'night', (p) => { p.rect(16, 20, 3, 1, 'st4'); }));

// ------------------------------------------------------------ плазмомётчик: тяжёлый костюм, баллон, труба на плече
const ph = { s: 'st1', S: 'st2', L: 'st4', k: 'st0', v: 'or', V: 'yeL', g: 'or', G: 'yeL', a: 'a1', A: 'a2', t: 'ru2', T: 'ru3' };
export const crossbow = strip((p, f, back, b) => {
  legs(p, f, 'st0', 'st1', 'st3', 1); const kick = f === 9 ? -2 : f === 10 ? -1 : 0;
  const tube = () => { const y = 9 + b, x = 9 + kick; if (back) { p.rows(x + 3, y - 1, ['.....Lk', '..SSSSk', 'SSSSSk.', 'kkkk...'], ph); return; } p.rows(x, y, ['kSSSSSSSSLLk', 'kSggSggSSLGk', '.kkkkkkkkkkk'], ph); };
  if (back) { tube(); p.rows(7, 10 + b, ['.AssssssA.', 'aassggssaa', 'assgGGgssa', '.ssgGGgss.', '.sssggsss.', '.kkkkkkkk.'], ph); p.rows(9, 5 + b, ['.SSSL.', 'SSSSSL', 'SSSSSS', 'sSSSSs', '.ssss.'], ph); return; }
  p.rows(7, 10 + b, ['.ASSSSSSA.', 'aASSSSSSAa', 'asSSSSSSsa', '.sSgSgSgs.', '.sSSSSSSs.', '.kkkkkkkk.'], ph); p.rows(9, 5 + b, ['.LLLw.', 'LLLLLw', 'LkkkkL', 'LkvVvk', '.LLLL.'], { ...ph, L: 'st3', w: 'st5' }); tube(); p.rect(12, 12 + b, 2, 1, 'st4');
}, (p, f, back, b) => { if (f === 9) p.rows(18, back ? 5 : 7 + b, ['.oo.', 'oyyo', 'oywy', 'oyyo', '.oo.'], { o: 'or', y: 'ye', w: 'white' }); if (f === 8) p.rows(19, back ? 6 : 9 + b, ['oy', 'yo'], { o: 'or', y: 'yeL' }); }, lie('st3', 'st1', 'a1', 'st0', (p) => p.set(9, 18, 'or')));

// ------------------------------------------------------------ рабочий: каска, жилет, гидроключ
const wh = { y: 'ye', Y: 'yeL', d: 'yeD', s: 'sk1', S: 'sk2', k: 'ink', g: 'cy', o: 'or', O: 'orL', j: 'st2', J: 'st3', a: 'a1', A: 'a2' };
export const villager = strip((p, f, back, b) => {
  legs(p, f, 'ru0', 'ru1', 'st1');
  if (back) p.rows(8, 11 + b, ['jjoooojj', 'jjoAAojj', '.ooYYoo.', '.oooooo.', '.jjjjjj.'], wh); else p.rows(8, 11 + b, ['jjoSSojJ', 'jjoAAojJ', '.oYjjYo.', '.oojjoo.', '.jjjjjj.'], wh);
  p.rows(9, 5 + b, back ? ['.yyYy.', 'yyyyYy', 'yyyyyy', 'dddddd', '.sssS.', '.ssss.'] : ['.yyYY.', 'yyyyYY', 'dddddd', 'sggkgg', '.sSSS.', '.sSSS.'], wh);
  const tool = { 8: [15, 11, 13, 3], 9: [16, 13, 21, 12], 10: [16, 14, 20, 18], 11: [16, 13, 20, 8] }[f];
  if (tool) { const [x0, y0, x1, y1] = tool; p.line(x0, y0 + b, x1, y1 + b, 'st4'); p.rect(x1 - 1, y1 - 1 + b, 3, 2, 'st5'); p.rect(x0 - 1, y0 + b, 2, 2, 'sk1'); if (f === 10) { p.set(22, 16, 'yeL'); p.set(23, 14, 'or'); p.set(22, 19, 'or'); } } else { p.rect(15, 13 + b, 2, 2, 'sk1'); p.line(8, 13 + b, 7, 15 + b, 'sk1'); }
}, undefined, lie('ye', 'or', 'a1', 'ru1'));

// ------------------------------------------------------------ Искра: розовые волосы, куртка, два бластера
const ih = { m: 'mg', M: 'mgL', d: 'mgD', s: 'sk1', S: 'sk2', k: 'ink', j: 'night', J: 'plum', l: 'haze', a: 'a1', A: 'a2', b: 'a3', e: 'cyL', w: 'white' };
function pistol(p, x, y) { p.rect(x, y, 5, 1, 'st5'); p.rect(x, y + 1, 2, 1, 'st1'); p.set(x + 4, y, 'cyL'); }
export const iskra = strip((p, f, back, b) => {
  legs(p, f, 'ink', 'night', 'mg'); const kick = f === 9 ? -1 : 0, second = f === 10 ? -1 : 0, fight = f >= 8 && f <= 11;
  if (back) { if (fight) { p.line(15 + kick, 11 + b, 20 + kick, 8 + b, 'st5'); p.line(6, 13 + b, 4, 11 + b, 'JJ' && 'plum'); } else p.line(16, 14 + b, 18, 17 + b, 'st4'); p.rows(8, 10 + b, ['.JJJJJJ.', 'JJjAAjJJ', 'JjjAAjjJ', '.jjAAjj.', '.jjjjjj.', '.aaaaaa.'], ih); p.rows(7, 3 + b, ['..mMm.m.', '.mmMMmm.', 'mmmMMMmm', 'dmmmmMmm', 'ddmmmmmd', '.ddmmmd.', '..dddd..'], ih); return; }
  p.rows(8, 10 + b, ['.JlSSlJ.', 'JJAssAlJ', 'JjAjjAjJ', '.jjAAjl.', '.jjjjjj.', '.aabbaa.'], ih); p.rows(7, 3 + b, ['..mMm.m.', '.mmMMMm.', 'mmMMMmMm', 'dmmSSSSm', 'dmkSSkSm', '.dSSSSS.', '..sSSs..'], ih);
  if (fight) { pistol(p, 16 + kick, 11 + b); p.rect(14 + kick, 11 + b, 2, 1, 'plum'); pistol(p, 14 + second, 14 + b); p.rect(12 + second, 14 + b, 2, 1, 'haze'); } else { p.line(16, 13 + b, 16, 14 + b, 'haze'); p.line(16, 15 + b, 19, 17 + b, 'st5'); p.set(19, 17 + b, 'cyL'); p.line(7, 13 + b, 7, 15 + b, 'plum'); p.line(6, 16 + b, 5, 18 + b, 'st4'); }
}, (p, f, back, b) => { const flash = (x, y) => p.rows(x, y - 1 + b, ['.m.', 'mwm', '.m.'], { m: 'mgL', w: 'white' }); if (f === 9) flash(back ? 20 : 20, back ? 7 : 11); if (f === 10 && !back) flash(18, 14); }, lie('mg', 'night', 'a2', 'ink'));
