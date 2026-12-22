// Дома, доски объявлений и дела на дорогах: всё, что отмечено на карте вопросом, можно найти и закончить. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, RICE, isPlayer, alive } from '../js/sim.js';
import { newStory, saveOf, readSave, tale, leadOf, seen, taskOf } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { QUESTS, TALKS } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { homeAt } from '../js/homes.js';
import { solidOf } from '../js/scenery.js';
import { BOONS } from '../js/boons.js';
import { createHost, createGuest } from '../js/coop.js';
import { CART, GOALS, NOTICE, POOL, REGION, SOUP, SPOTS, eventAt } from '../js/spots.js';
import { ROAD, asksOf, pinsOf, unread } from '../js/road.js';
import { idle, put, act, read, run, beat, go, flood } from './walk.js';

/** Яоми в месте place; врагов нет, встреч ещё не было. */
function there(place, more = {}, o) {
  const T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place, party: ['yaomi'], q: { ash: -1, ...more.q }, heard: { mate: 1, ...more.heard }, f: { part1: 1, ...more.f } }); for (const k in more) if (!['q', 'heard', 'f'].includes(k)) T[k] = more[k]; const w = newStory(5, readSave(JSON.stringify(T)), o);
  w.ents = w.ents.filter(isPlayer); w.live = {}; w.later = []; w.scene = null; w.phase = 'fight'; return w;
}
const purse = (w) => w.tale.items.mon || 0, spotsOf = (kind) => Object.keys(SPOTS).filter((id) => SPOTS[id][3] === kind), later = (w, sec = 1.2) => { run(w, sec); if (w.phase === 'story') read(w); };

test('в дома можно войти, а говорить сквозь стену нельзя', () => {
  let n = 0; for (const id in PLACES) {
    const P = PLACES[id], R = placeRoom(id, 1), ok = R.homes.length && flood(R, ...R.homes[0].out);
    for (const h of R.homes) { n++; assert.ok(ok(...h.in, 0.8), `${id}: в дом ${h.i} не войти`); assert.ok(homeAt(R, ...h.in), `${id}: порог дома ${h.i}`); assert.equal(homeAt(R, ...h.out), null);
      const own = [...P.folk, ...P.marks].filter((o) => homeAt(R, o.x, o.z) === h); assert.ok(own.length, `${id}: дом ${h.i} пуст`); for (const o of own) assert.ok(TALKS[typeof o.talk === 'function' ? o.talk(tale(there(id))) : o.talk], `${id}: ${o.id} молчит`); }
  }
  assert.ok(n >= 40, `домов ${n}`);
  const w = there('village'), R = placeRoom('village', 0), h = R.homes.find((q) => PLACES.village.folk.some((o) => o.id === 'kimi' && homeAt(R, o.x, o.z) === q)), o = w.folk.find((q) => q.who === 'kimi');
  for (const [x, z] of [[h.x - h.hx - 0.6, o.z], [h.x + h.hx + 0.6, o.z], [o.x, h.z - h.hz - 0.6], [o.x, h.z + h.hz + 0.6]]) { put(w, x, z); run(w, 0.05); const q = leadOf(w).hint; assert.ok(!q || q.k !== 'folk' || w.folk[q.i] !== o, 'сквозь стену'); } act(w, 'kimi'); assert.ok(w.tale.heard.kimiA);
});

test('доски: каждый листок читается, заказ берётся один раз, на карте появляются вопросы', () => {
  const quests = new Set(); for (const place in NOTICE) {
    const { notes, title } = TEXT.boards.list[place]; assert.ok(notes.length <= 8 && title.length < 100, place); const w = there(place), was = asksOf(w.tale, place); assert.ok(unread(w.tale, place));
    act(w, 'board', notes.flatMap(([, , , q], i) => (q ? [i + 1, 2] : [i + 1, 1]))); assert.ok(!unread(w.tale, place), `${place}: всё прочитано`); assert.ok(asksOf(w.tale, place) >= was); for (const id in SPOTS) if (REGION[place].includes(SPOTS[id][0]) && SPOTS[id][3] !== 'dig') assert.ok(w.tale.poi[id], `${place}: ${id} на карте`);
    notes.forEach(([name, , who, q], i) => { assert.ok(name.length <= 26 && who, name); if (!q) return; assert.ok(QUESTS[q], q); quests.add(q); act(w, 'board', [i + 1, 1, notes.length + 1]); assert.equal(w.tale.q[q], 0, `${q} взято`); assert.ok(taskOf(tale(w), q)); act(w, 'board', [i + 1, 1, notes.length + 1]); assert.equal(w.tale.q[q], 0); assert.ok(GOALS[q] && GOALS[q].length === QUESTS[q].steps.length, `${q}: знаки на карте`); });
  }
  assert.deepEqual([...quests].sort(), Object.keys(ROAD.need).sort(), 'у каждого заказа есть доска');
  for (const list of [Object.keys(NOTICE)]) for (const a of list) for (const id in SPOTS) if (SPOTS[id][0] === a) assert.ok(REGION[a].includes(a));
});

