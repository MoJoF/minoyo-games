// Достижения: что за них считается и сколько уже накоплено. Без браузера; слова — TEXT.feats, окно и список — medals.js.
// Живут отдельно от сохранений: новая история и смена места их не трогают.
import { FOES } from './foes.js';
import { alive, isPlayer } from './sim.js';
import { roomOf } from './level.js';
import { PLACES } from './places.js';
import { homeAt } from './homes.js';

/** kind — рисунок: tale, fight, road или hide (скрытое). need — сколько накопить, quest — за какое задание даётся. Порядок — как в списке. */
export const FEATS = {
  flame: { kind: 'tale' }, knock: { kind: 'tale', quest: 'gatekeeper' }, curtain: { kind: 'tale', quest: 'curtain' }, party: { kind: 'tale' }, dawn: { kind: 'tale' }, ends: { kind: 'tale', need: 3 },
  candle: { kind: 'tale', quest: 'hundred' }, noon: { kind: 'tale', quest: 'lastlight' }, year: { kind: 'tale', quest: 'oldyear' }, lamps: { kind: 'tale', need: Object.keys(PLACES).length }, kind: { kind: 'tale', need: 10 }, busy: { kind: 'tale', need: 50 },
  ding: { kind: 'fight' }, choir: { kind: 'fight', need: 100 }, draught: { kind: 'fight', need: 50 }, street: { kind: 'fight', need: 100 }, legend: { kind: 'fight', need: 1000 }, bulk: { kind: 'fight' }, clean: { kind: 'fight' }, edge: { kind: 'fight' }, again: { kind: 'fight' },
  run: { kind: 'fight' }, every: { kind: 'fight', need: 4 }, tide: { kind: 'fight' }, side: { kind: 'fight', need: 30 },
  pupil: { kind: 'road' }, broom: { kind: 'road' }, snacks: { kind: 'road', need: 10 }, guest: { kind: 'road', need: 15 }, reader: { kind: 'road', need: 15 }, purse: { kind: 'road', need: 30 }, luck: { kind: 'road', need: 5 },
  pup: { kind: 'road', quest: 'pup' }, cats: { kind: 'road', quest: 'cats' }, goat: { kind: 'road', quest: 'goat' }, snow: { kind: 'road', need: 5 },
  fall: { kind: 'hide' }, jingle: { kind: 'hide' }, creak: { kind: 'hide' }, still: { kind: 'hide' },
};
const BULK = 5, WAVE = 10, STILL = 3600, OFTEN = 90;   // врагов одной ультой; волна; шагов без движения; раз во сколько шагов смотреть на историю
const size = (v) => (v && typeof v === 'object' ? Object.keys(v).length : v || 0);

/** Прочитать запомненное; чужое и испорченное пропускаем. */
export function openFeats(text) {
  const F = { got: {}, n: {} }; let t = null; try { t = JSON.parse(text); } catch { /* ещё ничего нет */ }
  for (const id in FEATS) { const g = t?.got?.[id], n = t?.n?.[id]; if (Number.isFinite(g)) F.got[id] = g; if (Number.isFinite(n) || (n && typeof n === 'object' && !Array.isArray(n))) F.n[id] = n; } return F;
}
export const gained = (F) => Object.keys(FEATS).filter((id) => F.got[id]).length;
/** Сколько накоплено: [сейчас, надо] или null, если копить нечего. */
export const progress = (F, id) => (FEATS[id].need ? [F.got[id] ? FEATS[id].need : Math.min(size(F.n[id]), FEATS[id].need), FEATS[id].need] : null);

/**
 * Шаг наблюдения: F — запомненное, S — память об этом бое (в новом мире — новый объект), events — что случилось за шаг, mine — места игроков за этим устройством.
 * Возвращает имена новых достижений. S.dirty — пора записать.
 */
