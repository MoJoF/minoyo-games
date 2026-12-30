// --- РИСОВАНИЕ ДЕПО (новый финал «Рождества», сцена 3, js/depot.js) ---
// Вид сверху, на бетонном полу: рельсы от поворотного круга, кольцо главного пути через четыре стрелки, тупик с упором,
// ворота в горы и мастерские; площадки-рычаги; маршрут «Бубенчика» при нынешних рычагах подсвечен (зелёный — в тупик,
// красный — не туда). Круг доворачивается плавно (у каждого своя анимация по game.puzzle[0]).
import { TOON_OUTLINE } from "./config.js";
import { TURN_DIRS, depotRoute } from "./depot.js";
import { bellRungAt } from "./effects.js";
import { TEXT } from "./texts.js";

const TRACK = 46; // ширина колеи

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function toonCircle(g, x, y, r, fill, outline = 3) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (outline) {
    g.lineWidth = outline;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
  }
}

function label(g, text, x, y, size, color) {
  g.save(); // выравнивание — только для надписи, иначе съезжают все подписи дальше (значок модуля и др.)
  g.font = "900 " + size + "px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 6;
  g.strokeStyle = TOON_OUTLINE;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.restore();
}

// Все отрезки путей депо (без поворотного круга)
function segments(layout) {
  const { center, radius } = layout.turntable;
  const list = [];
  const chain = (points) => {
    for (let index = 1; index < points.length; index += 1) list.push([points[index - 1], points[index]]);
  };
  layout.exits.forEach((exit, turn) => {
    const [dx, dy] = TURN_DIRS[turn];
    const edge = { x: center.x + dx * radius, y: center.y + dy * radius };
    if (exit.end) chain([edge, ...exit.path]);
    else {
      const ring = [edge];
      for (const sw of layout.switches) {
        ring.push(...sw.before, { x: sw.x, y: sw.y });
        chain([{ x: sw.x, y: sw.y }, ...sw.side]);
      }
      ring.push(...layout.deadEnd.path);
      chain(ring);
    }
  });
  return list;
}

function drawRail(g, a, b) {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  // Шпалы
  g.strokeStyle = "#4a3b33";
  g.lineWidth = 10;
  g.beginPath();
  for (let t = 0; t <= length; t += 30) {
    const x = a.x + (b.x - a.x) * t / length;
    const y = a.y + (b.y - a.y) * t / length;
    g.moveTo(x - nx * TRACK * 0.7, y - ny * TRACK * 0.7);
    g.lineTo(x + nx * TRACK * 0.7, y + ny * TRACK * 0.7);
  }
  g.stroke();
  // Рельсы
  g.strokeStyle = "#8a96a8";
  g.lineWidth = 5;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(a.x + nx * TRACK / 2 * side, a.y + ny * TRACK / 2 * side);
    g.lineTo(b.x + nx * TRACK / 2 * side, b.y + ny * TRACK / 2 * side);
  }
  g.stroke();
}

let tableAngle = null;

