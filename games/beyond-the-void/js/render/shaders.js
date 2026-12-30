// Шейдеры. Всё считается относительно камеры: у чисел шейдера 7 знаков, а планета миллионы метров поперёк.
import { SHADOW_GLSL } from './model-shaders.js';
export const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n';

/** Поверхность тела: вершины участка от его середины, uOff — середина относительно камеры. */
export const GROUND_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aHigh;
uniform mat4 uVP; uniform vec3 uOff, uWrap, uCenter; out vec3 vN, vFrom, vGrain, vUp; out float vHigh, vW;
void main(){ vec3 p = aPos + uOff; vFrom = p; vGrain = aPos + uWrap; vN = aNrm; vHigh = aHigh; vUp = normalize(p - uCenter); gl_Position = uVP * vec4(p, 1.); vW = gl_Position.w; }`;

/** Цвет и свет поверхности. logDepth — глубину пишет шейдер, если видеокарта не умеет обратную. */
export const groundFs = (logDepth) => `${HEAD}
${SHADOW_GLSL}in vec3 vN, vFrom, vGrain, vUp; in float vHigh, vW; out vec4 o; uniform vec3 uSun, uLow, uHigh, uSteep; uniform vec4 uTone; uniform float uFar;
float h(vec3 p){ uvec3 q = uvec3(ivec3(p) & 255); uint n = q.x * 1597334677u ^ q.y * 3812015801u ^ q.z * 2798796415u; n = (n ^ (n >> 15)) * 2246822519u; return float((n ^ (n >> 13)) >> 8) / 16777216.; }
float grain(vec3 p){ vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  vec3 uUp = normalize(vUp); float d = length(vFrom); vec3 n = normalize(vN); float g = .5;
  if (d < 900.) { float near = 1. - smoothstep(60., 900., d), fine = 1. - smoothstep(8., 60., d); float a = grain(vGrain), b = grain(vGrain * 4.); g = mix(.5, a * .6 + b * .4, near);
    vec3 dx = dFdx(vFrom), dy = dFdy(vFrom); float k = (a * .10 * near + b * .035 * fine); float kx = dFdx(k), ky = dFdy(k); vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); vec3 m = abs(det) * n - sign(det) * (kx * r1 + ky * r2) * .8; if (abs(det) > 1e-12 && dot(m, m) > 1e-24) n = normalize(m); }
  float slope = 1. - max(0., dot(normalize(vN), uUp)), t = smoothstep(uTone.x, uTone.y, vHigh);
  vec3 c = mix(uLow, uHigh, t); c = mix(c, uSteep, smoothstep(.02, .3, slope) * .6); c *= .72 + .56 * g;
  float light = max(0., dot(n, uSun)) * smoothstep(-.02, .06, dot(uUp, uSun)) * modelShadow(vFrom);
  o = vec4(c * (light * 3.2 + uTone.z + uTone.w * max(0., dot(uUp, uSun) + .1)), 1.);
  ${logDepth ? 'gl_FragDepth = 1. - log2(1. + max(vW, 0.)) / log2(1. + uFar);' : ''}
}`;

/** Один треугольник на весь экран. */
export const SCREEN_VS = `${HEAD}
out vec2 vUv; void main(){ vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUv * 2. - 1., 0., 1.); }`;

/** Атмосфера, звёзды, Солнце и экспозиция одним проходом: из космоса и с грунта работает одна и та же формула. uH = 0 — воздуха нет. */
export const airFs = (logDepth) => `${HEAD}
in vec2 vUv; out vec4 o; uniform sampler2D uColor, uDepth; uniform mat3 uLook; uniform vec2 uTan; uniform vec3 uSun, uCenter; uniform float uNear, uFar, uR, uH, uBright, uStars, uPower; uniform vec3 uFade, uTint; uniform int uSteps;
float chapman(float x, float c){ float s = sqrt(1.5708 * x); if (c >= 0.) return s / ((s - 1.) * c + 1.); float q = sqrt(max(0., 1. - c * c)); return s / ((s - 1.) * c - 1.) + 2. * s * exp(min(x - x * q, 30.)) * sqrt(q); }
vec2 ball(vec3 p, vec3 d, float r){ float b = dot(p, d), c = dot(p, p) - r * r, k = b * b - c; if (k < 0.) return vec2(1., -1.); k = sqrt(k); return vec2(-b - k, -b + k); }
float h(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main(){
  vec3 d = normalize(uLook * vec3((vUv * 2. - 1.) * uTan, -1.)); float z = texture(uDepth, vUv).r; vec3 c = texture(uColor, vUv).rgb, p = -uCenter; bool sky = z <= 0.; float ahead = dot(d, uLook * vec3(0., 0., -1.));
  float hit = sky ? 1e9 : ${logDepth ? '(exp2((1. - z) * log2(1. + uFar)) - 1.)' : 'uNear / z'} / ahead / 1000.;
  if (sky) { vec3 q = d * 180., i = floor(q); float s = h(i), m = length(fract(q) - .5); c = vec3(step(.985, s) * smoothstep(.22, .0, m) * (s - .985) * 40. * uStars); float a = dot(d, uSun); c += vec3(1., .97, .92) * (smoothstep(.99998, .999985, a) * 60. + pow(max(a, 0.), 3000.) * 1.2); }
  vec2 air = uH > 0. ? ball(p, d, uR + uH * 8.) : vec2(1., -1.); float from = max(air.x, 0.), to = min(air.y, hit);
  if (to > from) {
    vec3 sum = vec3(0.), ext = uFade, alb = uTint, thru = vec3(1.); float mu = dot(d, uSun), g = .68, ph = .0796 * (1. - g*g) / pow(1. + g*g - 2.*g*mu, 1.5) + .02, prev = 0.;
    for (int i = 1; i <= uSteps; i++) { float t = float(i) / float(uSteps); t *= t; float len = (t - prev) * (to - from), s = from + (t + prev) * .5 * (to - from); prev = t; vec3 q = p + d * s; float r = length(q), k = exp(-(r - uR) / uH); if (k > 6.) k = 6.;
      vec3 step1 = exp(-ext * k * len), sunT = exp(-ext * k * uH * min(chapman(r / uH, dot(q, uSun) / r), 400.)); sum += thru * (1. - step1) * alb * sunT * (ph + .035) * uPower; thru *= step1; }
    c = c * thru + sum;
  }
  c *= uBright; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(.4545)); o = vec4(c + (h(vec3(gl_FragCoord.xy, 1.)) - .5) / 255., 1.);
}`;
