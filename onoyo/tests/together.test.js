// Жизни и история вдвоём: на одном экране и по сети (хозяин и гость в одном процессе, между ними задержка)
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive, set, strike, zone } from '../js/sim.js';
import { newStory, joinStory, tale, leadOf, pal, readSave, saveOf, MATES } from '../js/story.js';
import { createHost, createGuest, dropHero, pack, unpack, snapshot } from '../js/coop.js';
import { botInput } from '../js/bot.js';
import { PLACES, placeRoom } from '../js/places.js';
import { roomOf } from '../js/level.js';
import { clearWay, freeAt, pathTo, wayTo } from '../js/way.js';
import { flood, settle, act } from './walk.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false };
const run = (w, sec, ...inp) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [0, 1, 2, 3].map((i) => ({ ...idle, ...inp[i] }))); ev.push(...w.events); w.events.length = 0; } return ev; };
const skip = (w) => { for (let i = 0; i < 300 && w.phase === 'story'; i++) run(w, 0.1, { next: true, skip: true, pick: 1 }); assert.equal(w.phase, 'fight'); };
const at = (w, i) => w.ents.find((e) => e.player === i);
const put = (e, x, z) => { e.x = e.px = x; e.z = e.pz = z; e.vx = e.vz = 0; };
/** Мир без врагов рядом, все живы и на ногах. */
function fresh(opt = {}) { const w = newStory(5, null, opt); skip(w); w.ents = w.ents.filter(isPlayer); w.live = {}; w.later = []; return w; }
const foe = (w) => ({ id: 999, kind: 'ronin', x: w.x, z: w.z + 1.2, f: Math.PI, hp: 50, r: 0.42, m: { dmg: 1, push: 1, take: 1 }, boons: {}, vx: 0, vz: 0, st: 'act', t: 0, hit: [] });

test('удар снимает одну жизнь, тяжёлый — две, следом миг передышки', () => {
  const w = fresh(), h = leadOf(w); assert.equal(h.hp, 5); assert.equal(h.maxHp, 5);
  strike(w, foe(h), h, 9, 1); assert.equal(h.hp, 4); strike(w, foe(h), h, 9, 1); assert.equal(h.hp, 4, 'второй удар подряд не считается');
  run(w, 1.2); strike(w, foe(h), h, 26, 1); assert.equal(h.hp, 2);
});
test('рис лечит, его три порции; полную героиню не кормят; трудный путь — три жизни', () => {
  const w = fresh(), h = leadOf(w); run(w, 0.2, { heal: true }); assert.equal(h.rice, 3, 'сытая не ест');
  h.hp = 1; run(w, STEP, { heal: true }); assert.equal(h.rice, 2); run(w, 0.8); assert.equal(h.hp, 4); h.hp = 1; h.rice = 0; run(w, 1, { heal: true }); assert.equal(h.hp, 1);
  const hard = fresh({ lives: 3 }); assert.equal(leadOf(hard).maxHp, 3); assert.equal(leadOf(newStory(1, readSave(saveOf(hard)))).maxHp, 3, 'сохранение помнит путь');
});
test('попутчицы садятся посреди пути, встают рядом и не занимают место Яоми', () => {
  const w = fresh(), n = tale(w).T.boons.length; tale(w).T.boons.push('heart'); const e = joinStory(w, 1, 'yaomi'); assert.ok(MATES.includes(e.kind)); assert.equal(e.maxHp, 6, 'дары истории общие'); assert.ok(Math.hypot(e.x - leadOf(w).x, e.z - leadOf(w).z) < 2); assert.equal(n, 0); assert.ok(e.inn, 'севшая у ворот не уводит всех назад');
  joinStory(w, 2, 'aurora'); joinStory(w, 3, 'reya'); assert.equal(w.ents.filter((q) => isPlayer(q)).length, 4); tale(w).join('luna'); assert.equal(pal(w), undefined, 'Луне нет места — ждёт за кадром'); dropHero(w, 3); run(w, 0.5); assert.equal(leadOf(w).kind, 'yaomi');
});
test('павшую поднимает подруга рядом, пали все — вместе к последнему огню', () => {
  const w = fresh({ mates: [null, 'reya'] }), a = at(w, 0), b = at(w, 1); assert.equal(b.kind, 'reya'); skip(w); b.hp = 0; set(b, 'dead'); put(b, a.x + 0.8, a.z); w.quiet = 0; const ev = run(w, 2.3); assert.ok(alive(b)); assert.ok(ev.some((e) => e.type === 'lift') || b.hp > 0);
  for (const h of [a, b]) { h.hp = 0; set(h, 'dead'); } run(w, 4); assert.ok(alive(at(w, 0)) && alive(at(w, 1))); assert.equal(at(w, 1).hp, at(w, 1).maxHp); assert.equal(at(w, 1).rice, 3);
});
test('вдвоём враги крепче, на общем экране далеко не разойтись, на новое место идут вместе', () => {
  const one = fresh(), two = fresh({ mates: [null, 'aurora'], couch: true }); skip(two); for (const w of [one, two]) { w.tale.q.ash = -1; w.tale.place = 'plain'; tale(w).camp('oil'); } const n = (w) => w.ents.filter((e) => e.camp === 'oil').reduce((s, e) => s + e.maxHp, 0); assert.ok(n(two) > n(one) * 1.3, `${n(two)} против ${n(one)}`);
  const w = fresh({ mates: [null, 'aurora'], couch: true }); skip(w); w.tale.q.ash = -1; const [a, b] = [at(w, 0), at(w, 1)]; put(a, 0, 8); put(b, 3, 8); run(w, 5, {}, { mx: -1, run: true }); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= 14.6);
  const E = PLACES.estate.exits.find((e) => e.to === 'village'); put(a, PLACES.estate.half[0] - 7, E.at); put(b, PLACES.estate.half[0] - 0.5, E.at); run(w, 2); assert.equal(w.tale.place, 'village', 'увести может любая'); run(w, 3); assert.equal(w.tale.place, 'village', 'обратно не уносит'); assert.ok(Math.hypot(at(w, 0).x - at(w, 1).x, at(w, 0).z - at(w, 1).z) < 5);
});

