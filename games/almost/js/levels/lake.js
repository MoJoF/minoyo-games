// Озеро-зеркало: воды по щиколотку, и в ней всё небо. Три фонаря стоят только в отражении; дойди до места — загорятся и наяву. Тогда из воды поднимется дверь.
import { cellOf } from '../map.js';
import { LAYER as L } from '../textures.js';
import { clamp, lerp, smooth } from '../math.js';
import { depth, facing, noise, site, tri } from '../site.js';
import { decor, E, N, S, W } from '../decor.js';
import { quest } from '../quest.js';

const SIZE = 284, C = SIZE / 4, R = 53;   // C — середина озера, R — берег, метры
export function build(seed) {
  const B = site(seed, SIZE, SIZE, { floor: L.water }), D = decor(B), { m, rng } = B, at = (x, z) => cellOf(m, x, z), wavy = noise(rng), turn = rng() * 6.283, ring = (a, r) => [C + Math.sin(turn + a) * r, C - Math.cos(turn + a) * r];
  const isles = [0.4, 1.7, 2.9, 4.2, 5.3].map((a, i) => [...ring(a + rng() * 0.4, 21 + (i % 3) * 9), 2.6 + rng() * 2.4]), pier = ring(Math.PI, R - 1), into = turn;   // into — куда смотрит причал
  const shore = (x, z) => { const a = Math.atan2(x - C, z - C); return R + (wavy(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9) - 0.5) * 9 - Math.hypot(x - C, z - C); };
  B.hills((x, z) => { let y = smooth(0, 15, -shore(x, z)) * 4.6; for (const [a, b, r] of isles) y = Math.max(y, smooth(r, 0, Math.hypot(a - x, b - z)) * 0.75); return y; });
  B.each(0, 0, SIZE - 1, SIZE - 1, (c, i, j) => { const x = (i + 0.5) / 2, z = (j + 0.5) / 2, s = shore(x, z); if (m.y[c] > 0.03) { m.floor[c] = m.y[c] < 0.16 ? L.sand : L.turf; m.grow[c] = m.floor[c] === L.turf ? (rng() < 0.3 ? 3 : 2) : rng() < 0.1 ? 3 : 0; } if (s < -5) m.stuff[c] = 1; });
  // причал: доски чуть выше воды, лодка на привязи
  const along = (k, o = 0) => [pier[0] + Math.sin(into) * k + Math.cos(into) * o, pier[1] - Math.cos(into) * k + Math.sin(into) * o]; for (let k = -4; k < 11; k += 0.6) { const [x, z] = along(k); D.beam(x, 0.02, z, 1.9, 0.08, 0.54, L.oldwood, into); } for (let k = 0; k < 11; k += 3.2) for (const s of [-1, 1]) { const [x, z] = along(k, s); D.beam(x, 0, z, 0.14, 0.95, 0.14, L.oldwood); } for (let k = -3; k < 10.8; k += 0.25) for (let o = -0.9; o <= 0.9; o += 0.3) { const c = at(...along(k, o)); if (c >= 0) { m.floor[c] = L.boards; m.grow[c] = 0; } }
  { const [x, z] = along(8.4, 2.5), O = tri(L.oldwood); B.thing({ x, z, a: into + 0.3, w: 1.2, h: 0.5, d: 3, parts: [[0, 0.06, 0, 0.9, 0.1, 2.6, O], [-0.55, 0.28, 0, 0.07, 0.42, 2.7, O], [0.55, 0.28, 0, 0.07, 0.42, 2.7, O], [0, 0.28, 1.36, 0.9, 0.42, 0.07, O], [0, 0.28, -1.36, 0.9, 0.42, 0.07, O], [0, 0.4, 0.5, 1, 0.05, 0.3, O], [0, 0.4, -0.5, 1, 0.05, 0.3, O]] }, true); }
  const start = B.open(...along(7)), marks = [0.75, 2.45, 4.15].map((a) => { const [x, z] = ring(a + (rng() - 0.5) * 0.4, 30 + rng() * 9); return B.open(x, z); }).map(([x, z], i) => { m.stuff[at(x, z)] = 1; m.lamps.push({ x, z, kind: 0, bare: 1, on: i, far: 15, k: 2 }); return { x, z, a: Math.atan2(C - x, -(C - z)), out: B.open(x + Math.sin(Math.atan2(C - x, -(C - z))) * 0.9, z - Math.cos(Math.atan2(C - x, -(C - z))) * 0.9) }; });
  const door = B.open(...ring(0, 4)), face = Math.atan2(start[0] - door[0], -(start[1] - door[1])), exit = { ...facing(door[0], door[1], face, 0.95), hidden: 1 }; m.props.push({ kind: 'exit', x: door[0], z: door[1], a: face, hidden: 1 }); m.stuff[at(...door)] = 1; m.lamps.push({ x: exit.out[0], z: exit.out[1], kind: 0, bare: 1, on: 3, far: 10, k: 1.6 });
  // вещи стоят прямо в воде, будто комнату забыли закрыть
  const free = (x, z, r = 4) => { const c = at(x, z); return c >= 0 && !m.wall[c] && !m.stuff[c] && [start, exit.out, ...marks.map((k) => k.out)].every((q) => Math.hypot(q[0] - x, q[1] - z) > r); }, put = (kind, a, r, f, o) => { const [x, z] = ring(a, r); if (free(x, z)) D.put(kind, x, z, f, o); return [x, z]; };
  put('bed', 1.3, 13, 0.4); put('wardrobe', 1.45, 15, -2); { const [x, z] = put('table', 3.6, 16, 0); for (const s of [-1, 1]) if (free(x, z + s * 0.9)) D.put('stool', x, z + s * 0.9, s < 0 ? S : N); D.beam(x, 0.755, z, 0.12, 0.2, 0.12, L.white); } put('sofa', 5.1, 18, 1); put('board', 0.2, 24, 2.2); put('cabinet', 2.2, 40, 1);
  for (const [a, r] of [[0.9, 19], [3.1, 33], [4.7, 39]]) { const [x, z] = ring(a, r); if (free(x, z)) D.post(x, z, { h: 3.4, dead: true, skin: L.felt }); }
  // люди: у одних нет отражения, а от других только отражение и есть
  const folk = (n, more, kinds) => { for (let t = 0, k = 0; t < 300 && k < n; t++) { const [x, z] = ring(rng() * 6.283, 10 + rng() * 36); if (!free(x, z, 5) || m.y[at(x, z)] > 0.02) continue; B.prop(kinds[k++ % kinds.length], x, z, more, !more.under); } }; folk(6, { dry: 1 }, ['back0', 'back2', 'back1', 'back3']); folk(7, { under: 1 }, ['back1', 'odd0', 'back3', 'back0', 'odd2']);
  // лес по берегу и деревца на островках
  for (let k = 0; k < 330; k++) { const a = k / 330 * 6.283 + rng() * 0.03, r = R + 4 + rng() * 14, x = C + Math.sin(a) * r, z = C + Math.cos(a) * r, c = at(x, z); if (c < 0 || m.y[c] < 0.5 || Math.hypot(x - pier[0], z - pier[1]) < 4.5) continue; B.prop(rng.pick(['spruce', 'spruce', 'pine', 'spruce', 'tree1']), x, z); } for (const [x, z] of isles) if (free(x, z)) B.prop(rng.pick(['pine', 'tree0', 'tree2']), x, z);
  return B.done({ start, exit, marks, mids: [B.open(...ring(1.6, 24)), B.open(...ring(3.4, 25)), B.open(...ring(5, 26))], face: into });
}
const Q = quest({ marks: 3 }), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const EVE = { fog: [0.62, 0.26, 0.24], day: [0.2, 0.12, 0.17], sunlight: [0.5, 0.2, 0.16], top: [0.035, 0.022, 0.085], disk: [1, 0.52, 0.34] }, NIGHT = { fog: [0.2, 0.08, 0.17], day: [0.09, 0.06, 0.13], sunlight: [0.05, 0.02, 0.04], top: [0.01, 0.009, 0.036], disk: [0, 0, 0] };
export const lake = {
  id: 'lake', build, ...Q,
  look: { kit: [L.water, L.sand, L.turf, L.boards, L.oldwood, L.felt, L.white, L.lit], lamp: [1, 0.78, 0.5], ambient: [0.016, 0.012, 0.02], fog: EVE.fog, far: 105, torch: 1.4, mirror: true, water: { layer: L.water, bed: L.sand, deep: 0.1, wave: 0.7, tint: [0.12, 0.08, 0.2] }, sky: { top: EVE.top, cloud: [0.85, 0.2, 0.46], cover: 0.36, speed: 0.6, disk: EVE.disk, at: [2.6, 0.035], size: 0.9994, veil: [1, 0.18, 0.5], band: [0.62, 0.3, 0.66], dream: [1.25, 0, 0, 2.2], ridge: [0.03, 0.02, 0.04, 0.03] }, day: EVE.day, sunlight: EVE.sunlight, sun: { a: 2.6, up: 0.3 }, sway: [0.1, 0.05] },
  /** С каждым фонарём закат гаснет, а звёзд в воде больше. */
  mood(w) { const k = clamp(Q.stage(w, 12) / 3), b = lake.look; return { fog: mix(EVE.fog, NIGHT.fog, k), day: mix(EVE.day, NIGHT.day, k), sunlight: mix(EVE.sunlight, NIGHT.sunlight, k), sky: { ...b.sky, top: mix(EVE.top, NIGHT.top, k), disk: mix(EVE.disk, NIGHT.disk, k), cloud: mix(b.sky.cloud, [0.4, 0.08, 0.24], k), dream: [1.25 + 0.75 * k, 0.5 * k, 0, 2.2] } }; },
  /** Фонари: пока не зажгли — только в воде. Дверь до поры тоже. */
  extra(w, m, t) {
    const B = [], box = (o) => B.push({ a: 0, fl: 0, ce: 40, ...o }); m.spots.marks.forEach((k, i) => { const on = w.task.on[i], u = on ? {} : { under: 1 }, at = (y, W, H, layer, self = 0) => box({ x: k.x, y, z: k.z, w: W, h: H, d: W, layer, self, ...u }); at(1.6, 0.1, 3.2, L.felt); at(0.16, 0.24, 0.32, L.felt); at(3.6, 0.4, 0.07, L.felt); at(3.36, 0.26, 0.4, L.lamp, 2.2 + 0.3 * Math.sin(t * 1.7 + i)); });
    if (!w.open) { const e = m.spots.exit; box({ x: e.x, y: 1.09, z: e.z, a: e.a + Math.PI, w: 1.3, h: 2.18, d: 0.1, layer: L.metal, under: 1 }); box({ x: e.x + Math.sin(e.a) * 0.05, y: 1.05, z: e.z - Math.cos(e.a) * 0.05, a: e.a + Math.PI, w: 1.1, h: 2.1, d: 0.08, layer: L.exit, edge: L.metal, under: 1 }); } return B;
  },
  /** Ненайденный фонарь иногда звенит, как стакан. */
  step(w, m, api, dt) { Q.step(w, m, api, dt); if (w.t > (w.task.next ?? 5)) { w.task.next = w.t + 6.5; const p = w.pl[0], L = m.spots.marks.filter((_, i) => !w.task.on[i]).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); if (L[0]) api.event('sound', null, { name: 'ping', x: L[0].x, z: L[0].z, far: 60, vol: 0.5 }); } },
  dread: (w, m, p) => clamp(0.05 + depth(m, p) * 0.06 + Q.stage(w) * 0.07), hum: 0, distant: '', noise: { mark: 'light', power: 'chime' },
  sounds: () => [['wind', 'wind', 0.12], ['shore', 'water', 0.05], ['bugs', 'crickets', 0.05]],
};
