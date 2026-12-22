// История: места проходимы, задания доводятся до конца, разговоры не обрываются, сохранение восстанавливает всё
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive, set } from '../js/sim.js';
import { newStory, tale, leadOf, pal, saveOf, readSave, taskOf, mainOf, talkOf, seen } from '../js/story.js';
import { PLACES, BACK, placeRoom } from '../js/places.js';
import { QUESTS, ITEMS, PAGES, TALKS, MAIN, wordOf } from '../js/tale.js';
import { BOONS } from '../js/boons.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false };
const run = (w, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [{ ...idle, ...inp }]); ev.push(...w.events); w.events.length = 0; } return ev; };
/** Дочитать разговор; answers — какие ответы выбирать. */
function read(w, answers = []) {
  for (let i = 0; i < 200 && w.phase === 'story'; i++) { const l = wordOf(w.scene, w.line); assert.ok(l && l.text, `пустая реплика: ${w.scene} ${w.line}`); if (l.ask) { run(w, 0.4); run(w, STEP, { pick: answers.shift() || 1 }); } else run(w, 0.3, { next: true }); }
  assert.notEqual(w.phase, 'story', 'разговор кончается');
}
const settle = (w, sec = 1) => { run(w, sec); if (w.phase === 'story') read(w); };
const put = (w, x, z) => { const l = leadOf(w); l.x = l.px = x; l.z = l.pz = z; l.vx = l.vz = 0; if (l.st !== 'idle') set(l, 'idle'); };
/** Победить всех, кто не спит и спит рядом. */
function beat(w, camp) { for (const e of w.ents) if (!isPlayer(e) && alive(e) && (!camp || e.camp === camp)) e.hp = e.yields ? 1 : 0; for (const e of w.ents) if (!isPlayer(e) && e.hp <= 0) set(e, 'dead'); run(w, 1); }
function act(w, find, answers) {
  const P = PLACES[w.tale.place], o = w.folk.find((f) => f.who === find), m = P.marks.find((q) => q.id === find && seen(w, q)), at = o || m || (find === 'lamp' ? { x: P.lantern[0], z: P.lantern[1] } : null); assert.ok(at, `здесь нет ${find}`);
  for (const e of w.ents) if (!isPlayer(e) && alive(e) && !e.kneel) e.sleep = true; w.quiet = 1;   // разговаривают после боя
  for (const a of [0, 1.6, 3.1, 4.7]) { put(w, at.x + Math.sin(a) * 1.5, at.z + Math.cos(a) * 1.5); run(w, 0.1); const q = leadOf(w).hint; if (q && Math.hypot(q.x - at.x, q.z - at.z) < 0.6) break; }
  assert.ok(leadOf(w).hint, `рядом с ${find} есть что сделать`); run(w, STEP, { use: true }); if (w.phase === 'story') read(w, answers);
}
function go(w, to) {
  const E = PLACES[w.tale.place].exits.find((e) => e.to === to), [hx, hz] = PLACES[w.tale.place].half; assert.ok(E, `из ${w.tale.place} есть дорога в ${to}`); for (const e of w.ents) if (!isPlayer(e)) e.sleep = true;
  put(w, E.side === 'e' ? hx - 0.5 : E.side === 'w' ? -hx + 0.5 : E.at, E.side === 's' ? hz - 0.5 : E.side === 'n' ? -hz + 0.5 : E.at); run(w, 2); assert.equal(w.tale.place, to);
}
/** Куда можно дойти пешком от точки (x, z). */
function flood(R, x, z) {
  const q = 0.5, r = 0.42, key = (i, j) => i + ',' + j, free = (a, b) => a > R.b.x0 && a < R.b.x1 && b > R.b.z0 && b < R.b.z1 && !R.wet(a, b) && !R.colliders.some((c) => Math.hypot(c.x - a, c.z - b) < c.r + r) && !R.boxes.some((c) => Math.abs(c.x - a) < c.hx + r && Math.abs(c.z - b) < c.hz + r);
  const seenAt = new Set(), todo = [[Math.round(x / q), Math.round(z / q)]]; seenAt.add(key(...todo[0]));
  while (todo.length) { const [i, j] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (!seenAt.has(k) && free((i + a) * q, (j + b) * q)) { seenAt.add(k); todo.push([i + a, j + b]); } } }
  return (X, Z, d) => { for (const k of seenAt) { const [i, j] = k.split(',').map(Number); if (Math.hypot(i * q - X, j * q - Z) < d) return true; } return false; };
}

