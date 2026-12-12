// --- ГАЛЕРЕЯ: арты за победы в миссиях (главное меню → «Галерея») ---
// Арт открывается первой победой в миссии (звёзды в прогрессе кампании). Картинки — images/arts/<id миссии>.jpg,
// промпты для них — PERSONS.md, раздел «Арты». Нет файла — плитка «Арт скоро», игра не ломается.
// У боссов — большие праздничные арты (плитка шире).
import { MISSIONS, WORLDS } from "./missions.js";
import { loadProgress } from "./campaign.js";

export const ART_TITLES = {
  "forest-1": "Пирожки из Берёзовки",
  "forest-2": "Опилки и самовар",
  "forest-3": "Встреча у брода",
  "forest-4": "Это был манёвр!",
  "forest-5": "Знамя на запчасти",
  "forest-6": "Пикник на Дредноуте",
  "desert-1": "Перо Сойки",
  "desert-2": "Проигранный спор",
  "desert-3": "Вода в Трёх Пальмах",
  "desert-4": "Костёр в каньоне",
  "desert-5": "Ветер и шарфы",
  "desert-6": "Сойка дома",
  "winter-1": "Чай из термоса Бурого",
  "winter-2": "Хоккей на танках",
  "winter-3": "Рассвет у зимовья",
  "winter-4": "Трофейный снегоход",
  "winter-5": "С горки на антенне",
  "winter-6": "Сияние над «Полюсом»",
  "factory-1": "Папина гайка",
  "factory-2": "Кронверк видит солнце",
  "factory-3": "Перфокарта-ледянка",
  "factory-4": "Спасибо под радугой",
  "factory-5": "Шляпа под прессом",
  "factory-6": "Блины на «Горне»",
  "xmas-1": "Ёлка зажглась",
  "xmas-2": "Второй петушок",
  "xmas-3": "Упаковка подарков",
  "xmas-4": "Рисунок для Искры",
  "xmas-5": "Какао на холме",
  "xmas-6": "Колокольчик к чаю",
  "glitch-1": "Сердечко из луча",
  "glitch-2": "Танки умеют прыгать",
  "glitch-3": "Сёрфинг на ленте",
  "glitch-4": "Кружка с отбитой ручкой",
  "glitch-5": "Восьмибитное «дай пять»",
  "glitch-6": "Бутерброды для отладчика",
  "glitch-7": "Проснулись"
};

const UNLOCK_ALL = typeof location !== "undefined" && new URLSearchParams(location.search).get("unlock") === "all";

export function artPath(missionId) {
  return "images/arts/" + missionId + ".jpeg";
}

function artUnlocked(missionId, progress) {
  return UNLOCK_ALL || (progress[missionId] || 0) > 0;
}

// Сколько артов открыто — подпись под кнопкой «Галерея» на заставке.
export function galleryCount() {
  const progress = loadProgress();
  const open = MISSIONS.filter((mission) => artUnlocked(mission.id, progress)).length;
  return { open, total: MISSIONS.length };
}

// Плитки по мирам в container. Открытая плитка — кнопка: клик открывает арт во весь экран.
export function renderGallery(container) {
  const progress = loadProgress();
  const sections = WORLDS.map((world) => {
    const missions = MISSIONS.filter((mission) => mission.world === world.id);
    const section = document.createElement("section");
    section.className = "gallery-world";
    const head = document.createElement("h3");
    const opened = missions.filter((mission) => artUnlocked(mission.id, progress)).length;
    head.textContent = (world.dlc ? "DLC · " : "") + world.title + " · " + opened + "/" + missions.length;
    const grid = document.createElement("div");
    grid.className = "gallery-grid";
    for (const mission of missions) grid.append(galleryTile(mission, artUnlocked(mission.id, progress)));
    section.append(head, grid);
    return section;
  });
  container.replaceChildren(...sections);
}

function galleryTile(mission, unlocked) {
  const title = ART_TITLES[mission.id] || mission.title;
  const tile = document.createElement(unlocked ? "button" : "div");
  tile.className = "gallery-tile" + (mission.boss ? " boss" : "") + (unlocked ? "" : " locked");
  const caption = document.createElement("span");
  caption.className = "gallery-caption";
  if (!unlocked) {
    caption.textContent = "🔒 Пройди «" + mission.title + "»";
    tile.append(caption);
    return tile;
  }
  tile.type = "button";
  caption.textContent = title;
  const image = document.createElement("img");
  image.alt = title;
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => {
    image.remove();
    tile.classList.add("missing");
    const soon = document.createElement("span");
    soon.className = "gallery-soon";
    soon.textContent = "Арт скоро";
    tile.prepend(soon);
  }, { once: true });
  image.src = artPath(mission.id);
  tile.append(image, caption);
  tile.addEventListener("click", () => {
    if (!tile.classList.contains("missing")) openArt(mission, title);
  });
  return tile;
}

// --- Просмотр арта во весь экран: клик, Esc или B на геймпаде — закрыть ---
let viewer = null;

function openArt(mission, title) {
  closeArt();
  const root = document.createElement("div");
  root.className = "art-viewer";
  root.setAttribute("role", "dialog");
  const image = document.createElement("img");
  image.src = artPath(mission.id);
  image.alt = title;
  const caption = document.createElement("p");
  caption.className = "art-viewer-caption";
  const strong = document.createElement("strong");
  strong.textContent = title;
  const where = document.createElement("small");
  where.textContent = "«" + mission.title + "»" + (mission.boss ? " · босс мира" : "");
  caption.append(strong, where);
  const close = document.createElement("button");
  close.type = "button";
  close.className = "art-viewer-close";
  close.textContent = "✕";
  close.setAttribute("aria-label", "Закрыть");
  root.append(image, caption, close);
  root.addEventListener("click", () => closeArt());
  const key = (event) => {
    if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      closeArt();
    }
  };
  window.addEventListener("keydown", key, true);
  viewer = { root, key, focus: document.activeElement };
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add("visible"));
}

// true — арт был открыт и закрыт (для «Назад»: сначала закрыть просмотр, потом галерею).
export function closeArt() {
  if (!viewer) return false;
  window.removeEventListener("keydown", viewer.key, true);
  viewer.root.remove();
  if (viewer.focus && viewer.focus.focus) viewer.focus.focus({ preventScroll: true });
  viewer = null;
  return true;
}
