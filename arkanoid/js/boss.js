// --- БОСС: последний уровень каждого мира ---
// Босс — пиксельный спрайт, который ездит под потолком, стреляет в платформу
// и теряет HP от мяча и лазеров. Попадание снаряда оглушает платформу.
import { getCharColor } from './config.js';
import { field, state, paddle } from './state.js';
import { spawnParticles, addFloater, shake, hitStop, showNotice } from './effects.js';
import { addScore } from './scoring.js';
import { sound } from './sound.js';

const BOSS_TOP = 40;
const STUN_STEPS = 50;
const PROJECTILE_RADIUS = 7;

export function createBoss(cfg) {
  const pixel = cfg.pixel || 9;
  const cols = Math.max(...cfg.sprite.map(r => r.length));
  const w = cols * pixel;
  const h = cfg.sprite.length * pixel;
  return {
    name: cfg.name,
    sprite: cfg.sprite,
    pixel,
    x: (field.w - w) / 2,
    y: BOSS_TOP + field.top,
    w,
    h,
    hp: cfg.hp,
    maxHp: cfg.hp,
    speed: cfg.speed || 1.4,
    dir: 1,
    fireEvery: cfg.fireEvery || 150,
    fireTimer: 90,
    flash: 0,
    dead: false,
    // Цвета пикселей считаем один раз
    colors: cfg.sprite.map(row => [...row].map(ch => (ch === '.' ? null : getCharColor(ch))))
  };
}

// Нижний край босса — от него начинается сетка блоков-щитов.
export function bossBottom(cfg) {
  return BOSS_TOP + field.top + cfg.sprite.length * (cfg.pixel || 9);
}

function enraged(boss) {
  return boss.hp <= boss.maxHp / 2;
}

export function updateBoss() {
  const boss = state.boss;
  if (!boss || boss.dead) return;
  if (boss.flash > 0) boss.flash--;

  const speed = boss.speed * (enraged(boss) ? 1.5 : 1);
  boss.x += boss.dir * speed;
  if (boss.x < 16) { boss.x = 16; boss.dir = 1; }
  if (boss.x + boss.w > field.w - 16) { boss.x = field.w - 16 - boss.w; boss.dir = -1; }

  boss.fireTimer--;
  if (boss.fireTimer <= 0) {
    boss.fireTimer = Math.round(boss.fireEvery * (enraged(boss) ? 0.6 : 1));
    fire(boss);
  }
}

// Выстрел в сторону платформы (в онлайне — случайного игрока).
function fire(boss) {
  const sx = boss.x + boss.w / 2;
  const sy = boss.y + boss.h;
  const target = state.paddles[Math.floor(Math.random() * state.paddles.length)] || paddle;
  const tx = target.x + target.width / 2;
  const ty = target.y;
  const dist = Math.hypot(tx - sx, ty - sy) || 1;
  const speed = enraged(boss) ? 4.6 : 3.6;
  state.projectiles.push({ x: sx, y: sy, vx: ((tx - sx) / dist) * speed, vy: ((ty - sy) / dist) * speed });
}

export function updateProjectiles() {
  const list = state.projectiles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.x += p.vx;
    p.y += p.vy;
    const hit = state.paddles.find(pd =>
      p.y + PROJECTILE_RADIUS >= pd.y &&
      p.y - PROJECTILE_RADIUS <= pd.y + pd.height &&
      p.x >= pd.x - PROJECTILE_RADIUS &&
      p.x <= pd.x + pd.width + PROJECTILE_RADIUS);
    if (hit) {
      list.splice(i, 1);
      hit.stun = STUN_STEPS;
      sound.stun();
      sound.vibrate(80);
      shake(8);
      spawnParticles(p.x, hit.y, '#fb923c', 14);
      addFloater('Оглушение!', hit.x + hit.width / 2, hit.y - 16, '#fb923c', 15);
    } else if (p.y > field.h + 20 || p.x < -20 || p.x > field.w + 20) {
      list.splice(i, 1);
    }
  }
}

export function hitBoss(damage, x, y) {
  const boss = state.boss;
  if (!boss || boss.dead) return;
  boss.hp = Math.max(0, boss.hp - damage);
  boss.flash = 8;
  sound.bossHit();
  spawnParticles(x, y, '#fde68a', 8);
  addScore(100 * damage, x, y);

  if (boss.hp === 0) {
    boss.dead = true;
    state.projectiles = [];
    sound.explode();
    sound.vibrate(150);
    shake(16);
    hitStop(10);
    const cx = boss.x + boss.w / 2;
    const cy = boss.y + boss.h / 2;
    for (let i = 0; i < 6; i++) {
      spawnParticles(cx + (Math.random() - 0.5) * boss.w, cy + (Math.random() - 0.5) * boss.h, '#ff6b35', 14, 2);
    }
    spawnParticles(cx, cy, '#fbbf24', 40, 2.4);
    addScore(2000, cx, cy, '#fbbf24');
    showNotice(`${boss.name} повержен!`, 150);
  }
}

export const PROJECTILE_SIZE = PROJECTILE_RADIUS;
