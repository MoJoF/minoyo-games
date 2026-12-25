// Что показать: собирает из мира всё, что рисует gl.js, — двери, щиток, выход, вещи и друзей.
import { LAYER } from './textures.js';
import { SIZES, STILL } from './sprites.js';
import { FOLK } from './folk.js';
import { heading, smooth, turn } from './math.js';
import { CELL, cellOf, floorAt, ray, sees, towards } from './map.js';

const DOOR = [1, 2.1, 0.06];
/** Коробка на стене: s — { x, z, a } место на стене; across — вправо вдоль стены, y — высота, out — от стены. */
const onWall = (s, across, y, out, w, h, d, layer, more = {}) => ({ x: s.x + Math.cos(s.a + Math.PI) * across + Math.sin(s.a) * out, y, z: s.z + Math.sin(s.a + Math.PI) * across - Math.cos(s.a) * out, a: s.a + Math.PI, w, h, d, layer, fl: 0, ...more });
/** Поднимает коробку на пол того места, где она стоит. */
const raise = (m, b, f, x, z) => { b.y += f; b.fl = f; b.ce = m.roof[cellOf(m, x, z)]; return b; };

/** Своя коробка места: стоит на полу или выше, y — от пола. */
export const block = (m, x, y, z, w, h, d, layer, more = {}) => { const f = floorAt(m, x, z); return { x, y: y + f, z, a: 0, w, h, d, layer, fl: f, ce: m.roof[cellOf(m, x, z)], ...more }; };
/** on — какие дела сделаны: от них загораются и гаснут огни. */
export function boxes(w, m, t, cam = null, far = 90, on = [], dim = null) {
  const B = [], off = (q) => cam && Math.hypot(q.x - cam.x, q.z - cam.z) > far; m.doors.forEach((d, i) => { if (off(d)) return; const a0 = d.side ? Math.PI / 2 : 0, k = w.dr[i].k, a = a0 + smooth(0, 1, k) * 1.52; B.push(raise(m, { x: d.x - Math.cos(a0) * 0.5 + Math.cos(a) * 0.5, y: DOOR[1] / 2, z: d.z - Math.sin(a0) * 0.5 + Math.sin(a) * 0.5, a, w: DOOR[0], h: DOOR[1], d: DOOR[2], layer: LAYER.door, edge: LAYER.edge }, floorAt(m, d.x, d.z), d.x, d.z)); });
  for (const p of m.props) {
    if (off(p) || (p.hidden && !w.open)) continue; const from = B.length, fx = p.x + Math.sin(p.a || 0) * (p.out ? 0.25 : 0), fz = p.z - Math.cos(p.a || 0) * (p.out ? 0.25 : 0);
    if (p.kind === 'box') { const k = Math.sin(p.x * 12.9 + p.z * 78.2) * 0.5; B.push({ x: p.x, y: 0.2, z: p.z, a: k, w: 0.52, h: 0.4, d: 0.38, layer: LAYER.box, top: LAYER.boxTop }); }
    if (p.kind === 'panel') {
      B.push(onWall(p, 0, 1.4, 0.07, 0.8, 1, 0.14, LAYER.panel, { edge: LAYER.metal })); for (let k = 0; k < w.task.in; k++) B.push(onWall(p, (k - 1) * 0.206, 1.377, 0.14, 0.158, 0.376, 0.012, LAYER.fuse, { edge: LAYER.metal }));
      B.push(onWall(p, 0.52, 1.4, 0.05, 0.14, 0.4, 0.1, LAYER.metal), onWall(p, 0.52, w.task.power ? 1.53 : 1.27, 0.14, 0.05, 0.24, 0.05, LAYER.lever, { tip: w.task.power ? -0.35 : 0.35 }));
    } else if (p.kind === 'exit') {
      const o = w.done ? Math.min(1, w.done / 1.4) : 0, a = p.a + Math.PI - o * 1.5, hx = p.x - Math.cos(p.a + Math.PI) * 0.55 + Math.sin(p.a) * 0.07, hz = p.z - Math.sin(p.a + Math.PI) * 0.55 - Math.cos(p.a) * 0.07;
      B.push(onWall(p, 0, 1.09, 0.02, 1.3, 2.18, 0.04, LAYER.metal), { x: hx + Math.cos(a) * 0.55, y: 1.05, z: hz + Math.sin(a) * 0.55, a, w: 1.1, h: 2.1, d: 0.08, layer: LAYER.exit, edge: LAYER.metal }); if (o) B.push(onWall(p, 0, 1.05, 0.045, 1.08, 2.08, 0.02, LAYER.lamp, { self: 1.4 * o }));
      B.push(onWall(p, 0, 2.42, 0.06, 0.92, 0.34, 0.1, w.open ? LAYER.sign : LAYER.signOff, { edge: LAYER.metal, self: w.open ? 1.15 + Math.sin(t * 2) * 0.05 : 0 }));
    }
    if (p.kind === 'arrow') { const on = !!w.task.power === !!p.when, f = floorAt(m, fx, fz), y = Math.min(2, m.roof[cellOf(m, fx, fz)] - f - 0.2); B.push(onWall(p, 0, y, 0.03, 0.62, 0.26, 0.05, p.right ? LAYER.arrowR : LAYER.arrowL, { edge: LAYER.metal, self: on ? 1 + Math.sin(t * 2 + p.x) * 0.08 : 0 })); }
    if (B.length > from) { const f = floorAt(m, fx, fz); for (let k = from; k < B.length; k++) raise(m, B[k], f, fx, fz); }
  }
  if (m.glows) for (const q of m.glows) if (!(cam && Math.hypot(q.x - cam.x, q.z - cam.z) > far * 1.3)) { const yes = (q.on === undefined || on[q.on]) && !(q.off !== undefined && on[q.off]), k = !yes || q.kind === 2 ? 0 : (q.kind === 1 ? 0.35 + 0.65 * flicker(t) : 1) * (dim ? dim(q) : 1); B.push({ ...q, fl: 0, ce: 40, self: q.self * k }); }
  return B;
}
/** Те, кто не показывает лица: ближе этого угла к лицу не зайти, фигура поворачивается вместе с нами. */
const SHY = 2.1, shy = (kind) => /^(back|pion)/.test(kind), poses = new WeakMap();
/** Куда повёрнут стоящий. p.a — если место велит само; стул стоит лицом к дороге от начала, странные и пугала — почти к ней, прохожие — кто куда. */
function stance(m, p, cam) {
  if (p.a !== undefined && !shy(p.kind)) return p.a; let T = poses.get(m); if (!T) poses.set(m, T = new Map()); const key = `${p.kind} ${p.x.toFixed(2)} ${p.z.toFixed(2)}`; let a = T.get(key);
  if (a === undefined) { const r = Math.abs(Math.sin(p.x * 12.99 + p.z * 78.23) * 43758.5) % 1, to = p.a === undefined && !shy(p.kind) && m.spots?.way && towards(m, m.spots.way, p.x, p.z); a = p.a ?? (to ? heading(to[0] - p.x, to[1] - p.z) + (p.kind === 'chair' ? 0 : r - 0.5) : r * Math.PI * 2); }
  if (shy(p.kind)) { const to = heading(cam.x - p.x, cam.z - p.z), d = turn(to, a); if (Math.abs(d) < SHY) a = to + (d < 0 ? -SHY : SHY); } T.set(key, a); return a;
}
/** cam — откуда смотрим; at(id, o) — сглаженное место игрока и его кукла: { x, z, a, rig }; me — себя не рисуем. */
export function sprites(w, m, cam, at, me, t, far, folk = []) {
  const L = [], put = (x, z, y, shadow, more = {}) => { if (Math.hypot(x - cam.x, z - cam.z) < far * 1.25) L.push({ x, y: y + (more.fl ?? floorAt(m, x, z)), z, shadow, fl: floorAt(m, x, z), tilt: slope(x, z), ...more }); }, slope = (x, z) => { const c = cellOf(m, x, z), r = c < 0 ? 0 : m.rise[c] / CELL; return r ? (m.dir[c] ? [0, r] : [r, 0]) : null; };
  const body = (q, shadow) => { if (q.rig) put(q.x, q.z, 0, shadow, { rig: q.rig, a: q.a, ...(q.y === undefined ? {} : { fl: q.y }) }); };
  for (const p of [...m.props, ...folk]) if (p.rig) body(p, 0.95); else if (SIZES[p.kind]) put(p.x, p.z, 0, /^(chair|camera|dial)$/.test(p.kind) ? 0.95 : /^(odd|back|sit|pion)/.test(p.kind) ? 1.15 : /^(tree|pine|fir|spruce)/.test(p.kind) ? 2.6 : 0.7, { ...(FOLK[p.kind] ? { solid: p.kind, a: stance(m, p, cam) } : STILL[p.kind]), under: p.under, dry: p.dry, ...(p.up ? { fl: floorAt(m, p.x, p.z) + p.up } : {}), ...(p.self ? { self: p.self } : {}) }); else if (p.kind === 'box') put(p.x, p.z, 0, 1.05);
  for (const i of w.it) if (!i.by && !i.on) { const d = Math.hypot(cam.x - i.x, cam.z - i.z) || 1; put(i.x + (cam.x - i.x) / d * 0.06, i.z + (cam.z - i.z) / d * 0.06, i.up ? i.up - 0.07 : -0.04, i.up ? 0 : 0.4, { ...STILL[i.kind], self: 0.22 + 0.12 * Math.sin(t * 3 + i.id) }); }
  for (const p of w.pl) if (p.id !== me && !p.away) body(at('p' + p.id, p), 0.9 + p.low * 0.25);
  return L;
}
/** Фонарики: свой светит из-под руки, у друзей луч гаснет на первой стене. */
export function torches(w, m, cam, at, me, on) {
  const T = [], ray3 = (a, pi) => [Math.sin(a) * Math.cos(pi), Math.sin(pi), -Math.cos(a) * Math.cos(pi)]; if (on) T.push({ at: [cam.x + Math.cos(cam.a) * 0.18, cam.y - 0.16, cam.z + Math.sin(cam.a) * 0.18], dir: ray3(cam.a, cam.pi), k: cam.torch || 1.5, far: 60 });
  for (const p of w.pl) if (p.id !== me && p.li && !p.away) { const q = at('p' + p.id, p), pi = p.pi || 0; T.push({ at: [q.x, (q.y ?? floorAt(m, q.x, q.z)) + (p.low ? 0.8 : 1.3), q.z], dir: ray3(q.a, pi), k: 1.2, far: ray(m, w.dr, q.x, q.z, Math.sin(q.a), -Math.cos(q.a), 40) / Math.max(0.2, Math.cos(pi)) }); } return T;
}
/** Мигание ламп: спокойное, не чаще двух раз в секунду — от частых вспышек людям бывает плохо. */
export function flicker(t) { const n = Math.floor(t / 0.55), h = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, u = (t / 0.55 - n) * 0.55, calm = h(Math.floor(t / 6) + 900) < 0.35; if (calm || h(n) > 0.5) return 0.94; return 0.94 - 0.72 * smooth(0, 0.05, u) * (1 - smooth(0.14 + h(n + 50) * 0.12, 0.34, u)); }
export const inSight = (w, m, a, b) => sees(m, w.dr, a.x, a.z, b.x, b.z);
