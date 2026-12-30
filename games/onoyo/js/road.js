// Дела на дорогах: вопросы на карте, те, кто идёт следом (Мию и щенок), обоз Тобэя, горячий суп, монеты, лавки и кости. Где что стоит — в spots.js, слова — в text.js. Состояние — w.tale (T.poi, T.tail, T.dice) и на время дела w.cart и w.race.
import { TEXT } from './text.js';
import { lerpAng, rand } from './math.js';
import { STEP, RICE, alive, dist, isPlayer } from './sim.js';
import { BOONS } from './boons.js';
import { HEROES } from './heroes.js';
import { CART, GOALS, REGION, SOUP, SPOTS, eventAt } from './spots.js';
import { leadOf, tale } from './story.js';
import { boardTalks, sheets } from './boards.js';
import { CHORES, hush, stepChores } from './chores.js';
import { duskAsks, duskPins, homes, hurry, rushTo, slow as frail, stepDusk } from './dusk.js';

const emit = (w, type, data) => w.events.push({ type, ...data, by: -1 }), NEAR = 24, awakeBy = (w, o, r) => w.ents.some((e) => !isPlayer(e) && alive(e) && !e.sleep && !e.kneel && dist(e, o) < r);
/** Сколько вопросов места уже отмечено на карте и ещё не раскрыто. */
export const asksOf = (T, place) => Object.keys(SPOTS).filter((id) => SPOTS[id][0] === place && T.poi[id] === 1).length + duskAsks(T, place);
/** Куда зовут взятые заказы: [место, x, z]. */
const goals = (T) => Object.keys(GOALS).map((id) => T.q[id] >= 0 && GOALS[id][T.q[id]]).filter(Boolean);
export const goalIn = (T, place) => goals(T).some(([at]) => at === place);
/** Знаки на карте места, где сейчас героиня: [x, z, знак]. «?» — ещё не раскрыто, «!» — туда зовёт взятый заказ, «+» — уже раскрыто. lead = false — подсказки о месте задания выключены: «!» остаётся только у бега с супом, без неё не узнать, к кому бежать дальше. */
export function pinsOf(w, lead = true) {
  const T = w.tale, out = []; for (const id in SPOTS) { const [at, x, z] = SPOTS[id]; if (at === T.place && T.poi[id]) out.push([x, z, T.poi[id] === 1 ? '?' : '+', id]); }
  out.push(...duskPins(tale(w))); if (w.race) out.push([...SOUP.pts[w.race.i], '!', 'soup']); if (w.rush) out.push([...rushTo(w), '!', w.rush.id]); if (!lead) return out; if (w.hens) for (const o of w.hens) out.push([o.x, o.z, '!', 'hens']); for (const [at, x, z] of goals(T)) if (at === T.place && !(w.hens && x === GOALS.hens[0][1]) && !w.race && !(w.cart && at === 'plain' && x < -30)) { const i = out.findIndex(([a, b, s]) => s === '?' && Math.hypot(a - x, b - z) < 3); if (i >= 0) out.splice(i, 1); out.push([x, z, '!', '']); }
  return out;
}
/** Сколько ещё горячо: от 1 до 0. */
export const warmth = (w) => w.race.t / SOUP.len;
export const BAGS = CART.bags;