test('везде можно дойти: до жителей, находок, лагерей, фонаря и выходов', () => {
  for (const id in PLACES) {
    const P = PLACES[id], R = placeRoom(id, 0), E = P.exits[0], [hx, hz] = P.half, door = (e) => [e.side === 'e' ? hx - 1.2 : e.side === 'w' ? -hx + 1.2 : e.at, e.side === 's' ? hz - 1.2 : e.side === 'n' ? -hz + 1.2 : e.at], can = flood(R, ...door(E));
    for (const e of P.exits) { assert.ok(can(...door(e), 0.8), `${id}: выход в ${e.to}`); assert.ok(PLACES[e.to].exits.some((q) => q.to === id && q.side === BACK[e.side]), `${id} → ${e.to}: обратная дорога с нужной стороны`); }
    assert.ok(can(...P.lantern, 3), `${id}: фонарь`); if (P.start) assert.ok(can(...P.start, 0.8), `${id}: начало`);
    for (const f of P.folk) { assert.ok(can(f.x, f.z, 1.6), `${id}: ${f.name}`); assert.ok(!R.wet(f.x, f.z), `${id}: ${f.name} не в воде`); if (f.home) assert.ok(can(...f.home, 1.2), `${id}: дом ${f.name}`); for (const p of f.walk || []) assert.ok(can(...p, 0.8), `${id}: ${f.name} гуляет`); }
    for (const m of P.marks) assert.ok(can(m.x, m.z, 1.8), `${id}: ${m.id}`);
    for (const c in P.camps) assert.ok(can(P.camps[c].x, P.camps[c].z, 1.8), `${id}: лагерь ${c}`);
  }
});

test('разговоры целы: ответы ведут дальше, говорящие известны, всё умещается в шрифт', async () => {
  const font = new Set((await import('node:fs')).readFileSync(new URL('../js/gl.js', import.meta.url), 'utf8').match(/const SCENE_CHARS = '(.*?)';\nconst UI_CHARS = SCENE_CHARS \+ '(.*?)'/s).slice(1).join(''));
  const ok = (s, where) => { for (const c of s) assert.ok(font.has(c), `${where}: нет знака «${c}»`); };
  for (const id in TALKS) for (const l of TALKS[id]) { if (typeof l === 'function') continue; const q = Array.isArray(l) ? { who: l[0], text: l[1] } : l; ok(q.who + q.text, id); assert.ok(q.text.length <= 260, `${id}: реплика длинная`); for (const [t, to] of q.ask || []) { ok(t, id); assert.ok(to === null || TALKS[to], `${id} → ${to}`); } }
  for (const id in QUESTS) { ok(QUESTS[id].name + QUESTS[id].steps.join('') + QUESTS[id].mem, id); assert.ok(QUESTS[id].name.length <= 26, id); }
  for (const id in PAGES) ok(PAGES[id], id); for (const id in ITEMS) ok(ITEMS[id], id); for (const id in PLACES) ok(PLACES[id].name + PLACES[id].sub, id);
});

