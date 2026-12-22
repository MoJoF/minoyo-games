// Забег: комнаты, враги, боссы, бонусы
import { SHOW, LOOP, cuesAt, tossOf, dropOf, inSaya } from '../js/show.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorld, step, isPlayer, STEP, shoot, zone, addHero, dropHero } from '../js/sim.js';
import { FOES, ACTS, spawnFoe } from '../js/foes.js';
import { BOONS, giveBoon, offerFor, freshMods } from '../js/boons.js';
import { CHAPTERS, LAST, SCENES, lineOf, placeOf } from '../js/run.js';
import { HALF, roomOf, buildLevel } from '../js/level.js';
import { HERO_IDS } from '../js/heroes.js';
import { botInput } from '../js/bot.js';
import { makeRng } from '../js/math.js';

const idle = { mx: 0, mz: 0, aim: null };
/** Двор без волн: героиня и один враг. */
function duel(kind, foe, z = 1.6) {
  const w = newWorld(3, [kind]); w.waveT = 1e9; const h = w.ents[0], f = spawnFoe(w, foe, 1);
  Object.assign(h, { x: 0, z: 3, f: 0 }); Object.assign(f, { x: 0, z: 3 + z, f: Math.PI, st: 'idle', t: 0, wait: 99 }); w.events.length = 0; return { w, h, f };
}
const run = (w, sec, inp = idle) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [inp]); ev.push(...w.events); w.events.length = 0; } return ev; };
const count = (ev, type) => ev.filter((e) => e.type === type).length;

