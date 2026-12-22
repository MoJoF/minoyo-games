// Бои истории: новые враги, защита мечника, свеча в чужих руках, что доходит до гостьи. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEP, step, isPlayer, alive, set, zone } from '../js/sim.js';
import { spawnFoe, FOES } from '../js/foes.js';
import { newStory, saveOf, readSave, tale, bearer } from '../js/story.js';
import { createHost, createGuest, snapshot } from '../js/coop.js';
import { PLACES, placeRoom } from '../js/places.js';
import { homeAt } from '../js/homes.js';

const none = { mx: 0, mz: 0, aim: null, run: false, block: false };
/** Пустая равнина: Яоми в точке (30, 12) смотрит на врагов севернее. */
function field(foes, o = {}, mates = []) {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place: 'plain', party: ['yaomi'], q: { ash: -1 }, heard: { mate: 1 }, ...o }); const w = newStory(5, readSave(JSON.stringify(T)), mates.length ? { mates: [null, ...mates] } : {});
  w.ents = w.ents.filter(isPlayer); w.live = {}; w.later = []; w.scene = null; w.phase = 'fight'; w.warn = 1e9; const h = w.ents[0]; h.x = h.px = 30; h.z = h.pz = 12; h.f = h.pf = Math.PI;
  const F = foes.map(([k, d, hp = 9]) => { const e = spawnFoe(w, k, hp, false, [30, 12 - d]); set(e, 'idle'); e.f = e.pf = 0; e.wait = 99; e.home = [e.x, e.z]; e.look = 0; return e; }); return { w, h, F };
}
const run = (w, sec, c = {}) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [{ ...none, ...(typeof c === 'function' ? c(t) : c) }]); ev.push(...w.events); w.events.length = 0; } return ev; };
const mash = (t) => ({ atk: Math.round(t * 60) % 8 === 0, aim: Math.PI });

test('мечник закрывается после двух ударов подряд и отвечает; в усадьбе — нет', () => {
  const { w, h, F: [f] } = field([['swordsman', 1.6]]); let shut = 0, hp = 0; const lives = h.hp;
  run(w, 2.4, (t) => { if (f.st === 'guard') { if (!shut) hp = f.hp; shut++; } return mash(t); }); assert.ok(shut > 10, 'закрылся'); assert.ok(hp - f.hp < 40, 'спереди защиту не пробить'); assert.ok(h.hp < lives, 'и ответил');
  const e = field([['swordsman', 1.6]], { place: 'estate' }); let n = 0; run(e.w, 2, (t) => { n += e.F[0].st === 'guard'; return mash(t); }); assert.equal(n, 0, 'первый бой — без хитростей');
});

test('защиту сбивает приём, со спины её нет', () => {
  let { w, F: [f] } = field([['swordsman', 2.4]]); set(f, 'guard'); f.t = -9; run(w, 0.8, (t) => ({ skill: t === 0, aim: Math.PI })); assert.equal(f.st, 'stagger');
  ({ w, F: [f] } = field([['swordsman', 1.6]])); set(f, 'guard'); f.t = -9; f.f = f.pf = Math.PI; const hp = f.hp; run(w, 0.25, (t) => ({ atk: t === 0, aim: Math.PI })); assert.ok(hp - f.hp > 8);
});

test('копейщик достаёт издалека, а вплотную бессилен и отскакивает', () => {
  const thrust = (d) => { const { w, h, F: [f] } = field([['spear', d]]); set(f, 'wind'); f.chain = 9; const hp = h.hp; run(w, 1.1); return hp - h.hp; };
  assert.ok(thrust(3.3) > 0); assert.equal(thrust(1.1), 0);
  const { w, h, F: [f] } = field([['spear', 1.2]]); run(w, 1.2); assert.ok(Math.hypot(f.x - h.x, f.z - h.z) > 2.4, 'отскочил');
});

test('заклинатель кладёт круги под ноги; сбили его — круги погасли', () => {
  let { w, h, F: [f] } = field([['caster', 6]]); f.wait = 0; run(w, 0.6); assert.equal(f.st, 'cast'); assert.equal(w.zones.length, 1); const hp = h.hp; run(w, 1.4); assert.ok(h.hp < hp, 'стоять в круге нельзя');
  ({ w, h, F: [f] } = field([['caster', 1.8]])); set(f, 'cast'); run(w, 0.3); assert.equal(w.zones.length, 1); run(w, 0.4, (t) => ({ atk: t === 0, aim: Math.PI })); assert.equal(w.zones.length, 0);
});

