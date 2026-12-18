// --- РИСОВАНИЕ ТУННЕЛЕЙ ПОД «НАКОВАЛЬНЕЙ» (desert-6, UPDATE.md §29; логика — js/anvil.js) ---
// Стальные опоры в пещере и их обломки, камни с потолка при обвале (круг на полу → камень → пыль), песок с потолка,
// заваленная шахта, провал под фортом и сам форт, оседающий в него. Всё — по game.anvil (у гостя — из снимка).
import { TOON_OUTLINE } from "./config.js";
import { FALL_END, PILLAR_SIZE, ROCK_DUST, ROCK_RADIUS, ROCK_WARN } from "./anvil.js";

const STEEL = "#6f7b88";
const STEEL_DARK = "#3b434d";
const STEEL_LIGHT = "#a9b6c4";
const HAZARD = "#f2b134";

// Детерминированный «случай» по числу — обломки и камни у всех одинаковые
function hash(value) {
  const s = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Опора: стальная колонна до потолка — сверху видна плита основания, двутавр и раскосы, уходящие в темноту
export function drawPillar(g, actor, time) {
  const { x, y } = actor;
  const flashing = actor.hitFlash > 0;
  const half = PILLAR_SIZE / 2;
  const hurt = 1 - actor.health / actor.maxHealth;
  g.save();
  // Тень
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(x - half + 6, y - half + 9, PILLAR_SIZE, PILLAR_SIZE);
  // Раскосы к потолку: четыре балки наружу, светлеют к основанию
  g.lineCap = "round";
  for (let index = 0; index < 4; index += 1) {
    const angle = Math.PI / 4 + index * Math.PI / 2;
    const reach = half + 26;
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 11;
    g.beginPath();
    g.moveTo(x + Math.cos(angle) * half * 0.6, y + Math.sin(angle) * half * 0.6);
    g.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    g.stroke();
    g.strokeStyle = flashing ? "#ffffff" : STEEL_DARK;
    g.lineWidth = 6;
    g.stroke();
  }
  // Плита основания с полосами «осторожно»
  g.fillStyle = flashing ? "#ffffff" : STEEL_DARK;
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 4;
  g.beginPath();
  g.rect(x - half, y - half, PILLAR_SIZE, PILLAR_SIZE);
  g.fill();
  g.stroke();
  g.save();
  g.beginPath();
  g.rect(x - half + 3, y - half + 3, PILLAR_SIZE - 6, PILLAR_SIZE - 6);
  g.clip();
  g.strokeStyle = HAZARD;
  g.lineWidth = 4;
  for (let offset = -PILLAR_SIZE; offset < PILLAR_SIZE; offset += 11) {
    g.beginPath();
    g.moveTo(x - half + offset, y + half);
    g.lineTo(x - half + offset + PILLAR_SIZE, y - half);
    g.stroke();
  }
  g.restore();
  // Двутавр: две полки и стенка
  const beam = flashing ? "#ffffff" : STEEL;
  g.fillStyle = beam;
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 3;
  for (const dy of [-13, 9]) {
    g.beginPath();
    g.rect(x - 14, y + dy, 28, 5);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.rect(x - 3, y - 9, 6, 18);
  g.fill();
  g.stroke();
  g.fillStyle = STEEL_LIGHT;
  g.fillRect(x - 13, y - 12, 26, 1.5);
  // Заклёпки по углам
  for (const [cx, cy] of [[-16, -16], [16, -16], [-16, 16], [16, 16]]) {
    g.fillStyle = STEEL_LIGHT;
    g.beginPath();
    g.arc(x + cx, y + cy, 2.6, 0, Math.PI * 2);
    g.fill();
  }
  // Побитая: трещины и искры
  if (hurt > 0.2) {
    g.strokeStyle = "rgba(20,16,12,.85)";
    g.lineWidth = 2;
    const cracks = Math.ceil(hurt * 4);
    for (let index = 0; index < cracks; index += 1) {
      const angle = hash(actor.x + index) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(angle) * 4, y + Math.sin(angle) * 4);
      g.lineTo(x + Math.cos(angle + 0.3) * 12, y + Math.sin(angle + 0.3) * 12);
      g.lineTo(x + Math.cos(angle - 0.2) * 20, y + Math.sin(angle - 0.2) * 20);
      g.stroke();
    }
    if (hurt > 0.5 && Math.sin(time * 9 + x) > 0.6) {
      g.fillStyle = "#ffd15f";
      for (let index = 0; index < 3; index += 1) {
        const angle = time * 7 + index * 2.1;
        g.fillRect(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14, 2.5, 2.5);
      }
    }
  }
  g.restore();
}

// Снесённые опоры: смятый обрубок и балки на полу (биты mask, которых нет)
export function drawPillarStumps(g, pillars, mask) {
  pillars.forEach((spot, index) => {
    if (mask & (1 << index)) return;
    const { x, y } = spot;
    g.save();
    g.fillStyle = "rgba(0,0,0,.3)";
    g.beginPath();
    g.ellipse(x + 4, y + 6, 40, 30, 0, 0, Math.PI * 2);
    g.fill();
    // Камни и балки вокруг
    for (let k = 0; k < 7; k += 1) {
      const angle = hash(index * 13 + k) * Math.PI * 2;
      const distance = 18 + hash(index * 7 + k) * 30;
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance;
      if (k < 3) {
        g.save();
        g.translate(px, py);
        g.rotate(angle + 0.6);
        g.fillStyle = STEEL_DARK;
        g.strokeStyle = TOON_OUTLINE;
        g.lineWidth = 2.5;
        g.beginPath();
        g.rect(-15, -3, 30, 6);
        g.fill();
        g.stroke();
        g.restore();
      } else {
        g.fillStyle = k % 2 ? "#6b5d4b" : "#4a4035";
        g.beginPath();
        g.ellipse(px, py, 7 + k, 5 + k * 0.6, angle, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Обрубок колонны: рваная плита
    g.fillStyle = STEEL_DARK;
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x - 16, y - 12);
    g.lineTo(x - 4, y - 17);
    g.lineTo(x + 6, y - 10);
    g.lineTo(x + 17, y - 14);
    g.lineTo(x + 14, y + 13);
    g.lineTo(x - 2, y + 17);
    g.lineTo(x - 15, y + 10);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#1c1915";
    g.beginPath();
    g.ellipse(x, y, 8, 6, 0.4, 0, Math.PI * 2);
    g.fill();
    g.restore();
  });
}

// Камень с потолка, на полу: круг-предупреждение (сжимается кольцо, густеет заливка), потом груда и пыль
export function drawRockfallGround(g, rocks, now) {
  for (const rock of rocks) {
    const age = now - rock.at;
    if (age < ROCK_WARN) {
      const k = age / ROCK_WARN;
      g.fillStyle = "rgba(255,90,60," + (0.08 + k * 0.22) + ")";
      g.beginPath();
      g.arc(rock.x, rock.y, ROCK_RADIUS, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = "rgba(255,120,80,.85)";
      g.setLineDash([8, 6]);
      g.beginPath();
      g.arc(rock.x, rock.y, ROCK_RADIUS, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.strokeStyle = "rgba(255,210,150,.9)";
      g.beginPath();
      g.arc(rock.x, rock.y, ROCK_RADIUS * (1 - k * 0.85), 0, Math.PI * 2);
      g.stroke();
      // Тень падающего камня растёт
      g.fillStyle = "rgba(0,0,0," + (0.15 + k * 0.35) + ")";
      g.beginPath();
      g.ellipse(rock.x, rock.y, 6 + k * 20, 4 + k * 14, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      const k = Math.min(1, (age - ROCK_WARN) / ROCK_DUST);
      g.globalAlpha = 1 - k;
      drawRockPile(g, rock.x, rock.y, 1, rock.x * 0.37 + rock.y);
      g.globalAlpha = 1;
    }
  }
}

function drawRockPile(g, x, y, scale, seed) {
  for (let k = 0; k < 5; k += 1) {
    const angle = hash(seed + k) * Math.PI * 2;
    const distance = k ? 10 + hash(seed + k * 3) * 12 : 0;
    const px = x + Math.cos(angle) * distance * scale;
    const py = y + Math.sin(angle) * distance * scale;
    const size = (k ? 8 : 15) * scale;
    g.fillStyle = k ? "#7d6c57" : "#8e7b63";
    g.strokeStyle = TOON_OUTLINE;
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(px, py, size, size * 0.8, angle, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
}

// Над танками: камень летит сверху (большой и тёмный → на пол), при ударе — облако пыли
export function drawRockfallAir(g, rocks, now) {
  for (const rock of rocks) {
    const age = now - rock.at;
    const fall = age - (ROCK_WARN - 0.4);
    if (fall > 0 && fall < 0.4) {
      const k = fall / 0.4;
      const lift = (1 - k) * 160;
      g.globalAlpha = 0.4 + k * 0.6;
      drawRockPile(g, rock.x, rock.y - lift, 1.5 - k * 0.5, rock.x * 0.37 + rock.y);
      g.globalAlpha = 1;
    }
    const dust = age - ROCK_WARN;
    if (dust > 0 && dust < ROCK_DUST) {
      const k = dust / ROCK_DUST;
      for (let index = 0; index < 6; index += 1) {
        const angle = index * 1.05 + rock.x;
        const distance = 12 + k * 46;
        g.fillStyle = "rgba(190,170,140," + (0.45 * (1 - k)) + ")";
        g.beginPath();
        g.arc(rock.x + Math.cos(angle) * distance, rock.y + Math.sin(angle) * distance * 0.8, 14 + k * 16, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}

// Обвал: с потолка сыплется песок — струйки по всему кадру (view — видимая часть мира)
export function drawCeilingSand(g, view, now, strength) {
  const step = 160;
  const left = Math.floor(view.left / step) * step;
  const top = Math.floor(view.top / step) * step;
  g.lineCap = "round";
  for (let x = left; x < view.right + step; x += step) {
    for (let y = top; y < view.bottom + step; y += step) {
      const seed = x * 0.013 + y * 0.029;
      if (hash(seed) > strength) continue;
      const period = 1.2 + hash(seed + 1) * 1.4;
      const phase = ((now + hash(seed + 2) * period) % period) / period;
      const px = x + hash(seed + 3) * step;
      const py = y + hash(seed + 4) * step;
      g.strokeStyle = "rgba(210,190,150," + (0.5 * (1 - phase)) + ")";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(px, py - 30 + phase * 26);
      g.lineTo(px, py - 12 + phase * 26);
      g.stroke();
      g.fillStyle = "rgba(210,190,150," + (0.35 * phase) + ")";
      g.beginPath();
      g.ellipse(px, py + 14, 3 + phase * 8, 2 + phase * 4, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// Шахту завалило: груда камней и балок поверх входа, пыль оседает (ago — сколько как завалило)
export function drawShaftRubble(g, mouth, ago) {
  const { x, y } = mouth;
  const k = Math.min(1, ago / 0.5);
  g.save();
  for (let index = 0; index < 14; index += 1) {
    const angle = hash(index * 5.3) * Math.PI * 2;
    const distance = hash(index * 2.1) * 44 * k;
    drawRockPile(g, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.8 - (1 - k) * 40, 0.9 + hash(index) * 0.6, index * 9.1);
  }
  g.save();
  g.translate(x, y);
  g.rotate(0.5);
  g.fillStyle = "#6a4a2c";
  g.strokeStyle = TOON_OUTLINE;
  g.lineWidth = 3;
  g.beginPath();
  g.rect(-40, -5, 80, 10);
  g.fill();
  g.stroke();
  g.restore();
  if (ago < 3) {
    const dust = ago / 3;
    for (let index = 0; index < 8; index += 1) {
      const angle = index * 0.8;
      g.fillStyle = "rgba(200,180,140," + (0.5 * (1 - dust)) + ")";
      g.beginPath();
      g.arc(x + Math.cos(angle) * (30 + dust * 70), y + Math.sin(angle) * (20 + dust * 50), 20 + dust * 24, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

// Падение форта: 0 — стоит, 1 — ушёл в провал (по сцене js/anvil.js: оседает с 1-й секунды до FALL_END)
export function fortSink(anvil, now) {
  if (!anvil || anvil.fallAt == null) return 0;
  const time = now - anvil.fallAt;
  return Math.max(0, Math.min(1, (time - 0.9) / (FALL_END - 0.9)));
}

// Провал под фортом: трещины расходятся, земля темнеет и уходит вниз (на поверхности, под фортом)
export function drawFortPit(g, at, anvil, now) {
  if (!anvil || anvil.fallAt == null) return;
  const time = now - anvil.fallAt;
  const crack = Math.max(0, Math.min(1, (time - 0.4) / 1.4));
  const pit = Math.max(0, Math.min(1, (time - 1) / 2.6));
  const { x, y } = at;
  g.save();
  g.lineCap = "round";
  for (let index = 0; index < 12; index += 1) {
    const angle = index * 0.52 + hash(index) * 0.3;
    const reach = (110 + hash(index + 4) * 160) * crack;
    let px = x + Math.cos(angle) * 40;
    let py = y + Math.sin(angle) * 32;
    g.strokeStyle = "rgba(40,28,18,.85)";
    g.lineWidth = 5 - index % 3;
    g.beginPath();
    g.moveTo(px, py);
    for (let segment = 1; segment <= 4; segment += 1) {
      const bend = (hash(index * 4 + segment) - 0.5) * 0.7;
      px = x + Math.cos(angle + bend) * (40 + reach * segment / 4);
      py = y + Math.sin(angle + bend) * (32 + reach * segment / 4) * 0.85;
      g.lineTo(px, py);
    }
    g.stroke();
  }
  if (pit > 0) {
    const rx = 70 + pit * 120;
    const ry = 55 + pit * 95;
    const hole = g.createRadialGradient(x, y + 10, 4, x, y + 10, rx);
    hole.addColorStop(0, "rgba(8,6,4,.95)");
    hole.addColorStop(0.7, "rgba(30,22,14," + (0.85 * pit) + ")");
    hole.addColorStop(1, "rgba(60,45,30,0)");
    g.fillStyle = hole;
    g.beginPath();
    g.ellipse(x, y + 10, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    // Кромка провала — обломки
    for (let index = 0; index < 10; index += 1) {
      const angle = index * 0.63;
      drawRockPile(g, x + Math.cos(angle) * rx * 0.92, y + 10 + Math.sin(angle) * ry * 0.92, 0.8, index * 3.7 + 1);
    }
  }
  // Пыль столбом
  if (time > 1 && time < FALL_END + 3) {
    const dust = Math.min(1, (time - 1) / 2) * (time > FALL_END ? Math.max(0, 1 - (time - FALL_END) / 3) : 1);
    for (let index = 0; index < 10; index += 1) {
      const angle = index * 0.63 + time * 0.3;
      const distance = 80 + ((time * 30 + index * 23) % 110);
      g.fillStyle = "rgba(205,185,150," + (0.35 * dust) + ")";
      g.beginPath();
      g.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.75, 34 + index % 3 * 10, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}
