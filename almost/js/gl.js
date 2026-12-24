// Отрисовка: свой WebGL2 без библиотек. Кадр рисуется в отдельный холст со сглаженными краями, потом к нему добавляется свечение ламп.
// Свет ламп уже посчитан (light.js), фонарики, рельеф и дымку считает шейдер. Рисунки приходят из фонового потока (artist.js).
import { buildCube, buildMesh, FLOATS } from './mesh.js';
import { bake, FULL } from './light.js';
import { TILE, SURFACES } from './textures.js';
import { FRAMES, SPRITE_W, SPRITE_H, SPRITES } from './sprites.js';
import { ask, face } from './artist.js';
import { CELL } from './map.js';

const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray;`;
/** Общий свет: лампы из карты света, фонарики игроков, дымка. */
const LIGHT = `
uniform sampler2D uLight; uniform vec2 uSize; uniform vec3 uLamp, uAmb, uFog; uniform float uFar, uFlick, uPower; uniform vec3 uCam; uniform vec3 uEnt[2];
uniform vec3 uTp[3], uTd[3]; uniform vec2 uTk[3];
float lampAt(vec2 p) { vec4 l = texture(uLight, p / uSize); float v = (l.r + l.g * uFlick) * ${FULL.toFixed(2)} * uPower; for (int i = 0; i < 2; i++) if (uEnt[i].z > 0.) v *= mix(1., .42 + .58 * smoothstep(1.5, 7., distance(p, uEnt[i].xy)), uEnt[i].z); return v; }
vec3 torches(vec3 p, vec3 n, float soft) { vec3 s = vec3(0.); for (int i = 0; i < 3; i++) { if (uTk[i].x <= 0.) continue; vec3 d = p - uTp[i]; float l = length(d); d /= max(l, .01); float c = dot(d, uTd[i]); float k = smoothstep(.80, .96, c) * .75 + smoothstep(.955, .985, c) * .45; k *= uTk[i].x / (1. + l * l * .045) * smoothstep(uTk[i].y + .6, uTk[i].y, l) * mix(max(.12, dot(-d, n)), 1., soft); s += vec3(1., .96, .86) * k; } return s; }
vec3 mist(vec3 c, vec3 p) { float d = distance(p, uCam) / uFar; return mix(c, uFog * (.25 + .75 * uPower), 1. - exp(-d * d * 2.4)); }`;
const WORLD_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aUV; layout(location=2) in vec2 aN;
uniform mat4 uVP; uniform vec3 uOff, uScale; uniform vec4 uTurn; uniform vec3 uLayers;
out vec3 vPos, vUV, vN; flat out float vGlow;
const vec3 N[6] = vec3[6](vec3(1,0,0), vec3(-1,0,0), vec3(0,0,1), vec3(0,0,-1), vec3(0,1,0), vec3(0,-1,0));
vec3 spin(vec3 p) { p = vec3(p.x, p.y * uTurn.w - p.z * uTurn.z, p.y * uTurn.z + p.z * uTurn.w); return vec3(p.x * uTurn.y - p.z * uTurn.x, p.y, p.x * uTurn.x + p.z * uTurn.y); }
void main() { vPos = spin(aPos * uScale) + uOff; vN = spin(N[int(aN.x + .5)]); vUV = uLayers.x < 0. ? aUV : vec3(aUV.xy, aUV.z < .5 ? uLayers.x : aUV.z < 1.5 ? uLayers.y : uLayers.z); vGlow = aN.y; gl_Position = uVP * vec4(vPos, 1.); }`;
const WORLD_FS = `${HEAD}
in vec3 vPos, vUV, vN; flat in float vGlow; uniform sampler2DArray uTex; uniform float uSelf, uHigh; uniform vec3 uLayers; out vec4 o; ${LIGHT}
float grid(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9438.5); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(grid(i), grid(i + vec2(1, 0)), f.x), mix(grid(i + vec2(0, 1)), grid(i + 1.), f.x), f.y); }
/** Сырость и выцветшие места. Считаются по месту, поэтому рисунок стен нигде не повторяется. */
vec3 damp(float layer) {
  if (vN.y > .5) { float n = cloud(vPos.xz * .55) * .65 + cloud(vPos.xz * 1.9) * .35, wide = cloud(vPos.xz * .23 + 9.), wet = smoothstep(.5, .57, n + (cloud(vPos.xz * .13 + 40.) - .62) * .7); return mix(vec3(.86 + wide * .22), vec3(.56, .53, .46), wet); }
  if (vN.y < -.5) { float n = cloud(vPos.xz * .55) * .65 + cloud(vPos.xz * 1.9) * .35, k = smoothstep(.735, .775, n); return layer > 5.5 && layer < 6.5 ? mix(vec3(1.), vec3(.78, .68, .48), k) * (1. - .22 * k * (1. - smoothstep(.775, .82, n))) : vec3(1.); }
  if (layer < .5 || layer > 3.5) return vec3(1.); float s = vPos.x + vPos.z, y = uHigh - vPos.y; vec3 c = vec3(.9 + cloud(vec2(s * .37, vPos.y * .6)) * .16);
  if (layer > 2.5) { float e = (cloud(vec2(s * 1.1, 7.)) - .3) * 2.1 + (cloud(vec2(s * 7., 1.)) - .5) * .3 - y, up = cloud(vec2(s * 1.7, 31.)) * .7 + cloud(vec2(s * 9., 5.)) * .08 - vPos.y, k = max(smoothstep(-.015, .02, e), smoothstep(-.02, .03, up)), ring = max(smoothstep(-.015, .01, e) * (1. - smoothstep(.02, .07, e)), smoothstep(-.02, .01, up) * (1. - smoothstep(.02, .06, up))); c *= mix(vec3(1.), vec3(.8, .71, .53), k) * (1. - ring * .3); }
  return c;
}
/** Рельеф: наклон поверхности по четвёртому каналу картинки. */
vec3 bump(vec3 n, vec3 uv, float h, float k) { vec2 dx = dFdx(uv.xy), dy = dFdy(uv.xy); float hx = texture(uTex, vec3(uv.xy + dx, uv.z)).a - h, hy = texture(uTex, vec3(uv.xy + dy, uv.z)).a - h; vec3 px = dFdx(vPos), py = dFdy(vPos), a = cross(py, n), b = cross(n, px); float d = dot(px, a); return normalize(abs(d) * n - k * sign(d) * (hx * a + hy * b) + n * 1e-9); }
void main() {
  bool wall = uLayers.x < 0. && abs(vN.y) < .5; vec3 uv = wall && vPos.y < .1 ? vec3(vUV.x, 1. - vPos.y * 10., 16.) : vUV; vec4 q = texture(uTex, uv); vec3 t = q.rgb; t *= t; if (uLayers.x < 0.) t *= damp(uv.z > 15.5 ? 0. : uv.z);
  vec3 n = bump(vN, uv, q.a, .011); vec2 at = vPos.xz + vN.xz * .3; float lamp = lampAt(at), open = texture(uLight, at / uSize).b;
  float corner = mix(.55, 1., smoothstep(0., .5, vPos.y)) * mix(.74, 1., smoothstep(0., .5, uHigh - vPos.y)); if (abs(vN.y) > .5) corner = mix(.48, 1., open); if (wall && vPos.y > .1) corner *= mix(.7, 1., smoothstep(.1, .13, vPos.y));
  float side = vN.y > .5 ? 1. : vN.y < -.5 ? .62 : .86 + vN.x * .05 + vN.z * .03; vec3 L = normalize(vN + (abs(vN.y) > .5 ? vec3(.55, 0., .4) : vec3(0., .9, 0.))); side *= clamp(dot(n, L) / dot(vN, L), .35, 1.5);
  vec3 c = t * ((uAmb + uLamp * lamp) * corner * side + torches(vPos, n, 0.) * mix(.8, 1., corner));
  if (vGlow > .5) { float on = vGlow < 1.5 ? 1. : vGlow < 2.5 ? uFlick : 0.; for (int i = 0; i < 2; i++) if (uEnt[i].z > 0.) on *= mix(1., .35 + .65 * smoothstep(1.5, 7., distance(vPos.xz, uEnt[i].xy)), uEnt[i].z); c = mix(c * .55 + t * .03, t * uLamp * 2.5, on * uPower); }
  c += t * uSelf; o = vec4(mist(c, vPos), 1.);
}`;
const SPRITE_VS = `${HEAD}
layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec4 uAt; uniform vec4 uBox; uniform vec2 uRight; uniform float uFlat;
out vec2 vQ; out vec3 vPos; void main() { vQ = vec2(uBox.w > 0. ? 1. - aQ.x : aQ.x, 1. - aQ.y); vec3 p = uAt.xyz; float x = (aQ.x - .5) * uBox.x; if (uFlat > 0.) p.xz += vec2(aQ.x - .5, aQ.y - .5) * uBox.xy; else { p.xz += uRight * x; p.y += aQ.y * uBox.y; } vPos = p; gl_Position = uVP * vec4(p, 1.); }`;
const SPRITE_FS = `${HEAD}
in vec2 vQ; in vec3 vPos; uniform sampler2DArray uArt; uniform vec4 uAt; uniform vec4 uBox; uniform vec4 uTint; uniform float uFlat; out vec4 o; ${LIGHT}
void main() { if (uFlat > 0.) { float d = length(vQ - .5) * 2.; o = vec4(0., 0., 0., (1. - smoothstep(.2, 1., d)) * .5); return; }
  vec4 t = texture(uArt, vec3(vQ, uBox.z)); if (t.a < .02) discard; t.rgb /= t.a; t.rgb *= t.rgb; vec3 c = t.rgb * (uAmb * 1.25 + uLamp * lampAt(uAt.xz) * .8 + torches(vPos, vec3(0., 1., 0.), 1.) * .8); c += t.rgb * uTint.rgb * uTint.a; o = vec4(mist(c, vPos) * t.a, t.a); }`;
