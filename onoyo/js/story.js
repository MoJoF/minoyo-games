// Ход истории: места и переходы, жители и находки, лагеря врагов, напарница, задания, сохранение. Всё состояние — w.tale, обычный объект.
import { angDiff, clamp, lerpAng, rand } from './math.js';
import { STEP, RICE, addHero, alive, dirTo, dist, isPlayer, newWorld, phase, revive, set, steer, zone } from './sim.js';
import { HEROES } from './heroes.js';
import { roomOf } from './level.js';
import { EXTRA, PLACES, placeRoom } from './places.js';
import { HURRY, rollTime } from './credits.js';
import { CALLS, QUESTS, ITEMS, TALKS, PAGES, ACTS, STUBS, called, talkAt, wordOf } from './tale.js';
import { SOME, WELL, clearSpar, startSpar, stepSpar } from './spar.js';
import { FOES, spawnFoe } from './foes.js';
import { BOONS, giveBoon, has } from './boons.js';
import { botInput } from './bot.js';
import { TEXT } from './text.js';
import { homeAt, through } from './homes.js';
import { block, clearWay, freeAt, freeTurn, wayTo } from './way.js';
import { ROAD, driver, roadOf, stepRoad, tailStep } from './road.js';
import { pullRod, wordFor } from './chores.js';
import { LOST, WHITE } from './misoka.js';
import { clearSnow, snowBot, startSnow, stepSnow } from './snowball.js';
import { isFest } from './fest.js';
import { busy, clearFest, startFest, stepFest } from './festplay.js';
import { DUSKS, askDusk, followers, lapse } from './dusk.js';

const OUT = 0.55, TRIP = 1.15, SIGHT = 8.5, LEASH = 26, WISE = 36;   // WISE — после скольких заданий враги больше не крепнут; переход: когда сменить место и сколько он длится; когда враг замечает и когда отстаёт
const WAY = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const blank = () => ({ v: 1, place: 'estate', spot: null, lit: {}, q: {}, f: {}, items: {}, pages: [], got: {}, camps: {}, heard: {}, boons: [], party: ['yaomi'], stay: [], mem: [], seen: {}, trod: {}, poi: {}, tail: '', pin: '', dice: 0, lives: 5, rice: 3, best: {}, time: 0, kills: 0 });
/** События истории: by −1 — их видят все, и гостям комнаты их пересказывает хозяин. */
const emit = (w, type, data) => w.events.push({ type, ...data, by: -1 });

/**
 * Новая история или продолжение: saved — то, что вернул saveOf.
 * Историю ведёт Яоми на месте lead; mates — кто играет рядом: [, 'reya'] — на месте 1 Рэя. lives — сколько жизней в начале.
 */
export function newStory(seed, saved = null, { lead = 0, mates = [], lives = 5, couch = false } = {}) {
  const w = newWorld(seed, [], 'story'); w.tale = saved ? { ...blank(), ...JSON.parse(JSON.stringify(saved)) } : { ...blank(), lives }; w.crumbs = []; w.folk = []; w.live = {}; w.later = []; w.arena = null; w.trip = null; w.lead = lead; w.couch = couch; w.quiet = 1; w.cart = w.race = w.hens = w.rod = w.still = w.rush = w.sit = null; clearFest(w); w.read = {}; w.tale.dice ||= (seed >>> 0) % 1e6 + 1;   // жребий случайных встреч: один на всю историю
  for (const id in CALLS) if (w.tale.q[id] === 0 && !called(w.tale, id)) { delete w.tale.q[id]; if (w.tale.pin === id) w.tale.pin = ''; }   // старое сохранение, где звали раньше времени: позовут снова, когда придёт пора
  hero(w, lead, 'yaomi'); mates.forEach((k, i) => { if (k && i !== lead) hero(w, i, k); }); company(w); w.kills = w.tale.kills; enter(w, w.tale.place, null);
  if (!saved) say(w, 'wake'); meetMates(w); return w;
}
/** Второй игрок — попутчица без имени: сюжет узнаёт о ней один раз. */
function meetMates(w) { if (humans(w).length > 1 && !w.tale.heard.mate) w.later.push({ id: 'mate', t: 1.5 }); }
/** Игрок сел на место i посреди пути. */
export function joinStory(w, i, kind) {
  if (leadOf(w).kind !== 'yaomi' && pals(w).some((p) => p.kind === 'yaomi')) swap(w, 'yaomi'); w.ents = w.ents.filter((p) => !p.friend || (p.player !== i && p.kind !== kind));   // подруга уступает место; если есть другое, вернётся
  const l = leadOf(w), e = hero(w, i, MATES.includes(kind) ? kind : MATES[0]); e.x = e.px = l.x - Math.sin(l.f) * 1.4; e.z = e.pz = l.z - Math.cos(l.f) * 1.4; e.f = e.pf = l.f; e.inn = true; company(w); meetMates(w); return e;
}
export const MATES = ['reya', 'aurora'];   // кем играют попутчицы: Луну и саму Яоми ведёт сюжет
/** Подруги из сюжета идут рядом сами: все, для кого есть место и за кого никто не играет. Кого попросили остаться (T.stay), те ждут у зажжённых фонарей. at — где стоит та, что пришла только что. */
function company(w, at = null) {
  const T = w.tale, came = [];
  for (const kind of T.party) {
    if (kind === 'yaomi' || T.stay.includes(kind) || w.ents.some((e) => isPlayer(e) && e.kind === kind)) continue; const i = [0, 1, 2, 3].find((n) => !w.ents.some((e) => e.player === n)); if (i === undefined) break;
    const l = leadOf(w), n = pals(w).length, a = l.f + [1.6, -1.6, Math.PI][n % 3], e = hero(w, i, kind); e.friend = true; e.x = e.px = at ? at.x : l.x + Math.sin(a) * 1.3; e.z = e.pz = at ? at.z : l.z + Math.cos(a) * 1.3; e.f = e.pf = at ? at.f : l.f; came.push(kind);
  }
  return came;
}
/** Попросить подругу остаться у огня или позвать с собой: меню у фонаря и страница «Отряд» в паузе. Посреди боя не меняем. */
export function bring(w, kind, on) {
  const T = w.tale; if (w.ghost || !T.party.includes(kind) || kind === 'yaomi' || awake(w, 16)) return false; if (on === !T.stay.includes(kind)) return true;
  if (on) { tale(w).call(kind); people(w, tale(w)); return true; } T.stay.push(kind); if (leadOf(w).kind === kind) swap(w, 'yaomi'); const e = w.ents.find((q) => q.friend && q.kind === kind); w.ents = w.ents.filter((q) => q !== e); people(w, tale(w), e); return true;
}
export const saveOf = (w) => JSON.stringify(w.tale);
/** Сохранение годится, если место в нём настоящее, а всё остальное того же вида, что и в новой истории: код для переноса могли испортить по дороге. */
const alike = (a, b) => a === null || b === null || (typeof a === typeof b && Array.isArray(a) === Array.isArray(b));
export function readSave(text) { try { const t = JSON.parse(text), B = blank(); return t && t.v === 1 && typeof t.place === 'string' && Object.hasOwn(PLACES, t.place) && t.party?.length && Object.keys(B).every((k) => !(k in t) || alike(B[k], t[k])) ? t : null; } catch { return null; } }
/** Горящие фонари той же земли, кроме здешнего; боссы, которых здесь уже победили. */
const shining = (T) => Object.keys(PLACES).filter((id) => id !== T.place && T.lit[id] && PLACES[id].area === PLACES[T.place].area), beaten = (T) => Object.entries(PLACES[T.place].camps || {}).filter(([c, C]) => C.arena && T.camps[c] === 2).map(([c]) => c);
const MATES3 = ['luna', 'reya', 'aurora'], where = (w, k) => (w.ents.some((e) => e.kind === k && (e.friend || e.player === w.lead)) ? 'w' : w.ents.some((e) => isPlayer(e) && e.kind === k) || !w.tale.stay.includes(k) || !w.tale.party.includes(k) ? '-' : 's');
const fits = (e, id) => BOONS[id] && (!BOONS[id].hero || BOONS[id].hero === e.kind) && has(e, id) < BOONS[id].max;
function hero(w, i, kind) { const e = addHero(w, i, kind); e.friend = false; e.pips = true; e.maxHp = w.tale.lives; e.rice = w.tale.rice; for (const id of w.tale.boons) if (fits(e, id)) giveBoon(e, id); e.hp = e.maxHp; return e; }
export const leadOf = (w) => w.ents.find((e) => e.player === w.lead);
/** У кого в руках свеча или уголь. */
export const bearer = (w) => w.ents.find((e) => isPlayer(e) && !e.friend && e.player === w.bearer && e.hp > 0) || leadOf(w);
export const pal = (w) => w.ents.find((e) => e.friend);
/** Все, кто идёт рядом сами. */
export const pals = (w) => w.ents.filter((e) => e.friend);
/** Героини, которыми кто-то играет. */
const humans = (w) => w.ents.filter((e) => isPlayer(e) && !e.friend);

