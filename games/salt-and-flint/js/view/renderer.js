// Картинка матча на Canvas 2D: сборка кадра. Только читает состояние, правила матча о ней не знают.
// Слои: земля, отсвет неона, лежачее, стоячее по глубине, снаряды и частицы, туман, верх зданий над ним, полоски и флажки, призрак стройки, надписи.
import { BUILDINGS } from '../data/rules.js';
import { createFog } from './fog.js';
import { createGlow } from './glow.js';
import { createGround } from './ground.js';
import { HALF_H, HALF_W } from './iso.js';
import { createHouses, sectionAt } from './houses.js';
import { createLids } from './lids.js';
import { createMarks } from './marks.js';
import { createPeople, frameOf } from './people.js';
import { createScenery, visibleRange } from './scenery.js';
import { SIGHT } from './eyes.js';

export { frameOf, facing } from './people.js';

const byDepth = (a, b) => a.d - b.d;

export function createRenderer(canvas, camera, match, { sprites, effects, relief, eyes }) {
  const c = canvas.getContext('2d', { alpha: false }), { grid } = match, n = grid.n;
  const ground = createGround(match, sprites, relief, eyes), fog = createFog(relief, eyes), scenery = createScenery(match, relief, eyes, sprites), houses = createHouses(relief, sprites, effects), people = createPeople(sprites, relief, eyes), marks = createMarks(match, relief, eyes, sprites, camera), lids = createLids(relief, eyes, fog, houses), glow = createGlow();
  // Списки переиспользуются, чтобы не создавать объекты в каждом кадре
  const pool = [], flat = [], standing = [], gates = [], units = [], walkers = [], shown = [];
  let listed = null, turned = 0, sails = 0, wave = 0, last = 0;
  const snap = (v) => Math.round(v * camera.zoom) / camera.zoom;

  /** Недвижимое меняется только вместе со списком построек: тогда же оно и раскладывается по глубине. */
  function arrange() {
    listed = eyes.buildings; flat.length = 0; standing.length = 0; gates.length = 0; let used = 0;
    for (const h of listed) {
      const rule = BUILDINGS[h.kind]; if (h.kind === 'road') { if (!h.done) flat.push({ h, road: true, d: h.x + h.y + 1 }); continue; }
      const o = houses.record(h, pool[used] ?? (pool[used] = {})); used++;
      if (rule.open) flat.push(o); else { standing.push(o); if (rule.gate) gates.push(o); }
    }
    for (const item of scenery.crags) standing.push(item);
    flat.sort(byDepth); standing.sort(byDepth);
  }

  /** Попадает ли здание в окно. */
  const inView = (o, [l, t, r, b]) => o.px + o.size * HALF_W > l && o.px - o.size * HALF_W < r && o.py + 12 > t && o.py - o.img.height - 40 < b;

  /** Кто из людей на виду и в каком кадре. */
  function muster(alpha, time, [l, t, r, b]) {
    let count = 0; walkers.length = 0; for (const g of gates) g.riders.length = 0;
    for (const u of match.state.units) {
      if (!eyes.shows(u)) continue; const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha, px = (x - y) * HALF_W, py = (x + y) * HALF_H - relief.lift(x, y); if (px < l - 70 || px > r + 70 || py < t - 30 || py > b + 110) continue;
      const o = units[count] ?? (units[count] = {}); count++; o.u = u; o.d = x + y; o.px = px; o.py = py; o.frame = frameOf(u, time); walkers.push(o);
      o.gate = null; for (const g of gates) if (g.h.done && x >= g.h.x && x < g.h.x + g.size && y >= g.h.y && y < g.h.y + g.size) { o.gate = g; g.riders.push(o); break; }
    }
    walkers.sort(byDepth);
  }

  /** Ворота и те, кто в проходе: сквозь арку их видно целиком, за стеной — бледным силуэтом. */
  function gate(o) {
    houses.draw(c, o, sails, wave); if (!o.riders.length) return;
    c.save(); houses.clipArch(c, o); for (const r of o.riders) people.draw(c, r, snap); c.restore();
    c.globalAlpha = 0.4; for (const r of o.riders) people.draw(c, r, snap); c.globalAlpha = 1;
  }

  function still(o, view) {
    if (o.crag) { if (scenery.seenCrag(o)) scenery.crag(c, o); return; }
    if (!inView(o, view)) return; if (o.riders) gate(o); else houses.draw(c, o, sails, wave);
    shown.push(o);
  }

  /** Стоячее от дальнего к ближнему: деревья и камни идут по диагоналям карты, здания и люди вливаются между ними. */
  function stand(view) {
    const [first, last, u0, u1] = visibleRange(n, view, relief.most); let s = 0, w = 0;
    const until = (depth) => {
      for (;;) {
        const house = s < standing.length ? standing[s].d : Infinity, walker = w < walkers.length ? walkers[w].d : Infinity;
        if (house <= walker) { if (!(house < depth)) return; still(standing[s++], view); }
        else { if (!(walker < depth)) return; const o = walkers[w++]; if (!o.gate) people.draw(c, o, snap); }
      }
    };
    for (let k = first; k <= last; k++) { until(k + 1); scenery.diagonal(c, k, u0, u1); }
    until(Infinity);
  }

  return {
    /** alpha — доля шага матча, прошедшая с последнего расчёта; scene — выделение, призрак стройки, рамка. */
    draw(alpha, time, scene) {
      const { state } = match, view = camera.view(), z = camera.zoom;
      if (scene.playing) turned += Math.max(0, Math.min(100, time - last)) / 150; last = time; sails = Math.floor(turned) % 4; wave = Math.floor(time / 170) % 4;
      c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = z < 1; c.fillStyle = '#0b0a1a'; c.fillRect(0, 0, camera.w, camera.h);
      c.setTransform(z, 0, 0, z, Math.round(camera.w / 2 - camera.x * z), Math.round(camera.h / 2 - camera.y * z));
      ground.draw(c, view, time, z);
      if (listed !== eyes.buildings) arrange(); scenery.cover(); muster(alpha, time, view); shown.length = 0;
      glow.draw(c, flat, inView, view); glow.draw(c, standing, inView, view);
      // Лежачее
      const picked = scene.building ? eyes.buildings.find((h) => h.id === scene.building) : null;
      for (const o of flat) {
        if (o.road) { if (eyes.levels[o.h.y * n + o.h.x] !== SIGHT.never) marks.roadSite(c, o.h.x, o.h.y); }
        else if (inView(o, view)) { houses.draw(c, o, sails, wave); shown.push(o); }
      }
      marks.zones(c, scene, picked, z); if (picked) marks.picked(c, picked, z);
      people.fallen(c, effects.fallen);
      for (const o of walkers) if (scene.squads.has(o.u.squad)) marks.select(c, o, true, snap); else if (scene.focus && o.u.squad === scene.focus) marks.select(c, o, false, snap);

      stand(view);
      if (scene.playing) for (const o of shown) houses.smoke(o);
      marks.shots(c, state.shots, alpha);
      effects.rings(c); for (const p of effects.bits) { c.fillStyle = p.color; c.fillRect(snap(p.x), snap(p.y), p.size ?? 2, p.size ?? 2); }
      fog.draw(c, view, z, time); lids.draw(c, shown, sails, wave);

      // Поверх тумана
      for (const o of walkers) marks.unitBar(c, o, scene.squads, snap);
      for (const o of shown) marks.houseBar(c, o, houses.tall(o.h.kind), scene.building, z, snap);
      people.banners(c, match, alpha, z, scene.squads, snap);
      if (scene.plan) marks.plan(c, scene.plan, (kind, x, y) => sprites.building(kind, eyes.me, sectionAt(kind, x, y)));
      marks.orders(c, effects.marks, scene.wish, time);
      marks.screen(c, effects.notes, scene.box, scene.cursor);
    },
  };
}
