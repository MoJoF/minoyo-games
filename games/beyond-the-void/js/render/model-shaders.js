// Шейдеры моделей: металл и шероховатость (GGX), Солнце, отсвет грунта и своя тень. Места относительно камеры.
import { HEAD } from './shaders.js';

/** Яркость прямого солнца: та же, что у грунта в shaders.js. */
export const SUN_POWER = 3.2;

/**
 * Тень кораблей. Вставляется в любой фрагментный шейдер, который хочет её получить (модели и грунт).
 * vec3 p — место относительно камеры; uTexel в модельном шейдере сдвигает точку по нормали против ряби.
 * Возвращает долю солнца: 1 светло, 0 тень.
 */
export const SHADOW_GLSL = `
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow; uniform mat4 uShadowMat[4]; uniform vec4 uShadowRect[4]; uniform int uShadowCount;
float shadowTile(vec3 p, int i){
  vec3 s = (uShadowMat[i] * vec4(p, 1.)).xyz; vec4 r = uShadowRect[i];
  if (s.x <= r.x || s.y <= r.y || s.x >= r.z || s.y >= r.w || s.z <= 0.) return 1.;
  vec2 t = 1. / vec2(textureSize(uShadow, 0)); float z = min(s.z, 1.), sum = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += textureLod(uShadow, vec3(s.xy + vec2(x, y) * t, z), 0.);
  return sum / 9.;
}
float modelShadow(vec3 p){ float lit = 1.; for (int i = 0; i < 4; i++) { if (i >= uShadowCount) break; lit = min(lit, shadowTile(p, i)); } return lit; }
`;

export const MODEL_VS = `${HEAD}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aColor;
uniform mat4 uVP, uModel; out vec3 vFrom, vN; out vec2 vUv; out vec4 vColor; out float vW;
void main(){ vec3 p = (uModel * vec4(aPos, 1.)).xyz; vFrom = p; vN = mat3(uModel) * aNrm; vUv = aUv; vColor = aColor; gl_Position = uVP * vec4(p, 1.); vW = gl_Position.w; }`;

/** logDepth — глубину пишет шейдер тем же логарифмом, что и грунт. */
export const modelFs = (logDepth) => `${HEAD}
in vec3 vFrom, vN; in vec2 vUv; in vec4 vColor; in float vW; out vec4 o;
uniform sampler2D uBase, uOrm, uNormal, uGlowMap; uniform vec4 uColor; uniform vec3 uGlow; uniform vec4 uSurface;
uniform vec3 uSun, uUp, uGround; uniform float uFill, uLit, uFar, uBias; uniform int uMode, uTile;
${SHADOW_GLSL}
const float PI = 3.14159265, SUN = ${SUN_POWER.toFixed(1)};
void main(){
  // uSurface: металл, шероховатость, сила карты нормалей (0 — карты нет), порог прозрачности MASK
  vec4 base = texture(uBase, vUv) * uColor * vColor; vec3 orm = texture(uOrm, vUv).rgb, bump = texture(uNormal, vUv).xyz * 2. - 1., glow = texture(uGlowMap, vUv).rgb * uGlow;
  float metal = uSurface.x * orm.b, rough = clamp(uSurface.y * orm.g, .045, 1.);
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 flat_ = n;
  vec3 dp1 = dFdx(vFrom), dp2 = dFdy(vFrom); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
  if (uSurface.z > 0.) {   // касательных в файле нет: оси карты берём из производных места и uv
    vec3 a = cross(dp2, n), b = cross(n, dp1), t = a * du1.x + b * du2.x, v = a * du1.y + b * du2.y; float big = max(dot(t, t), dot(v, v));
    if (big > 0.) { float k = inversesqrt(big); vec3 m = bump; m.xy *= uSurface.z; n = normalize(mat3(t * k, -v * k, n) * m); }
  }
  if (uMode == 1 && base.a < uSurface.w) discard;
  // Мелкий блеск вдали мерцает: где нормаль внутри точки меняется, поверхность считаем шероховатее.
  vec3 nx = dFdx(n), ny = dFdy(n); float spread = min(.5 * (dot(nx, nx) + dot(ny, ny)), .25);
  float a2 = rough * rough; a2 = a2 * a2; a2 = min(1., a2 + spread); float alpha = sqrt(a2); rough = sqrt(alpha);
  vec3 view = -normalize(vFrom); float nv = max(dot(n, view), 1e-4), nl = max(dot(n, uSun), 0.);
  vec3 f0 = mix(vec3(.04), base.rgb, metal), diffuse = base.rgb * (1. - metal);
  float sun = uLit; if (sun > 0. && nl > 0. && uTile >= 0) sun *= shadowTile(vFrom + flat_ * uBias, uTile);
  vec3 direct = vec3(0.), shine = vec3(0.);
  if (nl > 0. && sun > 0.) {
    vec3 h = normalize(uSun + view); float nh = max(dot(n, h), 0.), vh = max(dot(view, h), 0.);
    float d = nh * nh * (a2 - 1.) + 1.; d = a2 / (PI * d * d);
    float vis = .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-6);
    vec3 f = f0 + (1. - f0) * pow(1. - vh, 5.);
    direct = diffuse * (1. - f) * (nl * SUN * sun); shine = f * (d * vis * nl * SUN * PI * sun);
  }
  // Окружение без кубической карты: ниже горизонта освещённый грунт, выше чёрный космос; шероховатость размывает границу.
  vec3 r = reflect(-view, n); float blur = .03 + rough * rough * 1.3, sky = smoothstep(-blur, blur, dot(r, uUp));
  vec3 env = uGround * (1. - sky) + uFill;
  vec4 e = vec4(-1., -.0275, -.572, .022) * rough + vec4(1., .0425, 1.04, -.04); float a4 = min(e.x * e.x, exp2(-9.28 * nv)) * e.x + e.y; vec2 k = vec2(-1.04, 1.04) * a4 + e.zw;
  shine += env * (f0 * k.x + k.y);
  direct += diffuse * (uGround * (.5 - .5 * dot(n, uUp)) + uFill);
  if (uMode == 2) {   // стекло: цвет уже умножен на непрозрачность, отражения поверх
    float fres = .04 + .96 * pow(1. - nv, 5.), a = base.a + (1. - base.a) * fres; o = vec4(direct * base.a + shine + glow, a);
  } else o = vec4(direct + shine + glow, 1.);
  ${logDepth ? 'gl_FragDepth = 1. - log2(1. + max(vW, 0.)) / log2(1. + uFar);' : ''}
}`;

export const SHADOW_VS = `${HEAD}
layout(location=0) in vec3 aPos; uniform mat4 uModel, uLightVP; void main(){ gl_Position = uLightVP * (uModel * vec4(aPos, 1.)); }`;

export const SHADOW_FS = `${HEAD}
void main(){}`;