// Пол депо: всё, что под танками
export function drawDepotFloor(g, layout, puzzle, time, dt) {
  if (!puzzle) return;
  const { center, radius } = layout.turntable;
  for (const [a, b] of segments(layout)) drawRail(g, a, b);
  // Подсветка маршрута «Бубенчика»
  const route = depotRoute(layout, puzzle);
  const good = route.end === "deadend";
  const color = good ? "rgba(125,255,176," : "rgba(255,90,79,";
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = color + "0.22)";
  g.lineWidth = TRACK + 26;
  g.beginPath();
  route.points.forEach((point, index) => (index ? g.lineTo(point.x, point.y) : g.moveTo(point.x, point.y)));
  g.stroke();
  g.strokeStyle = color + "0.85)";
  g.lineWidth = 6;
  g.setLineDash([26, 22]);
  g.lineDashOffset = -time * 90;
  g.stroke();
  g.restore();
  // Концы путей: ворота в горы, мастерские, тупик с упором
  layout.exits.forEach((exit) => {
    if (!exit.end) return;
    const end = exit.path[exit.path.length - 1];
    drawEnd(g, end, exit.end);
  });
  for (const sw of layout.switches) drawEnd(g, sw.side[sw.side.length - 1], "mountain");
  const dead = layout.deadEnd.path[layout.deadEnd.path.length - 1];
  drawEnd(g, dead, "deadend");
  // Стрелки: стрелка на полу показывает, куда сейчас ведёт
  layout.switches.forEach((sw, index) => {
    const aside = puzzle[index + 1] === 1;
    toonCircle(g, sw.x, sw.y, 22, aside ? "#ff5a4f" : "#7dffb0", 3);
    const next = aside ? sw.side[0] : index + 1 < layout.switches.length ? layout.switches[index + 1] : layout.deadEnd.path[0];
    const angle = Math.atan2(next.y - sw.y, next.x - sw.x);
    g.save();
    g.translate(sw.x, sw.y);
    g.rotate(angle);
    g.fillStyle = TOON_OUTLINE;
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(-6, -9);
    g.lineTo(-6, 9);
    g.closePath();
    g.fill();
    g.restore();
  });
  // Поворотный круг: яма, мост с рельсами доворачивается к нужному выезду
  const target = Math.atan2(TURN_DIRS[puzzle[0]][1], TURN_DIRS[puzzle[0]][0]);
  if (tableAngle === null) tableAngle = target;
  let delta = target - tableAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  tableAngle += Math.sign(delta) * Math.min(Math.abs(delta), (dt || 0.016) * 2.4);
  toonCircle(g, center.x, center.y, radius + 14, "#3a3f49", 4);
  toonCircle(g, center.x, center.y, radius, "#22252e", 3);
  g.save();
  g.translate(center.x, center.y);
  g.rotate(tableAngle);
  roundRect(g, -radius, -TRACK * 0.9, radius * 2, TRACK * 1.8, 8);
  g.fillStyle = "#5a4636";
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  drawRail(g, { x: -radius, y: 0 }, { x: radius, y: 0 });
  g.restore();
  // Рычаги
  const pads = [{ ...layout.turntable.pad, icon: "↻" }, ...layout.switches.map((sw) => ({ ...sw.pad, icon: "⇄" }))];
  for (const pad of pads) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 4 + pad.x * 0.01);
    g.save();
    g.globalAlpha = 0.35 + pulse * 0.25;
    toonCircle(g, pad.x, pad.y, pad.r, "#ffd15f", 0);
    g.restore();
    g.lineWidth = 4;
    g.setLineDash([12, 8]);
    g.strokeStyle = "#ffd15f";
    g.beginPath();
    g.arc(pad.x, pad.y, pad.r, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    toonCircle(g, pad.x, pad.y, 24, "#3a3f49", 3);
    label(g, pad.icon, pad.x, pad.y + 1, 26, "#ffd15f");
  }
  // Боковые ворота, откуда лезут враги
  for (const gate of layout.sideGates) {
    const vertical = gate.x < 100 || gate.x > 3000;
    g.fillStyle = "#5e6b7e";
    if (vertical) g.fillRect(gate.x - 30, gate.y - 90, 60, 180);
    else g.fillRect(gate.x - 90, gate.y - 30, 180, 60);
    g.strokeStyle = "#ff3b3b";
    g.lineWidth = 4;
    g.strokeRect(vertical ? gate.x - 30 : gate.x - 90, vertical ? gate.y - 90 : gate.y - 30, vertical ? 60 : 180, vertical ? 180 : 60);
  }
}

