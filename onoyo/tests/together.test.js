// Жизни и история вдвоём: на одном экране и по сети (хозяин и гость в одном процессе, между ними задержка)
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive, set, strike, zone } from '../js/sim.js';
import { newStory, joinStory, tale, leadOf, pal, readSave, saveOf, MATES } from '../js/story.js';
import { createHost, createGuest, dropHero, pack, unpack, snapshot } from '../js/coop.js';
import { botInput } from '../js/bot.js';
import { PLACES } from '../js/places.js';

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
test('онигири лечит, их три; полную героиню не кормят; трудный путь — три жизни', () => {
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
