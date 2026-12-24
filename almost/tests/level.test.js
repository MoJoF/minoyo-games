// Уровни: из любого зерна получается место, которое можно пройти.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, ready } from '../js/levels/index.js';
import { pack } from '../js/coop.js';
import { createWorld, mapOf, step, walk, DT } from '../js/sim.js';
import { blocked, cellOf, createMap, field, floorAt, midOf, move, sees } from '../js/map.js';

const only = process.env.ONLY;   // например ONLY=camp: только это место
LEVELS.forEach((L, lv) => { if (only && only !== L.id) return;
  const many = { nobody: 25, yellow: 60 }[L.id] || 30;   // большие уровни строятся долго
  test(`${L.id}: ${many} зёрен, до всего можно дойти`, () => {
    for (let seed = 1; seed <= many; seed++) {
      const m = L.build(seed), s = m.spots, F = field(m, null, ...s.start), at = (p) => F[cellOf(m, ...p)] / 10, why = `зерно ${seed}`, things = [...(s.panel ? [s.panel] : []), ...(s.marks || []), s.exit], w = createWorld(lv, seed, [{ id: 1, hero: 'aurora' }]);
      assert.equal(w.it.length, s.items.length, `${why}: вещей на карте и в задании поровну`); if (L.quest) assert.equal(w.task.on.length, (s.marks || []).length, `${why}: дел на карте и в задании поровну`); if (L.goal(w)[0] === 'panel' || ['yellow', 'nobody'].includes(L.id)) assert.ok(s.panel, why);
      const near = ([x, z]) => { let b = [x, z], v = 1e9; for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) { const c = cellOf(m, x + i * 0.5, z + j * 0.5), q = midOf(m, c), d = Math.hypot(q[0] - x, q[1] - z); if (c >= 0 && F[c] < 65535 && d < Math.min(v, 1.3)) { v = d; b = q; } } return b; }, items = s.items.map(near);   // вещь может лежать на столе: берут её, стоя рядом
      for (const p of [...things.map((q) => q.out), ...items, ...s.mids]) { assert.ok(at(p) < 6000, `${why}: не дойти до ${p}`); assert.ok(!blocked(m, null, ...p), `${why}: ${p} в стене`); }
      if (!L.round) assert.ok(at(s.exit.out) > 15, `${why}: выход слишком близко`); for (const p of items) assert.ok(at(p) > 5, `${why}: вещь у самого начала`);   // round — выходят там же, где вошли
      for (const q of things) { assert.ok(Math.hypot(q.x - q.out[0], q.z - q.out[1]) < 1.5, `${why}: не дотянуться до ${JSON.stringify(q)}`); assert.ok(sees(m, null, ...q.out, q.x + Math.sin(q.a) * 0.1, q.z - Math.cos(q.a) * 0.1), `${why}: не видно со своего места: ${JSON.stringify(q)}`); }
      if (!L.look.day) { const open = m.wall.reduce((n, v, c) => n + (!v && !m.stuff[c] && F[c] === 65535 ? 1 : 0), 0); assert.ok(open < 40, `${why}: замуровано клеток: ${open}`); }
    }
  });
  test(`${L.id}: одно зерно — одно и то же место`, () => { assert.deepEqual(L.build(77), L.build(77)); const [a, b] = [77, 78].map((k) => L.build(k)); assert.notDeepEqual([a.wall, a.stuff, a.props], [b.wall, b.stuff, b.props]); });
});

