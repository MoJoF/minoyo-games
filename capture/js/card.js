// --- КАРТА ПАМЯТИ: что из The Capture лежит на карте ---
// Окно, картинка и код переноса — общие для игр сайта, папка /card. На карту идёт прогресс кампании и выбор в меню
// (имя, танк, правила). Громкость, чёткость, автоприцел и игроки у экрана — дело устройства, их не переносим.
import { createCardWindow } from "../../card/window.js";
import { MISSIONS, WORLDS } from "./missions.js";
import { TEXT } from "./texts.js";

// Имя в сохранении → где лежит в браузере
const KEYS = { campaign: "capture.campaign", side: "capture.side", relics: "capture.relics", kills: "capture.kills", dialogs: "capture.dialogs", settings: "capture.settings" };
const PROGRESS = ["campaign", "side", "relics", "kills"]; // пусто здесь — сохранять нечего

const isMap = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isWord = (value) => typeof value === "string" && /^[\w-]{1,40}$/.test(value);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
// Оставить только понятные записи: код могли испортить по дороге
const keep = (map, fits) => Object.fromEntries(Object.entries(isMap(map) ? map : {}).filter(([key, value]) => isWord(key) && key !== "__proto__" && fits(value)));

function stored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    return null;
  }
}

function clean(from) {
  const settings = isMap(from.settings) ? from.settings : {};
  const chosen = keep(settings, isWord);
  if (typeof settings.name === "string") chosen.name = settings.name.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 16);
  if (isMap(settings.goalsByMode)) chosen.goalsByMode = Object.fromEntries(Object.entries(keep(settings.goalsByMode, isMap)).map(([mode, goals]) => [mode, keep(goals, isCount)]));
  if (isMap(settings.squad)) chosen.squad = { mode: settings.squad.mode, slots: Array.isArray(settings.squad.slots) ? settings.squad.slots.slice(0, 8) : [] };
  return {
    v: 1,
    campaign: keep(from.campaign, (stars) => isCount(stars) && stars <= 3),
    side: keep(from.side, (ids) => Array.isArray(ids) && ids.every(isWord)),
    relics: keep(from.relics, (found) => found === true),
    kills: Object.fromEntries(Object.entries(keep(from.kills, isMap)).map(([world, byType]) => [world, keep(byType, isCount)])),
    dialogs: keep(from.dialogs, () => true),
    settings: chosen
  };
}

function read() {
  const save = clean(Object.fromEntries(Object.entries(KEYS).map(([name, key]) => [name, stored(key)])));
  if (PROGRESS.every((name) => !Object.keys(save[name]).length)) return null;
  // На этикетке — последняя пройденная миссия
  const last = MISSIONS.filter((mission) => save.campaign[mission.id] > 0).pop() || MISSIONS[0];
  const world = WORLDS.find((candidate) => candidate.id === last.world);
  return { text: JSON.stringify(save), lines: [(world ? world.title + " · " : "") + "«" + last.title + "»", about(save)], tag: last.id };
}

function parse(text) {
  try {
    const save = JSON.parse(text);
    return isMap(save) && save.v === 1 && isMap(save.campaign) ? clean(save) : null;
  } catch (error) {
    return null;
  }
}

function about(save) {
  const stars = Object.values(save.campaign).reduce((sum, count) => sum + count, 0);
  return TEXT.ui["card.about"](stars, Object.keys(save.relics).length);
}

let loaded = false;
// Карту вставили: страницу надо открыть заново, чтобы меню прочитало новое сохранение
export const cardLoaded = () => loaded;

function write(save) {
  const before = Object.values(KEYS).map((key) => [key, localStorage.getItem(key)]);
  try {
    for (const [name, key] of Object.entries(KEYS)) localStorage.setItem(key, JSON.stringify(save[name]));
    loaded = true;
    return true;
  } catch (error) {
    // Место кончилось на полпути — возвращаем всё как было
    try {
      for (const [key, value] of before) value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
    } catch (failure) { /* хранилище закрыто совсем */ }
    return false;
  }
}

export const cardWindow = createCardWindow({
  game: "CAPTURE",
  look: { cover: "/capture/icons/cover.webp", size: TEXT.ui["card.size"], stripe: "#227db9" },
  main: "button", side: "button quiet",
  read, parse, about, write
});