test('станы, алтари, поединки и клады: каждый вопрос раскрывается и что-то даёт', () => {
  for (const id of spotsOf('camp')) { const w = there(SPOTS[id][0]); tale(w).camp(id); put(w, SPOTS[id][1], SPOTS[id][2] + 12); run(w, 0.2); assert.equal(w.tale.poi[id], 1, `${id} замечен`); beat(w, id); assert.equal(w.tale.poi[id], 2, id); const was = purse(w); act(w, 'loot_' + id); assert.ok(purse(w) > was); assert.ok(!seen(w, PLACES[w.tale.place].marks.find((m) => m.id === 'loot_' + id)), 'сундук один раз'); }
  for (const id of spotsOf('jizo')) { const w = there(SPOTS[id][0]); leadOf(w).rice = 0; act(w, id, [1]); assert.notEqual(w.tale.poi[id], 2, `${id}: без онигири не выйдет`); leadOf(w).rice = 2; act(w, id, [1]); assert.equal(w.tale.poi[id], 2, id); assert.equal(leadOf(w).rice, 1); assert.equal(w.tale.boons.length, 1); }
  for (const id of spotsOf('duel')) { const w = there(SPOTS[id][0]), { who } = SPOTS[id][4]; act(w, who, [2]); act(w, who, [1]); assert.equal(w.tale.camps[id], 1, `${id}: бой начался`); assert.ok(w.ents.some((e) => e.duel)); beat(w, id); later(w); assert.equal(w.tale.poi[id], 2, id); assert.equal(w.tale.boons.length, 1); act(w, who); }
  for (const id of spotsOf('dig')) { const [place, x, z, , o] = SPOTS[id], w = there(place), m = PLACES[place].marks.find((q) => q.id === id); put(w, x + 3, z); run(w, 0.1); assert.ok(!seen(w, m) && !w.tale.poi[id], 'пока не прочла, копать нечего'); w.tale.heard[o.note] = 1; run(w, 0.1); assert.equal(w.tale.poi[id], 1); act(w, id); assert.equal(w.tale.poi[id], 2); assert.equal(purse(w), o.mon); }
});

test('случайные встречи: каждая возможна, каждый ответ куда-то ведёт, порядок у каждой истории свой', () => {
  const orders = new Set(); for (let d = 1; d < 40; d++) orders.add(spotsOf('event').map((id) => eventAt(d, id, PLACES[SPOTS[id][0]].area || 'home')).join()); assert.ok(orders.size > 30);
  for (const area in POOL) for (const ev of POOL[area]) {
    let slot, dice = 0; while (!slot && ++dice < 900) slot = spotsOf('event').find((id) => (PLACES[SPOTS[id][0]].area || 'home') === area && eventAt(dice, id, area) === ev); assert.ok(slot, `${ev} не встретить`);
    const place = SPOTS[slot][0], fresh = () => { const w = there(place, { dice, items: { mon: 40 } }); leadOf(w).rice = 3; return w; }, w0 = fresh(), who = PLACES[place].marks.some((m) => m.nick === ev) ? `${ev}_${place}` : ev; let solved = 0;
    const ask = TEXT.talks['ev_' + ev].at(-1).ask; assert.ok(ask && ask.length >= 2, `${ev}: выбор`); act(w0, who, [ask.length]);
    for (let i = 1; i <= ask.length; i++) { const w = fresh(); act(w, who, [i, 1]); for (let k = 0; k < 4 && w.tale.poi[slot] !== 2; k++) { const c = `${ev}_${place}`; if (w.tale.camps[c] === 1) beat(w, c); later(w); } if (w.tale.poi[slot] === 2) { solved++; assert.ok(ev === 'toll' || w.tale.boons.length + purse(w) + (w.tale.items.oil || 0) > 0, ev); const o = w.folk.find((f) => f.who === ev); if (o) act(w, ev); } }
    assert.ok(solved, `${ev}: не закончить`);
  }
});

