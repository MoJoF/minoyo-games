// Уровни по порядку. Новый уровень: файл в этой папке, строка здесь и слова в texts.js (levels).
import { camp } from './camp.js';
import { circus } from './circus.js';
import { clouds } from './clouds.js';
import { dark } from './dark.js';
import { nobody } from './nobody.js';
import { district } from './district.js';
import { garage } from './garage.js';
import { lake } from './lake.js';
import { meadow } from './meadow.js';
import { pools } from './pools.js';
import { road } from './road.js';
import { school } from './school.js';
import { snow } from './snow.js';
import { station } from './station.js';
import { wheat } from './wheat.js';
import { yellow } from './yellow.js';
export const LEVELS = [yellow, station, garage, pools, wheat, meadow, camp, school, road, dark, snow, circus, lake, clouds, district, nobody];
/** Последний уровень истории; дальше в списке — отдельные места. */
export const LAST = LEVELS.length - 2;
/** Пока игра в разработке, открыты все места сразу. Поставь false — и они будут открываться по одному. */
export const OPEN_ALL = true;
/** Номера уровней, с которых можно начать: пройденные, следующий за ними и те, что открыты сразу. */
export const ready = (open, all = OPEN_ALL) => LEVELS.map((L, i) => i).filter((i) => all || i < open || LEVELS[i].free);
