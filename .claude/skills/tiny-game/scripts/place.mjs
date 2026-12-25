// Место картинкой, без браузера: place.mjs <игра> <место> '<состояние JSON>' <куда> [во сколько раз крупнее]
// Для игр, устроенных как Ually: js/world.js (createWorld) и js/story.js (PLACES).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const [, , game, id, state = '{}', out = '.', zoom = '3'] = process.argv, from = (f) => import(new URL(`../../../../${game}/js/${f}`, import.meta.url));
if (!game) { console.log("place.mjs <игра> <место> '<состояние JSON>' <куда> [крупнее]"); process.exit(1); }

/** Точки 0 и 1 → PNG в два цвета. */
export function png(bits, w, h, k, pal) {
  const row = w * k * 3 + 1, raw = Buffer.alloc(row * h * k);
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) { const c = pal[bits[((y / k) | 0) * w + ((x / k) | 0)] ? 1 : 0], o = y * row + 1 + x * 3; raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; }
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), a = Buffer.alloc(4), z = Buffer.alloc(4); a.writeUInt32BE(data.length); z.writeUInt32BE(crc32(b)); return Buffer.concat([a, b, z]); }, head = Buffer.alloc(13);
  head.writeUInt32BE(w * k, 0); head.writeUInt32BE(h * k, 4); head[8] = 8; head[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const { createWorld } = await from('world.js'), { PLACES } = await from('story.js'), P = PLACES[id]; if (!P) { console.log('мест с таким именем нет, есть:', Object.keys(PLACES).join(', ')); process.exit(1); }
const world = createWorld(P, JSON.parse(state), P.start), pal = P.pal.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))); mkdirSync(out, { recursive: true });
for (const mode of Object.keys(P.LOOK)) { const t = performance.now(), { S, bits } = world.view(mode), file = join(out, `${id}-${mode}.png`); writeFileSync(file, png(bits, S.w, S.h, +zoom, pal)); console.log(file, `${S.w}×${S.h}, посчитано за ${Math.round(performance.now() - t)} мс`); }
