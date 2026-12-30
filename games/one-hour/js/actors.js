// Кто и что движется: рояль, грузчики, баба Нюра, хозяйка, сосед, вещи. Каждая фигура собрана из брусков и шаров в своих осях:
// x — вперёд, y — вбок, z — вверх.
import { figure } from './draw.js';
import { ground, level } from './levels.js';
import { SLOTS, above, momAt } from './sim.js';

/** Облик грузчиков: одежда, голова и что на ней. tone — цвет метки игрока. */
export const LOOKS = [
  { top: 'red', legs: 'jean', skin: 'skin', hair: null, wide: 1.18, extra: 'moustache', tone: '#d9826c' },
  { top: 'mint', legs: 'mint', skin: 'skin', hair: 'ginger', wide: 0.95, extra: 'tail', tone: '#8fc9b1' },
  { top: 'ochre', legs: 'navy', skin: 'skin2', hair: 'hair', wide: 0.9, extra: 'beanie', tone: '#e0b562' },
  { top: 'blue', legs: 'navy', skin: 'skin', hair: 'grey', wide: 1.05, extra: 'cap', tone: '#8ca3d0' },
];
const NPC = { gran: { top: 'lilac', legs: 'pink', skin: 'skin', hair: 'grey', wide: 1.15, extra: 'scarf' }, near: { top: 'white', legs: 'blue', skin: 'skin2', hair: 'hair', wide: 1.05, extra: 'none' }, mom: { top: 'ochre', legs: 'navy', skin: 'skin', hair: 'hair', wide: 0.95, extra: 'bun' }, host: { top: 'pink', legs: 'pink', skin: 'skin', hair: 'ginger', wide: 1.1, extra: 'curlers' },
  ded: { top: 'moss', legs: 'soot', skin: 'skin', hair: 'white', wide: 1, extra: 'beard' }, mop: { top: 'white', legs: 'jean', skin: 'skin', hair: null, wide: 1.2, extra: 'none' }, nan: { top: 'plum', legs: 'lilac', skin: 'skin', hair: 'white', wide: 1.05, extra: 'bunw' }, sis: { top: 'mint', legs: 'teal', skin: 'skin', hair: 'ginger', wide: 1.1, extra: 'curlers' },
  sofa1: { top: 'orange', legs: 'orange', skin: 'skin2', hair: 'hair', wide: 1.15, extra: 'capo' }, sofa2: { top: 'orange', legs: 'orange', skin: 'skin', hair: 'ginger', wide: 1.05, extra: 'capo' },
  bday: { top: 'red', legs: 'soot', skin: 'skin', hair: 'hair', wide: 1.12, extra: 'crown' }, g1: { top: 'blue', legs: 'navy', skin: 'skin2', hair: 'eye', wide: 1, extra: 'cone' }, g2: { top: 'pink', legs: 'plum', skin: 'skin', hair: 'ochre', wide: 0.9, extra: 'cone' }, g3: { top: 'mint', legs: 'jean', skin: 'skin', hair: 'ginger', wide: 1.05, extra: 'cone' }, g4: { top: 'ochre', legs: 'soot', skin: 'skin2', hair: 'hair', wide: 0.95, extra: 'cone' } };
const SLEEPY = ['g2', 'bday', 'g3'];