/** Вся первая часть: mercy — пощадить ли Томоэ. */
function whole(mercy) {
  let w = newStory(7); const S = () => tale(w); read(w); assert.equal(S().q('ash'), 0);
  put(w, 26.4, 1); run(w, 0.2); assert.equal(w.scene, 'homeFirst', 'без дома дальше не пускают'); read(w);
  act(w, 'gen'); assert.equal(w.ents.filter((e) => e.camp === 'loot').length, 3); beat(w, 'loot'); act(w, 'gen'); assert.equal(S().q('ash'), -1);
  for (const c of ['clueBar', 'clueTrack', 'clueNote', 'pageEstate']) act(w, c); assert.equal(S().q('gate'), 1); act(w, 'gen', [1]); assert.equal(S().q('gate'), 1, 'неверный ответ не заканчивает'); act(w, 'gen', [4]); assert.equal(S().q('gate'), -1); act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('estate'));
  go(w, 'village'); act(w, 'saburo'); act(w, 'tsune'); act(w, 'tetsu'); act(w, 'mitsu'); act(w, 'pageVillage'); act(w, 'lamp'); assert.ok(!S().lit('village'), 'без масла не горит');
  go(w, 'plain'); for (const f of ['old', 'rin', 'goro']) act(w, f); act(w, 'jiro', [2]); assert.equal(S().q('duel'), undefined); act(w, 'jiro', [1]); assert.ok(!w.folk.some((f) => f.who === 'jiro')); beat(w, 'jiro'); settle(w); assert.equal(S().q('duel'), -1);
  for (const c of ['straw1', 'straw2', 'straw3']) beat(w, c); act(w, 'goro'); assert.equal(S().q('straw'), -1); beat(w, 'oil'); assert.equal(S().T.items.oil, 2); for (const c of ['pagePlain', 'ironPlain', 'poppy']) act(w, c);
  act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('plain'), 'один кувшин — равнине'); assert.equal(S().T.items.oil, 1);
  // сохранение посреди дороги
  const text = saveOf(w); w = newStory(9, readSave(text)); assert.equal(saveOf(w).length, text.length); assert.equal(w.tale.place, 'plain'); assert.ok(leadOf(w).m.crit === 0 && Object.keys(leadOf(w).boons).length > 2, 'дары на месте');
  go(w, 'swamp'); act(w, 'roku'); act(w, 'stone'); act(w, 'lamp'); assert.ok(!S().lit('swamp'), 'масло деревни не тратится на другой фонарь'); go(w, 'plain'); go(w, 'village'); act(w, 'lamp'); settle(w, 4); act(w, 'saburo'); assert.equal(S().q('lamp'), -1); act(w, 'mitsu'); act(w, 'mitsu');
  for (const f of ['haru', 'natsu', 'aki', 'fuyu']) act(w, f); assert.equal(S().q('fox'), 1); act(w, 'mitsu', [1]); assert.equal(S().q('fox'), 1); act(w, 'mitsu', [3]); assert.equal(S().q('fox'), -1); assert.ok(!w.folk.some((f) => f.who === 'aki'), 'лиса ушла');
  go(w, 'plain'); go(w, 'swamp'); act(w, 'roku'); for (const [x, z] of [[-14, -4], [-16, 2], [-19, 9], [-22, 16], [-24, 22]]) { put(w, x, z); beat(w); run(w, 3); } act(w, 'roku'); assert.equal(S().q('ferry'), -1); act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('swamp'));
  for (const g of ['grave1']) act(w, g); assert.equal(S().f.graves, 0); for (const g of ['grave0', 'grave1', 'grave2', 'grave3']) act(w, g); settle(w, 2); assert.equal(S().q('graves'), -1);
  act(w, 'luna'); for (const b of ['bolt1', 'bolt2', 'bolt3', 'pageSwamp', 'ironSwamp', 'lotus']) act(w, b); act(w, 'luna'); assert.ok(S().party('luna') && pal(w)?.kind === 'luna'); assert.ok(!w.folk.some((f) => f.who === 'luna'));
  run(w, STEP, { swap: true }); assert.equal(leadOf(w).kind, 'luna'); run(w, STEP, { swap: true }); assert.equal(leadOf(w).kind, 'yaomi');
  go(w, 'plain'); go(w, 'village'); go(w, 'garden'); act(w, 'hoshi'); act(w, 'kiku'); beat(w, 'patrol'); act(w, 'lamp'); settle(w, 4); act(w, 'hoshi'); assert.equal(S().q('bolts'), -1); act(w, 'pageGarden');
  go(w, 'hollow'); put(w, 0, -29); run(w, 2.5); assert.equal(w.scene, 'fogBack'); read(w); assert.ok(leadOf(w).z > 20, 'туман вернул назад'); act(w, 'shinji', [mercy ? 2 : 1]); beat(w); for (const m of ['pageHollow', 'ironHollow', 'iris', 'oilHollow', 'bell0', 'bell1', 'bell2']) act(w, m), settle(w, 2); assert.equal(S().q('bells'), 2); act(w, 'lamp'); settle(w, 4);
  go(w, 'garden'); act(w, 'kiku'); assert.equal(S().q('flowers'), -1); go(w, 'village'); act(w, 'fuyu'); act(w, 'tetsu'); go(w, 'plain'); act(w, 'old'); act(w, 'old'); assert.equal(S().q('broom'), -1); go(w, 'village'); go(w, 'estate'); act(w, 'gen'); assert.equal(S().q('diary'), -1);
  go(w, 'village'); go(w, 'plain'); go(w, 'hollow'); go(w, 'temple'); put(w, 0, 1); run(w, 0.3); assert.equal(w.scene, 'tomoeIn'); read(w); assert.ok(w.arena); beat(w, 'tomoe'); run(w, 1.5); read(w, [mercy ? 1 : 2]); assert.equal(S().f.tomoe, mercy ? 'alive' : 'dead'); assert.ok(S().has('saya') && !w.arena);
  run(w, 3); assert.equal(w.folk.some((f) => f.who === 'tomoe'), mercy); act(w, 'oilTemple'); act(w, 'lamp'); settle(w, 4); go(w, 'hollow'); go(w, 'plain'); assert.ok(!w.folk.some((f) => f.who === 'old')); act(w, 'broom'); assert.ok(S().f.part1);
  return w;
}
for (const mercy of [true, false]) test(`первая часть проходится целиком: Томоэ ${mercy ? 'пощажена' : 'погибла'}`, () => {
  const w = whole(mercy), S = tale(w); for (const id in QUESTS) assert.equal(S.q(id), -1, `задание ${id}`); for (const id in PLACES) assert.ok(S.lit(id), `фонарь ${id}`); assert.equal(S.T.pages.length, 6); assert.equal(mainOf(S), null); assert.equal(S.T.mem.length, Object.keys(QUESTS).length);
  assert.ok(leadOf(w).boons.saya); assert.ok(!pal(w).boons.saya, 'ножны только у Яоми');
});