/** Добавляет к S (см. tale в story.js) монеты, вопросы и спутников дороги. */
export function roadOf(w, S) {
  const T = w.tale; return Object.assign(S, {
    lead: () => leadOf(w),
    note: (key, n) => { const t = TEXT.toast[key]; emit(w, 'note', { text: typeof t === 'function' ? t(n) : t }); },
    purse: () => T.items.mon || 0,
    coin(n) { T.items.mon = (T.items.mon || 0) + n; emit(w, 'item', { id: 'mon', n }); },
    pay(n) { if (S.purse() < n) return false; T.items.mon -= n; emit(w, 'coin', {}); return true; },
    /** Отдать рис; false — его нет. */
    feed() { const h = leadOf(w); if (!(h.rice > 0)) return false; h.rice--; return true; },
    /** Первый дар из списка, который ещё есть куда взять; если все уже взяты до предела — монеты. */
    gift(...ids) { const id = ids.find((k) => T.boons.filter((b) => b === k).length < BOONS[k].max); if (id) w.tale && S.boon(id); else S.coin(20); },
    roll: () => rand(w), event: (slot, area) => eventAt(T.dice, slot, area), spot: (id) => T.poi[id] || 0,
    /** Вопрос раскрыт. Без имени — встреча или алтарь в этом месте. quiet — новость уже есть. */
    close(id, quiet) { if (T.poi[id] === 2) return; T.poi[id] = 2; if (!quiet) emit(w, 'spot', {}); },
    met() { const id = Object.keys(SPOTS).find((k) => SPOTS[k][0] === T.place && SPOTS[k][3] === 'event'); S.close(id); },
    /** Прочитана доска: вопросы её окрестностей появляются на карте. */
    readBoard(place) { if (T.f['map_' + place]) return; T.f['map_' + place] = 1; let n = 0; for (const id in SPOTS) if (REGION[place].includes(SPOTS[id][0]) && !T.poi[id] && SPOTS[id][3] !== 'dig') { T.poi[id] = 1; n++; } if (n) S.note('marked', n); },
    /** Имена листков, которые сейчас видны на доске. */
    sheets: (place) => sheets(w, place), hush() { hush(w, S); },
    /** Идёт следом за героиней через все места, пока не дойдёт до дома. */
    tail(id) { T.tail = id; },
    cart() { w.cart = { x: CART.way[0][0], z: CART.way[0][1], f: 1.6, leg: 1, bags: CART.bags, loss: 0, step: 0 }; },
    race() { w.race = { i: 0, t: SOUP.len }; },
    /** Дело на время: обежать все точки ночной или дневной просьбы. */
    hurry(id) { hurry(w, S, id); },
    /** Выйти из дома во двор: поединку под крышей тесно. */
    move(x, z) { let n = 0; for (const h of w.ents) if (isPlayer(h)) { h.x = h.px = x + n * 1.2; h.z = h.pz = z + (n ? 1 : 0); n++; } w.crumbs = [[x, z]]; },
  });
}

/** Мию и щенок: шагают по следам; рядом бой — прячутся и ждут. Возвращает [куда, скорость]. */
export function tailStep(w, o, l, follow) {
  const d = dist(o, l), slow = o.who === 'stray'; if (!slow && awakeBy(w, o, 11)) { o.hide = 1; return [null, 0]; } o.hide = 0; if (d > 26) { o.x = o.px = l.x - Math.sin(l.f) * 2; o.z = o.pz = l.z - Math.cos(l.f) * 2; return [null, 0]; }
  return d > 2.2 ? [follow(w, o, l), Math.min(slow || frail(o.who) ? 4.4 : 6.2, 1.8 + d * 0.8)] : [null, 0];
}
const HOME = { stray: ['salt', -9, 4.6, 'strayHome'], miyu: ['village', -25, 5.4, 'miyuHome0'], pup: ['snow', 9.6, 12, 'pupHome'], ...homes };