/** Лицо: глаза на шаре головы, blink — моргает ли. */
const face = (blink) => (x, y, z) => (x > 2.6 && Math.abs(Math.abs(y) - 1.9) < 0.7 && z > (blink ? 0.7 : 0.1) && z < (blink ? 1.2 : 1.9) ? 'eye' : 0);
/** Человек. pose: walk — фаза шага, hands — точки, где руки (в мире), sit, down — упал, phone — трубка у уха, effort — тянет. */
export function person(look, x, y, z, a, pose = {}, k = 1) {
  const o = typeof look === 'number' ? LOOKS[look] : NPC[look], w = o.wide, down = pose.down ? 1 : 0, f = down ? figure(x, y, z + 3 * k, a, k, 0, 2.6) : figure(x, y, z, a, k, 0, 0), s = Math.sin((pose.walk || 0) * 0.24), bob = pose.still ? 0 : Math.abs(s) * 0.7, lean = pose.effort ? 1.6 : 0, sit = pose.sit ? -4 : 0;
  for (const e of [-1, 1]) { const g = s * e * 3.4 * (pose.still ? 0 : 1); if (sit) f.rod([0, e * 2, 4.6], [6, e * 2, 4.6], 3.4, o.legs).rod([6, e * 2, 4], [6, e * 2, 0.8], 3, o.legs).box(7, e * 2, 0.8, 4.4, 3, 1.8, 'boot'); else f.rod([0, e * 2.3, 8], [g, e * 2.3, 2], 3.6 * w, o.legs).box(g + 0.8, e * 2.3, 0.9, 5, 3.4, 2, pose.socks ? 'white' : 'boot'); }
  const b = 8 + bob + sit; f.ball(lean * 0.5, 0, b + 4, 7.6 * w, 9.6 * w, 11.5, o.top).box(lean * 0.4, 0, b + 1.4, 6.4 * w, 8 * w, 4.4, o.legs);
  const hz = b + 13.2, hx = lean; f.ball(hx, 0, hz, 9.4, 9.6, 9.8, o.skin, face(pose.blink)); if (o.hair) f.ball(hx - 0.9, 0, hz + 0.9, 9.6, 10.3, 9.9, o.hair, undefined); if (o.hair) f.ball(hx + 0.9, 0, hz - 0.5, 9.2, 9, 8.6, o.skin, face(pose.blink));
  if (o.extra === 'moustache') f.box(hx + 4.6, 0, hz - 0.9, 1.8, 5.2, 1.5, 'hair').ball(hx - 0.3, 0, hz - 1.2, 9.6, 10.4, 5, 'hair').ball(hx + 0.5, 0, hz - 0.3, 9.6, 9.4, 9, 'skin', face(pose.blink));
  if (o.extra === 'tail') f.ball(hx - 5.6, 0, hz + 1 - Math.abs(s) * 0.8, 5, 4, 6.4, 'ginger').box(hx, 0, hz + 3.2, 9.8, 10.4, 1.4, 'red'); if (o.extra === 'beanie') f.ball(hx - 0.4, 0, hz + 2.6, 10.4, 10.8, 7.4, 'red').ball(hx - 0.6, 0, hz + 6.9, 2.8, 2.8, 2.8, 'white').box(-4.8, 0, b + 4.4, 3.4, 7, 8, 'navy');
  if (o.extra === 'bun') f.ball(hx - 3.4, 0, hz + 5, 5.4, 5.4, 5, 'hair').box(hx - 2.4, 0, hz + 3.4, 3, 4, 1.2, 'mint'); if (o.extra === 'bunw') f.ball(hx - 3.6, 0, hz + 4.6, 5, 5, 4.6, 'white').box(hx + 4.6, 0, hz + 0.6, 0.8, 7, 0.8, 'iron');
  if (o.extra === 'beard') f.ball(hx + 2.6, 0, hz - 3.4, 5.6, 6.6, 5.4, 'white').box(hx + 4.7, 0, hz - 1.2, 1.4, 4.6, 1.3, 'white').ball(hx - 0.3, 0, hz + 3.4, 10.4, 10.8, 3.6, 'soot').ball(hx + 1.4, 0, hz + 4.6, 8, 9.4, 2, 'soot');
  if (o.extra === 'cone' || o.extra === 'crown') { if (o.extra === 'cone') for (let i = 0; i < 4; i++) f.ball(hx - 0.4, 0, hz + 5 + i * 2.1, 5.8 - i * 1.5, 5.8 - i * 1.5, 3, i % 2 ? 'white' : 'pink'); else { f.box(hx - 0.2, 0, hz + 5, 8, 8, 2.4, 'gold'); for (const [x, y] of [[3.2, 3.2], [3.2, -3.2], [-3.4, 3.2], [-3.4, -3.2], [3.4, 0]]) f.box(hx + x, y, hz + 7, 1.6, 1.6, 2.4, 'gold'); } }
  if (o.extra === 'capo') f.ball(hx - 0.2, 0, hz + 3, 10.6, 10.8, 5.6, 'orange').box(hx + 5, 0, hz + 2.4, 4.4, 7, 1.1, 'orange');
  if (o.extra === 'cap') f.ball(hx - 0.2, 0, hz + 3, 10.6, 10.8, 5.6, 'navy').box(hx + 5, 0, hz + 2.4, 4.4, 7, 1.1, 'navy'); if (o.extra === 'scarf') f.ball(hx - 0.8, 0, hz + 0.6, 10.4, 11, 11, 'red').ball(hx + 1.2, 0, hz - 0.3, 9, 8.4, 8.4, 'skin', face(pose.blink)).ball(hx + 4, 0, hz - 5.2, 3, 3, 2.4, 'red'); if (o.extra === 'curlers') for (const e of [-1, 0, 1]) for (const q of [-1, 1]) f.ball(hx + q * 2.3 - 0.6, e * 3.2, hz + 5.2 - Math.abs(e) * 1.4, 3.6, 2.9, 2.9, 'mint');
  const from = (e) => f.put(lean * 0.6, e * 4.6 * w, b + 7.2); for (const e of [-1, 1]) { const h = pose.hands ? pose.hands[e < 0 ? 0 : 1] : pose.phone && e > 0 ? f.put(hx + 1.5, 5.4, hz - 1) : pose.wave && e > 0 ? f.put(2, 9, hz + 5 + Math.sin(pose.wave * 9)) : pose.hop ? f.put(1.5, e * 7.6, hz + 5.5 + Math.sin(pose.hop * 8 + e) * 2) : pose.tss && e > 0 ? f.put(hx + 6, 0.6, hz - 1.6) : f.put(-s * e * 2.6 + 0.6, e * 5.6 * w, b + 0.4); f.bar(from(e), h, 2.7, o.top); f.parts.push({ ...figure(...h, a, k).ball(0, 0, 0, 3, 3, 3, o.skin).parts[0] }); }
  if (pose.phone) f.box(hx + 1.6, 5.8, hz + 0.2, 1.8, 1.2, 5.6, 'eye'); return f.parts;
}

