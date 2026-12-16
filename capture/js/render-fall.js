// --- РИСОВАНИЕ ФАЗЫ 3 ФИНАЛА «ЗАВОДА»: падение в трубе и полувиртуальный платформер ---
// Подключается из render.js. Карта с map.fall (js/missions.js, gornFallHall): фон пропасти — наполовину цех, наполовину
// каркас-голограмма; опоры mixed — сталь с «недогруженной» виртуальной частью; труба, по которой падает отряд
// (game.pipe); огромная волна слева (линия game.scrollX); портал в конце. Всё — по часам хоста, у всех одинаково.
// Без частого мерцания (светочувствительность): всё «дышит» плавно, не чаще 3 раз в секунду.
import { TOON_OUTLINE } from "./config.js";
import { pipeSway } from "./side.js";

function hash(value) {
  const s = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const CYAN = "110,220,255";

// Фон пропасти: тёмный низ, колонны и балки цеха вдали (параллакс) — одни стальные, другие только каркасом,
// у третьих сталь «обрывается» ступеньками в каркас; внизу — сетка уходящего в пустоту полигона и всплывающие кубики.
export function drawFallBackdrop(g, map, view, time) {
  const span = (map.sideSpans || [])[0];
  if (!span) return;
  const x0 = Math.max(span.x1, view.x - 20);
  const x1 = Math.min(span.x2, view.x + view.width + 20);
  if (x1 <= x0) return;
  const top = Math.max(0, view.y - 20);
  const bottom = Math.min(map.height, view.y + view.height + 20);
  g.save();
  g.beginPath();
  g.rect(x0, top, x1 - x0, bottom - top);
  g.clip();
  const sky = g.createLinearGradient(0, 0, 0, map.height);
  sky.addColorStop(0, "#15182a");
  sky.addColorStop(0.55, "#0b0f1c");
  sky.addColorStop(1, "#020309");
  g.fillStyle = sky;
  g.fillRect(x0, top, x1 - x0, bottom - top);
  // Сетка полигона внизу, к пустоте ярче
  g.lineWidth = 1;
  for (let y = Math.floor(top / 80) * 80; y < bottom; y += 80) {
    const depth = Math.max(0, (y - 700) / 700);
    if (depth <= 0) continue;
    g.strokeStyle = "rgba(" + CYAN + "," + (0.05 + depth * 0.12).toFixed(3) + ")";
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.stroke();
  }
  // Колонны вдали: параллакс 0.5 (сдвигаются вдвое медленнее мира)
  const shift = view.x * 0.5;
  const spacing = 420;
  const first = Math.floor((x0 - shift) / spacing) - 1;
  for (let index = first; index * spacing + shift < x1 + spacing; index += 1) {
    const x = index * spacing + shift + hash(index) * 120;
    const width = 70 + hash(index * 3) * 60;
    const height = 520 + hash(index * 7) * 520;
    const y = map.height - height;
    const kind = hash(index * 11);
    // Сталь сверху, ниже split — каркас (у «стальных» split у самого низа, у «каркасных» — у верха)
    const split = kind < 0.35 ? map.height : kind < 0.7 ? y : y + height * (0.3 + hash(index * 13) * 0.4);
    if (split > y) {
      g.fillStyle = "#1b1f29";
      g.fillRect(x, y, width, split - y);
      g.fillStyle = "#262b37";
      g.fillRect(x, y, 8, split - y);
      g.fillStyle = "#11141b";
      for (let ry = y + 30; ry < split - 10; ry += 60) g.fillRect(x + 12, ry, width - 24, 6);
      // Ступенчатый обрыв стали
      if (split < map.height) {
        g.fillStyle = "#1b1f29";
        for (let step = 0; step < 4; step += 1) {
          if (hash(index * 17 + step) < 0.5) g.fillRect(x + step * (width / 4), split, width / 4, 12 + step * 4);
        }
      }
    }
    if (split < map.height) {
      g.strokeStyle = "rgba(" + CYAN + ",.2)";
      g.lineWidth = 1.5;
      g.strokeRect(x, split, width, map.height - split);
      g.beginPath();
      for (let ry = split; ry < map.height; ry += 70) {
        g.moveTo(x, ry);
        g.lineTo(x + width, Math.min(map.height, ry + 70));
        g.moveTo(x + width, ry);
        g.lineTo(x, Math.min(map.height, ry + 70));
      }
      g.stroke();
    }
    // Балка к соседней колонне — половина стальная, половина каркас
    if (hash(index * 19) < 0.5) {
      const by = y + 40 + hash(index * 23) * 200;
      g.fillStyle = "#1b1f29";
      g.fillRect(x + width, by, (spacing - width) / 2, 18);
      g.strokeStyle = "rgba(" + CYAN + ",.22)";
      g.strokeRect(x + width + (spacing - width) / 2, by, (spacing - width) / 2, 18);
    }
  }
  // Всплывающие кубики-пиксели: медленно поднимаются из пустоты и тают
  for (let index = 0; index < 26; index += 1) {
    const seed = hash(index * 5.3);
    const x = x0 + ((seed * 7919 + index * 131) % 1) * (x1 - x0);
    const cycle = (time * (18 + seed * 20) + seed * 1400) % 900;
    const y = map.height - cycle;
    const size = 4 + seed * 8;
    g.fillStyle = index % 3 ? "rgba(" + CYAN + "," + (0.35 * (1 - cycle / 900)).toFixed(3) + ")" : "rgba(255,106,213," + (0.3 * (1 - cycle / 900)).toFixed(3) + ")";
    g.fillRect(x, y, size, size);
  }
  g.restore();
}

// Опоры mixed: сталь (как стены завода), а часть «не догрузилась» — светящийся каркас; граница ступеньками
// по 20 ед. Стену уже нарисовал drawWalls — тут только виртуальная часть поверх.
export function drawMixedWalls(g, obstacles, view, time) {
  for (const wall of obstacles) {
    if (!wall.mixed) continue;
    if (wall.x > view.x + view.width + 20 || wall.x + wall.w < view.x - 20) continue;
    const y0 = Math.max(wall.y, view.y - 20);
    const y1 = Math.min(wall.y + wall.h, view.y + view.height + 20);
    if (y1 <= y0) continue;
    g.save();
    g.beginPath();
    g.rect(wall.x, wall.y, wall.w, wall.h);
    g.clip();
    const row = 20;
    const pulse = 0.55 + 0.15 * Math.sin(time * 1.6 + wall.x * 0.01);
    for (let y = Math.floor((y0 - wall.y) / row) * row + wall.y; y < y1; y += row) {
      // Где кончается сталь в этой строке: волной по высоте, с шагом в клетку
      const index = Math.round((y - wall.y) / row);
      const k = 0.5 + 0.28 * Math.sin(index * 0.45 + wall.x * 0.013) + 0.12 * Math.sin(index * 1.7);
      const cut = wall.x + Math.round((wall.w * k) / row) * row;
      if (cut >= wall.x + wall.w) continue;
      g.fillStyle = "#0f2a40";
      g.fillRect(cut, y, wall.x + wall.w - cut, row);
      g.strokeStyle = "rgba(" + CYAN + "," + (pulse * 0.4).toFixed(3) + ")";
      g.lineWidth = 1;
      g.beginPath();
      for (let x = cut; x < wall.x + wall.w; x += row) g.rect(x + 0.5, y + 0.5, row - 1, row - 1);
      g.stroke();
      // Светящийся край стали
      g.fillStyle = "rgba(" + CYAN + "," + pulse.toFixed(3) + ")";
      g.fillRect(cut, y, 2, row);
    }
    g.restore();
    // Верх опоры — сталь на всю ширину, чтобы было видно, куда встать
    g.fillStyle = "#8a929e";
    g.fillRect(wall.x, wall.y, wall.w, 4);
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 3;
    g.strokeRect(wall.x, wall.y, wall.w, wall.h);
  }
}

// Портал в конце платформера: овал, по которому бегут кольца, вокруг — стальная рама с огоньками.
export function drawFallPortal(g, portal, view, time) {
  if (portal.x < view.x - 200 || portal.x > view.x + view.width + 200) return;
  const { x, y } = portal;
  const rx = 52;
  const ry = 92;
  g.save();
  const glow = g.createRadialGradient(x, y, 10, x, y, ry * 1.6);
  glow.addColorStop(0, "rgba(125,255,207,.45)");
  glow.addColorStop(1, "rgba(125,255,207,0)");
  g.fillStyle = glow;
  g.fillRect(x - ry * 1.6, y - ry * 1.6, ry * 3.2, ry * 3.2);
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = "#06121c";
  g.fill();
  g.save();
  g.clip();
  for (let index = 0; index < 6; index += 1) {
    const k = ((time * 0.6 + index / 6) % 1);
    g.strokeStyle = index % 2 ? "rgba(255,106,213," + (0.8 * (1 - k)).toFixed(3) + ")" : "rgba(" + CYAN + "," + (0.9 * (1 - k)).toFixed(3) + ")";
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(x, y, rx * (1 - k), ry * (1 - k), 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
  // Рама
  g.lineWidth = 9;
  g.strokeStyle = "#5d6470";
  g.beginPath();
  g.ellipse(x, y, rx + 6, ry + 6, 0, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2.5;
  g.strokeStyle = TOON_OUTLINE;
  g.beginPath();
  g.ellipse(x, y, rx + 11, ry + 11, 0, 0, Math.PI * 2);
  g.stroke();
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const on = (Math.floor(time * 2) + index) % 4 === 0;
    g.fillStyle = on ? "#7dffcf" : "#2f7d64";
    g.fillRect(x + Math.cos(angle) * (rx + 6) - 3, y + Math.sin(angle) * (ry + 6) - 3, 6, 6);
  }
  g.restore();
}

// Падение в трубе: поверх всего мира (под танками и дронами) — внутренность огромной трубы, кольца-стыки и
// полосы скорости несутся вверх. state.out 0…1 — труба уходит вверх, снизу открывается цех (край трубы — фланец).
const PIPE_SPEED = 1500; // ед./с — скорость, с которой «пролетают» стыки
export function drawPipeFall(g, spec, state, view, time) {
  const top = view.y - 40;
  const height = view.height + 80;
  // Нижний край трубы: сначала ниже экрана, потом уходит за верх
  const mouth = top + height + 60 - state.out * (height + 200);
  if (mouth <= top) return;
  const cx = spec.x;
  const half = spec.w / 2;
  const wall = 70;
  const left = view.x - 40;
  const right = view.x + view.width + 40;
  const scroll = state.t * PIPE_SPEED * (1 - state.out * 0.8);
  g.save();
  g.beginPath();
  g.rect(left, top, right - left, mouth - top);
  g.clip();
  // Снаружи трубы — тьма
  g.fillStyle = "#020306";
  g.fillRect(left, top, right - left, mouth - top);
  // Внутри: цилиндр — к краям темнее
  const inner = g.createLinearGradient(cx - half, 0, cx + half, 0);
  inner.addColorStop(0, "#07090d");
  inner.addColorStop(0.5, "#232a35");
  inner.addColorStop(1, "#07090d");
  g.fillStyle = inner;
  g.fillRect(cx - half, top, half * 2, mouth - top);
  // Кольца-стыки: светлая полоса с заклёпками
  const ring = 300;
  for (let ry = top - (((scroll % ring) + ring) % ring); ry < mouth; ry += ring) {
    g.fillStyle = "rgba(120,130,145,.35)";
    g.fillRect(cx - half, ry, half * 2, 18);
    g.fillStyle = "rgba(20,24,30,.6)";
    g.fillRect(cx - half, ry + 18, half * 2, 6);
    g.fillStyle = "rgba(170,180,195,.55)";
    for (let rx = cx - half + 30; rx < cx + half - 20; rx += 60) g.fillRect(rx, ry + 6, 5, 5);
  }
  // Полосы скорости — косые: ветер мотает отряд (pipeSway), их сносит в ту же сторону
  const wind = (pipeSway(time + 0.05, state.out) - pipeSway(time, state.out)) / 0.05;
  g.lineWidth = 2;
  for (let index = 0; index < 22; index += 1) {
    const seed = hash(index * 3.7);
    const x = cx - half + 40 + seed * (half * 2 - 80);
    const length = 80 + hash(index * 9.1) * 180;
    const y = top + ((hash(index * 1.3) * 2000 - scroll * (0.9 + seed * 0.5)) % 2000 + 2000) % 2000 - 300;
    g.strokeStyle = "rgba(220,235,255," + (0.08 + seed * 0.12).toFixed(3) + ")";
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - wind * length / 400, y + length);
    g.stroke();
  }
  // Стенки трубы
  for (const side of [-1, 1]) {
    const x = side < 0 ? cx - half - wall : cx + half;
    const metal = g.createLinearGradient(x, 0, x + wall, 0);
    metal.addColorStop(0, side < 0 ? "#2a2f38" : "#4a525e");
    metal.addColorStop(1, side < 0 ? "#4a525e" : "#2a2f38");
    g.fillStyle = metal;
    g.fillRect(x, top, wall, mouth - top);
    // Швы стенки бегут вверх
    g.fillStyle = "rgba(10,12,16,.7)";
    for (let y = top - (((scroll % 120) + 120) % 120); y < mouth; y += 120) g.fillRect(x, y, wall, 5);
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(side < 0 ? x + wall : x, top);
    g.lineTo(side < 0 ? x + wall : x, mouth);
    g.stroke();
  }
  // Труба «оцифровывается»: на стенках плавно проступают клетки каркаса
  const frame = Math.floor(time * 1.5);
  const fade = Math.sin(Math.PI * (time * 1.5 - frame));
  g.globalAlpha = fade * 0.8;
  for (let index = 0; index < 6; index += 1) {
    const seed = hash(frame * 31 + index * 7);
    const side = index % 2 ? 1 : -1;
    const x = side < 0 ? cx - half - wall : cx + half;
    const y = top + seed * (mouth - top);
    g.strokeStyle = "rgba(" + CYAN + ",.8)";
    g.lineWidth = 1.5;
    for (let cell = 0; cell < 3; cell += 1) g.strokeRect(x + 4 + (cell % 2) * 30, y + cell * 24, 26, 22);
  }
  g.globalAlpha = 1;
  g.restore();
  // Фланец на краю трубы
  if (mouth < top + height + 40) {
    g.fillStyle = "#5d6470";
    g.fillRect(cx - half - wall - 16, mouth - 22, half * 2 + wall * 2 + 32, 22);
    g.fillStyle = "#8a929e";
    g.fillRect(cx - half - wall - 16, mouth - 22, half * 2 + wall * 2 + 32, 4);
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 3;
    g.strokeRect(cx - half - wall - 16, mouth - 22, half * 2 + wall * 2 + 32, 22);
  }
}

// Зависание: под каждым танком отряда — голубое кольцо-«захват» и сыплющиеся пиксели.
export function drawHoverRings(g, actors, time) {
  g.save();
  for (const actor of actors) {
    if (!actor.alive || actor.team !== 0 || actor.kind !== "tank") continue;
    const x = actor.renderX ?? actor.x;
    const y = (actor.renderY ?? actor.y) + actor.radius + 10;
    const pulse = 0.6 + 0.3 * Math.sin(time * 5);
    g.strokeStyle = "rgba(" + CYAN + "," + pulse.toFixed(3) + ")";
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(x, y, actor.radius * 1.7, 9, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(" + CYAN + ",.12)";
    g.fillRect(x - actor.radius * 1.3, y - actor.radius * 2.4, actor.radius * 2.6, actor.radius * 2.4);
    for (let index = 0; index < 6; index += 1) {
      const seed = hash(index * 2.3 + actor.radius);
      const fall = (time * (40 + seed * 50) + seed * 90) % 90;
      g.fillStyle = "rgba(" + CYAN + "," + (0.8 * (1 - fall / 90)).toFixed(3) + ")";
      g.fillRect(x + (seed - 0.5) * actor.radius * 3, y + fall, 4, 4);
    }
  }
  g.restore();
}

// Огромная волна слева: всё левее линии накрыто валом — тёмная толща, сетка каркаса, кувыркающиеся обломки цеха,
// гребень нависает вперёд вверху, у кромки — пена из пикселей.
export function drawBigWave(g, line, view, time) {
  if (line < view.x - 260) return;
  const top = view.y - 30;
  const bottom = view.y + view.height + 30;
  const span = bottom - top;
  const left = view.x - 40;
  const edge = (y) => {
    const r = (y - top) / span;
    const curl = 150 * Math.exp(-(((r - 0.1) / 0.13) ** 2));
    return line + curl - 40 * r + 18 * Math.sin(y * 0.02 + time * 3) + 9 * Math.sin(y * 0.051 - time * 5);
  };
  g.save();
  g.beginPath();
  g.moveTo(left, top);
  for (let y = top; y <= bottom; y += 12) g.lineTo(edge(y), y);
  g.lineTo(edge(bottom), bottom);
  g.lineTo(left, bottom);
  g.closePath();
  const body = g.createLinearGradient(line - 700, 0, line + 120, 0);
  body.addColorStop(0, "rgba(3,10,24,.97)");
  body.addColorStop(0.7, "rgba(10,60,96,.95)");
  body.addColorStop(1, "rgba(40,170,210,.95)");
  g.fillStyle = body;
  g.fill();
  g.save();
  g.clip();
  // Сетка каркаса внутри, плывёт вместе с валом
  g.strokeStyle = "rgba(" + CYAN + ",.16)";
  g.lineWidth = 1;
  g.beginPath();
  const drift = (time * 60) % 50;
  for (let x = Math.floor((left - drift) / 50) * 50 + drift; x < line + 200; x += 50) {
    g.moveTo(x, top);
    g.lineTo(x, bottom);
  }
  for (let y = Math.floor(top / 50) * 50; y < bottom; y += 50) {
    g.moveTo(left, y);
    g.lineTo(line + 200, y);
  }
  g.stroke();
  // Обломки цеха кувыркаются в толще
  for (let index = 0; index < 9; index += 1) {
    const seed = hash(index * 4.7);
    const x = line - 60 - seed * 520;
    const y = top + ((hash(index * 2.9) * span - time * (30 + seed * 40)) % span + span) % span;
    const size = 16 + hash(index * 6.1) * 26;
    g.save();
    g.translate(x, y);
    g.rotate(time * (0.8 + seed) * (index % 2 ? 1 : -1));
    g.fillStyle = index % 3 ? "rgba(70,78,92,.85)" : "rgba(255,209,95,.7)";
    g.fillRect(-size / 2, -size / 4, size, size / 2);
    g.strokeStyle = "rgba(10,12,16,.8)";
    g.lineWidth = 2;
    g.strokeRect(-size / 2, -size / 4, size, size / 2);
    g.restore();
  }
  g.restore();
  // Гребень: светлая кромка
  g.strokeStyle = "rgba(220,250,255,.85)";
  g.lineWidth = 5;
  g.beginPath();
  for (let y = top; y <= bottom; y += 12) {
    if (y === top) g.moveTo(edge(y), y);
    else g.lineTo(edge(y), y);
  }
  g.stroke();
  // Пена-пиксели у кромки
  for (let index = 0; index < 46; index += 1) {
    const seed = hash(index * 1.7);
    const y = top + seed * span;
    const phase = (time * (1.2 + seed) + seed * 3) % 1;
    const x = edge(y) + phase * 60 - 10;
    const size = 5 + hash(index * 8.3) * 9;
    g.fillStyle = index % 4 ? "rgba(225,250,255," + (0.9 * (1 - phase)).toFixed(3) + ")" : "rgba(255,106,213," + (0.7 * (1 - phase)).toFixed(3) + ")";
    g.fillRect(x, y - phase * 20, size, size);
  }
  g.restore();
}
