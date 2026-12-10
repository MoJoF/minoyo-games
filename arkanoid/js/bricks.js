// --- БЛОКИ: постройка уровня, урон, взрывы, особые блоки ---
import { BRICK_LAYOUT, BOMB_CHAIN_DELAY_STEPS, REGEN_STEPS, getBrickProps } from './config.js';
import { field, state } from './state.js';
import { spawnParticles, addFloater, shake, hitStop } from './effects.js';
import { addBrickScore } from './scoring.js';
import { maybeDropCapsule } from './powerups.js';
import { spawnExtraBall } from './balls.js';
import { sound } from './sound.js';

// Строит сетку блоков из карты уровня. offsetTop сдвигает сетку вниз (уровни с боссом).
export function initBricks(grid, offsetTop = BRICK_LAYOUT.offsetTop) {
  const bricks = [];
  const rows = grid.length;
  const cols = Math.max(...grid.map(row => row.length));

  const { padding, height, sideMargin } = BRICK_LAYOUT;
  const totalAvailableWidth = field.w - sideMargin;
  const brickWidth = Math.floor((totalAvailableWidth - (cols - 1) * padding) / cols);
  const totalGridWidth = cols * brickWidth + (cols - 1) * padding;
  const offsetLeft = Math.floor((field.w - totalGridWidth) / 2);
  const portals = [];

  for (let r = 0; r < rows; r++) {
    bricks[r] = [];
    for (let c = 0; c < cols; c++) {
      const char = grid[r][c] || '.';
      if (char === '.' || char === ' ') {
        bricks[r][c] = { hp: 0 };
        continue;
      }

      const props = getBrickProps(char, r);
      const x = offsetLeft + c * (brickWidth + padding);
      const brick = {
        ...props,
        x,
        baseX: x,
        y: offsetTop + r * (height + padding),
        width: brickWidth,
        height: height,
        hp: props.maxHp,
        type: char,
        r,
        c,
        revealed: !props.isInvisible,
        regenSteps: 0,
        flash: 0
      };
      bricks[r][c] = brick;
      if (brick.isPortal) portals.push(brick);
    }
  }

  // Движущиеся блоки ездят по непрерывному ряду пустых клеток слева и справа.
  const cell = brickWidth + padding;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = bricks[r][c];
      if (!b.isMoving) continue;
      let left = 0;
      while (c - left - 1 >= 0 && bricks[r][c - left - 1].hp === 0) left++;
      let right = 0;
      while (c + right + 1 < cols && bricks[r][c + right + 1].hp === 0) right++;
      b.moveMin = b.baseX - left * cell;
      b.moveMax = b.baseX + right * cell;
      b.movePhase = (c * 0.9 + r * 1.7);
    }
  }

  // Порталы связываются парами в порядке появления: 1-й ↔ 2-й, 3-й ↔ 4-й…
  for (let i = 0; i + 1 < portals.length; i += 2) {
    portals[i].partner = portals[i + 1];
    portals[i + 1].partner = portals[i];
  }
  // Одинокий портал без пары работает как сталь
  if (portals.length % 2 === 1) {
    const lone = portals[portals.length - 1];
    lone.isPortal = false;
    lone.isSteel = true;
  }

  state.bricks = bricks;
  state.portals = portals;
}

// Блоки, которые нужно разбить для прохождения уровня.
export function isRequired(b) {
  return b.hp > 0 && !b.isSteel && !b.isPortal;
}

export function forEachBrick(fn) {
  const { bricks } = state;
  for (let r = 0; r < bricks.length; r++) {
    const row = bricks[r];
    for (let c = 0; c < row.length; c++) {
      const b = row[c];
      if (b.hp > 0) fn(b);
    }
  }
}

export function countRequired() {
  let n = 0;
  forEachBrick(b => { if (isRequired(b)) n++; });
  return n;
}

// Суммарная прочность разрушаемых блоков (для расчёта времени на 3 звезды).
export function totalRequiredHp() {
  let n = 0;
  forEachBrick(b => { if (isRequired(b)) n += b.maxHp; });
  return n;
}