// Крышка рояля сверху: ровный левый борт и скруглённый правый
const HULL = [[0.6, 0.8, 21.5], [0.36, 0.933, 19.4], [0.86, 0.51, 24.4], [0.8, -0.6, 31]], WELL = [[0.6, 0.8, 20], [0.36, 0.933, 18], [0.86, 0.51, 23], [0.8, -0.6, 29.6]];
/** Рояль. hits — сколько раз ударили: появляются царапины. up — приподнятые края. */
/** Наклон рояля: куда завалился и насколько от этого поднялась его середина. */
const lean = (p) => { const t = (p.tip || 0) * (p.over === 2 ? 1 - p.up : 1), c = Math.abs(Math.cos(t)), d = Math.abs(Math.sin(t)); return [t, 11, c * 11 + d * 16]; };
export function piano(p, hits = 0) {
  const [A, B] = p.lift, z = p.z + 0.6 + (p.held ? 2.5 : 0) + ((A + B) / 2) * 7, pitch = (p.pitch || 0) + ((B - A) * 7) / 40, f = figure(p.x, p.y, z, p.a, 1, pitch, p.roll || 0, ...lean(p)), n = Math.min(9, hits);
  const scar = (x, y, zz, face) => { for (let i = 0; i < n; i++) { const u = ((i * 17) % 44) - 22, v = ((i * 11) % 9) - 4; if (face !== 2 && Math.abs((x + y) * 0.7 - u - zz * 0.6) < 0.7 && Math.abs(zz - v * 0.5) < 2.4) return 1.8; } return 0; };
  for (const [x, y] of [[-20, -13], [-20, 13], [17, -11]]) f.box(x, y, 4.6, 3.2, 3.2, 8, 'lacquer').ball(x, y, 1.1, 3, 3, 2.6, 'gold');
  f.box(-9, -2, 2.4, 1.6, 7, 1.4, 'gold').box(-9, -2, 5.6, 1.6, 1.6, 6, 'lacquer');
  f.box(0, 0, 12.4, 52, 36, 7.6, 'lacquer', { cut: HULL, tex: scar }).box(0, 0, 17.1, 52.6, 36.6, 1.6, 'lid', { cut: HULL.map(([a, b, d]) => [a, b, d + 0.3]), tex: (x, y, q, fc) => (fc === 2 ? (x < -17.4 ? 'lacquer' : Math.abs(x + 9) < 0.6 ? -1 : Math.abs(x * 0.8 + y - 4) < 1.1 || Math.abs(x * 0.8 + y - 8) < 0.5 ? 1.2 : 0) : 0) });
  f.box(-23.6, 0, 18.2, 5.4, 30, 1, 'keys', { tex: (x, y, q, fc) => { const u = (((y + 60) % 14) + 14) % 14; if (fc !== 2) return 0; if (x > -0.4 && [1.5, 3.5, 7.5, 9.5, 11.5].some((v) => Math.abs(u - v) < 0.62)) return 'eye'; return (((y + 60) % 2) + 2) % 2 < 0.55 ? -1 : 0; } });
  f.box(-23.6, -16.4, 18.4, 6, 3, 2.6, 'lacquer').box(-23.6, 16.4, 18.4, 6, 3, 2.6, 'lacquer').box(-15.4, 0, 21.6, 1.2, 17, 7, 'lid').box(-16.2, 0, 21.6, 0.6, 11, 5.4, 'cream', { tex: (x, y, q) => (((q + 20) % 1.8) < 0.7 ? -1.6 : 0) }); return f;
}
/** Во что превращается рояль для тени: один брусок. */
export const block = (p) => figure(p.x, p.y, p.z + 12 + ((p.lift[0] + p.lift[1]) / 2) * 7, p.a, 1, p.pitch || 0, p.roll || 0, p.tip || 0, 0, 0).box(0, 0, 1, 50, 34, 12, 'lacquer', {}).parts;