const FULL_VS = `${HEAD}
out vec2 vQ; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vQ = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
/** Свечение: сначала только яркое, вчетверо меньше, потом размытие по строкам и по столбцам. */
const GLOW_FS = `${HEAD}
in vec2 vQ; uniform sampler2D uFrame; uniform vec2 uStep; uniform float uPick; out vec4 o;
void main() { if (uPick > .5) { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture(uFrame, vQ + uStep * (vec2(float(i & 1), float(i >> 1)) * 2. - 1.)).rgb, vec3(4.)); c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(.55, 1.5, m), 1.); return; }
  vec3 c = texture(uFrame, vQ).rgb * .196; c += (texture(uFrame, vQ + uStep * 1.41).rgb + texture(uFrame, vQ - uStep * 1.41).rgb) * .297; c += (texture(uFrame, vQ + uStep * 3.29).rgb + texture(uFrame, vQ - uStep * 3.29).rgb) * .095; c += (texture(uFrame, vQ + uStep * 5.2).rgb + texture(uFrame, vQ - uStep * 5.2).rgb) * .012; o = vec4(c, 1.); }`;
const FULL_FS = `${HEAD}
in vec2 vQ; uniform sampler2D uFrame, uHalo; uniform vec2 uGrid; uniform float uTime, uFade, uBright, uFear, uWave; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 q = vQ; q.x += sin(q.y * 9. + uTime * 1.7) * .006 * uWave; vec3 c = texture(uFrame, q).rgb + texture(uHalo, q).rgb * .55;
  vec2 v = vQ - .5; float edge = dot(v, v); c *= 1. - edge * (.75 + uFear * 1.1); c *= uBright; c = mix(c, .72 + .28 * (1. - exp(-(c - .72) / .28)), step(.72, c));
  c = pow(max(c, 0.), vec3(1. / 2.2)); c += (hash(floor(vQ * uGrid) + floor(uTime * 24.) * 17.) - .5) * .022 * (1. - uFade); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), uFear * .35); o = vec4(c * (1. - uFade), 1.);
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
  let P, world, cube, quad, tex, art, light, frame, level = null, cols = 0, rows = 0, turn = 0, have = new Set(); const touch = matchMedia('(pointer: coarse)').matches, K = touch ? 0.75 : 1;
  const program = (vs, fs) => {
    const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); } return { p, u };
  };
  const mesh = ({ vertices, indices }, old) => {
    const o = old || { vao: gl.createVertexArray(), v: gl.createBuffer(), i: gl.createBuffer() }; o.n = indices.length; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.v); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 2, 6]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, FLOATS * 4, off * 4); }); gl.bindVertexArray(null); return o;
  };
  /** Пустая стопка картинок одного размера: слои приходят позже, по одному. */
  const stack = (w, h, n, wrap) => {
    const t = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY; gl.bindTexture(A, t); gl.texStorage3D(A, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h, n); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(A, s, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e && wrap) gl.texParameterf(A, e.TEXTURE_MAX_ANISOTROPY_EXT, touch ? 4 : 8); return t;
  };
  /** Заказывает все рисунки: сначала поверхности, потом портреты, жильца, вещи и героев. Старые заказы после потери контекста не нужны. */
  function order() {
    const my = ++turn, put = (t, level, i, w, h, data) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, data); }; have = new Set(); let left = SURFACES; api.ready = false;
    for (const h of ['aurora', 'richard', 'rachel']) face(h);   // портреты первыми: меню открывают раньше, чем игру
    for (let i = 0; i < SURFACES; i++) ask(['wall', i], (r) => { if (my !== turn || api.lost) return; put(tex, 0, i, TILE, TILE, r.data); if (!--left) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); api.ready = true; } });
    const L = Array.from({ length: SPRITES }, (_, i) => i), first = (i) => (i < FRAMES * 3 ? 0 : i >= SPRITES - 3 ? 1 : 2 + (i % FRAMES ? 1 : 0)); for (const i of L.sort((a, b) => first(a) - first(b) || a - b)) ask(['sprite', i, K], (r) => { if (my !== turn || api.lost) return; r.levels.forEach((l, n) => put(art, n, i, l.w, l.h, l.data)); have.add(i); });
  }
  /** Слой ещё не нарисован — берём ближайший готовый кадр той же фигуры. */
  const ready = (i) => { if (have.has(i)) return i; const each = FRAMES * 3; if (i < SPRITES - 3) { const v = i - i % FRAMES, b = i - i % each; if (have.has(v)) return v; for (let k = 0; k < each; k++) if (have.has(b + k)) return b + k; } return -1; };
  function setup() {
    P = { world: program(WORLD_VS, WORLD_FS), sprite: program(SPRITE_VS, SPRITE_FS), glow: program(FULL_VS, GLOW_FS), full: program(FULL_VS, FULL_FS) }; world = null; cube = mesh(buildCube()); cols = rows = 0; frame = null;
    quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    tex = stack(TILE, TILE, SURFACES, true); art = stack(SPRITE_W * K, SPRITE_H * K, SPRITES, false); light = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, light); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  /** Холсты кадра: сглаженный, обычный и два маленьких для свечения. */
  function size(w, h) {
    if (w === cols && h === rows && frame) return; if (frame) { for (const f of frame.f) gl.deleteFramebuffer(f); for (const t of frame.t) gl.deleteTexture(t); for (const r of frame.r) gl.deleteRenderbuffer(r); } cols = w; rows = h; frame = { f: [], t: [], r: [] };
    const fmt = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGB10_A2, most = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES), n = most && most.length ? Math.min(4, most[0]) : 0, ws = Math.max(1, w >> 2), hs = Math.max(1, h >> 2);
    const store = (f, at) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (n) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); else gl.renderbufferStorage(gl.RENDERBUFFER, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); frame.r.push(r); };
    const screen = (a, b) => { const f = gl.createFramebuffer(), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, a, b); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); frame.f.push(f); frame.t.push(t); };
    screen(w, h); if (!n) store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT); screen(ws, hs); screen(ws, hs); frame.ws = ws; frame.hs = hs; frame.main = frame.f[0]; if (n) { frame.main = gl.createFramebuffer(); frame.f.push(frame.main); gl.bindFramebuffer(gl.FRAMEBUFFER, frame.main); store(fmt, gl.COLOR_ATTACHMENT0); store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT); }
  }
  /** Камера → матрица. x вправо, y вверх, смотрим вдоль (sin a, −cos a). */
  function matrix(c, fov, aspect) {
    const f = 1 / Math.tan(fov / 2), n = 0.05, F = 90, ca = Math.cos(c.a), sa = Math.sin(c.a), cp = Math.cos(c.pi), sp = Math.sin(c.pi), r = c.roll || 0, cr = Math.cos(r), sr = Math.sin(r);
    let R = [ca, 0, sa], U = [-sa * sp, cp, ca * sp]; const D = [sa * cp, sp, -ca * cp]; [R, U] = [R.map((v, i) => v * cr + U[i] * sr), U.map((v, i) => v * cr - R[i] * sr)]; const dot = (v) => -(v[0] * c.x + v[1] * c.y + v[2] * c.z), A = f / aspect, z1 = (F + n) / (n - F), z2 = 2 * F * n / (n - F), d = dot(D);
    return new Float32Array([R[0] * A, U[0] * f, -D[0] * z1, D[0], R[1] * A, U[1] * f, -D[1] * z1, D[1], R[2] * A, U[2] * f, -D[2] * z1, D[2], dot(R) * A, dot(U) * f, -d * z1 + z2, d]);
  }
  const api = {
    gl, lost: false, ready: false, get full() { return have.size === SPRITES; },
    setLevel(m, look) { level = { m, look }; world = mesh(buildMesh(m), world); gl.bindTexture(gl.TEXTURE_2D, light); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bake(m)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); },
    /** v: cam, fov (по вертикали), lines — строк по короткой стороне, boxes, sprites, torches, ents, flick, power, fade, fear, wave, bright, t */
    draw(v) {
      if (api.lost || !level) return; const W = canvas.width, H = canvas.height; if (!api.ready) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; } const k = Math.max(1, Math.min(W, H) / v.lines); size(Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k)));
      const { m, look } = level, vp = matrix(v.cam, v.fov, W / H); gl.bindFramebuffer(gl.FRAMEBUFFER, frame.main); gl.viewport(0, 0, cols, rows); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(...look.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, light); gl.activeTexture(gl.TEXTURE0);
      const common = ({ p, u }) => {
        gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1i(u.uLight, 1); gl.uniform2f(u.uSize, m.w * CELL, m.h * CELL); gl.uniform3fv(u.uLamp, look.lamp); gl.uniform3fv(u.uAmb, look.ambient); gl.uniform3fv(u.uFog, look.fog); gl.uniform1f(u.uFar, look.far); gl.uniform1f(u.uFlick, v.flick); gl.uniform1f(u.uPower, v.power); gl.uniform3f(u.uCam, v.cam.x, v.cam.y, v.cam.z);
        const E = new Float32Array(6); v.ents.slice(0, 2).forEach((e, i) => E.set([e.x, e.z, e.k], i * 3)); gl.uniform3fv(u.uEnt, E); const A = new Float32Array(9), B = new Float32Array(9), C = new Float32Array(6); v.torches.slice(0, 3).forEach((q, i) => { A.set(q.at, i * 3); B.set(q.dir, i * 3); C.set([q.k, q.far], i * 2); }); gl.uniform3fv(u.uTp, A); gl.uniform3fv(u.uTd, B); gl.uniform2fv(u.uTk, C);
      };
      common(P.world); const u = P.world.u; gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uHigh, m.H); gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform3f(u.uScale, 1, 1, 1); gl.uniform4f(u.uTurn, 0, 1, 0, 1); gl.uniform3f(u.uLayers, -1, -1, -1); gl.uniform1f(u.uSelf, 0); gl.bindVertexArray(world.vao); gl.drawElements(gl.TRIANGLES, world.n, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(cube.vao); for (const b of v.boxes) { gl.uniform3f(u.uOff, b.x, b.y, b.z); gl.uniform3f(u.uScale, b.w, b.h, b.d); const t = b.tip || 0; gl.uniform4f(u.uTurn, Math.sin(b.a), Math.cos(b.a), Math.sin(t), Math.cos(t)); gl.uniform3f(u.uLayers, b.layer, b.edge ?? b.layer, b.top ?? b.edge ?? b.layer); gl.uniform1f(u.uSelf, b.self || 0); gl.drawElements(gl.TRIANGLES, cube.n, gl.UNSIGNED_INT, 0); }
      // фигуры: сначала тени на полу, потом сами, от дальних к ближним — края у них полупрозрачные
      common(P.sprite); const s = P.sprite.u, far = (q) => (q.x - v.cam.x) ** 2 + (q.z - v.cam.z) ** 2, L = v.sprites.filter((q) => q.layer >= 0).map((q) => [q, ready(q.layer)]).filter((q) => q[1] >= 0).sort((a, b) => far(b[0]) - far(a[0])); gl.bindTexture(gl.TEXTURE_2D_ARRAY, art); gl.uniform1i(s.uArt, 0); gl.bindVertexArray(quad); gl.uniform2f(s.uRight, Math.cos(v.cam.a), Math.sin(v.cam.a)); gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(s.uFlat, 1); for (const q of v.sprites) if (q.shade) { gl.uniform4f(s.uAt, q.x, 0.012, q.z, 1); gl.uniform4f(s.uBox, q.shade, q.shade, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); gl.uniform1f(s.uFlat, 0); for (const [q, n] of L) { gl.uniform4f(s.uAt, q.x, q.y || 0, q.z, 1); gl.uniform4f(s.uBox, q.w, q.h, n, q.flip ? 1 : 0); gl.uniform4f(s.uTint, 1, 1, 1, q.self || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); if (frame.main !== frame.f[0]) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame.f[0]); gl.blitFramebuffer(0, 0, cols, rows, 0, 0, cols, rows, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
      const G = P.glow.u, pass = (from, to, x, y, pick) => { gl.bindFramebuffer(gl.FRAMEBUFFER, frame.f[to]); gl.bindTexture(gl.TEXTURE_2D, frame.t[from]); gl.uniform2f(G.uStep, x, y); gl.uniform1f(G.uPick, pick); gl.drawArrays(gl.TRIANGLES, 0, 3); }; gl.useProgram(P.glow.p); gl.uniform1i(G.uFrame, 0); gl.viewport(0, 0, frame.ws, frame.hs); pass(0, 1, 1 / cols, 1 / rows, 1); for (const k of [1, 2.4]) { pass(1, 2, k / frame.ws, 0, 0); pass(2, 1, 0, k / frame.hs, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(P.full.p); const f = P.full.u; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frame.t[1]); gl.uniform1i(f.uHalo, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frame.t[0]); gl.uniform1i(f.uFrame, 0); gl.uniform2f(f.uGrid, cols, rows); gl.uniform1f(f.uTime, v.t % 600); gl.uniform1f(f.uFade, v.fade); gl.uniform1f(f.uBright, v.bright); gl.uniform1f(f.uFear, v.fear); gl.uniform1f(f.uWave, v.wave || 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    },
    /** Где на экране точка мира: [x, y] в долях экрана и глубина; позади камеры глубина меньше нуля. */
    project(v, x, y, z, W, H) { const M = matrix(v.cam, v.fov, W / H), c = [0, 1, 3].map((i) => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]); return [(c[0] / c[2] + 1) / 2, (1 - c[1] / c[2]) / 2, c[2]]; },
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); api.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { setup(); api.lost = false; order(); if (level) api.setLevel(level.m, level.look); });
  setup(); order(); return api;
}
