// Места: обстановка, стены, полы и предметы. Здесь только «что где стоит»; что с этим делают — в sim.js, как рисуется — в draw.js.
import { H, builder, corner } from './build.js';
import { UP } from './floors.js';

function yard() {
  const k = builder(), W = 430, D = 330;
  k.floor(0, 0, W, D, 0, 'asphalt');
  k.box(0, 40, 0, W, 46, 1, 'paving').box(0, 84, 0, W, 4, 3, 'kerb', { low: true, tag: 'kerb' });
  // дом: стена с проёмом, над дверью козырёк
  const wall = (x, w) => k.box(x, 0, 0, w, 40, 190, 'brick').box(x, 40, 0, w, 1, 12, 'plinth');
  wall(0, 290); wall(338, W - 338); k.box(290, 0, 54, 48, 40, 136, 'brick').box(290, 0, 0, 48, 2, 54, 'dark').wall(0, 0, 290, 41).wall(338, 0, W, 41).wall(290, -10, 338, 0);
  k.box(280, 41, 56, 68, 20, 4, 'plinth').box(292, 38, 0, 44, 3, 2, 'kerb', { low: true, tag: 'sill' });
  for (const z of [30, 86, 142]) for (let x = 18; x < W - 30; x += 54) { if (x > 250 && x < 345 && z < 60) continue; k.box(x, 40, z, 30, 1, 30, 'frame').box(x + 2, 41, z + 2, 12, 0.6, 26, (x + z) % 5 ? 'glass' : 'lit').box(x + 16, 41, z + 2, 12, 0.6, 26, 'glass').box(x - 2, 40, z - 3, 34, 4, 2, 'plinth'); }
  // клумба с петуниями
  k.box(285, 144, 0, 60, 44, 6, 'kerb', { solid: true, tag: 'bed' }).box(288, 147, 5, 54, 38, 2.5, 'soil'); for (let i = 0; i < 26; i++) k.box(291 + ((i * 37) % 47), 150 + ((i * 23) % 31), 7, 4, 4, 3 + (i % 3), i % 4 ? (i % 2 ? 'petal' : 'petal2') : 'leaf');
  // лавочка, урна, столб с объявлениями
  k.box(222, 50, 6, 44, 11, 2, 'wood', { solid: true }).box(222, 48, 11, 44, 2, 8, 'wood').box(225, 52, 0, 3, 7, 6, 'iron').box(260, 52, 0, 3, 7, 6, 'iron').box(208, 50, 0, 8, 8, 10, 'iron', { solid: true });
  k.box(398, 96, 0, 5, 5, 84, 'pole', { solid: true }).box(397, 101, 26, 7, 0.6, 9, 'paper').box(397, 101, 38, 7, 0.6, 7, 'paper');
  // дерево и песочница
  k.box(120, 108, 0, 7, 7, 40, 'bark', { solid: true }); for (const [x, y, z, s] of [[104, 92, 38, 38], [98, 100, 48, 30], [114, 90, 56, 26], [108, 98, 66, 22]]) k.box(x, y, z, s, s, s * 0.6, 'leaf');
  k.box(26, 118, 0, 54, 4, 5, 'wood', { solid: true }).box(26, 160, 0, 54, 4, 5, 'wood', { solid: true }).box(26, 122, 0, 4, 38, 5, 'wood', { solid: true }).box(76, 122, 0, 4, 38, 5, 'wood', { solid: true }).box(30, 122, 0, 46, 38, 2, 'sand');
  // грузовик: кабина, кузов, трап
  k.box(18, 210, 6, 40, 70, 40, 'truck', { solid: true }).box(57.5, 217, 27, 1, 56, 14, 'glass').box(24, 280, 27, 24, 0.6, 14, 'glass').box(60, 210, 8, 82, 70, 8, 'iron');
  for (const x of [28, 116]) for (const y of [208, 274]) k.box(x, y, 0, 16, 7, 13, 'tyre');
  k.box(60, 210, 16, 82, 3, 7, 'truck').box(60, 277, 16, 82, 3, 7, 'truck').box(60, 213, 16, 3, 64, 7, 'truck').wall(58, 202, 192, 214).wall(58, 276, 192, 288).wall(52, 210, 65, 280);
  k.floor(62, 210, 142, 280, 16).stairs(142, 214, 192, 276, 'x', 16, 0, 25, 'wood');
  // край двора
  for (let x = 4; x < W; x += 14) k.box(x, D - 4, 0, 3, 3, 9, 'iron'); k.box(0, D - 4, 9, W, 3, 2, 'iron');
  k.wall(-20, -20, 0, D + 20).wall(W, -20, W + 20, D + 20).wall(-20, D - 5, W + 20, D + 20);
  k.item('box', 212, 292).item('box', 228, 300).item('brick', 356, 192);
  return Object.assign(k.L, { size: [W, D], start: { x: 100, y: 245, a: Math.PI }, spawn: [[206, 236], [206, 258], [224, 246], [224, 226]], exit: (p) => p.y < 34 && p.x > 288 && p.x < 340, songs: ['boxes', 'petunias', 'brick'], air: 'yard',
    door: { x0: 290, y0: 34, x1: 338, y1: 42, at: [314, 52], r: 34 }, gran: [244, 56], cut: 190 });
}