/** lag — задержка в одну сторону, в шагах; act — что делает хозяин. */
function net(hw, lag, steps, act = () => idle, mine = () => idle) {
  const gw = JSON.parse(snapshot(hw)); gw.events = []; gw.crumbs = []; gw.live = {}; gw.later = []; gw.ghost = true; const host = createHost(), guest = createGuest(1), up = [], down = [], r = { big: 0, sum: 0, n: 0, evG: [], evH: [] };
  for (let i = 0; i < steps; i++) {
    while (up.length && up[0][0] <= i) host.receive(1, JSON.parse(up.shift()[1]));
    while (down.length && down[0][0] <= i) { const s = down.shift()[1]; r.big = Math.max(r.big, s.length); r.sum += s.length; r.n++; r.evG.push(...guest.apply(gw, JSON.parse(s))); }
    const my = [0, unpack(pack({ ...idle, ...act(i, hw) }))]; r.evH.push(...host.step(hw, my)); const m = host.snap(hw, my); if (m) down.push([i + lag, JSON.stringify(m)]);
    r.evG.push(...guest.step(gw, { ...idle, ...mine(i, gw) }, (d) => up.push([i + lag, JSON.stringify(d)])));
  }
  return { hw, gw, ...r };
}
test('история по сети: гость видит разговор, места, задания и бой; снимки невелики', () => {
  const w = newStory(5, null, { mates: [null, 'reya'] }), next = (i) => ({ next: i % 40 === 0, pick: 1 });
  let r = net(w, 5, 60 * 30, next); assert.equal(r.hw.phase, 'fight'); assert.equal(r.gw.phase, 'fight'); assert.equal(r.gw.tale.q.ash, r.hw.tale.q.ash); assert.ok(r.big < 60000, `снимок ${r.big}`); assert.ok(r.sum / r.n < 12000, `в среднем ${Math.round(r.sum / r.n)}`);
  w.tale.q.ash = -1; const E = PLACES.estate.exits.find((e) => e.to === 'village'); put(at(w, 0), PLACES.estate.half[0] - 0.5, E.at); r = net(w, 5, 60 * 8, next); assert.equal(r.hw.tale.place, 'village'); assert.equal(r.gw.tale.place, 'village'); assert.equal(r.gw.room.place, 'village'); assert.deepEqual(r.gw.folk.map((f) => f.who), r.hw.folk.map((f) => f.who)); assert.ok(r.evG.some((e) => e.type === 'place'));
});
test('бой в истории по сети: гость бьёт, хозяин считает', () => {
  const saved = { v: 1, place: 'plain', spot: { place: 'plain', x: PLACES.plain.camps.oil.x, z: PLACES.plain.camps.oil.z + 5 }, q: { ash: -1 }, f: {}, items: {}, pages: [], got: {}, camps: {}, heard: { mate: 1 }, boons: [], party: ['yaomi'], mem: [], seen: { estate: 1, plain: 1 }, trod: {}, lives: 5, rice: 3, time: 0, kills: 0, lit: {} };
  const w = newStory(5, saved, { mates: [null, 'reya'] }); for (const e of w.ents) if (e.sleep) e.wake = true;
  const near = (q) => ({ ...q, ents: q.ents.filter((e) => isPlayer(e) || !e.sleep) }), r = net(w, 5, 60 * 25, (i, q) => { for (const e of q.ents) if (isPlayer(e)) e.hp = e.maxHp; return botInput(near(q), at(q, 0), false); }, (i, q) => at(q, 1) ? botInput(near(q), at(q, 1), false) : idle);
  assert.ok(r.hw.kills >= 3, `повержено ${r.hw.kills}`); assert.ok(r.evG.some((e) => e.type === 'hit' && e.by === 1), 'гостья попадает'); assert.ok(Math.abs(r.gw.kills - r.hw.kills) <= 1); assert.equal(r.gw.tale.camps.oil, r.hw.tale.camps.oil);
});