// ---------------------------------------------------------------- состояние для разговоров и мест
const NEED = { gate: 3, diary: 6, steel: 3, bells: 3, bolts: 3, straw: 3, flowers: 3, fox: 4, knots: 6, nets: 3, crew: 3, embers: 3, masks: 3, whose: 3, script: 4, city: 3, cure: 3 }, helpers = new WeakMap(); for (const X of EXTRA) Object.assign(NEED, X.need);
const packs = () => [...EXTRA, ROAD, DUSKS], need = (id) => NEED[id] || ROAD.need[id];   // дороги грузятся вместе с этим файлом, поэтому спрашиваем их уже в игре
/** Обёртка над состоянием: ею пользуются tale.js и places.js. */
export function tale(w) {
  let S = helpers.get(w); if (S && S.T === w.tale) return S;
  const T = w.tale, sum = (l) => l.reduce((n, k) => n + (T.f[k] ? 1 : 0), 0);
  S = {
    T, f: T.f, q: (id) => T.q[id], has: (id) => (T.items[id] || 0) > 0, lit: (id) => !!T.lit[id], heard: (id) => !!T.heard[id], party: (k) => T.party.includes(k), near: (k) => w.ents.some((e) => isPlayer(e) && e.kind === k), plays: (k) => humans(w).some((e) => e.kind === k), campOf: (id) => T.camps[id] || 0,
    by(id, fresh, steps, done) { const q = T.q[id]; return q === undefined ? fresh : q === -1 ? done : steps[Math.min(q, steps.length - 1)]; },
    give(id, n = 1) { T.items[id] = (T.items[id] || 0) + n; if (id === 'oil') T.f.hadOil = 1; emit(w, 'item', { id, n }); },
    take(id, n = 1) { T.items[id] = Math.max(0, (T.items[id] || 0) - n); },
    begin(id) { if (T.q[id] === undefined) S.to(id, 0); },
    /** Новое задание сразу становится тем, за которым следят. Взяла несколько разом — следим за первым, но главное важнее. Приглашение в дополнение (CALLS) приходит само, поэтому считается взятым после первого разговора. */
    to(id, n) { const was = T.q[id]; if (was === -1 || was === n) return; T.q[id] = n; if (CALLS[id] ? !was && n : was === undefined && !(w.took?.t === w.time && T.pin === w.took.id && !(QUESTS[id].main && !QUESTS[T.pin].main))) { w.took = { id, t: w.time, was: T.pin }; T.pin = id; } emit(w, 'quest', { id, what: was === undefined ? 'new' : 'step' }); },
    end(id, boons = []) { if (T.q[id] === -1) return; T.q[id] = -1; if (T.pin === id) T.pin = w.took?.id === id && w.took.t === w.time && T.q[w.took.was] >= 0 ? w.took.was : ''; T.mem.push(id); emit(w, 'quest', { id, what: 'done', boons }); for (const b of boons) S.boon(b); },
    /** Пора ли звать в дополнение: главный путь дошёл до нужного места. */
    due: (id) => called(T, id),
    /** Ночная просьба ушла вместе с ночью: взять её уже нельзя, а начатую — не закончить. */
    drop(id, gone) { if (T.q[id] >= 0) S.note('nightGone', QUESTS[id].name); T.q[id] = gone; if (T.pin === id) T.pin = ''; if (T.tail === id) T.tail = ''; if (w.rush?.id === id) w.rush = null; if (T.camps[id] === 1) { T.camps[id] = 0; if (w.live[id]) { delete w.live[id]; w.ents = w.ents.filter((e) => e.camp !== id); } } },
    /** Большой фонарь — уже без вопроса. */
    light() { kindle(w, S, PLACES[T.place], leadOf(w), true); },
    boon(id) { T.boons.push(id); emit(w, 'gift', { id }); for (const e of w.ents) if (isPlayer(e) && fits(e, id)) giveBoon(e, id); },
    /** Собрано всё, что просило задание. */
    full: (id) => S.count(id) >= need(id),
    /** Плыть или ехать в другое место: at — где там окажемся. Отправимся, как только кончится разговор. */
    sail(to, at, dir = 'w') { w.sail = { to, at, dir, from: T.place }; },
    count: (id) => packs().find((X) => X.count[id])?.count[id](T, sum) ?? ({ city: sum(['pw_bird', 'pw_air', 'pw_call']), cure: T.items.herb || 0, gate: sum(['clueBar', 'clueTrack', 'clueNote']), diary: T.pages.filter((p) => !ACTS.includes(p) && !STUBS.includes(p)).length, script: T.pages.filter((p) => ACTS.includes(p)).length, knots: sum([0, 1, 2, 3, 4, 5].map((i) => 'post' + i)), nets: sum(['net_goro', 'net_tsune', 'net_ole']), crew: sum(['up_bosun', 'up_cook', 'up_cabin']), embers: sum(['hearth0', 'hearth1', 'hearth2']), masks: T.items.mask || 0, whose: sum(['home_kadzu', 'home_yuki', 'home_torvin']), steel: T.items.iron || 0, bells: sum(['bell0', 'bell1', 'bell2']), bolts: T.items.bolt || 0, straw: ['straw1', 'straw2', 'straw3'].filter((c) => T.camps[c] === 2).length, flowers: ['poppy', 'lotus', 'iris'].filter((c) => T.items[c]).length, fox: sum(['well_haru', 'well_natsu', 'well_aki', 'well_fuyu']) }[id] || 0),
    camp(id) { T.camps[id] = 1; spawnCamp(w, id); },
    /** Засада: отряд выскакивает вокруг точки и уже не спит. */
    ambush(id, x, z) { spawnCamp(w, id, [x, z]); for (const e of w.ents) if (e.camp === id && alive(e)) { e.sleep = false; e.wait = 0.9; } },
    join(kind) { if (T.party.includes(kind)) return; T.party.push(kind); S.call(kind); },
    call(kind) { T.stay = T.stay.filter((k) => k !== kind); if (company(w, w.folk.find((o) => o.kind === kind)).includes(kind)) emit(w, 'join', { kind }); },
    /** Меню у огня: имя разговора собрано из того, кто где (w — идёт рядом, s — ждёт, - — ещё не встретили или за неё играет другой), есть ли другие огни и с кем можно сразиться снова. Меню незачем — null. */
    fire() { const code = MATES3.map((k) => where(w, k)).join(''), road = shining(T).length ? 'r' : '', foes = beaten(T).map((c) => [c, PLACES[T.place].camps[c].foes[0], T.best?.[c] || 0].join('=')).join('.'); return code === '---' && !road && !foes ? null : 'fire:' + code + (road || foes ? ':' + road : '') + (foes ? ':' + foes : ''); },
    /** Другие горящие фонари этой земли, и дорога к одному из них. */
    ways() { return shining(T).length ? `ways:${shining(T).join('.')}:0` : S.fire(); },
    road(to) { if (!shining(T).includes(to)) return; const [x, z] = PLACES[to].lantern; w.sail = { to, at: [x, z + 3.2], dir: 'n', still: true }; },
    /** Ещё раз сразиться с тем, кого здесь уже победили: на сюжет это не влияет, остаётся только лучшее время. */
    again(camp) { if (!beaten(T).includes(camp)) return; const C = PLACES[T.place].camps[camp]; w.sail = { to: T.place, at: [C.arena[0], C.line + 1.6], dir: 'n', still: true, again: camp }; },
    /** Разминка с Гэном. */
    spar(fast) { const o = w.folk.find((q) => q.who === 'gen'); if (!o || w.spar) return; T.f.sparOn = 1; startSpar(w, o, fast); people(w, S); },
    /** Оставить у огня или позвать: одну или 'all' — всех. */
    bring(kind, on) { for (const k of kind === 'all' ? MATES3 : [kind]) if (where(w, k) === (on ? 's' : 'w') && !bring(w, k, on)) { emit(w, 'note', { text: TEXT.toast.busy }); break; } },
    rest(x, z) { T.spot = { place: T.place, x, z }; },
    /** Чем кончился поединок с боссом: он побеждён насмерть или ушёл сам. */
    fell(dead) { const e = w.ents.find((o) => o.kneel); if (e) { T.camps[e.camp] = 2; delete w.live[e.camp]; if (dead) { e.yields = e.kneel = false; e.hp = 0; set(e, 'dead'); emit(w, 'die', { x: e.x, z: e.z }); } else w.ents = w.ents.filter((o) => o !== e); } },
    say(id) { if (!w.later.some((q) => q.id === id)) w.later.push({ id, t: 0.5 }); },
    /** Свежие следы на снегу: видно, куда ушёл тот, кого уже нет. Точки — как в P.tracks. */
    trail(kind, ...pts) { emit(w, 'trail', { kind, pts }); },
    /** Накормили досыта: жизни и рис у всех полные. */
    heal() { for (const e of w.ents) if (isPlayer(e) && alive(e)) { e.hp = e.maxHp; e.rice = RICE; } emit(w, 'rice', { x: leadOf(w).x, z: leadOf(w).z }); },
    /** Начать игру праздника: домик, барабан, кольца, рыбку или салют. */
    play(kind, ...args) { startFest(w, S, kind, ...args); },
    /** Начать игру у колокола: счёт ударов ведёт bellStep в misoka.js. */
    snow() { startSnow(w); },
    toll() { w.toll = { n: 0, miss: 0, sent: 0, t: 1.4 }; },
    /** Последняя страница: взошло солнце или осталась ночь. */
    shine() { emit(w, 'shine', { final: T.f.final }); }, syncPages() {},
  };
  roadOf(w, S); helpers.set(w, S); return S;
}
/** Чем занято задание сейчас. Страницы отца: когда уже ясно, что ворота открыл он, вместо «найди» — «узнай зачем». */
export function taskOf(S, id) { const q = S.q(id), Q = QUESTS[id]; return q === undefined || q < 0 ? '' : (Q.why && q === 0 && S.q('gate') === -1 ? Q.why : Q.steps[q]).replace('{n}', Math.min(S.count(id), need(id) || 99)); }
/** Главное задание, которое сейчас открыто: в краях дополнения — его, дома — свой путь. */
export const mainOf = (S) => { const open = Object.keys(QUESTS).filter((id) => QUESTS[id].main && S.q(id) >= 0), here = PLACES[S.T.place].area; return open.find((id) => QUESTS[id].saga === here) || open.find((id) => !QUESTS[id].saga) || open[0] || null; };
/** Задания, которые двигаются сами, когда всё нужное уже сделано, — в каком бы порядке игрок ни пришёл. */
function settle(w, S) {
  const { T } = S, on = (id, step) => T.q[id] === step;
  if (on('lamp', 2) && S.campOf('oil') === 2) S.to('lamp', 3); if (on('lamp', 3) && T.lit.village) S.to('lamp', 4);
  if (on('bolts', 1) && S.count('bolts') >= 3) S.to('bolts', 2); if (on('bolts', 4) && T.lit.garden) S.to('bolts', 5);
  if (on('broom', 0) && S.has('paper')) S.to('broom', 1);
  if (T.f.part1) S.begin('chains'); if (on('name', 0) && S.campOf('ship') === 2) S.to('name', 1); if (on('curtain', 3) && T.lit.theatre) S.to('curtain', 4);
  if (T.f.part2) S.begin('gates'); if (on('city', 1) && S.count('city') >= NEED.city) S.to('city', 2); if (T.q.dawn >= 0 && T.q.dawn < 2 && T.lit.rooms) S.to('dawn', 2);
  for (const X of packs()) X.auto(S);
  for (const id of ['gate', 'diary', 'steel', 'straw', 'flowers', 'knots', 'nets', 'crew', 'embers', 'masks', 'whose', 'script', 'cure']) if (on(id, 0) && S.count(id) >= NEED[id] && (id !== 'knots' || T.f.una)) S.to(id, 1);
}