function stairs() {
  const k = builder();
  k.floor(190, 190, 390, 330, 0, 'tile').floor(180, 84, 300, 190, 0, 'tile');
  k.stairs(300, 90, 384, 190, 'y', 50, 0, 10, 'step').floor(290, 0, 384, 90, 50, 'tile2', 50);
  k.stairs(190, 0, 290, 84, 'x', 100, 50, 10, 'step').floor(96, 0, 190, 90, 100, 'tile2', 100);
  k.stairs(96, 90, 180, 190, 'y', 100, 150, 10, 'step').floor(96, 190, 180, 284, 150, 'tile2', 150).stairs(96, 284, 180, 332, 'y', 150, 174, 5, 'step');
  // задние стены: снизу краска, сверху побелка
  const back = (x, w, z) => k.box(x, -8, 0, w, 8, z + 26, 'paint').box(x, -8, z + 26, w, 8, H - 26, 'chalk'), side = (y, d, z) => k.box(88, y, 0, 8, d, z + 26, 'paint').box(88, y, z + 26, 8, d, H - 26, 'chalk');
  back(290, 100, 50); for (let i = 0; i < 5; i++) back(270 - i * 20, 20, 60 + i * 10); back(88, 102, 100); side(0, 90, 100); for (let i = 0; i < 5; i++) side(90 + i * 20, 20, 110 + i * 10); side(190, 94, 150); for (let i = 0; i < 4; i++) side(284 + i * 12, 12, 150 + i * 6);
  k.wall(80, -20, 400, 0).wall(80, -20, 96, 300).wall(384, -20, 400, 190).wall(390, 180, 410, 340).wall(180, 330, 400, 350).wall(176, 194, 190, 340).wall(90, 332, 190, 348);
  // перила: слева от первого марша, снизу от второго, справа от третьего
  const rail = (x, y, z) => k.box(x, y, z, 2, 2, 13, 'iron').box(x - 0.5, y - 0.5, z + 13, 3, 3, 2, 'wood'), bar = (x, y, z, w, d) => k.box(x, y, z + 13, w, d, 2, 'wood');
  for (let i = 0; i < 48; i++) { const u = i / 48; bar(299, 90 + 98 * u, 49.5 - 50 * u, 2.4, 2.6); bar(190 + 98 * u, 84, 99.5 - 50 * u, 2.6, 2.4); bar(180, 90 + 100 * u, 99.5 + 50 * u, 2.4, 2.6); } bar(180, 190, 150, 2.4, 92);
  for (let i = 0; i <= 12; i++) { const u = i / 12; rail(299, 90 + 98 * u, 50 - 50 * u); rail(190 + 98 * u, 84, 100 - 50 * u); rail(180, 90 + 100 * u, 100 + 50 * u); }
  for (let i = 1; i < 8; i++) { rail(180, 190 + i * 13, 150); if (i < 5) k.box(384, i * 22, 50, 3, 3, 10, 'iron'); } k.box(384, 0, 60, 3, 90, 2, 'wood'); k.box(384, 0, 0, 3, 190, 8, 'plinth').box(190, 328, 0, 200, 3, 6, 'plinth').box(388, 190, 0, 3, 140, 6, 'plinth');
  k.wall(292, 88, 300, 194).wall(190, 84, 292, 92).wall(180, 88, 188, 200);
  // почтовые ящики, батарея, квартирные двери, окно
  k.box(196, 188, 0, 100, 3, 4, 'plinth'); for (let i = 0; i < 5; i++) k.box(182.5, 100 + i * 15, 22, 2, 12, 9, 'mail').box(182.5, 100 + i * 15, 34, 2, 12, 9, 'mail');
  k.box(308, 0, 58, 26, 4, 14, 'chalk').box(344, 0, 74, 30, 1, 32, 'frame').box(346, 1, 76, 12, 0.6, 28, 'lit').box(360, 1, 76, 12, 0.6, 28, 'lit');
  k.box(116, 0, 100, 30, 1, 46, 'dark').box(96, 28, 100, 1.4, 28, 46, 'door2').box(97.5, 50, 121, 1, 3, 3, 'brass').box(152, 0, 124, 18, 1, 12, 'paper');
  // лифт на верхней площадке
  k.box(96, 206, 150, 1.4, 58, 50, 'iron').box(96, 270, 172, 1.6, 6, 8, 'iron');
  k.box(212, 100, 0, 22, 22, 9, 'pot').box(217, 105, 9, 12, 12, 12, 'leaf').box(213, 109, 17, 20, 5, 8, 'leaf');
  k.item('sled', 336, 204, 0.4).item('bike', 366, 26, 0.2).item('bike', 214, 222, 1.4);
  return Object.assign(k.L, { size: [400, 340], start: { x: 262, y: 290, a: Math.PI / 2 }, spawn: [[262, 250], [242, 256], [282, 256], [262, 234]], exit: (p, f) => f.lift && p.y > 264 && p.x < 180, songs: ['left', 'third', 'going'], air: 'stairs',
    near: { at: [134, 16], r: 32, wall: { x0: 112, y0: 0, x1: 117, y1: 30 } }, call: { at: [102, 272], r: 26 }, lift: { x: 98, y: 235, z: 150, a: 0 }, cut: 0 });
}

