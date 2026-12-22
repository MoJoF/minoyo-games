// История: места проходимы, задания доводятся до конца, разговоры не обрываются, сохранение восстанавливает всё
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive, set } from '../js/sim.js';
import { newStory, joinStory, tale, leadOf, pal, saveOf, readSave, taskOf, mainOf, talkOf, seen, galeOf, covered } from '../js/story.js';
import { PLACES, BACK, placeRoom } from '../js/places.js';
import { QUESTS, ITEMS, PAGES, ACTS, TALKS, MAIN, wordOf } from '../js/tale.js';
import { PLACES2 } from '../js/places2.js';
import { PLACES3 } from '../js/places3.js';
import { BOONS } from '../js/boons.js';

// что появляется во второй и в третьей части
const QUESTS2 = ['chains', 'name', 'wind', 'knots', 'curtain', 'nets', 'crew', 'goat', 'embers', 'masks', 'whose', 'script'], QUESTS3 = ['gates', 'city', 'castle', 'dawn', 'evening', 'cure', 'names'];
const ITEMS2 = ['bill', 'pipe', 'catbell', 'mitten', 'cord', 'mask', 'tsuba'], ITEMS3 = ['dango', 'ladder', 'herb', 'potion', 'scrolls', 'dawn'];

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
  for (const a of [0, 1.6, 3.1, 4.7]) { for (const e of w.ents) if (!isPlayer(e) && alive(e) && !e.kneel) e.sleep = true; w.quiet = 1; put(w, at.x + Math.sin(a) * 1.5, at.z + Math.cos(a) * 1.5); run(w, 0.1); const q = leadOf(w).hint; if (q && Math.hypot(q.x - at.x, q.z - at.z) < 0.6) break; }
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
    for (const f of P.folk) { assert.ok(can(f.x, f.z, 1.6), `${id}: ${f.name}`); assert.ok(!R.wet(f.x, f.z), `${id}: ${f.name} не в воде`); if (f.home) assert.ok(can(...f.home, 1.2), `${id}: дом ${f.name}`); for (const p of [...(f.walk || []), ...(f.flee || []), ...(f.shy ? [f.shy] : [])]) assert.ok(can(...p, 0.8), `${id}: ${f.name} гуляет`); }
    for (const [a, b, c, d] of P.threads || []) for (const s of [-1, 1]) { const l = Math.hypot(c - a, d - b), x = (a + c) / 2 + (d - b) / l * s * 1.6, z = (b + d) / 2 - (c - a) / l * s * 1.6; assert.ok(can(x, z, 1), `${id}: нить ${a},${b} можно перелететь`); }
    for (const m of P.marks) if (!(m.r < 0)) assert.ok(can(m.x, m.z, 1.8), `${id}: ${m.id}`);
    for (const c in P.camps) assert.ok(can(P.camps[c].x, P.camps[c].z, 1.8), `${id}: лагерь ${c}`);
    if (PLACES2[id] || PLACES3[id]) for (const c in P.camps) for (const e of P.exits) assert.ok(Math.hypot(door(e)[0] - P.camps[c].x, door(e)[1] - P.camps[c].z) > 11, `${id}: лагерь ${c} не держит выход в ${e.to}`);
  }
});

