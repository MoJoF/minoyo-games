// Обложки для CrazyGames: node images.mjs → images/cover-*.png трёх обязательных размеров. На них только название игры.
// Рисует сама игра, браузер не нужен; увеличение целое, поэтому точки остаются ровными.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'images');
// игре нужен экран: даём ей ненастоящий, а готовые точки забираем сами. #en — чтобы вывеска была английской
Object.assign(globalThis, { location: { hash: '#en' }, devicePixelRatio: 1, innerWidth: 300, innerHeight: 200, document: { getElementById: () => null }, getComputedStyle: () => ({}) });
const { createScreen } = await import('../js/screen.js'), { createWorld } = await import('../js/world.js'), { PLACES } = await import('../js/story.js'), { figure } = await import('../js/juna.js'), { width } = await import('../js/font.js');

function png(px, w, h, pal, ZOOM) {
  const colors = pal.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))), row = w * ZOOM * 3 + 1, raw = Buffer.alloc(row * h * ZOOM);
  for (let y = 0; y < h * ZOOM; y++) for (let x = 0; x < w * ZOOM; x++) raw.set(colors[px[Math.floor(y / ZOOM) * w + Math.floor(x / ZOOM)] ? 1 : 0], y * row + 1 + x * 3);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w * ZOOM, 0); head.writeUInt32BE(h * ZOOM, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Комната: круг из точки, где стоит Юна, — мир в наушниках, вокруг — тишина. */
function room(name, w, h, zoom, [camX, camY], radius, over) {
  innerWidth = w; innerHeight = h;
  const place = PLACES.room, at = AT, world = createWorld(place, { awake: 1, blinds: 1, watered: 1, phones: 1 }, at);
  const scr = createScreen({ style: {}, getContext: () => ({ createImageData: (W, H) => ({ data: new Uint8ClampedArray(W * H * 4) }), putImageData() {} }) }), heard = world.view('heard'), { S } = heard;
  scr.camX = S.ox + Math.round((S.w - w) / 2) + camX; scr.camY = S.oy + Math.round((S.h - h) / 2) + camY;
  const [x, y] = scr.where(...at);
  scr.world(heard, 1, [scr.person(figure({ phones: 'on' }), ...at, false)], { from: world.view('silent'), x, y: y - 8, r: radius });
  over(scr); mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, name), png(scr.px, w, h, place.pal, zoom)); console.log(name, `${w * zoom}×${h * zoom}`);
}

/** Название: x, y — левый верхний угол в точках, k — крупность. */
const AT = PLACES.room.start;
const title = (x, y, k) => (scr) => scr.text('ually', x, y, 0, k);
const mid = (w, k) => Math.round((w - width('ually') * k) / 2);

room('cover-1920x1080.png', 384, 216, 5, [-60, -4], 56, title(20, 84, 4));
room('cover-800x1200.png', 200, 300, 4, [6, -40], 56, title(mid(200, 7), 30, 7));
room('cover-800x800.png', 400, 400, 2, [0, -40], 56, title(mid(400, 9), 36, 9));
