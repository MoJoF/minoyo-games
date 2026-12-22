// Домик с данго: четыре дела за прилавком — скатать, сварить, нанизать, полить — и коза, которая ворует готовое. Одна героиня делает всё по очереди, вместе дела делят сами.
// Состояние — w.dango, его ведёт хозяин истории, гости сети видят в снимке. Слова гостей — TEXT.fest.guests, панель — festhud.js, сам домик — festdraw.js.
import { STEP, alive } from './sim.js';
import { rand } from './math.js';
import { STAND } from './festdraw.js';

export const BALLS = ['pink', 'white', 'green'], TOPS = ['soy', 'bean', 'coal'];
export { STAND };
/** Такт, в который катают; насколько можно промахнуться; сколько секунд сваренные данго ждут, пока их снимут. */
export const PACE = 0.64, HIT = 0.16, SOFT = 5;
/** Кто приходит в смену: [кто, порядок шариков, чем полить, сколько палочек]. В одной строке несколько имён — придёт первый, кто может: например, Томоэ, если жива. any — порядок не важен. */
const V = {
  kota: ['pwg', 'soy', 1], saya: ['ggg', 'bean', 1], genta: ['gwp', 'coal', 1], joiner: ['www', 'soy', 1], riku: ['pwg', 'bean', 2], botan: ['ppw', 'soy', 1], heizo: ['wpg', 'coal', 1], tomoe: ['gwp', 'soy', 1], goro: ['pgp', 'coal', 1], den: ['wwp', 'bean', 1],
  mitsu: ['ppp', 'soy', 2], tetsu: ['gwg', 'coal', 1], lady: ['pww', 'bean', 1], yume: ['wgw', 'soy', 1], old: ['any', 'soy', 1], twins: ['pwp', 'bean', 2],
};
const SHIFTS = { 1: [['kota'], ['genta'], ['joiner']], 2: [['riku', 'botan'], ['heizo', 'lady'], ['saya'], ['goro'], ['yume', 'twins']], 3: [['tomoe', 'lady'], ['den'], ['mitsu', 'joiner'], ['tetsu', 'goro'], ['botan'], ['twins'], ['old']] };
const POOL = Object.keys(V).filter((k) => k !== 'old');
/** Кто может прийти: одних надо сначала встретить, других — спасти. */
const CAN = { riku: (S) => S.heard('riku0'), heizo: (S) => S.heard('heizo0'), tomoe: (S) => S.f.tomoe === 'alive' && S.q('gatekeeper') === -1, goro: (S) => S.heard('goro0'), den: (S) => S.heard('den0'), mitsu: (S) => S.heard('mitsu0'), tetsu: (S) => S.heard('tetsu0'), yume: (S) => S.heard('yume0') };
const may = (S, k) => !CAN[k] || CAN[k](S);
export const orderOf = (k) => ({ balls: V[k][0], top: V[k][1], n: V[k][2] });
/** Открыть домик: shift — 1, 2, 3 или 'free'. */
export function openStall(w, S, shift) {
  let list; if (shift === 'free') { const P = POOL.filter((k) => may(S, k)); list = []; while (list.length < 7 && P.length) list.push(P.splice(Math.floor(S.roll() * P.length), 1)[0]); } else list = SHIFTS[shift].map((L) => L.find((k) => may(S, k)) || L.at(-1));
  w.dango = { shift, t: 0, list, next: 0, gap: 0.6, line: [], gone: [], raw: null, pot: null, soft: null, stick: null, goat: null, goatAt: shift === 1 ? 1e9 : 11, cook: {}, ram: 0, coins: 0, served: 0, slip: 0, lost: 0, best: 0, say: null };
}
const SPOT = { roll: -2.4, boil: -0.8, pick: 0.8, top: 2.4, goat: 3.3, wait: 0 }, FRONT = STAND[1] + 3.5;
/** Кто сейчас заказывает: первый в очереди, если уже подошёл. */
export const guestOf = (G) => (G.line[0]?.st === 'ask' ? G.line[0] : null);
/** Всплыли ли все данго и сколько они ещё подождут. */
export const potOf = (G) => (!G.pot ? null : { up: G.pot.up.map((t) => G.pot.t > t), ready: G.pot.t > Math.max(...G.pot.up), left: Math.max(...G.pot.up) + SOFT - G.pot.t });
/** Насколько близко к удару такта: 0 — удар, 0.5 — самая середина между ударами. */
export const beatAt = (t) => { const k = (t % PACE) / PACE; return Math.min(k, 1 - k); };

