// Язык интерфейса. Слова лежат в texts.js, здесь только выбор и поиск по ключу.
import { TEXTS } from '../texts.js';

const KEY = 'yopix-lang';

/**
 * Выбирает язык: сохранённый человеком, иначе первый знакомый из языков браузера, иначе английский.
 * @param {string | null} saved что выбрал человек
 * @param {readonly string[]} wanted языки браузера по порядку
 * @returns {string} код языка из TEXTS
 */
export function pickLanguage(saved, wanted) {
  const codes = [saved, ...wanted].filter(Boolean).map((code) => code.slice(0, 2).toLowerCase());
  return codes.find((code) => Object.hasOwn(TEXTS, code)) ?? 'en';
}

/**
 * Находит текст и подставляет значения.
 * @param {object} words тексты одного языка
 * @param {string} path путь через точку: 'tools.pencil'
 * @param {object} values что подставить вместо {имя}
 * @returns {string | undefined}
 */
export function lookup(words, path, values = {}) {
  const found = path.split('.').reduce((at, key) => at?.[key], words);
  return typeof found === 'string' ? found.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) : undefined;
}

let language = 'en';

/** Включает язык при запуске. */
export function startLanguage() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* хранилище закрыто настройками браузера: берём язык браузера */ }
  language = pickLanguage(saved, navigator.languages ?? [navigator.language]);
  document.documentElement.lang = language;
}

/** Меняет язык. Страница перезапускается: так не остаётся слов на прежнем языке. */
export function setLanguage(code) {
  localStorage.setItem(KEY, code);
  location.reload();
}

export const currentLanguage = () => language;

/** Текст по ключу. Нет перевода: английский. Нет и его: сам ключ, чтобы пропажу было видно. */
export function t(path, values) {
  return lookup(TEXTS[language], path, values) ?? lookup(TEXTS.en, path, values) ?? path;
}

/** Есть ли текст с таким ключом. */
export const hasText = (path) => lookup(TEXTS.en, path) !== undefined;
