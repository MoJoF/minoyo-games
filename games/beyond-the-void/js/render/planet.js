// Рендер тела: участки поверхности из фоновых потоков, потом один проход со звёздами, Солнцем и атмосферой.
// Правил игры здесь нет: на вход тело, свет и камеры, на выход картинка.
import { choose } from '../terrain/quadtree.js';
import { FLOATS, patchIndex } from '../terrain/surface.js';
import { projection } from './camera.js';
import { LEVELS } from './quality.js';
import { createModelRenderer, skyLight } from './models.js';
import { airFs, groundFs, GROUND_VS, SCREEN_VS } from './shaders.js';

const NEAR = 0.1, FAR = 1e8, DEEPEST = 17;
const KEEP = 1400;        // столько участков держим в памяти; нужные сейчас не выбрасываем, даже если их больше
const PER_FRAME = 8;      // столько готовых участков отдаём видеокарте за кадр
const REST = 60;          // участок, который не спрашивали столько кадров, можно выбросить
const NONE = [];          // в сцене нет моделей

/**
 * Создаёт рендер.
 *
 * @param {HTMLCanvasElement} canvas - Холст.
 * @param {{lost: () => void, back: () => void, broken: (message: string) => void}} on - Видеокарта сбросила картинку, вернула её; фоновый поток упал.
 * @returns {object|null} Рендер или null, если браузер не умеет WebGL2.
 */
