// Забег: три главы по четыре комнаты, сцены между ними. Только данные — ход забега ведёт sim.js.
import { TEXT } from './text.js';

export const ROOMS = 4;   // в главе: бой, бой, элита, босс
export const CHAPTERS = [
  { theme: 'yard', boss: 'tomoe', pool: ['swordsman', 'swordsman', 'archer'], elite: 'swordsman' },
  { theme: 'grove', boss: 'ito', pool: ['swordsman', 'archer', 'assassin', 'assassin'], elite: 'assassin', guest: 'oni' },
  { theme: 'castle', boss: 'shogun', pool: ['swordsman', 'archer', 'assassin', 'ronin', 'ronin'], elite: 'ronin', guest: 'kitsune' },
];
for (const c of CHAPTERS) c.name = TEXT.run.chapters[c.theme];
export const LAST = CHAPTERS.length * ROOMS;
/** Что за комната на глубине depth (с единицы). */
export const placeOf = (depth) => { const c = Math.min(CHAPTERS.length - 1, Math.floor((depth - 1) / ROOMS)), n = (depth - 1) % ROOMS; return { chapter: CHAPTERS[c], c, n, kind: n === ROOMS - 1 ? 'boss' : n === ROOMS - 2 ? 'elite' : 'fight' }; };

/** Реплики: [кто, что]. 'hero' — играющая героиня, у каждой свои слова. */
export const SCENES = TEXT.run.scenes;
/** Реплика i сцены id для героини kind: { who, text } или null, если сцена кончилась. */
export function lineOf(id, i, kind) { const l = SCENES[id]?.[i]; return l ? { who: l[0], text: typeof l[1] === 'string' ? l[1] : l[1][kind] } : null; }
