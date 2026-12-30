// Командиры: по очереди зовут хозяйство, крепость и войско. Знают только то, что видит их команда, и действуют только приказами.
import { COMMANDERS, LEVELS } from '../../data/commanders.js';
import { BUILDINGS } from '../../data/rules.js';
import { MAPS } from '../../data/maps.js';
import { nearestOpen } from '../grid.js';
import { armyStep } from './army.js';
import { freshBrain } from './brain.js';
import { economyStep } from './economy.js';
import { fortStep, mendStep, ringPlan } from './fort.js';
import { say } from './talk.js';

const BEAT = 6;   // обзор пересчитывается раз в 6 шагов: командир думает в эти же шаги и видит свежее, в том числе после загрузки

/**
 * Что делает командир на этом шаге.
 * @param {number} tick - Шаг матча.
 * @param {number} side - Сторона: стороны не думают в один шаг.
 * @param {number} pause - Раз во сколько шагов решение.
 * @returns {'town'|'war'|null} Хозяйство, войско или ничего.
 */
export function turnAt(tick, side, pause) {
  const every = Math.max(2 * BEAT, Math.ceil(pause / BEAT) * BEAT), at = (((tick - side * BEAT) % every) + every) % every;
  return at === 0 ? 'town' : at === BEAT ? 'war' : null;
}

/** Всё, что модулям нужно знать о своей стороне на этом ходу. */
function context(w, side, { command, place }) {
  const s = w.s, me = s.sides[side], keep = w.keep(side); if (!keep) return null;
  const commander = COMMANDERS[me.who], own = s.buildings.filter((b) => b.side === side), men = s.units.filter((u) => u.side === side), has = {};
  for (const b of own) { has[b.kind] = (has[b.kind] ?? 0) + 1; if (b.kind === 'house' && !b.done) has.unbuiltHouse = true; }
  const ring = ringPlan(keep, commander.fort, w.grid.n);
  return {
    w, side, command, place, keep, commander, own, men, has, ring, reserved: ring.reserved, level: LEVELS[s.level], novice: s.level === 'easy', brain: me.brain,
    villagers: men.filter((u) => u.kind === 'villager'), cx: keep.x + BUILDINGS.keep.size / 2, cy: keep.y + BUILDINGS.keep.size / 2,
    door: nearestOpen(w.view(side).grid, keep.x + 2, keep.y + BUILDINGS.keep.size + 1.2), starts: MAPS[s.map].starts, want: { ...me.brain.want },
  };
}

/**
 * Собирает командиров.
 * @returns {(w: object, side: number, hands: { command: Function, place: Function }) => void} think для createMatch.
 */
export function createBots() {
  return function think(w, side, hands) {
    const me = w.s.sides[side], turn = turnAt(w.s.tick, side, LEVELS[w.s.level].pause);
    if (!me.brain) me.brain = freshBrain();
    if (!me.brain.hello) { me.brain.hello = true; say({ w, side, brain: me.brain }, 'hello'); }
    if (!turn) return;
    const ctx = context(w, side, hands); if (!ctx) return;
    if (turn === 'town') { economyStep(ctx); fortStep(ctx); mendStep(ctx); }
    else armyStep(ctx);
  };
}
