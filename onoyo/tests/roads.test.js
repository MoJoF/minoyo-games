// Дома, доски объявлений и дела на дорогах: всё, что отмечено на карте вопросом, можно найти и закончить. Запуск из папки onoyo: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, RICE, isPlayer, alive } from '../js/sim.js';
import { newStory, saveOf, readSave, tale, leadOf, bring, seen, taskOf } from '../js/story.js';
import { PLACES, placeRoom } from '../js/places.js';
import { QUESTS, TALKS, wordOf } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { homeAt, within } from '../js/homes.js';
import { SETS, SOFT, SOLID } from '../js/indoor.js';
import { solidOf } from '../js/scenery.js';
import { spawnFoe } from '../js/foes.js';
import { BOONS } from '../js/boons.js';
import { createHost, createGuest } from '../js/coop.js';
import { CART, GOALS, NOTICE, POOL, REGION, SOUP, SPOTS, eventAt } from '../js/spots.js';
import { ROAD, asksOf, driver, goodHave, goodText, pinsOf } from '../js/road.js';
import { ROOM, sheetOf, sheets, unread } from '../js/boards.js';
import { AIM, WHERE, aimsOf, led, pin, pinned, whereOf } from '../js/where.js';
import { bookKeys, bookRoll, drawBook, drawCompass } from '../js/journal.js';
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
      const own = [...P.folk, ...P.marks.filter((m) => !(m.r < 0))].filter((o) => homeAt(R, o.x, o.z) === h); assert.ok(own.length, `${id}: дом ${h.i} пуст`); for (const o of own) assert.ok(TALKS[typeof o.talk === 'function' ? o.talk(tale(there(id))) : o.talk], `${id}: ${o.id} молчит`); }
  }
  assert.ok(n >= 40, `домов ${n}`);
  const w = there('village'), R = placeRoom('village', 0), h = R.homes.find((q) => PLACES.village.folk.some((o) => o.id === 'kimi' && homeAt(R, o.x, o.z) === q)), o = w.folk.find((q) => q.who === 'kimi');
  for (const [x, z] of [[h.x - h.hx - 0.6, o.z], [h.x + h.hx + 0.6, o.z], [o.x, h.z - h.hz - 0.6], [o.x, h.z + h.hz + 0.6]]) { put(w, x, z); run(w, 0.05); const q = leadOf(w).hint; assert.ok(!q || q.k !== 'folk' || w.folk[q.i] !== o, 'сквозь стену'); } act(w, 'kimi'); assert.ok(w.tale.heard.kimiA);
});

test('доски: каждый листок читается, заказ берётся один раз, на карте появляются вопросы', () => {
  const quests = new Set(); for (const place in NOTICE) {
    const { title } = TEXT.boards.list[place]; assert.ok(title.length < 100, place); const w = there(place), was = asksOf(w.tale, place), notes = sheets(w, place).map(sheetOf); assert.ok(unread(w, place) && notes.length <= ROOM);
    act(w, 'board', notes.flatMap(([, , , q], i) => (q ? [i + 1, 2] : [i + 1, 1]))); assert.ok(!unread(w, place), `${place}: всё прочитано`); assert.ok(asksOf(w.tale, place) >= was); for (const id in SPOTS) if (REGION[place].includes(SPOTS[id][0]) && SPOTS[id][3] !== 'dig') assert.ok(w.tale.poi[id], `${place}: ${id} на карте`);
    notes.forEach(([name, , who, q], i) => { assert.ok(name.length <= 26 && who, name); if (!q) return; assert.ok(QUESTS[q], q); quests.add(q); act(w, 'board', [i + 1, 1, notes.length + 1]); assert.equal(w.tale.q[q], 0, `${q} взято`); assert.ok(taskOf(tale(w), q)); act(w, 'board', [i + 1, 1, notes.length + 1]); assert.equal(w.tale.q[q], 0); assert.ok(GOALS[q] && GOALS[q].length === QUESTS[q].steps.length, `${q}: знаки на карте`); });
  }
  for (const place in TEXT.boards.list) for (const [, , , q] of TEXT.boards.list[place].notes) if (q) quests.add(q);
  assert.deepEqual([...quests].sort(), Object.keys(ROAD.need).sort(), 'у каждого заказа есть доска');
  for (const list of [Object.keys(NOTICE)]) for (const a of list) for (const id in SPOTS) if (SPOTS[id][0] === a) assert.ok(REGION[a].includes(a));
});