// ---------------------------------------------------------------- место
/** Войти в место: from — откуда пришли, at — точное место (туман, фонарь). */
function enter(w, id, from, at = null) {
  const T = w.tale, P = PLACES[id], S = tale(w), [hx, hz] = P.half; T.place = id; w.room = { place: id, theme: id, s: 0, boss: false, lit: !!T.lit[id], ...(P.skin ? { skin: P.skin } : {}), ...(WHITE[id] && T.f.misoka ? { white: true } : {}), ...(P.grow ? { grow: P.grow(S) } : {}) };
  const heroes = w.ents.filter(isPlayer), door = from && P.exits.find((e) => e.to === from), out = door && WAY[door.side]; w.ents = heroes; w.shots = []; w.zones = []; w.arena = null; w.live = {}; w.quiet = 1; w.ember = -1; w.rung = 0; w.beat = null; w.hush = {}; w.kite = 0; w.cart = w.race = w.toll = w.hens = w.rod = w.still = w.rush = w.sit = null; w.read = {}; clearSnow(w); clearSpar(w); clearFest(w); T.f.snowOn = T.f.sparOn = T.f.hushOn = 0; w.again = w.trip?.again ? { id: w.trip.again, t: 0 } : null; w.tollT = undefined; for (const h of heroes) h.heat = 0;
  let x, z, f = Math.PI; if (door) { x = out[0] ? out[0] * (hx + 1.6) : door.at; z = out[1] ? out[1] * (hz + 1.6) : door.at; f = Math.atan2(-out[0], -out[1]); } else [x, z] = at || (T.spot?.place === id ? [T.spot.x, T.spot.z] : P.start || [P.lantern[0], P.lantern[1] + 3.4]);
  if (!at && !from && !T.seen.estate) f = -Math.PI / 2;
  const first = leadOf(w); let n1 = 0; heroes.forEach((h) => { const i = h === first ? 0 : ++n1, s = i ? 1.3 : 0, k = i === 2 ? -1 : i === 3 ? 0 : 1; h.hint = null; h.inn = !!door; h.x = h.px = x + Math.cos(f) * s * k - Math.sin(f) * s * (i === 3 ? 1.8 : 1); h.z = h.pz = z - Math.sin(f) * s * k - Math.cos(f) * s * (i === 3 ? 1.8 : 1); h.f = h.pf = f; if (has(h, 'calm')) h.ult = Math.max(h.ult, 40); if (!alive(h)) revive(h, 0.4); });
  w.crumbs = [[x, z]]; if (T.seen[id] === undefined) { T.seen[id] = 1; emit(w, 'place', { id, first: true }); } else emit(w, 'place', { id });
  if (w.room.white && !S.heard('whiteHome')) S.say('whiteHome'); if (P.enter) P.enter(S);
  const n = w.events.length; for (const c in P.camps || {}) { const C = P.camps[c]; if (C.duel && T.camps[c] === 1) T.camps[c] = 0; if (T.camps[c] === 2 && C.once) continue; if (T.camps[c] === 1 || (C.when ? C.when(S) && !T.lit[id] : !T.lit[id] || C.once)) spawnCamp(w, c); }
  if (w.again) spawnCamp(w, w.again.id); w.events = w.events.filter((e, i) => i < n || e.type !== 'spawn');   // те, кто уже здесь, не появляются из-под земли
  people(w, S); emit(w, 'save', {});
}
/** at — вокруг какой точки, если не на своём месте. */
function spawnCamp(w, id, at = null) {
  const T = w.tale, P = PLACES[T.place], C = at ? { ...P.camps[id], x: at[0], z: at[1] } : P.camps?.[id], wide = at ? 4.4 : 1.5; if (!C || w.live[id]) return;
  const k = (C.k || 1) * (1 + 0.05 * Math.min(T.mem.length, WISE)) * (1 + 0.4 * (humans(w).length - 1) + 0.2 * Math.max(0, pals(w).length - 1)), room = roomOf(w.room); w.live[id] = true;
  C.foes.forEach((kind, i) => {
    let x = C.x, z = C.z; if (C.foes.length > 1) for (let t = 0; t < 14; t++) { const a = i / C.foes.length * 6.283 + rand(w) * 0.9, r = wide + rand(w) * 1.6; x = C.x + Math.sin(a) * r; z = C.z + Math.cos(a) * r; if (!room.wet(x, z) && !room.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.6) && !room.boxes.some((c) => Math.abs(c.x - x) < c.hx + 0.6 && Math.abs(c.z - z) < c.hz + 0.6)) break; }
    const e = spawnFoe(w, kind, k, false, [x, z]); e.home = [x, z]; e.look = rand(w) * 6.28; e.camp = id; e.sleep = !C.duel; if (C.mask) { e.mask = C.mask; e.look = e.f = e.pf = rand(w) - 0.5; } if (C.duel || C.arena) e.yields = true; if (C.duel) { e.wait = 1.2; e.duel = true; }
  });
}
/** Все, кто бывает в месте: жители и подруги, которые ждут у зажжённого фонаря. */
const crowds = new Map(), way = (...ids) => (S) => ids.find((id) => !S.heard(id)) || ids.at(-1);
/** Те, кого ведут домой: они есть в каждом месте, пока идут следом. */
const TAILS = [{ id: 'miyu', look: 'miyu', x: 0, z: 0, tail: true, when: (S) => S.T.tail === 'miyu', talk: way('miyuWay0', 'miyuWay1', 'miyuWay2') }, { id: 'pup', look: 'pup', critter: true, x: 0, z: 0, tail: true, when: (S) => S.T.tail === 'pup', talk: way('pupWay') }, { id: 'stray', look: 'shade', critter: true, x: 0, z: 0, tail: true, when: (S) => S.T.tail === 'stray', talk: way('strayWay0', 'strayWay1') }, ...followers];
function crowd(id) {
  if (crowds.has(id)) return crowds.get(id); const P = PLACES[id], R = placeRoom(id, 1), [X, Z] = P.lantern, spots = [];
  for (let i = 0; i < 16 && spots.length < 3; i++) { const a = 2.5 + i * 0.7, x = X + Math.sin(a) * 2.7, z = Z + Math.cos(a) * 2.7; if (R.land.deep(x, z) < -0.5 && !R.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.6) && !R.boxes.some((c) => Math.abs(c.x - x) < c.hx + 0.6 && Math.abs(c.z - z) < c.hz + 0.6) && spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > 1.7) && Math.abs(x) < P.half[0] - 1 && Math.abs(z) < P.half[1] - 1) spots.push([x, z]); }
  const list = [...P.folk, ...['luna', 'reya', 'aurora'].slice(0, spots.length).map((k, i) => ({ id: 'rest_' + k, name: HEROES[k].name, look: k, x: spots[i][0], z: spots[i][1], f: Math.atan2(X - spots[i][0], Z - spots[i][1]), when: (S) => S.lit(id) && S.party(k) && !S.near(k), talk: (S) => { const t = `rest_${k}_${id}`; return TALKS[t] && !S.heard(t) ? t : 'rest_' + k; } })), ...TAILS.map((F) => ({ ...F, name: TEXT.people[F.id] }))];
  crowds.set(id, list); return list;
}
/** Кто из жителей сейчас здесь. left — подруга, которую только что попросили остаться: к огню она идёт сама. */
function people(w, S, left = null) {
  const G = PLACES[w.tale.place]; if (G.grow && !w.ghost) { const g = G.grow(S), lit = !!w.tale.lit[w.tale.place]; if (g !== w.room.grow || lit !== w.room.lit) { w.room = { ...w.room, grow: g, lit }; w.blockKey = ''; } }   // место растёт: построили новое — комната другая
  if (w.again) { w.folk = []; blockers(w); return; }   // повтор боя с боссом: жители, а среди них и сам босс, если его пощадили, не мешают
  const P = { folk: crowd(w.tale.place) }, keep = w.folk.filter((o) => o.at === w.tale.place && P.folk[o.def] && (!P.folk[o.def].when || P.folk[o.def].when(S)));
  P.folk.forEach((F, def) => {
    if (keep.some((o) => o.def === def) || (F.when && !F.when(S))) return; const was = (F.come || F.tail) && w.folk.find((o) => o.at === w.tale.place && o.who === F.id), l = leadOf(w), [x, z, f] = was ? [was.x, was.z, was.f] : F.tail ? [l.x - Math.sin(l.f) * 1.7, l.z - Math.cos(l.f) * 1.7, l.f] : [F.x, F.z, F.f || 0];   // коза, Мию и щенок не прыгают на новое место, а идут туда сами
    const walks = left && F.id === 'rest_' + left.kind && Math.hypot(F.x - left.x, F.z - left.z) < 9, a = walks ? { x: left.x, z: left.z, f: left.f } : { x, z, f };
    keep.push({ id: w.nextId++, def, at: w.tale.place, who: F.id, kind: F.look, name: F.name, critter: F.critter, beast: F.beast, back: !!((was && F.come) || walks), folk: true, ...a, px: a.x, pz: a.z, pf: a.f, vx: 0, vz: 0, hp: 1, maxHp: 1, st: 'idle', t: rand(w) * 9, stop: 0, r: F.r || 0.4, leg: 0, job: F.job, ...(F.airy ? { airy: true } : {}) });
  });
  w.folk = keep; blockers(w);
}
const hard = new Map();
/** Сквозь что сейчас нельзя пройти, кроме стен: видимые предметы с полем solid — [[dx, dz, половина ширины, половина глубины], …] — и те, кто спит в постели. */
function blockers(w) {
  const at = w.tale.place, P = PLACES[at]; if (!hard.has(at)) hard.set(at, P.marks.filter((m) => m.solid));
  const M = hard.get(at).filter((m) => seen(w, m)), beds = w.folk.filter((o) => o.job === 'sleep'), key = at + M.map((m) => m.id) + '|' + beds.map((o) => o.id);
  if (key !== w.blockKey) {
    w.blockKey = key; const out = (x, z, rot, [dx, dz, hx, hz]) => { const c = Math.cos(rot), s = Math.sin(rot), q = Math.abs(s) < 0.5; return { x: x + dx * c + dz * s, z: z - dx * s + dz * c, hx: q ? hx : hz, hz: q ? hz : hx, low: true }; };
    w.blocks = [...M.flatMap((m) => m.solid.map((b) => out(m.x, m.z, m.turn4 || 0, b))), ...beds.map((o) => out(o.x, o.z, o.f, [0, 0, 0.55, 1]))];
  }
  block(roomOf(w.room), w.blocks);
}
/** Что скажет житель. Когда всё решилось, у многих есть слово о том, какое вышло утро. */
export function talkOf(w, o) { const S = tale(w), F = crowd(w.tale.place)[o.def], due = wordFor(S, o.who), t = S.f.final && !F.feast && `${S.f.final}_${o.who}`; if (due) return due; return TALKS[t] && !S.heard(t) ? t : F.talk(S); }
/** Ещё убегает — не поговорить. */
const flees = (w, o) => { const F = crowd(w.tale.place)[o.def].flee; return !!F && o.leg < F.length; };

