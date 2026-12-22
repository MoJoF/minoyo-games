// Заказы с досок, в которых есть своя игра: куры у чайной, удочка на причале, состязание в молчании. И те, кого надо расспросить по дороге. Слова — в text.js, где что стоит — в spots.js.
// Состояние на время дела: w.hens — куры на бегу, w.rod — поплавок, w.still — сколько уже молчат. Решает хозяин истории, гости видят это в снимке.
import { TEXT } from './text.js';
import { lerpAng, rand } from './math.js';
import { STEP, dist } from './sim.js';
import { HEROES } from './heroes.js';
import { roomOf } from './level.js';
import { freeAt, freeTurn } from './way.js';
import { COOP, HUSH, ROD } from './spots.js';

const emit = (w, type, data) => w.events.push({ type, ...data, by: -1 }), loud = (h) => h.st !== 'idle' && Math.hypot(h.vx, h.vz) > HEROES[h.kind].walk * h.m.speed * 1.25;

/** Слова жителей по заданию с доски: пока дело на этом шаге, они важнее обычного разговора. [задание, шаг, разговор, говорится ли один раз] */
const WORDS = {
  kenta: [['roof', 1, 'roofKenta']], tetsu: [['roof', 2, 'roofTetsu'], ['sal', 1, 'tetsuGold', true]], zenkichi: [['sal', 0, 'zenSal']], nobu: [['roof', 3, 'roofNobu']], kihei: [['roof', 4, 'roofKihei']],
  oren: [['hens', 0, 'orenHens0', true], ['hens', 1, 'orenHens1']], umizo: [['fish', 0, 'umizoFish0', true], ['fish', 1, 'umizoFish1']],
  bjorn: [['quiet', 0, (S) => (S.heard('hushGo') ? 'bjornAgain' : 'bjornHush')]], kinue: [['wet', 2, (S) => (S.f.wet === 'in' ? 'kinueWetIn' : 'kinueWetSummer')]],
};
export function wordFor(S, who) { for (const [quest, step, talk, once] of WORDS[who] || []) if (S.q(quest) === step && !(once && S.heard(talk))) return typeof talk === 'function' ? talk(S) : talk; return null; }

// ---------------------------------------------------------------- куры
/** Сколько секунд курица бежит без отдыха, сколько сидит, с какого расстояния её пугают шаги и топот. */
const BREATH = 2.3, SULK = 2.4, WARY = 2.9, SCARE = 6.5, FLY = 6.3;
/** Куры, которых ещё не поймали. */
const brood = (S) => COOP.at.flatMap(([x, z], i) => (S.f['hen' + i] ? [] : [{ i, x, z, f: i * 1.3, st: 'peck', t: i * 0.7, puff: BREATH, step: 0 }]));
function stepHens(w, S, us) {
  if (S.q('hens') !== 0 || S.T.place !== COOP.place) { w.hens = null; return; } w.hens ||= brood(S); const R = roomOf(w.room), [cx, cz, far] = COOP.yard;
  for (const o of w.hens) {
    o.t += STEP; const h = us.reduce((a, b) => (!a || dist(b, o) < dist(a, o) ? b : a), null), d = h ? dist(h, o) : 99;
    if (d < 1.25) { S.f['hen' + o.i] = 1; w.hens = w.hens.filter((q) => q !== o); emit(w, 'hen', { x: o.x, z: o.z, got: true }); S.note('hen', o.i + 1); emit(w, 'save', {}); return; }
    if (o.st === 'sit') { if (o.t > SULK) { o.st = 'peck'; o.t = 0; o.puff = BREATH; } continue; }
    if (o.st === 'peck') {
      if (d < (h && loud(h) ? SCARE : WARY)) { o.st = 'run'; o.t = 0; emit(w, 'hen', { x: o.x, z: o.z }); if (!S.f.tip_hen) { S.f.tip_hen = 1; S.note('henTip'); } } else { o.puff = Math.min(BREATH, o.puff + STEP * 0.5); if (o.t > 2.2) { o.t = rand(w); o.f += (rand(w) - 0.5) * 2.4; const x = o.x + Math.sin(o.f) * 0.5, z = o.z + Math.cos(o.f) * 0.5; if (freeAt(R, x, z)) { o.x = x; o.z = z; } } continue; }
    }
    o.puff -= STEP; if (o.puff <= 0) { o.st = 'sit'; o.t = 0; emit(w, 'hen', { x: o.x, z: o.z }); continue; } if (d > SCARE + 2.5 && o.t > 0.6) { o.st = 'peck'; o.t = 0; continue; }
    const out = Math.hypot(o.x - cx, o.z - cz) / far, away = Math.atan2(o.x - h.x, o.z - h.z), home = Math.atan2(cx - o.x, cz - o.z), a = freeTurn(R, o, (out > 1 ? lerpAng(away, home, Math.min(0.75, (out - 1) * 4)) : away) + Math.sin(o.t * 9 + o.i) * 0.45, 0.9);   // от героини, но не дальше двора
    o.f = lerpAng(o.f, a, 0.25); const x = o.x + Math.sin(a) * FLY * STEP, z = o.z + Math.cos(a) * FLY * STEP; if (freeAt(R, x, z)) { o.x = x; o.z = z; } o.step += FLY * STEP;
  }
}

