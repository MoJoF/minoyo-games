// Стенд: планета в натуральную величину, от космоса до двух метров над грунтом, на своём WebGL2.
// Нужен, чтобы замерить три риска: дрожание на больших расстояниях, подгрузку рельефа и скорость на телефоне.
// Размер и толщина атмосферы марсианские, рельеф выдуман по зерну: это не карта Марса.
//
//   ?views=2     два игрока на одном экране      ?sharp=1.5   подробность рельефа
//   ?scale=1     доля точек экрана               ?log=1       запасная глубина, как без EXT_clip_control
//   ?steps=10    шагов атмосферы
import { FLOATS, height, patchIndex } from './surface.js';
import { choose } from './quadtree.js';
import { airFs, groundFs, GROUND_VS, SCREEN_VS } from './shaders.js';

const TEXT = {
  up: '▲', upLabel: 'Выше', down: '▼', downLabel: 'Ниже', run: '↟', runLabel: 'Вперёд', test: 'Замер', wait: 'Идёт замер…', noGl: 'Этот браузер не умеет WebGL2.', lost: 'Видеокарта сбросила картинку. Обновите страницу.',
  stats: (s) => `высота ${s.high}\nкадр ${s.fps} к/с, долгий ${s.slow} мс\nучастков ${s.shown} из ${s.kept}, ждут ${s.want}\nтреугольников ${s.tris} тыс.\nучасток строится ${s.build} мс\nглубина ${s.depth}, цвет ${s.color}`,
  done: (r) => `Замер: ${r.views} вид, ${r.size}\nк/с в среднем ${r.fps}\nдолгие кадры: 1 из 100 дольше ${r.p99} мс\nсамый долгий ${r.worst} мс\nкадр у грунта стоит ${r.cost} мс\nучастков построено ${r.built}\nпамять рельефа ${r.memory} МБ\n${r.gpu}`,
};
const $ = (id) => document.getElementById(id), ask = new URLSearchParams(location.search), num = (k, d) => (ask.has(k) ? +ask.get(k) : d);
const PLANET = { radius: 3389500, seed: num('seed', 7), relief: 5000 }, AIR = 11.1, NEAR = 0.1, FAR = 1e8;
const views = num('views', 1), look = { sharp: num('sharp', 1.5), deepest: 17 }, steps = num('steps', 10);
const canvas = $('view'), gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) { $('stats').textContent = TEXT.noGl; throw new Error(TEXT.noGl); }

// ---------------------------------------------------------------- видеокарта
const clip = ask.has('log') ? null : gl.getExtension('EXT_clip_control'), half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), info = gl.getExtension('WEBGL_debug_renderer_info');
function program(vs, fs) {
  const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); } return { p, u };
}
const ground = program(GROUND_VS, groundFs(!clip)), air = program(SCREEN_VS, airFs(!clip)), index = gl.createBuffer(), triangles = patchIndex(), empty = gl.createVertexArray();
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
if (clip) clip.clipControlEXT(clip.LOWER_LEFT_EXT, clip.ZERO_TO_ONE_EXT);
let frameBuffer = null, color = null, depth = null, wide = 0, tall = 0;
function resize() {
  const k = Math.min(devicePixelRatio || 1, 2) * num('scale', 1), w = Math.max(1, Math.round(canvas.clientWidth * k)), h = Math.max(1, Math.round(canvas.clientHeight * k)); if (canvas.width === w && canvas.height === h && frameBuffer) return;
  canvas.width = w; canvas.height = h; const across = w >= h; wide = across ? Math.floor(w / views) : w; tall = across ? h : Math.floor(h / views);
  gl.deleteFramebuffer(frameBuffer); gl.deleteTexture(color); gl.deleteTexture(depth); const make = (format) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, wide, tall); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
  color = make(half ? gl.RGBA16F : gl.RGBA8); depth = make(gl.DEPTH_COMPONENT32F); frameBuffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Буфер кадра не собрался');
}