function stepFolk(w, S) {
  const C = crowd(w.tale.place), l = leadOf(w), chat = w.phase === 'story';
  for (const o of w.folk) {
    const F = C[o.def]; if (!F) continue; o.px = o.x; o.pz = o.z; o.pf = o.f; o.t += STEP; let goal = null, v = 0; const d = dist(o, l), near = d < 3.4;
    if (F.tail) [goal, v] = tailStep(w, o, l, follow);
    else if (F.drive && (w.cart || Math.hypot(F.x - o.x, F.z - o.z) > 0.5)) { goal = driver(w) || [F.x, F.z]; v = Math.min(3.6, Math.hypot(goal[0] - o.x, goal[1] - o.z) * 3); }   // возчик: рядом с телегой, а без неё — назад к воротам
    else if (o.back) { goal = [F.x, F.z]; v = 1.9; if (Math.hypot(F.x - o.x, F.z - o.z) < 0.35) o.back = false; }
    else if (F.home && S.f.roku === 1) { if (S.q('ferry') === 1) { goal = F.home; v = 2.6; } else if (Math.hypot(F.home[0] - o.x, F.home[1] - o.z) < 5) S.to('ferry', 1); else if (d > 2.6) { goal = follow(w, o, l); v = Math.min(5, 1.6 + d * 0.7); } }
    else if (F.flee && !chat && o.leg < F.flee.length) { if (d < 6.5) o.go = 1; if (o.go) { goal = F.flee[o.leg]; v = 7.7; if (Math.hypot(goal[0] - o.x, goal[1] - o.z) < 0.5) { o.leg++; o.go = 0; } } }   // воровка: подпустит и дальше
    else if (F.shy && !chat && S.q('goat') === 0) { if (Math.hypot(F.shy[0] - o.x, F.shy[1] - o.z) < 4) { if (!w.ghost) S.to('goat', 1); } else if (d < 14 && d > 2.4 && Math.abs(angDiff(l.f, dirTo(l, o))) > 1.7) { goal = follow(w, o, l); v = Math.min(6.4, 2.6 + d * 0.5); } }   // коза: идёт, пока на неё не смотрят
    else if (F.walk && !near && !chat) { goal = F.walk[o.leg % F.walk.length]; v = F.fast ? 3.2 : 1.2; if (Math.hypot(goal[0] - o.x, goal[1] - o.z) < 0.4) { o.leg++; if (!F.fast) o.rest = 3; } if (o.rest > 0) { o.rest -= STEP; v = 0; } }
    if (goal && Math.hypot(goal[0] - o.x, goal[1] - o.z) < 0.3) v = 0;
    if (goal && v) { const a = Math.atan2(goal[0] - o.x, goal[1] - o.z); o.f = lerpAng(o.f, a, 0.12); steer(o, Math.sin(a) * v, Math.cos(a) * v, 8); } else { steer(o, 0, 0, 10); o.f = lerpAng(o.f, near && F.job !== 'sleep' && !(F.job && F.job !== 'sweep' && !chat) ? dirTo(o, l) : F.f || 0, 0.08); }
    o.x += o.vx * STEP; o.z += o.vz * STEP;
  }
}
/** Куда шагать тому, кто идёт следом (Рокубэй, коза, Мию, щенок): в обход домов и воды. Дороги нет — по следам героини. */
function follow(w, e, l) {
  const to = wayTo(roomOf(w.room), e, l.x, l.z, w.time); if (to) return to; const C = w.crumbs; if (C.length < 3) return [l.x, l.z];
  let best = 0, m = 1e9; for (let i = 0; i < C.length; i++) { const d = Math.hypot(C[i][0] - e.x, C[i][1] - e.z); if (d <= m) { m = d; best = i; } } return C[Math.min(C.length - 1, best + 2)];
}

// ---------------------------------------------------------------- разговор и переход
/** Что сказано, помним навсегда: по этому списку журнал собирает беседы, а место говорит, где это было. Меню у огня в счёт не идёт. */
const hear = (w, id) => { if (/^(note|took):/.test(id)) (w.read ||= {})[id.slice(5)] = 1; if (!/^(fire|fireOn|fireOff|ways|way|again|road|sheets|dusk):/.test(id) && !/^(titles|addons)$/.test(id) && !isFest(id)) w.tale.heard[id] ||= w.tale.place; };
function say(w, id) { w.scene = id; w.line = 0; phase(w, 'story'); hear(w, id); for (const h of w.ents) h.hint = null; flow(w); }
/** Выполняет действия между репликами и останавливается на следующей реплике; если их нет — разговор окончен. */
function flow(w) {
  const S = tale(w), out = (c) => c && (typeof c === 'function' ? !c(S) : c[0] === '!' ? S.near(c.slice(1)) : c[0] === '=' ? !S.plays(c.slice(1)) : !S.near(c));
  for (;;) { const s = talkAt(w.scene)?.[w.line]; if (Array.isArray(s) && out(s[2])) { w.line++; continue; } if (typeof s !== 'function') break; const go = s(tale(w)); if (go) { w.scene = go; w.line = 0; hear(w, go); } else w.line++; }
  if (w.scene && wordOf(w.scene, w.line)) return;
  w.scene = null; w.with = 0; phase(w, 'fight'); settle(w, tale(w)); people(w, tale(w)); emit(w, 'save', {}); if (w.sail) { travel(w, w.sail); w.sail = null; }
}
/** Пока говорят или переходят в другое место, бой стоит. */
export function stepTalk(w, inputs) {
  const S = tale(w), I = w.ghost ? [] : humans(w).map((h) => inputs[h.player] || {}); w.phaseT += STEP; for (const e of w.ents) e.t += STEP; stepFolk(w, S);
  if (w.phase === 'travel') {
    const [dx, dz] = WAY[w.trip.dir], sp = 5.6, heroes = w.ents.filter(isPlayer);
    if (w.ghost && w.phaseT >= OUT && !w.trip.done) return;   // у гостя новое место откроет снимок хозяина
    if (!w.trip.done && w.phaseT >= OUT) { const t = w.trip; t.done = true; enter(w, t.to, t.at ? null : t.from, t.at); w.phase = 'travel'; }
    if (w.trip.still) for (const h of heroes) { if (alive(h) && h.st !== 'idle') set(h, 'idle'); h.vx = h.vz = 0; } else for (const h of heroes) { const a = Math.atan2(dx, dz); if (alive(h) && h.st !== 'move') set(h, 'move'); h.vx = dx * sp; h.vz = dz * sp; h.x += h.vx * STEP; h.z += h.vz * STEP; h.f = lerpAng(h.f, a, 0.2); }
    if (w.phaseT >= TRIP && !w.ghost) { const t = w.trip; w.trip = null; phase(w, 'fight'); if (t.say) { if (w.tale.heard[t.say]) emit(w, 'lost', {}); else say(w, t.say); } }
    return;
  }
  if (w.ghost) return; const l = wordOf(w.scene, w.line), any = (k) => I.some((i) => i[k]); if (!l) { flow(w); return; }
  if (l.ask) { const n = I.map((i) => i.pick).find((v) => v); if (n >= 1 && n <= l.ask.length && w.phaseT > 0.3) { const go = l.ask[n - 1][1]; w.phaseT = 0; if (go) { w.scene = go; w.line = 0; hear(w, go); } else w.line = 1e6; flow(w); } return; }
  if (l.screen === 'roll' && !any('skip')) { if (any('next') && w.phaseT > 0.2) w.phaseT += HURRY; if (w.phaseT >= rollTime(w.tale)) { w.phaseT = 0; w.line++; flow(w); } return; }   // титры идут сами, клавиша их подгоняет
  if (any('skip')) { do { w.line++; flow(w); } while (w.phase === 'story' && !wordOf(w.scene, w.line).ask && !wordOf(w.scene, w.line).screen); w.phaseT = 0; } else if (any('next') && w.phaseT > 0.2) { w.phaseT = 0; w.line++; flow(w); }
}
function travel(w, trip) { w.trip = trip; phase(w, 'travel'); for (const h of w.ents) h.hint = null; emit(w, 'go', {}); }

