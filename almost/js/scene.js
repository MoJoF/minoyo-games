// Что показать: собирает из мира всё, что рисует gl.js, — двери, щиток, выход, вещи, друзей и существ.
import { LAYER } from './textures.js';
import { pose, SIZES, thing } from './sprites.js';
import { heading, smooth } from './math.js';
import { ray, sees } from './map.js';

const DOOR = [1, 2.1, 0.06];
/** Коробка на стене: s — { x, z, a } место на стене; across — вправо вдоль стены, y — высота, out — от стены. */
const onWall = (s, across, y, out, w, h, d, layer, more = {}) => ({ x: s.x + Math.cos(s.a + Math.PI) * across + Math.sin(s.a) * out, y, z: s.z + Math.sin(s.a + Math.PI) * across - Math.cos(s.a) * out, a: s.a + Math.PI, w, h, d, layer, ...more });

export function boxes(w, m, t) {
  const B = []; m.doors.forEach((d, i) => { const a0 = d.side ? Math.PI / 2 : 0, k = w.dr[i].k, a = a0 + smooth(0, 1, k) * 1.52; B.push({ x: d.x - Math.cos(a0) * 0.5 + Math.cos(a) * 0.5, y: DOOR[1] / 2, z: d.z - Math.sin(a0) * 0.5 + Math.sin(a) * 0.5, a, w: DOOR[0], h: DOOR[1], d: DOOR[2], layer: LAYER.door, edge: LAYER.edge }); });
  for (const p of m.props) {
    if (p.kind === 'box') { const k = Math.sin(p.x * 12.9 + p.z * 78.2) * 0.5; B.push({ x: p.x, y: 0.2, z: p.z, a: k, w: 0.52, h: 0.4, d: 0.38, layer: LAYER.box, top: LAYER.boxTop }); }
    if (p.kind === 'panel') {
      B.push(onWall(p, 0, 1.4, 0.07, 0.8, 1, 0.14, LAYER.panel, { edge: LAYER.metal })); for (let k = 0; k < w.task.in; k++) B.push(onWall(p, (k - 1) * 0.206, 1.377, 0.16, 0.1, 0.3, 0.08, LAYER.blank), onWall(p, (k - 1) * 0.206, 1.377, 0.165, 0.104, 0.08, 0.085, LAYER.lever));
      B.push(onWall(p, 0.52, 1.4, 0.05, 0.14, 0.4, 0.1, LAYER.metal), onWall(p, 0.52, w.task.power ? 1.53 : 1.27, 0.14, 0.05, 0.24, 0.05, LAYER.lever, { tip: w.task.power ? -0.35 : 0.35 }));
    } else if (p.kind === 'exit') {
      const o = w.done ? Math.min(1, w.done / 1.4) : 0, a = p.a + Math.PI - o * 1.5, hx = p.x - Math.cos(p.a + Math.PI) * 0.55 + Math.sin(p.a) * 0.07, hz = p.z - Math.sin(p.a + Math.PI) * 0.55 - Math.cos(p.a) * 0.07;
      B.push(onWall(p, 0, 1.09, 0.02, 1.3, 2.18, 0.04, LAYER.metal), { x: hx + Math.cos(a) * 0.55, y: 1.05, z: hz + Math.sin(a) * 0.55, a, w: 1.1, h: 2.1, d: 0.08, layer: LAYER.exit, edge: LAYER.metal }); if (o) B.push(onWall(p, 0, 1.05, 0.045, 1.08, 2.08, 0.02, LAYER.lamp, { self: 1.4 * o }));
      B.push(onWall(p, 0, 2.42, 0.06, 0.92, 0.34, 0.1, w.open ? LAYER.sign : LAYER.signOff, { edge: LAYER.metal, self: w.open ? 1.15 + Math.sin(t * 2) * 0.05 : 0 }));
    }
  }
  return B;
}
/** cam — откуда смотрим; at(id, o) — сглаженное место игрока или существа: { x, z, a, phase, moving }; me — себя не рисуем. */
export function sprites(w, m, cam, at, me, t, far) {
  const L = [], put = (x, z, y, [sw, sh], layer, more = {}) => { if (Math.hypot(x - cam.x, z - cam.z) < far * 1.25) L.push({ x, y, z, w: sw, h: sh, layer, ...more }); }, face = (x, z) => heading(cam.x - x, cam.z - z);
  for (const p of m.props) if (SIZES[p.kind]) put(p.x, p.z, 0, SIZES[p.kind], thing(p.kind), { shade: p.kind === 'chair' ? 0.95 : 0.7 }); else if (p.kind === 'box') put(p.x, p.z, 0, [0, 0], -1, { shade: 1.05 });
  for (const i of w.it) if (!i.by && !i.on) { const d = Math.hypot(cam.x - i.x, cam.z - i.z) || 1; put(i.x + (cam.x - i.x) / d * 0.06, i.z + (cam.z - i.z) / d * 0.06, i.up ? i.up - 0.07 : -0.04, SIZES[i.kind], thing(i.kind), { self: 0.22 + 0.12 * Math.sin(t * 3 + i.id), shade: i.up ? 0 : 0.4 }); }
  for (const p of w.pl) { if (p.id === me || p.away || p.out) continue; const q = at('p' + p.id, p), s = pose(p.hero, q.a, face(q.x, q.z), q.phase, q.moving, p.low); put(q.x, q.z, -0.036, SIZES[p.hero], s.layer, { flip: s.flip, shade: 0.9 }); }
  for (const e of w.en) { const q = at('e' + e.id, e), s = pose(e.kind, q.a, face(q.x, q.z), q.phase * 0.7, q.moving, e.st === 'heard' || e.st === 'near'); put(q.x, q.z, -0.04, SIZES[e.kind], s.layer, { flip: s.flip, shade: 1.1 }); }
  return L;
}
/** Фонарики: свой светит из-под руки, у друзей луч гаснет на первой стене. */
export function torches(w, m, cam, at, me, on) {
  const T = [], ray3 = (a, pi) => [Math.sin(a) * Math.cos(pi), Math.sin(pi), -Math.cos(a) * Math.cos(pi)]; if (on) T.push({ at: [cam.x + Math.cos(cam.a) * 0.18, cam.y - 0.16, cam.z + Math.sin(cam.a) * 0.18], dir: ray3(cam.a, cam.pi), k: 1.5, far: 60 });
  for (const p of w.pl) if (p.id !== me && p.li && !p.away && !p.out) { const q = at('p' + p.id, p), pi = p.pi || 0; T.push({ at: [q.x, p.low ? 0.8 : 1.3, q.z], dir: ray3(q.a, pi), k: 1.2, far: ray(m, w.dr, q.x, q.z, Math.sin(q.a), -Math.cos(q.a), 40) / Math.max(0.2, Math.cos(pi)) }); } return T;
}
/** Мигание ламп: спокойное, не чаще двух раз в секунду — от частых вспышек людям бывает плохо. */
export function flicker(t) { const n = Math.floor(t / 0.55), h = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }, u = (t / 0.55 - n) * 0.55, calm = h(Math.floor(t / 6) + 900) < 0.35; if (calm || h(n) > 0.5) return 0.94; return 0.94 - 0.72 * smooth(0, 0.05, u) * (1 - smooth(0.14 + h(n + 50) * 0.12, 0.34, u)); }
export const inSight = (w, m, a, b) => sees(m, w.dr, a.x, a.z, b.x, b.z);
