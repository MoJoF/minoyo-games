// --- ГАРАЖ: корпус, пушка и модуль — карточками, рядом — танк, как он выглядит в бою ---
// Один экран на всех: свой танк в меню, танки игроков у этого экрана (js/couch.js) и снаряжение на паузе.
// Кто открыт и что делать с выбором, решает js/ui.js: tank = { key, name, color, dot, values: { hull, weapon, module },
// fixed: { hull, weapon, module }, note, apply(patch) }.
import { HULLS, HULL_IDS } from "./config.js";
import { WEAPONS, WEAPON_IDS } from "./weapons.js";
import { MODULES, MODULE_IDS } from "./modules.js";
import { MODULE_REWARDS, loadProgress, moduleLocked } from "./campaign.js";
import { drawTankPreview } from "./render.js";
import { actionButton, el, icon, keepFocus } from "./menu-kit.js";
import { TEXT } from "./texts.js";

const PARTS = [
  { id: "hull", ids: HULL_IDS, defs: HULLS, fallback: "medium" },
  { id: "weapon", ids: WEAPON_IDS, defs: WEAPONS, fallback: "smoke" },
  { id: "module", ids: MODULE_IDS, defs: MODULES, fallback: "dash" }
];
let opened = "hull"; // какая вкладка открыта — запоминаем, пока открыта игра

// Танк картинкой: width × height — в CSS-пикселях, рисуем вдвое чётче
export function tankCanvas(values, { color = 0, width = 72, height = 62, zoom = 1, className = "" } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  canvas.className = "tank-canvas" + (className ? " " + className : "");
  canvas.setAttribute("aria-hidden", "true");
  drawTankPreview(canvas, { hull: values.hull, weapon: values.weapon, color, zoom });
  return canvas;
}

// «Средний · Смока · » Рывок» — одной строкой
export function tankSummary(values) {
  const module = MODULES[values.module];
  return [
    (HULLS[values.hull] || HULLS.medium).label,
    (WEAPONS[values.weapon] || WEAPONS.smoke).label,
    module ? module.label : ""
  ].filter(Boolean).join(" · ");
}

// Урон в секунду вместе с перезарядкой: по числам самой пушки, чтобы полоска не врала после правок баланса
function weaponPower(weapon) {
  const interval = weapon.fastInterval || weapon.interval;
  const magazine = weapon.magazine;
  const cycle = magazine * interval + weapon.reload + (weapon.heat ? 1 / weapon.heat.cool : 0) + (weapon.charge || 0);
  return weapon.damage * (weapon.pellets || 1) * magazine / cycle;
}

const best = (defs, ids, read) => Math.max(...ids.map((id) => read(defs[id])));
const STATS = {
  hull: [
    ["health", (hull) => hull.health, (hull) => String(hull.health)],
    ["speed", (hull) => hull.speed, null]
  ],
  weapon: [
    ["power", weaponPower, null],
    ["range", (weapon) => weapon.range, null]
  ],
  module: []
};

function statBars(part, id) {
  const def = part.defs[id];
  return STATS[part.id].map(([name, read, show]) => {
    const share = Math.max(0.06, read(def) / best(part.defs, part.ids, read));
    const fill = el("i");
    fill.style.width = Math.round(share * 100) + "%";
    return el("div", "stat", el("span", "", TEXT.garage[name]), el("span", "stat-bar", fill), show ? el("b", "", show(def)) : null);
  });
}

function partCard(tank, part, id, progress) {
  const def = part.defs[id];
  const active = tank.values[part.id] === id;
  const locked = part.id === "module" && moduleLocked(id, progress);
  let picture;
  if (part.id === "module") picture = el("span", "module-glyph", locked ? icon("lock") : def.icon);
  else picture = tankCanvas({ ...tank.values, [part.id]: id }, { color: tank.color, width: 114, height: 84, zoom: 1.4 });
  const card = actionButton("garage-card" + (active ? " selected" : "") + (locked ? " locked" : ""), part.id + "-" + id,
    () => !active && tank.apply({ [part.id]: id }), picture, el("strong", "", def.label),
    locked ? el("small", "", MODULE_REWARDS[id].text) : null);
  card.setAttribute("aria-pressed", String(active));
  card.disabled = locked;
  return card;
}

export function renderGarage(root, tank) {
  const part = PARTS.find((candidate) => candidate.id === opened);
  const fixed = Boolean(tank.fixed && tank.fixed[part.id]);
  const chosen = part.defs[tank.values[part.id]] ? tank.values[part.id] : part.fallback;
  const def = part.defs[chosen];
  keepFocus(root, () => {
    const about = el("div", "garage-about", el("h3", "", def.label), el("p", "", def.description), ...statBars(part, chosen));
    const stage = el("div", "garage-stage",
      el("div", "garage-podium", tankCanvas(tank.values, { color: tank.color, width: 210, height: 170 })), about);
    const tabs = el("div", "segmented shoulder-tabs");
    tabs.setAttribute("role", "tablist");
    for (const entry of PARTS) {
      const active = entry.id === opened;
      const tab = actionButton("segment" + (active ? " active" : ""), "part-" + entry.id, () => {
        opened = entry.id;
        renderGarage(root, tank);
      }, TEXT.garage[entry.id]);
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(active));
      tabs.append(tab);
    }
    const progress = loadProgress();
    const cards = el("div", "garage-cards " + part.id, ...part.ids.map((id) => partCard(tank, part, id, progress)));
    if (fixed) for (const card of cards.children) card.disabled = true;
    root.replaceChildren(stage, el("div", "garage-shelf", tabs,
      fixed || tank.note ? el("p", "garage-note", fixed ? TEXT.garage.fixed : tank.note) : null, cards));
  });
}
