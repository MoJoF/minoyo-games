// Отрисовка: свой WebGL2 без библиотек. Кадр рисуется в отдельный холст со сглаженными краями, потом к нему добавляется свечение ламп.
// Свет ламп уже посчитан (light.js), фонарики, рельеф и дымку считает шейдер. Рисунки приходят из фонового потока (artist.js).
import { buildCube, buildMesh, CHUNK, FLOATS } from './mesh.js';
import { bake, FULL } from './light.js';
import { KIT, NOTES, TILE, SURFACES } from './textures.js';
import { EACH as LEAF, leaf, LEAFS, plant, tuft } from './plants.js';
import { EACH as DOT, MOST } from './lidar.js';
import { LEVELS, pageOf, PAGES } from './sprites.js';
import { MEN, POINT, skin } from './rig.js';
import { clay, EACH as SOLID } from './solid.js';
import { flesh } from './flesh.js';
import { FOLK, still } from './folk.js';
import { ask, face } from './artist.js';
import { CELL } from './map.js';

const ROUGH = 12;   // дальше стольких метров стоящие рисуются из крупных граней
const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray;`;
/** Общий свет: лампы из карты света, фонарики игроков, дымка. */
const LIGHT = `
uniform sampler2D uLight; uniform vec2 uSize; uniform vec3 uLamp, uAmb, uFog; uniform float uFar, uFlick, uPower; uniform vec3 uCam;
uniform vec3 uTp[3], uTd[3]; uniform vec2 uTk[3]; uniform vec3 uSky, uSun, uSunD; uniform float uHaze, uTime;   // небо: рассеянный свет, солнце и откуда оно светит
vec3 dayAt(float a, vec3 n, float up) { return uSky * min(1., a * 2.) * up + uSun * max(0., a * 2. - 1.) * max(0., dot(n, uSunD)); }
float lampAt(vec2 p) { vec4 l = texture(uLight, p / uSize); float v = (l.r + l.g * uFlick) * ${FULL.toFixed(2)} * uPower; return v; }
vec3 torches(vec3 p, vec3 n, float soft) { vec3 s = vec3(0.); for (int i = 0; i < 3; i++) { if (uTk[i].x <= 0.) continue; vec3 d = p - uTp[i]; float l = length(d); d /= max(l, .01); float c = dot(d, uTd[i]); float k = smoothstep(.80, .96, c) * .75 + smoothstep(.955, .985, c) * .45; k *= uTk[i].x / (1. + l * l * .045) * smoothstep(uTk[i].y + .6, uTk[i].y, l) * mix(max(.12, dot(-d, n)), 1., soft); s += vec3(1., .96, .86) * k; } return s; }
vec3 mist(vec3 c, vec3 p) { float d = distance(p, uCam) / uFar; return mix(c, uFog * uHaze, 1. - exp(-d * d * 2.4)); }`;
const WORLD_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aUV; layout(location=2) in vec3 aN; layout(location=3) in vec3 aH;
uniform mat4 uVP; uniform vec3 uOff, uScale; uniform vec4 uTurn; uniform vec3 uLayers; uniform vec2 uBase;
out vec3 vPos, vUV, vN; out vec2 vH; flat out float vGlow;   // vH — пол и потолок рядом
vec3 spin(vec3 p) { p = vec3(p.x, p.y * uTurn.w - p.z * uTurn.z, p.y * uTurn.z + p.z * uTurn.w); return vec3(p.x * uTurn.y - p.z * uTurn.x, p.y, p.x * uTurn.x + p.z * uTurn.y); }
void main() { vPos = spin(aPos * uScale) + uOff; vN = spin(aN); vH = uLayers.x < 0. ? aH.yz : uBase; vUV = uLayers.x < 0. ? aUV : vec3(aUV.xy, aUV.z < .5 ? uLayers.x : aUV.z < 1.5 ? uLayers.y : uLayers.z); vGlow = aH.x; gl_Position = uVP * vec4(vPos, 1.); }`;
const WORLD_FS = `${HEAD}
in vec3 vPos, vUV, vN; in vec2 vH; flat in float vGlow; uniform sampler2DArray uTex, uNote; uniform float uSelf; uniform vec3 uLayers; uniform vec4 uWater; uniform vec3 uTint; uniform float uMirror; out vec4 o; ${LIGHT}
float grid(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9438.5); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(grid(i), grid(i + vec2(1, 0)), f.x), mix(grid(i + vec2(0, 1)), grid(i + 1.), f.x), f.y); }
#define uHigh vH.y
/** Сырость и выцветшие места. Считаются по месту, поэтому рисунок стен нигде не повторяется. */
vec3 damp(float layer) {
  if (layer > 25.5) { vec2 s = abs(vN.y) > .5 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y); return vec3(.84 + cloud(s * .31) * .2 + cloud(s * 1.7 + 5.) * .1); }
  if (vN.y > .5) { float n = cloud(vPos.xz * .55) * .65 + cloud(vPos.xz * 1.9) * .35, wide = cloud(vPos.xz * .23 + 9.), wet = smoothstep(.5, .57, n + (cloud(vPos.xz * .13 + 40.) - .62) * .7); return mix(vec3(.86 + wide * .22), vec3(.56, .53, .46), wet); }
  if (vN.y < -.5) { float n = cloud(vPos.xz * .55) * .65 + cloud(vPos.xz * 1.9) * .35, k = smoothstep(.735, .775, n); return layer > 5.5 && layer < 6.5 ? mix(vec3(1.), vec3(.78, .68, .48), k) * (1. - .22 * k * (1. - smoothstep(.775, .82, n))) : vec3(1.); }
  if (layer < .5 || (layer > 3.5 && layer < 19.5)) return vec3(1.); float s = vPos.x + vPos.z, y = uHigh - vPos.y; vec3 c = vec3(.9 + cloud(vec2(s * .37, vPos.y * .6)) * .16);
  if (layer > 2.5 && layer < 20.5) { float e = (cloud(vec2(s * 1.1, 7.)) - .3) * 2.1 + (cloud(vec2(s * 7., 1.)) - .5) * .3 - y, up = cloud(vec2(s * 1.7, 31.)) * .7 + cloud(vec2(s * 9., 5.)) * .08 - (vPos.y - vH.x), k = max(smoothstep(-.015, .02, e), smoothstep(-.02, .03, up)), ring = max(smoothstep(-.015, .01, e) * (1. - smoothstep(.02, .07, e)), smoothstep(-.02, .01, up) * (1. - smoothstep(.02, .06, up))); c *= mix(vec3(1.), vec3(.8, .71, .53), k) * (1. - ring * .3); }
  return c;
}
/** Рельеф: наклон поверхности по четвёртому каналу картинки. */
vec3 bump(vec3 n, vec3 uv, float h, float k) { vec2 dx = dFdx(uv.xy), dy = dFdy(uv.xy); float hx = texture(uTex, vec3(uv.xy + dx, uv.z)).a - h, hy = texture(uTex, vec3(uv.xy + dy, uv.z)).a - h; vec3 px = dFdx(vPos), py = dFdy(vPos), a = cross(py, n), b = cross(n, px); float d = dot(px, a); return normalize(abs(d) * n - k * sign(d) * (hx * a + hy * b) + n * 1e-9); }
/** Вода: рябь, дно сквозь неё и отражение ламп. uWater — номер слоя воды, слой дна, глубина, сила ряби. */
vec3 water() {
  vec2 p = vPos.xz; float t = uTime, e = .06; vec3 v = normalize(vPos - uCam);
  #define wave(q) (cloud((q) * 1.9 + vec2(t * .31, t * .22)) + cloud((q) * 4.1 - vec2(t * .33, -t * .24)) * .5)
  float a = wave(p); vec3 n = normalize(vec3((a - wave(p + vec2(e, 0.))) * uWater.w, 1., (a - wave(p + vec2(0., e))) * uWater.w)), r = reflect(v, n); r.y = abs(r.y) + .03;
  vec2 q = p + v.xz / max(-v.y, .2) * uWater.z * .7 + n.xz * uWater.z * .5; vec3 bed = texture(uTex, vec3(q / 1.2, uWater.y)).rgb; bed *= bed; bed *= mix(vec3(1.), uTint, smoothstep(0., 1.6, uWater.z)) * (.75 + .5 * smoothstep(.9, 1.25, a));
  vec4 li = texture(uLight, p / uSize); vec3 c = bed * (uAmb + uLamp * lampAt(p) + dayAt(li.a, vec3(0., 1., 0.), 1.) + torches(vPos, vec3(0., 1., 0.), .4)); float fr = .05 + .95 * pow(1. - max(dot(-v, n), 0.), 5.), hi = min(vH.y - vPos.y, 9.), up = lampAt(p + r.xz / r.y * hi * .5); vec3 back = li.a > .2 ? uFog : uLamp * up * up * .9 + uAmb;
  for (int i = 0; i < 3; i++) if (uTk[i].x > 0.) back += vec3(1., .96, .86) * pow(max(dot(r, normalize(uTp[i] - vPos)), 0.), 60.) * uTk[i].x; return mix(c, back, fr);
}
/** Озеро-зеркало: отражение под водой уже нарисовано, здесь только тонкая тень воды и круги от ног. */
vec4 glassy() {
  vec3 v = normalize(vPos - uCam); float g = max(-v.y, 0.), l = distance(vPos.xz, uCam.xz), t = uTime, ring = sin(l * 13. - t * 4.6) * exp(-l * .9) * uWater.w, w = cloud(vPos.xz * vec2(.5, .16) + vec2(t * .05, t * .03)) * .6 + cloud(vPos.xz * vec2(1.6, .5) - t * .06) * .4, streak = smoothstep(.62, .8, w) * (1. - g);
  return vec4(mix(uTint * (uAmb + uSky), uSky * 1.3, clamp(ring * .7 + streak * .4, 0., 1.)) + uLamp * lampAt(vPos.xz) * .1, clamp(mix(.05, .6, smoothstep(.1, .95, g)) + ring * .22 + streak * .1, .02, .9));
}
// Два ковра переходят один в другой пятнами: ровной границы на полу не видно.
void main() {
  if (abs(vUV.z - uWater.x) < .5 && vN.y > .5) { if (uMirror < -.5) discard; o = uMirror > .5 ? glassy() : vec4(mist(water(), vPos), 1.); return; }
  bool own = uLayers.x < 0. && vGlow > -.5, wall = own && abs(vN.y) < .5; float up = vPos.y - vH.x; vec3 uv = wall && up < .1 && vUV.z < 21.5 ? vec3(vUV.x, 1. - max(up, 0.) * 10., 16.) : vUV; bool rug = own && vN.y > .5 && abs(uv.z - 4.5) < .6; if (rug) uv.z = 4.; bool note = uv.z > 99.5; vec4 q = note ? texture(uNote, vec3(uv.xy, uv.z - 100.), -.35) : texture(uTex, uv, -.35); if (rug) { q = mix(q, texture(uTex, vec3(uv.y * .83, uv.x * .83, 5.), -.35), smoothstep(.42, .6, cloud(vPos.xz * .31 + 70.) * .8 + cloud(vPos.xz * 2.3) * .2)); } vec3 t = q.rgb; t *= t; if (own) t *= damp(uv.z > 15.5 && uv.z < 19.5 ? 0. : uv.z);
  vec3 n = note ? vN : bump(vN, uv, q.a, .011); vec2 at = vPos.xz + vN.xz * .3; vec4 li = texture(uLight, at / uSize); float lamp = lampAt(at), open = li.b, sky = vPos.y > uHigh + .04 ? 1. : li.a;
  float corner = mix(.55, 1., smoothstep(0., .5, up)) * mix(.74, 1., smoothstep(0., .5, uHigh - vPos.y)); if (abs(vN.y) > .5 && (own || uLayers.x >= 0.)) corner = mix(.48, 1., open); if (wall && up > .1) corner *= mix(.7, 1., smoothstep(.1, .13, up));
  float side = vN.y > .5 ? 1. : vN.y < -.5 ? .62 : .86 + vN.x * .05 + vN.z * .03; vec3 L = normalize(vN + (abs(vN.y) > .5 ? vec3(.55, 0., .4) : vec3(0., .9, 0.))); side *= clamp(dot(n, L) / dot(vN, L), .35, 1.5);
  vec3 c = t * ((uAmb + uLamp * lamp) * corner * side + dayAt(sky, n, (vN.y > .5 ? 1. : vN.y < -.5 ? .42 : .74 + vN.x * .07) * corner) + torches(vPos, n, 0.) * mix(.8, 1., corner));
  if (vGlow > .5) { float on = vGlow < 1.5 ? 1. : vGlow < 2.5 ? uFlick : 0.; c = mix(c * .55 + t * .03, t * uLamp * 2.5, on * uPower); }
  c += t * uSelf; o = vec4(mist(c, vPos), 1.);
}`;
/** Плоские картинки (деревья, мелочи) и тени: всегда повёрнуты к камере. aQ — место на рисунке в метрах, aUV — на листе. */
const SPRITE_VS = `${HEAD}
layout(location=0) in vec2 aQ; layout(location=1) in vec2 aUV; uniform mat4 uVP; uniform vec3 uAt; uniform vec2 uRight, uTilt; uniform float uFlat;
out vec2 vQ; out vec3 vPos; void main() { vQ = aUV; vec3 p = uAt; if (uFlat > 0.) { p.xz += aQ * uFlat; p.y += dot(aQ * uFlat, uTilt); } else { p.xz += uRight * aQ.x; p.y += aQ.y; } vPos = p; gl_Position = uVP * vec4(p, 1.); }`;
const SPRITE_FS = `${HEAD}
in vec2 vQ; in vec3 vPos; uniform sampler2DArray uArt; uniform vec3 uAt; uniform float uLayer, uSelf, uFlat, uFloor; out vec4 o; ${LIGHT}
void main() { if (uFlat > 0.) { float d = length(vQ - .5) * 2.; o = vec4(0., 0., 0., (1. - smoothstep(.1, 1., d)) * .6); return; }
  vec4 t = texture(uArt, vec3(vQ, uLayer), -.6); if (t.a < .004) discard; t.rgb /= t.a; t.rgb *= t.rgb; float foot = mix(.62, 1., smoothstep(0., .5, vPos.y - uFloor));
  vec3 c = t.rgb * (uAmb * 1.25 + uLamp * lampAt(uAt.xz) * .8 + dayAt(texture(uLight, uAt.xz / uSize).a, normalize(uSunD + vec3(0., .6, 0.)), .85) * .8 + torches(vPos, vec3(0., 1., 0.), 1.) * .8) * foot; c += t.rgb * uSelf; o = vec4(mist(c, vPos) * t.a, t.a); }`;