/** Каждый шаг у хозяина: кто рядом с вопросом, дошёл ли спутник, едет ли обоз, не остыл ли суп. */
export function stepRoad(w, S, P, us) {
  const T = w.tale, l = leadOf(w); if (!us.length) return;
  for (const id in SPOTS) { const [at, x, z, kind, o] = SPOTS[id]; if (at === T.place && !T.poi[id] && (kind !== 'dig' || S.heard(o.note)) && (T.lit[at] || us.some((h) => Math.hypot(h.x - x, h.z - z) < NEAR))) T.poi[id] = 1; }
  if (T.tail && w.quiet > 0.7) { const [at, x, z, talk] = HOME[T.tail], o = w.folk.find((f) => f.who === T.tail); if (at === T.place && o && Math.hypot(l.x - x, l.z - z) < 4.5 && dist(o, l) < 7 && !w.later.some((q) => q.id === talk)) S.say(talk); }
  if (w.cart) drive(w, S, us); if (w.race) run(w, S, us); stepChores(w, S, us); stepDusk(w, S, us, emit);
}
/** Обоз едет, пока рядом кто-то из своих и вокруг тихо. Засада стоит у телеги — таскает мешки: врагов надо уводить. */
function drive(w, S, us) {
  const c = w.cart, g = CART.way[c.leg], close = us.some((h) => dist(h, c) < 8.5), thieves = w.ents.filter((e) => !isPlayer(e) && alive(e) && !e.sleep && dist(e, c) < 4.2).length, calm = !awakeBy(w, c, 16);
  if (thieves) { c.loss += STEP / 5.5; if (c.loss >= 1) { c.loss = 0; c.bags--; S.note('stolen'); emit(w, 'coin', {}); if (c.bags <= 0) { w.cart = null; S.note('looted'); for (const e of w.ents) if (/^raid/.test(e.camp)) { e.hp = 0; e.st = 'dead'; e.t = 0; } S.say('tobeiFail'); return; } } }
  for (const h of w.ents) if (isPlayer(h)) { const d = dist(h, c); if (d < 1.5 && d > 0.01) { h.x = c.x + (h.x - c.x) / d * 1.5; h.z = c.z + (h.z - c.z) / d * 1.5; } }
  c.go = close && calm; c.why = !calm; if (!c.go) return;
  const a = Math.atan2(g[0] - c.x, g[1] - c.z); c.f = lerpAng(c.f, a, 0.06); c.x += Math.sin(a) * STEP * 2.3; c.z += Math.cos(a) * STEP * 2.3; c.step += STEP * 2.3;
  if (Math.hypot(g[0] - c.x, g[1] - c.z) > 0.3) return; const raid = CART.raids[c.leg]; c.leg++;
  if (c.leg >= CART.way.length) { S.f.bags = c.bags; w.cart = null; S.say('tobeiEnd'); return; }
  if (raid !== undefined) S.ambush('raid' + raid, c.x, c.z);
}
/** Суп стынет: четыре человека, один котелок. */
function run(w, S, us) {
  const r = w.race; r.t -= STEP; const [x, z] = SOUP.pts[r.i];
  if (us.some((h) => Math.hypot(h.x - x, h.z - z) < 2)) { r.i++; emit(w, 'kindle', { x, z }); if (r.i >= SOUP.pts.length) { w.race = null; S.say('soupDone'); return; } S.note('soupLeft', SOUP.pts.length - r.i); }
  if (r.t <= 0) { w.race = null; S.note('soupCold'); }
}
/** Тобэй идёт рядом с телегой. */
export const driver = (w) => { const c = w.cart; return c && [c.x + Math.sin(c.f + 1.57) * 1.5 + Math.sin(c.f) * 1.2, c.z + Math.cos(c.f + 1.57) * 1.5 + Math.cos(c.f) * 1.2]; };