export function thing(i, z, pitch = 0) {
  const f = figure(i.x, i.y, z, i.a, 1, pitch); if (i.kind === 'box') return f.box(0, 0, 4, 9, 9, 8, 'card', { tex: (x, y, q, fc) => (Math.abs(y) < 0.9 ? 1.2 : 0) }).parts; if (i.kind === 'brick') return f.box(0, 0, 2, 9, 4.6, 4, 'clay').parts;
  if (i.kind === 'sled') { for (const e of [-5, 5]) { f.rod([-9, e, 1], [8, e, 1], 1.4, 'iron').rod([8, e, 1], [12, e, 6], 1.4, 'iron'); for (const x of [-6, 5]) f.rod([x, e, 1], [x, e, 7], 1.2, 'iron'); } for (const y of [-4.4, 0, 4.4]) f.box(-1, y, 7.6, 18, 3.2, 1.4, y ? 'red' : 'wood'); return f.rod([-9, -5, 8], [-11, -5, 16], 1.3, 'iron').rod([-9, 5, 8], [-11, 5, 16], 1.3, 'iron').rod([-11, -5, 16], [-11, 5, 16], 1.5, 'wood').parts; }
  if (i.kind === 'duck') return f.ball(0, 0, 2, 5.4, 4.4, 4, 'duck').ball(1.8, 0, 4.8, 3.4, 3.4, 3.2, 'duck', (x, y, z) => (x > 0.8 && Math.abs(Math.abs(y) - 0.9) < 0.4 && z > 0 ? 'eye' : 0)).box(4, 0, 4.6, 1.6, 1.8, 0.8, 'orange').parts;
  if (i.kind === 'cat') return cat(f, i).parts; if (i.kind === 'guest') return person(SLEEPY[i.who], i.x, i.y, z + 1, i.a, { down: true, still: true, blink: true });
  if (i.kind === 'bunny') return f.ball(0, 0, 3.4, 6, 6.4, 7, 'white').ball(1.2, 0, 8.6, 5.6, 5.8, 5.4, 'white', (x, y, z) => (x > 1.6 && Math.abs(Math.abs(y) - 1.3) < 0.6 && z > 0 && z < 1.2 ? 'eye' : 0)).rod([0, -1.6, 10.6], [-1, -2.4, 16], 1.9, 'white').rod([0, 1.6, 10.6], [-2.6, 3.2, 14.6], 1.9, 'pink').parts;
  if (i.kind === 'pram') { for (const x of [-5, 5]) for (const y of [-4.5, 4.5]) f.ball(x, y, 2.6, 5.2, 1.6, 5.2, 'tyre').rod([x, y, 3], [-x * 0.6, y, 8], 1.2, 'iron'); return f.ball(0, 0, 11, 17, 11, 9, 'blue').ball(3, 0, 14.5, 11.5, 11.6, 10, 'navy').ball(-3, 0, 14, 8, 7, 4, 'white').ball(-2.4, 0, 16.6 + (i.cry ? Math.abs(Math.sin(i.cry * 9)) : 0), 5, 5, 5, 'skin').rod([-8, -4, 13], [-12, -4, 18], 1.2, 'iron').rod([-8, 4, 13], [-12, 4, 18], 1.2, 'iron').rod([-12, -4.5, 18], [-12, 4.5, 18], 1.5, 'iron').parts; }
  for (const x of [-8, 8]) f.ball(x, 0, 6, 12, 1.6, 12, 'tyre').ball(x, 0, 6, 8.4, 2, 8.4, 'grey'); return f.rod([-8, 0, 6], [-2, 0, 13], 1.5, 'red').rod([-2, 0, 13], [6, 0, 12], 1.5, 'red').rod([-2, 0, 13], [0, 0, 6], 1.5, 'red').rod([0, 0, 6], [6, 0, 12], 1.5, 'red').rod([8, 0, 6], [6, 0, 14], 1.5, 'iron').rod([6, -4.5, 15.5], [6, 4.5, 15.5], 1.3, 'iron').ball(-3, 0, 15, 6, 3, 2.4, 'eye').parts;
}