// ---------------------------------------------------------------- шаг истории
const awake = (w, r = 99, l = leadOf(w)) => w.ents.some((e) => !isPlayer(e) && alive(e) && !e.sleep && !e.kneel && dist(e, l) < r);
/** Ввод на этот шаг: смена героини и напарница, которая ходит сама. */
export function storyInputs(w, inputs) {
  const me = inputs[w.lead] || {}; if (me.swap && pal(w) && !w.ghost) swap(w); const near = pals(w); if (!near.length) return inputs;
  if (!w.ghost) { w.auto = {}; near.forEach((p, n) => { w.auto[p.player] = friendInput(w, p, leadOf(w), n); }); } const I = inputs.slice(); for (const p of near) I[p.player] = (w.auto || {})[p.player]; return I;
}
/** Следующая по кругу, если не сказано, какая. */
const ROUND = ['yaomi', 'luna', 'reya', 'aurora'];
function swap(w, kind) { const a = leadOf(w), at = ROUND.indexOf(a.kind), b = kind ? pals(w).find((p) => p.kind === kind) : [1, 2, 3].map((n) => pals(w).find((p) => p.kind === ROUND[(at + n) % 4])).find((p) => p && alive(p)); if (!b || (!kind && !alive(b)) || ['ult', 'iai', 'leap', 'hook'].includes(a.st)) return; [a.player, b.player] = [b.player, a.player]; a.friend = true; b.friend = false; a.buf = b.buf = null; w.ents.sort((p, q) => (p.player ?? 9) - (q.player ?? 9)); emit(w, 'swap', { x: b.x, z: b.z, kind: b.kind }); }
/** Перенести подругу к героине: на её же след, где точно можно стоять. */
function hop(w, h, l) { const c = [...w.crumbs].reverse().find(([x, z]) => Math.hypot(x - l.x, z - l.z) > 1.6 && Math.hypot(x - l.x, z - l.z) < 6 && freeAt(roomOf(w.room), x, z)) || [l.x, l.z]; h.x = h.px = c[0]; h.z = h.pz = c[1]; h.vx = h.vz = 0; pace.delete(h); }
/** Как идёт подруга: t, x, z — где была полсекунды назад, held — сколько раз подряд почти не сдвинулась, side — обходит вбок до этого времени, go — уже идёт следом. */
const pace = new WeakMap(), gait = (w, h) => { let p = pace.get(h); if (!p || w.time < p.t) pace.set(h, p = { t: w.time, x: h.x, z: h.z, held: 0, side: 0, turn: 1, go: false }); return p; };
/** Шаг в сторону (x, z) в обход стен и воды; null — туда не дойти. Упёрлась в кого-то — обходит вбок, а если и это не помогло, догоняет переносом. */
function walk(w, h, l, x, z, v, run) {
  const R = roomOf(w.room), p = gait(w, h), to = wayTo(R, h, x, z, w.time); if (!to) return null;
  if (w.time - p.t > 0.5) { const held = Math.hypot(h.x - p.x, h.z - p.z) < 0.22 * v && ['idle', 'move'].includes(h.st) && w.time - p.t < 0.8; p.held = held ? p.held + 1 : 0; Object.assign(p, { t: w.time, x: h.x, z: h.z }); if (held) { p.side = w.time + 0.4; p.turn = -p.turn; } if (p.held > 5 && dist(h, l) > 5) { hop(w, h, l); return null; } }
  let a = Math.atan2(to[0] - h.x, to[1] - h.z); if (w.time < p.side) a = freeTurn(R, h, a + p.turn * 1.1, 0.8); return { mx: Math.sin(a) * v, mz: Math.cos(a) * v, run };
}
/** n — которая по счёту: чтобы не толпиться, каждая следующая держится чуть дальше и в стороне, а в чужой дом заходит только первая. */
function friendInput(w, h, l, n = 0) {
  const none = { mx: 0, mz: 0, aim: null, run: false, block: false }, d = dist(h, l); if (!alive(h)) return none; if (w.snow) return snowBot(w, h); if (w.spar) return none; if (d > 24) { hop(w, h, l); return none; }
  const R = roomOf(w.room), duel = w.ents.some((e) => e.duel && alive(e)), p = gait(w, h), foes = duel || d > 15 ? [] : w.ents.filter((e) => !isPlayer(e) && alive(e) && !e.sleep && !e.kneel && dist(e, l) < 13).sort((a, b) => dist(a, h) - dist(b, h));
  for (const f of foes.slice(0, 3)) {   // ближайший, до которого можно дойти: через реку и сквозь стену не бьём
    const plain = clearWay(R, h.x, h.z, f.x, f.z); if (!plain && !wayTo(R, h, f.x, f.z, w.time) && h.kind !== 'luna') continue; const I = { ...none, ...botInput({ ...w, ents: [...w.ents.filter(isPlayer), f, ...foes.filter((e) => e !== f && dist(e, h) >= dist(f, h))] }, h, false), ult: false }; p.go = true;
    const m = Math.hypot(I.mx, I.mz); if (m < 0.05 || I.dodge) return I; const k = ((f.x - h.x) * I.mx + (f.z - h.z) * I.mz) / (m * (dist(f, h) || 1));
    if (k > 0.98) { const s = walk(w, h, l, f.x, f.z, 1, I.run); if (s) return plain && w.time >= p.side ? I : { ...I, ...s, atk: I.atk && plain, skill: I.skill && plain }; return { ...I, mx: 0, mz: 0 }; }   // к врагу — в обход
    const a = freeTurn(R, h, Math.atan2(I.mx, I.mz)); return { ...I, mx: Math.sin(a) * m, mz: Math.cos(a) * m };   // от врага или из опасного круга — туда, где не стена
  }
  const gate = through(R, h, l); if (gate && n && !homeAt(R, h.x, h.z) && !homeAt(R, l.x, l.z)?.H.wide) { p.go = false; return none; }   // героиня в доме: остальные ждут снаружи, в большой входят все
  const gap = 2.7 + n * 1.2, crowded = w.ents.some((o) => o.friend && o !== h && dist(o, h) < 1.3 && dist(o, l) < d); if (!gate && (d < gap || (crowded && d < gap + 1.6))) p.go = false; else if (gate || d > gap + (crowded ? 2 : 0.9)) p.go = true; if (!p.go) return none;   // пошла — идёт, пока не дойдёт; встала — стоит, пока не отойдут
  const v = d > gap + 2.3 ? 1 : clamp((d - gap + 0.7) / 2, 0.45, 1), s = walk(w, h, l, l.x, l.z, gate ? 1 : v, d > gap + 2.3); if (s) return { ...none, ...s };
  if (!wayTo(R, h, l.x, l.z, w.time) && w.crumbs.length && d > gap + 3) { p.lost = (p.lost || 0) + STEP; if (p.lost > 2.5) hop(w, h, l); } else p.lost = 0; return none;   // дороги нет вовсе (героиня перелетела рывком) — догоняет переносом
}

