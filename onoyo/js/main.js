// Сборка: цикл игры, камера, эффекты. Логика — в sim.js, картинка — в gl.js и models.js.
import { createRenderer } from './gl.js';
import { createInput } from './input.js';
import { newWorld, step, STEP, isPlayer } from './sim.js';
import { buildLevel, LIGHTS } from './level.js';
import { drawFighter } from './models.js';
import { drawHud } from './hud.js';
import { play, startAudio, musicTick, toggleMute, isMuted } from './audio.js';
import { perspective, lookAt, mat4Mul, lerp, lerpAng, clamp, norm, sub, cross, root } from './math.js';

const FOV = 0.55, DETAIL = [['крупные', 74], ['средние', 100], ['мелкие', 135]];
const canvas = document.getElementById('game');
const R = createRenderer(canvas);
const store = { get(k, d) { try { return localStorage.getItem('onoyo.' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('onoyo.' + k, v); } catch { /* хранилище закрыто */ } } };

if (!R) { canvas.hidden = true; document.getElementById('fail').hidden = false; } else start();

function start() {
  const input = createInput(canvas);
  let detail = clamp(+store.get('detail', 1) | 0, 0, 2);
  const g = {
    mode: 'title', world: newWorld(1), time: 0, fps: 60, best: +store.get('best', 0) || 0, numbers: [], waveMsg: 0, hint: 0, pad: false,
    touch: false, stick: null, held: input.held, taps: [], canFull: !!document.fullscreenEnabled, full: false,
    showFps: store.get('fps', '1') === '1', muted: false, detailName: DETAIL[detail][0], project,
  };
  const cam = { x: 0, z: 4, yaw: 0.5, dist: 15, shake: 0, vp: null, eye: null, aspect: 1 };
  const parts = [], vis = new Map(), trail = new Float32Array(7 * 6 * 400), flash = [0, 0, 0, 0];
  input.onFirst = startAudio;

  // неподвижный мир — один раз
  buildLevel((shape, x, y, z, sx, sy, sz, c, em, rot = 0, tilt = 0) => {
    const m = root(x, y, z, rot);
    if (tilt) m.set(mat4Mul(m, new Float32Array([Math.cos(tilt), -Math.sin(tilt), 0, 0, Math.sin(tilt), Math.cos(tilt), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])));
    for (let i = 0; i < 3; i++) { m[i] *= sx; m[4 + i] *= sy; m[8 + i] *= sz; }
    R.still.batch.push(shape, m, c, em);
  });
  R.still.upload();

  const resize = () => R.resize(DETAIL[detail][1]);
  addEventListener('resize', resize); resize();
  document.addEventListener('visibilitychange', () => { if (document.hidden && g.mode === 'play' && !g.world.over) g.mode = 'pause'; });
  addEventListener('blur', () => { if (g.mode === 'play' && !g.world.over) g.mode = 'pause'; });

  function begin() {
    g.world = newWorld((Math.random() * 1e9) | 0); g.mode = 'play'; g.numbers = []; g.hint = 9; g.waveMsg = 0;
    vis.clear(); parts.length = 0; acc = 0; input.takeOnce();
  }

  // ---------------------------------------------------------------- частицы и события боя
  const rnd = (a, b) => a + Math.random() * (b - a);
  function burst(x, y, z, n, c, sp, life, size = 0.09, grav = 9) {
    for (let i = 0; i < n && parts.length < 420; i++) { const a = rnd(0, 6.28), u = rnd(-0.2, 1), s = rnd(0.3, 1) * sp; parts.push({ x, y, z, vx: Math.sin(a) * s, vy: u * s, vz: Math.cos(a) * s, c, life: life * rnd(0.6, 1), age: 0, size, grav }); }
  }
  const number = (e, s, c) => g.numbers.push({ x: e.x + rnd(-0.3, 0.3), z: e.z, s: String(s), c, age: 0 });
  const PETAL = [1, 0.55, 0.72], SPARK = [1, 0.85, 0.45];
  function onEvent(e) {
    play(e);
    switch (e.type) {
      case 'hit':
        number(e, e.dmg, e.hero ? [255, 80, 90] : e.heavy ? [255, 205, 90] : [240, 235, 225]);
        burst(e.x, 1.1, e.z, e.heavy ? 16 : 9, e.hero ? [0.9, 0.1, 0.15] : [0.85, 0.16, 0.2], e.heavy ? 6 : 4.5, 0.5);
        cam.shake = Math.max(cam.shake, e.hero ? 0.28 : e.heavy ? 0.2 : 0.09);
        if (e.hero) flash.splice(0, 4, 0.8, 0.05, 0.1, 0.5);
        break;
      case 'parry': number(e, 'ПАРИРОВАНИЕ', [255, 225, 130]); burst(e.x, 1.3, e.z, 26, SPARK, 8, 0.45, 0.07); cam.shake = 0.22; flash.splice(0, 4, 1, 0.9, 0.6, 0.28); break;
      case 'block': burst(e.x, 1.25, e.z, 8, SPARK, 5, 0.3, 0.06); cam.shake = 0.1; break;
      case 'evade': number(e, 'мимо', [150, 210, 255]); break;
      case 'dodge': burst(e.x, 0.15, e.z, 7, [0.45, 0.45, 0.52], 2.5, 0.5, 0.12, 1); break;
      case 'iai': burst(e.x, 1, e.z, 14, [0.6, 0.85, 1], 5, 0.4, 0.07, 2); cam.shake = 0.16; break;
      case 'ult': burst(e.x, 1, e.z, 50, PETAL, 7, 1.4, 0.1, -0.5); flash.splice(0, 4, 1, 0.6, 0.8, 0.3); break;
      case 'whirl': burst(e.x, 0.9, e.z, 14, PETAL, 8, 0.8, 0.1, 0.5); cam.shake = Math.max(cam.shake, 0.08); break;
      case 'burst': burst(e.x, 0.8, e.z, 70, PETAL, 11, 1.3, 0.11, 2); cam.shake = 0.4; flash.splice(0, 4, 1, 0.75, 0.88, 0.4); break;
      case 'die': burst(e.x, 0.9, e.z, 26, [0.5, 0.12, 0.2], 4, 1, 0.1, 3); break;
      case 'spawn': burst(e.x, 0.2, e.z, 18, [0.35, 0.3, 0.45], 3, 0.9, 0.16, -1); break;
      case 'wave': g.waveMsg = 2; if (e.n > g.best && g.mode === 'play') { g.best = e.n; store.set('best', e.n); } break;
      default:
    }
  }
  const petals = Array.from({ length: 70 }, () => ({ x: rnd(-14, 14), y: rnd(0, 7), z: rnd(-14, 14), s: rnd(0, 6.28) }));

  // ---------------------------------------------------------------- камера
  function updateCamera(dt) {
    const heroes = g.world.ents.filter(isPlayer), k = 1 - Math.exp(-7 * dt);
    const x = heroes.reduce((s, e) => s + e.rx, 0) / heroes.length, z = heroes.reduce((s, e) => s + e.rz, 0) / heroes.length;
    cam.x = lerp(cam.x, x, k); cam.z = lerp(cam.z, z, k);
    if (g.mode === 'title') cam.yaw += dt * 0.12;
    else if (g.mode === 'play') cam.yaw += input.turn * dt * 2.2 - input.drag * 0.006;
    cam.dist = clamp(cam.dist + input.zoom * 1.2, 11, 26); input.zoom = 0; input.drag = 0;
    cam.shake *= Math.exp(-9 * dt);
    const pitch = g.mode === 'title' ? 0.55 : 0.82, d = g.mode === 'title' ? 14 : cam.dist, s = g.mode === 'pause' ? 0 : cam.shake;
    const at = [cam.x + rnd(-s, s), 0.8 + rnd(-s, s), cam.z + rnd(-s, s)];
    cam.eye = [at[0] + Math.sin(cam.yaw) * Math.cos(pitch) * d, at[1] + Math.sin(pitch) * d, at[2] + Math.cos(cam.yaw) * Math.cos(pitch) * d];
    cam.aspect = R.size.w / R.size.h; cam.at = at;
    // на высоком экране отдаляемся по ширине, чтобы было видно врагов по бокам
    const fov = cam.aspect < 1 ? 2 * Math.atan(Math.tan(FOV / 2) / Math.max(0.55, cam.aspect)) : FOV; cam.tan = Math.tan(fov / 2);
    cam.vp = mat4Mul(perspective(fov, cam.aspect, 1, 90), lookAt(cam.eye, at, [0, 1, 0]));
  }
  /** Точка мира → доля экрана [x, y] сверху-слева. */
  function project(p) {
    const m = cam.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= 0) return null;
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5, 0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5, w];
  }
  /** Угол от героини к точке земли под мышью. */
  function mouseAim(h) {
    if (input.pad || input.touch || !input.mouse.used || !cam.eye) return null;
    const nx = input.mouse.x / canvas.clientWidth * 2 - 1, ny = 1 - input.mouse.y / canvas.clientHeight * 2;
    const f = norm(sub(cam.at, cam.eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f), tx = nx * cam.tan * cam.aspect, ty = ny * cam.tan;
    const d = [f[0] + r[0] * tx + u[0] * ty, f[1] + r[1] * tx + u[1] * ty, f[2] + r[2] * tx + u[2] * ty]; if (d[1] > -0.02) return null;
    const t = (cam.eye[1] - 0.9) / -d[1], x = cam.eye[0] + d[0] * t - h.x, z = cam.eye[2] + d[2] * t - h.z;
    return Math.hypot(x, z) > 0.2 ? Math.atan2(x, z) : null;
  }
  function command() {
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), { lx, ly } = input;
    return { mx: c * lx - s * ly, mz: -s * lx - c * ly, aim: mouseAim(g.world.ents.find((e) => e.player === 0)), run: input.run, block: input.block, ...input.takeOnce() };
  }

  // ---------------------------------------------------------------- меню и клавиши
  function menuKeys() {
    const ui = input.takeUi(), has = (...k) => k.some((x) => ui.has(x));
    if (ui.has('Click') && input.tap) for (const z of g.taps) if (input.tap.x >= z.x && input.tap.x < z.x + z.w && input.tap.y >= z.y && input.tap.y < z.y + z.h) ui.add(z.key);
    if (g.mode === 'title') { if (has('Enter', 'Click', 'Pad0', 'Pad9')) begin(); return; }
    if (g.world.over) { if (g.world.overT > 1 && has('Enter', 'Click', 'Pad9', 'Pad0')) begin(); return; }
    if (has('Escape', 'KeyP', 'Pad9')) { g.mode = g.mode === 'play' ? 'pause' : 'play'; input.takeOnce(); return; }
    if (has('KeyG')) { detail = (detail + 1) % 3; g.detailName = DETAIL[detail][0]; store.set('detail', detail); resize(); }
    if (has('KeyM')) toggleMute();
    if (has('KeyV')) { g.showFps = !g.showFps; store.set('fps', g.showFps ? '1' : '0'); }
    if (has('Full', 'KeyO') && g.canFull) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); }
    if (g.mode === 'pause') { if (has('Enter')) begin(); if (has('Backspace')) location.href = '/'; input.takeOnce(); }
  }

  // ---------------------------------------------------------------- кадр
  let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    fpsT += dt; fpsN++; if (fpsT > 0.5) { g.fps = Math.round(fpsN / fpsT); fpsT = fpsN = 0; }
    input.poll(); g.pad = input.pad; g.touch = input.touch; g.stick = input.stick; g.full = !!document.fullscreenElement; menuKeys(); input.playing = g.mode === 'play' && !g.world.over; g.muted = isMuted(); musicTick();
    const run = g.mode === 'pause' ? 0 : dt; g.time += run;

    if (g.mode === 'play') {
      acc += dt;
      while (acc >= STEP) { step(g.world, [command()]); acc -= STEP; for (const e of g.world.events) onEvent(e); g.world.events.length = 0; }
    } else if (g.mode === 'title') acc = 0;
    const a = clamp(acc / STEP, 0, 1);
    for (const e of g.world.ents) { e.rx = lerp(e.px, e.x, a); e.rz = lerp(e.pz, e.z, a); e.rf = lerpAng(e.pf, e.f, a); }
    updateCamera(dt);

    const b = R.live; b.clear();
    const m = new Float32Array(16); m[15] = 1;
    const cube = (x, y, z, s, c, em) => { m[0] = m[5] = m[10] = s; m[12] = x; m[13] = y; m[14] = z; b.push('box', m, c, em); };
    const ids = new Set();
    let tn = 0;
    for (const e of g.world.ents) {
      ids.add(e.id); if (!vis.has(e.id)) vis.set(e.id, {});
      const v = vis.get(e.id); drawFighter(b, e, v, e.rx, e.rz, e.rf, run, g.time);
      for (let i = 1; i < v.trail.length && tn < trail.length / 7 - 6; i++) {
        const p = v.trail[i - 1], q = v.trail[i], k = i / v.trail.length, c = v.trailColor;
        for (const [pt, al] of [[p.a, 0.1 * k], [p.b, k], [q.b, k], [p.a, 0.1 * k], [q.b, k], [q.a, 0.1 * k]]) { trail.set([pt[0], pt[1], pt[2], c[0], c[1], c[2], al * 0.8], tn * 7); tn++; }
      }
    }
    for (const id of vis.keys()) if (!ids.has(id)) vis.delete(id);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += run; if (p.age > p.life) { parts.splice(i, 1); continue; }
      p.vy -= p.grav * run; p.x += p.vx * run; p.y = Math.max(0.05, p.y + p.vy * run); p.z += p.vz * run; const k = Math.exp(-2.5 * run); p.vx *= k; p.vz *= k;
      cube(p.x, p.y, p.z, p.size * (1 - p.age / p.life * 0.6), p.c, 0.8);
    }
    for (const p of petals) {
      p.y -= run * 0.55; p.x += run * (0.5 + Math.sin(g.time * 1.3 + p.s) * 0.7); p.z += run * Math.cos(g.time + p.s) * 0.5;
      if (p.y < 0.03) { p.y = rnd(4, 7); p.x = rnd(-14, 12); p.z = rnd(-14, 14); }
      cube(p.x, p.y, p.z, 0.085, PETAL, 0.55);
    }
    for (let i = g.numbers.length - 1; i >= 0; i--) if ((g.numbers[i].age += run) > 0.8) g.numbers.splice(i, 1);
    g.waveMsg -= run; g.hint -= run; flash[3] *= Math.exp(-7 * dt);

    const hero = g.world.ents.find((e) => e.player === 0), hs = project([hero.rx, 1, hero.rz]), fl = 0.92 + 0.08 * Math.sin(g.time * 9) * Math.sin(g.time * 5.3);
    drawHud(R, g);
    R.render({ vp: cam.vp, eye: cam.eye, target: [cam.x, 0, cam.z], hole: [hs[0] * 2 - 1, 1 - hs[1] * 2, hs[2], cam.aspect], lights: LIGHTS.map((l) => [l[0], l[1], l[2], l[3] * fl, l[4] * fl, l[5] * fl]), trail, trailN: tn, flash, time: g.time });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__onoyo = { g, cam, input };   // для проверок
}
