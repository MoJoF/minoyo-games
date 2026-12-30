// Сохранения истории: три места на этом устройстве и перенос на другое — длинным кодом, который копируют и вставляют.
// Код — это сжатый текст сохранения (saveOf из story.js) буквами, которые не портит ни одна переписка.
import { codec } from '../../../card/code.js';
import { readSave } from './story.js';

export const SLOTS = 3, MARK = 'ONOYO1.', PLAIN = 'ONOYO0.';   // PLAIN — без сжатия: для браузеров, которые его не умеют
const CODE = codec('ONOYO');
/** Имя, под которым место i лежит в браузере. У первого оно то же, что и до появления мест. */
export const slotKey = (i) => 'story' + (i || '');

export const toCode = CODE.toCode;
/** Сохранение из кода или null, если код чужой, обрезан или испорчен. Пробелы и переносы строк не мешают. */
export async function fromCode(code) { const text = await CODE.fromCode(code); try { return text === null ? null : readSave(text); } catch { return null; } }