test('вторая часть по сети: ветер сносит гостью и у неё, и у хозяйки; погоня идёт одинаково', () => {
  const T = { v: 1, f: { part1: 1 }, items: { saya: 1 }, pages: [], got: {}, camps: {}, heard: { mate: 1 }, boons: [], party: ['yaomi'], mem: [], trod: {}, lives: 5, rice: 3, time: 0, kills: 0, lit: {} };
  let w = newStory(5, { ...T, place: 'pass', spot: { place: 'pass', x: -0.6, z: 6 }, seen: { estate: 1, pass: 1 }, q: { ash: -1, wind: 2 } }, { mates: [null, 'aurora'] }); w.ents = w.ents.filter(isPlayer); w.live = {}; w.time = 3; const z = at(w, 1).z;
  let r = net(w, 5, 60 * 2.6); assert.ok(at(r.hw, 1).z > z + 5, `снесло на ${(at(r.hw, 1).z - z).toFixed(1)}`); assert.ok(Math.abs(at(r.gw, 1).z - at(r.hw, 1).z) < 0.8, `у гостьи ${at(r.gw, 1).z.toFixed(1)}, у хозяйки ${at(r.hw, 1).z.toFixed(1)}`);
  w = newStory(5, { ...T, place: 'harbor', spot: { place: 'harbor', x: 0, z: 0 }, seen: { estate: 1, harbor: 1 }, q: { ash: -1, chains: 2 } }, { mates: [null, 'aurora'] }); w.ents = w.ents.filter(isPlayer); w.live = {}; const who = (v) => v.folk.find((f) => f.who === 'reya'), o = who(w); assert.ok(o); put(at(w, 0), o.x + 4, o.z); put(at(w, 1), o.x + 5, o.z + 1);
  r = net(w, 5, 60 * 3); assert.ok(who(r.hw).leg > 0, 'побежала'); assert.equal(who(r.gw).leg, who(r.hw).leg); assert.ok(Math.hypot(who(r.gw).x - who(r.hw).x, who(r.gw).z - who(r.hw).z) < 1.5);
});
test('героиня, за которую играет подруга, считается рядом', () => {
  const w = newStory(5, null, { mates: [null, 'reya'] }), S = tale(w); assert.ok(S.plays('reya') && !S.plays('luna')); assert.ok(S.near('reya'));
});