/** Комната 10 на 10 м: справа уступ высотой h, снизу к нему пандус. */
const room = (h) => { const m = createMap(20, 20); for (let c = 0; c < 400; c++) { const i = c % 20, j = Math.floor(c / 20); m.wall[c] = i && j && i < 19 && j < 19 ? 0 : 1; if (i >= 12) m.y[c] = h; } return m; };
test('уступ не пускает наверх, но с него можно сойти', () => { const m = room(1), p = { x: 4, z: 5 }; for (let k = 0; k < 200; k++) move(m, null, p, 0.05, 0); assert.ok(p.x < 6); const q = { x: 8, z: 5 }; for (let k = 0; k < 200; k++) move(m, null, q, -0.05, 0); assert.ok(q.x < 2); assert.equal(field(m, null, 4, 5)[cellOf(m, 8, 5)], 65535, 'путь через уступ не ведёт'); });
test('по пандусу поднимаются, и высота меняется плавно', () => { const m = room(1); for (let j = 1; j < 19; j++) for (let i = 7; i < 12; i++) { m.y[j * 20 + i] = (i - 6.5) * 0.2; m.rise[j * 20 + i] = 0.2; } const p = { x: 2, z: 5 }; let was = 0; for (let k = 0; k < 120; k++) { move(m, null, p, 0.05, 0); const y = floorAt(m, p.x, p.z); assert.ok(Math.abs(y - was) < 0.05); was = y; } assert.equal(was, 1); assert.ok(field(m, null, 2, 5)[cellOf(m, 8, 5)] < 100); });
test('жёлтые комнаты: большие, над предохранителями горит лампа, люди стоят поодаль, свет убывает', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const m = LEVELS[0].build(seed), s = m.spots, odd = m.props.filter((p) => p.kind.startsWith('odd')), why = `зерно ${seed}`; assert.ok(m.w * 0.5 >= 110); assert.ok(m.doors.length <= 80, why); assert.ok(odd.length >= 5, `${why}: людей ${odd.length}`); for (const p of odd) assert.ok(Math.hypot(p.x - s.start[0], p.z - s.start[1]) > 16, why);
    for (const [x, z] of s.items) assert.ok(m.lamps.some((l) => !l.kind && Math.hypot(l.x - x, l.z - z) < 1), `${why}: нет лампы`); for (const k of [0, 1]) assert.ok(m.props.filter((p) => p.kind === 'arrow' && p.when === k).length >= 3, `${why}: мало стрелок ${k}`);
  }
  const w = createWorld(0, 5, [{ id: 1, hero: 'aurora' }]); let was = 9; for (const i of [null, ...w.it]) { if (i) i.by = 1; const v = LEVELS[0].light(w, 0); assert.ok(v < was && v > 0.4); was = v; }
});
const big = LEVELS.findIndex((L) => L.id === 'nobody');
test('никого: место огромное и разной высоты, стоящие не двигаются', () => {
  for (let seed = 1; seed <= 5; seed++) { const m = mapOf(big, seed), w = createWorld(big, seed, [{ id: 1, hero: 'aurora' }]), odd = () => m.props.filter((p) => p.kind.startsWith('odd')).map((p) => [p.x, p.z]), was = odd(); assert.ok(m.w * 0.5 >= 200 && m.h * 0.5 >= 200); const free = Array.from(m.y).filter((_, c) => !m.wall[c]); assert.ok(Math.max(...free.slice(0, 60000)) - Math.min(...free.slice(0, 60000)) > 1.5); assert.ok(m.solids.length > 1200); assert.ok(was.length > 20);
    for (const [x, z] of was) assert.ok(Math.hypot(x - m.spots.start[0], z - m.spots.start[1]) > 12, 'у начала никто не стоит'); assert.ok([0, 1].every((k) => m.props.filter((p) => p.kind === 'arrow' && p.when === k).length >= 5), `зерно ${seed}: мало стрелок`); for (let k = 0; k < 120; k++) { walk(w, m, w.pl[0], { mx: 0, mz: 1, a: 0, pi: 0 }, DT); step(w, m); } assert.deepEqual(odd(), was); }
});
test('открытый сразу уровень виден в списке, остальные — по порядку', () => { assert.deepEqual(ready(1, false), LEVELS.map((L, i) => i).filter((i) => !i || LEVELS[i].free)); assert.equal(ready(1, true).length, LEVELS.length); });
test('никого: снимок для друзей остаётся небольшим', () => { const w = createWorld(big, 4, ['aurora', 'richard', 'rachel'].map((hero, i) => ({ id: i + 1, hero }))); const n = JSON.stringify(pack(w, [])).length; assert.ok(n < 5000, `знаков: ${n}`); });
