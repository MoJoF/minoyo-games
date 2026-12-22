// Обучение управлению: каждый урок проходится тем, чему учит, и ничем другим
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, step, isPlayer } from '../js/sim.js';
import { LESSONS, lesson, nextLesson } from '../js/school.js';
import { TEXT } from '../js/text.js';

const none = () => ({ mx: 0, mz: 0, aim: null, run: false, block: false });
const open = (id) => { const w = newWorld(3, ['yaomi'], 'school'); while (lesson(w).id !== id) nextLesson(w); return w; };
const gen = (w) => w.ents.find((e) => e.spar), hero = (w) => w.ents.find(isPlayer);
const to = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { mx: (b.x - a.x) / d, mz: (b.z - a.z) / d }; };
/** Как играет ученица: что делать на каждом шаге урока. */
const DO = {
  go: (w) => ({ mx: Math.sin(w.time), mz: -Math.cos(w.time) }), run: (w) => ({ mx: Math.sin(w.time), mz: Math.cos(w.time), run: true }), look: () => ({ look: 0.02 }),
  hit: (w) => ({ atk: Math.round(w.time * 60) % 20 === 0 }), skill: () => ({ skill: true }), ult: () => ({ ult: true }), eat: () => ({ heal: true }),
  dodge: (w) => ({ dodge: gen(w).st === 'wind' && gen(w).t > 0.8 && gen(w).t < 0.83 }),
  block: () => ({ block: true }),
  parry: (w) => ({ block: (gen(w).st === 'wind' && gen(w).t > 0.87) || (gen(w).st === 'strike' && gen(w).t < 0.12) }),
  talk: (w) => { const h = hero(w), o = gen(w); return Math.hypot(h.x - o.x, h.z - o.z) > 2 ? to(h, o) : { use: true }; },
};
const run = (w, act, secs) => { const said = []; for (let i = 0; i < secs * 60 && !said.includes('learnt'); i++) { step(w, [{ ...none(), ...act(w) }]); said.push(...w.events.splice(0).map((e) => e.type)); } return said; };

test('каждый урок проходится за двадцать секунд, и за последним идёт конец', () => {
  const w = newWorld(3, ['yaomi'], 'school'); let n = 0;
  while (lesson(w)) { const id = lesson(w).id, said = run(w, DO[id], 20); assert.ok(said.includes('learnt'), `урок «${id}» не засчитан: ${JSON.stringify(w.school)}`); for (let i = 0; i < 400 && lesson(w)?.id === id; i++) step(w, [none()]); n++; assert.notEqual(lesson(w)?.id, id); }
  assert.equal(n, LESSONS.length); assert.ok(w.events.some((e) => e.type === 'schooled')); assert.ok(hero(w).hp > 0 && !w.over); for (let i = 0; i < 300; i++) step(w, [none()]); assert.equal(w.school.i, LESSONS.length);
});
test('чужим действием урок не пройти', () => {
  for (const [id, by] of [['run', 'go'], ['look', 'go'], ['hit', 'block'], ['skill', 'hit'], ['dodge', 'block'], ['parry', 'block'], ['eat', 'go'], ['talk', 'hit'], ['block', 'go']]) { const w = open(id); assert.ok(!run(w, DO[by], 12).includes('learnt'), `«${id}» засчитан за «${by}»`); }
});
test('проиграть нельзя: метла жизней не отнимает, чучело не ломается', () => {
  const w = open('dodge'); run(w, none, 25); assert.equal(hero(w).hp, 5); assert.equal(w.school.n, 0); assert.equal(lesson(w).id, 'dodge');
  const v = open('hit'); v.school.n = -1e9; const s = v.ents.find((e) => e.kind === 'straw'), h = hero(v); h.x = s.x; h.z = s.z + 1.4; h.f = Math.PI; const said = run(v, DO.hit, 20); assert.ok(said.filter((t) => t === 'hit').length > 10); assert.equal(s.hp, s.maxHp); assert.equal(v.kills, 0);
});
test('на каждый урок есть слова и подсказка для каждого устройства, и они влезают', () => {
  const N = TEXT.school, ids = LESSONS.map((l) => l.id); assert.deepEqual(Object.keys(N.words), ids); assert.deepEqual(Object.keys(N.how), ids);
  for (const id of ids) { assert.ok(N.words[id].length <= 120, id); for (const d of ['keyboard', 'pad', 'touch']) assert.ok(N.how[id][d] && N.how[id][d].length <= 46, `${id}, ${d}`); }
});