export function stepStory(w, inputs) {
  const T = w.tale, S = tale(w), P = PLACES[T.place], l = leadOf(w), team = pals(w), us = humans(w); if (!l) return; T.time += STEP; T.kills = w.kills; T.rice = l.rice; w.phaseT += STEP;
  const last = w.crumbs[w.crumbs.length - 1]; if (!last || Math.hypot(last[0] - l.x, last[1] - l.z) > 0.6) { w.crumbs.push([l.x, l.z]); if (w.crumbs.length > 70) w.crumbs.shift(); }
  stepFolk(w, S);
  for (const h of w.ents) if (isPlayer(h)) for (const o of w.folk) { const d = dist(h, o); if (d < 0.85 && d > 0.01 && o.who !== 'roku') { h.x = o.x + (h.x - o.x) / d * 0.85; h.z = o.z + (h.z - o.z) / d * 0.85; } }

  // на общем экране далеко друг от друга не разойтись
  if (w.couch) for (const h of us) { const d = dist(h, l); if (h === l || d < 14) continue; if (d > 18) { h.x = h.px = l.x - Math.sin(l.f) * 1.4; h.z = h.pz = l.z - Math.cos(l.f) * 1.4; } else if (dist({ x: h.px, z: h.pz }, l) < d) { h.x = h.px; h.z = h.pz; } }
  gale(w, P, us, team); if (w.ember > 0) w.ember = Math.max(0, w.ember - STEP); else if (w.ember === 0) { w.ember = -1; if (!w.ghost) burnt(w, P, bearer(w)); }
  errands(w, S, P, us.filter(alive)); if (P.heat && !T.lit[T.place]) heat(w, P, us); if (P.rays && !w.ghost) shineOn(w, S, P);
  if (w.ghost && busy(w)) { for (const h of us) h.hint = null; return; }
  if (w.ghost) { for (const h of us) h.hint = !awake(w, 9, h) && w.quiet > 0.7 ? around(w, S, P, h) : nameable(w, S, h); return; }   // у гостя историю ведёт хозяин
  for (const h of us) { const c = Math.floor((h.x + 60) / 6) * 32 + Math.floor((h.z + 60) / 6), t = T.trod[T.place] ||= []; if (!t.includes(c)) t.push(c); }

  // павшую поднимает подруга, если постоит рядом; пала та, за кого играют, — бой продолжает подруга; пали все — назад к последнему огню
  for (const h of us) if (!alive(h)) { const by = w.ents.find((e) => isPlayer(e) && alive(e) && dist(e, h) < 1.7); h.lift = by ? (h.lift || 0) + STEP : 0; if (h.lift > 2) { h.lift = 0; revive(h, 0.4); h.grace = 1.5; emit(w, 'lift', { x: h.x, z: h.z }); } }
  if (!us.some(alive)) {
    const p = team.find(alive); if (p) { if (l.t > 0.8) { [l.player, p.player] = [p.player, l.player]; l.friend = true; p.friend = false; w.ents.sort((a, b) => (a.player ?? 9) - (b.player ?? 9)); } return; }
    if (!w.down) { w.down = 1; emit(w, 'over', {}); } w.down += STEP; if (w.down < 3.2) return;
    w.down = 0; for (const h of w.ents) if (isPlayer(h)) { revive(h, 1); h.risen = false; h.cd = 0; h.rice = RICE; } const home = T.spot || { place: T.place }; enter(w, home.place, null); emit(w, 'back', {}); return;
  }
  if (stepFest(w, S, us.filter(alive), inputs, emit)) { for (const q of w.later) q.t -= STEP; const due = w.later.find((q) => q.t <= 0); if (due) { w.later = w.later.filter((q) => q !== due); say(w, due.id); } return; }   // идёт игра праздника: всё остальное ждёт
  const calm = !awake(w); w.quiet = us.some((h) => awake(w, 12, h)) ? 0 : w.quiet + STEP;
  if (calm) for (const h of w.ents) if (isPlayer(h)) { if (!alive(h)) { if (h.t > 3) revive(h, 0.2); } else if (h.friend && (h.ease = (h.ease || 0) + STEP / 6) >= 1) { h.ease = 0; h.hp = Math.min(h.maxHp, h.hp + 1); } }

  if (P.threads && !T.lit[T.place] && !w.arena) threads(w, P, us); if (P.floors && !T.lit[T.place] && !w.arena) floors(w, us, inputs);
  camps(w, S, P, us.filter(alive)); if (w.phase !== 'fight') return; if (w.snow) { const won = stepSnow(w); if (won !== null) { S.f.snowOn = 0; S.say(!won ? 'snowLost' : S.f.snowWins ? 'snowMore' : 'snowWon'); } } stepRoad(w, S, P, us.filter(alive)); if (P.step) P.step(S, w, us.filter(alive), { zone, emit, STEP });
  for (const q of w.later) q.t -= STEP; const due = w.later.find((q) => q.t <= 0); if (due && calm) { w.later = w.later.filter((q) => q !== due); say(w, due.id); return; }
  if (w.spar) { const good = stepSpar(w, l); if (good !== null) { T.f.sparOn = 0; if (good !== 'left') S.say(good >= WELL ? (S.f.sparWell ? 'sparWell' : 'sparFirst') : good >= SOME ? 'sparSome' : 'sparLow'); } }
  settle(w, S); company(w); people(w, S);

  // выходы: у края места дорога уходит дальше
  const [hx, hz] = P.half; for (const h of us) if (h.inn && Math.abs(h.x) < hx - 1.8 && Math.abs(h.z) < hz - 1.8) h.inn = false;   // только что вошла: назад уведёт, если отойти от края и вернуться
  if (!w.arena) for (const l of us) for (const E of P.exits) {
    if (!alive(l) || l.inn) continue; const [dx, dz] = WAY[E.side], over = dx ? dx * l.x - hx : dz * l.z - hz, side = Math.abs((dx ? l.z : l.x) - E.at); if (over < -0.95 || side > E.w + 0.6) continue;
    const no = E.lock && E.lock(S); if (no) { l.x -= dx * 1.6; l.z -= dz * 1.6; say(w, no); return; }
    if (us.some((h) => alive(h) && awake(w, 7, h))) { if (!(w.warn > w.time)) { w.warn = w.time + 3; emit(w, 'note', { text: TEXT.toast.fight }); } continue; }
    travel(w, { to: E.to, from: T.place, dir: E.side }); return;
  }
  if (P.fog && us.some((h) => h.z < P.fogLine) && P.fog(S)) { travel(w, { to: T.place, at: P.fogBack, dir: 'n', say: 'fogBack' }); return; }

  for (const h of us) h.hint = !alive(h) ? null : w.quiet > 0.7 ? around(w, S, P, h) : nameable(w, S, h);
  for (const h of us) if (h.hint && (inputs[h.player] || {}).use && ['idle', 'move', 'block'].includes(h.st)) { use(w, S, P, h, h.hint); return; }
}

/** Ветер перевала: пока дует, сносит назад всех, кто не за камнем. null — ветра нет. */
export function galeOf(w) { const G = PLACES[w.tale.place].gale; if (!G || w.tale.lit[w.tale.place]) return null; const t = w.time % G.every; return { ...G, blow: t >= G.calm, warn: t > G.calm - 0.9 && t < G.calm }; }
export function covered(w, h) { const R = roomOf(w.room), hid = (dx, dz, r, d) => dz > 0 && dz < d + 2.8 && dx < r + 0.3; return R.colliders.some((c) => c.r > 0.9 && !c.low && hid(Math.abs(h.x - c.x), h.z - c.z, c.r, c.r)) || R.boxes.some((c) => !c.low && hid(Math.abs(h.x - c.x), h.z - c.z, c.hx, c.hz)); }
export const inGale = (G, h) => G && h.z < G.from && h.z > G.to;
function gale(w, P, us, team) { const G = galeOf(w); if (!G || !G.blow) return; for (const h of [...us, ...team]) if (alive(h) && inGale(G, h) && !covered(w, h)) h.z += G.push * STEP; }

/** Нити с бубенцами: задела — сбегутся. Рывком их перелетают. */
const cross = (ax, az, bx, bz, [cx, cz, dx, dz]) => { const s = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px)); return s(ax, az, bx, bz, cx, cz) !== s(ax, az, bx, bz, dx, dz) && s(cx, cz, dx, dz, ax, az) !== s(cx, cz, dx, dz, bx, bz); };
function threads(w, P, us) {
  if (w.rung > w.time) return;
  for (const h of us) { if (!alive(h) || h.inn || ['dodge', 'iai', 'leap', 'hook', 'ult'].includes(h.st) || !P.threads.some((t) => cross(h.px, h.pz, h.x, h.z, t))) continue; w.rung = w.time + 5; emit(w, 'jingle', { x: h.x, z: h.z }); if (!w.live.alarm) { spawnCamp(w, 'alarm', [h.x, h.z]); for (const e of w.ents) if (e.camp === 'alarm') { e.sleep = false; e.wait = 0.9; } } return; }
}

/** Уголь остыл или свеча погасла. Там, где темно, на темноту приходят тени. */
function burnt(w, P, l) {
  if (!P.candle) { emit(w, 'note', { text: TEXT.toast.cold }); return; }
  emit(w, 'note', { text: TEXT.toast.gone }); emit(w, 'smoke', { x: l.x, z: l.z }); if (w.live.alarm || w.tale.lit[w.tale.place]) return; spawnCamp(w, 'alarm', [l.x, l.z]); for (const e of w.ents) if (e.camp === 'alarm') { e.sleep = false; e.wait = 0.9; }
}

/** Полдень без конца: на открытом месте жарко, под навесом и у стен — прохладно. h.heat — от 0 до 1; на пределе солнце отнимает жизнь, но не последнюю. */
const BAKE = 17, COOL = 3.4;
export const shaded = (w, h) => { const R = roomOf(w.room); return !!homeAt(R, h.x, h.z) || R.props.some(([k, x, z, a, b]) => k === 'awning' && Math.abs(h.x - x) < a / 2 && Math.abs(h.z - z) < b / 2) || R.colliders.some((c) => c.r > 1 && !c.low && Math.hypot(h.x - c.x, h.z - c.z) < c.r + 1.5); };
function heat(w, P, us) {
  for (const h of us) { if (!alive(h)) continue; h.heat = clamp((h.heat || 0) + (shaded(w, h) || w.tale.tail === 'stray' ? -STEP / COOL : STEP / BAKE), 0, 1); if (h.heat < 1) continue; h.heat = 0.45; if (h.hp > 1) h.hp--; emit(w, 'scorch', { x: h.x, z: h.z }); }
}

/** Луч на соли: от солнечного камня по зеркалам. Возвращает точки и то, куда он пришёл. */
export function rayOf(T, P) {
  const R = P.rays, M = P.marks.filter((m) => m.aims), pts = [R.from], seenAt = new Set(); let id = R.first;
  for (;;) { const m = M.find((q) => q.id === id); if (!m) { pts.push(R.ends[id]); return { pts, end: id }; } pts.push([m.x, m.z]); if (seenAt.has(id)) return { pts, end: null }; seenAt.add(id); id = m.aims[(T.f[id] || 0) % m.aims.length]; }
}
function shineOn(w, S, P) { const R = P.rays; if (S.f[R.flag] || !R.when(S) || rayOf(w.tale, P).end !== R.goal) return; S.f[R.flag] = 1; emit(w, 'bell', { x: R.ends[R.goal][0], z: R.ends[R.goal][1] }); w.later.push({ id: R.done, t: 1.2 }); emit(w, 'save', {}); }

/** Соловьиный пол под ногами: бежать по нему нельзя, пока замок тёмный. */
export const onFloor = (w, h) => !w.tale.lit[w.tale.place] && (PLACES[w.tale.place].floors || []).some(([a, b, c, d]) => h.x > a && h.x < c && h.z > b && h.z < d);
/** В бою пол и так шумит, поэтому новых стражей он зовёт, только если вокруг было тихо. */
function floors(w, us, inputs) {
  if (w.rung > w.time || w.live.alarm) return;
  for (const h of us) { const I = inputs[h.player] || {}, loud = ['dodge', 'iai', 'leap', 'hook'].includes(h.st) || (I.run && h.st === 'move' && Math.hypot(I.mx, I.mz) > 0.2); if (!alive(h) || !loud || !onFloor(w, h) || awake(w, 14, h)) continue; w.rung = w.time + 5; emit(w, 'creak', { x: h.x, z: h.z }); spawnCamp(w, 'alarm', [h.x, 0]); for (const e of w.ents) if (e.camp === 'alarm') { e.sleep = false; e.wait = 0.9; } return; }
}