test('у новых врагов есть облик и имя, лагеря собраны из известных врагов', () => {
  for (const id in PLACES) for (const c in PLACES[id].camps || {}) for (const k of PLACES[id].camps[c].foes) assert.ok(FOES[k] && FOES[k].name, `${id}: ${c}: ${k}`);
  const all = Object.values(PLACES).flatMap((P) => Object.values(P.camps || {})).flatMap((C) => C.foes); for (const k of ['spear', 'caster']) assert.ok(all.filter((x) => x === k).length > 8, k);
});

test('жители не сидят у вражеских лагерей (в доме можно: через стены враги не видят)', () => {
  for (const id in PLACES) for (const c in PLACES[id].camps || {}) { const C = PLACES[id].camps[c]; if (C.when || C.arena) continue; for (const f of PLACES[id].folk) assert.ok(homeAt(placeRoom(id, 0), f.x, f.z) || Math.hypot(f.x - C.x, f.z - C.z) > 8.9, `${id}: ${f.id} у лагеря ${c}`); }
});

test('масла хватает на все фонари, и одна банка про запас', () => {
  const src = ['places', 'places2', 'places3', 'inn', 'noon', 'wilds', 'tale', 'tale2', 'tale3', 'misoka'].map((f) => readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8')).join('\n');
  const free = ['misoka', 'peak', 'meadow', 'den'];   // эти фонари зажигают без масла: в Мисоке огонь не гас, на перевале загорается с рассветом, на Тёплом лугу и в лагере Гомбэя — сам, по ходу истории
  let n = -2; for (const m of src.matchAll(/give\('oil'(?:, (\d))?\)/g)) n += +(m[1] || 1); n += (src.match(/item: 'oil'/g) || []).length;   // −2: у Ито масло дают обе развязки, а в святилище Мисоки его ещё надо вытянуть
  const need = Object.keys(PLACES).length - free.length; assert.ok(n > need, `масла ${n}, фонарей ${need}`);
});

test('свечу несёт та, кто её взяла; издалека очаг не разжечь', () => {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place: 'bride', party: ['yaomi'], q: { ash: -1, bride: 2, hundred: 0 }, heard: { mate: 1, brideIn: 1 } });
  const w = newStory(5, readSave(JSON.stringify(T)), { mates: [null, 'reya'] }), P = PLACES.bride, stand = P.marks.find((m) => m.ember), veil = P.marks.find((m) => m.hearth === 3); w.later = []; w.scene = null; w.phase = 'fight'; w.quiet = 9; w.live = {}; w.ents = w.ents.filter(isPlayer);
  const [a, b] = [0, 1].map((i) => w.ents.find((e) => e.player === i)), to = (e, m) => { e.x = e.px = m.x + 1; e.z = e.pz = m.z; }, use = (i) => { for (let k = 0; k < 8; k++) step(w, [none, none]); const I = [none, none]; I[i] = { ...none, use: true }; step(w, I); };
  to(b, stand); to(a, { x: stand.x + 6, z: stand.z }); use(1); assert.ok(w.ember > 0); assert.equal(bearer(w), b);
  to(a, veil); use(0); assert.ok(!w.tale.f.hearth3, 'свеча далеко'); assert.ok(w.events.some((e) => e.type === 'note')); to(b, { x: veil.x + 2, z: veil.z }); use(0); assert.ok(w.tale.f.hearth3); assert.ok(!(w.ember > 0));
});

test('гостья видит опасные круги целиком и слышит новости истории', () => {
  const { w } = field([['caster', 6]], {}, ['reya']); const gw = Object.assign(JSON.parse(snapshot(w)), { ghost: true, crumbs: [], live: {}, later: [], events: [] }), host = createHost(), guest = createGuest(1), told = []; let seen = 0;
  for (let i = 0; i < 200; i++) {
    if (i === 40) tale(w).begin('ferry'); if (i === 60) zone(w, 'band', 30, 12, { r0: 2, r: 5, at: 1, dmg: 0 });
    host.step(w, [0, none]); const m = host.snap(w, [0, none]); if (m) { told.push(...guest.apply(gw, JSON.parse(JSON.stringify(m)))); for (const q of gw.zones) { assert.ok(q.k, 'у зоны есть вид'); seen += q.k === 'band'; } }
  }
  assert.ok(seen > 3); assert.equal(told.filter((e) => e.type === 'quest' && e.id === 'ferry' && e.what === 'new').length, 1);
});