test('«Красная лента»: Мию идёт следом из места в место и доходит до дома', () => {
  const w = there('plain', { party: ['yaomi'] }); act(w, 'miyu', [1]); assert.equal(w.tale.tail, 'miyu'); assert.equal(w.tale.q.ribbon, 1); assert.equal(w.folk.filter((o) => o.who === 'miyu').length, 1, 'она одна');
  beat(w, 'snatch'); later(w); assert.ok(w.tale.heard.snatchWon); const o = () => w.folk.find((f) => f.who === 'miyu'); put(w, -20, 0); run(w, 4); assert.ok(Math.hypot(o().x - leadOf(w).x, o().z - leadOf(w).z) < 5, 'догнала');
  const back = readSave(saveOf(w)); assert.equal(back.tail, 'miyu', 'в сохранении она тоже идёт'); go(w, 'village'); assert.ok(o(), 'пришла вместе'); run(w, 1.4, { mx: -1 }); if (w.phase === 'story') read(w); act(w, 'miyu'); put(w, -25, 6); run(w, 2.5); if (w.phase === 'story') read(w); later(w); assert.equal(w.tale.q.ribbon, -1); assert.equal(w.tale.tail, ''); assert.ok(!o(), 'дома'); assert.ok(purse(w) >= 12);
  const S = tale(w); assert.ok(PLACES.village.folk.some((f) => f.id === 'miyuHome' && f.when(S)) || w.folk.some((f) => f.who === 'miyuHome'), 'теперь живёт у себя');
});

test('«Лохматый»: щенок пойдёт за онигири и найдёт дорогу домой', () => {
  const w = there('pass'); leadOf(w).rice = 0; act(w, 'pup', [1]); assert.notEqual(w.tale.tail, 'pup'); leadOf(w).rice = 1; act(w, 'pup', [2]); act(w, 'pup', [1]); assert.equal(w.tale.tail, 'pup'); go(w, 'snow'); assert.ok(w.folk.some((o) => o.who === 'pup' && o.critter)); later(w); put(w, 9.6, 12.4); run(w, 2.5); if (w.phase === 'story') read(w); later(w); assert.equal(w.tale.q.pup, -1); assert.equal(w.tale.tail, '');
});

/** Идёт рядом с обозом; fight — бьёт засады. Возвращает, сколько мешков доехало. */
function convoy(fight) {
  const w = there('plain'); act(w, 'tobei', [1]); if (w.phase === 'fight' && !w.cart) act(w, 'tobei', [1]); assert.ok(w.cart, 'поехали'); assert.equal(w.tale.q.convoy, 1);
  for (let t = 0; t < 90 && w.tale.q.convoy === 1 && w.cart; t += 0.25) { const l = leadOf(w); l.hp = l.maxHp; l.x = l.px = w.cart.x + 1.9; l.z = l.pz = w.cart.z + 1.9; if (fight) for (const e of w.ents) if (/^raid/.test(e.camp) && alive(e)) { e.hp = 0; e.st = 'dead'; e.t = 0; } run(w, 0.25); }
  later(w); return w;
}
test('«Обоз Тобэя»: телега едет, пока рядом, мешки можно спасти, а можно и потерять', () => {
  const w = convoy(true); assert.equal(w.tale.q.convoy, -1); assert.equal(w.tale.f.bags, CART.bags); assert.ok(w.tale.heard.tobeiAll); assert.ok(purse(w) >= 28); assert.ok(w.folk.some((o) => o.who === 'tobei')); act(w, 'tobei');
  const v = there('plain'); act(v, 'tobei', [1]); const x = v.cart.x; put(v, -10, 20); run(v, 1); assert.ok(Math.abs(v.cart.x - x) < 0.1, 'без Яоми стоит'); go(v, 'village'); assert.equal(v.cart, null); go(v, 'plain'); assert.equal(v.tale.q.convoy, 1); act(v, 'tobei', [1]); assert.ok(v.cart, 'можно начать снова');
  for (let i = 0; i < 600 && v.cart; i++) { const l = leadOf(v); l.hp = l.maxHp; l.grace = 9; l.x = l.px = v.cart.x + 3; l.z = l.pz = v.cart.z + 3; for (const e of v.ents) if (!isPlayer(e)) { e.x = v.cart.x + 1.4; e.z = v.cart.z; } run(v, 0.2); } later(v); assert.equal(v.tale.q.convoy, 1); assert.ok(v.tale.heard.tobeiFail, 'мешки утащили'); assert.ok(!v.cart);
});

