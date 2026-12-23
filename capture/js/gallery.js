// --- ГАЛЕРЕЯ: арты за победы в миссиях (главное меню → «Галерея») ---
// Арт открывается первой победой в миссии (звёзды в прогрессе кампании). Картинки — images/arts/<id миссии>.jpg,
// промпты для них — PERSONS.md, раздел «Арты». Нет файла — плитка «Арт скоро», игра не ломается.
// У боссов — большие праздничные арты (плитка шире). Под артом в просмотре — история (TEXT[id миссии].artLore).
import { MISSIONS, WORLDS } from "./missions.js";
import { loadProgress } from "./campaign.js";
import { actionButton, el, icon, keepFocus, worldTabs } from "./menu-kit.js";
import { TEXT } from "./texts.js";

export const ART_TITLES = {
  "forest-1": TEXT["forest-1"].artTitle,
  "forest-2": TEXT["forest-2"].artTitle,
  "forest-3": TEXT["forest-3"].artTitle,
  "forest-4": TEXT["forest-4"].artTitle,
  "forest-5": TEXT["forest-5"].artTitle,
  "forest-6": TEXT["forest-6"].artTitle,
  "desert-1": TEXT["desert-1"].artTitle,
  "desert-2": TEXT["desert-2"].artTitle,
  "desert-3": TEXT["desert-3"].artTitle,
  "desert-4": TEXT["desert-4"].artTitle,
  "desert-5": TEXT["desert-5"].artTitle,
  "desert-6": TEXT["desert-6"].artTitle,
  "winter-1": TEXT["winter-1"].artTitle,
  "winter-2": TEXT["winter-2"].artTitle,
  "winter-3": TEXT["winter-3"].artTitle,
  "winter-4": TEXT["winter-4"].artTitle,
  "winter-5": TEXT["winter-5"].artTitle,
  "winter-6": TEXT["winter-6"].artTitle,
  "winter-7": TEXT["winter-7"].artTitle,
  "factory-1": TEXT["factory-1"].artTitle,
  "factory-2": TEXT["factory-2"].artTitle,
  "factory-3": TEXT["factory-3"].artTitle,
  "factory-4": TEXT["factory-4"].artTitle,
  "factory-5": TEXT["factory-5"].artTitle,
  "factory-6": TEXT["factory-6"].artTitle,
  "xmas-1": TEXT["xmas-1"].artTitle,
  "xmas-2": TEXT["xmas-2"].artTitle,
  "xmas-3": TEXT["xmas-3"].artTitle,
  "xmas-4": TEXT["xmas-4"].artTitle,
  "xmas-5": TEXT["xmas-5"].artTitle,
  "xmas-6": TEXT["xmas-6"].artTitle,
  "glitch-1": TEXT["glitch-1"].artTitle,
  "glitch-2": TEXT["glitch-2"].artTitle,
  "glitch-3": TEXT["glitch-3"].artTitle,
  "glitch-4": TEXT["glitch-4"].artTitle,
  "glitch-5": TEXT["glitch-5"].artTitle,
  "glitch-6": TEXT["glitch-6"].artTitle,
  "glitch-7": TEXT["glitch-7"].artTitle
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

let shownWorld = 0; // какой мир открыт — помним, пока открыта игра

// Миры — вкладками, под ними плитки одного мира. Открытая плитка — кнопка: клик открывает арт во весь экран.
export function renderGallery(container) {
  const progress = loadProgress();
  const missionsOf = (world) => MISSIONS.filter((mission) => mission.world === world.id);
  const openedIn = (world) => missionsOf(world).filter((mission) => artUnlocked(mission.id, progress)).length;
  const tabs = el("div", "world-tabs shoulder-tabs", ...worldTabs(WORLDS.map((world, index) => ({
    index, id: world.id, title: world.title, dlc: world.dlc, locked: false
  })), shownWorld, (index) => {
    shownWorld = index;
    renderGallery(container);
  }, TEXT.ui["world.dlc"]));
  tabs.setAttribute("role", "tablist");
  const world = WORLDS[shownWorld];
  const grid = el("div", "gallery-grid", ...missionsOf(world).map((mission) => galleryTile(mission, artUnlocked(mission.id, progress))));
  const note = openedIn(world) < missionsOf(world).length ? el("p", "panel-about", TEXT.gallery.note) : null;
  keepFocus(container, () => container.replaceChildren(...[tabs, note, grid].filter(Boolean)));
}

function galleryTile(mission, unlocked) {
  const title = ART_TITLES[mission.id] || mission.title;
  const tile = document.createElement(unlocked ? "button" : "div");
  tile.className = "gallery-tile" + (mission.boss ? " boss" : "") + (unlocked ? "" : " locked");
  const caption = document.createElement("span");
  caption.className = "gallery-caption";
  if (!unlocked) {
    caption.append(icon("lock"), TEXT.gallery["galleryTile.1"](mission.title));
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
    soon.textContent = TEXT.gallery["fn.1"];
    tile.prepend(soon);
  }, { once: true });
  image.src = artPath(mission.id);
  tile.append(image, caption);
  tile.addEventListener("click", () => {
    if (!tile.classList.contains("missing")) openArt(mission, title);
  });
  return tile;
}

// --- Просмотр арта во весь экран: клик, Esc или B на геймпаде — закрыть; ← → (стрелки, крестовина, стик) — соседний арт ---
let viewer = null;
const OPEN_TILES = ".gallery-tile:not(.locked):not(.missing)";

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
  where.textContent = "«" + mission.title + "»" + (mission.boss ? TEXT.gallery["openArt.1"] : "");
  caption.append(strong, where);
  const lore = TEXT[mission.id] && TEXT[mission.id].artLore;
  if (lore) {
    const story = document.createElement("span");
    story.className = "art-viewer-lore";
    story.textContent = lore;
    caption.append(story);
  }
  const close = document.createElement("button");
  close.type = "button";
  close.className = "art-viewer-close";
  close.textContent = "✕";
  close.setAttribute("aria-label", TEXT.gallery["openArt.2"]);
  // Стрелки к соседним артам (если открыт не один); на геймпаде — LB / RB, подписи рядом со стрелками
  const step = (className, glyph, direction, label) => {
    const button = actionButton("art-viewer-step " + className, "", (event) => {
      event.stopPropagation();
      artStep(direction);
    }, icon(glyph));
    button.setAttribute("aria-label", label);
    return button;
  };
  const arrows = document.querySelectorAll(OPEN_TILES).length > 1
    ? [step("prev", "back", -1, TEXT.gallery.previous), step("next", "next", 1, TEXT.gallery.next)] : [];
  root.append(image, caption, close, ...arrows);
  root.addEventListener("click", () => closeArt());
  const key = (event) => {
    if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      closeArt();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      artStep(event.key === "ArrowLeft" ? -1 : 1);
    }
  };
  window.addEventListener("keydown", key, true);
  viewer = { root, key, focus: document.activeElement };
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add("visible"));
}

export function artOpen() {
  return Boolean(viewer);
}

// Соседний открытый арт (по кругу): закрыть этот и открыть следующую плитку — фокус встаёт на неё,
// и после закрытия просмотра геймпад окажется на последнем просмотренном арте.
export function artStep(step) {
  if (!viewer) return;
  const tiles = [...document.querySelectorAll(OPEN_TILES)];
  if (tiles.length < 2) return;
  const index = tiles.indexOf(viewer.focus);
  const next = tiles[(index + step + tiles.length) % tiles.length];
  closeArt();
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest" });
  next.click();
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