export function watch(F, S, w, events, mine) {
  const out = [], win = (id) => { if (!F.got[id]) { F.got[id] = Date.now(); S.dirty = true; out.push(id); } };
  const put = (id, v) => { if (F.got[id] || size(v) === size(F.n[id])) return; F.n[id] = v; S.dirty = true; if (size(v) >= FEATS[id].need) win(id); }, add = (id) => put(id, size(F.n[id]) + 1), mark = (id, key) => put(id, { ...(typeof F.n[id] === 'object' ? F.n[id] : {}), [key]: 1 });
  const us = w.ents.filter((e) => isPlayer(e) && !e.friend), me = us.filter((e) => mine.includes(e.player)), T = w.tale;
  for (const e of me) if (e.st !== 'ult') delete (S.ult ||= {})[e.player];
  for (const e of events) {
    const my = mine.includes(e.by);
    switch (e.type) {
      case 'parry': if (my) { win('ding'); add('choir'); } break;
      case 'evade': if (my) add('draught'); break;
      case 'eat': if (my) add('snacks'); break;
      case 'snowback': if (my) add('snow'); break;
      case 'die': if (!my || e.hero) break; add('street'); add('legend'); if (us.length > 1) add('side'); if (me.some((h) => h.player === e.by && h.st === 'ult') && ((S.ult ||= {})[e.by] = (S.ult[e.by] || 0) + 1) >= BULK) win('bulk'); break;
      case 'wave': if (w.mode === 'waves' && e.n >= WAVE) win('tide'); break;
      case 'won': win('run'); for (const h of me) mark('every', h.kind); break;
      case 'over': if (!w.won && w.mode !== 'school') win('fall'); break;
      case 'again': win('again'); break;
      case 'schooled': if (!w.school?.skips) win('pupil'); break;
      case 'jingle': case 'creak': win(e.type); break;
      case 'lit': win('flame'); break;
      case 'quest': if (e.what === 'done') for (const id in FEATS) if (FEATS[id].quest === e.id) win(id); break;
      case 'shine': if (e.final) { win('dawn'); mark('ends', e.final); } break;
      default:
    }
  }
  // бой с боссом: задели ли нас и чем он кончился
  const foes = w.ents.filter((e) => !isPlayer(e) && FOES[e.kind]?.boss), up = foes.filter((e) => alive(e) && !e.kneel && !e.sleep && !e.calm), hp = {};
  if (up.length) { S.boss ||= { t: 0, hurt: false }; S.boss.t++; } for (const h of me) { hp[h.id] = h.hp; if (S.boss && S.hp && h.hp < S.hp[h.id]) S.boss.hurt = true; } S.hp = hp;
  if (S.boss && !up.length) { const live = me.filter(alive); if (live.length && S.boss.t > 180 && foes.some((e) => e.kneel || !alive(e))) { if (!S.boss.hurt) win('clean'); if (live.some((h) => (h.pips ? h.hp === 1 : h.hp <= h.maxHp * 0.15))) win('edge'); } S.boss = null; }
  if (!T) return out;
  // стоять и ничего не делать
  const h = me[0]; S.still = h && me.length === 1 && w.phase === 'fight' && !up.length && S.at === `${h.x}|${h.z}|${h.f}` && h.st === 'idle' ? (S.still || 0) + 1 : 0; if (h) S.at = `${h.x}|${h.z}|${h.f}`; if (S.still >= STILL) win('still');
  // остальное видно по самой истории; у гостьи она чужая, ей хватает событий
  S.n = (S.n || 0) + 1; if (S.n % OFTEN !== 1) return out;
  if (h && w.room) { const R = roomOf(w.room), H = homeAt(R, h.x, h.z); if (H) mark('guest', `${T.place}${H.i}`); }
  if (w.ghost) return out;
  for (const id in FEATS) if (FEATS[id].quest && T.q[FEATS[id].quest] === -1) win(id);
  const lamps = Object.keys(PLACES).filter((id) => T.lit[id]).length; if (lamps) win('flame'); best('lamps', lamps); best('kind', T.mem.length); best('busy', T.mem.length); best('purse', T.items.mon || 0); best('luck', T.f.luck || 0); best('reader', Object.keys(T.heard).filter((k) => /^(note|took):/.test(k)).length);
  if (T.party.length > 3) win('party'); if (T.f.sparWell) win('broom'); if (T.f.final) { win('dawn'); mark('ends', T.f.final); } return out;
  function best(id, n) { if (n > size(F.n[id])) put(id, n); }
}
