// Стоящие: люди, которых место собрало неправильно. Они безвредны: просто стоят и молчат. Крови и ран нет — только ошибки в пропорциях.
// Здесь ткань, лица и волосы, а тела собраны в folk.js.
import { ASH, buttons, DARK, eye, fabric, flesh, fringe, KNIT, mane, PALE, piece, SHIRT, shoe, SKIN, SKIRT, sleeve, SUIT, visage } from './cloth.js';
import { blend, crease, dice, dusk, fill, form, hair, ink, line, oval, path, stitch, threads } from './kit.js';

const neck = (id, seed, S) => flesh(id, seed, S, 40, 110, (g) => { for (let k = 0; k < 7; k++) crease(g, [[-4, 10 + k * 15], [20, 16 + k * 15], [44, 9 + k * 15]], 1.8, S, 0.8); for (const x of [13, 25]) crease(g, [[x, -4], [x + 2, 50], [x - 1, 114]], 2, S, 0.8); });
const back = (id, seed, C) => piece(id, 108, 200, (g, w, h) => { const r = dice(seed); fabric(g, r, C, w, h); line(g, [[-4, 34], [54, 40], [112, 34]], C.deep, 1.5); stitch(g, [[-4, 37], [54, 43], [112, 37]], C.light, 0.7); crease(g, [[54, 44], [56, 110], [54, 190]], 2.6, C, 0.8); });
const ODD = [
  /** Долгий: шея тянется вбок, руки почти до пола. */
  () => [
    piece('front', 108, 200, (g, w, h) => { const r = dice(601); fabric(g, r, SHIRT, w, h); line(g, [[54, 0], [55, 100], [54, 204]], SHIRT.shade, 1.6); buttons(g, 62, [44, 84, 124, 164], SHIRT.light, 2.4); const tie = path([[48, -4, 1], [61, -4, 1], [59, 14], [68, 128], [56, 152, 1], [44, 128], [50, 14]]); form(g, tie, { ...KNIT, base: '#59372b' }, { d: 3 }); threads(g, tie, [40, -4, 70, 156], '#c0a080', { step: 5, a: 0.4, w: 1 }); for (const s of [-1, 1]) form(g, path([[54, 2, 1], [54 + s * 22, -10, 1], [54 + s * 27, 12, 1], [54 + s * 9, 20, 1]]), SHIRT, { d: 3 }); }),
    back('back', 603, SHIRT), sleeve('sleeve', 605, SHIRT, 46, 230, [0.4, 0.8], { cuff: 1 }), sleeve('leg', 607, SUIT, 56, 250, [0.2, 0.5, 0.86]), neck('neck', 609, SKIN), flesh('skin', 611, SKIN, 60, 90),
    visage('face', 613, SKIN, (g) => { eye(g, -12, -2, 5, 6.5); eye(g, 13, 4, 6.5, 8.5, 0.2); crease(g, [[0, 4], [-3, 16], [4, 19]], 2, SKIN); line(g, [[-13, 30], [0, 27], [15, 31]], '#4a2a20', 1.6); }), fringe('hairF', 615, DARK, -28, 3), mane('hairB', 617, DARK, 26),
  ],
  /** Смазанная: лицо стекло вниз, как мокрая краска. */
  () => [
    piece('front', 108, 190, (g, w, h) => { const r = dice(733); fabric(g, r, KNIT, w, h); line(g, [[54, 0], [53, 96], [54, 194]], KNIT.line, 1.8); buttons(g, 61, [30, 62, 94, 126, 158], '#d8c49a', 3.6); for (let y = 172; y < 194; y += 3) line(g, [[-4, y], [54, y + 2], [112, y]], KNIT.shade, 0.9); for (const x of [22, 84]) { form(g, path([[x - 13, 112, 1], [x + 13, 112, 1], [x + 12, 140], [x - 12, 140]]), KNIT, { d: 3 }); line(g, [[x - 13, 117], [x + 13, 117]], KNIT.deep, 1); } }),
    back('back', 735, KNIT), sleeve('sleeve', 737, KNIT, 46, 170, [0.5], { cuff: 1 }), piece('skirt', 130, 190, (g, w, h) => { const r = dice(739); fabric(g, r, SKIRT, w, h); for (let k = 0; k < 9; k++) crease(g, [[8 + k * 14, 0], [6 + k * 14.5, 100], [4 + k * 15, 194]], 2.6, SKIRT, 0.8); line(g, [[-4, 182], [134, 182]], SKIRT.deep, 1.4); }, 0.9), flesh('skin', 741, PALE, 60, 90), flesh('leg', 743, PALE, 40, 180),
    // лицо длиннее головы: глаза и рот вытянуты
    { id: 'face', box: [-46, -72, 46, 154], q: 1.2, paint(g) {
      const r = dice(745), S = PALE; fill(g, path([[-90, -110, 1], [90, -110, 1], [90, 200, 1], [-90, 200, 1]]), S.base); for (let k = 0; k < 26; k++) { const x = -40 + r() * 80, y = -30 + r() * 100; crease(g, [[x, y], [x - x * 0.25, y + 46], [x - x * 0.6, y + 100]], 1.5 + r() * 1.6, S, 0.6); } for (const s of [-1, 1]) dusk(g, s * 40, 40, 16, 70, S.shade, 0.6);
      for (const [x, y, w, l] of [[-18, -8, 7, 44], [20, 18, 9, 62]]) { const p = path([[x, y - w], [x + w, y], [x + w * 0.4, y + l * 0.5], [x + 1, y + l], [x - w * 0.5, y + l * 0.5], [x - w, y]]); dusk(g, x, y, w * 2.4, w * 2, '#4b3226', 0.6); fill(g, p, blend(g, 0, y - w, 0, y + l, '#17100b', '#3a271d', '#8d765e')); fill(g, oval(x - 2, y - 2, 1.6), 'rgba(235,225,200,0.75)'); }
      const p = path([[-14, 70], [0, 64], [14, 72], [10, 102], [3, 128], [-5, 102]]); fill(g, p, blend(g, 0, 64, 0, 128, '#2a1610', '#4b2e22', '#9a8068')); ink(g, p, '#5a3a2c', 1);
    } }, fringe('hairF', 747, ASH, -12, 17), mane('hairB', 749, ASH, 196),
  ],
  /** Двое: из одного пиджака выросли двое, у второго лица нет. */
  () => [
    piece('front', 140, 216, (g, w, h) => {   // слева на рисунке — ворот первого, справа — второго
      const r = dice(811); fabric(g, r, SUIT, w, h); for (const [x, s] of [[46, 0], [100, 6]]) { form(g, path([[x - 17, -8, 1], [x + 17, -8, 1], [x + 2, 92 + s, 1]]), SHIRT, { d: 4 }); for (const q of [-1, 1]) { const p = path([[x + q * 16, -8, 1], [x + q * 27, 20, 1], [x + q * 21, 32, 1], [x + 2, 96 + s, 1]]); form(g, p, SUIT, { d: 4 }); line(g, [[x + q * 15, -8], [x + 2, 94 + s]], SUIT.light, 0.8); } line(g, [[x + 2, 94 + s], [x + 4, 150], [x + 3, h + 4]], SUIT.line, 1.8); buttons(g, x + 11, [118, 150], SUIT.light, 3.2); }
      form(g, path([[42, -6, 1], [51, -6, 1], [54, 70, 1], [48, 76, 1]]), { ...KNIT, base: '#3e4a4c' }, { d: 2 }); stitch(g, [[75, -4], [73, 90], [76, h + 4]], '#a89c84', 1.7, [7, 5]); }),
    back('back', 813, SUIT), sleeve('sleeve', 815, SUIT, 50, 200, [0.4, 0.75], { cuff: 1 }), sleeve('leg', 817, SUIT, 54, 250, [0.25, 0.55, 0.86]), neck('neck', 819, SKIN), neck('neck2', 821, PALE), flesh('skin', 823, SKIN, 50, 70), flesh('skin2', 825, PALE, 50, 70),
    visage('face', 827, SKIN, (g) => { eye(g, -14, -4, 6, 7); eye(g, 13, -4, 6, 7); eye(g, 1, -22, 4, 5); crease(g, [[0, 4], [-4, 17], [4, 20]], 2, SKIN); line(g, [[-14, 31], [0, 34], [14, 30]], '#4a2a20', 1.7); }),
    visage('face2', 829, PALE, (g) => { for (const x of [-13, 13]) dusk(g, x, -4, 12, 9, PALE.deep, 0.5); crease(g, [[-14, 26], [0, 30], [14, 26]], 2, PALE, 0.8); crease(g, [[0, -2], [-2, 14]], 3, PALE, 0.6); }), fringe('hairF', 831, DARK, -26, 5), mane('hairB', 833, DARK, 28), fringe('hairF2', 835, ASH, -24, 5), mane('hairB2', 837, ASH, 28),
  ],
  /** Сложенный: голова висит вверх подбородком на груди, плечи выше неё. */
  () => {
    const braces = (g, x, x2) => { const p = path([[x - 6, -6, 1], [x + 6, -6, 1], [x2 + 6, 266, 1], [x2 - 6, 266, 1]]); form(g, p, { ...KNIT, base: '#5a3d30' }, { d: 3 }); stitch(g, [[x - 3, -4], [x2 - 3, 262]], '#c8b08a'); };
    return [
      piece('front', 116, 256, (g, w, h) => { const r = dice(929); fabric(g, r, SHIRT, w, h); line(g, [[58, 0], [58, h]], SHIRT.shade, 1.5); for (const x of [26, 90]) braces(g, x, x); buttons(g, 58, [196, 226], SHIRT.light, 2.6); dusk(g, 58, 120, 50, 66, '#2b2618', 0.4); }),
      piece('back', 116, 256, (g, w, h) => { const r = dice(931); fabric(g, r, SHIRT, w, h); braces(g, 26, 58); braces(g, 90, 58); }), sleeve('sleeve', 933, SHIRT, 48, 150, [0.6], { cuff: 1 }), sleeve('leg', 935, KNIT, 58, 270, [0.3, 0.55, 0.86]), neck('neck', 937, PALE), flesh('skin', 939, PALE, 60, 90),
      visage('face', 941, PALE, (g) => { eye(g, -14, -4, 6.5, 8); eye(g, 14, -2, 6.5, 8); crease(g, [[0, 6], [-4, 18], [4, 21]], 2, PALE); const p = path([[-17, 32], [0, 28], [17, 32], [10, 38], [-10, 38]]); fill(g, p, '#2a1610'); ink(g, p, '#5a3a2c', 1); }),
      // волосы свисают с перевёрнутой головы: корни внизу рисунка
      { id: 'hang', box: [-46, -124, 46, -10], q: 1.1, paint(g) { const r = dice(943); fill(g, path([[-80, -56, 1], [80, -56, 1], [80, 20, 1], [-80, 20, 1]]), DARK.low); for (const pass of [1, 0]) for (let k = -7; k <= 7; k++) { const x = (k + pass * 0.5) * 6.4, t = -104 - r() * 16; hair(g, [[x, 6], [x + (r() - 0.5) * 3, -40], [x + (r() - 0.5) * 6, -76], [x + (r() - 0.5) * 9, t]], 7.6, DARK, r, { lw: 0.8, n: 5, tone: pass, start: 1, belly: 0.3 }); } } },
    ];
  },
];
/** По двое на листе: так они чётче. */
export const parts = (page) => [page * 2, page * 2 + 1].flatMap((i) => ODD[i]().map((p) => ({ ...p, id: `odd${i}.${p.id}` }))).concat(shoe('shoe'));