// ---------------------------------------------------------------- участки
const patches = new Map(), pending = new Set(), WORKERS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)), KEEP = 1400;
/** Готов ли участок. Спросили — значит нужен: предков видимых участков тоже нельзя выбрасывать, без них дерево схлопнется до грубого. */
const ready = (key) => { const p = patches.get(key); if (p) p.used = tick; return !!p; };
let built = 0, buildMs = 0, tick = 0, waiting = 0; const arrived = [];
const crew = Array.from({ length: WORKERS }, () => { const w = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' }); w.busy = 0; w.onmessage = ({ data }) => { w.busy--; arrived.push(data); }; w.onerror = (e) => { $('stats').textContent = e.message; }; return w; });
function upload({ key, center, data, reach, ms }) {
  pending.delete(key); const vao = gl.createVertexArray(), buffer = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  [[3, 0], [3, 12], [1, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, FLOATS * 4, at); }); gl.bindVertexArray(null);
  patches.set(key, { vao, buffer, center, reach, used: tick }); built++; buildMs += (ms - buildMs) / Math.min(built, 50);
}
function supply(want) {
  for (let n = 0; n < 8 && arrived.length; n++) upload(arrived.shift());   // по нескольку за кадр: передача в видеокарту тоже стоит времени
  waiting = want.length; for (const { key, face, level, x, y } of want) { if (pending.has(key)) continue; const w = crew.reduce((a, b) => (b.busy < a.busy ? b : a)); if (w.busy >= 3) break; w.busy++; pending.add(key); w.postMessage({ key, planet: PLANET, face, level, x, y }); }
  if (patches.size > KEEP) for (const [key, p] of [...patches].filter(([k, q]) => tick - q.used > 60 && k.split('/')[1] !== '0').sort((a, b) => a[1].used - b[1].used).slice(0, patches.size - KEEP)) { gl.deleteVertexArray(p.vao); gl.deleteBuffer(p.buffer); patches.delete(key); }
}

// ---------------------------------------------------------------- камера
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, ka, b, kb) => a.map((v, i) => v * ka + b[i] * kb);
const camera = (place, ahead) => { const up = unit(place), f = unit(mix(ahead, 1, up, -dot(ahead, up))); return { up, ahead: f, high: 1.2e7, yaw: 0, pitch: 0, eye: [0, 0, 0] }; };
const cams = Array.from({ length: views }, (_, i) => camera([0.42 + i * 0.0002, 0.21, 0.88], [0.7, 0.3, -0.4])), first = cams[0], SUN = unit(mix(mix(first.up, 0.45, first.ahead, 0.35), 1, cross(first.ahead, first.up), -0.8));
function go(cam, metres) { const a = metres / (PLANET.radius + cam.high), up = mix(cam.up, Math.cos(a), cam.ahead, Math.sin(a)), f = mix(cam.ahead, Math.cos(a), cam.up, -Math.sin(a)); cam.up = unit(up); cam.ahead = unit(mix(f, 1, cam.up, -dot(f, cam.up))); }
/** Взгляд: на высоте вниз на планету, у земли к горизонту. Горизонт всегда в кадре, поэтому переход виден целиком. */
function aim(cam, aspect) {
  const land = PLANET.radius + Math.max(-20000, height(...cam.up, PLANET, 1)), r = land + cam.high, dip = Math.acos(Math.min(1, land / r)) + 0.03 + cam.pitch; cam.eye = cam.up.map((v) => v * r);
  const side = cross(cam.ahead, cam.up), flat = mix(cam.ahead, Math.cos(cam.yaw), side, Math.sin(cam.yaw)), f = mix(flat, Math.cos(dip), cam.up, -Math.sin(dip)), right = unit(cross(f, cam.up)), top = cross(right, f), ty = Math.tan(0.6) * (aspect < 1 ? 1 / Math.max(aspect, 0.6) : 1), tx = ty * aspect;
  const m = new Float32Array(16); for (let c = 0; c < 3; c++) { m[c * 4] = right[c] / tx; m[c * 4 + 1] = top[c] / ty; m[c * 4 + 3] = f[c]; } if (clip) m[14] = NEAR; else { m[2] = f[0]; m[6] = f[1]; m[10] = f[2]; m[14] = -NEAR; }
  Object.assign(cam, { m, tx, ty, basis: new Float32Array([...right, ...top, ...f.map((v) => -v)]), planes: [[tx, right], [tx, right.map((v) => -v)], [ty, top], [ty, top.map((v) => -v)]].map(([t, s]) => unit(mix(f, t, s, 1))) });
}