// ---------------------------------------------------------------- удочка
/** Сколько секунд поплавок под водой: за это время надо потянуть. Рука чуть запаздывает, поэтому и после — ещё миг. */
const BITE = 0.8, LAG = 0.12, CATCH = 12, COINS = { 2: 3, 5: 2, 8: 1 };
const wait = (w) => 2.6 + rand(w) * 3.2;
/** Насколько поплавок ушёл под воду: 0 — плавает, около трети — рыба пробует, 1 — клюнула. */
export function dip(rod) { const { t, at } = rod; if (t >= at && t < at + BITE) return 1; for (const k of [0.4, 0.7]) { const q = t - at * k; if (q > 0 && q < 0.35) return 0.35 * Math.sin(q / 0.35 * Math.PI); } return 0; }
/** Удочку взяли: забросить или потянуть. */
export function pullRod(w, S, l) {
  const r = w.rod; if (!r) { w.rod = { t: 0, at: wait(w), by: l.player }; S.note('rodGo'); emit(w, 'plop', { x: ROD.float[0], z: ROD.float[1] }); return; }
  if (r.t < 0.35) return; if (r.t < r.at) { r.t = 0; r.at = wait(w); S.note('rodEarly'); emit(w, 'plop', { x: ROD.float[0], z: ROD.float[1] }); return; }
  w.rod = null; emit(w, 'plop', { x: ROD.float[0], z: ROD.float[1], big: true });
  if (S.q('fish') === 0) { const n = S.f.fish || 0; S.f.fish = Math.min(3, n + 1); S.say('fish' + Math.min(2, n)); return; }
  const k = ((S.f.catch ?? -1) + 1 + Math.floor(rand(w) * (CATCH - 2))) % CATCH; S.f.catch = k; if (COINS[k]) S.coin(COINS[k]); S.say('catch' + k);
}
function stepRod(w, S, us) {
  const r = w.rod, was = dip(r); r.t += STEP; if (!us.some((h) => h.player === r.by && Math.hypot(h.x - ROD.x, h.z - ROD.z) < 3)) { w.rod = null; return; }
  if (r.t > r.at + BITE + LAG) { r.t = 0; r.at = wait(w); S.note('rodLate'); return; } const now = dip(r); if (now && !was) emit(w, 'bite', { x: ROD.float[0], z: ROD.float[1], deep: now === 1 });
}

