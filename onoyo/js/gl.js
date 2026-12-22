// Отрисовка: 3D-сцена → маленький буфер → подбор символа для каждой ячейки → экран.
import { mat4Mul, ortho, lookAt, norm } from './math.js';

const FLOATS = 20;      // на экземпляр: матрица 16 + цвет 3 + свечение
const SHAPES = ['box', 'sph', 'cyl', 'cone', 'tap'];
const SHADOW = 1024;

// Символы интерфейса и сцены. Сцена берёт только первые SCENE_N (латиница и знаки).
const SCENE_CHARS = ' .\'`,:;-_~"^!|/\\()<>+=*?iltrcvxzjsoneuyaLJTYVXCZUOKNHEFPDS57342690&%$#@MWQB8';
const UI_CHARS = SCENE_CHARS + '[]{}ABGIRbdfghkmpqw1АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя—«»·×';
const FONT = 'Consolas, "DejaVu Sans Mono", Menlo, "Liberation Mono", monospace';
const COLS = 16;
// Ровные участки без деталей — по классической шкале яркости, от пустоты к плотному
const RAMP = [...' .:-=+*#%@'].map((c) => SCENE_CHARS.indexOf(c));

const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
const VS_SCENE = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in mat4 iM; layout(location=6) in vec4 iC;
uniform mat4 uVP; out vec3 vW; out vec3 vN; out vec4 vC; out float vD;
void main(){
  vec4 w = iM * vec4(aPos,1.);
  vec3 s2 = vec3(dot(iM[0].xyz,iM[0].xyz), dot(iM[1].xyz,iM[1].xyz), dot(iM[2].xyz,iM[2].xyz));
  vN = mat3(iM) * (aNrm / max(s2, vec3(1e-6))); vW = w.xyz; vC = iC;
  gl_Position = uVP * w; vD = gl_Position.w;
}`;
const FS_SCENE = HEAD + `
in vec3 vW; in vec3 vN; in vec4 vC; in float vD; out vec4 o;
uniform mat4 uSun; uniform highp sampler2DShadow uShadow; uniform vec3 uSunDir;
uniform float uBoost; uniform vec2 uDepth; uniform vec3 uEye; uniform vec3 uLP[8]; uniform vec3 uLC[8]; uniform int uLN;
uniform vec4 uHole; uniform vec2 uRes; uniform float uTime;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x), mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x), f.y); }
vec3 ground(vec2 p){
  float n = ns(p*.6)*.6 + ns(p*2.3)*.4;
  vec3 grass = mix(vec3(.05,.12,.08), vec3(.12,.24,.12), n);
  if (max(abs(p.x),abs(p.y)) > 14.) return grass;
  // разровненный гравий: волны огибают камни сада
  float d = min(length(p-vec2(8.9,-5.)), min(length(p-vec2(-9.,7.4)), length(p-vec2(-8.5,-7.5))));
  float wave = d < 4. ? d : p.y + sin(p.x*.5)*.35;
  float rake = smoothstep(.0,.5,abs(fract(wave*.8)-.5)*2.);
  vec3 c = vec3(.15,.17,.24) * (.35 + .5*rake + .5*n);
  // дорожка из плит
  if (abs(p.x) < 1.9 || (abs(p.y) < 1.4 && abs(p.x) < 8.)) {
    bool alongZ = abs(p.x) < 1.9; vec2 q = alongZ ? p : p.yx;
    float row = floor(q.y/1.25); vec2 t = vec2(q.x/1.9 + mod(row,2.)*.5, q.y/1.25);
    vec2 g = abs(fract(t)-.5); float seam = smoothstep(.5,.42,max(g.x,g.y));
    c = vec3(.27,.255,.28) * (.25 + .75*seam) * (.6 + .5*h2(floor(t)) + .3*n);
  }
  return c;
}
void main(){
  // всё, что заслоняет героиню от камеры, прозрачно
  if (vD < uHole.z - 1.6 && vW.y > .7) {
    vec2 q = gl_FragCoord.xy/uRes*2.-1.; q -= uHole.xy; q.x *= uHole.w;
    if (dot(q,q) < .1) discard;
  }
  vec3 N = normalize(vN); vec3 base = vC.rgb; float em = vC.a;
  if (em > 1.5) { base = ground(vW.xz); em = 0.; }
  vec4 s = uSun * vec4(vW + N*.05, 1.); vec3 sp = s.xyz*.5+.5; float sh = 1.;
  if (all(greaterThan(sp,vec3(0.))) && all(lessThan(sp,vec3(1.)))) sh = texture(uShadow, vec3(sp.xy, sp.z-.0015));
  float nl = max(dot(N,uSunDir),0.);
  vec3 light = vec3(.2,.22,.34) + vec3(.12,.12,.2)*(N.y*.5+.5) + vec3(.72,.8,1.05)*nl*sh;
  for (int i=0;i<uLN;i++){ vec3 L = uLP[i]-vW; float d2 = dot(L,L); if (d2 > 60.) continue;
    float at = 1./(1.+d2*.42); light += uLC[i]*at*(.35+.65*max(dot(N,L/sqrt(d2)),0.))*2.6; }
  light += uBoost * (vec3(.42,.42,.5) + vec3(.7,.75,.9)*pow(1.-max(dot(N,normalize(uEye-vW)),0.),2.));   // бойцы заметнее фона
  vec3 c = mix(base*light, base*1.15, em);
  c = c/(1.+c*.25);
  o = vec4(pow(c, vec3(.8)), clamp((vD-uDepth.x)/uDepth.y,0.,1.));
}`;
const VS_SHADOW = HEAD + 'layout(location=0) in vec3 aPos; layout(location=2) in mat4 iM; uniform mat4 uVP; void main(){ gl_Position = uVP*iM*vec4(aPos,1.); }';
const FS_SHADOW = HEAD + 'void main(){}';
const VS_TRI = HEAD + 'layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; uniform mat4 uVP; out vec4 vC; out float vD; void main(){ gl_Position=uVP*vec4(aPos,1.); vC=aCol; vD=gl_Position.w; }';
const FS_TRI = HEAD + 'in vec4 vC; in float vD; out vec4 o; void main(){ o=vec4(vC.rgb*vC.a,0.); }';
const VS_FULL = HEAD + 'void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }';
// Ячейка делится на 2×3 части; берём символ, чьи части по яркости ближе всего к картинке
const FS_PICK = HEAD + `
uniform sampler2D uScene; uniform sampler2D uShape; uniform ivec2 uCells; uniform int uN; uniform int uRamp[10]; uniform vec2 uEdge; out vec4 o;
void main(){
  vec2 c = floor(gl_FragCoord.xy); float l[6]; float d[6]; vec3 col[6]; float near = 9., top = 0., low = 9.; vec3 sum = vec3(0.); float ws = 0.;
  for (int i=0;i<6;i++){ vec2 q = (vec2(float(i%2),float(i/2))+.5)/vec2(2.,3.);
    vec4 s = texture(uScene,(c+q)/vec2(uCells)); col[i]=s.rgb; d[i]=s.a; near=min(near,s.a); }
  for (int i=0;i<6;i++){ float dark = smoothstep(uEdge.x,uEdge.y,d[i]-near);   // контур: дальнее у края ближнего темнеет
    vec3 k = col[i]*(1.-.7*dark); l[i]=mix(dot(k,vec3(.3,.55,.15)),max(k.r,max(k.g,k.b)),.45); top=max(top,l[i]); low=min(low,l[i]); float w=l[i]*l[i]+.001; sum+=k*w; ws+=w; }
  vec3 avg = sum/ws; float dens = pow(clamp(top*1.15,0.,1.),.8);
  vec3 a = vec3(0.), b = vec3(0.);
  for (int i=0;i<6;i++){ float v = pow(l[i]/max(top,.001),2.)*dens; if(i<3) a[i]=v; else b[i-3]=v; }
  float best = 1e9; int id = 0;
  for (int g=0;g<uN;g++){ vec3 x = texelFetch(uShape,ivec2(0,g),0).rgb-a, y = texelFetch(uShape,ivec2(1,g),0).rgb-b;
    float e = dot(x,x)+dot(y,y); if (e<best){best=e;id=g;} }
  if (low > top*.72) id = uRamp[int(clamp(top*top*.6+top*.55,0.,.99)*10.)];
  float m = max(avg.r,max(avg.g,avg.b));
  o = vec4(avg/max(m,.02)*mix(.16,1.,pow(clamp(m,0.,1.),.75))*step(.012,m), float(id)/255.);
}`;
const FS_OUT = HEAD + `
uniform sampler2D uGrid, uAtlas, uUA, uUB, uUI; uniform ivec2 uCell, uUCell, uUGrid; uniform vec2 uSize; uniform vec4 uFlash; out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), c = p/uCell; vec4 g = texelFetch(uGrid,c,0); int id = int(g.a*255.+.5);
  ivec2 q = p - c*uCell; q.y = uCell.y-1-q.y;
  float a = texelFetch(uAtlas, ivec2(id%16,id/16)*uCell+q, 0).a;
  vec3 col = mix(g.rgb*g.rgb*.36, g.rgb*1.12, a);
  vec2 v = gl_FragCoord.xy/uSize-.5; col *= 1.-dot(v,v)*.9; col = mix(col, uFlash.rgb, uFlash.a*(.35+dot(v,v)*1.6));
  ivec2 t = ivec2(p.x, int(uSize.y)-1-p.y), u = t/uUCell;
  if (u.x<uUGrid.x && u.y<uUGrid.y) { vec4 A = texelFetch(uUA,u,0); vec4 B = texelFetch(uUB,u,0);
    int k = int(A.r*255.+.5)+int(A.g*255.+.5)*256; ivec2 r = t-u*uUCell;
    float f = texelFetch(uUI, ivec2(k%16,k/16)*uUCell+r, 0).a;
    col = mix(col, vec3(.02,.02,.045), A.b); col = mix(col, B.rgb, f); }
  o = vec4(col,1.);
}`;

function geometry(shape) {
  const v = [];
  const tri = (a, b, c, na, nb, nc) => v.push(...a, ...na, ...b, ...nb, ...c, ...nc);
  if (shape === 'box') {
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[ax] = s;
      const P = (u, w) => { const p = [0, 0, 0]; p[ax] = s / 2; p[(ax + 1) % 3] = u / 2; p[(ax + 2) % 3] = w * s / 2; return p; };
      tri(P(-1, -1), P(1, -1), P(1, 1), n, n, n); tri(P(-1, -1), P(1, 1), P(-1, 1), n, n, n);
    }
  } else if (shape === 'sph') {
    const P = (i, j) => { const a = i / 12 * Math.PI * 2, b = j / 8 * Math.PI; return [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)]; };
    const h = (p) => p.map((x) => x / 2);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) {
      const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), d = P(i + 1, j);
      tri(h(a), h(b), h(c), a, b, c); tri(h(a), h(c), h(d), a, c, d);
    }
  } else {
    const top = shape === 'cyl' ? 0.5 : shape === 'tap' ? 0.3 : 0;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2, sl = 0.5 - top;
      const p = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r], n = (t) => norm([Math.sin(t), sl, Math.cos(t)]);
      tri(p(a, 0.5, -0.5), p(b, 0.5, -0.5), p(b, top, 0.5), n(a), n(b), n(b));
      if (top) { tri(p(a, 0.5, -0.5), p(b, top, 0.5), p(a, top, 0.5), n(a), n(b), n(a)); tri([0, 0.5, 0], p(a, top, 0.5), p(b, top, 0.5), [0, 1, 0], [0, 1, 0], [0, 1, 0]); }
      tri([0, -0.5, 0], p(b, 0.5, -0.5), p(a, 0.5, -0.5), [0, -1, 0], [0, -1, 0], [0, -1, 0]);
    }
  }
  return new Float32Array(v);
}

/** Набор экземпляров фигур, который копится за кадр и отдаётся видеокарте разом. */
class Batch {
  constructor(cap) { this.cap = cap; this.data = {}; this.n = {}; for (const s of SHAPES) { this.data[s] = new Float32Array(cap * FLOATS); this.n[s] = 0; } }
  clear() { for (const s of SHAPES) this.n[s] = 0; }
  push(shape, m, c, em = 0) {
    const i = this.n[shape]; if (i >= this.cap) return;
    const d = this.data[shape], o = i * FLOATS; this.n[shape] = i + 1;
    d.set(m, o); d[o + 16] = c[0]; d[o + 17] = c[1]; d[o + 18] = c[2]; d[o + 19] = em;
  }
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const P = { scene: program(VS_SCENE, FS_SCENE), shadow: program(VS_SHADOW, FS_SHADOW), tri: program(VS_TRI, FS_TRI), pick: program(VS_FULL, FS_PICK), out: program(VS_FULL, FS_OUT) };

  const texture = (filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const T = { scene: texture(gl.LINEAR), grid: texture(gl.NEAREST), atlas: texture(gl.NEAREST), shape: texture(gl.NEAREST), ui: texture(gl.NEAREST), ua: texture(gl.NEAREST), ub: texture(gl.NEAREST), shadow: texture(gl.LINEAR) };
  gl.bindTexture(gl.TEXTURE_2D, T.shadow);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const F = { scene: gl.createFramebuffer(), grid: gl.createFramebuffer(), shadow: gl.createFramebuffer() }, depth = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.shadow, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  const geo = {};
  for (const s of SHAPES) { const d = geometry(s), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); geo[s] = { b, n: d.length / 6 }; }
  const makeSet = (cap, usage) => {
    const batch = new Batch(cap), g = {};
    for (const s of SHAPES) {
      const vao = gl.createVertexArray(), buf = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, geo[s].b);
      for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, cap * FLOATS * 4, usage);
      for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
      g[s] = { vao, buf };
    }
    gl.bindVertexArray(null);
    return {
      batch,
      upload() { for (const s of SHAPES) if (batch.n[s]) { gl.bindBuffer(gl.ARRAY_BUFFER, g[s].buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, batch.data[s], 0, batch.n[s] * FLOATS); } },
      draw() { for (const s of SHAPES) if (batch.n[s]) { gl.bindVertexArray(g[s].vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, geo[s].n, batch.n[s]); } },
    };
  };
  const still = makeSet(600, gl.STATIC_DRAW), live = makeSet(1200, gl.DYNAMIC_DRAW);
  const trailVao = gl.createVertexArray(), trailBuf = gl.createBuffer(), emptyVao = gl.createVertexArray();
  gl.bindVertexArray(trailVao); gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.bindVertexArray(null);

  const size = { w: 0, h: 0, cw: 8, ch: 14, cols: 0, rows: 0, uw: 10, uh: 18, uc: 0, ur: 0, dpr: 1 };
  let ua, ub;

  function drawAtlas(chars, cw, ch, tex, fill) {
    const c = document.createElement('canvas'); c.width = cw * COLS; c.height = ch * Math.ceil(chars.length / COLS);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = `bold 100px ${FONT}`;
    const px = Math.min(ch * fill, cw / (x.measureText('M').width / 100) * 1.04);
    x.font = `bold ${px}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    [...chars].forEach((s, i) => {
      const X = (i % COLS) * cw, Y = Math.floor(i / COLS) * ch;
      x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip(); x.fillText(s, X + cw / 2, Y + ch * 0.55); x.restore();
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    return x.getImageData(0, 0, c.width, c.height);
  }

  /** «Форма» символа: сколько краски в каждой из 2×3 частей ячейки (снизу вверх). */
  function uploadShapes(img, cw, ch) {
    const n = SCENE_CHARS.length, f = new Float32Array(n * 6), peak = new Float32Array(6);
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) {
      const X = (i % COLS) * cw, Y = Math.floor(i / COLS) * ch, kx = k % 2, ky = 2 - Math.floor(k / 2);
      let s = 0, m = 0;
      for (let y = Math.floor(ky * ch / 3); y < Math.ceil((ky + 1) * ch / 3); y++) for (let x = Math.floor(kx * cw / 2); x < Math.ceil((kx + 1) * cw / 2); x++) { s += img.data[((Y + y) * img.width + X + x) * 4 + 3]; m++; }
      f[i * 6 + k] = s / m; peak[k] = Math.max(peak[k], s / m);
    }
    const d = new Uint8Array(n * 8);
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) d[i * 8 + (k < 3 ? k : k + 1)] = Math.round(f[i * 6 + k] / (peak[k] || 1) * 255);
    gl.bindTexture(gl.TEXTURE_2D, T.shape);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  }

  function resize(rows) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    canvas.width = w; canvas.height = h;
    const s = size; s.w = w; s.h = h; s.dpr = dpr;
    // на маленьком экране символы не мельче читаемых: иначе вместо ASCII получится рябь
    s.ch = Math.max(7, Math.round(Math.min(h, w * 0.75) / rows), Math.round(600 / rows * dpr)); s.cw = Math.max(4, Math.round(s.ch * 0.58));
    s.cols = Math.ceil(w / s.cw); s.rows = Math.ceil(h / s.ch);
    // буквы интерфейса — от 13 px, но в ширину всегда помещается 48 знаков
    s.uh = Math.max(10, Math.floor(Math.min(Math.max(Math.min(h / 40, w / 72 / 0.56), 13 * dpr), w / 48 / 0.56))); s.uw = Math.max(6, Math.floor(s.uh * 0.56));
    s.uc = Math.floor(w / s.uw); s.ur = Math.floor(h / s.uh);
    uploadShapes(drawAtlas(SCENE_CHARS, s.cw, s.ch, T.atlas, 0.92), s.cw, s.ch);
    drawAtlas(UI_CHARS, s.uw, s.uh, T.ui, 0.8);
    ua = new Uint8Array(s.uc * s.ur * 4); ub = new Uint8Array(s.uc * s.ur * 4);
    const target = (tex, W, H, fb) => {
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      if (fb) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); }
    };
    target(T.grid, s.cols, s.rows, F.grid); target(T.scene, s.cols * 4, s.rows * 6, F.scene);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, s.cols * 4, s.rows * 6);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    target(T.ua, s.uc, s.ur); target(T.ub, s.uc, s.ur);
  }

  const index = new Map([...UI_CHARS].map((c, i) => [c, i])), unknown = index.get('?');
  const ui = {
    clear() { ua.fill(0); ub.fill(0); },
    /** Текст в сетке интерфейса; bg — насколько затемнить фон под буквами (0…1). */
    text(x, y, s, color = [230, 220, 205], bg = 0) {
      x = Math.round(x); y = Math.round(y);
      if (y < 0 || y >= size.ur) return;
      for (const c of String(s)) {
        if (x >= 0 && x < size.uc) {
          const o = (y * size.uc + x) * 4, k = index.get(c) ?? unknown;
          ua[o] = k & 255; ua[o + 1] = k >> 8; ua[o + 2] = Math.max(ua[o + 2], bg * 255);
          ub[o] = color[0]; ub[o + 1] = color[1]; ub[o + 2] = color[2];
        }
        x++;
      }
    },
  };

  const bind = (unit, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); };
  const sunDir = norm([-0.55, 1, 0.42]);

  /** frame: { vp, target, hole, lights, trail (Float32Array), trailN, flash, time } */
  function render(frame) {
    const s = size, t = frame.target;
    live.upload();
    const sun = mat4Mul(ortho(15, 1, 70), lookAt([t[0] + sunDir[0] * 35, sunDir[1] * 35, t[2] + sunDir[2] * 35], [t[0], 0, t[2]], [0, 1, 0]));
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P.shadow.p); gl.uniformMatrix4fv(P.shadow.u.uVP, false, sun); still.draw(); live.draw();

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene); gl.viewport(0, 0, s.cols * 4, s.rows * 6);
    gl.clearColor(0.01, 0.01, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = P.scene.u; gl.useProgram(P.scene.p);
    gl.uniformMatrix4fv(u.uVP, false, frame.vp); gl.uniformMatrix4fv(u.uSun, false, sun); gl.uniform3fv(u.uSunDir, sunDir);
    const n = Math.min(8, frame.lights.length), lp = new Float32Array(24), lc = new Float32Array(24);
    for (let i = 0; i < n; i++) { lp.set(frame.lights[i].slice(0, 3), i * 3); lc.set(frame.lights[i].slice(3, 6), i * 3); }
    gl.uniform3fv(u.uLP, lp); gl.uniform3fv(u.uLC, lc); gl.uniform1i(u.uLN, n);
    gl.uniform4fv(u.uHole, frame.hole); gl.uniform2f(u.uRes, s.cols * 4, s.rows * 6);
    gl.uniform3fv(u.uEye, frame.eye); bind(0, T.shadow, u.uShadow);
    gl.uniform2f(u.uDepth, ...(frame.close ? [frame.close - 1.2, 2.4] : [4, 46]));   // close — расстояние до героини вблизи: тоньше контуры
    gl.uniform1f(u.uBoost, 0); still.draw(); gl.uniform1f(u.uBoost, 1); live.draw();

    if (frame.trailN) {   // след клинка светится поверх сцены
      gl.useProgram(P.tri.p); gl.uniformMatrix4fv(P.tri.u.uVP, false, frame.vp);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.bindVertexArray(trailVao); gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf); gl.bufferData(gl.ARRAY_BUFFER, frame.trail, gl.DYNAMIC_DRAW, 0, frame.trailN * 7);
      gl.drawArrays(gl.TRIANGLES, 0, frame.trailN); gl.disable(gl.BLEND); gl.depthMask(true);
    }

    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.grid); gl.viewport(0, 0, s.cols, s.rows); gl.useProgram(P.pick.p);
    bind(0, T.scene, P.pick.u.uScene); bind(1, T.shape, P.pick.u.uShape);
    gl.uniform2i(P.pick.u.uCells, s.cols, s.rows); gl.uniform1i(P.pick.u.uN, SCENE_CHARS.length); gl.uniform1iv(P.pick.u.uRamp, RAMP); gl.uniform2f(P.pick.u.uEdge, ...(frame.close ? [0.03, 0.08] : [0.012, 0.03])); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h); const o = P.out.u; gl.useProgram(P.out.p);
    bind(0, T.grid, o.uGrid); bind(1, T.atlas, o.uAtlas); bind(4, T.ui, o.uUI);
    bind(2, T.ua, o.uUA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.uc, s.ur, gl.RGBA, gl.UNSIGNED_BYTE, ua);
    bind(3, T.ub, o.uUB); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.uc, s.ur, gl.RGBA, gl.UNSIGNED_BYTE, ub);
    gl.uniform2i(o.uCell, s.cw, s.ch); gl.uniform2i(o.uUCell, s.uw, s.uh); gl.uniform2i(o.uUGrid, s.uc, s.ur); gl.uniform2f(o.uSize, s.w, s.h);
    gl.uniform4fv(o.uFlash, frame.flash); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { gl, size, ui, resize, render, still, live: live.batch };
}