// ---------------------------------------------------------------- кадр
let shown = 0;
function draw(cam, list, slot) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer); gl.viewport(0, 0, wide, tall); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.GREATER); gl.clearDepth(0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(ground.p); gl.uniformMatrix4fv(ground.u.uVP, false, cam.m); gl.uniform3fv(ground.u.uSun, SUN); gl.uniform3fv(ground.u.uCenter, cam.eye.map((v) => -v)); if (ground.u.uFar) gl.uniform1f(ground.u.uFar, FAR);
  for (const key of list) {
    const p = patches.get(key), off = p.center.map((v, i) => v - cam.eye[i]); p.used = tick; if (cam.planes.some((n) => dot(n, off) < -p.reach)) continue;
    gl.uniform3fv(ground.u.uOff, off); gl.uniform3fv(ground.u.uWrap, p.center.map((v) => v - Math.floor(v / 256) * 256)); gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0); shown++;
  }
  const across = canvas.width >= canvas.height; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(across ? slot * wide : 0, across ? 0 : (views - 1 - slot) * tall, wide, tall); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  gl.useProgram(air.p); gl.bindVertexArray(empty); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, color); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(air.u.uColor, 0); gl.uniform1i(air.u.uDepth, 1);
  gl.uniformMatrix3fv(air.u.uLook, false, cam.basis); gl.uniform2f(air.u.uTan, cam.tx, cam.ty); gl.uniform3fv(air.u.uSun, SUN); gl.uniform3fv(air.u.uCenter, cam.eye.map((v) => -v / 1000)); if (air.u.uNear) gl.uniform1f(air.u.uNear, NEAR); if (air.u.uFar) gl.uniform1f(air.u.uFar, FAR);
  gl.uniform1f(air.u.uR, PLANET.radius / 1000); gl.uniform1f(air.u.uH, AIR); gl.uniform1f(air.u.uBright, 0.9); gl.uniform1i(air.u.uSteps, steps); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