test('лучник стреляет, блок в последний миг возвращает стрелу', () => {
  const a = duel('yaomi', 'archer', 6); a.f.wait = 0; run(a.w, 2); assert.ok(a.h.hp < 100, 'без защиты ранит');
  const { w, h, f } = duel('yaomi', 'archer', 6); shoot(w, f, Math.PI, 'arrow', 17, 12, 4); f.wait = 99;
  while (w.shots[0].z - h.z > 1.6) step(w, [idle]);
  const ev = run(w, 1.2, { ...idle, block: true, aim: 0 }); assert.equal(count(ev, 'parry'), 1); assert.equal(h.hp, 100); assert.ok(f.hp < f.maxHp, 'стрела вернулась');
});
test('ронин в защите почти неуязвим спереди, после парирования открыт', () => {
  const front = duel('yaomi', 'ronin'), hit = (d) => { const hp = d.f.hp; step(d.w, [{ ...idle, atk: true, aim: 0 }]); run(d.w, 0.35); return hp - d.f.hp; };
  const g = hit(front); front.f.st = 'stagger'; front.f.t = 0; run(front.w, 0.4); front.f.st = 'stagger'; front.f.t = 0; const o = hit(front); assert.ok(o > g * 3, `${g} → ${o}`);
});
test('ассасин слаб здоровьем, но бьёт серией', () => { const { w, h, f } = duel('aurora', 'assassin', 1.4); f.st = 'wind'; f.t = 0; f.chain = 0; w.rs = 1; run(w, 3); assert.ok(h.hp < 125); assert.ok(FOES.assassin.hp < FOES.swordsman.hp); });
test('опасный круг: блок не спасает, уворот спасает, вне круга безопасно', () => {
  const put = (x) => { const d = duel('yaomi', 'swordsman', 9); zone(d.w, 'blast', x, 3, { r: 1.7, at: 0.5, dmg: 20 }); return d; };
  const a = put(0); run(a.w, 0.7, { ...idle, block: true, aim: 0 }); assert.ok(a.h.hp <= 82);
  const b = put(0); run(b.w, 0.4); step(b.w, [{ ...idle, dodge: true }]); run(b.w, 0.3); assert.equal(b.h.hp, 100);
  const c = put(4); run(c.w, 0.7); assert.equal(c.h.hp, 100);
});
test('каждый приём каждого босса кончается, ничего не ломает и способен ранить', () => {
  const BOOK = { tomoe: ['reap', 'lunge', 'whirl', 'vault', 'gale'], ito: ['chain', 'wheel', 'sickle', 'smoke', 'web'], shogun: ['combo', 'flurry', 'ichi', 'iaido', 'crescent', 'spear', 'night', 'thunder'], oni: ['slam', 'sweep', 'charge'], kitsune: ['fan', 'rain', 'blink', 'claw', 'spiral'] };
  for (const [boss, own] of Object.entries(BOOK)) { const list = [...own, 'roar']; for (const act of list) for (const rage of [0, 1]) {
    let hurt = 0;
    for (const z of [1.8, 4, 7]) {
      const { w, h, f } = duel('aurora', boss, z); h.hp = h.maxHp = 9999; Object.assign(f, { st: 'act', act, t: 0, tp: 0, rage, again: 0 }); run(w, (ACTS[act].dur + 0.3) * (act === 'iaido' ? 3 : 1));
      assert.notEqual(f.st === 'act' && f.act === act && f.t > ACTS[act].dur, true, act); assert.ok(Math.abs(f.x) <= HALF && Math.abs(f.z) <= HALF && Number.isFinite(f.x)); run(w, 1); hurt += 9999 - h.hp;
    }
    assert.ok(hurt > 0, `${boss} ${act}`);
  } }
});
const act = (d, name, rage = 0) => { Object.assign(d.f, { st: 'act', act: name, t: 0, tp: 0, rage, again: 0 }); d.h.hp = d.h.maxHp = 9999; return d; };
test('цепь Ито притягивает к серпу; отбитая гиря никого не тянет, уворот спасает', () => {
  const a = act(duel('yaomi', 'ito', 7), 'chain'); run(a.w, 1.3); assert.ok(Math.hypot(a.h.x - a.f.x, a.h.z - a.f.z) < 2.6, 'подтащила'); const hp = a.h.hp; run(a.w, 0.5); assert.ok(a.h.hp < hp, 'серп');
  const b = act(duel('reya', 'ito', 7), 'chain'); run(b.w, 0.72); const ev = run(b.w, 1, { ...idle, block: true, aim: 0 }); assert.equal(count(ev, 'parry'), 1); assert.ok(Math.hypot(b.h.x - b.f.x, b.h.z - b.f.z) > 5); assert.equal(b.h.hp, 9999);
  const c = act(duel('yaomi', 'ito', 7), 'chain'); run(c.w, 0.75); step(c.w, [{ ...idle, dodge: true, mx: 1 }]); run(c.w, 1.2); assert.equal(c.h.hp, 9999);
});
test('после притягивания есть время отбить серп', () => { const d = act(duel('yaomi', 'ito', 6), 'chain'); run(d.w, 1.38); assert.equal(d.h.st === 'hurt' && d.h.t < 0.1, false); const ev = [...run(d.w, 0.05), ...run(d.w, 0.4, { ...idle, block: true, aim: Math.atan2(d.f.x - d.h.x, d.f.z - d.h.z) })]; assert.equal(count(ev, 'parry'), 1); });
test('круг цепи не достаёт вплотную и далеко', () => { for (const [z, hit] of [[1.5, false], [4, true], [7.5, false]]) { const d = act(duel('yaomi', 'ito', z), 'wheel'); run(d.w, 1.3); assert.equal(d.h.hp < 9999, hit, `${z}`); } });
test('из дыма Ито выходит за спиной, а в дыму её не ранить', () => {
  const d = act(duel('yaomi', 'ito', 2), 'smoke'); run(d.w, 0.5); assert.ok(d.f.hid); assert.ok(d.f.z < d.h.z, 'за спиной'); const hp = d.f.hp; step(d.w, [{ ...idle, atk: true, aim: Math.PI }]); run(d.w, 0.2); assert.equal(d.f.hp, hp); run(d.w, 1.4); assert.ok(!d.f.hid);
});
test('нагината Томоэ вплотную бьёт вдвое слабее', () => { const hurt = (z) => { const d = act(duel('yaomi', 'tomoe', z), 'reap'); d.f.vz = 0; d.w.rs = 1; run(d.w, 0.68); return 9999 - d.h.hp; }; assert.ok(hurt(3.6) > hurt(1.2) * 1.5, `${hurt(3.6)} ${hurt(1.2)}`); });
test('отбитая молния возвращается и открывает Куроно; фаз у него три', () => {
  const d = act(duel('reya', 'shogun', 7), 'thunder', 2); d.w.zones = []; let ev = []; for (let i = 0; i < 180; i++) { d.w.zones = []; const s = d.w.shots[0], near = s && !s.back && Math.hypot(s.x - d.h.x, s.z - d.h.z) < 2.6; step(d.w, [{ ...idle, block: !!near, aim: 0 }]); ev.push(...d.w.events); d.w.events.length = 0; }
  assert.equal(count(ev, 'parry'), 1); assert.equal(d.f.st, 'stagger'); assert.ok(d.f.hp < d.f.maxHp);
  const e = duel('yaomi', 'shogun', 6); e.h.hp = e.h.maxHp = 1e6; const seen = new Set(); for (const k of [0.6, 0.25]) { e.f.st = 'idle'; e.f.hp = e.f.maxHp * k; step(e.w, [idle]); seen.add(e.f.rage); } assert.deepEqual([...seen], [1, 2]);
});
test('редкий гость приходит вместо элиты, слабее настоящего босса', () => {
  let guests = 0; for (let s = 1; s <= 40; s++) { const w = newWorld(s, ['yaomi'], 'run'); w.scene = null; w.phase = 'travel'; w.phaseT = 9; w.depth = 6; step(w, [idle]); assert.equal(w.depth, 7); for (let i = 0; i < 90; i++) step(w, [idle]); const g = w.ents.find((e) => e.kind === 'oni'); if (g) { guests++; assert.ok(g.maxHp < FOES.oni.hp * 0.6); assert.equal(w.ents.filter((e) => !isPlayer(e)).length, 1); } else assert.ok(w.ents.some((e) => e.elite)); }
  assert.ok(guests > 6 && guests < 28, `${guests}`);
});
test('босса открывают три парирования подряд', () => {
  const { w, h, f } = duel('yaomi', 'oni', 2); assert.equal(FOES.oni.poise, 3); h.hp = h.maxHp = 9999; let n = 0;
  for (let k = 0; k < 3; k++) { Object.assign(f, { st: 'act', act: 'sweep', t: 0, tp: 0, x: 0, z: 5, f: Math.PI }); Object.assign(h, { x: 0, z: 3, st: 'idle', t: 0, vx: 0, vz: 0 }); run(w, 0.5); n += count(run(w, 0.4, { ...idle, block: true, aim: 0 }), 'parry'); }
  assert.equal(n, 3); assert.equal(f.st, 'stagger');
});
test('бонусы: три разных, чужих нет, лимит соблюдается, каждый применяется', () => {
  const rng = makeRng(4);
  for (const kind of HERO_IDS) { const e = { kind, hp: 50, maxHp: 100, m: freshMods(), boons: {} };
    for (let i = 0; i < 60; i++) { const o = offerFor(e, rng, i % 4 === 0); assert.equal(new Set(o).size, o.length); for (const id of o) assert.ok(!BOONS[id].hero || BOONS[id].hero === kind); if (!o.length) break; giveBoon(e, o[i % o.length]); assert.ok(e.boons[o[i % o.length]] <= BOONS[o[i % o.length]].max); } }
});
test('бонусы в бою: феникс, зеркало, крит, жажда, игла, яд, искра', () => {
  let d = duel('yaomi', 'swordsman'); giveBoon(d.h, 'phoenix'); d.h.hp = 5; Object.assign(d.f, { st: 'wind', t: 0, chain: 9 }); run(d.w, 1); assert.ok(d.h.hp > 5 && !d.w.over);
  d = duel('yaomi', 'swordsman'); giveBoon(d.h, 'leech'); d.h.hp = 50; d.f.hp = 1; step(d.w, [{ ...idle, atk: true, aim: 0 }]); run(d.w, 0.4); assert.equal(d.h.hp, 54);
  d = duel('luna', 'swordsman', 3); giveBoon(d.h, 'pierce'); const g = spawnFoe(d.w, 'swordsman', 1, false, [0, 8]); Object.assign(g, { st: 'idle', wait: 99 }); const hp = g.hp; step(d.w, [{ ...idle, atk: true, aim: 0 }]); run(d.w, 0.6); assert.ok(g.hp < hp && d.f.hp < 50, 'пробивает двоих');
  d = duel('reya', 'ronin'); giveBoon(d.h, 'venom'); d.f.f = 0; step(d.w, [{ ...idle, atk: true, aim: 0 }]); assert.ok(run(d.w, 3).filter((e) => e.type === 'hit' && e.soft).length >= 4, 'яд');
  d = duel('yaomi', 'swordsman'); giveBoon(d.h, 'spark'); d.h.hits = 3; const q = spawnFoe(d.w, 'swordsman', 1, false, [2, 6]); q.wait = 99; step(d.w, [{ ...idle, atk: true, aim: 0 }]); assert.equal(count(run(d.w, 0.4), 'spark'), 1); assert.ok(q.hp < q.maxHp);
});
test('комнаты: по зерну одинаковы, проходимы, вход свободен', () => {
  for (const theme of ['yard', 'grove', 'castle']) for (let s = 1; s < 60; s++) {
    const r = roomOf({ s, theme, boss: s % 9 === 0 }), n = { box: 0, sph: 0, cyl: 0, cone: 0 }; buildLevel((k) => { n[k]++; }, r); for (const k in n) assert.ok(n[k] <= 600, `${theme} ${s}: ${k} ${n[k]}`);
    assert.ok(r.colliders.length >= 4); for (const [i, c] of r.colliders.entries()) { assert.ok(Math.hypot(c.x, c.z - 6) > c.r + 1.9, 'вход'); for (const b of r.colliders.slice(i + 1)) assert.ok(Math.hypot(b.x - c.x, b.z - c.z) > b.r + c.r + 1.2); }
  }
});
test('у каждой сцены есть слова для каждой героини', () => { for (const id of ['start', 'end', ...CHAPTERS.flatMap((c) => [c.boss + '0'])]) for (let i = 0; i < SCENES[id].length; i++) for (const k of HERO_IDS) assert.ok(lineOf(id, i, k).text.length > 3); assert.equal(placeOf(LAST).kind, 'boss'); });
test('забег идёт до победы: разговоры, бонусы, три босса; мир остаётся чистыми данными', () => {
  for (const heroes of [['aurora'], ['yaomi', 'reya']]) {
    let w = newWorld(8, heroes, 'run'); const bosses = new Set(); let boons = 0;
    for (let i = 0; i < 60 * 60 * 25 && !w.over; i++) {
      step(w, w.ents.filter(isPlayer).map((h) => botInput(w, h))); for (const e of w.ents) { if (isPlayer(e)) e.hp = e.maxHp; else if (FOES[e.kind].boss) bosses.add(e.kind); }
      boons += count(w.events, 'boon'); w.events.length = 0; if (i % 997 === 0) w = JSON.parse(JSON.stringify(w));   // сохранили и загрузили посреди боя
    }
    assert.ok(w.won, `глубина ${w.depth} ${w.phase}`); for (const c of CHAPTERS) assert.ok(bosses.has(c.boss), c.boss); assert.equal(boons, (LAST - 1) * heroes.length);
  }
});
test('павшую подругу поднимают после комнаты, ушедшая не мешает, новая входит посреди игры', () => {
  const w = newWorld(5, ['yaomi', null, 'luna'], 'run'); const inp = (o) => { const a = []; for (const h of w.ents.filter(isPlayer)) a[h.player] = { ...idle, ...o }; return a; };
  step(w, inp({ skip: true })); assert.equal(w.phase, 'fight'); const l = w.ents.find((e) => e.player === 2); l.hp = 0; l.st = 'dead'; w.left = 0; w.waveT = 0;
  for (let i = 0; i < 120; i++) step(w, inp({})); assert.equal(w.phase, 'boon'); assert.ok(l.hp > 0);
  for (let i = 0; i < 30; i++) step(w, inp({})); step(w, [{ ...idle, pick: 1 }]); assert.equal(w.phase, 'boon', 'ждём вторую'); dropHero(w, 2); step(w, [idle]); assert.equal(w.phase, 'travel');
  addHero(w, 1, 'reya'); for (let i = 0; i < 60; i++) step(w, inp({})); assert.equal(w.depth, 2); assert.equal(w.ents.filter(isPlayer).length, 2);
});