/** Повтор боя с боссом выигран: он уходит дымом, остаётся время. */
function rematched(w, S, C, e) {
  const T = w.tale, id = w.again.id, t = Math.max(1, Math.round(w.again.t)), was = (T.best ||= {})[id] || 0, rec = !was || t < was; if (rec) T.best[id] = t;
  w.again = null; w.live = {}; w.arena = null; w.zones = []; w.shots = []; if (e) emit(w, 'smoke', { x: e.x, z: e.z }); w.ents = w.ents.filter(isPlayer); emit(w, 'clear', { boss: true }); emit(w, 'again', { foe: C.foes[0], n: t, best: rec ? 0 : was }); S.heal(); people(w, S); emit(w, 'save', {});
}
function camps(w, S, P, us) {
  const T = w.tale;
  if (w.quiet < 1) for (const e of w.ents) { const k = isPlayer(e) || e.sleep || !alive(e) ? '' : e.st === 'guard' ? 'guard' : e.kind; if (TEXT.foeTips[k] && !T.f['tip_' + k] && (!w.warn || w.time > w.warn)) { T.f['tip_' + k] = 1; w.warn = w.time + 4; emit(w, 'note', { text: TEXT.foeTips[k] }); } }   // новый враг — короткая подсказка, по одной
  for (const id in w.live) {
    const C = P.camps[id], team = w.ents.filter((e) => e.camp === id), up = team.filter(alive);
    if (up.some((e) => e.kneel)) continue;   // побеждена и ждёт решения
    const inside = (h) => h.z < C.line && (!C.streets || Math.abs(h.x - C.arena[0]) < C.arena[2]);   // streets — вокруг арены ходят улицы, с них бой не начинается
    if (C.arena && !w.arena && up.length && us.some(inside)) {   // за воротами — один на один
      const [x, z, h] = C.arena; w.arena = { x0: x - h, x1: x + h, z0: z - h, z1: z + h }; w.ents = w.ents.filter((e) => isPlayer(e) || e.camp === id); w.live = { [id]: true };   // стража соседних улиц не попадает в круг
      for (const e of up) { e.sleep = false; e.wait = 0.8; } const l = us.find(inside); let n = 0; for (const h of w.ents) if (isPlayer(h) && h !== l) { if (!alive(h)) revive(h, 0.4); h.x = h.px = l.x + [1.4, -1.4, 2.8][n]; h.z = h.pz = l.z + 0.6; n++; }
      const t = C.intro(S); if (!w.again && !T.heard[t]) say(w, t); return;
    }
    if (w.again?.id === id) { if (w.arena) w.again.t += STEP; if (!up.length || up.every((e) => e.hp <= 1)) { rematched(w, S, C, up[0] || team[0]); return; } continue; }
    const give = up.find((e) => e.yields && !e.kneel && e.hp <= (e.duel ? e.maxHp * 0.25 : 1));
    if (give) {
      w.zones = []; w.shots = []; w.arena = null; emit(w, 'clear', { boss: true });
      if (give.duel) { w.ents = w.ents.filter((e) => e !== give); finish(w, S, id, C); return; }
      give.kneel = true; give.hid = give.up = false; give.vx = give.vz = 0; set(give, 'stagger'); for (const e of w.ents) if (!isPlayer(e) && e !== give && alive(e)) { e.hp = 0; set(e, 'dead'); } w.later.push({ id: C.outro, t: 1.2 }); return;
    }
    if (!up.length) { finish(w, S, id, C); return; }
    if (C.arena || C.duel) continue;
    const see = C.sight || SIGHT, R = roomOf(w.room), heroes = w.ents.filter((h) => isPlayer(h) && alive(h)), far = (e) => Math.min(...heroes.map((h) => dist(h, e))), spots = (e) => heroes.some((h) => dist(h, e) < see && homeAt(R, h.x, h.z) === homeAt(R, e.x, e.z));   // сквозь стены домов враг не видит
    if (up.some((e) => e.sleep && (e.wake || spots(e)))) { for (const e of up) if (e.sleep) { e.sleep = e.wake = false; e.wait = 0.3 + rand(w) * 0.8; if (e.mask) { e.mask = ''; set(e, 'spawn'); emit(w, 'spawn', { x: e.x, z: e.z }); } } emit(w, 'alarm', { x: up[0].x, z: up[0].z }); }
    else if (up.some((e) => !e.sleep) && up.every((e) => far(e) > 15 || Math.hypot(e.x - e.home[0], e.z - e.home[1]) > LEASH)) for (const e of up) { e.sleep = true; e.hp = e.maxHp; }
  }
}
function finish(w, S, id, C) { delete w.live[id]; if (C.foes.length > 1 && S.T.camps[id] !== 2) S.coin(1 + C.foes.length); S.T.camps[id] = 2; if (C.foes.length > 1 && rand(w) < 0.5 && humans(w).some((h) => h.rice < RICE)) { for (const h of humans(w)) h.rice = Math.min(RICE, h.rice + 1); emit(w, 'rice', { x: C.x, z: C.z }); } emit(w, 'clear', { x: C.x, z: C.z }); if (C.done) C.done(S); settle(w, S); emit(w, 'save', {}); }

/** С чем можно что-то сделать прямо сейчас: ближайшее из того, что рядом. */
function around(w, S, P, l) {
  const R = roomOf(w.room), here = homeAt(R, l.x, l.z); let best = null, m = 1e9; const T = w.tale, on = (k, i, x, z, r, label) => { const d = Math.hypot(x - l.x, z - l.z); if (d < r && d < m && homeAt(R, x, z) === here) {   // не сквозь стену
     m = d; best = { k, i, x, z, label }; } };
  w.folk.forEach((o, i) => flees(w, o) || on('folk', i, o.x, o.z, 2.6, TEXT.near[o.job === 'sleep' ? 'asleep' : 'talk'](o.name)));
  P.marks.forEach((m, i) => { if (!seen(w, m)) return; const q = shown(w, m); on('mark', i, q.x, q.z, q.r || 2.2, q.shut ? (m.shy ? TEXT.near.shy : TEXT.near.bud) : q.label); });
  on('lamp', 0, ...P.lantern, 3.4, T.lit[T.place] ? (S.fire() ? TEXT.near.fire : TEXT.near.rest) : S.has('oil') ? TEXT.near.light : TEXT.near.lamp); return best;
}
/** Улики, которые не уносят: столбы с именами, засов, следы, лодка. Прочла — они стоят, где стояли. */
const STAYS = new Set(['wetstep', 'post', 'bar', 'track', 'hearth', 'portrait', 'dial', 'hull', 'steel']);
/** Видна ли находка: взятое исчезает, колокол и могила молчат после своего часа. */
export function seen(w, q) { const S = tale(w), T = w.tale; if ((T.got[q.id] && !(q.clue && STAYS.has(q.look))) || (q.when && !q.when(S)) || (q.bell !== undefined && T.f['bell' + q.bell]) || (q.hearth !== undefined && T.f['hearth' + q.hearth])) return false; if (q.turn !== undefined && turned(w, q)) return false; return !(q.grave !== undefined && (S.q('graves') === -1 || q.grave < (T.f.graves || 0))); }
/** Уже открыто в порядке, который загадан местом: P.order. */
const turned = (w, q) => q.turn < (w.tale.f[PLACES[w.tale.place].order.flag] || 0);
/** Горит ли огонь на могиле или в очаге, открыта ли заслонка, сколько свечей зажжено. */
export const burns = (w, q) => (q.glow ? q.glow(tale(w)) : q.turn !== undefined ? turned(w, q) : q.aims ? 1 + (w.tale.f[q.id] || 0) % q.aims.length : q.hearth !== undefined ? !!w.tale.f['hearth' + q.hearth] : q.grave !== undefined && (tale(w).q('graves') === -1 || q.grave < (w.tale.f.graves || 0)));