test('двойник: пока идут её задания, она житель; потом при друге исчезает, без друга идёт рядом', () => {
  const SET = { reya: ['harbor', { ash: -1, chains: -1, name: 1 }, { bill: 1 }, {}, 'reya', ['yaomi']], aurora: ['snow', { ash: -1, chains: -1, name: -1, wind: -1, knots: 3 }, {}, { circle: 2 }, 'siver', ['yaomi', 'reya']] };
  for (const who in SET) for (const pals of [true, false]) {
    const [place, q, items, camps, talk, party] = SET[who], F = PLACES[place].folk.find((o) => o.id === who && !o.flee), T = { ...newStory(5).tale, place, q, items, camps, party, heard: { mate: 'estate' }, lit: { estate: 1, [place]: 1 }, spot: { place, x: F.x + 1.6, z: F.z } };
    const w = newStory(5, T, pals ? { mates: [null, 'aurora', 'reya'], couch: true } : {}), twin = () => w.folk.some((f) => f.who === who), mine = () => w.ents.filter((e) => isPlayer(e) && e.kind === who), name = `${who}, ${pals ? 'за неё играет друг' : 'одна'}`;
    settle(w, 2); assert.ok(twin(), `${name}: до конца заданий стоит на месте`); assert.equal(mine().length, pals ? 1 : 0, name); act(w, talk, []); settle(w, 1);
    assert.ok(w.tale.party.includes(who), name); assert.ok(!twin(), `${name}: двойник исчез`); assert.equal(mine().length, 1, `${name}: она одна`); assert.equal(!!mine()[0].friend, !pals, name);
    if (pals) { dropHero(w, mine()[0].player); run(w, 1); assert.equal(mine().length, 1, `${name}: друг вышел, она осталась`); assert.ok(mine()[0].friend, name); }
  }
});
test('подруги обходят дома, камни и воду: не застревают и не кружат', () => {
  let seed = 5, stuck = 0, spin = 0, all = 0, hops = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const place of ['plain', 'estate', 'swamp', 'village', 'tea', 'harbor']) {
    const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place, party: ['yaomi', 'luna', 'reya', 'aurora'], seen: { [place]: 1 }, lit: { [place]: 1 }, q: { ash: -1 }, f: { part1: 1, part2: 1 } }); const w = newStory(7, readSave(JSON.stringify(T))), R = roomOf(w.room), [hx, hz] = PLACES[place].half, was = new Map(); w.ents = w.ents.filter(isPlayer); w.live = {}; let path = null, i = 0, wait = 0;
    for (let n = 0; n < 60 * 40; n++) {
      if (w.phase !== 'fight') { w.phase = 'fight'; w.scene = null; w.trip = null; w.later = []; } const l = leadOf(w), inp = { mx: 0, mz: 0, aim: null, run: n % 900 < 450, block: false };
      if (wait > 0) wait -= STEP; else if (!path || i >= path.length) { const x = (rnd() * 2 - 1) * (hx - 3), z = (rnd() * 2 - 1) * (hz - 3); path = freeAt(R, x, z) ? pathTo(R, l.x, l.z, x, z) : null; i = 0; if (path) wait = rnd() * 1.5; } else { const a = Math.atan2(path[i][0] - l.x, path[i][1] - l.z); inp.mx = Math.sin(a); inp.mz = Math.cos(a); if (Math.hypot(path[i][0] - l.x, path[i][1] - l.z) < 0.5) i++; }
      step(w, [inp]); w.events.length = 0;
      for (const e of w.ents) if (e.friend) { const H = was.get(e.kind) || []; was.set(e.kind, H); const I = w.auto[e.player], last = H.at(-1); if (last && Math.hypot(e.x - last[0], e.z - last[1]) > 1.5) { hops++; H.length = 0; } H.push([e.x, e.z, Math.hypot(I.mx, I.mz) > 0.05]); if (H.length > 121) H.shift(); all += STEP;
        const o = H.at(-61); if (o && H.slice(-61).every((q) => q[2]) && Math.hypot(e.x - o[0], e.z - o[1]) < 0.45) stuck += STEP; if (H.length > 120 && n % 6 === 0) { let sum = 0; for (let k = 1; k < H.length; k++) sum += Math.hypot(H[k][0] - H[k - 1][0], H[k][1] - H[k - 1][1]); if (sum > 2.6 && Math.hypot(e.x - H[0][0], e.z - H[0][1]) < 0.7) spin += STEP * 6; } }
    }
  }
  assert.ok(all > 600); assert.ok(stuck < all * 0.005, `у препятствий ${stuck.toFixed(1)} с из ${all.toFixed(0)}`); assert.ok(spin < all * 0.01, `кружат ${spin.toFixed(1)} с`); assert.equal(hops, 0, 'догоняют пешком, а не переносом');
});

test('дорога в обход: дом огибают через угол, через реку без моста не ходят, внутрь попадают через дверь', () => {
  let n = 0; for (const place in PLACES) { const R = placeRoom(place, 1), ok = R.homes.length && flood(R, ...R.homes[0].out); for (const h of R.homes) { const p = pathTo(R, h.x, h.z - h.hz - 1.6, ...h.in); if (!ok(h.x, h.z - h.hz - 1.6, 0.6)) continue; n++; assert.ok(p, `${place}: дом ${h.i}`); let at = [h.x, h.z - h.hz - 1.6]; for (const q of p) { assert.ok(clearWay(R, ...at, ...q) || at === p[0] || q === p[0], `${place}: дом ${h.i}, путь сквозь стену`); at = q; } assert.ok(Math.hypot(at[0] - h.in[0], at[1] - h.in[1]) < 1); } }
  assert.ok(n > 30, `домов ${n}`); const isle = { b: { x0: -10, x1: 10, z0: -10, z1: 10 }, colliders: [], boxes: [], wet: (x) => Math.abs(x) < 1 }; assert.equal(pathTo(isle, -5, 0, 5, 0), null); assert.equal(wayTo(isle, { x: -5, z: 0 }, 5, 0, 0), null);
});