/** Что сейчас полезнее всего сделать этой героине; занятое другой не берём. */
function jobFor(G, me) {
  const busy = new Set(Object.entries(G.cook).filter(([i, c]) => +i !== me && c.job).map(([, c]) => c.job)), free = (k, ok) => ok && !busy.has(k), pot = potOf(G);
  return free('goat', G.goat && G.goat.hits < 3 && G.goat.t > 0.6) ? 'goat' : free('top', G.stick && guestOf(G)) ? 'top' : free('boil', pot?.ready && !G.soft) ? 'boil' : free('pick', G.soft && !G.stick && guestOf(G)) ? 'pick' : free('roll', !G.raw) ? 'roll' : '';
}
const JOBS = {
  roll(w, G, c, press, _, emit) {
    if (!press || c.t < 0.2) return; const ok = beatAt(c.t) * PACE < HIT; c.n++; c.good += ok; c.last = ok ? 1 : 2; c.flash = 0.35; emit(w, 'knead', { x: STAND[0], z: STAND[1], good: ok }); if (c.n >= 3) { G.raw = { good: c.good }; c.job = ''; }
  },
  boil(w, G, c, press, _, emit) { if (!potOf(G)?.ready) { c.job = ''; return; } if (press) { G.soft = { good: G.pot.good }; G.pot = null; c.job = ''; emit(w, 'plop', { x: STAND[0], z: STAND[1] }); } },
  pick(w, G, c, _, pick, emit) {
    const q = guestOf(G); if (!q || !G.soft) { c.job = ''; return; } if (!(pick >= 1 && pick <= 3)) return; const O = orderOf(q.who), b = BALLS[pick - 1][0];
    if (O.balls !== 'any' && O.balls[c.got.length] !== b) { G.slip++; c.flash = 0.5; c.last = 2; emit(w, 'oops', { x: STAND[0], z: STAND[1] }); return; }
    c.got += b; c.flash = 0.25; c.last = 1; emit(w, 'pick', {}); if (c.got.length >= 3) { G.stick = { balls: c.got, good: G.soft.good }; G.soft = null; c.job = ''; }
  },
  top(w, G, c, _, pick, emit) {
    const q = guestOf(G); if (!q || !G.stick) { c.job = ''; return; } if (!(pick >= 1 && pick <= 3)) return;
    if (TOPS[pick - 1] !== orderOf(q.who).top) { G.slip++; c.flash = 0.5; c.last = 2; emit(w, 'oops', { x: STAND[0], z: STAND[1] }); return; }
    c.job = ''; q.got++; q.good += G.stick.good; q.last = G.stick.balls; G.stick = null; emit(w, 'serve', { x: q.x, z: q.z }); if (q.got < orderOf(q.who).n) return;
    const quick = q.wait < 17 * q.got ? 1 : 0, coins = 2 * q.got + quick + (q.good >= 3 * q.got ? 1 : 0); G.coins += coins; G.served++; q.st = 'bye'; q.t = 0; q.coins = coins; G.line.shift(); G.gone.push(q);
  },
  goat(w, G, c, press, _, emit) { if (!G.goat || G.goat.hits >= 3) { c.job = ''; return; } if (!press) return; G.goat.hits++; c.flash = 0.2; c.last = 1; emit(w, 'shoo', { x: STAND[0] + 3, z: FRONT }); if (G.goat.hits >= 3) { G.goat.t = 0; c.job = ''; } },
};
/** Шаг домика. Возвращает итог, когда ушёл последний гость или хозяйка сама вышла из-за прилавка. */
export function stepDango(w, S, us, inputs, emit) {
  const G = w.dango; G.t += STEP;
  // гости: подходят, ждут по трое, уходят довольными
  if (G.next < G.list.length && G.line.length < 3 && G.t > G.gap) { const who = G.list[G.next++]; G.line.push({ id: G.next, who, x: STAND[0] - 7.5 - rand(w), z: FRONT + 5.5, f: 2.4, st: 'come', t: 0, got: 0, good: 0, wait: 0, step: 0 }); G.gap = G.t + (G.shift === 1 ? 7 : 4.5); }
  for (const [i, q] of [...G.line, ...G.gone].entries()) {
    q.t += STEP; const to = q.st === 'bye' ? [STAND[0] + 8, FRONT + 7] : [STAND[0] - 2.1 * i, FRONT + (i ? 0.5 : 0)], dx = to[0] - q.x, dz = to[1] - q.z, d = Math.hypot(dx, dz); if (q.st === 'bye' && q.t < 1.6) continue;
    if (d > 0.08) { const v = Math.min(3.1, d * 4) * STEP; q.x += dx / d * v; q.z += dz / d * v; q.f = Math.atan2(dx, dz); q.v = v / STEP; } else { q.v = 0; q.f = Math.PI; if (q.st === 'come') { q.st = i ? 'wait' : 'ask'; q.t = 0; } } if (!i && q.st === 'wait') { q.st = 'ask'; q.t = 0; } if (q.st === 'ask') q.wait += STEP;
    if (q.st === 'ask' && q.who === 'old' && !q.told) { q.told = 1; S.say(S.q('gatekeeper') === -1 ? 'dangoKnow' : 'dangoOld'); }
  }
  for (const q of G.gone) if (q.who === 'old' && q.told === 1) { q.told = 2; S.say(S.q('gatekeeper') === -1 ? 'dangoKnow2' : 'dangoOld2'); } G.gone = G.gone.filter((q) => q.t < 6);
  // котёл варит сам; передержали — съест баран
  if (!G.pot && G.raw && !G.soft) { G.pot = { t: 0, good: G.raw.good, up: [1.2 + rand(w) * 0.6, 1.9 + rand(w) * 0.6, 2.5 + rand(w) * 0.7] }; G.raw = null; emit(w, 'plop', { x: STAND[0], z: STAND[1] }); }
  if (G.pot) { G.pot.t += STEP; if (potOf(G).left <= 0) { G.pot = null; G.lost++; G.ram = 3; emit(w, 'baa', {}); S.note('dangoRam'); } } G.ram = Math.max(0, G.ram - STEP);
  if (G.goat) {
    G.goat.t += STEP; if (G.goat.hits < 3 && G.goat.t > 6.5) { if (G.stick) { G.stick = null; G.lost++; S.note('dangoGoat'); emit(w, 'baa', { goat: true }); } G.goat.hits = 9; G.goat.t = 0; } else if (G.goat.hits >= 3 && G.goat.t > 2) { G.goat = null; G.goatAt = G.t + 13 + rand(w) * 6; }
  } else if (G.t > G.goatAt && (G.next < G.list.length || G.line.length > 1)) { G.goat = { t: 0, hits: 0 }; emit(w, 'baa', { goat: true }); }
  for (const h of us) {
    const c = G.cook[h.player] ||= { job: '', t: 0, n: 0, good: 0, got: '', flash: 0, last: 0 }, I = inputs[h.player] || {}, press = I.next || I.atk || I.use; if (I.skip) return { ...sum(G), left: true };
    c.flash = Math.max(0, c.flash - STEP); if (!c.job) { const job = jobFor(G, h.player); if (job) Object.assign(c, { job, t: 0, n: 0, good: 0, got: '', last: 0 }); } c.t += STEP; if (c.job) JOBS[c.job](w, G, c, press, I.pick || 0, emit);
    const x = STAND[0] + SPOT[c.job || 'wait'] + (us.length > 1 && !c.job ? h.player - 1.5 : 0), z = STAND[1] + 0.5, d = x - h.x; if (G.t < STEP * 1.5) { h.x = h.px = x; h.z = h.pz = z; } h.x += Math.sign(d) * Math.min(Math.abs(d), 5 * STEP); h.z += Math.sign(z - h.z) * Math.min(Math.abs(z - h.z), 5 * STEP); h.f = 0; h.vx = h.vz = 0; if (alive(h) && !['idle', 'dead'].includes(h.st)) h.st = 'idle';
  }
  return G.next >= G.list.length && !G.line.length && !G.gone.length && G.t > 2 ? sum(G) : null;
}
const sum = (G) => ({ shift: G.shift, coins: G.coins, served: G.served, lost: G.lost, slip: G.slip });
