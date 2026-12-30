// Собирает рисунки игры в assets/: node art/build.mjs. С папкой вторым словом кладёт туда же лист для просмотра see.png.
import { Pic, wall } from './px.mjs';
import * as people from './people.mjs';
import * as ground from './ground.mjs';
import * as houses from './houses.mjs';
import { emblem } from './emblem.mjs';
import { files } from './machines.mjs';
const all = Object.entries({ ...people, ...ground, ...houses, ...files, emblem }).filter(([, v]) => v instanceof Pic), out = new URL('../assets/', import.meta.url), look = process.argv[2];
for (const [name, pic] of all) pic.save(new URL(`${name}.png`, out)); console.log(`Готово: ${all.length} рисунков`);
if (look) wall(all.filter(([n]) => !(process.argv[3] ?? '') || process.argv[3].split(',').includes(n)).map(([, v]) => v), 660, '#22384a', 6).scale(3).save(`${look}/see.png`);