// ---------------------------------------------------------------- доски, лавки, кости: разговоры, которые собираются из списков
const seedText = (a, b) => `${TEXT.dice.faces[a - 1]} ${TEXT.dice.and} ${TEXT.dice.faces[b - 1]}. ${(a + b) % 2 ? TEXT.dice.odd : TEXT.dice.even}! `, up = (s) => s[0].toUpperCase() + s.slice(1);
/** Что купили: рис, жизнь, масло или дар. false — некуда. */
const GOODS = {
  rice: (S, w) => { const h = S.lead(); if (h.rice >= RICE) return false; h.rice++; return true; }, oil: (S) => { S.give('oil'); return true; },
  boon: (id) => (S) => { if (S.T.boons.filter((b) => b === id).length >= BOONS[id].max) return false; S.boon(id); return true; },
};
/** Польза товара одной строкой: у даров — их описание для истории. */
export const goodText = (what) => TEXT.trade[what] || BOONS[what].tale || BOONS[what].text;
/** Сколько такого уже есть у T и сколько можно всего (0 — сколько угодно). */
export const goodHave = (T, what, h) => (what === 'rice' ? [h.rice, RICE] : what === 'oil' ? [T.items.oil || 0, 0] : [T.boons.filter((b) => b === what).length, BOONS[what].max]);
/** Разговоры досок (boards.js), лавок и костей для TALKS: shop:кто, good:кто:0, buy:кто:0, dice:кто… */
export function roadTalks() {
  const out = boardTalks();
  for (const who in TEXT.shops) {
    const { hello, goods } = TEXT.shops[who], name = TEXT.people[who], id = 'shop:' + who, N = TEXT.trade; out[id] = [{ who: name, text: hello, purse: true, ask: [...goods.map(([what, label, cost], i) => [N.price(label, cost), `good:${who}:${i}`, goodText(what)]), [N.leave, null]] }];
    goods.forEach(([what, label, cost, about], i) => {
      out[`good:${who}:${i}`] = [{ who: name, text: about, purse: true, good: { what, label, cost }, ask: [[N.buy(cost), `buy:${who}:${i}`], [N.back, id]] }];   // сначала карточка товара, покупка — из неё
      const deal = GOODS[what] || GOODS.boon(what), say = (k) => [{ who: name, text: N[k], purse: true, ask: [[N.more, id], [N.leave, null]] }]; for (const k of ['poor', 'full', 'sold']) out[`${k}:${who}`] ||= say(k);
      out[`buy:${who}:${i}`] = [(S) => (S.purse() < cost ? `poor:${who}` : deal(S) === false ? `full:${who}` : (S.pay(cost), `sold:${who}`))];
    });
  }
  const D = TEXT.dice;
  for (const who of ['hanji', 'gin']) {
    const name = TEXT.people[who], id = 'dice:' + who, bet = D.bet[who]; out[id] = [{ who: name, text: D.ask[who], purse: true, ask: [[D.even, 'even:' + who], [D.odd, 'odd:' + who], [D.leave, null]] }];
    for (const [k, odd] of [['even', 0], ['odd', 1]]) out[`${k}:${who}`] = [(S) => { if (!S.pay(bet)) return 'poor:' + who; const a = 1 + Math.floor(S.roll() * 6), b = 1 + Math.floor(S.roll() * 6), win = (a + b) % 2 === odd; if (win) { S.coin(bet * 2); S.T.f.luck = (S.T.f.luck || 0) + 1; } return `roll:${who}:${a}${b}${win ? 'w' : 'l'}`; }];
    out['poor:' + who] = [{ who: name, text: D.poor, purse: true }];
    for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) for (const k of ['w', 'l']) out[`roll:${who}:${a}${b}${k}`] = [{ who: name, text: up(seedText(a, b)) + D[k === 'w' ? 'win' : 'lose'][(a * 7 + b) % 3], purse: true, ask: [[D.again, id], [D.leave, null]] }];
  }
  return out;
}

/** Что ещё можно у горящего фонаря, кроме отряда. Имя разговора говорит всё само, поэтому гостья сети видит то же самое:
 *  fire:www:r:tomoe=shogun=72 — кто где, есть ли дорога к другим огням, с кем сразиться снова (лагерь = враг = лучшее время в секундах);
 *  ways:village.plain:0 — куда идти и какая страница списка; way:village — отправиться; again:tomoe — позвать босса; fire:back — вернуться в меню. */
const PAGE = 6;
/** Имя босса без прозвища: «ТОМОЭ, СТРАЖ ВОРОТ» — «Томоэ». */
export const bossName = (kind) => { const s = TEXT.foes[kind].split(',')[0]; return s[0] + s.slice(1).toLowerCase(); };
export function fireTalk(id) {
  const [kind, a, b, c] = id.split(':'), F = TEXT.fire; if (kind === 'way') return [(S) => S.road(a)]; if (kind === 'again') return [(S) => S.again(a)]; if (id === 'fire:back') return [(S) => S.fire()];
  if (kind === 'ways') {
    const all = a.split('.'), n = +b || 0, more = all.length > (n + 1) * PAGE, turn = n || more;
    return [{ who: F.title, text: F.where, fire: true, ask: [[F.back, 'fire:back'], ...all.slice(n * PAGE, (n + 1) * PAGE).map((k) => [TEXT.places[k].name, 'way:' + k]), ...(turn ? [[F.more, `ways:${a}:${more ? n + 1 : 0}`]] : [])] }];
  }
  if (kind !== 'fire') return null; const base = a === '---' ? { who: F.title, text: F.rest, fire: true, ask: [[F.go, null]] } : TALKS_FIRE['fire:' + a]?.[0]; if (!base) return null; const [go, ...rest] = base.ask;
  return [{ ...base, ask: [go, ...(b === 'r' ? [[F.road, 'road:']] : []), ...(c ? c.split('.') : []).map((q) => { const [camp, foe, t] = q.split('='); return [F.again(bossName(foe), +t), 'again:' + camp]; }), ...rest] }];
}
const TALKS_FIRE = {};
/** Меню у горящего фонаря: кого оставить, кого позвать. На каждый расклад — своя готовая страница. */
export function fireTalks() {
  const out = TALKS_FIRE, F = TEXT.fire, K = ['luna', 'reya', 'aurora']; out['road:'] = [(S) => S.ways()];
  for (const a of 'ws-') for (const b of 'ws-') for (const c of 'ws-') {
    const code = a + b + c, on = [...code].filter((q) => q === 'w').length, off = [...code].filter((q) => q === 's').length; if (!on && !off) continue;
    out['fire:' + code] = [{ who: F.title, text: on ? F.text : F.alone, fire: true, ask: [[F.go, null], ...K.flatMap((k, i) => (code[i] === '-' ? [] : [[(code[i] === 'w' ? F.leave : F.call)(HEROES[k].name), `${code[i] === 'w' ? 'fireOff' : 'fireOn'}:${k}`]])), ...(on > 1 ? [[F.leaveAll, 'fireOff:all']] : []), ...(off > 1 ? [[F.callAll, 'fireOn:all']] : [])] }];
  }
  for (const k of [...K, 'all']) { out['fireOff:' + k] = [(S) => { S.bring(k, false); return S.fire(); }]; out['fireOn:' + k] = [(S) => { S.bring(k, true); return S.fire(); }]; }
  return out;
}

