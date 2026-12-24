// Помощники для проверок истории: дойти, заговорить, победить, дочитать. Сами проверки — в файлах *.test.js
import { GONE } from '../js/dusk.js';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive, set } from '../js/sim.js';
import { HEAT, leadOf, seen, shown, tale } from '../js/story.js';
import { PLACES } from '../js/places.js';
import { wordOf } from '../js/tale.js';
import { aimsOf } from '../js/where.js';

export const idle = { mx: 0, mz: 0, aim: null, run: false, block: false };
export const run = (w, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [{ ...idle, ...inp }]); ev.push(...w.events); w.events.length = 0; } return ev; };
/** Дочитать разговор; answers — какие ответы выбирать. На «точно пора зажечь фонарь?» отвечаем «пора», а с answers.wait — «ещё не время». */
export function read(w, answers = []) {
  for (let i = 0; i < 200 && w.phase === 'story'; i++) { const l = wordOf(w.scene, w.line); assert.ok(l && l.text, `пустая реплика: ${w.scene} ${w.line}`); if (l.ask) { run(w, 0.4); run(w, STEP, { pick: l.dusk ? (answers.wait ? 1 : 2) : answers.shift() || (l.purse || l.board ? l.ask.length : 1) }); } else run(w, 0.3, { next: true }); }
  assert.notEqual(w.phase, 'story', 'разговор кончается');
}
export const settle = (w, sec = 1) => { run(w, sec); if (w.phase === 'story') read(w); };
export const put = (w, x, z) => { for (const l of w.ents) if (l === leadOf(w) || l.friend) { l.x = l.px = x + (l.friend ? 0.9 : 0); l.z = l.pz = z; l.vx = l.vz = 0; if (l.st !== 'idle' && alive(l)) set(l, 'idle'); } };   // подруга — рядом: издалека она будит чужие отряды
/** Победить всех, кто не спит и спит рядом. */
export function beat(w, camp) { for (const e of w.ents) if (!isPlayer(e) && alive(e) && (!camp || e.camp === camp)) e.hp = e.yields ? 1 : 0; for (const e of w.ents) if (!isPlayer(e) && e.hp <= 0) set(e, 'dead'); run(w, 1); }
/** Метка задания не врёт: если дело сдвинуло задание, метка перед этим стояла здесь же. */
function guided(w, find) {
  const S = tale(w), T = w.tale, h = leadOf(w).hint, was = Object.keys(T.q).filter((id) => T.q[id] >= 0).map((id) => [id, T.q[id], S.count(id) || 0, aimsOf(w, id)]);
  return () => { for (const [id, q, n, aims] of was) if (T.q[id] !== GONE && (T.q[id] !== q || (S.count(id) || 0) > n) && !aims.some(([x, z]) => Math.hypot(x - h.x, z - h.z) < 3)) assert.fail(`метка «${id}», шаг ${q}: дело сделано в ${T.place} у ${find}, а она вела в ${JSON.stringify(aims)}`); };
}
export function act(w, find, answers) {
  const P = PLACES[w.tale.place], o = w.folk.find((f) => f.who === find), found = P.marks.find((q) => q.id === find && seen(w, q)), m = found && shown(w, found), at = o || m || (find === 'lamp' ? { x: P.lantern[0], z: P.lantern[1] } : null); assert.ok(at, `здесь нет ${find}`);
  for (const a of [0, 1.6, 3.1, 4.7]) { for (const e of w.ents) if (!isPlayer(e) && alive(e) && !e.kneel) e.sleep = true; w.quiet = 1; put(w, at.x + Math.sin(a) * 1.5, at.z + Math.cos(a) * 1.5); run(w, 0.1); const q = leadOf(w).hint; if (q && Math.hypot(q.x - at.x, q.z - at.z) < 0.6) break; }
  assert.ok(leadOf(w).hint, `рядом с ${find} есть что сделать`); const led = guided(w, find); run(w, STEP, { use: true }); if (w.phase === 'story') read(w, answers); led();
}
export function go(w, to) {
  const E = PLACES[w.tale.place].exits.find((e) => e.to === to), [hx, hz] = PLACES[w.tale.place].half; assert.ok(E, `из ${w.tale.place} есть дорога в ${to}`); for (const e of w.ents) if (!isPlayer(e)) e.sleep = true;
  put(w, E.side === 'e' ? hx - 0.5 : E.side === 'w' ? -hx + 0.5 : E.at, E.side === 's' ? hz - 0.5 : E.side === 'n' ? -hz + 0.5 : E.at); run(w, 2); assert.equal(w.tale.place, to);
}
/** «Последний удар»: три удара в срок, сотый удержать. */
export function forge(w) {
  act(w, 'anvil'); assert.ok(w.beat, 'счёт пошёл'); for (let n = 0; n < 3; n++) { for (let i = 0; i < 200 && w.beat.t < HEAT; i++) step(w, [idle]); step(w, [{ ...idle, use: true }]); w.events.length = 0; assert.equal(w.beat.n, n + 1, 'удар вовремя'); }
  settle(w, 4.5);
}
/** «Змей Дайки»: бегом туда и обратно по улице. */
export function fly(w) { put(w, -14, 2.6); for (let i = 0; i < 60 * 9 && w.phase !== 'story'; i++) step(w, [{ ...idle, run: true, mx: Math.floor(i / 200) % 2 ? -1 : 1 }]); w.events.length = 0; read(w); }
/** Куда можно дойти пешком от точки (x, z). */
export function flood(R, x, z) {
  const q = 0.5, r = 0.42, key = (i, j) => i + ',' + j, free = (a, b) => a > R.b.x0 && a < R.b.x1 && b > R.b.z0 && b < R.b.z1 && !R.wet(a, b) && !R.colliders.some((c) => Math.hypot(c.x - a, c.z - b) < c.r + r) && !R.boxes.some((c) => Math.abs(c.x - a) < c.hx + r && Math.abs(c.z - b) < c.hz + r);
  const seenAt = new Set(), todo = [[Math.round(x / q), Math.round(z / q)]]; seenAt.add(key(...todo[0]));
  while (todo.length) { const [i, j] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (!seenAt.has(k) && free((i + a) * q, (j + b) * q)) { seenAt.add(k); todo.push([i + a, j + b]); } } }
  return (X, Z, d) => { for (const k of seenAt) { const [i, j] = k.split(',').map(Number); if (Math.hypot(i * q - X, j * q - Z) < d) return true; } return false; };
}