function drawEnd(g, point, end) {
  if (end === "deadend") {
    // Упор: красно-белый брус
    g.save();
    g.translate(point.x, point.y);
    roundRect(g, -14, -TRACK, 28, TRACK * 2, 4);
    g.fillStyle = "#ff5a4f";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = TOON_OUTLINE;
    g.stroke();
    g.fillStyle = "#ffffff";
    for (let y = -TRACK + 8; y < TRACK; y += 22) g.fillRect(-14, y, 28, 9);
    g.restore();
    label(g, TEXT["xmas-6"]["depot.sign.deadend"], point.x, point.y - TRACK - 26, 24, "#7dffb0");
    return;
  }
  if (end === "shop") {
    g.fillStyle = "#3a3f49";
    g.fillRect(point.x - 40, point.y - 40, 80, 80);
    label(g, TEXT["xmas-6"]["depot.sign.shop"], point.x, point.y - 60, 18, "#cfe6ff");
    return;
  }
  // В горы: ворота в стене и стрелка наружу
  label(g, "⛰ " + TEXT["xmas-6"]["depot.sign.mountain"], point.x + (point.x > 3000 ? -90 : point.x < 200 ? 90 : 0),
    point.y + (point.y < 200 ? 70 : point.y > 2300 ? -70 : 0), 20, "#ff9f8f");
}

// Колокольня депо (стена kind "belfry"): вид сверху — кирпичная башня, в проёме колокол. Звонили — колокол качается
// и затухает (bellRungAt из effects.js); звон заряжен (ready) — проём светится золотом.
export function drawBelfry(g, wall, time, ready) {
  const x = wall.x + wall.w / 2;
  const y = wall.y + wall.h / 2;
  const half = wall.w / 2;
  // Тень и кирпичное основание
  g.fillStyle = "rgba(0,0,0,.3)";
  roundRect(g, wall.x + 10, wall.y + 14, wall.w, wall.h, 10);
  g.fill();
  roundRect(g, wall.x, wall.y, wall.w, wall.h, 10);
  g.fillStyle = "#7a3b2e";
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = TOON_OUTLINE;
  g.stroke();
  g.strokeStyle = "rgba(40,16,12,.45)";
  g.lineWidth = 2;
  g.beginPath();
  for (let row = 1; row < 7; row += 1) {
    const yy = wall.y + row * wall.h / 7;
    g.moveTo(wall.x + 4, yy);
    g.lineTo(wall.x + wall.w - 4, yy);
  }
  g.stroke();
  // Шатёр крыши: четыре ската к центру
  g.fillStyle = "#2f5d4a";
  for (let side = 0; side < 4; side += 1) {
    const a = side * Math.PI / 2 + Math.PI / 4;
    const b = a + Math.PI / 2;
    const r = half * 1.25;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    g.lineTo(x + Math.cos(b) * r * 0.78, y + Math.sin(b) * r * 0.78);
    g.closePath();
    g.globalAlpha = side % 2 ? 0.85 : 1;
    g.fill();
  }
  g.globalAlpha = 1;
  // Проём с колоколом
  const swing = Math.max(0, 1 - (performance.now() - bellRungAt) / 3200);
  const sway = Math.sin((performance.now() - bellRungAt) / 1000 * 9) * swing * 12;
  if (ready) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    g.save();
    g.globalAlpha = 0.35 + pulse * 0.4;
    toonCircle(g, x, y, 46 + pulse * 8, "#ffd15f", 0);
    g.restore();
  }
  toonCircle(g, x, y, 34, "#1b1d24", 3);
  toonCircle(g, x + sway, y, 24, "#e0a93a", 3);
  toonCircle(g, x + sway, y, 13, "#5a3d12", 0);
  toonCircle(g, x + sway * 1.6, y, 5, "#ffe9a8", 2);
  if (swing > 0) {
    g.save();
    g.globalAlpha = swing;
    g.strokeStyle = "#ffd15f";
    g.lineWidth = 4;
    for (let ring = 0; ring < 3; ring += 1) {
      g.beginPath();
      g.arc(x, y, 60 + ring * 22 + (1 - swing) * 60, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
  label(g, TEXT["xmas-6"]["depot.sign.belfry"], x, wall.y + wall.h + 22, 18, "#ffd15f");
}
