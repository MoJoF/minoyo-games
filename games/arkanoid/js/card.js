// --- КАРТА ПАМЯТИ: что из Арканоида лежит на карте. Окно и картинка — общие, папка /card ---
import { createCardWindow } from '../../../card/window.js';
import { WORLDS, LEVELS_PER_WORLD } from './levels/index.js';
import { packSave, readPack, putSave } from './storage.js';
import { dropPausedRun } from './game.js';

const total = (stars) => Object.values(stars).reduce((sum, n) => sum + n, 0);
const starsLine = (pack) => `Звёзд ${total(pack.save.stars)} из ${WORLDS.length * LEVELS_PER_WORLD * 3}`;

export const cardWindow = createCardWindow({
  game: 'ARKANOID',
  look: { cover: 'icons/cover.webp', size: 'Ёмкость: десять миров', stripe: '#6366f1' },
  main: 'btn', side: 'btn btn-secondary',
  read() {
    const pack = packSave();
    if (!pack) return null;
    // Самый дальний мир, где пройден хоть один уровень
    const world = Math.max(1, ...Object.keys(pack.save.stars).map(id => parseInt(id, 10)));
    return { text: JSON.stringify(pack), lines: [`Мир ${world}. ${WORLDS[world - 1].name}`, starsLine(pack)], tag: `world-${world}` };
  },
  parse: readPack,
  about: starsLine,
  write(pack) {
    if (!putSave(pack)) return false;
    dropPausedRun();
    return true;
  }
});