test('номера героинь на экране выбора: времена по порядку, номер кончается до повтора и возвращается в ту же позу', () => {
  const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, msg), turn = (a, b, msg) => { const n = (a - b) / (2 * Math.PI); near(n, Math.round(n), msg); };
  for (const [kind, S] of Object.entries(SHOW)) {
    const end = S.keys.at(-1)[0]; assert.ok(end < LOOP - 4, kind);
    for (const k of ['keys', 'left', 'look', 'body', 'elbow']) {
      for (let i = 1; i < S[k].length; i++) assert.ok(S[k][i][0] > S[k][i - 1][0], `${kind} ${k} ${i}`);
      const [t0, first] = S[k][0], [t1, last] = S[k].at(-1); assert.equal(t0, 0); assert.equal(t1, end, `${kind} ${k}`);
      if (k === 'keys') assert.deepEqual(first, last); else first.forEach((v, i) => (k === 'body' && i === 2 ? turn : near)(v, last[i], `${kind} ${k} возвращается`));
    }
    for (const [i, foot] of S.feet.entries()) {   // шаги одной ноги не накладываются, стопа приходит туда, откуда ушла, и туда же, куда повернулось тело
      for (let j = 1; j < foot.length; j++) { assert.ok(foot[j][1] > foot[j][0] && foot[j][0] >= (foot[j - 1][1] && j > 1 ? foot[j - 1][1] : 0) - 1e-9, `${kind} шаг ${i}:${j}`); assert.ok(foot[j][1] <= end); }
      const a = foot[0], z = foot.at(-1).slice(2); [0, 1, 3].forEach((k) => near(a[k], z[k], `${kind} стопа ${i}`)); near(z[2] - a[2], S.body.at(-1)[1][2] - S.body[0][1][2], `${kind} разворот стопы ${i}`);
    }
    for (const [a, b, n] of S.twirl) assert.ok(b > a && b < end && Number.isInteger(n), kind);
    for (const [t] of S.cues) assert.equal(cuesAt(kind, t - 0.001, t).length >= 1, true);
    assert.equal(tossOf(S, 0), 0); assert.equal(tossOf(S, end), 0); assert.equal(dropOf(S, 0), 0); assert.equal(dropOf(S, end), 0);
  }
  const Y = SHOW.yaomi; assert.equal(inSaya(0, Y), 1); assert.equal(inSaya((Y.out + Y.into) / 2, Y), 0); assert.equal(inSaya(Y.click, Y), 1);
});