/** Кот: сидит или идёт. */
function cat(f, { walk = 0, t = 0 } = {}) {
  const g = walk ? Math.sin(t * 14) * 1.4 : 0; if (walk) { f.ball(0, 0, 4.4, 9, 4.4, 4.6, 'orange', (x) => ((((x * 0.9) % 2.4) + 2.4) % 2.4 < 0.8 ? -1 : 0)); for (const [x, y, e] of [[2.8, 1.4, 1], [2.8, -1.4, -1], [-2.8, 1.4, -1], [-2.8, -1.4, 1]]) f.rod([x, y, 3.4], [x + g * e, y, 0.6], 1.5, 'orange'); } else f.ball(-0.6, 0, 3.4, 6.4, 5.4, 6.8, 'orange', (x, y, z) => ((((z * 0.9) % 2.4) + 2.4) % 2.4 < 0.8 ? -1 : 0)).ball(1.4, 0, 2.6, 3, 3.4, 4.4, 'white').rod([1.4, 1, 1.4], [2.6, 1, 0.5], 1.5, 'white').rod([1.4, -1, 1.4], [2.6, -1, 0.5], 1.5, 'white');
  const h = walk ? 4.6 : 1.4, hz = walk ? 6.6 : 8.2; f.ball(h, 0, hz, 5, 5.4, 4.8, 'orange', (x, y, z) => (x > 1.2 && Math.abs(Math.abs(y) - 1.2) < 0.5 && z > -0.2 && z < 0.9 ? 'eye' : x > 1.4 && z < -0.6 ? 'white' : 0)); for (const e of [-1, 1]) f.box(h - 0.4, e * 1.7, hz + 2.5, 1.3, 1.5, 1.8, 'orange'); const w = Math.sin(t * 2.2) * 2; return f.rod([-3.4, 0, walk ? 5 : 1.4], [-6.4, w, walk ? 9 : 3.4], 1.5, 'orange');
}
/** Диван: a — куда несут, tilt — уклон лестницы. */
const couch = (q, z, tilt, sat) => { const f = figure(q.x, q.y, z + (sat ? 0 : 7), q.a, 1, tilt); f.box(0, 0, 5, 52, 21, 6, 'dusty').box(0, 8.4, 12, 52, 4.4, 13, 'dusty').box(-24, 0, 9, 5, 21, 8, 'red').box(24, 0, 9, 5, 21, 8, 'red'); for (const x of [-10.6, 10.6]) f.box(x, -1.8, 9, 20.6, 15, 3, 'pink'); for (const [x, y] of [[-23, 8], [23, 8], [-23, -8], [23, -8]]) f.box(x, y, 1, 2.4, 2.4, 2.4, 'wood'); return f; };