test('«Горячий суп»: бегом успеть можно, шагом — нет', () => {
  for (const [fast, end] of [[true, -1], [false, 1]]) {
    const w = there('harbor', { q: { soup: 0 } }), R = placeRoom('harbor', 0), ok = flood(R, ...SOUP.pts[0]); for (const [x, z] of SOUP.pts) assert.ok(ok(x, z, 1.6), 'до грузчика можно дойти'); act(w, 'nami', [1]); assert.ok(w.race); assert.equal(w.folk.filter((o) => o.who === 'porter').length, 4);
    let len = 0, [px, pz] = [-15, -0.2]; for (const [x, z] of SOUP.pts) { len += Math.hypot(x - px, z - pz); [px, pz] = [x, z]; } const sec = len / (fast ? 6.4 : 2.6); if (fast) assert.ok(sec < SOUP.len * 0.75, `бегом ${sec.toFixed(1)} с из ${SOUP.len}`);
    let t = 0; for (const [x, z] of SOUP.pts) { if (!w.race) break; run(w, sec / 4 * (fast ? 1 : 1.4)); t++; put(w, x, z + 1); run(w, 0.1); } later(w); assert.equal(w.tale.q.soup, end); if (!fast) { act(w, 'nami', [1]); assert.ok(w.race, 'нальёт ещё'); }
  }
});

test('«Третий стук», «Пять котов», «Стан Рябого», «Бессонный мастер»: до конца', () => {
  const w = there('inn'); act(w, 'thirdDoor', [1]); for (const k of ['knock0', 'knock1', 'knock2']) { assert.equal(w.tale.camps[k], 1, k); beat(w, k); run(w, 0.3); } later(w); assert.equal(w.tale.q.vigil, -1); assert.equal(w.tale.poi.thirdDoor, 2); act(w, 'omine');
  const c = there('town', { q: { cats: 0 } }); act(c, 'jinbei'); for (let i = 0; i < 5; i++) { assert.match(taskOf(tale(c), 'cats'), new RegExp(`${i} из 5`)); act(c, 'cat' + i); } assert.equal(c.tale.q.cats, 1); act(c, 'jinbei'); assert.equal(c.tale.q.cats, -1);
  const p = there('plain', { q: { pock: 0 } }); tale(p).camp('pockCamp'); beat(p, 'pockCamp'); run(p, 0.2); assert.equal(p.tale.q.pock, 1); act(p, 'oren'); assert.equal(p.tale.q.pock, -1);
  const g = there('quay'); act(g, 'genba'); act(g, 'genba', [1]); assert.ok(g.ents.some((e) => e.duel)); assert.equal(homeAt(placeRoom('quay', 0), leadOf(g).x, leadOf(g).z), null, 'бой на улице'); beat(g, 'genba'); later(g); assert.equal(g.tale.q.fencer, -1); act(g, 'genba');
});

test('«Долг»: забрать, заплатить или соврать — каждое решение помнят', () => {
  for (const [i, how] of ['take', 'pay', 'lie'].entries()) { const w = there('town', { q: { debt: 0 }, items: { mon: 40 } }); act(w, 'matabei'); act(w, 'otoki', [i + 1]); assert.equal(w.tale.f.debt, how); assert.equal(purse(w), how === 'pay' ? 10 : 40); act(w, 'matabei'); assert.equal(w.tale.q.debt, -1, how); }
  const w = there('town', { q: { debt: 0 } }); act(w, 'matabei'); act(w, 'otoki', [2, 1]); assert.equal(purse(w), 0, 'в долг не уйти');
});

test('лавки и кости: на что хватает — продадут, на что нет — нет', () => {
  for (const [who, place] of [['osugi', 'village'], ['zenbei', 'harbor'], ['hanna', 'snow'], ['matabei', 'town'], ['kaito', 'quay']]) {
    const { goods } = TEXT.shops[who]; for (const [what] of goods) assert.ok(['rice', 'oil'].includes(what) || BOONS[what], `${who}: ${what}`);
    const w = there(place, { heard: { [who + 'A']: 1, [who + 'C']: 1 } }), leave = goods.length + 1; act(w, who, [1, 2]); assert.equal(purse(w), 0, 'в кредит не дают'); w.tale.items.mon = 300; leadOf(w).rice = RICE; act(w, who, [1, 2]); assert.equal(purse(w), 300, 'онигири уже полно'); leadOf(w).rice = 0;
    for (let i = 0; i < goods.length; i++) { const was = purse(w); act(w, who, [i + 1, 1, leave]); assert.equal(purse(w), was - goods[i][2], goods[i][1]); } assert.equal(leadOf(w).rice, 1);
  }
  const w = there('plain', { heard: { hanjiA: 1 }, items: { mon: 1000 } }); let won = 0; for (let i = 0; i < 200; i++) { const was = purse(w); act(w, 'hanji', [1 + i % 2, 2]); if (purse(w) > was) won++; else assert.equal(purse(w), was - 4); } assert.ok(won > 70 && won < 130, `из 200 бросков ${won}`);
});

