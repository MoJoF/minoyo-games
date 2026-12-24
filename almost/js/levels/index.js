// Уровни по порядку. Новый уровень: файл в этой папке, строка здесь и слова в texts.js (levels).
import { nobody } from './nobody.js';
import { yellow } from './yellow.js';
export const LEVELS = [yellow, nobody];
/** Номера уровней, с которых можно начать: пройденные, следующий за ними и те, что открыты сразу. */
export const ready = (open) => LEVELS.map((L, i) => i).filter((i) => i < open || LEVELS[i].free);