// Неуязвим ли блок для урона сейчас.
export function isImmune(b) {
  return b.isSteel || b.isPortal || (b.isLock && !state.keysUnlocked);
}

// Движение и регенерация — раз в шаг симуляции.
export function updateBricks() {
  const t = state.levelSteps;
  forEachBrick(b => {
    if (b.flash > 0) b.flash--;
    if (b.isMoving && b.moveMax > b.moveMin) {
      const mid = (b.moveMin + b.moveMax) / 2;
      const amp = (b.moveMax - b.moveMin) / 2;
      b.x = mid + Math.sin(t * 0.025 + b.movePhase) * amp;
    }
    if (b.isRegen && b.hp < b.maxHp) {
      b.regenSteps++;
      if (b.regenSteps >= REGEN_STEPS) {
        b.regenSteps = 0;
        b.hp++;
        spawnParticles(b.x + b.width / 2, b.y + b.height / 2, '#6ee7b7', 6);
      }
    }
  });
}

function onKeyCollected(b) {
  state.keysUnlocked = true;
  sound.unlock();
  addFloater('🔓 Замки открыты', b.x + b.width / 2, b.y - 6, '#fde047', 15);
  forEachBrick(other => {
    if (other.isLock) {
      other.flash = 20;
      spawnParticles(other.x + other.width / 2, other.y + other.height / 2, '#fde047', 8);
    }
  });
}

function destroyBrick(b, source) {
  b.hp = 0;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  addBrickScore(b.points, cx, cy);
  spawnParticles(cx, cy, b.color, source === 'explosion' ? 6 : 10);

  if (b.isKey) onKeyCollected(b);
  if (b.isMulti) spawnExtraBall(cx, cy);
  if (source !== 'explosion') maybeDropCapsule(cx, cy);
}

// Наносит урон блоку. source: 'ball' | 'fire' | 'laser' | 'explosion'.
// Возвращает 'immune', 'damaged' или 'destroyed'.
export function damageBrick(b, source = 'ball') {
  if (b.hp <= 0) return 'destroyed';
  if (isImmune(b)) return 'immune';

  b.revealed = true;
  b.regenSteps = 0;

  if (b.isBomb) {
    explodeBrick(b);
    return 'destroyed';
  }

  if (source === 'fire') {
    destroyBrick(b, source);
    return 'destroyed';
  }

  b.hp--;
  b.flash = 6;
  if (source !== 'explosion') sound.hitBrick(b.r);

  if (b.hp <= 0) {
    destroyBrick(b, source);
    return 'destroyed';
  }
  spawnParticles(b.x + b.width / 2, b.y + b.height / 2, b.color, 5);
  return 'damaged';
}

// Взрыв бомбы: бьёт соседей в радиусе 1 клетки, соседние бомбы детонируют по цепочке.
// Цепочка идёт по шагам симуляции, поэтому замирает на паузе и обрывается при смене уровня.
export function explodeBrick(bomb) {
  if (!bomb || bomb.hp <= 0) return;

  bomb.hp = 0;
  const cx = bomb.x + bomb.width / 2;
  const cy = bomb.y + bomb.height / 2;
  addBrickScore(bomb.points, cx, cy);
  sound.explode();
  sound.vibrate(40);
  shake(9);
  hitStop(3);

  spawnParticles(cx, cy, '#ff6b35', 24, 2.2);
  spawnParticles(cx, cy, '#fbbf24', 16, 1.8);

  const { bricks } = state;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const row = bricks[bomb.r + dr];
      const nb = row ? row[bomb.c + dc] : null;
      if (!nb || nb.hp <= 0 || isImmune(nb)) continue;

      if (nb.isBomb) {
        state.scheduled.push({ at: state.levelSteps + BOMB_CHAIN_DELAY_STEPS, run: () => explodeBrick(nb) });
      } else {
        damageBrick(nb, 'explosion');
      }
    }
  }
}