test('знаки на картах: вопрос, заказ и раскрытое', () => {
  const w = there('plain', { q: { convoy: 0, pock: 0 } }); run(w, 0.1); w.tale.poi = { pockCamp: 1, evPlain: 1, miyuLost: 2 }; const pins = pinsOf(w), at = (s) => pins.filter((p) => p[2] === s).length; assert.equal(at('?'), 1, 'стан Рябого — уже заказ'); assert.equal(at('!'), 2); assert.equal(at('+'), 1); assert.equal(asksOf(w.tale, 'plain'), 2);
});

test('гость сети видит обоз, спутников и доску', () => {
  const w = there('plain', {}, { mates: [null, 'reya'] }); const host = createHost(), guest = createGuest(1), copy = JSON.parse(JSON.stringify(w)); act(w, 'tobei', [1]); if (!w.cart) act(w, 'tobei', [1]); assert.ok(w.cart);
  copy.ghost = true; copy.events = []; for (let i = 0; i < 240; i++) { const l = leadOf(w); if (w.cart) { l.x = l.px = w.cart.x + 1.8; l.z = l.pz = w.cart.z + 1.8; } host.step(w, [0, { ...idle }]); const m = host.snap(w, [0, { ...idle }]); if (m) guest.apply(copy, JSON.parse(JSON.stringify(m))); copy.ghost = true; guest.step(copy, { ...idle }, () => {}); }
  assert.ok(copy.cart && Math.abs(copy.cart.x - w.cart.x) < 0.4, 'телега там же'); assert.ok(copy.folk.some((o) => o.who === 'tobei'));
});

test('старое сохранение открывается: новые поля появляются сами', () => {
  const T = JSON.parse(saveOf(newStory(3))); for (const k of ['poi', 'tail', 'dice', 'stay']) delete T[k]; T.pal = 'luna'; T.party = ['yaomi', 'luna']; const w = newStory(9, readSave(JSON.stringify(T))); assert.ok(w.tale.dice > 0); assert.deepEqual(w.tale.poi, {}); assert.equal(w.tale.tail, ''); run(w, 0.5); assert.ok(w.ents.some((e) => e.kind === 'luna'));
});

test('прочитанное стоит на месте: столбы с именами не исчезают', () => {
  const w = there('snow', { q: { knots: 0 } }); for (let i = 0; i < 6; i++) { const m = PLACES.snow.marks.find((q) => q.id === 'post' + i); act(w, m.id); assert.ok(w.tale.f[m.id]); assert.ok(seen(w, m), `${m.id} стоит`); } assert.match(taskOf(tale(w), 'knots'), /6 из 6/); for (let i = 0; i < 6; i++) act(w, 'post' + i); assert.match(taskOf(tale(w), 'knots'), /6 из 6/, 'второй раз не считается');
  act(w, 'una'); run(w, 0.1); assert.equal(w.tale.q.knots, 1);
});

test('Госпожа Облако доходит до костра сама и только там ложится', () => {
  const w = there('pass', { q: { goat: 0 } }), G = () => w.folk.find((o) => o.who === 'goat'); const g = G(); g.x = 13; g.z = 27.6; put(w, 19, 34); let last = [g.x, g.z], jump = 0, t = 0; for (; t < 8; t += STEP) { run(w, STEP); const o = G(); jump = Math.max(jump, Math.hypot(o.x - last[0], o.z - last[1])); last = [o.x, o.z]; if (w.tale.q.goat === 1 && !o.back) break; }
  assert.equal(w.tale.q.goat, 1); assert.ok(jump < 0.5, `прыжок ${jump.toFixed(2)} м`); assert.ok(Math.hypot(G().x - 15.2, G().z - 30.6) < 0.6 && t > 0.4, 'дошла'); act(w, 'den'); assert.equal(w.tale.q.goat, -1);
});

test('никто из жителей не стоит в стене', () => {
  for (const id in PLACES) { const sol = PLACES[id].props.filter(([k]) => k !== 'tub').flatMap((p) => solidOf(p).map((c) => [p[0], c]));   // в бочке с водой сидеть можно
    for (const f of PLACES[id].folk) for (const [x, z] of f.walk || [[f.x, f.z]]) for (const [k, c] of sol) assert.ok(c.r ? Math.hypot(c.x - x, c.z - z) > c.r : Math.abs(c.x - x) > c.hx || Math.abs(c.z - z) > c.hz, `${id}: ${f.id} стоит внутри «${k}»`); }
});