/** Третий этаж: снизу вверх по маршу на площадку с квартирами, оттуда вдоль стены и ещё на полэтажа. */
function pram() {
  const k = builder(); corner(k, 88, { paint: 'paint2', low: 'tile3', top: 'tile4' }); k.floor(-40, 148, 0, 184, 50);
  k.box(204, 85, 33, 6, 5, 5, 'pot').box(203, 84.5, 38, 8, 6, 6, 'leaf').box(232, 85, 33, 6, 5, 5, 'pot').box(231, 84.5, 38, 8, 6, 9, 'petal');
  // площадка: окно, лифт, квартиры, коврики, обувь, рисунки на стене
  k.box(14, 0, 50, 58, 1.4, 50, 'iron').box(80, 0, 72, 6, 1.6, 8, 'iron');
  k.box(0, 148, 50, 1, 36, 48, 'dark').box(4, 152, 50, 16, 28, 0.7, 'mat').box(0, 222, 50, 1.4, 30, 46, 'door2').box(1.5, 246, 71, 1, 3, 3, 'brass').box(4, 224, 50, 14, 26, 0.7, 'mat2');
  k.box(0, 104, 80, 1, 12, 14, 'paper').box(0, 122, 76, 1, 14, 11, 'cream').box(1, 125, 79, 0.4, 5, 5, 'red').box(1, 107, 84, 0.4, 5, 5, 'blue').box(0, 194, 78, 1, 11, 13, 'cream').box(1, 197, 82, 0.4, 5, 4, 'mint');
  k.box(3, 188, 50, 7, 4, 3, 'red').box(3, 194, 50, 7, 4, 3, 'red').box(3, 202, 50, 9, 4, 4, 'boot').box(3, 208, 50, 9, 4, 4, 'boot');
  // лыжи у стены, ящик с картошкой
  k.box(381, 316, 0, 12, 18, 13, 'wood', { solid: true }).box(383, 319, 13, 8, 12, 2, 'soil'); for (const y of [112, 118]) k.box(89, y, 0, 1.4, 3, 46, 'red').box(90.4, y, 18, 0.6, 3, 4, 'iron');
  k.item('bunny', 24, 266, 0.6); k.L.items.at(-1).hid = 1;
  return Object.assign(k.L, { size: [400, 340], start: { x: 262, y: 146, a: 0 }, spawn: [[218, 160], [230, 196], [262, 196], [286, 196]], exit: (p, f) => f.gone && p.x > 268 && p.y < 84, songs: ['way', 'rabbit', 'order'], air: 'stairs',
    lift: { x: 43, y: 2, z: 50, a: Math.PI / 2 }, mom: { door: { y: 148, w: 36, z: 50 }, way: [[50, 166], [50, 242], [224, 242], [352, 242], [352, 66]] } });
}