test('разговоры целы: ответы ведут дальше, говорящие известны, всё умещается в шрифт', async () => {
  const font = new Set((await import('node:fs')).readFileSync(new URL('../js/gl.js', import.meta.url), 'utf8').match(/const SCENE_CHARS = '(.*?)';\r?\nconst UI_CHARS = SCENE_CHARS \+ '(.*?)'/s).slice(1).join(''));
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
const one = Object.keys(QUESTS).filter((id) => !QUESTS2.includes(id) && !QUESTS3.includes(id)), ones = Object.keys(PLACES).filter((id) => !PLACES2[id] && !PLACES3[id]), two = Object.keys(QUESTS).filter((id) => !QUESTS3.includes(id)), twos = Object.keys(PLACES).filter((id) => !PLACES3[id]);
for (const mercy of [true, false]) test(`первая часть проходится целиком: Томоэ ${mercy ? 'пощажена' : 'погибла'}`, () => {
  const w = whole(mercy), S = tale(w); for (const id of one) assert.equal(S.q(id), -1, `задание ${id}`); for (const id of ones) assert.ok(S.lit(id), `фонарь ${id}`); assert.equal(S.T.pages.length, 6); assert.equal(mainOf(S), 'chains', 'дальше — вторая часть'); assert.equal(S.T.mem.length, one.length);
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
test('кто открыл ворота и зачем: журнал не выдаёт ответ раньше времени, Гэн отвечает по делу', () => {
  const start = () => { const w = newStory(5); read(w); const S = tale(w); Object.assign(S.T.q, { ash: -1, gate: 1, diary: 0 }); return [w, S]; };
  const talk = (w, id) => { const said = [], o = w.folk.find((f) => f.who === 'gen'); put(w, o.x, o.z + 1.5); run(w, 0.1); run(w, STEP, { use: true }); assert.equal(w.phase, 'story'); for (let i = 0; i < 60 && w.phase === 'story'; i++) { const l = wordOf(w.scene, w.line); said.push(l.text); run(w, 0.4); run(w, STEP, l.ask ? { pick: id } : { next: true }); } return said.join(' '); };
  let [w, S] = start(); assert.match(taskOf(S, 'diary'), /^Найди страницы/); let s = talk(w, 4); assert.equal(S.q('gate'), -1); assert.match(s, /Но зачем\?/); assert.match(s, /Соберите их все/); assert.doesNotMatch(s, /Теперь я хотя бы знаю/); assert.match(taskOf(S, 'diary'), /^Узнай, зачем отец открыл ворота.* 0 из 6$/);
  S.T.q.diary = 1; assert.equal(taskOf(S, 'diary'), 'Прочти страницы Гэну');
  [w, S] = start(); S.T.q.diary = -1; s = talk(w, 4); assert.equal(S.q('gate'), -1); assert.match(s, /Теперь я хотя бы знаю/); assert.doesNotMatch(s, /Соберите их все|Но зачем/);
});

test('дары истории не выпадают в забеге, все награды существуют', () => {
  for (const id of ['saya', 'tsuba']) assert.ok(BOONS[id].story); assert.ok(MAIN.length >= 5); const w = newStory(1), S = tale(w); assert.equal(taskOf(S, 'ash'), ''); read(w); assert.ok(taskOf(S, 'ash').length > 5); for (const o of w.folk) assert.ok(TALKS[talkOf(w, o)]);
});

/** Идти в сторону (x, z), пока не придёт; возвращает, сколько секунд шла. */
const walk = (w, x, z, sec, far = 0.8) => { for (let t = 0; t < sec; t += STEP) { const l = leadOf(w), d = Math.hypot(x - l.x, z - l.z); if (d < far) return t; step(w, [{ ...idle, mx: (x - l.x) / d, mz: (z - l.z) / d, run: true }]); w.events.length = 0; } return null; };
/** Вторая часть целиком, с конца первой: mercy — пощадить ли Ито; knot — что завязать отцу. */
function second(w, mercy, knot) {
  const S = () => tale(w); run(w, 0.2); assert.equal(S().q('chains'), 0); act(w, 'goro');
  go(w, 'swamp'); go(w, 'harbor'); assert.equal(S().q('chains'), 1); put(w, -41.4, -2); run(w, 0.2); assert.equal(w.scene, 'chimeShut', 'в театр без верёвки не пускает звон'); read(w);
  act(w, 'sen'); act(w, 'isao'); act(w, 'bosun', [1]); assert.ok(!S().f.up_bosun); act(w, 'bosun', [2]); act(w, 'cook', [3]); act(w, 'cabin', [3]); assert.equal(S().q('crew'), 1); act(w, 'isao'); assert.equal(S().q('crew'), -1);
  act(w, 'kanji'); assert.equal(S().q('chains'), 2); assert.ok(!S().has('saya'), 'ножны украли');
  for (let i = 0; i < 12 && w.folk.find((o) => o.who === 'reya').leg < 4; i++) { const r = w.folk.find((o) => o.who === 'reya'); for (const e of w.ents) if (!isPlayer(e)) e.sleep = true; put(w, r.x + (r.leg > 2 ? 0 : 3), r.z - (r.leg > 2 ? 3 : 0)); run(w, 0.1); assert.ok(!leadOf(w).hint || leadOf(w).hint.label !== 'поговорить: Рэя', 'на бегу не поговорить'); run(w, 2.4); }
  act(w, 'reya'); assert.ok(S().has('saya')); assert.equal(S().q('chains'), -1); assert.equal(S().q('name'), 0); act(w, 'reya');
  go(w, 'swamp'); go(w, 'harbor'); beat(w, 'ship'); assert.equal(S().q('name'), 1); assert.ok(S().has('bill') && S().has('oil')); act(w, 'reya', [mercy ? 1 : 2]); assert.ok(mercy ? S().f.reyaTrust : S().f.reyaName); assert.equal(S().q('name'), -1); assert.equal(pal(w).kind, 'reya');
  act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('harbor')); assert.ok(w.folk.some((o) => o.who === 'rest_luna'), 'Луна ждёт у огня'); act(w, 'act1'); act(w, 'rest_luna', [1]); assert.equal(pal(w).kind, 'luna'); assert.ok(w.folk.some((o) => o.who === 'rest_reya') && !w.folk.some((o) => o.who === 'rest_luna')); act(w, 'rest_reya', [2]); assert.equal(pal(w).kind, 'luna', 'можно оставить отдыхать'); act(w, 'rest_reya', [1]); assert.equal(pal(w).kind, 'reya');
  w = newStory(4, readSave(saveOf(w))); assert.equal(pal(w).kind, 'reya', 'сохранение помнит, кто рядом'); run(w, STEP, { swap: true }); assert.equal(leadOf(w).kind, 'reya'); act(w, 'rest_luna', [1]); assert.equal(leadOf(w).kind, 'yaomi'); assert.equal(pal(w).kind, 'luna');
  go(w, 'swamp'); go(w, 'plain'); go(w, 'village'); act(w, 'tsune'); go(w, 'garden'); go(w, 'pass'); assert.equal(S().q('wind'), 1); act(w, 'aurora'); assert.equal(S().q('wind'), 2); act(w, 'den'); beat(w);
  // коза: на неё смотрят — стоит, отвернулись и пошли — идёт
  const g = () => w.folk.find((o) => o.who === 'goat'), at = [g().x, g().z]; put(w, g().x + 4, g().z); leadOf(w).f = -Math.PI / 2; run(w, 1); assert.ok(Math.hypot(g().x - at[0], g().z - at[1]) < 0.3); put(w, -12, 24); for (const [x, z] of [[-11, 27], [-3, 28.4], [3, 30], [10, 32.6], [16, 32]]) { for (const e of w.ents) if (!isPlayer(e)) e.sleep = true; assert.notEqual(walk(w, x, z, 6), null, `дошла до ${x},${z}`); } run(w, 2); assert.equal(S().q('goat'), 1, `коза пришла: ${g().x.toFixed(1)},${g().z.toFixed(1)}`); act(w, 'den'); assert.equal(S().q('goat'), -1);
  act(w, 'act2'); act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('pass') && !galeOf(w), 'у большого огня ветер стихает'); go(w, 'snow'); assert.equal(S().q('wind'), -1); assert.equal(S().q('knots'), 0);
  for (let i = 0; i < 6; i++) act(w, 'post' + i); assert.equal(S().q('knots'), 0, 'сначала разговор с Уной'); act(w, 'una'); run(w, 0.1); assert.equal(S().q('knots'), 1); act(w, 'ole'); act(w, 'eila'); act(w, 'maren'); act(w, 'una'); assert.equal(S().q('knots'), 2);
  beat(w); act(w, 'fire0'); assert.ok(!S().f.hearth0, 'без угля не разжечь'); for (let i = 0; i < 3; i++) { act(w, 'coal'); assert.ok(w.ember > 10); if (!i) { run(w, 14); assert.ok(w.ember < 0, 'уголь остывает'); act(w, 'coal'); } act(w, 'fire' + i); assert.ok(S().f['hearth' + i]); } act(w, 'maren'); assert.equal(S().q('embers'), -1);
  act(w, 'aurora', [1]); assert.equal(S().q('knots'), 2); act(w, 'aurora', [3]); assert.equal(S().q('knots'), 3); put(w, 0, -12); run(w, 0.3); assert.equal(w.ents.filter((e) => e.camp === 'circle').length, 4); beat(w, 'circle'); act(w, 'siver', [mercy ? 1 : 2]); assert.equal(S().q('knots'), -1); assert.ok(S().has('cord')); assert.equal(pal(w).kind, 'aurora'); act(w, 'act3'); act(w, 'lamp'); settle(w, 4); assert.equal(w.folk.filter((o) => o.who.startsWith('rest_')).length, 2); act(w, 'siver');
  for (const to of ['pass', 'garden', 'village', 'plain', 'swamp', 'harbor']) { go(w, to); if (to === 'plain') act(w, 'goro'); } act(w, 'sen'); assert.equal(S().q('nets'), -1); go(w, 'theatre'); settle(w, 1); assert.equal(S().q('curtain'), 1); assert.ok(S().heard('stageIn')); act(w, 'lamp'); assert.ok(!S().lit('theatre'), 'фонарь оплетён нитями'); act(w, 'old');
  beat(w, 'gate'); act(w, 'zen'); for (const m of ['mask0', 'mask1', 'mask2', 'act4']) act(w, m); act(w, 'zen'); assert.equal(S().q('masks'), -1); act(w, 'kadzu', [1]); assert.ok(!S().f.home_kadzu); act(w, 'kadzu', [2]); act(w, 'prom'); act(w, 'yuki', [4]); act(w, 'torvin', [1]); act(w, 'prom', [2]); act(w, 'prom', [2]); assert.equal(S().q('whose'), -1); assert.equal(S().q('script'), -1);
  put(w, 0, -4); run(w, 0.3); assert.equal(w.scene, 'itoIn'); read(w); assert.ok(w.arena); assert.deepEqual(w.ents.filter((e) => !isPlayer(e)).map((e) => e.kind), ['ito'], 'в круге только Ито');
  beat(w, 'ito'); run(w, 1.5); read(w, [mercy ? 1 : 2]); assert.equal(S().f.ito, mercy ? 'alive' : 'dead'); assert.ok(S().has('tsuba') && !w.arena); assert.equal(S().q('curtain'), 3); act(w, 'lamp'); settle(w, 4); assert.equal(S().q('curtain'), 4); act(w, 'old', [knot]); assert.equal(S().q('curtain'), -1); assert.equal(S().f.knot, ['name', 'why', 'wife'][knot - 1]); assert.ok(S().f.part2 && !w.folk.some((o) => o.who === 'old'));
  assert.equal(w.folk.some((o) => o.who === 'ito'), mercy); go(w, 'estate'); go(w, 'theatre'); go(w, 'harbor'); assert.ok(w.folk.some((o) => o.who === 'kadzu'), 'Кадзу вернулся домой'); act(w, 'sen'); return w;
}
for (const [mercy, knot] of [[true, 1], [false, 3]]) test(`вторая часть проходится целиком: Ито ${mercy ? 'пощажена' : 'погибла'}`, () => {
  const w = second(whole(mercy), mercy, knot), S = tale(w); for (const id of two) assert.equal(S.q(id), -1, `задание ${id}`); for (const id of twos) assert.ok(S.lit(id), `фонарь ${id}`); assert.equal(S.T.pages.length, 10); assert.equal(mainOf(S), 'gates', 'дальше — третья часть'); assert.equal(S.T.mem.length, two.length); assert.ok(leadOf(w).boons.tsuba);
  const n = {}; for (const id of S.T.boons) { n[id] = (n[id] || 0) + 1; assert.ok(n[id] <= BOONS[id].max, `дар ${id} выдан лишний раз`); } for (const id of ITEMS2) assert.ok(['cord', 'tsuba'].includes(id) || !S.has(id), `${id} отдан`); assert.equal(ACTS.length, 4);
});
/** Третья часть с конца второй. mercy — живы ли Томоэ и Ито, а значит, кто поможет и какие развязки открыты. */
function third(w, mercy) {
  const S = () => tale(w); for (const to of ['pass', 'garden', 'hollow', 'temple']) { if (to === 'pass') for (const q of ['swamp', 'plain', 'village', 'garden']) go(w, q); else if (to !== 'garden') go(w, to); }
  put(w, -23.4, -9); run(w, 0.2); assert.equal(w.scene, mercy ? 'gateAsk' : 'gateHeavy', 'ворота закрыты'); read(w);
  if (mercy) act(w, 'tomoe'); else { act(w, 'gateBar'); assert.equal(w.ents.filter((e) => e.camp === 'noise').length, 3, 'на грохот пришли'); beat(w, 'noise'); }
  assert.equal(S().q('gates'), -1); assert.ok(!w.folk.some((o) => o.who === 'tomoe'), 'Томоэ ушла к замку'); go(w, 'town'); settle(w, 1); assert.ok(S().heard('cityIn'));
  put(w, -4, -29.4); run(w, 0.2); assert.equal(w.scene, 'bridgeShut'); read(w); act(w, 'seiji'); assert.equal(S().q('city'), 1); act(w, 'yasu'); act(w, 'mon'); assert.equal(S().q('city'), 1); act(w, 'riku'); assert.equal(S().q('city'), 2); act(w, 'seiji', [1]); assert.equal(S().q('city'), 2); act(w, 'seiji', [3]); assert.equal(S().q('city'), -1);
  act(w, 'heizo'); act(w, 'tami'); act(w, 'riku'); assert.ok(S().has('ladder')); act(w, 'heizo'); assert.equal(S().q('evening'), 2); act(w, 'tami'); assert.equal(S().q('evening'), -1); act(w, 'gem'); act(w, 'bunta'); act(w, 'old'); beat(w, 'post'); act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('town'));
  // полынь растёт там, где уже была
  go(w, 'temple'); go(w, 'hollow'); act(w, 'herbHollow'); go(w, 'garden'); act(w, 'herbGarden'); go(w, 'pass'); act(w, 'herbPass'); assert.equal(S().q('cure'), 1); go(w, 'garden'); go(w, 'hollow'); go(w, 'temple'); go(w, 'town'); act(w, 'gem'); assert.ok(S().has('potion') && !S().has('herb'));
  go(w, 'castle'); settle(w, 1); const camps = [...new Set(w.ents.filter((e) => e.camp).map((e) => e.camp))].sort(); assert.deepEqual(camps, mercy ? ['inner', 'kuro', 'treasury'] : ['gatehouse', 'hall', 'inner', 'kuro', 'treasury'], 'кому помогли, тот помог'); for (const who of ['jiro', 'bosun', ...(mercy ? ['tomoe', 'ito'] : [])]) act(w, who); act(w, 'straw0');
  // соловьиный пол: шагом молчит, бегом зовёт стражу
  w.ents = w.ents.filter((e) => isPlayer(e) || e.camp === 'kuro'); put(w, 0, 10); const slow = run(w, 1.2, { mz: -1 }); assert.ok(!slow.some((e) => e.type === 'creak'), 'шагом пол молчит'); put(w, 0, 10); const fast = run(w, 1.2, { mz: -1, run: true }); assert.ok(fast.some((e) => e.type === 'creak'), 'на бегу поёт'); assert.equal(w.ents.filter((e) => e.camp === 'alarm').length, 2); beat(w, 'alarm');
  act(w, 'chest'); assert.equal(S().q('names'), 1); act(w, 'oilCastle'); act(w, 'lamp'); settle(w, 4); assert.ok(S().lit('castle')); put(w, -30.4, -24); w.ents.forEach((e) => { if (!isPlayer(e)) e.sleep = true; }); w.arena = null;
  w = newStory(6, readSave(saveOf(w))); put(w, 0, -15); run(w, 0.3); assert.equal(w.scene, 'kuroIn'); read(w); assert.ok(w.arena); beat(w, 'kuro'); run(w, 1.5); read(w, [mercy ? 1 : 2]); assert.ok(S().has('dawn') && !w.arena); assert.equal(S().f.kuro, mercy ? 'ask' : 'take'); assert.ok(leadOf(w).boons.dawn);
  go(w, 'town'); act(w, 'bunta', [mercy ? 2 : 1]); assert.equal(S().q('names'), -1); go(w, 'castle'); go(w, 'rooms'); settle(w, 1); assert.equal(S().q('dawn'), 1); act(w, 'mats'); act(w, 'mats'); assert.equal(S().q('cure'), -1); act(w, 'bed'); act(w, 'winShut'); act(w, 'kuro'); assert.ok(!w.folk.some((o) => o.who === 'tomoe')); act(w, 'lamp'); settle(w, 4); assert.equal(S().q('dawn'), 2);
  assert.equal(w.folk.some((o) => o.who === 'tomoe' || o.who === 'ito'), mercy); assert.equal(w.folk.filter((o) => o.who.startsWith('rest_')).length, 2, 'подруги у огня'); act(w, 'old'); return w;
}
for (const mercy of [true, false]) test(`третья часть проходится целиком, все развязки: ${mercy ? 'Томоэ и Ито живы' : 'Томоэ и Ито погибли'}`, () => {
  const w = third(second(whole(mercy), mercy, mercy ? 1 : 3), mercy), S = tale(w), back = saveOf(w), ends = mercy ? ['four', 'keeper', 'night'] : ['keeper', 'night'];
  act(w, 'sword', [ends.length + 1]); assert.equal(S.f.final, undefined, 'можно ещё подумать'); assert.equal(S.q('dawn'), 2);
  for (const [i, end] of ends.entries()) {
    const v = newStory(8, readSave(back)); act(v, 'sword', [i + 1]); const Q = tale(v); assert.equal(Q.f.final, end); for (const id in QUESTS) assert.equal(Q.q(id), -1, `${end}: задание ${id}`); for (const id in PLACES) assert.ok(Q.lit(id), `фонарь ${id}`); assert.equal(mainOf(Q), null); assert.equal(Q.T.mem.length, Object.keys(QUESTS).length);
    for (const id of ITEMS3) assert.ok(id === 'dawn' || !Q.has(id), `${id} отдан`); const n = {}; for (const id of Q.T.boons) { n[id] = (n[id] || 0) + 1; assert.ok(n[id] <= BOONS[id].max, `дар ${id} выдан лишний раз`); }
    assert.equal(v.folk.some((o) => o.who === 'shizu'), end !== 'night', 'Сидзуку встаёт, если настало утро'); for (const o of [...v.folk]) act(v, o.who); act(v, end === 'night' ? 'winNight' : 'winOpen');
    go(v, 'castle'); assert.ok(v.folk.every((o) => o.who.startsWith('rest_')), 'помощники вернулись домой'); go(v, 'town'); for (const o of [...v.folk]) act(v, o.who); for (const to of ['temple', 'hollow', 'plain']) go(v, to); assert.ok(v.folk.some((o) => o.who === 'jiro')); const g = v.folk.find((o) => o.who === 'goro'); assert.equal(talkOf(v, g), end + '_goro'); act(v, 'goro'); assert.equal(talkOf(v, g), 'goro3', 'потом говорит как обычно');
  }
  act(w, 'sword', [1]); assert.equal(S.f.final, ends[0]); act(w, 'sword', [ends.length]); assert.equal(S.f.final, 'night', 'последнюю страницу можно переписать');
});
test('ветер перевала: на открытом месте сносит, за камнем — нет', () => {
  const w = newStory(3); read(w); w.tale.f.part1 = 1; w.tale.q.wind = 0; w.tale.q.ash = -1; w.tale.place = 'garden'; const T = JSON.parse(saveOf(w)), v = newStory(3, T); go(v, 'pass'); v.ents = v.ents.filter(isPlayer); v.live = {};
  const l = leadOf(v); while (!galeOf(v).blow) run(v, STEP); put(v, -0.9, 4); const z = l.z; run(v, 0.5); assert.ok(l.z > z + 3, `снесло на ${(l.z - z).toFixed(1)}`); put(v, 3.4, 1.8); assert.ok(covered(v, l)); const q = l.z; run(v, 0.5); assert.ok(Math.abs(l.z - q) < 0.4, 'за камнем спокойно');
});
test('нити: шагом звенят и зовут стражу, рывком — нет; при свете падают', () => {
  const make = () => { const w = newStory(3); read(w); Object.assign(w.tale, { place: 'harbor' }); w.tale.q = { ash: -1, curtain: 0 }; w.tale.f = { part1: 1 }; const v = newStory(3, JSON.parse(saveOf(w))); go(v, 'theatre'); settle(v, 1); v.ents = v.ents.filter(isPlayer); v.live = {}; return v; };
  let w = make(); put(w, 21, 26); run(w, 1, { mx: -1 }); assert.equal(w.ents.filter((e) => e.camp === 'alarm').length, 2); assert.ok(w.ents.every((e) => isPlayer(e) || !e.sleep));
  w = make(); put(w, 19.9, 26); run(w, STEP, { mx: -1, dodge: true }); run(w, 0.6, { mx: -1 }); assert.ok(leadOf(w).x < 18.5); assert.equal(w.ents.filter((e) => e.camp === 'alarm').length, 0);
});
test('попутчица и подруга из сюжета не двоятся', () => {
  const w = newStory(3); read(w); const S = tale(w); S.join('luna'); S.join('reya'); assert.equal(pal(w).kind, 'reya'); joinStory(w, 2, 'reya'); assert.equal(pal(w).kind, 'luna', 'за Рэю играют — рядом идёт Луна'); assert.equal(w.ents.filter((e) => e.kind === 'reya').length, 1);
});