test('станы, алтари, поединки и клады: каждый вопрос раскрывается и что-то даёт', () => {
  for (const id of spotsOf('camp')) { const w = there(SPOTS[id][0]); tale(w).camp(id); put(w, SPOTS[id][1], SPOTS[id][2] + 12); run(w, 0.2); assert.equal(w.tale.poi[id], 1, `${id} замечен`); beat(w, id); assert.equal(w.tale.poi[id], 2, id); const was = purse(w); act(w, 'loot_' + id); assert.ok(purse(w) > was); assert.ok(!seen(w, PLACES[w.tale.place].marks.find((m) => m.id === 'loot_' + id)), 'сундук один раз'); }
  for (const id of spotsOf('jizo')) { const w = there(SPOTS[id][0]); leadOf(w).rice = 0; act(w, id, [1]); assert.notEqual(w.tale.poi[id], 2, `${id}: без риса не выйдет`); leadOf(w).rice = 2; act(w, id, [1]); assert.equal(w.tale.poi[id], 2, id); assert.equal(leadOf(w).rice, 1); assert.equal(w.tale.boons.length, 1); }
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

test('«Лохматый»: щенок пойдёт за рис и найдёт дорогу домой', () => {
  const w = there('pass'); leadOf(w).rice = 0; act(w, 'pup', [1]); assert.notEqual(w.tale.tail, 'pup'); leadOf(w).rice = 1; act(w, 'pup', [2]); act(w, 'pup', [1]); assert.equal(w.tale.tail, 'pup'); go(w, 'snow'); assert.ok(w.folk.some((o) => o.who === 'pup' && o.critter)); later(w); put(w, 9.6, 12.4); run(w, 2.5); if (w.phase === 'story') read(w); later(w); assert.equal(w.tale.q.pup, -1); assert.equal(w.tale.tail, '');
});

/** Идёт рядом с обозом; fight — бьёт засады. Возвращает, сколько мешков доехало. */
function convoy(fight) {
  const w = there('plain'); act(w, 'tobei', [1]); if (w.phase === 'fight' && !w.cart) act(w, 'tobei', [1]); assert.ok(w.cart, 'поехали'); assert.equal(w.tale.q.convoy, 1);
  for (let t = 0; t < 90 && w.tale.q.convoy === 1 && w.cart; t += 0.25) { const l = leadOf(w); l.hp = l.maxHp; l.x = l.px = w.cart.x + 1.9; l.z = l.pz = w.cart.z + 1.9; if (fight) for (const e of w.ents) if (/^raid/.test(e.camp) && alive(e)) { e.hp = 0; e.st = 'dead'; e.t = 0; } run(w, 0.25); }
  later(w); return w;
}
test('«Обоз Тобэя»: телега и сам Тобэй едут по дороге и через мост, а не по воде и не сквозь вещи', () => {
  for (const lit of [0, 1]) {
    const R = placeRoom('plain', lit), W = CART.way, [, bx, bz, len, wide] = R.props.find((p) => p[0] === 'bridge'); let over = 0;
    for (let i = 1; i < W.length; i++) {
      const dx = W[i][0] - W[i - 1][0], dz = W[i][1] - W[i - 1][1], L = Math.hypot(dx, dz), f = Math.atan2(dx, dz);
      for (let d = 0; d <= L; d += 0.2) {
        const c = { x: W[i - 1][0] + dx * d / L, z: W[i - 1][1] + dz * d / L, f }, man = driver({ cart: c }); if (Math.abs(c.x - bx) < 1) { over++; assert.ok(Math.abs(c.z - bz) + 1 < wide / 2, 'телега посреди моста'); assert.ok(Math.abs(man[1] - bz) < wide / 2, 'Тобэй тоже'); }
        for (const [x, z, r] of [[c.x, c.z, 1], [...man, 0.3]]) { assert.ok(!R.wet(x, z), `в воде: ${x.toFixed(1)}, ${z.toFixed(1)}`); for (const q of R.colliders) assert.ok(Math.hypot(x - q.x, z - q.z) > q.r + r - 0.05, `задевает ${q.x}, ${q.z}`); for (const q of R.boxes) assert.ok(Math.hypot(Math.max(0, Math.abs(x - q.x) - q.hx), Math.max(0, Math.abs(z - q.z) - q.hz)) > r - 0.05, `задевает стену ${q.x}, ${q.z}`); }
      }
    }
    assert.ok(over > 5 && len > 0, 'дорога идёт через мост');
  }
});
test('«Обоз Тобэя»: телега едет, пока рядом, мешки можно спасти, а можно и потерять', () => {
  const w = convoy(true); assert.equal(w.tale.q.convoy, -1); assert.equal(w.tale.f.bags, CART.bags); assert.ok(w.tale.heard.tobeiAll); assert.ok(purse(w) >= 28); assert.ok(w.folk.some((o) => o.who === 'tobei')); act(w, 'tobei');
  const v = there('plain'); act(v, 'tobei', [1]); const x = v.cart.x; put(v, -10, 20); run(v, 1); assert.ok(Math.abs(v.cart.x - x) < 0.1, 'без Яоми стоит'); go(v, 'village'); assert.equal(v.cart, null); go(v, 'plain'); assert.equal(v.tale.q.convoy, 1); act(v, 'tobei', [1]); assert.ok(v.cart, 'можно начать снова');
  for (let i = 0; i < 600 && v.cart; i++) { const l = leadOf(v); l.hp = l.maxHp; l.grace = 9; l.x = l.px = v.cart.x + 3; l.z = l.pz = v.cart.z + 3; for (const e of v.ents) if (!isPlayer(e)) { e.x = v.cart.x + 1.4; e.z = v.cart.z; } run(v, 0.2); } for (const e of v.ents) if (!isPlayer(e)) e.x += 30; later(v); assert.equal(v.tale.q.convoy, 1); assert.ok(v.tale.heard.tobeiFail, 'мешки утащили'); assert.ok(!v.cart);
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
    const w = there(place, { heard: { [who + 'A']: 1, [who + 'C']: 1 } }), leave = goods.length + 1; act(w, who, [1, 1, 2]); assert.equal(purse(w), 0, 'в кредит не дают'); w.tale.items.mon = 300; leadOf(w).rice = RICE; assert.deepEqual(goodHave(w.tale, 'rice', leadOf(w)), [RICE, RICE]); act(w, who, [1, 1, 2]); assert.equal(purse(w), 300, 'рис уже полно'); leadOf(w).rice = 0;
    for (const [i, [what, , cost, about]] of goods.entries()) { const [card] = TALKS[`good:${who}:${i}`]; assert.ok(about.length > 20 && card.text === about && goodText(what).length > 5, `${who}: у товара ${what} нет описания`); assert.equal(card.ask[0][1], `buy:${who}:${i}`); const was = purse(w); act(w, who, [i + 1, 2, leave]); assert.equal(purse(w), was, 'посмотреть можно даром'); assert.ok(TALKS['shop:' + who][0].ask[i][2], 'польза видна прямо в списке'); assert.ok(cost > 0); }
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

/** Отряд у горящего фонаря деревни: мысли о месте уже сказаны, дальше — только меню. */
function camped(more = {}) {
  const heard = Object.fromEntries(Object.keys(TALKS).filter((id) => /^rest_[a-z]+_/.test(id)).map((id) => [id, 1])), w = there('village', { party: ['yaomi', 'luna', 'reya', 'aurora'], lit: { village: 1 }, heard, ...more }); run(w, 0.3); return w;
}
const at = (w, k) => [w.ents.filter((e) => e.kind === k).length, w.folk.filter((o) => o.who === 'rest_' + k).length], pick = (w, re) => { const l = wordOf(w.scene, w.line), n = l.ask.findIndex(([t]) => re.test(t)); assert.ok(n >= 0, `${w.scene}: есть ответ ${re}`); run(w, 0.4); run(w, STEP, { pick: n + 1 }); }, open = (w) => { put(w, PLACES.village.lantern[0] + 1.5, PLACES.village.lantern[1] + 1.5); run(w, 0.1); assert.equal(leadOf(w).hint.label, TEXT.near.fire); run(w, STEP, { use: true }); };
test('фонарь: E открывает меню привала — кого-то оставить, кого-то позвать', () => {
  const w = camped(), F = TEXT.fire; leadOf(w).hp = 1; open(w); assert.equal(w.scene, 'fire:www'); assert.ok(leadOf(w).hp > 1, 'отдых как раньше'); assert.equal(wordOf(w.scene, 0).ask[0][0], F.go, 'первая строка — в путь');
  pick(w, /^Луна: пусть/); assert.equal(w.scene, 'fire:sww', 'меню осталось открытым'); assert.deepEqual(w.tale.stay, ['luna']); assert.deepEqual(at(w, 'luna'), [0, 1]);
  pick(w, /^Рэя: пусть/); assert.equal(w.scene, 'fire:ssw'); pick(w, /^Луна: идём/); assert.equal(w.scene, 'fire:wsw'); assert.deepEqual(at(w, 'luna'), [1, 0]); assert.deepEqual(at(w, 'reya'), [0, 1]);
  pick(w, new RegExp(F.go)); assert.equal(w.phase, 'fight'); run(w, 8); const o = w.folk.find((q) => q.who === 'rest_reya'); assert.ok(o && Math.hypot(o.x - PLACES.village.lantern[0], o.z - PLACES.village.lantern[1]) < 6, 'сидит у огня');
  assert.deepEqual(w.ents.filter((e) => e.friend).map((e) => e.kind).sort(), ['aurora', 'luna']);
  const again = newStory(5, readSave(saveOf(w))); run(again, 0.3); assert.deepEqual(again.tale.stay, ['reya']); assert.deepEqual(at(again, 'reya'), [0, 1]);
  open(w); pick(w, new RegExp(F.leaveAll)); assert.equal(w.scene, 'fire:sss'); assert.equal(wordOf(w.scene, 0).text, F.alone); assert.equal(w.ents.filter((e) => e.friend).length, 0); pick(w, new RegExp(F.callAll)); assert.equal(w.scene, 'fire:www'); for (const k of ['luna', 'reya', 'aurora']) assert.deepEqual(at(w, k), [1, 0], k);
});

test('фонарь: оставили ту, кем играют, — управление у Яоми; одна — просто отдых; чужую героиню не оставить', () => {
  const w = camped(); for (let i = 0; i < 4 && leadOf(w).kind !== 'reya'; i++) { run(w, STEP, { swap: true }); run(w, 1.5); } assert.equal(leadOf(w).kind, 'reya'); open(w); assert.equal(w.scene, 'fire:www'); pick(w, /^Рэя: пусть/); assert.equal(leadOf(w).kind, 'yaomi'); assert.deepEqual(at(w, 'reya'), [0, 1]); assert.equal(w.scene, 'fire:wsw');
  const solo = there('village', { lit: { village: 1 } }); put(solo, PLACES.village.lantern[0] + 1.5, PLACES.village.lantern[1] + 1.5); run(solo, 0.1); assert.equal(leadOf(solo).hint.label, TEXT.near.rest); run(solo, STEP, { use: true }); assert.equal(solo.phase, 'fight');
  const duo = camped({}); const l = duo.ents.find((e) => e.kind === 'luna'); l.friend = false; run(duo, 0.1); open(duo); assert.equal(duo.scene, 'fire:-ww', 'Луной играет человек');
});

test('посреди боя отряд не меняется: ни позвать, ни попросить подождать, а игра говорит почему', () => {
  const w = camped({ stay: ['luna'] }), l = leadOf(w), foe = spawnFoe(w, 'ronin'); Object.assign(foe, { x: l.x + 5, z: l.z, sleep: false }); const was = JSON.stringify([w.tale.stay, at(w, 'luna'), at(w, 'reya')]);
  assert.equal(bring(w, 'luna', true), false); assert.equal(bring(w, 'reya', false), false); w.events = []; tale(w).bring('luna', true); assert.deepEqual(w.events.filter((e) => e.type === 'note').map((e) => e.text), [TEXT.toast.busy]); assert.equal(JSON.stringify([w.tale.stay, at(w, 'luna'), at(w, 'reya')]), was);
  w.ents = w.ents.filter((e) => e !== foe); assert.ok(bring(w, 'luna', true)); assert.ok(bring(w, 'reya', false)); assert.deepEqual(w.tale.stay, ['reya']); assert.deepEqual(at(w, 'luna'), [1, 0]);
});

test('фонарь: сначала мысль подруги о месте, потом меню; все разговоры меню настоящие', () => {
  const w = camped({ heard: {} }); open(w); run(w, 0.7); assert.match(w.scene, /^rest_[a-z]+_village$/); for (let i = 0; i < 40 && !/^fire:/.test(w.scene || ''); i++) { run(w, 0.4); run(w, STEP, { next: true }); } assert.equal(w.scene, 'fire:www');
  const menus = Object.keys(TALKS).filter((id) => id.startsWith('fire:')); assert.equal(menus.length, 26); for (const id of menus) for (const [t, to] of TALKS[id][0].ask) { assert.ok(t.length <= 40, t); assert.ok(to === null || TALKS[to], to); }
});

test('фонарь по сети: гость видит меню, и та, за кого он играет, в нём не числится', () => {
  const w = camped({}), host = createHost(), guest = createGuest(1), l = w.ents.find((e) => e.kind === 'reya'), my = (inp) => [0, { ...idle, ...inp }]; l.friend = false; const copy = JSON.parse(JSON.stringify(w)); copy.ghost = true; copy.events = [];
  const net = (inp) => { host.step(w, my(inp)); const m = host.snap(w, my(inp)); if (m) guest.apply(copy, JSON.parse(JSON.stringify(m))); copy.ghost = true; };
  put(w, PLACES.village.lantern[0] + 1.5, PLACES.village.lantern[1] + 1.5); for (let i = 0; i < 10; i++) net({}); net({ use: true }); for (let i = 0; i < 30; i++) net({}); assert.equal(w.scene, 'fire:w-w'); assert.equal(copy.scene, 'fire:w-w'); assert.ok(wordOf(copy.scene, copy.line).ask.length === 4);
  net({ pick: 2 }); for (let i = 0; i < 30; i++) net({}); assert.equal(copy.scene, 'fire:s-w'); assert.deepEqual(copy.tale.stay, ['luna']); assert.ok(copy.folk.some((o) => o.who === 'rest_luna')); assert.ok(!copy.ents.some((e) => e.kind === 'luna'));
});

test('метка задания: у каждого шага есть цель, и она стоит там, где его делают', () => {
  for (const id in QUESTS) {
    assert.equal(AIM[id]?.length, QUESTS[id].steps.length, `${id}: цели всех шагов`);
    AIM[id].forEach((line, i) => { const words = line.split(' ').filter(Boolean), at = WHERE[id][i], places = typeof at === 'string' ? [at] : Object.keys(at), used = new Set(); if (!words.length || line.includes('=')) return;
      for (const place of places) { const P = PLACES[place], ids = [...P.folk, ...P.marks, { id: 'miyu' }, { id: 'pup' }].map((o) => o.id), mine = words.filter((word) => { const [k] = word.split('?'); return k === '*' || k.includes(',') || (k[0] === '@' ? !!P.camps?.[k.slice(1)] : ids.includes(k)); }); assert.ok(mine.length, `${id} ${i}: в ${place} некуда вести`); mine.forEach((word) => used.add(word)); }
      assert.deepEqual(words.filter((word) => !used.has(word)), [], `${id} ${i}: лишние имена`); });
  }
});

test('метка задания: из любого места ведёт к выходу, а выходы — до цели', () => {
  const ends = { n: (P, e) => [e.at, -P.half[1]], s: (P, e) => [e.at, P.half[1]], w: (P, e) => [-P.half[0], e.at], e: (P, e) => [P.half[0], e.at] };
  for (const [from, id, to] of [['theatre', 'steel', 'village'], ['snow', 'fox', 'village'], ['mill', 'crane', 'plain'], ['springs', 'letter', 'village'], ['salt', 'noon', 'quay'], ['tea', 'lastlight', 'cape']]) {
    let place = from, n = 0; for (; place !== to && n < 9; n++) { const w = there(place, { q: { [id]: id === 'noon' ? 2 : id === 'steel' ? 1 : 0 }, f: { part2: 1, tomoe: 'alive' } }), P = PLACES[place], aims = aimsOf(w, id); assert.equal(aims.length, 1, `${id} из ${place}`); const [x, z] = aims[0], E = P.exits.find((e) => Math.hypot(ends[e.side](P, e)[0] - x, ends[e.side](P, e)[1] - z) < 1); assert.ok(E, `${id}: в ${place} метка у выхода`); place = E.to; }
    assert.equal(place, to, `${id}: дошли за ${n}`);
  }
  const sea = there('harbor', { q: { noon: 1, sleepers: 0 } }); run(sea, 0.1); assert.deepEqual(aimsOf(sea, 'sleepers')[0], [6.8, 23], 'на остров — к лодке Сигурэ');
});

test('дневник: задание выбирают клавишами или касанием, выбор живёт в сохранении и кончается вместе с заданием', () => {
  const w = there('village', { q: { lamp: -1, bolts: 0, steel: 0, straw: 0, letter: 0 }, items: { letter: 1 } }), g = { tab: 0, scroll: 0, scrollMax: 0, world: w, seats: [], touch: false, taps: [], task: null, seek: true }, rows = [];
  const draw = (H = 60) => { g.taps = []; rows.length = 0; drawBook({ ui: { text: (x, y, s) => rows.push(s) }, g, W: 100, H, ux: 10, uy: 20, box() {} }); }, press = (...k) => { const r = bookKeys(g, (...q) => q.some((x) => k.includes(x)), null); draw(); return r; }, on = () => rows.filter((s) => s.includes('(!)'));
  draw(); assert.deepEqual(g.tasks.length, 4); assert.equal(on().length, 0, 'пока ни за чем не следим'); assert.equal(pinned(g, w), '');
  assert.equal(press('KeyS'), 'move'); assert.equal(press('ArrowDown'), 'move'); assert.equal(g.task, g.tasks[2]); assert.equal(press('Enter'), 'pin'); assert.equal(w.tale.pin, g.tasks[2]); assert.equal(on().length, 1); assert.ok(on()[0].includes(QUESTS[g.tasks[2]].name));
  assert.equal(press('KeyE'), 'pin'); assert.equal(w.tale.pin, '', 'второй раз — перестать'); press('KeyW'); press('Pad0'); assert.equal(w.tale.pin, g.tasks[1]);
  g.touch = true; draw(); const zone = g.taps.find((t) => t.key === 'Pin:letter'); assert.ok(zone && zone.h >= 40, 'касанием — по всему заданию'); assert.equal(bookKeys(g, () => false, 'Pin:letter'), 'pin'); assert.equal(w.tale.pin, 'letter');
  const again = newStory(5, readSave(saveOf(w))); assert.equal(pinned({}, again), 'letter'); run(w, 0.1); act(w, 'fuyu'); assert.equal(w.tale.q.letter, -1); assert.notEqual(w.tale.pin, 'letter', 'сделано — следить больше не за чем');
  g.touch = false; g.task = g.tasks[0]; for (let i = 0; i < 2; i++) { bookKeys(g, (...q) => q.includes('KeyS'), null); draw(16); assert.ok(rows.some((s) => s.startsWith('>> ')), 'выбранное не уходит за край'); }
  assert.equal(bookKeys(g, (...q) => q.includes('Escape'), null), true);
});

test('дневник: длинный список листают клавишами, пальцем и правым стиком', () => {
  const w = there('village', { q: Object.fromEntries(Object.keys(QUESTS).slice(0, 14).map((id) => [id, 0])) }), g = { tab: 0, scroll: 0, scrollMax: 0, world: w, seats: [], touch: false, taps: [], task: null, seek: true }, inp = { swipe: 0, tilt: 0, pads: new Map() };
  const draw = () => { g.taps = []; drawBook({ ui: { text() {} }, g, W: 100, H: 24, ux: 10, uy: 20, box() {} }); }, roll = (n = 40) => { for (let i = 0; i < n; i++) { bookRoll(g, inp, 1 / 60); draw(); } }, press = (...k) => bookKeys(g, (...q) => q.some((x) => k.includes(x)), null);
  draw(); draw(); assert.ok(g.scrollMax > 20 && g.bar, 'список длиннее окна'); const first = g.task; inp.swipe = -160; roll(1); assert.equal(g.scroll, 8, 'палец на восемь строк вверх'); assert.equal(g.task, first, 'прокрутка не меняет выбор');
  inp.swipe = -1e5; roll(1); assert.equal(g.scroll, g.scrollMax, 'до самого низа, но не дальше'); inp.swipe = 40; roll(1); assert.ok(g.scroll < g.scrollMax, 'назад — сразу'); inp.swipe = -1e5; roll(1);
  inp.swipe = 100; roll(1); assert.equal(g.scroll, g.scrollMax - 5, 'палец на пять строк вниз'); inp.tilt = 1; roll(60); inp.tilt = 0; assert.ok(g.scroll < g.scrollMax - 25, 'стик вверх'); press('Home'); assert.equal(g.scroll, 0); press('PageDown'); assert.ok(g.scroll > 10); press('End'); assert.equal(g.scroll, g.scrollMax); draw();
  g.scroll = Math.floor(g.scrollMax / 2); draw(); const seen = [...g.shown]; assert.ok(!seen.includes(g.task)); assert.equal(press('Enter'), false, 'невидимое не выбирается'); g.seek = false; assert.equal(press('KeyS'), 'move'); assert.equal(g.task, seen[0], 'дальше — от того, что на экране');
  g.tab = 1; roll(); assert.equal(inp.swipes, false, 'на карте крутить нечего');
});

test('метка по сети: гость видит выбор хозяина, пока не выберет своё', () => {
  const w = there('village', { q: { steel: 0, straw: 0 } }), ghost = { tale: JSON.parse(saveOf(w)), ghost: true }, g = {}; pin({}, w, 'steel'); ghost.tale.pin = w.tale.pin; assert.equal(pinned(g, ghost), 'steel');
  pin(g, ghost, 'straw'); assert.equal(pinned(g, ghost), 'straw'); assert.equal(ghost.tale.pin, 'steel', 'выбор хозяина не тронут'); pin(g, ghost, 'straw'); assert.equal(pinned(g, ghost), '');
});

test('что жители говорят, то и видно: спящие лежат в постели, гости приходят с огнём', () => {
  const who = (w, id) => w.folk.filter((o) => o.who === id), futon = (place, o) => { const h = homeAt(placeRoom(place, 1), o.x, o.z); assert.ok(h, `${o.who} дома`); assert.ok(SETS[h.H.set].some(([k, u, v]) => { const [x, z] = within([0, h.x, h.z, 0, 0, h.H], u, v); return k === 'futon' && Math.hypot(x - o.x, z - o.z) < 0.3; }), `${o.who} лежит не на постели`); };
  const w = there('village', { q: { ribbon: -1 } }); run(w, 0.2); const miyu = w.folk.find((o) => o.kind === 'miyu'), saku = who(w, 'saku'); assert.equal(miyu.job, 'sleep'); futon('village', miyu); assert.equal(saku.length, 1); assert.equal(saku[0].job, 'sit', 'сидит и слушает');
  assert.ok(w.blocks.some((b) => Math.hypot(b.x - miyu.x, b.z - miyu.z) < 0.1), 'по спящим не ходят'); const l = leadOf(w); l.x = l.px = miyu.x; l.z = l.pz = miyu.z - 1.3; run(w, 1, { mz: 1 }); assert.ok(Math.abs(l.z - miyu.z) > 1.2 || Math.abs(l.x - miyu.x) > 0.8, 'наступить нельзя'); assert.equal(miyu.f, w.folk.find((o) => o.kind === 'miyu').f);
  const far = there('village', { q: { ribbon: 0 } }); run(far, 0.2); assert.ok(!far.folk.some((o) => o.kind === 'miyu')); assert.ok(!who(far, 'saku')[0].job, 'пока дочки нет, стоит у двери');
  const g = there('quay'); act(g, 'genba'); act(g, 'genba', [1]); beat(g, 'genba'); later(g); const z = who(g, 'genba'); assert.equal(z.length, 1); assert.equal(z[0].job, 'sleep'); futon('quay', z[0]);
  const h = there('harbor', { lit: { harbor: 1 } }); run(h, 0.2); assert.equal(who(h, 'tatsuo').length, 1); assert.ok(!who(h, 'tatsuo')[0].job, 'только вошёл'); act(h, 'nami'); run(h, 0.2); assert.equal(who(h, 'tatsuo')[0].job, 'sleep', 'теперь храпит'); futon('harbor', who(h, 'tatsuo')[0]); assert.equal(who(there('harbor'), 'tatsuo').length, 0, 'в темноте он ещё не вернулся');
});

test('вещи в домах твёрдые и стоят внутри стен', () => {
  for (const id in PLACES) for (const p of PLACES[id].props) if (p[0] === 'home') {
    const [, x, z, w, d, H] = p, solid = solidOf(p).filter((c) => c.inner); for (const [k] of SETS[H.set]) assert.ok(SOLID[k] || SOFT.has(k), `${H.set}: сквозь ${k} можно пройти`);
    for (const c of solid) { assert.ok(Math.abs(c.x - x) + (c.r ?? c.hx) <= w / 2 + 0.02 && Math.abs(c.z - z) + (c.r ?? c.hz) <= d / 2 + 0.02, `${id}: в доме ${H.set} вещь торчит из стены`); }
    for (const q of PLACES[id].props) if (q !== p) for (const c of solidOf(q)) assert.ok(Math.abs(c.x - x) > w / 2 - 0.45 + (c.r ?? c.hx) || Math.abs(c.z - z) > d / 2 - 0.45 + (c.r ?? c.hz), `${id}: ${q[0]} снаружи торчит внутрь дома ${H.set}`);
  }
  const w = there('village', { lit: { village: 1 }, q: { ash: -1, name: -1 } }); run(w, 0.2); if (w.phase === 'story') read(w); const l = leadOf(w), c = w.blocks.filter((b) => Math.abs(b.z - 7.6) < 0.1); assert.equal(c.length, 2, 'сани и лошадь'); l.x = l.px = 2.6; l.z = l.pz = 10; run(w, 2, { mz: -1 }); assert.ok(l.z > 8.6, 'сквозь сани не пройти');
});

test('подсказки, где задание, выключаются: ни метки, ни «Где: …», ни знаков на картах, а само задание видно', () => {
  const w = there('plain', { q: { steel: 0, convoy: 0, pock: 0 }, seen: { plain: 1, village: 1, swamp: 1, hollow: 1 } }), g = { tab: 0, scroll: 0, scrollMax: 0, world: w, seats: [], names: [], view: [0, 0, 0], touch: false, taps: [], task: null, seek: true }; run(w, 0.1); pin(g, w, 'steel'); w.tale.poi = { pockCamp: 1, evPlain: 1 };
  const page = (tab) => { const rows = []; g.tab = tab; drawBook({ ui: { text: (x, y, s, c) => rows.push([s, c]) }, g, W: 120, H: 70, ux: 10, uy: 20, box() {} }); return rows.map(([s]) => s); }, band = () => { const rows = []; drawCompass({ ui: { text: (x, y, s) => rows.push(s) }, g }, w.ents.find((e) => e.player === 0), 60, 1, 30); return rows; }, marks = (rows) => rows.filter((s) => s.trim() === '!').length;
  assert.ok(page(0).some((s) => s.startsWith('Где: '))); assert.ok(marks(page(1)) && marks(page(2)) && marks(band()), 'включены — знаки есть'); assert.ok(page(2).some((s) => s.includes('! сюда')));
  g.hideGoal = true; const list = page(0); assert.ok(!list.some((s) => s.includes('Где: '))); assert.ok(list.some((s) => s.includes(QUESTS.steel.name)) && list.some((s) => s.includes('(!)')), 'задание и выбор остались');
  assert.equal(marks(page(1)) + marks(page(2)) + marks(band()), 0); assert.ok(!page(2).some((s) => s.includes('! сюда'))); assert.equal(pinned(g, w), 'steel'); assert.equal(led(g, w), '');
  assert.equal(pinsOf(w, false).filter((p) => p[2] === '!').length, 0); assert.equal(pinsOf(w, false).filter((p) => p[2] === '?').length, 2, 'вопросы на карте — не подсказка к заданию'); w.race = { i: 1, t: 9 }; assert.equal(pinsOf(w, false).filter((p) => p[2] === '!').length, 1, 'бег с супом без знака не пройти');
});