const held = {}; let last = 0, times = [], test = null, label = 0;
const TOP = 1.2e7, LOW = 2, DIVE = num('dive', 22), GROUND = 8;
function script(t) {   // спуск за DIVE секунд, потом полёт над самым грунтом
  const k = Math.min(1, t / DIVE); for (const cam of cams) { cam.high = Math.exp(Math.log(TOP) + (Math.log(LOW) - Math.log(TOP)) * k); cam.yaw = cam.pitch = 0; }
  return k < 1 ? 0 : 12;
}
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000), real = now - last; last = now; tick++; if (tick > 2) times.push(real); if (test && real > 40) test.slow.push([+((now - test.from) / 1000).toFixed(1), Math.round(real), Math.round(first.high)]); if (times.length > 90 && !test) times.shift(); resize(); shown = 0;
  let pace = 0; if (test) { const t = (now - test.from) / 1000; pace = script(t); if (t > DIVE + GROUND) finish(); }
  const wants = new Map(), lists = [];
  for (const cam of cams) {
    if (!test) { const k = (held.down ? -1 : 0) + (held.up ? 1 : 0); cam.high = Math.min(3e7, Math.max(LOW, cam.high * Math.exp(k * dt * 1.1))); pace = held.run ? Math.max(6, cam.high * 0.5) : 0; }
    if (pace) go(cam, pace * dt); aim(cam, wide / tall); const { show, want } = choose(PLANET, cam.eye, look, ready); lists.push(show); for (const w of want) if (!wants.has(w.key)) wants.set(w.key, w);
  }
  cams.forEach((cam, i) => draw(cam, lists[i], i)); supply([...wants.values()]);
  if (now - label > 250 && !test?.quiet) { label = now; const s = [...times].sort((a, b) => a - b), high = first.high; if (!done) $('stats').textContent = TEXT.stats({ high: high > 5000 ? `${(high / 1000).toFixed(0)} км` : `${high.toFixed(high < 20 ? 1 : 0)} м`, fps: (1000 / (times.reduce((a, b) => a + b, 0) / times.length || 1)).toFixed(0), slow: (s.at(-1) || 0).toFixed(0), shown, kept: patches.size, want: waiting, tris: (shown * triangles.length / 3000).toFixed(0), build: buildMs.toFixed(1), depth: clip ? 'обратная' : 'log', color: half ? 'HDR' : '8 бит' }); }
  requestAnimationFrame(frame);
}
let done = null;
/** Сколько миллисекунд стоит кадр на самом деле: рисуем и каждый раз дожидаемся видеокарты. Середина из 40 кадров. */
function cost() {
  const one = new Uint8Array(4), spent = [], lists = cams.map((cam) => choose(PLANET, cam.eye, look, ready).show);
  for (let i = 0; i < 48; i++) { const from = performance.now(); shown = 0; cams.forEach((cam, n) => draw(cam, lists[n], n)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); if (i > 7) spent.push(performance.now() - from); }
  return +spent.sort((a, b) => a - b)[20].toFixed(2);
}
function finish() {
  const s = [...times].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0), result = { views, size: `${canvas.width}×${canvas.height}`, fps: +(1000 / (sum / s.length)).toFixed(1), p99: +s[Math.floor(s.length * 0.99)].toFixed(1), worst: +s.at(-1).toFixed(1), frames: s.length, cost: cost(), over50: s.filter((v) => v > 50).length, slow: test.slow.sort((a, b) => b[1] - a[1]).slice(0, 6), built, buildMs: +buildMs.toFixed(2), kept: patches.size, waiting, memory: +(patches.size * 1221 * FLOATS * 4 / 1048576).toFixed(1), clip: !!clip, hdr: !!half, workers: WORKERS, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '' };
  test.ok(result); test = null; times = []; done = result; $('stats').textContent = TEXT.done(result);
}
/** Спуск из космоса до грунта и короткий полёт над ним; вернёт числа. */
const measure = () => new Promise((ok) => { done = null; times = []; built = 0; test = { from: performance.now(), ok, slow: [] }; });
window.probe = { measure, cost, cams, get waiting() { return waiting; }, get shown() { return shown; }, sun: SUN };

for (const id of ['up', 'down', 'run', 'test']) { const b = $(id); b.textContent = TEXT[id]; if (TEXT[`${id}Label`]) { b.setAttribute('aria-label', TEXT[`${id}Label`]); b.title = TEXT[`${id}Label`]; } if (id === 'test') { b.onclick = measure; continue; } const off = () => { held[id] = false; }; b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[id] = true; done = null; }; b.onpointerup = off; b.onpointercancel = off; b.oncontextmenu = (e) => e.preventDefault(); }
let drag = null; canvas.onpointerdown = (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); }; canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
canvas.onpointermove = (e) => { if (!drag) return; for (const cam of cams) { cam.yaw -= (e.clientX - drag[0]) * 0.004; cam.pitch = Math.max(-1.6, Math.min(1.5, cam.pitch - (e.clientY - drag[1]) * 0.004)); } drag = [e.clientX, e.clientY]; };
const KEYS = { KeyW: 'run', ArrowUp: 'run', KeyE: 'up', PageUp: 'up', KeyQ: 'down', PageDown: 'down' }; addEventListener('keydown', (e) => { if (KEYS[e.code]) { held[KEYS[e.code]] = true; done = null; } }); addEventListener('keyup', (e) => { if (KEYS[e.code]) held[KEYS[e.code]] = false; }); addEventListener('blur', () => { for (const k in held) held[k] = false; });
canvas.addEventListener('webglcontextlost', () => { $('stats').textContent = TEXT.lost; });
requestAnimationFrame(frame);