test('гибель возвращает к последнему огню, напарница подхватывает бой', () => {
  const w = newStory(3); read(w); act(w, 'gen'); const l = leadOf(w); l.hp = 0; set(l, 'dead'); run(w, 4); assert.ok(alive(leadOf(w)) && w.tale.place === 'estate' && leadOf(w).hp === leadOf(w).maxHp); assert.equal(w.ents.filter((e) => e.camp === 'loot').length, 3, 'враги на месте'); assert.equal(tale(w).q('ash'), 1);
  tale(w).join('luna'); const y = leadOf(w); y.hp = 0; set(y, 'dead'); run(w, 1.2); assert.equal(leadOf(w).kind, 'luna'); beat(w); run(w, 4); assert.ok(alive(pal(w)), 'вне боя встаёт сама');
});
test('спящие враги не видят издалека, замаскированные — почти вплотную', () => {
  const w = newStory(3); read(w); w.tale.q.ash = -1; go(w, 'village'); go(w, 'plain'); tale(w).camp('straw1'); const s = w.ents.find((e) => e.mask); put(w, s.x - 6, s.z); run(w, 0.3); assert.ok(s.sleep); put(w, s.x - 2.5, s.z); run(w, 0.1); assert.ok(!s.sleep && !s.mask);
  const o = w.ents.find((e) => e.camp === 'oil'); assert.ok(o.sleep); put(w, o.x, o.z + 7); run(w, 0.1); assert.ok(w.ents.filter((e) => e.camp === 'oil').every((e) => !e.sleep), 'поднимается весь стан');
});
test('дары истории не выпадают в забеге, все награды существуют', () => {
  for (const id of ['saya']) assert.ok(BOONS[id].story); assert.ok(MAIN.length >= 5); const w = newStory(1), S = tale(w); assert.equal(taskOf(S, 'ash'), ''); read(w); assert.ok(taskOf(S, 'ash').length > 5); for (const o of w.folk) assert.ok(TALKS[talkOf(w, o)]);
});
