// --- МИРЫ И УРОВНИ ---
// 10 миров по 20 уровней. Последний уровень миров 2–10 — босс.
// Символы карт описаны в config.js (BRICK_TYPES).
import w01 from './w01-start.js';
import w02 from './w02-retro.js';
import w03 from './w03-anime.js';
import w04 from './w04-space.js';
import w05 from './w05-gaming.js';
import w06 from './w06-cinema.js';
import w07 from './w07-ocean.js';
import w08 from './w08-fantasy.js';
import w09 from './w09-internet.js';
import w10 from './w10-cyber.js';

export const LEVELS_PER_WORLD = 20;

export const WORLDS = [w01, w02, w03, w04, w05, w06, w07, w08, w09, w10];

// Уровень без своего акцентного цвета берёт цвет мира
WORLDS.forEach(world => {
  world.levels.forEach(level => {
    if (!level.accent) level.accent = world.accent;
  });
});