// ---------------------------------------------------------------- тишина
const QUIET = 16, ITCH = [2.4, 5, 7.6, 10.4, 13.4];
export const stillness = (w) => w.still.t / QUIET;
/** Выйти к Бьорну на ветер и замолчать. */
export function hush(w, S) { S.move(HUSH.x, HUSH.z); w.still = { t: -1.2, n: 0 }; S.f.hushOn = 1; }
function stepStill(w, S, us) {
  const q = w.still; q.t += STEP; if (q.t < 0) return;
  if (us.some((h) => h.st !== 'idle' || Math.hypot(h.vx, h.vz) > 0.4)) { w.still = null; S.f.hushOn = 0; S.note('hushFail'); return; }
  if (q.t > ITCH[q.n]) { S.note('hush' + q.n); q.n++; if (q.n === 3) S.f.hushOn = 2; }
  if (q.t >= QUIET) { w.still = null; S.say('hushWon'); }
}

/** Каждый шаг у хозяина истории. */
export function stepChores(w, S, us) { stepHens(w, S, us); if (w.rod) stepRod(w, S, us); if (w.still) stepStill(w, S, us); }

const gifts = (S, id, mon, ...boons) => { S.end(id, []); if (mon) S.coin(mon); S.gift(...boons); };
/** Набор для road.js: сколько собрать, что считать, что сделать после разговоров. */
export const CHORES = {
  need: { roof: 1, hens: 5, fish: 3, quiet: 1, wall: 1, wet: 4, stray: 1 },
  count: { hens: (T, sum) => sum([0, 1, 2, 3, 4].map((i) => 'hen' + i)), fish: (T) => T.f.fish || 0, wet: (T, sum) => sum([0, 1, 2, 3].map((i) => 'wet' + i)) },
  auto(S) { if (S.q('hens') === 0 && S.full('hens')) S.to('hens', 1); if (S.q('wet') === 0 && S.full('wet')) S.to('wet', 1); },
  deeds: {
    // «Лестница»
    roofer0: (S) => { S.begin('roof'); S.to('roof', 1); }, roofKenta: (S) => S.to('roof', 2), roofTetsu: (S) => S.to('roof', 3), roofNobu: (S) => S.to('roof', 4), roofKihei: (S) => S.to('roof', 5), rooferEnd: (S) => gifts(S, 'roof', 12, 'haste', 'heart'),
    // «Пять кур»
    orenHens1: (S) => gifts(S, 'hens', 15, 'wind', 'heart'),
    // «Начальник Порта»
    fishFree: (S) => S.to('fish', 1), fishBow: (S) => S.to('fish', 1), umizoFish1: (S) => gifts(S, 'fish', 14, 'leech', 'heart'),
    // «Громче всех»
    hushGo: (S) => S.hush(), hushWon: (S) => { S.f.hushOn = 0; gifts(S, 'quiet', 8, 'calm', 'heart'); S.heal(); },
    // «Ответ стене»
    naoki0: (S) => { S.begin('wall'); S.to('wall', 1); }, wallGap0: (S) => S.to('wall', 2), wallTell: (S) => { S.f.wall = 'tell'; gifts(S, 'wall', 12, 'echo', 'heart'); }, wallHush: (S) => { S.f.wall = 'hush'; gifts(S, 'wall', 12, 'calm', 'heart'); },
    // «Мокрые сандалии»
    wetInvite: (S) => { S.f.wet = 'in'; S.to('wet', 2); }, wetSummer: (S) => { S.f.wet = 'summer'; S.to('wet', 2); }, kinueWetIn: (S) => gifts(S, 'wet', 14, 'spirit', 'heart'), kinueWetSummer: (S) => gifts(S, 'wet', 14, 'leech', 'heart'),
    // «Ничья тень»
    strayGo: (S) => { if (S.T.tail) return 'tailBusy'; S.begin('stray'); S.to('stray', 1); S.tail('stray'); }, strayHome: (S) => { S.tail(''); gifts(S, 'stray', 15, 'stone', 'heart'); },
  },
};