/** За героиней уже кто-то идёт. */
const busy = (S, id) => !!S.T.tail && S.T.tail !== id;
const event = (gift) => (S) => { S.met(); if (typeof gift === 'number') S.coin(gift); else if (gift) S.gift(...gift); }, jizo = (id, ...gift) => ({ [id]: [], [id + 'Give']: (S) => { if (!S.feed()) return 'jizoEmpty'; S.close(id); S.gift(...gift); } });
const fight = (ev) => (S) => S.camp(`${ev}_${S.T.place}`), chest = (id) => (S) => { S.f['got_' + id] = 1; const o = SPOTS[id][4]; S.coin(o.mon); if (o.gift) S.gift(...o.gift); }, dig = (id) => (S) => { S.close(id); const o = SPOTS[id][4]; S.coin(o.mon); S.gift(...o.gift); };
/** Набор для tale.js и story.js: сколько собрать, что считать, что сделать после разговоров. */
export const ROAD = {
  places: {}, need: { ...CHORES.need, cats: 5, convoy: 1, pock: 1, ribbon: 1, pup: 1, soup: 1, vigil: 1, fencer: 1, debt: 1 },
  count: { ...CHORES.count, cats: (T, sum) => sum([0, 1, 2, 3, 4].map((i) => 'cat' + i)) },
  auto(S) { if (S.q('pock') === 0 && S.campOf('pockCamp') === 2) S.to('pock', 1); if (S.q('cats') === 0 && S.full('cats')) S.to('cats', 1); CHORES.auto(S); },
  deeds: {
    ...CHORES.deeds, ...Object.fromEntries(['pockCamp', 'tollCamp', 'wolfCamp', 'millCamp', 'leafCamp'].map((id) => ['loot_' + id, chest(id)])), digPlain: dig('digPlain'), digHarbor: dig('digHarbor'),
    ...jizo('jizoVillage', 'haste', 'heart'), ...jizo('jizoSwamp', 'leech', 'heart'), ...jizo('jizoTemple', 'spirit', 'heart'), ...jizo('jizoSnow', 'stone', 'heart'), ...jizo('jizoCross', 'crit', 'heart'), ...jizo('jizoSalt', 'haste', 'heart'),
    itamiGo: (S) => S.camp('duelHollow'), sanzoGo: (S) => S.camp('duelTown'), oikuGo: (S) => S.camp('duelSwords'),
    // «Красная лента»
    sakuA: (S) => S.begin('ribbon'), miyuGo: (S) => { if (busy(S, 'miyu')) return 'tailBusy'; S.begin('ribbon'); S.to('ribbon', 1); S.tail('miyu'); S.close('miyuLost', true); S.camp('snatch'); }, miyuHome0: (S) => { S.tail(''); S.end('ribbon', []); S.coin(12); S.gift('heart', 'blade'); },
    // «Обоз Тобэя»
    tobeiGo: (S) => { S.begin('convoy'); S.to('convoy', 1); S.close('tobeiCart', true); S.cart(); }, tobeiEnd: (S) => { S.end('convoy', []); S.coin(4 + 4 * S.f.bags); if (S.f.bags >= 5) S.gift('blade', 'heart'); return S.f.bags >= 5 ? 'tobeiAll' : 'tobeiFew'; }, tobeiAll: [], tobeiFew: [],
    // «Стан Рябого»
    orenPock: (S) => { S.end('pock', []); S.coin(25); S.gift('blade', 'crit'); },
    // «Лохматый»
    sigridAsk: (S) => S.begin('pup'), pupFed: (S) => { if (busy(S, 'pup')) return 'tailBusy'; if (!S.feed()) return 'pupEmpty'; S.begin('pup'); S.to('pup', 1); S.tail('pup'); S.close('pupLost', true); }, pupHome: (S) => { S.tail(''); S.end('pup', []); S.coin(10); S.gift('wind', 'heart'); },
    // «Пять котов»
    jinbeiCats: (S) => { S.end('cats', []); S.coin(18); S.gift('echo', 'crit'); },
    // «Горячий суп»
    namiGo: (S) => { S.to('soup', 1); S.race(); }, soupDone: (S) => { S.end('soup', []); S.coin(16); S.gift('haste', 'heart'); },
    // «Третий стук»
    doorStay: (S) => { S.begin('vigil'); S.note('knock0'); S.camp('knock0'); }, doorOpen: (S) => { S.end('vigil', []); S.coin(20); S.gift('spirit', 'heart'); },
    // «Бессонный мастер»
    genbaGo: (S) => { S.begin('fencer'); S.move(-27, 5); S.camp('genba'); }, genbaWon: (S) => { S.end('fencer', []); S.coin(15); S.gift('fury', 'blade'); },
    // «Долг»
    debtTake: (S) => { S.f.debt = 'take'; S.to('debt', 1); }, debtPay: (S) => { if (!S.pay(30)) return 'debtNo'; S.f.debt = 'pay'; S.to('debt', 1); }, debtLie: (S) => { S.f.debt = 'lie'; S.to('debt', 1); },
    debt_take: (S) => { S.end('debt', []); S.coin(20); }, debt_pay: (S) => { S.end('debt', []); S.coin(10); S.gift('hunter', 'heart'); }, debt_lie: (S) => { S.end('debt', []); S.gift('calm', 'heart'); },
    // случайные встречи
    biwaDawn: event(['spirit', 'heart']), biwaHome: event(['leech', 'heart']), biwaHush: event(['calm', 'heart']),
    cowHalf: event(6), cowOne: event(9), cowAsk: event(12), foxFree: event(['echo', 'crit']),
    deserterHide: fight('deserter'), ev_deserterWon: event(['stone', 'heart']), deserterBack: event(10), deserterPay: (S) => { if (!S.pay(5)) return 'evPoor'; S.met(); S.gift('leech', 'heart'); },
    peddlerBuy: (S) => { if (!S.pay(25)) return 'evPoor'; S.met(); S.gift('spark', 'mirror', 'heart'); },
    matchBuy: (S) => { if (!S.pay(5)) return 'evPoor'; S.met(); S.give('oil'); }, matchFeed: (S) => { if (!S.feed()) return 'evHungry'; S.met(); S.give('oil'); S.coin(1); },
    riddlerYes: event(['crit', 'heart']), pilgrimsGo: fight('pilgrims'), pilgrimsSee: fight('pilgrims'), ev_pilgrimsWon: event(18), parcelOpen: event(11), parcelTake: event(['spirit', 'heart']),
    woundedFeed: (S) => { if (!S.feed()) return 'evHungry'; S.met(); S.gift('thorn', 'stone', 'heart'); }, woundedBind: event(8), tollPay: (S) => { if (!S.pay(5)) return 'evPoor'; S.met(); }, tollFight: fight('toll'), ev_tollWon: event(20), tollWhere: event(5), painterYes: event(['fury', 'crit']),
    umbrellaOpen: event(['wind', 'haste', 'heart']), umbrellaLeave: event(7), noshadeGive: event(['echo', 'stone', 'heart']), noshadeWalk: event(9),
    dreamsBuy: (S) => { if (!S.pay(8)) return 'evPoor'; S.met(); S.gift('calm', 'spirit', 'heart'); }, dreamsSell: event(16), loneshadeBow: event(['stone', 'crit', 'heart']), loneshadeStep: event(3), waiterSit: event(['spirit', 'leech', 'heart']), waiterNo: event(6),
  },
};