/** Объёмные тела: люди, стулья, камера. Свет ламп приходит с той стороны, где светлее, поэтому видно, что фигура круглая. uTurn — куда повёрнута. */
const BODY_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aMore; uniform mat4 uVP; uniform vec3 uAt; uniform vec2 uTurn; out vec3 vPos, vN, vFrom; out vec2 vUV; flat out float vLayer; out float vDim; ${LIGHT}
vec3 spin(vec3 p) { return vec3(p.x * uTurn.y + p.z * uTurn.x, p.y, p.x * uTurn.x - p.z * uTurn.y); }
void main() { vPos = uAt + spin(aPos); vN = spin(aN); vUV = aUV; vLayer = aMore.x; vDim = aMore.y; vec2 p = uAt.xz, e = vec2(.7, 0.); float l = lampAt(p); vFrom = normalize(vec3(lampAt(p + e) - lampAt(p - e), .5 * l + .02, lampAt(p + e.yx) - lampAt(p - e.yx))); gl_Position = uVP * vec4(vPos, 1.); }`;
const BODY_FS = `${HEAD}
in vec3 vPos, vN, vFrom; in vec2 vUV; flat in float vLayer; in float vDim; uniform sampler2DArray uArt; uniform vec3 uAt; uniform float uSelf, uFloor; out vec4 o; ${LIGHT}
void main() {
  vec4 t = texture(uArt, vec3(vUV, vLayer), -.6); float cut = clamp((t.a - .5) / max(fwidth(t.a), .02) + .5, 0., 1.); if (cut < .06) discard; t.rgb /= t.a; t.rgb *= t.rgb;
  vec3 n = normalize(vN), v = normalize(uCam - vPos); float see = dot(n, v), dim = min(vDim, 1.); if (see < -.3) { n = -n; dim *= .5; see = -see; }   // изнанка волос и подола темнее
  float up = n.y * .5 + .5, foot = mix(.6, 1., smoothstep(0., .5, vPos.y - uFloor)), rim = mix(.62, 1., smoothstep(-.05, .5, see));
  vec3 c = t.rgb * (uAmb * 1.25 * mix(.7, 1.05, up) + uLamp * lampAt(vPos.xz) * (.56 + .4 * dot(n, vFrom)) + dayAt(texture(uLight, uAt.xz / uSize).a, normalize(n + uSunD * .5), mix(.6, 1., up)) * .8 + torches(vPos, n, .35) * .9) * dim * foot * rim + t.rgb * (uSelf + max(vDim - 1., 0.));
  o = vec4(mist(c, vPos), cut); }`;
/** Трава и пшеница: верхушки качаются, а под ногами расступаются. uWave: x — 1, если волна сходится к игроку; y — сила; */
const PLANT_VS = `${HEAD}
layout(location=0) in vec3 aC; layout(location=1) in vec4 aAt; layout(location=2) in vec3 aK; uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uWave; uniform float uClock; out vec3 vPos, vLeaf; out float vTall;
void main() { float s = aAt.w * 6.283 + aC.z * 1.571, h = aC.y * aC.y; vec3 p = aAt.xyz; vec2 e = p.xz - uEye.xz; float l = max(length(e), .01), t = uClock; if (aK.z > 2.5) { s = atan(e.y, e.x) + 1.571 + (aAt.w - .5) * .7; p.xz += e / l * (aC.z - .5) * .55; p.y -= aC.z < .5 ? aK.x * .34 : 0.; } vec2 w = mix(vec2(sin(p.x * .35 + t * 1.1) + sin(p.z * .8 + t * 1.7) * .4, cos(p.z * .3 + t * .9) * .5), -e / l * (.4 + sin(l * .55 + t * 1.25)) * 1.2, uWave.x) * uWave.y + vec2(sin(t * 2.3 + aAt.w * 40.), cos(t * 1.9 + aAt.w * 23.)) * .02;
  float off = (1. - smoothstep(.15, 1., l)) * step(abs(uEye.y - p.y - 1.), 2.); w += e / l * off * .75; p.xz += vec2(cos(s), sin(s)) * aC.x * aK.y * .5 + w * h * aK.x; p.y += aC.y * aK.x * (1. - min(.75, dot(w, w) * .35 + off * .45)); vPos = p; vLeaf = vec3(aC.x * .5 + .5, 1. - aC.y, aK.z); vTall = aC.y; gl_Position = uVP * vec4(p, 1.); }`;
const PLANT_FS = `${HEAD}
in vec3 vPos, vLeaf; in float vTall; uniform sampler2DArray uLeaf; out vec4 o; ${LIGHT}
void main() { vec4 t = texture(uLeaf, vLeaf, -.8); if (t.a < .3) discard; vec3 c = t.rgb * t.rgb * mix(.3, 1.1, vTall); float a = texture(uLight, vPos.xz / uSize).a; c *= uAmb + uLamp * lampAt(vPos.xz) * .75 + uSky * min(1., a * 2.) + uSun * max(0., a * 2. - 1.) * .4 + torches(vPos, vec3(0., 1., 0.), 1.); o = vec4(mist(c, vPos), smoothstep(.3, .62, t.a)); }`;
/** Небо: дымка у земли, верх, облака, звёзды, солнце или луна. uLook: облачность, звёзды, размер светила, скорость облаков. */
const SKY_FS = `${HEAD}
in vec2 vQ; uniform vec3 uR, uU, uD, uLow, uTop, uCloud, uDisk, uDiskD; uniform vec4 uLook, uDream, uRidge; uniform vec3 uVeil, uBand; uniform float uClock; out vec4 o;
float grid(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9438.5); } float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(grid(i), grid(i + vec2(1, 0)), f.x), mix(grid(i + vec2(0, 1)), grid(i + 1.), f.x), f.y); }
float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
/** Звёзды по всему куполу: s — мельче, many — какая доля клеток занята. */
vec3 dust(vec3 d, float s, float many) { vec3 p = d * s, i = floor(p) + 200., f = fract(p) - .5; float h = hash3(i); if (h < 1. - many) return vec3(0.); float r = length(f - (vec3(hash3(i + 3.), hash3(i + 7.), hash3(i + 11.)) - .5) * .6), k = hash3(i + 23.); return mix(mix(vec3(1., .72, .88), vec3(.7, .85, 1.), k), vec3(1., .84, .6), step(.84, k)) * smoothstep(.24, 0., r) * (.3 + .9 * pow(hash3(i + 19.), 3.)) * (.75 + .25 * sin(uClock * 1.6 + h * 9000.)); }
const vec3 STAR[4] = vec3[4](vec3(-.52, .5, -.69), vec3(.6, .66, -.45), vec3(.16, .3, .94), vec3(-.8, .42, .42));
/** Небо сна. uDream: Млечный Путь, сияние, длинные облака вдоль дороги, куда повёрнут рисунок. */
vec3 dream(vec3 c, vec3 d, float e) {
  float ca = cos(uDream.w), sa = sin(uDream.w), high = smoothstep(.01, .16, e); vec3 q = vec3(d.x * ca + d.z * sa, d.y, d.z * ca - d.x * sa); vec2 o = normalize(d.xz + 1e-4);
  if (uDream.z > 0.) { vec2 p = q.xz / (e + .11); float w = cloud(p * vec2(.5, .1) + 3.), s = cloud(vec2(p.x * 1.1 + w * 1.6, p.y * .13 + uClock * .01)) * .62 + cloud(vec2(p.x * 3.1 + w * 2., p.y * .34)) * .38; c = mix(c, uVeil * (.5 + 1.1 * s), smoothstep(.42, .86, s) * smoothstep(.015, .1, e) * (1. - smoothstep(.45, .95, e) * .6) * uDream.z); }
  if (uDream.x > 0.) {
    vec3 N = normalize(vec3(.93, -.3, .16)), T = normalize(cross(N, vec3(0., 1., 0.))), U = cross(T, N); U *= sign(U.y); float b = dot(q, N), l = atan(dot(q, T), dot(q, U)); b += (cloud(vec2(l * 2.6, 5.)) - .5) * .3 + (cloud(vec2(l * 8., b * 9. + 2.)) - .5) * .09;
    float core = exp(-b * b * 26.), n = cloud(vec2(l * 4.5, b * 9.) + 11.) * .6 + cloud(vec2(l * 12., b * 24.) + 4.) * .4; c += uBand * core * (.25 + 1.5 * n * n) * high * uDream.x; c *= 1. - .5 * exp(-b * b * 420.) * smoothstep(.35, .7, n) * high * uDream.x;
    c += (dust(q, 78., .05 + .4 * core) * .9 + dust(q, 37., .02 + .1 * core) * 1.9) * high * uDream.x;
    for (int i = 0; i < 4; i++) { float s = max(dot(q, STAR[i]), 0.); if (s > .9) { vec3 r = q - STAR[i] * s; float ray = exp(-abs(r.x + r.z) * 260.) + exp(-abs(r.y) * 260.); c += mix(vec3(1., .9, .84), uBand * 2., .3) * (pow(s, 26000.) * 5. + pow(s, 2600.) * .8 + pow(s, 160.) * .13 + ray * pow(s, 900.) * .55) * uDream.x; } }
  }
  if (uDream.y > 0.) for (int i = 0; i < 2; i++) { float k = float(i), y0 = .07 + .42 * cloud(o * 1.6 + k * 9. + uClock * .012) , up = e - y0, ray = cloud(o * 15. + vec2(up * 2.2, -up) + k * 3. + uClock * .05) * .55 + cloud(o * 44. + k * 5. - uClock * .07) * .45, on = smoothstep(.3, .62, cloud(o * 1.3 + k * 5. + 30.)); c += mix(mix(uVeil, vec3(1., .86, .88), .55), uVeil, smoothstep(0., .22, up)) * smoothstep(-.035, .03, up) * exp(-max(up, 0.) * 4.2) * ray * ray * 2.6 * on * high * uDream.y; }
  return c;
}
void main() { vec3 d = normalize(uD + uR * (vQ.x * 2. - 1.) + uU * (vQ.y * 2. - 1.)); float e = max(d.y, 0.); vec3 c = mix(uLow, uTop, pow(smoothstep(0., .75, e), .7)); if (uDream.x + uDream.y + uDream.z > 0. && d.y > 0.) c = dream(c, d, e); vec2 q = d.xz / (e + .16) * 1.1 + vec2(uClock * .006, uClock * .002) * uLook.w; float s = dot(d, uDiskD);
  if (uLook.y > 0. && e > .02) { vec2 g = d.xz / (e + .5) * 95., i = floor(g); float h = grid(i); c += vec3(.8, .85, 1.) * step(.985, h) * smoothstep(.35, .05, length(fract(g) - .5)) * uLook.y * smoothstep(.04, .3, e) * (.6 + .4 * sin(uClock * 1.3 + h * 900.)); }
  c += uDisk * (smoothstep(uLook.z - .00035, uLook.z, s) * 4. + pow(max(s, 0.), 260.) * .5 + pow(max(s, 0.), 12.) * .1);
  float n = cloud(q * 1.3) * .5 + cloud(q * 2.7 + 7.) * .27 + cloud(q * 5.9 + 3.) * .15 + cloud(q * 12.) * .08, k = smoothstep(1. - uLook.x, 1.12 - uLook.x * .7, n) * smoothstep(0., .14, e); c = mix(c, mix(uCloud, uCloud * .55, smoothstep(.45, .85, n)) + uDisk * pow(max(s, 0.), 8.) * .12, k * .92);
  if (uRidge.w > 0.) { vec2 a = normalize(d.xz + 1e-4); float far = uRidge.w * (.55 + cloud(a * 2.4 + 21.) * 1.1 + cloud(a * 7. + 5.) * .3), near = uRidge.w * (.12 + cloud(a * 3.1 + 3.) * .75 + cloud(a * 9.) * .2 + cloud(a * 70.) * .09); vec3 r = uRidge.rgb; if (d.y < far) c = mix(mix(r, uLow, .62), uLow, smoothstep(far, 0., d.y) * .7); if (d.y < near) c = mix(mix(r, uLow, .18), uLow, smoothstep(near * .9, 0., d.y) * .75); }
  o = vec4(c, 1.); }`;
/** Снег и пух в воздухе: точки в коробке вокруг глаз; ушедшая с одной стороны возвращается с другой. */
const FALL_VS = `${HEAD}
uniform mat4 uVP; uniform sampler2D uLight; uniform vec2 uSize; uniform vec3 uEye, uFall; uniform float uClock, uPx, uBig; out float vA;
void main() { float i = float(gl_VertexID); vec3 s = fract(sin(vec3(i * 12.9898, i * 78.233, i * 37.719)) * 43758.5453), B = vec3(26., 11., 26.), p = s * B + uFall * uClock * (.7 + .6 * s.y) + vec3(sin(uClock * .7 + i), sin(uClock * .5 + i * 2.3) * .4, cos(uClock * .6 + i * 1.7)) * .4; p = mod(p - uEye + B * .5, B) - B * .5 + uEye; float d = distance(p, uEye); gl_Position = uVP * vec4(p, 1.); gl_PointSize = clamp(uPx * uBig * (.4 + s.x * s.x) / max(d, .3), 1.4, uPx * .05); vA = (1. - smoothstep(8., 13., d)) * smoothstep(.35, 1.4, d) * max(step(3.4, p.y), smoothstep(.2, .42, textureLod(uLight, p.xz / uSize, 0.).a)); }`;   // под крышей хлопьев нет
const FALL_FS = `${HEAD}
in float vA; uniform vec4 uTone; out vec4 o; void main() { float k = (1. - smoothstep(.1, .5, length(gl_PointCoord - .5))) * vA * uTone.a; o = vec4(uTone.rgb * k, k); }`;
/** Точки лидара: чем дальше и старше, тем бледнее. */
const DOT_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aT; uniform mat4 uVP; uniform vec3 uEye; uniform float uClock, uPx; out vec3 vC;
void main() { float age = uClock - aT.x, d = distance(aPos, uEye), h = clamp(aPos.y / 3.2, 0., 1.); gl_Position = uVP * vec4(aPos, 1.); gl_PointSize = clamp(uPx * .012 / max(d, .4), 1.2, uPx * .009); vec3 c = aT.y < .5 ? mix(vec3(.1, .62, .8), vec3(.55, .95, .85), h) : aT.y < 1.5 ? vec3(.95, .8, .45) : aT.y < 2.5 ? vec3(1., .33, .3) : vec3(.55, 1., .5); vC = c * (1. - .93 * smoothstep(0., 55., age)) * (1. + 1.6 * exp(-age * 5.)) / (1. + d * d * .004); if (age < 0. || age > 60.) gl_Position = vec4(2., 2., 2., 1.); }`;
const DOT_FS = `${HEAD}
in vec3 vC; out vec4 o; void main() { vec2 p = gl_PointCoord - .5; if (dot(p, p) > .25) discard; o = vec4(vC, 1.); }`;
const FULL_VS = `${HEAD}
out vec2 vQ; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vQ = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
/** Свечение: сначала только яркое, вчетверо меньше, потом размытие по строкам и по столбцам. */
const GLOW_FS = `${HEAD}
in vec2 vQ; uniform sampler2D uFrame; uniform vec2 uStep; uniform float uPick; out vec4 o;
void main() { if (uPick > .5) { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += min(texture(uFrame, vQ + uStep * (vec2(float(i & 1), float(i >> 1)) * 2. - 1.)).rgb, vec3(4.)); c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(.55, 1.5, m), 1.); return; }
  vec3 c = texture(uFrame, vQ).rgb * .196; c += (texture(uFrame, vQ + uStep * 1.41).rgb + texture(uFrame, vQ - uStep * 1.41).rgb) * .297; c += (texture(uFrame, vQ + uStep * 3.29).rgb + texture(uFrame, vQ - uStep * 3.29).rgb) * .095; c += (texture(uFrame, vQ + uStep * 5.2).rgb + texture(uFrame, vQ - uStep * 5.2).rgb) * .012; o = vec4(c, 1.); }`;
const FULL_FS = `${HEAD}
in vec2 vQ; uniform sampler2D uFrame, uHalo; uniform vec2 uGrid; uniform float uTime, uFade, uBright, uFear; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec3 c = texture(uFrame, vQ).rgb + texture(uHalo, vQ).rgb * .55;
  vec2 v = vQ - .5; float edge = dot(v, v); c *= 1. - edge * (.75 + uFear * 1.1); c *= uBright; c = mix(c, .72 + .28 * (1. - exp(-(c - .72) / .28)), step(.72, c));
  c = pow(max(c, 0.), vec3(1. / 2.2)); c += (hash(floor(vQ * uGrid) + floor(uTime * 24.) * 17.) - .5) * .022 * (1. - uFade); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), uFear * .35); o = vec4(c * (1. - uFade), 1.);
}`;

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
  let P, world, cube, dyn, tex, art, light, frame, crop, dots, leafs, notes, kit = [], dress = 0, level = null, cols = 0, rows = 0, turn = 0, cells = [], left = 0; const touch = matchMedia('(pointer: coarse)').matches, SHEET = touch ? 768 : 1024, WALL = touch ? TILE : TILE * 2;
  const V = new Float32Array(4000 * POINT), I = new Uint16Array(12000), M = clay(48000); let live, bodies = new Map();   // герои собираются из глины M заново каждый кадр; остальные тела неподвижны и лежат в bodies
  const program = (vs, fs) => {
    const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); } return { p, u };
  };
  const mesh = ({ vertices, indices }, old) => {
    const o = old || { vao: gl.createVertexArray(), v: gl.createBuffer(), i: gl.createBuffer() }; o.n = indices.length; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.v); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 3, 9]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, FLOATS * 4, off * 4); }); gl.bindVertexArray(null); return o;
  };
  /** Вид поверхности → номер картинки: первые общие, остальные — из набора места; от 100 — надписи. */
  const slot = (l) => (l < SURFACES || l > 99 ? l : SURFACES + Math.max(0, kit.indexOf(l)));
  /** Пустая стопка картинок одного размера: слои приходят позже, по одному. */
  const stack = (w, n, levels, wrap) => {
    const t = gl.createTexture(), A = gl.TEXTURE_2D_ARRAY; gl.bindTexture(A, t); gl.texStorage3D(A, levels, gl.RGBA8, w, w, n); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(A, s, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e && wrap) gl.texParameterf(A, e.TEXTURE_MAX_ANISOTROPY_EXT, touch ? 4 : 8); return t;
  };
  /** Заказывает все рисунки: портреты, поверхности, потом листы фигур. Старые заказы после потери контекста не нужны. */
  function order() {
    const my = ++turn, put = (t, level, i, w, data) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, i, w, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, data); }; cells = []; left = PAGES.length; let walls = SURFACES; api.ready = false;
    for (const h of ['aurora', 'richard', 'rachel']) face(h);   // портреты первыми: меню открывают раньше, чем игру
    for (let i = 0; i < SURFACES; i++) ask(['wall', i, WALL], (r) => { if (my !== turn || api.lost) return; put(tex, 0, i, WALL, r.data); if (!--walls) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); api.ready = true; } });
    for (const i of PAGES.map((_, i) => i).sort((a, b) => PAGES[a][1] - PAGES[b][1])) ask(['page', i, SHEET], (r) => { if (my !== turn || api.lost) return; r.levels.forEach((l, n) => put(art, n, i, l.size, l.data)); cells[i] = r.cells; left--; });
  }
  /** Картинки места: рисуются, когда в него входят; тот же набор второй раз не рисуем. */
  function dressUp(list, again) {
    if (!again && list.join() === kit.join()) return; kit = list; const my = ++dress, t = turn; let n = list.length; api.dressed = !n; list.forEach((l, k) => ask(['wall', l, WALL], (r) => { if (my !== dress || t !== turn || api.lost) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, SURFACES + k, WALL, WALL, 1, gl.RGBA, gl.UNSIGNED_BYTE, r.data); if (!--n) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); api.dressed = true; } }));
  }
  /** Место, нормаль, рисунок и лист вершины объёмного тела. */
  const limbs = (o, V, I, how) => { gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.v); gl.bufferData(gl.ARRAY_BUFFER, V, how); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, how); [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 2, 8]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, SOLID * 4, off * 4); }); gl.bindVertexArray(null); return o; }, room = () => ({ vao: gl.createVertexArray(), v: gl.createBuffer(), i: gl.createBuffer() });
  /** Неподвижное тело: строится один раз, когда готов его лист. rough — облегчённое, для тех, кто далеко. */
  function body(kind, rough) { const key = kind + (rough ? '~' : ''); if (bodies.has(key)) return bodies.get(key); const n = pageOf(...FOLK[kind]); if (!cells[n]) return null; const C = still(kind, cells[n], n, rough), o = limbs(room(), C.V.subarray(0, C.v), C.I.subarray(0, C.i), gl.STATIC_DRAW); o.n = C.i; bodies.set(key, o); return o; }
  /** Герой в этой позе: дописывает его в глину и говорит, какие треугольники его. Рисунков ещё нет — пока не показываем. */
  function hero(q) { const who = MEN[q.kind].as || q.kind, layers = [0, 1, 2].map((v) => pageOf(who, v)), C = layers.map((n) => cells[n]), from = M.i; if (!C.every(Boolean) || M.v > M.V.length * 0.75) return null; const n = pageOf(...FOLK.coat); flesh(M, q, { cells: C, layers, coat: q.coat && cells[n] ? { cells: cells[n], layer: n } : null }); return [from, M.i - from]; }
  function setup() {
    P = { world: program(WORLD_VS, WORLD_FS), sprite: program(SPRITE_VS, SPRITE_FS), glow: program(FULL_VS, GLOW_FS), full: program(FULL_VS, FULL_FS), plant: program(PLANT_VS, PLANT_FS), sky: program(FULL_VS.replace('0., 1.)', '1., 1.)'), SKY_FS), dot: program(DOT_VS, DOT_FS), fall: program(FALL_VS, FALL_FS), body: program(BODY_VS, BODY_FS) }; bodies = new Map(); live = limbs(room(), M.V, M.I, gl.DYNAMIC_DRAW); crop = null; world = null; cube = mesh(buildCube()); cols = rows = 0; frame = null;
    dyn = { vao: gl.createVertexArray(), v: gl.createBuffer(), i: gl.createBuffer() }; gl.bindVertexArray(dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.v); gl.bufferData(gl.ARRAY_BUFFER, V.byteLength, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dyn.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I.byteLength, gl.DYNAMIC_DRAW); [[0, 2, 0], [1, 2, 2]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, POINT * 4, off * 4); }); gl.bindVertexArray(null);
    tex = stack(WALL, SURFACES + KIT, Math.log2(WALL) + 1, true); notes = stack(TILE, NOTES, Math.log2(TILE) + 1, false); leafs = stack(TILE / 2, LEAFS, Math.log2(TILE), false); for (let k = 0; k < LEAFS; k++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, TILE / 2, TILE / 2, 1, gl.RGBA, gl.UNSIGNED_BYTE, leaf(k, TILE / 2)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    dots = { vao: gl.createVertexArray(), v: gl.createBuffer(), of: null }; gl.bindVertexArray(dots.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dots.v); gl.bufferData(gl.ARRAY_BUFFER, MOST * DOT * 4, gl.DYNAMIC_DRAW); [[0, 3, 0], [1, 2, 3]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, DOT * 4, off * 4); }); gl.bindVertexArray(null); art = stack(SHEET, PAGES.length, LEVELS, false); light = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, light); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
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
    const f = 1 / Math.tan(fov / 2), n = 0.05, F = 170, ca = Math.cos(c.a), sa = Math.sin(c.a), cp = Math.cos(c.pi), sp = Math.sin(c.pi), r = c.roll || 0, cr = Math.cos(r), sr = Math.sin(r);
    let R = [ca, 0, sa], U = [-sa * sp, cp, ca * sp]; const D = [sa * cp, sp, -ca * cp]; [R, U] = [R.map((v, i) => v * cr + U[i] * sr), U.map((v, i) => v * cr - R[i] * sr)]; const dot = (v) => -(v[0] * c.x + v[1] * c.y + v[2] * c.z), A = f / aspect, z1 = (F + n) / (n - F), z2 = 2 * F * n / (n - F), d = dot(D);
    return new Float32Array([R[0] * A, U[0] * f, -D[0] * z1, D[0], R[1] * A, U[1] * f, -D[1] * z1, D[1], R[2] * A, U[2] * f, -D[2] * z1, D[2], dot(R) * A, dot(U) * f, -d * z1 + z2, d]);
  }
  /** Веер обзора на полу: насколько можно отойти вбок на каждый метр вперёд, чтобы остаться на экране. Смотрим круто вниз или вверх — видно всё вокруг. */
  let fan = 1e9; const spread = (c, fov, aspect) => { const t = Math.tan(fov / 2), low = Math.cos(c.pi) - t * Math.abs(Math.sin(c.pi)); return low > 0.12 ? (t * aspect) / low * 1.04 : 1e9; };
  /** Лежит ли место целиком сбоку от экрана. x, z — от глаз, r — размах вокруг. */
  const aside = (c, x, z, r) => { if (fan > 1e6) return false; const s = Math.sin(c.a), k = Math.cos(c.a); return Math.abs(x * k + z * s) - Math.max(0, x * s - z * k) * fan > r * Math.hypot(1, fan); };
  /** Квадраты уровня, которые могут быть видны: рядом и не за спиной; ближние — первыми, они закроют дальние. */
  function around(c, far, list = world.chunks) {
    const S = CHUNK * CELL, dx = Math.sin(c.a), dz = -Math.cos(c.a), all = Math.abs(c.pi) > 0.7, L = [];
    for (const q of list) { const nx = Math.max(q.x0, Math.min(c.x, q.x0 + S)), nz = Math.max(q.z0, Math.min(c.z, q.z0 + S)), d = Math.hypot(nx - c.x, nz - c.z); if (d > far) continue; if (d > 3 && !all && Math.max(dx * (q.x0 - c.x), dx * (q.x0 + S - c.x)) + Math.max(dz * (q.z0 - c.z), dz * (q.z0 + S - c.z)) < 0) continue; if (d > 3 && aside(c, q.x0 + S / 2 - c.x, q.z0 + S / 2 - c.z, S * 0.71 + 2)) continue; L.push([d, q]); }
    return L.sort((a, b) => a[0] - b[0]).map((q) => (list === world.chunks ? q[1] : [q[1], q[0]]));
  }
  /** Пучки травы: одна модель и список мест. */
  function sow(m) {
    const { data, chunks } = plant(m); if (!data.length) { if (crop) { crop.chunks = []; gl.bindBuffer(gl.ARRAY_BUFFER, crop.k); gl.bufferData(gl.ARRAY_BUFFER, 4, gl.STATIC_DRAW); } return; } if (!crop) { const { V: a, I: b } = tuft(); crop = { vao: gl.createVertexArray(), v: gl.createBuffer(), k: gl.createBuffer(), i: gl.createBuffer(), n: b.length }; gl.bindVertexArray(crop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, crop.v); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, crop.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b, gl.STATIC_DRAW); for (const k of [1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null); }
    gl.bindBuffer(gl.ARRAY_BUFFER, crop.k); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); crop.chunks = chunks;
  }
  const api = {
    gl, lost: false, ready: false, dressed: true, get full() { return left === 0; }, get lush() { return !!crop?.chunks.length; },
    setLevel(m, look, on = []) { level = { m, look, on: on.join() }; dressUp(look.kit || []); const M = buildMesh(m, slot); sow(m); world = mesh(M, world); world.chunks = M.chunks; gl.bindTexture(gl.TEXTURE_2D, light); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bake(m, on, look.sun)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); },
    /** Сделали дело — зажглись лампы с его номером: пересчитываем свет. */
    relight(on) { if (!level || level.on === on.join()) return; level.on = on.join(); const { m, look } = level; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, light); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, m.w, m.h, gl.RGBA, gl.UNSIGNED_BYTE, bake(m, on, look.sun)); },
    /** Надписи: list — холсты 512×512, i-й становится видом 100 + i. */
    notes(list) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, notes); list.slice(0, NOTES).forEach((c, i) => { if (c) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TILE, TILE, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); },
    /** v: cam, fov (по вертикали), lines — строк по короткой стороне, boxes, sprites, torches, flick, power, fade, fear, bright, t */
    draw(v) {
      if (api.lost || !level) return; const W = canvas.width, H = canvas.height; if (!api.ready || v.fade >= 1) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; } const k = Math.max(1, Math.min(W, H) / v.lines); size(Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k)));
      const { m } = level, look = v.mood ? { ...level.look, ...v.mood } : level.look, sky = look.sky, sun = look.sun ? [Math.sin(look.sun.a) * Math.cos(look.sun.up), Math.sin(look.sun.up), -Math.cos(look.sun.a) * Math.cos(look.sun.up)] : [0, 1, 0], vp = matrix(v.cam, v.fov, W / H); fan = api.whole ? 1e9 : spread(v.cam, v.fov, W / H); gl.bindFramebuffer(gl.FRAMEBUFFER, frame.main); gl.viewport(0, 0, cols, rows); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(...look.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, light); gl.activeTexture(gl.TEXTURE0);
      const dx = Math.sin(v.cam.a), dz = -Math.cos(v.cam.a), ahead = (q) => (q.x - v.cam.x) * dx + (q.z - v.cam.z) * dz, seen = v.sprites.filter((q) => ahead(q) > -1.2 && !aside(v.cam, q.x - v.cam.x, q.z - v.cam.z, 3.4)).sort((a, b) => ahead(b) - ahead(a));
      // объёмные тела: герои — из глины, остальные уже лежат в видеокарте. Ближние первыми: они закроют дальних. В полной темноте тел не видно, и точки лидара они закрывать не должны
      const crowd = []; M.v = M.i = 0; for (let i = seen.length - 1; i >= 0; i--) { const q = seen[i]; if (v.dots && !q.self) continue; if (q.rig) { const r = hero(q.rig); if (r) crowd.push([q, live, r[0], r[1]]); } else if (q.solid) { const o = body(q.solid, Math.hypot(q.x - v.cam.x, q.z - v.cam.z) > ROUGH); if (o) crowd.push([q, o, 0, o.n]); } }
      if (M.v) { gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, live.v); gl.bufferSubData(gl.ARRAY_BUFFER, 0, M.V, 0, M.v); gl.bindVertexArray(live.vao); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, M.I, 0, M.i); gl.bindVertexArray(null); }
      let eye = vp, flip = 0; const mirror = !!look.mirror;   // flip — рисуем отражение: всё то же самое, но вниз головой
      const common = ({ p, u }) => {
        gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, eye); gl.uniform1i(u.uLight, 1); gl.uniform2f(u.uSize, m.w * CELL, m.h * CELL); gl.uniform3fv(u.uLamp, look.lamp); gl.uniform3fv(u.uAmb, look.ambient); gl.uniform3fv(u.uFog, look.fog); gl.uniform1f(u.uFar, v.far || look.far); gl.uniform1f(u.uFlick, v.flick); gl.uniform1f(u.uPower, v.power); gl.uniform3f(u.uCam, v.cam.x, v.cam.y, v.cam.z); gl.uniform3fv(u.uSky, look.day || [0, 0, 0]); gl.uniform3fv(u.uSun, look.sunlight || [0, 0, 0]); gl.uniform3fv(u.uSunD, sun); gl.uniform1f(u.uHaze, sky ? 1 : 0.25 + 0.75 * v.power); gl.uniform1f(u.uTime, v.t % 3600);
        const A = new Float32Array(9), B = new Float32Array(9), C = new Float32Array(6); v.torches.slice(0, 3).forEach((q, i) => { A.set(q.at, i * 3); B.set(q.dir, i * 3); C.set([q.k, q.far], i * 2); }); gl.uniform3fv(u.uTp, A); gl.uniform3fv(u.uTd, B); gl.uniform2fv(u.uTk, C);
      };
      const place = () => {
      common(P.world); const u = P.world.u; gl.uniform1f(u.uMirror, mirror ? (flip ? -1 : 1) : 0); if (mirror && !flip) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); } gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uNote, 2); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, notes); gl.activeTexture(gl.TEXTURE0); const wet = look.water; gl.uniform4f(u.uWater, wet ? slot(wet.layer) : -9, wet ? slot(wet.bed) : 0, wet ? wet.deep : 0, wet ? wet.wave ?? 0.6 : 0); gl.uniform3fv(u.uTint, wet ? wet.tint : [0, 0, 0]); gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform3f(u.uScale, 1, 1, 1); gl.uniform4f(u.uTurn, 0, 1, 0, 1); gl.uniform3f(u.uLayers, -1, -1, -1); gl.uniform1f(u.uSelf, 0); gl.bindVertexArray(world.vao); for (const c of around(v.cam, (v.far || look.far) * 1.45)) gl.drawElements(gl.TRIANGLES, c.n, gl.UNSIGNED_INT, c.from * 4); gl.disable(gl.BLEND);
      gl.bindVertexArray(cube.vao); for (const b of v.boxes) { if ((flip ? b.dry : b.under) || aside(v.cam, b.x - v.cam.x, b.z - v.cam.z, (b.w + b.h + b.d) * 0.6)) continue; gl.uniform3f(u.uOff, b.x, b.y, b.z); gl.uniform2f(u.uBase, b.fl || 0, b.ce || m.H); gl.uniform3f(u.uScale, b.w, b.h, b.d); const t = b.tip || 0; gl.uniform4f(u.uTurn, Math.sin(b.a), Math.cos(b.a), Math.sin(t), Math.cos(t)); gl.uniform3f(u.uLayers, slot(b.layer), slot(b.edge ?? b.layer), slot(b.top ?? b.edge ?? b.layer)); gl.uniform1f(u.uSelf, b.self || 0); gl.drawElements(gl.TRIANGLES, cube.n, gl.UNSIGNED_INT, 0); }
      if (crowd.length) {
        common(P.body); const u = P.body.u; gl.bindTexture(gl.TEXTURE_2D_ARRAY, art); gl.uniform1i(u.uArt, 0); if (frame.main !== frame.f[0]) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        for (const [q, o, from, n] of crowd) { if (flip ? q.dry : q.under) continue; gl.uniform3f(u.uAt, q.x, q.y, q.z); gl.uniform2f(u.uTurn, Math.sin(q.a), Math.cos(q.a)); gl.uniform1f(u.uSelf, q.self || 0); gl.uniform1f(u.uFloor, q.fl || 0); gl.bindVertexArray(o.vao); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, from * 2); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      if (api.lush && !api.bald) {
        common(P.plant); const u = P.plant.u, far = (v.far || look.far) * 1.3; gl.uniform3f(u.uEye, v.cam.x, v.cam.y, v.cam.z); gl.uniform2fv(u.uWave, look.sway || [0, 0.08]); gl.uniform1f(u.uClock, v.t % 3600); gl.uniform1i(u.uLeaf, 0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, leafs); gl.bindVertexArray(crop.vao); gl.bindBuffer(gl.ARRAY_BUFFER, crop.k); if (frame.main !== frame.f[0]) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        for (const [q, d] of around(v.cam, far, crop.chunks)) { const n = Math.ceil(q.n * Math.min(1, Math.max(0.14, 1.06 - 1.5 * d / far)) * (touch ? 0.6 : 1) * (v.thick ?? 1)); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, LEAF * 4, q.from * LEAF * 4); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, LEAF * 4, q.from * LEAF * 4 + 16); gl.drawElementsInstanced(gl.TRIANGLES, crop.n, gl.UNSIGNED_SHORT, 0, n); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      // небо — после всего, что его закрывает: дорогой рисунок считается только там, где он виден
      if (sky) {
        const { p, u } = P.sky, c = v.cam, b = Math.tan(v.fov / 2), a = b * W / H, [ca, sa, cp, sp] = [Math.cos(c.a), Math.sin(c.a), Math.cos(c.pi), Math.sin(c.pi)]; gl.useProgram(p); gl.uniform3f(u.uR, ca * a, 0, sa * a); const s = flip ? -1 : 1; gl.uniform3f(u.uU, -sa * sp * b, s * cp * b, ca * sp * b); gl.uniform3f(u.uD, sa * cp, s * sp, -ca * cp); gl.uniform4fv(u.uDream, sky.dream || [0, 0, 0, 0]); gl.uniform3fv(u.uVeil, sky.veil || [0, 0, 0]); gl.uniform3fv(u.uBand, sky.band || [0, 0, 0]); gl.uniform4fv(u.uRidge, sky.ridge || [0, 0, 0, 0]); gl.uniform3fv(u.uLow, look.fog); gl.uniform3fv(u.uTop, sky.top); gl.uniform3fv(u.uCloud, sky.cloud); gl.uniform3fv(u.uDisk, sky.disk || [0, 0, 0]); gl.uniform3fv(u.uDiskD, sky.at ? [Math.sin(sky.at[0]) * Math.cos(sky.at[1]), Math.sin(sky.at[1]), -Math.cos(sky.at[0]) * Math.cos(sky.at[1])] : sun);
        gl.uniform4f(u.uLook, sky.cover ?? 0.5, sky.stars || 0, sky.size || 0.9994, sky.speed ?? 1); gl.uniform1f(u.uClock, v.t % 3600); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); gl.depthFunc(gl.LESS);
      }
      };
      if (!mirror) place();
      if (v.dots) {
        const D = v.dots, { p, u } = P.dot; gl.bindBuffer(gl.ARRAY_BUFFER, dots.v); if (dots.of !== D) { dots.of = D; D.fresh(); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D.data); } else for (const [a, n] of D.fresh()) gl.bufferSubData(gl.ARRAY_BUFFER, a * DOT * 4, D.data, a * DOT, n * DOT);
        gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3f(u.uEye, v.cam.x, v.cam.y, v.cam.z); gl.uniform1f(u.uClock, v.t); gl.uniform1f(u.uPx, rows); gl.bindVertexArray(dots.vao); gl.drawArrays(gl.POINTS, 0, D.count);
      }
      // тени на полу и плоские картинки, от дальних к ближним — края у них полупрозрачные
      const s = P.sprite.u, jobs = []; V.set([-0.5, -0.5, 0, 0, 0.5, -0.5, 1, 0, 0.5, 0.5, 1, 1, -0.5, 0.5, 0, 1]); I.set([0, 1, 2, 0, 2, 3]); let nv = 4 * POINT, ni = 6;
      for (const q of seen) { if (!q.strips || nv > V.length * 0.8) continue; const from = ni, n = pageOf(q.kind, q.view); if (!cells[n]) continue; [nv, ni] = skin(q.strips, cells[n], q.unit, V, I, nv, ni); jobs.push([q, n, from, ni - from]); }
      gl.bindVertexArray(dyn.vao); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.v); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V, 0, nv); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, I, 0, ni);
      const people = () => {
      common(P.sprite); gl.bindTexture(gl.TEXTURE_2D_ARRAY, art); gl.uniform1i(s.uArt, 0); gl.uniform2f(s.uRight, Math.cos(v.cam.a), Math.sin(v.cam.a)); gl.bindVertexArray(dyn.vao); gl.enable(gl.BLEND); gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); if (!flip) for (const q of seen) if (q.shadow && !q.under) { gl.uniform1f(s.uFlat, q.shadow); gl.uniform2fv(s.uTilt, q.tilt || [0, 0]); gl.uniform3f(s.uAt, q.x, (q.fl || 0) + 0.012, q.z); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(s.uFlat, 0); for (const [q, n, from, count] of jobs) { if (flip ? q.dry : q.under) continue; gl.uniform3f(s.uAt, q.x, q.y, q.z); gl.uniform1f(s.uLayer, n); gl.uniform1f(s.uSelf, q.self || 0); gl.uniform1f(s.uFloor, q.fl || 0); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2); } gl.depthMask(true); gl.disable(gl.BLEND);
      };
      // озеро: сначала весь мир вниз головой, потом обычный — вода поверх отражения полупрозрачная
      if (mirror) { eye = vp.slice(); for (let i = 4; i < 8; i++) eye[i] = -eye[i]; flip = 1; place(); people(); eye = vp; flip = 0; gl.clear(gl.DEPTH_BUFFER_BIT); place(); }
      people(); if (look.fall) { const { p, u } = P.fall, q = look.fall; gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1i(u.uLight, 1); gl.uniform2f(u.uSize, m.w * CELL, m.h * CELL); gl.uniform3f(u.uEye, v.cam.x, v.cam.y, v.cam.z); gl.uniform3fv(u.uFall, q.v); gl.uniform1f(u.uClock, v.t % 3600); gl.uniform1f(u.uPx, rows); gl.uniform1f(u.uBig, q.big); gl.uniform4fv(u.uTone, q.tone); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(null); gl.drawArrays(gl.POINTS, 0, touch ? q.n >> 1 : q.n); gl.depthMask(true); }
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); if (frame.main !== frame.f[0]) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, frame.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame.f[0]); gl.blitFramebuffer(0, 0, cols, rows, 0, 0, cols, rows, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
      const G = P.glow.u, pass = (from, to, x, y, pick) => { gl.bindFramebuffer(gl.FRAMEBUFFER, frame.f[to]); gl.bindTexture(gl.TEXTURE_2D, frame.t[from]); gl.uniform2f(G.uStep, x, y); gl.uniform1f(G.uPick, pick); gl.drawArrays(gl.TRIANGLES, 0, 3); }; gl.useProgram(P.glow.p); gl.uniform1i(G.uFrame, 0); gl.viewport(0, 0, frame.ws, frame.hs); pass(0, 1, 1 / cols, 1 / rows, 1); for (const k of [1, 2.4]) { pass(1, 2, k / frame.ws, 0, 0); pass(2, 1, 0, k / frame.hs, 0); }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(P.full.p); const f = P.full.u; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, frame.t[1]); gl.uniform1i(f.uHalo, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, frame.t[0]); gl.uniform1i(f.uFrame, 0); gl.uniform2f(f.uGrid, cols, rows); gl.uniform1f(f.uTime, v.t % 600); gl.uniform1f(f.uFade, v.fade); gl.uniform1f(f.uBright, v.bright); gl.uniform1f(f.uFear, v.fear); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    },
    /** Где на экране точка мира: [x, y] в долях экрана и глубина; позади камеры глубина меньше нуля. */
    project(v, x, y, z, W, H) { const M = matrix(v.cam, v.fov, W / H), c = [0, 1, 3].map((i) => M[i] * x + M[4 + i] * y + M[8 + i] * z + M[12 + i]); return [(c[0] / c[2] + 1) / 2, (1 - c[1] / c[2]) / 2, c[2]]; },
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); api.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { setup(); api.lost = false; order(); dressUp(kit, true); if (level) { const l = level; level = null; api.setLevel(l.m, l.look, l.on ? l.on.split(',').map(Number) : []); } api.onBack?.(); });
  setup(); order(); return api;
}