// Дорога обратно: те же этажи, только сверху вниз. Поэтому здесь лишь то, что меняется: откуда, куда, песни, свет и чем заняты соседи.
const NIGHT = { light: [0.82, 0.86, 1.08], dark: 0.8 }, right = [[115, 28], [115, 72], [222, 28], [222, 72]], hall = { start: { x: 170, y: 50, a: 0 }, spawn: right, exit: (p) => p.y > 236 && p.z < 1 }, lamp = [[250, 40, 100, 130, 1.4], [350, 180, 70, 110, 1.1]];
const swap = (o) => ({ start: { x: o.start.y, y: o.start.x, a: Math.PI / 2 - o.start.a }, spawn: o.spawn.map(([x, y]) => [y, x]), exit: (p) => o.exit({ ...p, x: p.y, y: p.x }) }), lamps = (l) => l.map(([x, y, ...q]) => [y, x, ...q]);
const DOWN = {
  hush2: () => ({ ...UP.hush(true), ...hall, exit: (p, f) => f.asleep && hall.exit(p), songs: ['down'], light: [0.8, 0.8, 1.06] }),
  party2: () => ({ ...UP.party(true), start: { x: 104, y: 42, a: Math.PI }, spawn: [[150, 24], [150, 62], [60, 80], [36, 40]], exit: (p) => p.x > 300 && p.z < 1, songs: ['down'], light: [0.86, 0.84, 1.02] }),
  sofa2: () => { const L = UP.sofa(); return { ...L, ...swap({ ...hall, start: { x: 170, y: 28, a: 0 }, spawn: [[115, 16], [115, 42], [222, 16], [222, 42]] }), songs: ['gravity'], ...NIGHT, lamps: lamps(lamp), sofa: { ...L.sofa, way: [...L.sofa.way].reverse(), rest: -1 } }; },
  flood2: () => ({ ...UP.flood(true), start: { x: 42, y: 60, a: Math.PI / 2 }, spawn: [[24, 104], [62, 104], [84, 60], [84, 30]], exit: (p) => p.y > 236 && p.z < 1, songs: ['gravity'], ...NIGHT, lamps: [[40, 60, 100, 120, 1.4], [240, 100, 80, 120, 1], [150, 260, 60, 130, 1]] }),
  ded2: () => ({ ...UP.ded(), ...hall, exit: (p, f) => f.played && hall.exit(p), songs: ['encore', 'waltz'], ...NIGHT, lamps: lamp }),
  pram2: () => { const L = pram(); return { ...L, items: [], start: { x: 246, y: 42, a: Math.PI }, spawn: [[284, 24], [284, 62], [206, 20], [206, 66]], exit: (p, f) => f.gone && p.z < 1 && p.y > 200, songs: ['encore'], ...NIGHT, lamps: [[40, 160, 100, 130, 1.4], [300, 200, 80, 140, 1.1], [240, 40, 150, 90, 1]], mom: { ...L.mom, way: [[352, 66], [352, 242], [224, 242], [50, 242], [50, 166], [-16, 166]] } }; },
  stairs2: () => ({ ...stairs(), items: [{ kind: 'bike', x: 366, y: 26, a: 0.2 }], start: { x: 138, y: 228, a: -Math.PI / 2 }, spawn: [[116, 272], [160, 272], [116, 178], [160, 178]], call: null, ride: { at: [102, 272], r: 26 }, near: null, exit: (p) => p.z < 1 && p.y > 262 && p.x > 200, songs: ['home'], ...NIGHT, lamps: [[130, 230, 205, 100, 1.4], [340, 40, 110, 110, 1.2], [280, 240, 60, 130, 1.1]] }),
  yard2: () => ({ ...yard(), items: [{ kind: 'box', x: 212, y: 296, a: 0 }], start: { x: 314, y: 62, a: -Math.PI / 2 }, spawn: [[284, 66], [344, 66], [300, 108], [330, 108]], door: null, gran: null, gran0: [244, 57], exit: (p, f) => f.bye, songs: ['home'], light: [0.76, 0.8, 1.08], dark: 0.75, lamps: [[314, 60, 60, 90, 2], [120, 245, 60, 110, 1.4], [400, 110, 70, 90, 1.2]], load: { x0: 60, x1: 140, at: [152, 245], r: 34 } }),
};
export const PLACES = ['yard', 'stairs', 'pram', ...Object.keys(UP), ...Object.keys(DOWN)];
const made = {}, make = { yard, stairs, pram, ...UP, ...DOWN };
/** Обратная ли это дорога: там с нами хозяйка и кот. */
export const homeward = (id) => id in DOWN;
export const level = (id) => (made[id] ||= make[id]());
/** Высота пола в точке. */
export function ground(L, x, y) {
  let z = -Infinity; for (const f of L.floors) { if (x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) continue; const u = f.axis === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (y - f.y0) / (f.y1 - f.y0); z = Math.max(z, f.a + (f.b - f.a) * u); } return z === -Infinity ? 0 : z;
}
