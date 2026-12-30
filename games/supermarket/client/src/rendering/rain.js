// Дождь над улицей в день с событием «Дождь». Только вид, как снег (snow.js): капли — функция времени и номера,
// мир покрыт повторяющимся квадратом; рисуются только над клетками улицы.

const PERIOD = 128;
const DROPS = 36;
const FALL = 260;
const COLOR = 'rgba(170, 200, 235, 0.6)';
/** Капля: ширина и длина, px. */
const DROP_W = 1;
const DROP_H = 8;

/** Детерминированное «случайное» 0…1 по номеру капли и признаку. */
function hash(i, salt) {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 11, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
}

const RAIN = Array.from({ length: DROPS }, (_, i) => ({ x: hash(i, 1) * PERIOD, y: hash(i, 2) * PERIOD, speed: FALL * (0.8 + hash(i, 3) * 0.4) }));

export function drawRain(ctx, seconds, cam, width, height, ts, isOutdoor) {
  ctx.fillStyle = COLOR;
  for (let py = Math.floor(cam.y / PERIOD) * PERIOD; py < cam.y + height; py += PERIOD) {
    for (let px = Math.floor(cam.x / PERIOD) * PERIOD; px < cam.x + width; px += PERIOD) {
      for (const drop of RAIN) {
        const x = px + drop.x;
        const y = py + ((drop.y + seconds * drop.speed) % PERIOD);
        if (isOutdoor(Math.floor(x / ts), Math.floor(y / ts))) ctx.fillRect(Math.round(x - cam.x), Math.round(y - cam.y), DROP_W, DROP_H);
      }
    }
  }
}
