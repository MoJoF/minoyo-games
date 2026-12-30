// Разминка с Гэном у усадьбы: он бьёт метлой, героиня отбивает. Жизней не отнимают, удар по Гэну просто отскакивает.
// w.spar — идёт разминка: { n — сколько ударов уже было, good — сколько отбито, fast — бьёт всерьёз, x, z — где начали }.
// Сам Гэн на это время — обычный враг вида 'broom' с его внешностью (as: 'gen'), поэтому замах и удар у него такие же, как у всех.
import { STEP, emit, isPlayer, makeEnt, set } from './sim.js';
import { FOES } from './foes.js';

export const BLOWS = 10, WELL = 8, SOME = 4;   // сколько ударов в разминке, сколько отбить на отлично и сколько — на «уже неплохо»
const FAR = 11, CUE = 0.3;   // FAR — отошла настолько — передумала; CUE — за сколько секунд до удара вспыхивает знак

/** Начать: o — Гэн из жителей. */
export function startSpar(w, o, fast) {
  w.spar = { n: 0, good: 0, fast, x: o.x, z: o.z, end: 0 };
  const e = makeEnt(w, fast ? 'broomfast' : 'broom', o.x, o.z, o.f, 1, { as: 'gen', spar: true, soft: true, wait: 1, side: 1, chain: 0 }); e.home = [o.x, o.z]; w.ents.push(e);
}
export function clearSpar(w) { w.spar = null; w.ents = w.ents.filter((e) => !e.spar); }
/** Чем кончился удар метлой: считает sim.js. Рано поставленный клинок просто держит удар, поздний — пропускает. */
export function judged(w, o, how) {
  const G = w.spar; if (!G || G.end || o.friend || how === 'evade') return; G.n++; if (how === 'parry') G.good++; else emit(w, 'spar', { how: how === 'block' ? 'early' : 'late' });
}
/** Шаг разминки. Возвращает null, пока она идёт, 'left' — героиня ушла, иначе — сколько ударов отбито. */
export function stepSpar(w, l) {
  const G = w.spar, e = w.ents.find((q) => q.spar); if (!e || Math.hypot(l.x - G.x, l.z - G.z) > FAR || l.hp <= 0) { clearSpar(w); return 'left'; }
  const need = (e.chain ? FOES[e.kind].wind2 : FOES[e.kind].wind) - CUE; if (!G.fast && e.st === 'wind' && e.t >= need && e.t - STEP < need) emit(w, 'cue', { x: e.x, z: e.z });
  if (G.n < BLOWS) return null; if (!G.end) { for (const q of w.ents) if (isPlayer(q)) q.buf = null; set(e, 'idle'); e.wait = 99; } G.end += STEP; if (G.end < 1) return null; const good = G.good; clearSpar(w); return good;
}
