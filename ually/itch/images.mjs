// Обложка и баннер для itch.io: node images.mjs → images/cover.png (630×500) и images/banner.png (960×300).
// Рисует их сама игра, браузер не нужен. Поменялось кафе — запустите ещё раз. Снимки экрана (screenshot-*.png) сделаны в самой игре.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'images'), ZOOM = 2;
// игре нужен экран: даём ей ненастоящий, а готовые точки забираем сами. #en — чтобы вывеска была английской
Object.assign(globalThis, { location: { hash: '#en' }, devicePixelRatio: 1, innerWidth: 300, innerHeight: 200, document: { getElementById: () => null }, getComputedStyle: () => ({}) });
const { createScreen } = await import('../js/screen.js'), { createWorld } = await import('../js/world.js'), { PLACES } = await import('../js/story.js'), { figure } = await import('../js/juna.js'), { width } = await import('../js/font.js');

function png(px, w, h, pal) {
  const colors = pal.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))), row = w * ZOOM * 3 + 1, raw = Buffer.alloc(row * h * ZOOM);
  for (let y = 0; y < h * ZOOM; y++) for (let x = 0; x < w * ZOOM; x++) raw.set(colors[px[Math.floor(y / ZOOM) * w + Math.floor(x / ZOOM)] ? 1 : 0], y * row + 1 + x * 3);
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w * ZOOM, 0); head.writeUInt32BE(h * ZOOM, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Кафе: круг из точки, где стоит Юна, — мир в наушниках, вокруг — тишина. juna: false — круг во весь рисунок, без неё. */
function cafe(name, w, h, [camX, camY], juna, over) {
  innerWidth = w; innerHeight = h;
  const at = [80, 68, 3], place = PLACES.cafe, world = createWorld(place, { seen: 1, sign: 1, guests: 1, chairA: 1, chairB: 1, tea: 1 }, at);
  const scr = createScreen({ style: {}, getContext: () => ({ createImageData: (W, H) => ({ data: new Uint8ClampedArray(W * H * 4) }), putImageData() {} }) }), heard = world.view('heard'), { S } = heard;
  scr.camX = S.ox + Math.round((S.w - w) / 2) + camX; scr.camY = S.oy + Math.round((S.h - h) / 2) + camY;
  const [x, y] = scr.where(...at);
  scr.world(heard, 1, juna ? [scr.person(figure({ phones: 'on' }), ...at, false)] : [], { from: world.view('silent'), x, y: y - 8, r: juna ? 104 : 1e4 });
  over(scr); mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, name), png(scr.px, w, h, place.pal)); console.log(name, `${w * ZOOM}×${h * ZOOM}`);
}

cafe('cover.png', 315, 250, [0, -36], true, (scr) => scr.text('ually', 166, 9, 0, 6));
// на баннере — название, как на заставке: Юна стоит на месте пропавших букв
cafe('banner.png', 480, 150, [-116, -36], false, (scr) => {
  const k = 5, x = 16, y = 52, gap = (width('us') + 1) * k;
  scr.text('ually', x + gap, y, 1, k); scr.rect(x, y + 7 * k + 1, width('usually') * k, 1, 1); scr.art(figure({ phones: 'on' }), x + Math.round(gap / 2) - 1, y + 7 * k - 1, 1);
});