/** Старый Год открыт: можно позвать одну из его шуб по имени. Зовём ту, чей приём он только что начал, а если её нет или имя не узнано — следующую по годам. */
function nameable(w, S, l) {
  const e = w.ents.find((q) => q.kind === 'year' && q.st === 'stagger' && !q.kneel && dist(q, l) < 5.5); if (!e) return null; const left = LOST.filter((k) => S.f['nm_' + k] && !(e.gone || []).includes(k)), id = left.includes(e.coat) ? e.coat : left[0];
  return id ? { k: 'call', i: e.id, x: e.x, z: e.z, id, label: TEXT.near.call(TEXT.lost[id].name) } : null;
}
/** Шуба падает на снег: приёмом меньше, силы меньше, а стоять открытым он будет дольше. */
function callOut(w, h) {
  const e = w.ents.find((q) => q.id === h.i); if (!e || e.st !== 'stagger') return; const a = LOST.indexOf(h.id) * 0.9; (e.gone ||= []).push(h.id); (e.fallen ||= []).push([e.x + Math.sin(a) * 1.7, e.z + Math.cos(a) * 1.7, LOST.indexOf(h.id)]);
  e.hp = Math.max(1, e.hp - e.maxHp * 0.12); e.t = Math.min(e.t, 0.5); emit(w, 'call', { x: e.x, z: e.z, id: h.id }); emit(w, 'note', { text: TEXT.lost[h.id].call });
}
function use(w, S, P, l, h) {
  if (h.k === 'call') { callOut(w, h); return; }
  const T = w.tale; l.f = Math.atan2(h.x - l.x, h.z - l.z); l.vx = l.vz = 0;
  if (h.k === 'folk') { w.with = w.folk[h.i].id; say(w, talkOf(w, w.folk[h.i])); return; }
  w.with = 0;
  if (h.k === 'lamp') { kindle(w, S, P, l); return; }
  const m = P.marks[h.i];
  if (m.page) { T.pages.push(m.page); T.got[m.id] = 1; S.begin(ACTS.includes(m.page) ? 'script' : STUBS.includes(m.page) ? 'stubs' : 'diary'); settle(w, S); say(w, 'page:' + m.page); return; }
  if (m.beat) { strikeIron(w, S, m, l); return; } if (m.rod) { pullRod(w, S, l); return; }
  if (shown(w, m).shut) { emit(w, 'note', { text: m.shy ? TEXT.toast.shy : TEXT.toast.bud }); return; }
  if (m.item) { T.got[m.id] = 1; S.give(m.item); settle(w, S); emit(w, 'save', {}); return; }
  if (m.ember) { w.ember = m.ember; w.bearer = l.player; emit(w, 'kindle', { x: m.x, z: m.z }); return; }
  if (m.hearth !== undefined) { if (!(w.ember > 0)) { say(w, P.candle ? 'candleNeed' : 'hearthCold'); return; } if (dist(bearer(w), l) > 5) { emit(w, 'note', { text: P.candle ? TEXT.toast.candleFar : TEXT.toast.coalFar }); return; } w.ember = -1; T.f['hearth' + m.hearth] = 1; emit(w, 'kindle', { x: m.x, z: m.z }); settle(w, S); emit(w, 'save', {}); if (m.talk) w.later.push({ id: m.talk, t: 0.7 }); return; }
  if (m.aims) { T.f[m.id] = ((T.f[m.id] || 0) + 1) % m.aims.length; emit(w, 'turn', { x: m.x, z: m.z }); if (!S.heard('mirrorFirst') && TALKS.mirrorFirst) w.later.push({ id: 'mirrorFirst', t: 0.8 }); return; }
  if (m.turn !== undefined) {
    const O = P.order; if (m.turn !== (T.f[O.flag] || 0)) { T.f[O.flag] = 0; emit(w, 'turn', { x: m.x, z: m.z }); say(w, O.wrong); return; }
    T.f[O.flag] = m.turn + 1; emit(w, 'turn', { x: m.x, z: m.z }); if (T.f[O.flag] === O.n) w.later.push({ id: O.done, t: 1 }); emit(w, 'save', {}); return;
  }
  if (m.clue) { T.f[m.id] = 1; T.got[m.id] = 1; settle(w, S); }
  if (m.grave !== undefined) {
    S.begin('graves'); if (m.grave !== (T.f.graves || 0)) { T.f.graves = 0; say(w, 'graveWrong'); return; }
    T.f.graves = m.grave + 1; emit(w, 'kindle', { x: m.x, z: m.z }); if (T.f.graves === 4) w.later.push({ id: 'graveDone', t: 1 }); return;
  }
  if (m.bell !== undefined) {
    if (!S.party('luna')) { say(w, 'bellAlone'); return; } if (S.q('bells') === undefined) { say(w, 'bellLater'); return; } if (S.q('bells') === 0) S.to('bells', 1);
    T.f['bell' + m.bell] = 1; emit(w, 'bell', { x: m.x, z: m.z, n: S.count('bells') }); if (S.count('bells') === 3) { S.to('bells', 2); w.later.push({ id: 'bellLast', t: 1.6 }); } else if (!T.heard.bell) w.later.push({ id: 'bell', t: 1.6 }); return;
  }
  if (m.talk) say(w, typeof m.talk === 'function' ? m.talk(S) : m.talk);
}
// ---------------------------------------------------------------- просьбы, в которых надо не только найти и принести
/** Идёт бегом или рывком: пугливое такое слышит. */
const loud = (h) => ['dodge', 'iai', 'leap', 'hook'].includes(h.st) || (h.st === 'move' && Math.hypot(h.vx, h.vz) > HEROES[h.kind].walk * h.m.speed * 1.25);
const SHY = 6, SULK = 2.4, WATCH = 7.5, BLINK = 3.8, FLIGHT = 3.4;   // цветок слышит топот за SHY метров и молчит SULK секунд; маска видит на WATCH метров, моргает раз в BLINK; змею нужно FLIGHT секунд бега
/** Находка такой, какая она сейчас: цветок от топота закрывается (shut), маска перелетает с места на место и то глядит (gaze 1), то отвернулась (0). */
export function shown(w, q) {
  if (q.calm) return w.hush[q.id] > 0 ? { ...q, shut: Math.min(1, w.hush[q.id] * 2) } : q; if (!q.spots) return q;
  const [x, z] = q.spots[(w.tale.f['at_' + q.id] || 0) % q.spots.length], t = (w.time + q.face * 1.3) % BLINK; return { ...q, x, z, gaze: t < 0.25 ? 1 - t * 4 : clamp((t - 1.7) / 0.3, 0, 1) };
}
/** Каждый шаг: цветы, маски, наковальня, змей. У гостя сети идут только часы, решает хозяин. */
function errands(w, S, P, us) {
  for (const m of P.marks) {
    if (m.calm && seen(w, m)) { w.hush[m.id] = Math.max(0, (w.hush[m.id] || 0) - STEP); if (us.some((h) => loud(h) && Math.hypot(h.x - m.x, h.z - m.z) < SHY)) { w.hush[m.id] = SULK; const tip = m.shy ? 'shy' : 'bud'; if (!w.ghost && !S.f['tip_' + tip]) { S.f['tip_' + tip] = 1; emit(w, 'note', { text: TEXT.toast[tip] }); } } }
    if (m.spots && !w.ghost && w.quiet > 0.7 && seen(w, m)) {
      const q = shown(w, m); if (q.gaze < 1 || (w.time + m.face * 1.3) % BLINK < 2.3 || !us.some((h) => Math.hypot(h.vx, h.vz) > 0.9 && Math.hypot(h.x - q.x, h.z - q.z) < WATCH)) continue;
      S.f['at_' + m.id] = ((S.f['at_' + m.id] || 0) + 1) % m.spots.length; const [x, z] = m.spots[S.f['at_' + m.id]]; for (const p of [q, { x, z }]) emit(w, 'smoke', { x: p.x, z: p.z }); emit(w, 'note', { text: S.f.tip_mask ? TEXT.toast.mask : TEXT.toast.maskFirst }); S.f.tip_mask = 1;
    }
  }
  if (w.beat) {   // жар сходится к железу; три удара в срок, а сотый надо удержать
    const B = w.beat; B.t += STEP; if (B.t > RING) { B.t = 0; if (B.n > 2 && !w.ghost && ++B.still > 1) { w.beat = null; S.say('tetsu4'); return; } }
    if (!us.some((h) => Math.hypot(h.x - B.x, h.z - B.z) < 4)) w.beat = null;
  }
  if (w.tale.place === 'village' && S.q('kite') === 2) {   // змей поднимается, пока за ним бегут
    const up = w.later.some((q) => q.id === 'kiteUp'), h = us.find(loud); if (h) w.kiter = h.player; w.kite = up ? 1 : clamp((w.kite || 0) + (h ? STEP / FLIGHT : -STEP / 1.3), 0, 1); if (w.kite >= 1 && !up && !w.ghost) S.say('kiteUp');
  }
}
const RING = 1.5;
/** Мгновение удара: жар сошёлся к железу. */
export const HEAT = 1.1;
/** Удар по наковальне: первый только начинает счёт. */
function strikeIron(w, S, m, l) {
  const B = w.beat, note = (k) => emit(w, 'note', { text: TEXT.toast[k] }); if (!B) { w.beat = { x: m.x, z: m.z, t: 0, n: 0, still: 0 }; note('beatGo'); return; }
  if (B.t < 0.25) return; const off = B.t - HEAT, good = Math.abs(off) < 0.22, last = B.n > 2; l.buf = 'atk'; l.bufT = 0.26; emit(w, 'forge', { x: m.x, z: m.z, good: good && !last }); B.t = 0; B.still = 0;
  if (last) { B.n = 0; note('beatHundred'); } else if (!good) note(off < 0 ? 'beatEarly' : 'beatLate'); else note(['beat97', 'beat98', 'beat99'][B.n++]);
}
/** Большой фонарь: зажечь — и место оживает; у горящего можно отдохнуть. */
function kindle(w, S, P, l, sure = false) {
  const T = w.tale, id = T.place, home = () => { T.spot = { place: id, x: P.lantern[0], z: P.lantern[1] + 3.2 }; for (const h of w.ents) if (isPlayer(h)) { if (!alive(h)) revive(h, 1); h.hp = h.maxHp; h.risen = false; h.rice = RICE; } };
  if (T.lit[id]) { home(); emit(w, 'rest', { x: P.lantern[0], z: P.lantern[1] }); emit(w, 'save', {}); const mind = pals(w).map((p) => `rest_${p.kind}_${id}`).find((t) => TALKS[t] && !S.heard(t)), menu = S.fire(); if (mind) S.say(mind); else if (menu) say(w, menu); return; }   // на привале подруга скажет, что думает об этом месте, а потом — меню: кого оставить у огня
  const shut = P.shut && P.shut(S); if (shut) { say(w, shut); return; }
  if (!S.has('oil')) { say(w, T.f.hadOil ? 'noOil1' : 'noOil'); return; }
  const kept = (id !== 'village' && !T.lit.village && S.campOf('oil') === 2 ? 1 : 0) + (id !== 'garden' && !T.lit.garden && T.f.gardenOil ? 1 : 0); if (T.items.oil <= kept) { say(w, 'oilKept'); return; }
  const wait = !sure && askDusk(S, [id], 'lamp', 'light'); if (wait) { say(w, wait); return; }   // ночь здесь кончится насовсем: сначала спросим
  S.take('oil'); T.lit[id] = 1; lapse(S, id); w.room = { ...w.room, lit: true }; home(); emit(w, 'lit', { id, x: P.lantern[0], z: P.lantern[1] });
  for (const c in w.live) if (!P.camps[c].once) { for (const e of w.ents) if (e.camp === c && alive(e)) { e.hp = 0; set(e, 'dead'); emit(w, 'smoke', { x: e.x, z: e.z }); } delete w.live[c]; }   // тени не выносят света
  settle(w, S); people(w, S); w.later.push({ id: 'lit_' + id, t: 2.6 }); emit(w, 'save', {});
}
export const isBoss = (e) => !!FOES[e.kind]?.boss;
export { ITEMS, PAGES, angDiff };
