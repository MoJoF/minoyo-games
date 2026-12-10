// --- ОТРИСОВКА ---
import { getDifficulty, POWERUPS, PLAYER_COLORS } from './config.js';
import { ctx, field, view, state, paddle, isOnline } from './state.js';
import { aimAngles, ownerOf } from './balls.js';
import { comboMultiplier } from './scoring.js';
import { PROJECTILE_SIZE } from './boss.js';
import { levelHeading } from './game.js';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

// Шрифт надписей поверх поля: на маленьком экране крупнее (view.textScale)
const font = (weight, size) => `${weight} ${Math.round(size * view.textScale)}px ${FONT}`;

function drawBackgroundGrid() {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < field.w; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, field.h);
  }
  for (let y = 0; y < field.h; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(field.w, y);
  }
  ctx.stroke();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h); // старые браузеры без roundRect
}

function centerText(text, x, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, field.w - 24); // длинная строка сжимается, а не вылезает за поле
}

// --- Блоки ---

function drawSteelBrick(b) {
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.height);
  grad.addColorStop(0, '#94a3b8');
  grad.addColorStop(0.5, '#475569');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.shadowColor = '#64748b';
  ctx.shadowBlur = 4;
  roundRect(b.x, b.y, b.width, b.height, 3);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(b.x + 1, b.y + 1, b.width - 2, b.height - 2);

  // Заклёпки по углам
  ctx.fillStyle = '#cbd5e1';
  const o = 4;
  [[b.x + o, b.y + o], [b.x + b.width - o, b.y + o], [b.x + o, b.y + b.height - o], [b.x + b.width - o, b.y + b.height - o]]
    .forEach(([rx, ry]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });
}

function drawBombBrick(b, now) {
  const pulse = Math.sin(now / 150) * 0.25 + 0.75;
  ctx.fillStyle = '#dc2626';
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 10 + pulse * 8;
  roundRect(b.x, b.y, b.width, b.height, 4);
  ctx.fill();

  ctx.fillStyle = `rgba(251, 191, 36, ${0.4 + pulse * 0.4})`;
  roundRect(b.x + 4, b.y + 4, b.width - 8, b.height - 8, 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  centerText('💣', b.x + b.width / 2, b.y + b.height / 2 + 1, 'bold 12px sans-serif', '#ffffff');
}

function drawPortal(b, now) {
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const rx = b.width / 2;
  const ry = b.height / 2 + 2;
  ctx.shadowColor = '#a78bfa';
  ctx.shadowBlur = 14;
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.6, '#4c1d95');
  grad.addColorStop(1, '#a78bfa');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Вращающиеся дуги
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(221, 214, 254, 0.85)';
  ctx.lineWidth = 2;
  const a = now / 200;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.75, ry * 0.7, 0, a + i * 2.1, a + i * 2.1 + 1.1);
    ctx.stroke();
  }
}

function drawSymbol(b, symbol, color = 'rgba(15, 23, 42, 0.75)') {
  ctx.shadowBlur = 0;
  centerText(symbol, b.x + b.width / 2, b.y + b.height / 2 + 1, 'bold 13px sans-serif', color);
}

