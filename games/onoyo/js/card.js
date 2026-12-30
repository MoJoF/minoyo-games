// Карта памяти Onoyo: обложка и надписи. Сама карта (PNG с сохранением внутри) — общая для всех игр: папка /card.
import { makeCard as make } from '../../../card/draw.js';
import { TEXT } from './text.js';

export { HEAVY, chunk, crc, gameOf, seal, unseal } from '../../../card/png.js';

/** Готовый файл карты памяти: картинка с сохранением внутри. lines — что написать на этикетке, первая строка крупнее. */
export const makeCard = (code, lines, fileName) => make({ cover: 'icons/cover.webp', kind: TEXT.card.kind, size: TEXT.card.size, stripe: '#c2203a' }, code, lines, fileName);
