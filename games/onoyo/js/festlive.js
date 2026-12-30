// Праздник в движении: светлячки, танцоры вокруг барабана, тесто, котёл и коза в домике с данго, кольца в воздухе. Что происходит — festplay.js и dango.js, вещи, которые стоят на месте, — festdraw.js.
import { TAU } from './math.js';
import { DOUGH, DRUM, STAND, hoop, maskOf, stick } from './festdraw.js';
import { beatAt, orderOf, potOf } from './dango.js';
import { BEAT, aimAt } from './festplay.js';

const RED = [0.9, 0.2, 0.16];
/** Рой светлячков: огоньки вокруг точки. */
export function swarm(put, x, y, z, time, k = 1, n = 9) { for (let i = 0; i < n; i++) { const a = time * (0.7 + (i % 3) * 0.24) + i * 2.4, r = k * (0.35 + 0.3 * Math.sin(time * 0.9 + i * 1.3)), b = 0.5 + 0.5 * Math.sin(time * 3 + i * 2.1); put('sph', x + Math.cos(a) * r, y + k * 0.4 * Math.sin(time * 1.1 + i * 1.9), z + Math.sin(a) * r, 0.09 + b * 0.05, 0.09 + b * 0.05, 0.09 + b * 0.05, [0.86, 1, 0.42], 0.6 + b * 0.4); } }
/** Танцоры вокруг барабана: идут по кругу, а когда удар мимо, сбиваются все сразу. Кого Яоми ещё не встретила, того в кругу нет. */
const RINGERS = ['kota', 'joiner', 'botan', 'saya', 'sota', 'lady', 'twins', 'gonta', 'mitsu', 'riku'];
const body = (key, n, kind, x, z, f, t, more) => ({ key, id: 900 + n, kind, who: kind, st: 'idle', t, vx: 0, vz: 0, hp: 1, maxHp: 1, folk: true, leg: 0, rx: x, rz: z, rf: f, ...more });
export function dancersOf(D, T) {
  const L = RINGERS.filter((k) => (k === 'gonta' ? T.f.gang === 'in' : k === 'mitsu' || k === 'riku' ? T.heard[k + '0'] : true)), late = D.laugh > 0;
  return L.map((k, i) => { const a = i / L.length * TAU + D.t * 0.16 + 0.3, r = 5.3 + (late ? 0.3 * Math.sin(i * 5 + D.t * 9) : 0); return body('dance' + i, i, k, DRUM[0] + Math.sin(a) * r, DRUM[1] + Math.cos(a) * r, a + Math.PI / 2 + (late ? Math.sin(D.t * 11 + i * 2) * 0.7 : 0), D.t / BEAT, { job: 'dance', trip: late }); });
}
/** Гости у прилавка и танцоры: их видно, пока идёт игра. Жителя с тем же именем на это время прячут. */
export function crowdOf(w, time) {
  if (w.drum) return dancersOf(w.drum, w.tale); if (!w.dango) return [];
  return [...w.dango.line, ...w.dango.gone].flatMap((q) => (q.who === 'twins' ? [-1, 1] : [0]).map((s) => { const v = q.v || 0; return body(`guest${q.id}${s}`, q.id * 3 + s, q.who, q.x + Math.cos(q.f) * s * 0.44, q.z - Math.sin(q.f) * s * 0.44, q.f, time + q.id, { vx: Math.sin(q.f) * v, vz: Math.cos(q.f) * v, talking: q.st === 'ask' && q.t < 2.4 }); }));
}
/** Чем заняты руки героини в игре: models.js. */
export function deedOf(w, e) { const c = w.dango?.cook[e.player], D = w.drum; return e.friend ? null : c ? { k: c.job || 'wait', t: c.t, flash: c.flash, n: c.got.length } : D ? { k: 'drum', t: D.t, flash: D.flash, n: Object.keys(D.done).length } : null; }
/** Откуда смотреть на игру: [x, z, дальность, наклон, поворот]. tall — экран выше, чем шире: панель внизу занимает больше места. */
export function viewOf(w, tall) { return w.dango ? [STAND[0] + 0.4, STAND[1] + (tall ? 4.6 : 3.4), tall ? 13 : 12.5, 0.36] : w.drum ? [DRUM[0] + 0.6, DRUM[1] + (tall ? 1.4 : 0), tall ? 16 : 13, 0.4, 1.12] : w.toss ? [-11, 10.4, 8.5, 0.5, Math.PI / 2] : w.scoop ? [-11.4, 3.4, 7, 0.75, Math.PI / 2] : null; }
/** Находка вместе с тем, что с ней сейчас делают: дрожит ли кожа барабана, сколько огоньков на столбике, какие маски висят, где кольца. */
export function markOf(w, m) {
  const f = w.tale.f; if (m.look === 'bigdrum') return { ...m, flash: w.drum?.flash || 0 }; if (m.look === 'rowpost') return { ...m, fill: f['row' + m.n] || 0 }; if (m.look === 'pegs') return { ...m, on: w.toss?.on || [] };
  return m.look === 'maskrack' ? { ...m, has: w.tale.q.fmasks === -1 ? ['fox', 'cat', 'oni', 'goat', 'zen'].filter((k) => k !== f.wear) : [] } : m;
}
/** Маска с праздника: её носят сбоку на голове, чтобы видеть салют и чтобы видели лицо. at — где голова, f — куда смотрит. */
export function wearMask(put, face, at, f) { const a = f - 0.95, x = at[0] + Math.sin(a) * 0.2, z = at[2] + Math.cos(a) * 0.2, c = Math.cos(a), s = Math.sin(a); maskOf((shape, dx, y, dz, sx, sy, sz, col, em = 0, r = 0, tilt = 0) => put(shape, x + dx * c + dz * s, y, z - dx * s + dz * c, sx, sy, sz, col, em, a + r, tilt), face, at[1] + 0.24, 0.56, 0.35); }
/** Палочки барабанщицы: от кисти вперёд. */
export function sticksOf(seg, v, f) { for (const h of [v.fist, v.left]) if (h) seg([h[0] - Math.sin(f) * 0.08, h[1] - 0.03, h[2] - Math.cos(f) * 0.08], [h[0] + Math.sin(f) * 0.36, h[1] + 0.06, h[2] + Math.cos(f) * 0.36], 0.05, [0.95, 0.84, 0.62], 0.5); }
/** Огни гостей домика, тесто, котёл, коза у прилавка, кольца в воздухе. goat — рисует козу. */
export function drawGames(put, w, time, goat) {
  const G = w.dango; if (G) {
    const [X, Z] = STAND, pot = potOf(G), y = 1.24; let raw = G.raw ? 3 : 0; for (const c of Object.values(G.cook)) if (c.job === 'roll') { const b = beatAt(c.t), s = 1 - 0.3 * Math.max(0, 1 - b * 5); put('sph', X - 2.4, y + 0.08, Z + 1.35, 0.7 / s, 0.44 * s, 0.6 / s, DOUGH.w, 0.4 + c.flash); for (let i = 0; i < c.n; i++) put('sph', X - 3.4, y, Z + 1.1 + i * 0.26, 0.24, 0.22, 0.24, [DOUGH.p, DOUGH.w, DOUGH.g][i], 0.5); }
    for (let i = 0; i < raw; i++) put('sph', X - 1.7, y, Z + 1.1 + i * 0.26, 0.24, 0.22, 0.24, [DOUGH.p, DOUGH.w, DOUGH.g][i], 0.5);
    if (pot) { pot.up.forEach((u, i) => { const a = i * 2.09 + time * 0.8; put('sph', X - 0.8 + Math.sin(a) * 0.3, u ? 1.48 + 0.03 * Math.sin(time * 6 + i) : 1.3, Z - 1.5 + Math.cos(a) * 0.3, 0.3, 0.26, 0.3, [DOUGH.p, DOUGH.w, DOUGH.g][i], u ? 0.6 : 0.2); }); }
    for (let i = 0; i < 5; i++) { const q = (time * 0.4 + i / 5) % 1; put('sph', X - 0.8 + Math.sin(i * 2.3 + time) * 0.3, 1.6 + q * 1.3, Z - 1.5, 0.4 * (1 - q) + 0.1, 0.3 * (1 - q) + 0.1, 0.3, [0.9, 0.93, 1], (pot ? 0.5 : 0.24) * (1 - q)); }
    if (G.soft) for (let i = 0; i < 3; i++) put('sph', X - 0.2 + i * 0.26, y + 0.04, Z + 1.5, 0.27, 0.24, 0.27, [DOUGH.p, DOUGH.w, DOUGH.g][i], 0.6);
    for (const c of Object.values(G.cook)) if (c.job === 'pick' && c.got) stick(put, X + 0.8, 1.25, Z + 1.75, c.got, 0.9); if (G.stick) stick(put, X + 2.6, 1.25, Z + 1.75, G.stick.balls, 0.9);
    for (const q of G.gone) if (q.st === 'bye' && q.last) for (let i = 0; i < Math.min(2, orderOf(q.who).n); i++) stick(put, q.x + Math.sin(q.f + 0.7 - i * 1.4) * 0.44, 1.05, q.z + Math.cos(q.f + 0.7 - i * 1.4) * 0.44, q.last, 0.62, orderOf(q.who).top);
    if (G.goat) { const g = G.goat, off = g.hits >= 3, k = off ? Math.min(1, g.t / 1.6) : 1 - Math.min(1, g.t / 1.3), gx = X + 3.6 + k * 6, gz = Z + 2.7 + k * 1.4; goat(put, gx, gz, off ? 1.4 : Math.PI + 1.1 * k, k > 0 ? time * 9 : 0, 0); if (off && G.lost && g.hits === 9) stick(put, gx + 0.7, 1.2, gz, 'pwg', 0.6, '', 0, 1.4); }
    if (G.ram > 0) for (let i = 0; i < 3; i++) put('sph', X + 6 + Math.sin(time * 9 + i) * 0.2, 0.9, Z + 1.6 + i * 0.1, 0.16, 0.14, 0.16, DOUGH.w, 0.5);
  }
  if (w.toss?.fly) { const f = w.toss.fly, k = f.t / 0.7, x = -11 - 1.7 * k; hoop(put, x, 1.2 + Math.sin(k * 3.14) * 0.9 + (1 - k) * 0.2, 10.4 - (f.x * k + aimAt(0) * (1 - k)) * 1.5, 0.2, RED, 0.7); }
  if (w.flies) for (const o of w.flies) if (o.st === 'fly') swarm(put, o.x, 1 + 0.2 * Math.sin(time * 0.8 + o.i), o.z, time + o.i * 3);
}