function drawRegularBrick(b, now) {
  // Невидимый блок до первого удара — лишь лёгкое мерцание контура
  if (!b.revealed) {
    const shimmer = 0.05 + Math.max(0, Math.sin(now / 700 + b.c)) * 0.07;
    ctx.strokeStyle = `rgba(226, 232, 240, ${shimmer})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.width - 1, b.height - 1);
    return;
  }

  let color = b.color;
  if (b.isLock && state.keysUnlocked) color = '#eab308';

  ctx.fillStyle = b.flash > 0 ? '#ffffff' : color;
  ctx.shadowColor = color;
  ctx.shadowBlur = b.maxHp > 1 ? 10 : 5;
  roundRect(b.x, b.y, b.width, b.height, 4);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Верхний блик
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  roundRect(b.x + 2, b.y + 2, b.width - 4, (b.height / 2) - 2, 2);
  ctx.fill();

  // Рамка прочности для блоков с 2+ HP (у тёмных блоков — светлее, чтобы их было видно)
  if (b.maxHp >= 2) {
    ctx.strokeStyle = b.type === 'K' ? 'rgba(203, 213, 225, 0.8)' : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = b.maxHp === 3 ? 2 : 1.5;
    ctx.strokeRect(b.x + 3, b.y + 3, b.width - 6, b.height - 6);
  }

  // Трещины при повреждении
  if (b.hp < b.maxHp) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x + b.width * 0.35, b.y + 2);
    ctx.lineTo(b.x + b.width * 0.5, b.y + b.height * 0.6);
    ctx.lineTo(b.x + b.width * 0.7, b.y + b.height - 2);
    if (b.maxHp - b.hp >= 2) {
      ctx.moveTo(b.x + b.width * 0.5, b.y + b.height * 0.6);
      ctx.lineTo(b.x + b.width * 0.25, b.y + b.height * 0.85);
    }
    ctx.stroke();
  }

  if (b.isMulti) drawSymbol(b, '●●', 'rgba(255, 255, 255, 0.9)');
  else if (b.isKey) drawSymbol(b, '🔑', '#000');
  else if (b.isLock) drawSymbol(b, state.keysUnlocked ? '🔓' : '🔒', '#000');
  else if (b.isRegen) {
    const pulse = 0.5 + Math.sin(now / 250) * 0.3;
    drawSymbol(b, '✚', `rgba(6, 78, 59, ${pulse + 0.2})`);
  } else if (b.isMoving) drawSymbol(b, '⇆', 'rgba(15, 23, 42, 0.6)');
}

function drawBricks(now) {
  const { bricks } = state;
  for (let r = 0; r < bricks.length; r++) {
    const row = bricks[r];
    for (let c = 0; c < row.length; c++) {
      const b = row[c];
      if (b.hp <= 0) continue;
      ctx.save();
      if (b.isSteel) drawSteelBrick(b);
      else if (b.isPortal) drawPortal(b, now);
      else if (b.isBomb) drawBombBrick(b, now);
      else drawRegularBrick(b, now);
      ctx.restore();
    }
  }
}

// --- Босс ---

function drawBoss() {
  const boss = state.boss;
  if (!boss || boss.dead) return;
  const p = boss.pixel;
  ctx.save();
  ctx.shadowColor = boss.flash > 0 ? '#ffffff' : 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = boss.flash > 0 ? 20 : 8;
  boss.colors.forEach((row, r) => {
    row.forEach((color, c) => {
      if (!color) return;
      ctx.fillStyle = boss.flash > 0 && boss.flash % 4 < 2 ? '#ffffff' : color;
      ctx.fillRect(boss.x + c * p, boss.y + r * p, p, p);
    });
  });
  ctx.restore();

  // Полоса здоровья
  const barW = 300;
  const x = (field.w - barW) / 2;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  const barY = field.top + 10; // над боссом, даже если поле выше обычного
  roundRect(x, barY, barW, 12, 6);
  ctx.fill();
  const ratio = boss.hp / boss.maxHp;
  ctx.fillStyle = ratio > 0.5 ? '#f43f5e' : '#fb923c';
  roundRect(x + 2, barY + 2, (barW - 4) * ratio, 8, 4);
  ctx.fill();
  centerText(boss.name.toUpperCase(), field.w / 2, barY + 14 + 7 * view.textScale, font(700, 10), '#fecdd3');
}

function drawProjectiles() {
  ctx.save();
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 12;
  state.projectiles.forEach(pr => {
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, PROJECTILE_SIZE, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, PROJECTILE_SIZE / 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// --- Бонусы ---

function drawCapsules() {
  state.capsules.forEach(cap => {
    const p = POWERUPS[cap.type];
    ctx.save();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    roundRect(cap.x, cap.y, cap.w, cap.h, cap.h / 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(cap.x + 3, cap.y + 2, cap.w - 6, 4, 2);
    ctx.fill();
    centerText(p.label, cap.x + cap.w / 2, cap.y + cap.h / 2 + 1, `800 11px ${FONT}`, '#0f172a');
    ctx.restore();
  });
}

function drawLasers() {
  ctx.save();
  ctx.strokeStyle = '#fb7185';
  ctx.shadowColor = '#f43f5e';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 3;
  ctx.beginPath();
  state.lasers.forEach(l => {
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x, l.y + 12);
  });
  ctx.stroke();
  ctx.restore();
}

// --- Платформа и мячи ---

// Цвет платформы: в онлайне — цвет игрока
const paddleColor = (p) => (isOnline() ? PLAYER_COLORS[p.slot] || paddle.color : paddle.color);

function drawOnePaddle(p, now) {
  const fx = state.effects;
  const stunned = p.stun > 0;
  const base = paddleColor(p);
  const color = stunned ? (Math.floor(now / 80) % 2 ? '#64748b' : '#fb923c') : base;

  ctx.save();
  // Чужие платформы чуть прозрачнее — своя всегда заметнее
  if (isOnline() && p !== paddle) ctx.globalAlpha = 0.78;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  roundRect(p.x, p.y, p.width, p.height, p.radius || paddle.radius);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  roundRect(p.x + 4, p.y + 2, p.width - 8, 3, 2);
  ctx.fill();

  // Клейкая платформа — зелёная полоса сверху
  if (fx.catch > 0) {
    ctx.fillStyle = '#a3e635';
    roundRect(p.x + 6, p.y - 2, p.width - 12, 3, 2);
    ctx.fill();
  }
  // Лазерные пушки по краям
  if (fx.laser > 0) {
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(p.x + 5, p.y - 6, 6, 8);
    ctx.fillRect(p.x + p.width - 11, p.y - 6, 6, 8);
  }
  // Имя игрока под платформой
  if (isOnline() && state.paddles.length > 1) {
    centerText(p === paddle ? `${p.name || 'Вы'} (вы)` : p.name, p.x + p.width / 2, p.y + p.height + 9 * view.textScale,
      font(700, 10), base);
  }
  ctx.restore();
}

function drawPaddle(now) {
  // Своя платформа — поверх остальных
  state.paddles.forEach(p => { if (p !== paddle) drawOnePaddle(p, now); });
  if (state.paddles.includes(paddle)) drawOnePaddle(paddle, now);
}

function drawBalls() {
  const fire = state.effects.fire > 0;
  const core = fire ? '#fed7aa' : '#ffffff';
  const defaultGlow = fire ? '#f97316' : '#38bdf8';

  state.balls.forEach(ball => {
    // В онлайне мяч светится цветом игрока, который его отбил
    const glow = fire || !isOnline() ? defaultGlow : paddleColor(ownerOf(ball));
    // След
    ball.trail.forEach((p, i) => {
      const t = (i + 1) / ball.trail.length;
      ctx.globalAlpha = t * 0.35;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ball.radius * t * 0.9, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.fillStyle = core;
    ctx.shadowColor = glow;
    ctx.shadowBlur = fire ? 20 : 12;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

// --- Надписи поверх поля ---

function drawFloaters() {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  state.floaters.forEach(f => {
    ctx.globalAlpha = Math.min(1, f.life / 20);
    ctx.font = font(800, f.size);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.8)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  });
  ctx.restore();
}

// Онлайн: очки каждого игрока (справа вверху)
function drawScoreboard() {
  if (!isOnline() || state.paddles.length < 2) return;
  const t = view.textScale;
  const rows = state.paddles.slice().sort((a, b) => state.contrib[b.slot] - state.contrib[a.slot]);
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = font(700, 11);
  rows.forEach((p, i) => {
    ctx.fillStyle = PLAYER_COLORS[p.slot];
    ctx.fillText(`${p.name} · ${state.contrib[p.slot]}`, field.w - 10, field.top + 12 + i * 15 * t);
  });
  ctx.restore();
}

// Активные бонусы (слева внизу) и комбо (справа внизу).
function drawHud() {
  const fx = state.effects;
  const t = view.textScale;
  const pillW = 40 * t;
  const pillH = 18 * t;
  let x = 10;
  const y = field.h - 6 - pillH / 2;
  ctx.save();
  Object.keys(fx).forEach(key => {
    if (fx[key] <= 0) return;
    const p = POWERUPS[key];
    const ratio = fx[key] / p.steps;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    roundRect(x, y - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = p.color;
    roundRect(x + 2 * t, y + pillH / 2 - 4 * t, (pillW - 4 * t) * ratio, 3 * t, 2);
    ctx.fill();
    centerText(p.label, x + pillW / 2, y - t, font(800, 10), p.color);
    x += pillW + 6;
  });

  const mult = comboMultiplier();
  if (mult > 1 && state.gameState === 'PLAYING') {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = font(800, 16);
    ctx.fillStyle = '#f0abfc';
    ctx.shadowColor = '#c026d3';
    ctx.shadowBlur = 10;
    ctx.fillText(`КОМБО x${mult}`, field.w - 12, y - 2);
  }
  ctx.restore();
}

function drawNotice() {
  const notice = state.notice;
  if (!notice || notice.timer <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, notice.timer / 40);
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 12;
  centerText(notice.text, field.w / 2, field.h / 2 - 20 * view.textScale, font(700, 18), '#fbbf24');
  ctx.restore();
}

// Пунктир прицела: куда полетит мяч с платформы (с отскоком от стен).
const aimLength = () => 140;
const AIM_DOT_GAP = 15;

function drawAim(now) {
  if (state.gameState !== 'SERVE' && state.gameState !== 'PLAYING') return;
  const phase = (now / 45) % AIM_DOT_GAP; // бегущие точки
  ctx.save();
  ctx.shadowBlur = 8;
  // Прицел каждой платформы; чужие — бледнее
  const list = [];
  state.paddles.forEach(p => aimAngles(p).forEach(a => list.push({ ...a, p })));
  list.forEach(({ ball, angle, p }) => {
    ctx.shadowColor = paddleColor(p);
    const dim = p === paddle ? 1 : 0.4;
    let x = ball.x;
    let y = ball.y;
    let dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    let travelled = 0;
    let nextDot = AIM_DOT_GAP - phase;
    let last = { x, y, dx };
    const L = aimLength();
    while (travelled < L && y > 0) {
      x += dx * 2;
      y += dy * 2;
      travelled += 2;
      if (x < ball.radius || x > field.w - ball.radius) {
        dx = -dx;
        x = Math.max(ball.radius, Math.min(field.w - ball.radius, x));
      }
      if (travelled >= nextDot) {
        const k = 1 - travelled / L;
        ctx.globalAlpha = (0.25 + k * 0.75) * dim;
        ctx.fillStyle = p === paddle ? '#e0f2fe' : paddleColor(p);
        ctx.beginPath();
        ctx.arc(x, y, 2 + k * 2, 0, Math.PI * 2);
        ctx.fill();
        nextDot += AIM_DOT_GAP;
      }
      last = { x, y, dx };
    }
    // Стрелка на конце
    const len = Math.hypot(last.dx, dy);
    const ux = last.dx / len;
    const uy = dy / len;
    ctx.globalAlpha = 0.6 * dim;
    ctx.strokeStyle = p === paddle ? '#e0f2fe' : paddleColor(p);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(last.x - ux * 12 - uy * 8, last.y - uy * 12 + ux * 8);
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(last.x - ux * 12 + uy * 8, last.y - uy * 12 - ux * 8);
    ctx.stroke();
  });
  ctx.restore();
}

// Анонс уровня и подсказка запуска — над пунктиром прицела.
function drawServeHint() {
  const cfg = state.levelConfig;
  const t = view.textScale;
  const cx = field.w / 2;
  const lines = [];
  if (cfg) {
    const diff = getDifficulty(state.difficulty);
    lines.push({ text: `${levelHeading()} · ${diff.name.toUpperCase()}`, f: font(700, 12), color: cfg.accent, gap: 0, spacing: true });
    lines.push({ text: `«${cfg.name}»`, f: font(700, 24), color: '#ffffff', gap: 30, glow: cfg.accent });
    if (cfg.subtitle) lines.push({ text: cfg.subtitle, f: font(400, 14), color: '#94a3b8', gap: 26 });
  }
  if (isOnline()) {
    lines.push({ text: 'Каждый запускает свой мяч', f: font(600, 15), color: '#38bdf8', gap: 34 });
    lines.push({ text: view.touch ? 'Коснитесь поля — мяч полетит туда' : 'Клик или ПРОБЕЛ — запуск', f: font(500, 12), color: '#94a3b8', gap: 22 });
  } else if (view.touch) {
    lines.push({ text: 'Коснитесь поля — мяч полетит туда', f: font(600, 15), color: '#38bdf8', gap: 34 });
    lines.push({ text: 'Платформу двигайте пальцем внизу', f: font(500, 12), color: '#94a3b8', gap: 22 });
  } else {
    lines.push({ text: 'Клик или ПРОБЕЛ — запуск', f: font(600, 15), color: '#38bdf8', gap: 34 });
    lines.push({ text: 'Прицел: тяните мышью с зажатой кнопкой, колесо или Q / E', f: font(500, 12), color: '#94a3b8', gap: 22 });
  }
  if (state.balls.length > 1) {
    lines.push({ text: '2 мяча: не урони ни один!', f: font(700, 13), color: '#c084fc', gap: 22 });
  }

  // Высокое поле: текст в свободной полосе над уровнем. Иначе — над пунктиром прицела.
  const total = lines.reduce((sum, l) => sum + l.gap * t, 0);
  let y = field.top >= total + 40 * t
    ? (field.top - total) / 2
    : paddle.y - aimLength() - 24 - total;

  ctx.save();
  if (state.aimTouched) ctx.globalAlpha = 0.3; // целится — не мешаем видеть блоки
  let widest = 0;
  lines.forEach(l => {
    ctx.font = l.f;
    widest = Math.max(widest, ctx.measureText(l.text).width);
  });
  const boxW = Math.min(field.w - 12, widest + 48);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.55)';
  roundRect(cx - boxW / 2, y - 16 * t, boxW, total + 32 * t, 14);
  ctx.fill();
  lines.forEach(l => {
    y += l.gap * t;
    ctx.letterSpacing = l.spacing ? '1.5px' : '0px';
    if (l.glow) {
      ctx.shadowColor = l.glow;
      ctx.shadowBlur = 14;
    }
    centerText(l.text, cx, y, l.f, l.color);
    ctx.shadowBlur = 0;
  });
  ctx.letterSpacing = '0px';
  ctx.restore();
}

// Баннер «Уровень пройден» со звёздами.
function drawClearBanner() {
  const info = state.clearInfo;
  if (!info) return;
  const t = view.textScale;
  const cx = field.w / 2;
  const cy = field.h / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
  const bw = Math.min(field.w - 20, 400 * t);
  roundRect(cx - bw / 2, cy - 95 * t, bw, 190 * t, 16);
  ctx.fill();

  ctx.shadowColor = '#4ade80';
  ctx.shadowBlur = 16;
  centerText(state.boss ? 'БОСС ПОВЕРЖЕН!' : 'УРОВЕНЬ ПРОЙДЕН!', cx, cy - 58 * t, font(800, 26), '#ffffff');
  ctx.shadowBlur = 0;

  ctx.font = font(400, 40);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [0, 1, 2].forEach(i => {
    ctx.fillStyle = i < info.stars ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
    ctx.fillText('★', cx + (i - 1) * 48 * t, cy - 8 * t);
  });

  const hints = ['Пройден', 'Без потери жизни', `Быстрее ${info.parSeconds} сек`];
  const detail = `Время: ${info.seconds} сек · Бонус за жизни: +${info.bonus}`;
  centerText(detail, cx, cy + 36 * t, font(500, 13), '#cbd5e1');
  centerText(hints.map((h, i) => `${i < info.stars ? '★' : '☆'} ${h}`).join('   '), cx, cy + 60 * t, font(500, 11), '#94a3b8');
  ctx.restore();
}

function drawPauseLabel() {
  const t = view.textScale;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 10;
  centerText('ПАУЗА', field.w / 2, field.h / 2, font(700, 32), 'rgba(255, 255, 255, 0.9)');
  const hint = view.touch ? 'Коснитесь поля, чтобы продолжить' : 'Клик, Пробел или P — продолжить';
  centerText(hint, field.w / 2, field.h / 2 + 32 * t, font(500, 14), '#94a3b8');
  ctx.restore();
}

export function draw() {
  const now = performance.now();
  // Холст в разрешении экрана, рисуем в единицах поля
  ctx.setTransform(view.renderScale, 0, 0, view.renderScale, 0, 0);
  ctx.clearRect(0, 0, field.w, field.h);

  ctx.save();
  // Тряска экрана при взрывах и попаданиях
  if (state.screenShake > 0) {
    ctx.translate((Math.random() - 0.5) * state.screenShake * 1.5, (Math.random() - 0.5) * state.screenShake * 1.5);
  }

  drawBackgroundGrid();
  drawBricks(now);
  drawBoss();

  ctx.save();
  state.particles.forEach(p => p.draw(ctx));
  ctx.restore();

  drawCapsules();
  drawLasers();
  drawProjectiles();
  drawPaddle(now);
  drawAim(now);
  drawBalls();
  drawFloaters();
  drawHud();
  drawScoreboard();

  if (state.gameState === 'SERVE') drawServeHint();
  else if (state.gameState === 'PAUSED') drawPauseLabel();
  else if (state.gameState === 'CLEAR') drawClearBanner();
  drawNotice();

  ctx.restore();
}