/** Всё движущееся в месте: список { parts, id, solid }. t — время для дыхания и моргания. */
export function cast(s, t = 0, o = {}) {
  const L = level(s.place), out = [], add = (parts, solid) => out.push({ parts, solid: solid || parts.filter((p) => p.h[0] + p.h[1] > 3), id: out.length + 1 }), P = { ...s.piano, held: s.men.some((m) => m.slot >= 0) };
  let grand = null; if (!o.noPiano) { grand = piano(P, s.hits); add(grand.parts, block(P)); }
  for (const m of s.men) {
    const z = m.slot >= 0 || !m.z ? ground(L, m.x, m.y) : m.z, blink = (t * 0.9 + m.look * 1.7) % 4 < 0.12, pose = { walk: m.step, still: !(Math.hypot(m.mx, m.my) > 0.1), down: m.down > 0, blink, socks: m.socks, hop: m.dance > 0 ? t : 0, ...m.pose };
    if (m.slot >= 0 && grand) { const [x, y] = SLOTS[m.slot], q = Math.hypot(x, y), hold = (e) => { const c = Math.atan2(-y, -x), inx = x + Math.cos(c) * 8.5 - Math.sin(c) * e * 4.6, iny = y + Math.sin(c) * 8.5 + Math.cos(c) * e * 4.6; return grand.put(inx, iny, 10 + m.lift * 1.5); }; Object.assign(pose, { hands: [hold(-1), hold(1)], effort: q && Math.hypot(m.mx, m.my) > 0.2 }); }
    else if (m.item >= 0) { const c = Math.cos(m.a), d = Math.sin(m.a); pose.hands = [-1, 1].map((e) => [m.x + c * 6 - d * e * 4, m.y + d * 6 + c * e * 4, z + 12]); } add(person(m.look, m.x, m.y, z, m.a, pose));
  }
  for (const i of s.items) { if (i.hid) continue; const z = ground(L, i.x, i.y) + (i.held !== -1 ? (i.kind === 'box' || i.kind === 'brick' ? 9 : 5) : i.z || 0); add(thing(i, z)); }
  if (L.gran) add(person('gran', L.gran[0], L.gran[1] + 1, 4, Math.PI / 2, { sit: true, still: true, blink: (t % 5) < 0.12, wave: s.talk[0] && s.talk[0].key === 'yardBed' ? t : 0 }));
  if (L.door) { const q = s.door * 1.45, f = figure(290, 38, 0, q); add(f.box(24, 0, 26, 47, 2.4, 51, 'door2', { tex: (x, y, z, fc) => (Math.abs(x) > 21 || Math.abs(z) > 23 || Math.abs(z) < 1 ? -0.9 : 0) }).ball(41, 2, 25, 3, 3, 3, 'brass').parts); }
  neighbours(s, L, t, add, grand);
  if (L.near) { const open = s.f.near && !s.f.talked; if (open) { add(figure(116, 1, 100, 1.6).box(15, 0, 23, 30, 1.6, 45, 'door2').parts); add(person('near', 132, 9, 100, Math.PI / 2, { still: true, blink: (t % 4) < 0.12 })); } else add(figure(131, 1.4, 100, 0).box(0, 0, 23, 30, 1.2, 46, 'door2', { tex: (x, y, z) => (Math.abs(Math.abs(x) - 9) < 0.8 ? -0.9 : 0) }).ball(11, 1.6, 22, 2.6, 2.6, 2.6, 'brass').parts); }
  // лифт: на втором этаже двери только дёргаются, на третьем он приезжает пустой, когда уже не нужен
  if (L.lift) {
    const u = s.f.liftT || 0, q = L.lift, c = Math.cos(q.a), d = Math.sin(q.a), g = L.call ? (u > 0.55 && u < 0.8 ? 0.2 * Math.abs(Math.sin(u * 70)) : 0) : u > 0 && u < 1 ? Math.min(1, u * 6, (1 - u) * 6) : 0, on = u > 0 && u < (L.call ? 0.8 : 1), at = (y, z, x = 0) => figure(q.x + x * c - y * d, q.y + x * d + y * c, q.z + z, q.a);
    if (g > 0) add(at(0, 24, -0.2).box(0, 0, 0, 0.8, 50, 46, 'lit').parts); for (const e of [-1, 1]) add(at(e * (26 - (1 - g) * 13), 24).box(0, 0, 0, 1.4, 25.6 * (1 - g) + 0.6, 46, 'grey', { tex: (x, y) => (Math.abs(y) > 12.8 * (1 - g) - 1.2 ? -1 : 0) }).parts); add(at(L.call || L.ride ? 38 : -40, 26, 1).box(0, 0, 0, 1.4, 4, 5, on || (L.ride && !s.f.ride && t % 1.2 < 0.7) ? 'glow' : 'brass').parts);
  }
  if (L.mom) {   // дверь мамы, а в ней и она сама
    const D = L.mom.door, q = s.door * 3; add(figure(1.4, D.y + D.w - 1, D.z, -Math.PI / 2 + q).box(17, 0, 23.5, 33, 1.6, 47, 'door2', { tex: (x, y, z) => (Math.abs(Math.abs(x) - 10) < 0.8 ? -0.9 : 0) }).ball(30, s.door > 0.5 ? -1.6 : 1.6, 23, 2.6, 2.6, 2.6, 'brass').parts);
    if (s.mom) { const m = s.mom, [a, b] = momAt(m), z = (o) => ground(L, o.x, o.y), rise = (z(a) - z(b)) / 19, toy = s.items.some((i) => i.kind === 'bunny' && i.hid), P = thing({ kind: 'pram', x: a.x, y: a.y, a: m.a, cry: toy ? 0 : t }, z(a), rise); add(toy ? P.concat(thing({ kind: 'bunny', x: a.x + Math.cos(m.a) * 3, y: a.y + Math.sin(m.a) * 3, a: m.a }, z(a) + 17)) : P); const w = (e) => [a.x - Math.cos(m.a) * 12 - Math.sin(m.a) * e * 3.6, a.y - Math.sin(m.a) * 12 + Math.cos(m.a) * e * 3.6, z(a) + 18 - rise * 12]; add(person('mom', b.x, b.y, z(b), m.a, { walk: m.step, still: Math.abs(m.step - (m.seen ?? m.step)) < 0.01 && !(m.go && !m.wait && m.leg !== 3), hands: [w(-1), w(1)], blink: (t % 3.7) < 0.12 })); }
  }
  return out;
}
/** Соседи с четвёртого этажа и выше, кот, хозяйка и то, что при них. */
function neighbours(s, L, t, add, grand) {
  const leaf = (x, y, z, open, side) => add(figure(x, y, z, side ? open * 1.5 : -Math.PI / 2 + open * 1.5).box(15, 0, 23, 30, 1.6, 45, 'door2', { tex: (u, v, w) => (Math.abs(Math.abs(u) - 9) < 0.8 ? -0.9 : 0) }).ball(27, open > 0.5 ? -1.6 : 1.6, 22, 2.6, 2.6, 2.6, 'brass').parts);
  if (L.ded) leaf(L.ded.door[0] - 15, 1.6, 50, s.door, true); if (L.nan) leaf(L.nan.door[0] - 15, 1.6, 50, 0.8, true); if (L.mop) leaf(L.mop.door[0] - 15, 1.6, 50, 1, true);
  if (L.valve) { const [x, y, z] = L.valve.wheel, a = s.f.valve ? 0.5 : 0, f = figure(x, y, z, Math.PI / 2); for (let i = 0; i < 4; i++) { const u = a + (i * Math.PI) / 4; f.rod([0, Math.cos(u) * 5, Math.sin(u) * 5], [0, -Math.cos(u) * 5, -Math.sin(u) * 5], 1.6, 'red'); } add(f.parts); if (!s.f.valve) { const q = figure(x - 14, y + 1, z + 17, 0); for (let i = 0; i < 6; i++) { const u = (t * 1.7 + i / 6) % 1; q.ball((i % 3) * 2 - 2, u * 9, -u * u * 38, 2.2, 2.2, 3.4, 'water'); } add(q.parts, []); } }
  if (L.box) { const [x, y] = L.box.spot, on = s.ring && s.ring.off <= 0, k = on ? Math.abs(Math.sin(t * 7)) * 0.8 : 0, f = figure(x, y, 50, 0); f.box(0, 0, 5, 8, 20, 9 + k, 'soot').box(4.2, 0, 7.6, 0.6, 8, 2, on ? 'glow' : 'night').box(0, 0, 11.6, 1.6, 14, 1.4, 'iron'); for (const e of [-6, 6]) f.ball(4.2, e, 4.4, 1.2, 6 + k, 6 + k, 'grey').ball(4.6, e, 4.4, 1.2, 2.6, 2.6, 'eye'); add(f.parts); }
  if (s.sofa) {
    // идут напролом — каждый ступает на то, что под ним: на пол, на крышку рояля, на голову. Диван поднимают над всем, что ниже
    const q = s.sofa, c = Math.cos(q.a), d = Math.sin(q.a), sat = q.st === 'rest', at = (u, v = 0) => [q.x + c * u - d * v, q.y + d * u + c * v], foot = (u) => ground(L, ...at(u)) + (q.go ? above(s, ...at(u)) : 0), [za, zb] = q.go ? [foot(38), foot(-38)] : [foot(20), foot(-20)], slope = (za - zb) / (q.go ? 76 : 40), mid = (za + zb) / 2;
    const over = q.go ? Math.max(0, ...[-26, -13, 0, 13, 26].map((u) => foot(u) - 10 - mid - u * slope)) : 0, tilt = Math.max(-0.7, Math.min(0.7, slope)), f = couch(q, mid + over, tilt, sat); add(f.parts, f.parts.slice(0, 2));
    [['sofa1', 38, Math.PI], ['sofa2', -38, 0]].forEach(([look, u, turn], i) => { if (sat) { const [x, y] = at(i ? -11 : 11, -1); add(person(look, x, y, mid + 6, q.a - Math.PI / 2, { sit: true, still: true, blink: (t + i) % 4 < 0.12 })); return; } const e = Math.sign(u); add(person(look, ...at(u), foot(u), q.a + turn, { walk: q.step, still: !q.moving, socks: i === 1, hands: [f.put(e * 27, e * 6, 4), f.put(e * 27, -e * 6, 4)], blink: (t + i) % 4 < 0.12 })); });
  }
  for (const q of s.npc) {
    const z = ground(L, q.x, q.y), pose = { walk: q.step, still: !q.go && !q.hop, blink: (t * 0.9 + q.id.length * 1.3) % 4 < 0.12, sit: q.sit, hop: q.hop ? t + q.id.length : 0, tss: q.tss && !q.go, phone: q.phone };
    if (q.play && grand) { const e = Math.sin(t * 9) * 5, w = Math.sin(t * 6.3 + 1) * 4; pose.hands = [grand.put(-24.5, -5 + e, 19 + Math.abs(Math.sin(t * 13)) * 2), grand.put(-24.5, 6 + w, 19 + Math.abs(Math.cos(t * 11)) * 2)]; }
    if (q.mop) { const u = Math.sin(t * 3.4) * 5, f = figure(q.x, q.y, z, q.a), low = f.put(13, u, 1), high = f.put(4, -u * 0.3, 19); f.bar(low, high, 1.4, 'wood').box(13, u, 1.2, 4, 10, 2.2, 'grey'); add(f.parts, []); const m = (k) => [0, 1, 2].map((i) => high[i] + (low[i] - high[i]) * k); pose.hands = [m(0.1), m(0.4)]; pose.still = !q.go; }
    if (q.look === 'ded' && q.sit) add(figure(q.x, q.y, z, q.a).box(-1, 0, 4, 9, 9, 1.8, 'red').rod([0, 0, 4], [0, 0, 0], 2, 'iron').box(0, 0, 0.6, 7, 7, 1, 'iron').parts);
    if (q.cat) add(cat(figure(q.x + 13, q.y + 10, z, 0.8), { t }).parts); add(person(q.look, q.x, q.y, z + (q.hop ? Math.abs(Math.sin(t * 7 + q.id.length)) * 2.4 : 0), q.a, pose));
  }
  if (s.cat) { const c = s.cat, z = c.on ? 0 : ground(L, c.x, c.y); if (c.on && grand) { const at = grand.put(5, c.y, 18), dir = Math.floor(c.t / 3.4) % 2 ? 1 : -1; add(cat(figure(...at, c.walk ? s.piano.a + (dir * Math.PI) / 2 : 0.8), { walk: c.walk, t }).parts, []); } else if (!c.on) add(cat(figure(c.x, c.y, z, 0.8), { t }).parts); }
  if (L.shoes) { let i = 0; for (const m of s.men) if (m.socks) { const [x, y] = L.shoes.row, f = figure(x + (i % 2) * 14, y + 6 + (i >> 1) * 9 + (i++ % 2), 50, 0.2); add(f.box(0, -2, 1.4, 6, 3, 2.4, 'boot').box(0, 2, 1.4, 6, 3, 2.4, 'boot').parts); } }
  if (L.load) { const u = s.f.shut ? 1 : 0; add(figure(143, 245, 16, 0).box(0, 0, u ? 5 : -2, u ? 3 : 1, 62, u ? 10 : 2, 'truck').parts); }
}
