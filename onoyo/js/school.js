// Обучение управлению: двор храма, Гэн с метлой и соломенное чучело. Одиннадцать коротких уроков, каждый — одно действие.
// w.school = { i — какой урок идёт, n — сколько уже сделано, ok — сколько секунд горит «верно», dodged, hit — чем кончился последний замах Гэна }.
// Жизней здесь не отнимают, поэтому проиграть нельзя. Слова Гэна и подсказки — раздел school в text.js.
import { STEP, emit, isPlayer, makeEnt, set } from './sim.js';
import { lerpAng } from './math.js';
import { FOES } from './foes.js';
import { TEXT } from './text.js';

/** Уроки по порядку: сколько раз (метров, радиан) надо сделать; blow — Гэн бьёт метлой; key — какая кнопка на телефоне нужна. */
export const LESSONS = [
  { id: 'go', need: 4 }, { id: 'run', need: 9 }, { id: 'look', need: 1.4 }, { id: 'hit', need: 3, key: 'atk' }, { id: 'skill', need: 1, key: 'skill' }, { id: 'ult', need: 1, key: 'ult' },
  { id: 'dodge', need: 2, blow: true, key: 'dodge' }, { id: 'block', need: 2, blow: true, key: 'block' }, { id: 'parry', need: 2, blow: true, key: 'block' }, { id: 'eat', need: 1, key: 'heal' }, { id: 'talk', need: 1, key: 'atk' },
];
const GEN = [-2.7, 3.1], STRAW = [2.8, 2.8], REST = 1.25, CUE = 0.3;   // где стоят Гэн и чучело, сколько горит «верно», за сколько секунд до удара вспыхивает знак
export const lesson = (w) => LESSONS[w.school.i];

/** Поставить во двор Гэна и чучело; w — новый мир с одной героиней. */
export function openSchool(w) {
  const h = w.ents.find(isPlayer); Object.assign(h, { pips: true, maxHp: 5, hp: 5, rice: 3 });
  w.ents.push(makeEnt(w, 'broom', ...GEN, 1.2, 1, { as: 'gen', spar: true, soft: true, calm: true, wait: 1, side: 1, chain: 0 }), makeEnt(w, 'straw', ...STRAW, -0.5, FOES.straw.hp, { wait: 9, side: 1, chain: 0 }));
  w.school = { i: 0, n: 0, ok: 0, dodged: false, hit: false }; return w;
}
/** Чем кончился удар метлой: считает sim.js. */
export function taught(w, o, how) {
  const S = w.school, id = lesson(w)?.id; if (S.ok || how === 'evade') return; S.hit = true; if (how === 'hit' && o.st === 'block') { emit(w, 'spar', { how: 'away' }); return; }   // блок держит, да не с той стороны
  if (id === 'block' && (how === 'block' || how === 'parry')) S.n++;
  if (id === 'parry') { if (how === 'parry') S.n++; else emit(w, 'spar', { how: how === 'block' ? 'early' : 'late' }); }
}
/** Следующий урок: сделан этот или его пропустили. */
export function nextLesson(w) {
  const S = w.school, h = w.ents.find(isPlayer); Object.assign(S, { i: S.i + 1, n: 0, ok: 0, dodged: false, hit: false }); h.hint = null; const L = lesson(w); if (!L) { emit(w, 'schooled', {}); return; }
  if (L.id === 'skill') h.cd = 0; if (L.id === 'ult') h.ult = 100; if (L.id === 'eat') { h.hp = 2; h.rice = 3; }
}
export function stepSchool(w, inputs) {
  const S = w.school, h = w.ents.find(isPlayer), gen = w.ents.find((e) => e.spar), straw = w.ents.find((e) => e.kind === 'straw'), L = lesson(w), I = inputs[h.player] || {};
  straw.hp = straw.maxHp; [straw.x, straw.z] = STRAW; if (!L) { gen.calm = true; return; }
  gen.calm = !L.blow || S.ok > 0; if (gen.calm && L.id !== 'talk') { gen.x += (GEN[0] - gen.x) * 0.03; gen.z += (GEN[1] - gen.z) * 0.03; }
  if (S.ok) { S.ok += STEP; if (S.ok > REST && !['ult', 'iai', 'eat'].includes(h.st)) nextLesson(w); return; }
  if (h.st === 'block' && !gen.calm && (I.aim ?? null) === null && !I.mx && !I.mz) h.f = lerpAng(h.f, Math.atan2(gen.x - h.x, gen.z - h.z), 0.25);   // без мыши сама встаёт к Гэну лицом
  const v = Math.hypot(h.vx, h.vz), did = (st) => h.st === st && h.t <= STEP * 1.5;
  switch (L.id) {
    case 'go': if (h.st === 'move') S.n += v * STEP; break;
    case 'run': if (h.st === 'move' && I.run && v > 3) S.n += v * STEP; break;
    case 'look': S.n += I.look || 0; break;
    case 'hit': if (did('attack')) S.n++; break;
    case 'skill': if (did('iai')) S.n++; break;
    case 'ult': h.ult = Math.max(h.ult, h.st === 'ult' ? 0 : 100); if (h.st === 'ult') S.n++; break;
    case 'dodge': {   // метла прошла мимо, потому что героиня отскочила
      if (h.st === 'dodge' && ['wind', 'strike'].includes(gen.st)) S.dodged = true;
      if (gen.st === 'rest' && gen.t <= STEP * 1.5) { if (S.dodged && !S.hit) S.n++; S.dodged = S.hit = false; }
      break;
    }
    case 'eat': if (did('eat')) S.n++; else if (h.hp >= h.maxHp) h.hp = 2; break;
    case 'talk': h.hint = Math.hypot(h.x - gen.x, h.z - gen.z) < 2.3 ? { x: gen.x, z: gen.z, k: 'folk', label: TEXT.school.talk } : null; if (h.hint && I.use) S.n++; break;
    default:
  }
  if ((L.id === 'dodge' || L.id === 'parry') && gen.st === 'wind' && gen.t >= FOES.broom.wind - CUE && gen.t - STEP < FOES.broom.wind - CUE) emit(w, 'cue', { x: gen.x, z: gen.z });
  if (S.n >= L.need - 0.001) { S.n = L.need; S.ok = STEP; h.hint = null; emit(w, 'learnt', { x: h.x, z: h.z }); if (gen.st !== 'idle') set(gen, 'idle'); }
}