export function createPlanetRenderer(canvas, on) {
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const triangles = patchIndex(), patches = new Map(), pending = new Set(), arrived = [];
  let clip, half, ground, air, index, empty, frameBuffer = null, color = null, depth = null, wide = 0, tall = 0, live = true;
  let body = null, epoch = 0, tick = 0, waiting = 0, shown = 0, level = LEVELS.mid, views = 1, even = 0;
  let models = null; const lamp = { sun: null, up: [0, 1, 0], ground: [0, 0, 0] };

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.deleteShader(s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); } return { p, u };
  }
  /** Всё, что живёт в видеокарте. После потери картинки вызывается ещё раз. */
  function init() {
    clip = gl.getExtension('EXT_clip_control'); half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    ground = program(GROUND_VS, groundFs(!clip)); air = program(SCREEN_VS, airFs(!clip)); empty = gl.createVertexArray(); index = gl.createBuffer(); gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW); clip?.clipControlEXT(clip.LOWER_LEFT_EXT, clip.ZERO_TO_ONE_EXT);
    frameBuffer = color = depth = null; patches.clear(); pending.clear(); arrived.length = 0; epoch++; even = 0;
    if (models) models.restore().catch((e) => on.broken(e.message)); else models = createModelRenderer(gl, { reversed: !!clip, shadow: level.shadow, near: NEAR, far: FAR });
  }
  const lost = (e) => { e.preventDefault(); live = false; on.lost(); }, back = () => { live = true; init(); on.back(); };
  canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);

  const crew = Array.from({ length: Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)) }, () => {
    const w = new Worker(new URL('../terrain/builder.js', import.meta.url), { type: 'module' }); w.busy = 0;
    w.onmessage = ({ data }) => { w.busy--; if (data.key.startsWith(`${epoch}:`)) arrived.push(data); }; w.onerror = (e) => on.broken(e.message); return w;
  });

  function resize() {
    const k = Math.min(devicePixelRatio || 1, level.most) * level.scale, w = Math.max(1, Math.round(canvas.clientWidth * k)), h = Math.max(1, Math.round(canvas.clientHeight * k)), beside = w >= h;
    const vw = beside ? Math.floor(w / views) : w, vh = beside ? h : Math.floor(h / views); if (canvas.width === w && canvas.height === h && vw === wide && vh === tall && frameBuffer) return;
    canvas.width = w; canvas.height = h; wide = vw; tall = vh; gl.deleteFramebuffer(frameBuffer); gl.deleteTexture(color); gl.deleteTexture(depth);
    const make = (format) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, format, wide, tall); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
    color = make(half ? gl.RGBA16F : gl.RGBA8); depth = make(gl.DEPTH_COMPONENT32F); frameBuffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('Буфер кадра не собрался');
  }

  // ---------------------------------------------------------------- участки
  const free = (key) => { const p = patches.get(key); gl.deleteVertexArray(p.vao); gl.deleteBuffer(p.buffer); patches.delete(key); };
  /** Готов ли участок. Спросили — значит нужен: предков видимых участков выбрасывать нельзя, иначе вид схлопнется до грубого. */
  const ready = (key) => { const p = patches.get(key); if (p) p.used = tick; return !!p; };
  function upload({ key, center, data, reach }) {
    const own = key.slice(key.indexOf(':') + 1), vao = gl.createVertexArray(), buffer = gl.createBuffer(); pending.delete(own); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    [[3, 0], [3, 12], [1, 24]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, FLOATS * 4, at); }); gl.bindVertexArray(null); patches.set(own, { vao, buffer, center, reach, used: tick });
  }
  function supply(want) {
    for (let n = 0; n < PER_FRAME && arrived.length; n++) upload(arrived.shift());
    waiting = want.length;
    for (const { key, face, level: deep, x, y } of want) { if (pending.has(key)) continue; const w = crew.reduce((a, b) => (b.busy < a.busy ? b : a)); if (w.busy >= 3) break; w.busy++; pending.add(key); w.postMessage({ key: `${epoch}:${key}`, planet: body.terrain, face, level: deep, x, y }); }
    if (patches.size > KEEP) for (const [key] of [...patches].filter(([, p]) => tick - p.used > REST).sort((a, b) => a[1].used - b[1].used).slice(0, patches.size - KEEP)) free(key);
  }
  function setBody(next) { if (body === next) return; body = next; epoch++; even = 0; pending.clear(); arrived.length = 0; for (const key of [...patches.keys()]) free(key); }

  // ---------------------------------------------------------------- кадр
  function paint(camera, list, slot, { sun, bright, stars, models: things = NONE }) {
    const { look, air: sky, terrain } = body, g = ground.u, a = air.u;
    skyLight(look, terrain.radius, camera.eye, sun, lamp); models.cast(camera, things, lamp, tall);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer); gl.viewport(0, 0, wide, tall); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.GREATER); gl.clearDepth(0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(ground.p); gl.uniformMatrix4fv(g.uVP, false, projection(camera, NEAR, !!clip)); gl.uniform3fv(g.uSun, sun); gl.uniform3f(g.uCenter, -camera.eye[0], -camera.eye[1], -camera.eye[2]); if (g.uFar) gl.uniform1f(g.uFar, FAR);
    gl.uniform3fv(g.uLow, look.low); gl.uniform3fv(g.uHigh, look.high); gl.uniform3fv(g.uSteep, look.steep); gl.uniform4f(g.uTone, look.span[0], look.span[1], look.ambient, look.sky);
    models.bindShadow(ground.p, 2);
    for (const key of list) {
      const p = patches.get(key), [cx, cy, cz] = p.center, x = cx - camera.eye[0], y = cy - camera.eye[1], z = cz - camera.eye[2]; if (camera.planes.some((n) => n[0] * x + n[1] * y + n[2] * z < -p.reach)) continue;
      gl.uniform3f(g.uOff, x, y, z); gl.uniform3f(g.uWrap, cx - Math.floor(cx / 256) * 256, cy - Math.floor(cy / 256) * 256, cz - Math.floor(cz / 256) * 256); gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0); shown++;
    }
    models.draw(camera, things, lamp, tall);
    const beside = canvas.width >= canvas.height; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(beside ? slot * wide : 0, beside ? 0 : (views - 1 - slot) * tall, wide, tall); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.useProgram(air.p); gl.bindVertexArray(empty); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, color); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(a.uColor, 0); gl.uniform1i(a.uDepth, 1);
    const { right, top, ahead } = camera; gl.uniformMatrix3fv(a.uLook, false, [...right, ...top, -ahead[0], -ahead[1], -ahead[2]]); gl.uniform2f(a.uTan, camera.tx, camera.ty); gl.uniform3fv(a.uSun, sun); gl.uniform3f(a.uCenter, -camera.eye[0] / 1000, -camera.eye[1] / 1000, -camera.eye[2] / 1000);
    if (a.uNear) gl.uniform1f(a.uNear, NEAR); if (a.uFar) gl.uniform1f(a.uFar, FAR); gl.uniform1f(a.uR, terrain.radius / 1000); gl.uniform1f(a.uH, sky ? sky.height : 0); gl.uniform1f(a.uBright, bright); gl.uniform1f(a.uStars, stars); gl.uniform1i(a.uSteps, level.steps);
    if (sky) { gl.uniform3fv(a.uFade, sky.fade); gl.uniform3fv(a.uTint, sky.tint); gl.uniform1f(a.uPower, sky.power); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }
  const select = (cameras, sharp, deepest = DEEPEST) => cameras.map((c) => choose(body.terrain, c.eye, { sharp, deepest }, ready));
  /** Весь шар одной подробности: следующий уровень показываем, только когда он готов целиком. Иначе видно, как рельеф догружается квадратами. */
  function selectEven(cameras, sharp, deepest) {
    const next = select(cameras, sharp, even), missing = next.some((p) => p.want.length); if (!missing && even < deepest) even++;
    if (missing) { const now = select(cameras, sharp, Math.max(0, even - 1)); return now.map((p, i) => ({ show: p.show, want: next[i].want })); } return next;
  }
  init();
  return {
    /** Ширина одного вида, делённая на высоту. */
    aspect(count = 1) { const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; return w >= h ? w / count / h : w / (h / count); },
    setQuality(name) { level = LEVELS[name]; models.setShadow(level.shadow); },
    /** Модели: add, spots и прочее, см. createModelRenderer. */
    models,
    /**
     * Кадр. scene: { body, sun, bright, stars, sharp, models } — models: [{ name, at, turn, joints }], см. createModelRenderer; тело из BODIES, направление на Солнце, экспозиция, яркость звёзд
     * и, если нужно, своя подробность рельефа: sharp и even, уровень, до которого шар уточняется весь сразу. cameras — по одной на игрока, см. makeCamera.
     */
    draw(scene, cameras) {
      if (!live || gl.isContextLost()) return; tick++; setBody(scene.body); views = cameras.length; resize(); shown = 0;
      const sharp = scene.sharp ?? level.sharp, picked = scene.even ? selectEven(cameras, sharp, scene.even) : select(cameras, sharp), want = new Map(); cameras.forEach((c, i) => paint(c, picked[i].show, i, scene)); for (const p of picked) for (const w of p.want) if (!want.has(w.key)) want.set(w.key, w); supply([...want.values()]);
    },
    /** Цена кадра в миллисекундах: рисуем и каждый раз ждём видеокарту, берём середину из 40. */
    cost(scene, cameras) {
      const one = new Uint8Array(4), spent = [], picked = select(cameras, level.sharp);
      for (let i = 0; i < 48; i++) { const from = performance.now(); cameras.forEach((c, n) => paint(c, picked[n].show, n, scene)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); if (i > 7) spent.push(performance.now() - from); }
      return spent.sort((a, b) => a - b)[20];
    },
    get stats() { const info = gl.getExtension('WEBGL_debug_renderer_info'); return { waiting, shown, kept: patches.size, memory: patches.size * 1221 * FLOATS * 4 / 1048576, size: [canvas.width, canvas.height], reversed: !!clip, hdr: !!half, gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '' }; },
    get waiting() { return waiting; },
    destroy() { for (const w of crew) w.terminate(); models.destroy(); for (const key of [...patches.keys()]) free(key); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); },
  };
}
