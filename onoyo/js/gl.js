// Отрисовка: сцена считается в невидимый буфер, по нему для каждой ячейки подбирается символ.
// На экран попадают только символы на чёрном: сам буфер не показывается нигде.
import { mat4Mul, ortho, lookAt, norm } from './math.js';

const FLOATS = 20;      // на экземпляр: матрица 16 + цвет 3 + свечение
const SHAPES = ['sph', 'cyl', 'cone', 'tap', 'box'];   // в этом порядке и рисуются: земля — последний ящик, чтобы не считать её траву под домами и деревьями
const SHADOW = 2048;   // сторона карты теней на обычном устройстве; на слабом её уменьшает quality

// Символы интерфейса и сцены. Сцена берёт только первые SCENE_N (латиница и знаки).
const SCENE_CHARS = ' .\'`,:;-_~"^!|/\\()<>+=*?iltrcvxzjsoneuyaLJTYVXCZUOKNHEFPDS57342690&%$#@MWQB8';
const UI_CHARS = SCENE_CHARS + '[]{}ABGIRbdfghkmpqw1АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя—«»·×…✕○□△';
// Кнопки PlayStation рисуем сами: в шрифтах эти знаки разной величины, а то и вовсе нет. Точки — в долях от половины знака
const SIGNS = { '✕': [[-1, -1, 1, 1], [1, -1, -1, 1]], '□': [[-0.92, -0.92, 0.92, -0.92, 0.92, 0.92, -0.92, 0.92, -0.92, -0.92]], '△': [[0, -1.05, 1.08, 0.86, -1.08, 0.86, 0, -1.05]], '○': [Array.from({ length: 50 }, (_, i) => (i % 2 ? Math.cos : Math.sin)((i >> 1) / 24 * 6.2832) * 1.04)] };
const FONT = 'Consolas, "DejaVu Sans Mono", Menlo, "Liberation Mono", monospace';
const COLS = 16;
// Ровные участки без деталей — по классической шкале яркости, от пустоты к плотному
const RAMP = [...' .:-=+*#%@'].map((c) => SCENE_CHARS.indexOf(c));

const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
const VS_SCENE = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in mat4 iM; layout(location=6) in vec4 iC;
uniform mat4 uVP; out vec3 vW; out vec3 vN; out vec4 vC; out float vD; out vec3 vL; out vec2 vG;
void main(){
  vec4 w = iM * vec4(aPos,1.);
  vec3 s2 = vec3(dot(iM[0].xyz,iM[0].xyz), dot(iM[1].xyz,iM[1].xyz), dot(iM[2].xyz,iM[2].xyz));
  vN = mat3(iM) * (aNrm / max(s2, vec3(1e-6))); vW = w.xyz; vC = iC;
  gl_Position = uVP * w; vD = gl_Position.w;
  vec3 s = sqrt(s2); vL = aPos*s;   // место на самой вещи в метрах: фактура держится за неё, а не плывёт
  vG = s.x >= s.y && s.x >= s.z ? vec2(vL.x, vL.y+vL.z) : s.y >= s.z ? vec2(vL.y, vL.x+vL.z*1.3) : vec2(vL.z, vL.x+vL.y); vG += floor(iM[3].xz*3.);   // вдоль и поперёк волокон
}`;
const FS_SCENE = HEAD + `
in vec3 vL; in vec2 vG; uniform float uRound; in vec3 vW; in vec3 vN; in vec4 vC; in float vD; out vec4 o;
uniform mat4 uSun; uniform highp sampler2DShadow uShadow; uniform vec3 uSunDir;
uniform float uBoost; uniform vec2 uDepth; uniform vec4 uWorld; uniform vec3 uEye; uniform vec3 uLP[8]; uniform vec3 uLC[8]; uniform int uLN;
uniform vec3 uHole[4]; uniform vec3 uRes; uniform float uTime; uniform int uTheme; uniform vec2 uCalm; uniform vec3 uStones[14]; uniform int uStoneN;
uniform sampler2D uLand; uniform float uSpan; uniform vec3 uGrass; uniform vec3 uBloom; uniform vec3 uTrail; uniform vec3 uDawn; uniform vec4 uFog; uniform float uMorn; uniform vec3 uBurst;
// Случайность берётся из готовой картинки 256×256: считать её на каждую точку вчетверо дороже
uniform sampler2D uNoise; uniform float uRush; uniform sampler2D uTrace; uniform float uSnow;
float h2(vec2 p){ return texelFetch(uNoise, ivec2(floor(p)) & 255, 0).r; }
float ns(vec2 p){ vec2 i=floor(p), f=fract(p); return texture(uNoise, (i+f*f*(3.-2.*f)+.5)/256.).r; }
// Пол рисуется как в ASCII: пусто, поверх — тонкие линии и редкие знаки
float ln(float d, float q){ float w = max(.05, q*.9); return 1.-smoothstep(w*.55, w, abs(d)); }
float dots(vec2 p, float k, float rare){ vec2 c = floor(p*k), q = (fract(p*k)-.5)/k; float s = h2(c); return s < rare ? 1.-smoothstep(.05,.13,length(q+(.3/k)*(vec2(h2(c+7.),h2(c+3.))-.5))) : 0.; }
float rows(float v, float per, float px){ return ln((abs(fract(v/per)-.5)-.5)*per, px); }
// Травинки: растут из точек на земле, всегда тянутся вверх экрана и клонятся под ветром. Вернёт (сколько травинки, как высоко по ней, её оттенок)
vec3 grass(vec2 p, float k, float thick, float gust, vec2 up){
  vec2 side = vec2(-up.y,up.x); vec3 r = vec3(0.);
  for (int i=0;i<3;i++) { vec2 c = floor(p*k - up*float(i)*.75), h = vec2(h2(c),h2(c+17.3)), b = (c+.2+.6*h)/k, d = p-b;
    float t = dot(d,up)*k/(1.2+.8*h.y), lean = (h.x-.5)*.9 + (gust-.45)*1.1, x = dot(d,side)*k - lean*t*t*.8;
    float a = step(0.,t)*step(t,1.)*(1.-smoothstep(thick*.6,thick,abs(x)/(1.1-.8*t))); if (a > r.x) r = vec3(a,t,fract(h.x*7.+h.y*3.)); }
  return r;
}
vec3 meadow(vec2 p, vec3 tone, float n){
  vec2 up = normalize(p-uEye.xz); float patch0 = ns(p*.13+3.), gust = ns(p*.16+vec2(uTime*.32,uTime*.13)); vec3 g = grass(p,5.4,.13,gust,up), q = grass(p+31.7,3.6,.085,gust,up);
  vec3 c = tone*(.4+.4*n), warm = mix(tone, vec3(tone.g*1.05,tone.g*.86,tone.b*.5), .45*patch0);
  c = mix(c, warm*(1.15+1.25*g.y+1.1*(g.z-.5)+1.1*(gust-.4)), g.x); c = mix(c, mix(warm,vec3(1.,.98,.8),.18)*(1.5+1.7*q.y+.8*(q.z-.5)), q.x*step(.45,q.z));
  return mix(c, warm*(.5+.95*smoothstep(.15,.85,ns(p*vec2(2.1,1.6))*.75+ns(p*4.7)*.25)+.6*(gust-.4)), uRush);   // на бегу травинки сливаются в кочки: иначе экран рябит
}
// Снег: где продавлен (карта из tracks.js), там синяя тень, а дальняя от солнца кромка светится. deep — глубокий ли он
float press(vec2 p){ return texture(uTrace, p/uSpan*.5+.5).r; }
vec3 snow(vec2 p, vec3 c, float deep){
  vec2 d = normalize(uSunDir.xz)*.11; float t = press(p), rim = clamp(press(p+d)-t, 0., 1.); return mix(c, vec3(.035,.06,.15), smoothstep(.08,.75,t)*mix(.62,.9,deep)) + vec3(.62,.72,.95)*rim*mix(.5,1.,deep);
}
// Земля мест истории: тропа, вода, поле и цветы — по карте расстояний до их краёв
vec3 land(vec2 p){
  vec2 fw = fwidth(p); float px = max(fw.x,fw.y), n = ns(p*.3)*.6 + ns(p*1.9)*.4; vec4 m = texture(uLand, p/uSpan*.5+.5)*8.-4.;
  if (m.g > 0.) {
    float v = p.y*.9 + sin(p.x*.55+uTime*.6)*.3, rip = rows(v,1.3,px)*step(.52, ns(vec2(p.x*.5+uTime*.35, floor(v/1.3)*5.1)));
    return vec3(.04,.13,.3)*(.7+.6*n) + vec3(.22,.46,.86)*rip + vec3(.55,.75,1.)*dots(p+vec2(uTime*.1,0.),1.2,.06) + vec3(.42,.56,.62)*ln(m.g-.12,px);
  }
  vec3 c;
  if (uTheme >= 28) {   // глубокий снег: надувы от ветра, искры, а по улицам он утоптан
    float v = p.y*.8 + sin(p.x*.31)*.9 + ns(p*.17)*4., w = abs(fract(v/3.4)-.5)*2., soft = ns(p*.11+9.), sp = dots(p,1.4,.1); vec2 q = floor(p*1.4); float glint = sp*pow(.5+.5*sin(uTime*(1.1+2.*h2(q+5.))+h2(q)*6.283),6.);
    vec3 up = uGrass*(.43 + .24*soft + .2*n + .18*smoothstep(.35,1.,w)) + vec3(.9,.95,1.)*(.95*glint + .16*sp), worn = uTrail*(.5 + .16*n + .3*smoothstep(.45,.8,ns(p*3.1)*.6+ns(p*9.)*.4));
    return snow(p, mix(up, worn, smoothstep(-.25,.3,m.r)) + uGrass*.34*(1.-smoothstep(.0,.35,abs(m.r+.2)))*step(m.r,.2) + uBloom*.05*smoothstep(.1,1.4,m.a), 1.-.2*smoothstep(-.2,.3,m.r));
  }
  if (m.r > 0.) c = uTrail*(.12 + .2*n + .5*smoothstep(.25,.8,ns(p*7.3)*.5+ns(p*19.)*.5) + .4*dots(p,2.3,.09) + .4*dots(p+4.,1.1,.05) + .85*ln(m.r-.06,px)*step(.38,h2(floor(p*1.5))));
  else if (m.b > 0. && uTheme == 16) {   // циновки: полосы вразбежку и тёмная кайма
    float j = floor(p.y/1.8), x = p.x + 1.8*mod(j,2.); c = vec3(.2,.19,.12)*(.8+.5*n) + vec3(.5,.46,.26)*rows(p.y,.3,px)*.25 + vec3(.16,.34,.24)*max(rows(p.y,1.8,px), rows(x,3.6,px))*1.6;
  }
  else if (m.b > 0. && uTheme == 18) {   // сухое русло: глина в трещинах, белёсая галька
    vec2 q = p*.8, i = floor(q), f = fract(q); float a = 9., b = 9.; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 g = vec2(float(x),float(y)), o = vec2(h2(i+g), h2(i+g+17.))*.8+.1; float d = length(g+o-f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    c = vec3(.3,.25,.2)*(.5 + .4*n) - vec3(.1,.085,.07)*smoothstep(.1,.02,b-a) + vec3(.5,.48,.44)*dots(p,1.1,.12) + uTrail*.4*ln(m.b-.15,px);
  }
  else if (m.b > 0. && uTheme == 22) c = uGrass*(.16 + .2*n) + vec3(.3,.6,.24)*smoothstep(.35,.5,abs(fract(p.y/2.2)-.5))*(.5+.6*ns(p*3.))*.9 + vec3(.6,.8,.4)*dots(p,1.3,.05);   // чайные ряды
  else if (m.b > 0.) c = vec3(.05,.11,.12) + vec3(.34,.62,.3)*rows(p.x,1.15,px)*step(.4,fract(p.y*1.3+floor(p.x/1.15)*.5)) + vec3(.22,.4,.66)*dots(p,1.5,.16) + uTrail*ln(m.b-.15,px);
  else if (uTheme == 11 || uTheme == 12) {   // снег: волны от ветра и редкие искры
    float v = p.y + sin(p.x*.4)*.5 + ns(p*.22)*3.2, r = rows(v,1.5,px)*step(.5, ns(vec2(p.x*.32, floor(v/1.5)*3.7)));
    return snow(p, uGrass*(.17 + .1*n + .62*r) + uBloom*(.07*smoothstep(.1,1.4,m.a) + .75*dots(p,1.5,.05+.05*smoothstep(0.,1.,m.a)) + .3*dots(p+9.,2.3,.05)), .8);
  }
  else if (uTheme == 13 || uTheme == 14 || uTheme == 15) {   // мостовая: плиты вразбежку
    float j = floor(p.y/1.5), x = p.x + 1.1*mod(j,2.), t = h2(vec2(floor(x/2.2), j));
    c = uGrass*(.2 + .16*t + .08*n + .55*max(rows(p.y,1.5,px), rows(x,2.2,px))*step(.3, ns(p*.8)) + .5*dots(p,1.6,.07));
  }
  else if (uTheme == 21 || uTheme == 24) {   // белый камень острова: крупные плиты, солнце в стыках
    float j = floor(p.y/2.1), x = p.x + 1.5*mod(j,2.), t = h2(vec2(floor(x/3.), j)); c = uGrass*(.46 + .16*t + .1*n + .4*max(rows(p.y,2.1,px), rows(x,3.,px))*step(.36, ns(p*.7)) + .3*dots(p,2.1,.05));
  }
  else if (uTheme == 23) {   // соль: корка в трещинах, искры
    vec2 q = p*.62, i = floor(q), f = fract(q); float a = 9., b = 9.; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 g = vec2(float(x),float(y)), o = vec2(h2(i+g), h2(i+g+17.))*.8+.1; float d = length(g+o-f); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    c = uGrass*(.36 + .12*n + .1*h2(floor(p*.62)) + .5*smoothstep(.09,.02,b-a)*(1.-.5*uRush)) + vec3(1.,.96,.85)*.5*dots(p,1.7,.045);
  }
  else if (uTheme == 19) {   // песок сада: ровные борозды от граблей, у камней — кругами
    c = uGrass*(.3 + .1*n + .42*rows(p.y + sin(p.x*.22)*1.4, .62, px)*(1.-.6*uRush));
  }
  else { float g = smoothstep(.42,.66,ns(p*.16+7.)*.65+n*.35); c = meadow(p, uGrass*1.25, n)*(.8+.35*g); }
  return c + uBloom*(dots(p+3.,1.9,.42*smoothstep(0.,1.4,m.a))*(1.-.5*uRush) + .1*smoothstep(.2,1.6,m.a))*step(m.r,0.);
}
vec3 ground(vec2 p){
  if (uTheme > 2) return land(p);
  vec2 fw = fwidth(p); float px = max(fw.x,fw.y), n = ns(p*.6)*.6 + ns(p*2.3)*.4;
  if (max(abs(p.x),abs(p.y)) > 14.) return uTheme == 2 ? vec3(.2,.14,.2)*n : meadow(p, vec3(.14,.3,.17), n)*.7;
  float d = 99.; for (int i=0;i<uStoneN;i++) d = min(d, length(p-uStones[i].xy)+1.2-uStones[i].z);
  float grit = ns(p*7.3)*.5+ns(p*19.)*.5;
  if (uTheme == 1) {   // роща: трава пучками, палая листва, края тропы
    float x = p.x+sin(p.y*.45)*1.6; bool path = abs(x) < 1.7;
    return path ? vec3(.42,.35,.26)*(.12+.2*n+.5*smoothstep(.25,.8,grit)) + vec3(.6,.5,.36)*dots(p,2.6,.16) : meadow(p, vec3(.2,.42,.22), n)*(.7+.5*n) + vec3(.8,.62,.22)*dots(p+9.,1.3,.07) + vec3(.4,.36,.24)*ln(abs(x)-1.75,px)*step(.35,h2(floor(p.yy*2.)));
  }
  if (uTheme == 2) {   // замок: стыки досок и золотая кайма дорожки
    if (abs(p.x) < 1.75) return vec3(.95,.7,.25)*ln(abs(p.x)-1.6,px) + vec3(.62,.08,.12)*(.3+.7*grit) + vec3(.85,.12,.16)*dots(p,2.,.55);
    float col = floor(p.x/1.8), y = p.y/4.2+mod(col,2.)*.5, wood = ns(vec2(p.x*13.,p.y*1.1+col*5.));
    return vec3(.34,.22,.26)*(.12+.3*h2(vec2(col,floor(y)))+.5*wood) + vec3(.42,.32,.46)*max(ln((abs(fract(p.x/1.8)-.5)-.5)*1.8,px), ln((abs(fract(y)-.5)-.5)*4.2,px)) + vec3(.4,.3,.42)*dots(p,1.5,.1);
  }
  // дорожка из плит: только швы
  if (abs(p.x) < 1.95 || (abs(p.y) < 1.45 && abs(p.x) < 8.)) {
    bool alongZ = abs(p.x) < 1.95; vec2 q = alongZ ? p : p.yx; float row = floor(q.y/1.3), x = q.x/1.95+mod(row,2.)*.5;
    return vec3(.4,.39,.46)*(.1+.3*h2(vec2(floor(x),row))+.5*smoothstep(.2,.85,grit)) + vec3(.52,.5,.56)*max(ln((abs(fract(q.y/1.3)-.5)-.5)*1.3,px), ln((abs(fract(x)-.5)-.5)*1.95,px)) + vec3(.5,.48,.52)*dots(p,1.8,.12);
  }
  // гравий: прерывистые волны граблей, огибающие камни
  float wave = d < 4. ? d : p.y + sin(p.x*.5)*.35;
  return vec3(.26,.3,.44)*(.1+.2*n+.5*smoothstep(.3,.8,grit)) + vec3(.3,.38,.62)*(ln((abs(fract(wave/1.7)-.5)-.5)*1.7,px)*step(.34,ns(p*1.1)) + .8*dots(p,2.1,.1));
}
void main(){
  // всё, что заслоняет героинь от камеры, прозрачно
  if (uBoost < .5 && vW.y > .7) for (int i=0;i<4;i++) if (vD < uHole[i].z - .55) {
    vec2 q = gl_FragCoord.xy/uRes.xy*2.-1.; q -= uHole[i].xy; q.x *= uRes.z;
    if (dot(q,q) < .085 + .05*ns(vW.xy*3.+vW.zz*2.)) discard;
  }
  vec3 N = normalize(vN); vec3 base = vC.rgb; float em = vC.a; bool roof = em < -.5; if (roof) em = -1.-em;   // меньше нуля — вещь под крышей: снега на ней нет
  if (em > 1.05 && em < 1.5) { float k = .5+.5*sin(uTime*2.3 + (em-1.1)*62.8); base *= .4+.9*k*k; em = .85; }   // лампочка гирлянды мигает
  bool flr = em > 1.5; if (flr) { base = ground(vW.xz)*uCalm.x; em = 0.; } else {
    float t = uRound > .5 ? ns(vec2(vL.x+vL.z*.7,vL.y-vL.z*.6)*8.5)*.6 + ns(vec2(vL.z-vL.x*.6,vL.y+vL.x*.5)*17.)*.4 : ns(vG*vec2(1.6,11.))*.65 + ns(vG*vec2(7.,23.))*.35;   // листва и камень — комками, дерево и ткань — волокнами
    if (uBoost < .5) t = mix(t, .5, uRush*.75);
    base *= uBoost < .5 ? uCalm.y*(uRound > .5 ? .3 + 1.35*smoothstep(.2,.8,t) : .5 + .95*t) : .5 + .95*t;
    if (uSnow > 0. && uBoost < .5 && !roof && em < .5) base = mix(base, vec3(.62,.7,.9)*(.62+.5*t), uSnow*smoothstep(.5,.78,N.y+(t-.5)*.55)*step(.12,vW.y));   // шапки снега на всём, что смотрит вверх
  }   // пол и постройки тише бойцов
  vec4 s = uSun * vec4(vW + N*.05, 1.); vec3 sp = s.xyz*.5+.5; float sh = 1.;
  if (all(greaterThan(sp,vec3(0.))) && all(lessThan(sp,vec3(1.)))) sh = texture(uShadow, vec3(sp.xy, sp.z-.0015));
  float nl = max(dot(N,uSunDir),0.);
  vec3 light = vec3(.2,.22,.34) + vec3(.12,.12,.2)*(N.y*.5+.5) + vec3(.72,.8,1.05)*nl*sh;
  for (int i=0;i<uLN;i++){ vec3 L = uLP[i]-vW; float d2 = dot(L,L); if (d2 > 60.) continue;
    float at = 1./(1.+d2*.42); light += uLC[i]*at*(.35+.65*max(dot(N,L/sqrt(d2)),0.))*2.6; }
  if (uTheme > 2) light += vec3(.2,.2,.24)*(flr ? 1. : .6) + uMorn*(vec3(.5,.42,.3)*(N.y*.4+.6) + vec3(.5,.36,.16)*max(dot(N,normalize(vec3(.8,.5,.2))),0.));   // утро: тёплый свет с востока   // в тени видно, где тропа и трава
  light += uBurst * (.45 + .75*max(dot(N,normalize(vec3(0.,.75,-.66))),0.));   // салют над лугом
  light += uBoost * (vec3(.42,.42,.5) + vec3(.7,.75,.9)*pow(1.-max(dot(N,normalize(uEye-vW)),0.),2.));   // бойцы заметнее фона
  vec3 c = mix(base*light, base*1.15, em);
  c = c/(1.+c*.25);
  float lum = dot(c,vec3(.35,.5,.15)); c = uWorld.a < 0. ? mix(c, uWorld.rgb*max(0.,1.-lum*3.2), -uWorld.a) : mix(c, uWorld.rgb*lum*(uTheme > 2 ? 2.1 : 1.6), uWorld.a*.5*(uDawn.z > 0. ? smoothstep(uDawn.z-2., uDawn.z+1., length(vW.xz-uDawn.xy)) : 1.));   // a < 0 — негатив; от зажжённого фонаря расходится цвет
  if (uDawn.z > 0. && uDawn.z < 90.) { float w = length(vW.xz-uDawn.xy)-uDawn.z; c += vec3(1.,.72,.3)*exp(-w*w*.7)*(flr ? .55 : .8); }
  if (uFog.a > 0.) c = mix(c, uFog.rgb*(.55+.9*ns(vW.xz*.22+vec2(uTime*.16,uTime*.05)+vW.y*.4)), 1.-exp(-max(0.,vD-9.)*uFog.a));
  if (flr) c *= uTheme > 2 ? .6 + .3*clamp(uMorn-1.,0.,1.) : .8;   // земля — фон: тише бойцов и построек
  o = vec4(pow(c, vec3(mix(.8,.6,uBoost))), clamp((vD-uDepth.x)/uDepth.y,0.,1.));
}`;
// Часть тела гнётся: у начала и конца (по местной оси y) вершины плавно переходят к соседним костям, подол идёт за бёдрами
const BONES = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aExt;
uniform mat4 uM; uniform mat4 uMA; uniform mat4 uMB; uniform vec4 uJoin; uniform float uSkin; uniform vec3 uLeg[4]; uniform vec3 uSway; uniform float uTime; uniform vec2 uFlare;
mat4 bones(){
  float a = 1.-smoothstep(uJoin.x, uJoin.y, aPos.y), b = smoothstep(uJoin.z, uJoin.w, aPos.y); if (uSkin > .5 && abs(aExt.w-1.) > .5) b = 0.;
  return uM*(1.-a-b) + uMA*a + uMB*b;
}
vec3 cloth(){
  float s = aExt.z; vec3 p = aPos + uSway*s*s + vec3(sin(uTime*2.1+aPos.x*9.+aPos.y*4.), 0., cos(uTime*1.7+aPos.x*7.+aPos.y*5.))*.028*s;
  float t = uFlare.y*s; p.xz = mat2(cos(t),sin(t),-sin(t),cos(t))*p.xz*(1. + uFlare.x*s);   // в обороте ткань расходится и отстаёт
  float k = clamp(-aPos.y/.48, 0., 1.), q = clamp((-aPos.y-.48)/.46, 0., 1.), side = smoothstep(-.14, .14, aPos.x), front = smoothstep(-.1, .1, aPos.z);
  vec3 d = mix(mix(uLeg[0], uLeg[2], q), mix(uLeg[1], uLeg[3], q), side)*k; d.z *= d.z > 0. ? mix(.3,1.,front) : mix(1.,.3,front);
  return p + d;
}`;
// Героини: мультяшный свет в две ступени, блик на волосах, кайма, контур вывернутой оболочкой
const VS_TOON = HEAD + BONES + `
uniform mat4 uVP; uniform float uLine; uniform vec3 uEye;
out vec3 vW; out vec3 vN; out vec4 vC; out vec4 vE; out float vD; out vec3 vL;
void main(){
  mat4 M = bones(); vec4 w = M*vec4(cloth(),1.); vec3 n = normalize(mat3(M)*aNrm);
  if (uLine > 0.) w.xyz += n*uLine*length(uEye-w.xyz);
  vW = w.xyz; vN = n; vC = aCol; vE = aExt; vL = aPos; gl_Position = uVP*w; vD = gl_Position.w;
}`;
const FS_TOON = HEAD + `
in vec3 vW; in vec3 vN; in vec4 vC; in vec4 vE; in float vD; in vec3 vL; out vec4 o;
uniform mat4 uSun; uniform highp sampler2DShadow uShadow; uniform vec3 uSunDir; uniform vec3 uEye; uniform float uLine; uniform vec2 uDepth;
uniform vec3 uLP[8]; uniform vec3 uLC[8]; uniform int uLN; uniform sampler2D uFace; uniform sampler2D uCloth; uniform vec3 uBias; uniform float uFrame; uniform vec4 uRim; uniform float uKey; uniform vec4 uTint; uniform vec3 uBurst;
void main(){
  vec3 V = normalize(uEye-vW), N = normalize(vN); int kind = int(vE.w+.5); vec3 c = vC.rgb; bool fine = kind == 5; if (fine) kind = 2; if (kind >= 8) { kind -= 8; c = texture(uCloth, vE.xy).rgb; } float em = vC.a, dep = clamp((vD-uDepth.x)/uDepth.y,0.,1.);
  if (uLine > 0.) { if (dot(N,V) > 0. || fine) discard; if (kind == 3) c = vec3(1.,.82,.78); o = vec4(mix(kind==1||kind==3?c*vec3(.66,.34,.33):kind==2?c*vec3(.42,.38,.54):c*c*.34, uTint.rgb*.4, uTint.a), dep); return; }
  if (dot(N,V) < 0.) N = -N;
  if (kind == 3) c = texture(uFace, vec2((vE.x+uFrame)/3., vE.y)).rgb;
  // резкая тень вблизи: чёлка на лице, рукава и складки на платье
  vec4 sp4 = uSun*vec4(vW+N*uBias.x,1.); vec3 sp = sp4.xyz*.5+.5; float sh = 1.;
  if (all(greaterThan(sp,vec3(0.))) && all(lessThan(sp,vec3(1.)))) { sh = 0.; for (int i=0;i<4;i++) sh += texture(uShadow, vec3(sp.xy+vec2(float(i&1)-.5,float(i>>1)-.5)*uBias.z, sp.z-uBias.y)); sh *= .25; }
  if (kind == 3) { sh = 1.; N = normalize(N+V*1.6); }   // лицо освещено ровно: рваная тень на нём портит рисунок
  bool soft = kind == 1 || kind == 3;
  if (kind == 2) { float u = vE.x*6.283, w = vE.y; N = normalize(N + .16*vec3(sin(u*11.+w*5.),0.,cos(u*11.+w*5.))); }
  vec3 L = normalize(uSunDir*.55+V*.45+vec3(-.25,.25,0.)); float d = dot(N,L)*.5+.5; if (kind == 3) d = min(1., d+.12);
  float form = smoothstep(soft?.5:.56, soft?.56:.62, d), shd = smoothstep(.35,.65,sh), lit = form*mix(1.,shd,kind==3?.85:1.), deep = smoothstep(.3,.37,d)*mix(.75,1.,shd);
  vec3 cold = kind == 3 ? vec3(.93,.74,.77) : soft ? vec3(.95,.79,.8) : kind == 2 ? vec3(.68,.64,.84) : vec3(.62,.58,.8); vec3 k = c*mix(cold*mix(.74,1.,deep), vec3(1.02,1.,.98), lit);
  if (soft) { float e = smoothstep(.46,.53,d)*(1.-smoothstep(.55,.64,d)) + (1.-abs(shd*2.-1.))*.8; k = mix(k, c*vec3(1.02,.78,.73), .35*clamp(e,0.,1.)); }   // тёплая кромка тени на коже
  if (kind == 2) {
    float u = vE.x*6.283, w = vE.y, f = sin(u*19.+3.*sin(w*4.))*.5+sin(u*43.+w*6.)*.3+sin(u*7.)*.2;
    k *= 1.-.2*smoothstep(.45,.8,f); k *= mix(.9,1.06,smoothstep(0.,.9,w));                           // отдельные волоски, корни темнее
    float h = dot(N, normalize(V+vec3(0.,1.05,0.))), z = .02*f+.01*sin(u*5.);
    k += (vec3(1.)-k)*.62*smoothstep(.9,.925,h+z)*(1.-smoothstep(.95,.965,h+z))*(.45+.55*lit); k += (vec3(1.)-k)*.3*smoothstep(.975,.985,h+z*1.6);
  }
  if (kind == 0) { float s = pow(max(dot(N,normalize(L+V)),0.),26.); k += c*.22*smoothstep(.35,.6,s)*lit; }        // шёлк
  if (kind == 1) k += vec3(.1,.08,.07)*smoothstep(.55,.75,pow(max(dot(N,normalize(L+V)),0.),18.))*lit;
  if (kind == 4) { vec3 r = reflect(-V,N); k *= .66+.55*smoothstep(-.1,.7,r.y)-.2*smoothstep(-.28,-.2,r.y)*(1.-smoothstep(-.1,0.,r.y)); k += .6*smoothstep(.86,.93,dot(N,normalize(L+V))); }
  float rim = pow(1.-max(dot(N,V),0.),3.); k += uRim.rgb*smoothstep(.34,.5,rim)*uRim.a*(kind==3?.4:1.);
  vec3 pl = vec3(0.); for (int i=0;i<uLN;i++){ vec3 q = uLP[i]-vW; float d2 = dot(q,q); pl += uLC[i]/(1.+d2*.5)*(.3+.7*max(dot(N,q/sqrt(d2)),0.)); }
  k = k*uKey + c*min(pl,vec3(1.2))*.3 + (c*.55+.12)*min(uBurst,vec3(1.6))*(.25+.75*max(dot(N,normalize(vec3(0.,.55,-.83))),0.)); k = mix(k, c*1.12, em); k = mix(k, uTint.rgb, uTint.a);
  o = vec4(pow(clamp(k,0.,1.),vec3(kind==3?1.25:.7)), dep);   // тёмная ткань тоже должна дать знак, а на лице важнее контраст глаз
}`;
const VS_MESHSHADOW = HEAD + BONES + 'uniform mat4 uVP; void main(){ gl_Position = uVP*bones()*vec4(cloth(),1.); }';
// Осколки и линии разреза поверх готового кадра
const VS_OVER = HEAD + 'layout(location=0) in vec4 aPU; layout(location=1) in vec4 aC; out vec2 vU; out vec4 vC; void main(){ vU=aPU.zw; vC=aC; gl_Position=vec4(aPU.xy,0.,1.); }';
const FS_OVER = HEAD + 'uniform sampler2D uSnap; in vec2 vU; in vec4 vC; out vec4 o; void main(){ o = vec4(mix(vC.rgb, texture(uSnap,vU).rgb*vC.rgb, vC.a), 0.); }';
const VS_SHADOW = HEAD + 'layout(location=0) in vec3 aPos; layout(location=2) in mat4 iM; uniform mat4 uVP; void main(){ gl_Position = uVP*iM*vec4(aPos,1.); }';
const FS_SHADOW = HEAD + 'void main(){}';
const VS_TRI = HEAD + 'layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; uniform mat4 uVP; out vec4 vC; out float vD; void main(){ gl_Position=uVP*vec4(aPos,1.); vC=aCol; vD=gl_Position.w; }';
const FS_TRI = HEAD + 'in vec4 vC; in float vD; out vec4 o; void main(){ o=vec4(vC.rgb*vC.a,0.); }';
const VS_FULL = HEAD + 'void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }';
// Ячейка делится на 2×3 части; берём символ, чьи части по яркости ближе всего к картинке
const FS_PICK = HEAD + `
uniform sampler2D uScene; uniform sampler2D uShape; uniform sampler2D uPrev; uniform float uHold; uniform ivec2 uCells; uniform int uN; uniform int uRamp[10]; uniform vec2 uEdge; uniform vec4 uFlash; out vec4 o;
void main(){
  vec2 c = floor(gl_FragCoord.xy); float l[6]; float d[6]; vec3 col[6]; float near = 9., top = 0., low = 9.; vec3 sum = vec3(0.); float ws = 0.;
  for (int i=0;i<6;i++){ vec2 q = (vec2(float(i%2),float(i/2))+.5)/vec2(2.,3.);
    vec4 s = textureLod(uScene,(c+q)/vec2(uCells),0.); vec2 v = (c+q)/vec2(uCells)-.5; s.rgb = mix(s.rgb, uFlash.rgb, min(1.,uFlash.a*(.35+dot(v,v)*1.6))); col[i]=s.rgb; d[i]=s.a; near=min(near,s.a); }
  for (int i=0;i<4;i++) near = min(near, textureLod(uScene,(c+.5+vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*.8)/vec2(uCells),0.).a);   // контур толщиной в знак вокруг всего, что ближе
  for (int i=0;i<6;i++){ float dark = smoothstep(uEdge.x,uEdge.y,d[i]-near);   // контур: дальнее у края ближнего темнеет
    vec3 k = col[i]*(1.-.7*dark); l[i]=mix(dot(k,vec3(.3,.55,.15)),max(k.r,max(k.g,k.b)),.45); top=max(top,l[i]); low=min(low,l[i]); float w=l[i]*l[i]+.001; sum+=k*w; ws+=w; }
  vec3 avg = sum/ws; avg = max(vec3(0.), mix(vec3(dot(avg,vec3(.3,.55,.15))), avg, 1.35)); float dens = pow(clamp(top*1.15,0.,1.),.8);
  vec3 a = vec3(0.), b = vec3(0.);
  for (int i=0;i<6;i++){ float v = pow(l[i]/max(top,.001),2.)*dens; if(i<3) a[i]=v; else b[i-3]=v; }
  // символ меняется, только когда новый подходит заметно лучше: иначе при движении камеры экран рябит
  vec4 was = texelFetch(uPrev, ivec2(c), 0); int old = int(was.a*255.+.5), step0 = -1; for (int k=0;k<10;k++) if (uRamp[k] == old) step0 = k;
  float best = 1e9, mine = 1e9, even = 1.; int id = 0;
  for (int g=0;g<uN;g++){ vec3 x = texelFetch(uShape,ivec2(0,g),0).rgb-a, y = texelFetch(uShape,ivec2(1,g),0).rgb-b;
    float e = dot(x,x)+dot(y,y); if (e<best){best=e;id=g;} if (g==old) mine=e; }
  if (low > top*(step0 > 0 ? mix(.72,.58,uHold) : mix(.72,.8,uHold))) { float r = clamp(pow(top,1.2)*.98,0.,.99)*10.; id = uRamp[int(r)]; float lv = floor(r); if (step0 > 0 && abs(r-float(step0)-.5) < .5+.45*uHold) { id = old; lv = float(step0); }
    even = clamp(mix(1., (r+.4)/(lv+.9), .85), .6, 1.5); }   // ступени шкалы отличаются плотностью: цвет сглаживает переход, и клетка не мигает
  else if (old > 0 && mine < best + .16*uHold) id = old;
  float m = max(avg.r,max(avg.g,avg.b));
  if (top < (old > 0 ? .085 : .1)) id = 0;
  vec3 ink = avg/max(m,.02)*mix(.2,1.,pow(clamp(m,0.,1.),.75))*even; if (id == old) ink = mix(ink, was.rgb, .5*uHold*(1.-smoothstep(.05,.25,length(ink-was.rgb))));   // тусклое остаётся тусклым
  o = vec4(ink, float(id)/255.);
}`;
// Воздух между знаками: лёгкая подкраска тем, что под ними, и свечение вокруг огней
const FS_AIR = HEAD + `
uniform sampler2D uScene; uniform vec2 uCells; uniform int uFlareN; uniform vec4 uFlare[24]; uniform vec3 uFlareC[24]; uniform float uWide; out vec4 o;
void main(){
  vec2 u = gl_FragCoord.xy/uCells, px = vec2(1.7,1.)/uCells; vec3 base = vec3(0.), glow = vec3(0.);
  for (int i=0;i<4;i++) base += textureLod(uScene, u+px*(vec2(float(i&1),float(i>>1))-.5)*1.2, 3.).rgb*.25;
  for (int i=0;i<uFlareN;i++) { vec2 d = (u*2.-1.-uFlare[i].xy)*vec2(uWide,1.)/uFlare[i].z; float q = dot(d,d); glow += uFlareC[i]*(exp(-q*4.)*.45 + exp(-q*1.1)*.25); }
  o = vec4(base*.32 + glow*(.75+.5*min(1.,dot(base,vec3(1.)))), 1.);
}`;
const FS_OUT = HEAD + `
uniform sampler2D uAir; uniform sampler2D uGrid, uAtlas, uUA, uUB, uUI; uniform ivec2 uCell, uUCell, uUGrid; uniform vec2 uSize; uniform float uBright; out vec4 o;
// Белое на чёрном режет глаз: самое светлое приглушаем и уводим в кремовый
vec3 soft(vec3 c, float k){ c *= k; float m = max(c.r,max(c.g,c.b)), w = min(c.r,min(c.g,c.b)); if (m > .62) c *= (.62+(m-.62)*.6)/m; return c*mix(vec3(1.), vec3(1.,.955,.87), smoothstep(.35,.8,w)); }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), c = p/uCell; vec4 g = texelFetch(uGrid,c,0); int id = int(g.a*255.+.5);
  ivec2 q = p - c*uCell; q.y = uCell.y-1-q.y;
  float a = texelFetch(uAtlas, ivec2(id%16,id/16)*uCell+q, 0).a;
  vec2 v = gl_FragCoord.xy/uSize-.5; vec3 air = texture(uAir, gl_FragCoord.xy/vec2(uCell*textureSize(uGrid,0))).rgb*uBright; vec3 col = mix(vec3(.03,.034,.05)*min(1.,uBright+.1) + air, soft(g.rgb*(1.-dot(v,v)*.5), uBright) + air*.5, a);
  ivec2 t = ivec2(p.x, int(uSize.y)-1-p.y), u = t/uUCell;
  if (u.x<uUGrid.x && u.y<uUGrid.y) { vec4 A = texelFetch(uUA,u,0); vec4 B = texelFetch(uUB,u,0);
    int k = int(A.r*255.+.5)+int(A.g*255.+.5)*256; ivec2 r = t-u*uUCell;
    float f = texelFetch(uUI, ivec2(k%16,k/16)*uUCell+r, 0).a;
    col = mix(col, vec3(.03,.034,.052), A.b); col = mix(col, soft(B.rgb, max(.65,uBright)), f); }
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
  constructor(cap) { this.cap = cap; this.data = {}; this.n = {}; this.near = null; for (const s of SHAPES) { this.data[s] = new Float32Array(cap * FLOATS); this.n[s] = 0; } }
  clear() { for (const s of SHAPES) this.n[s] = 0; this.near = null; }
  /** Всё, что положено до этой отметки, отбрасывает тень; остальное — нет. */
  mark() { this.near = { ...this.n }; }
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
  const P = { scene: program(VS_SCENE, FS_SCENE), shadow: program(VS_SHADOW, FS_SHADOW), tri: program(VS_TRI, FS_TRI), toon: program(VS_TOON, FS_TOON), mshadow: program(VS_MESHSHADOW, FS_SHADOW), over: program(VS_OVER, FS_OVER), pick: program(VS_FULL, FS_PICK), air: program(VS_FULL, FS_AIR), out: program(VS_FULL, FS_OUT) };

  const texture = (filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const T = { scene: texture(gl.LINEAR), air: texture(gl.LINEAR), grid: texture(gl.NEAREST), grid2: texture(gl.NEAREST), atlas: texture(gl.NEAREST), shape: texture(gl.NEAREST), ui: texture(gl.NEAREST), ua: texture(gl.NEAREST), ub: texture(gl.NEAREST), shadow: texture(gl.LINEAR), noise: texture(gl.LINEAR), snap: texture(gl.LINEAR), land: texture(gl.LINEAR), trace: texture(gl.LINEAR) };
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  /** Карта земли места: n × n точек по четыре слоя. */
  const setLand = (map, n) => { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, T.land); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, map); };
  /** Следы на снегу: карта n × n по байту на точку. box — [x, y, ширина, высота] того, что изменилось. */
  let traced = 0;
  const setTrace = (map, n, box) => {
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, T.trace); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (traced !== n) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, map); traced = n; }
    else { const [x, y, w, h] = box; gl.pixelStorei(gl.UNPACK_ROW_LENGTH, n); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RED, gl.UNSIGNED_BYTE, map); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  };
  { const d = new Uint8Array(65536); let v = 9; for (let i = 0; i < d.length; i++) { v = (Math.imul(v, 1664525) + 1013904223) >>> 0; d[i] = v >>> 24; } gl.bindTexture(gl.TEXTURE_2D, T.noise); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, d); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT); }
  gl.bindTexture(gl.TEXTURE_2D, T.shadow);
  let shade = SHADOW, every = 1, lamps = 8, age = 0, cast = null;   // сторона карты теней, раз во сколько кадров её рисуют, сколько огней считать; cast — откуда светило, когда рисовали в последний раз
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shade, shade, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const F = { scene: gl.createFramebuffer(), grid: gl.createFramebuffer(), grid2: gl.createFramebuffer(), air: gl.createFramebuffer(), shadow: gl.createFramebuffer() }, depth = gl.createRenderbuffer();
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
      /** round — куда записать, круглая ли форма: у круглых и у прямых вещей разная фактура. */
      draw(round, n = batch.n) { for (const s of SHAPES) if (n[s]) { if (round) gl.uniform1f(round, s === 'sph' || s === 'cone' ? 1 : 0); gl.bindVertexArray(g[s].vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, geo[s].n, n[s]); } },
    };
  };
  const still = makeSet(3600, gl.STATIC_DRAW), live = makeSet(2600, gl.DYNAMIC_DRAW);
  const trailVao = gl.createVertexArray(), trailBuf = gl.createBuffer(), emptyVao = gl.createVertexArray();
  gl.bindVertexArray(trailVao); gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.bindVertexArray(null);

  const overVao = gl.createVertexArray(), overBuf = gl.createBuffer();
  gl.bindVertexArray(overVao); gl.bindBuffer(gl.ARRAY_BUFFER, overBuf);
  for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }
  gl.bindVertexArray(null);

  /** Сетка из sculpt.js на видеокарте. */
  function mesh({ v, i }) {
    const vao = gl.createVertexArray(), b = gl.createBuffer(), x = gl.createBuffer(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    [[3, 0], [3, 12], [4, 24], [4, 40]].forEach(([n, o], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, 56, o); });
    gl.bindVertexArray(null); return { vao, n: i.length };
  }
  function faceTexture(cv) {
    const t = texture(gl.LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
  }
  function clothTexture({ v, w, h }) {
    const t = texture(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, v); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 2);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t;
  }
  let turn = 0, hold = 0;   // какая из двух сеток символов новая и есть ли что помнить
  const figs = [];   // что рисовать сетками в этом кадре: { mesh, m, sway, face, frame, rim, key, tint, line, shadow }

  const size = { sw: 0, sh: 0, w: 0, h: 0, cw: 8, ch: 14, cols: 0, rows: 0, uw: 10, uh: 18, uc: 0, ur: 0, dpr: 1 };
  let ua, ub;

  function drawAtlas(chars, cw, ch, tex, fill) {
    const c = document.createElement('canvas'); c.width = cw * COLS; c.height = ch * Math.ceil(chars.length / COLS);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = `bold 100px ${FONT}`;
    const px = Math.min(ch * fill, cw / (x.measureText('M').width / 100) * 1.04);
    x.font = `bold ${px}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    // прописная буква стоит ровно посередине ячейки, каким бы ни был шрифт телефона: «middle» у разных шрифтов разный
    const m = x.measureText('Н'), tall = m.actualBoundingBoxAscent || px * 0.7, base = Math.round((ch + tall) / 2);
    [...chars].forEach((s, i) => {
      const X = (i % COLS) * cw, Y = Math.floor(i / COLS) * ch;
      x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip();
      if (SIGNS[s]) {
        const k = Math.min(cw * 0.4, tall * 0.46); x.translate(X + cw / 2, Y + base - tall / 2); x.strokeStyle = '#fff'; x.lineWidth = Math.max(1, px * 0.11); x.lineJoin = x.lineCap = 'round'; x.beginPath();
        for (const l of SIGNS[s]) for (let j = 0; j < l.length; j += 2) x[j ? 'lineTo' : 'moveTo'](l[j] * k, l[j + 1] * k); x.stroke();
      } else x.fillText(s, X + cw / 2, Y + base);
      x.restore();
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

  /** Облегчить картинку на слабом устройстве: тени грубее и не каждый кадр, меньше огней. */
  function quality(o) {
    every = o.every; lamps = o.lights; cast = null; if (o.shadow === shade) return; shade = o.shadow;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.shadow); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, shade, shade, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  }
  /** Размер символов: step — во сколько раз они крупнее средних, close — крупный план (символы мельче), soft — доля чёткости на слабом устройстве. */
  function resize(step = 1, close = false, soft = 1) {
    const dpr = Math.min(window.devicePixelRatio || 1, step < 0.6 && soft === 1 ? 3 : 2);   // очень мелкие на телефоне — во все точки экрана, иначе они размыты и рябят; слабому устройству это не по силам
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const s = size; s.w = w; s.h = h; s.dpr = dpr;
    // средние — 116 строк на экран, но на маленьком экране не мельче читаемых: иначе вместо ASCII получится рябь. Остальные размеры — от средних, поэтому различаются всегда
    const least = 8 * (dpr > 2 ? dpr * 0.75 : dpr > 1.5 ? 1.5 : 1), usual = Math.max(least, Math.min(h, w * 0.75) / 116) * step;
    s.ch = Math.round((close ? Math.max(least * Math.min(step, 1), usual / 1.2) : usual) / soft); s.cw = Math.max(4, Math.round(s.ch * 0.58));
    s.cols = Math.ceil(w / s.cw); s.rows = Math.ceil(h / s.ch);
    const k = s.ch < 12 ? 1 : 2; s.sw = s.cols * 2 * k; s.sh = s.rows * 3 * k;   // точек картинки на знак: мелким хватает 2×3, на вид разницы нет, а видеокарте вчетверо легче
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
    target(T.grid, s.cols, s.rows, F.grid); target(T.grid2, s.cols, s.rows, F.grid2); hold = 0; target(T.air, s.cols, s.rows, F.air); target(T.scene, s.sw, s.sh, F.scene);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, s.sw, s.sh);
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

  /** Огни кадра на экране: где, какого размера и цвета. Те, что за спиной камеры, не считаются. */
  function flares(u, { vp: V, flares: list = [] }) {
    const at = new Float32Array(96), col = new Float32Array(72); let n = 0;
    for (const [x, y, z, r, c, k] of list) { const w = V[3] * x + V[7] * y + V[11] * z + V[15]; if (w < 0.5 || n > 23) continue; at.set([(V[0] * x + V[4] * y + V[8] * z + V[12]) / w, (V[1] * x + V[5] * y + V[9] * z + V[13]) / w, r * Math.hypot(V[1], V[5], V[9]) / w, 0], n * 4); col.set([c[0] * k, c[1] * k, c[2] * k], n * 3); n++; }
    gl.uniform1i(u.uFlareN, n); gl.uniform4fv(u.uFlare, at); gl.uniform3fv(u.uFlareC, col); gl.uniform1f(u.uWide, size.w / size.h);
  }
  /** frame: { vp, target, holes (до четырёх: место на экране и даль), aspect, lights, trail (Float32Array), trailN, flash, time } */
  function render(frame) {
    const s = size, t = frame.focus || frame.target, ty = frame.focus ? t[1] : 0;
    live.upload();
    const redo = !cast || !!frame.focus !== cast.focus || ++age >= every;   // тени из прошлого кадра годятся вместе с тем светом, при котором их рисовали
    if (redo) { age = 0; cast = { focus: !!frame.focus }; cast.sun = mat4Mul(ortho(frame.focus ? 2.3 : 15, 1, 70), lookAt([t[0] + sunDir[0] * 35, ty + sunDir[1] * 35, t[2] + sunDir[2] * 35], [t[0], ty, t[2]], [0, 1, 0])); }
    const sun = cast.sun;
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);

    if (redo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, F.shadow); gl.viewport(0, 0, shade, shade); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(P.shadow.p); gl.uniformMatrix4fv(P.shadow.u.uVP, false, sun); still.draw(null, still.batch.near || undefined); live.draw();
    }
    const NONE = [-99, -98, 98, 99], REST = new Float32Array(12);
    const rig = (q, f) => {
      gl.uniformMatrix4fv(q.uM, false, f.m); gl.uniformMatrix4fv(q.uMA, false, f.a || f.m); gl.uniformMatrix4fv(q.uMB, false, f.b || f.m); gl.uniform4fv(q.uJoin, f.join || NONE); gl.uniform1f(q.uSkin, f.wrist ? 1 : 0);
      gl.uniform3fv(q.uLeg, f.legs || REST); gl.uniform3fv(q.uSway, f.sway || [0, 0, 0]); gl.uniform2fv(q.uFlare, f.flare || [0, 0]);
    };
    if (redo) { gl.useProgram(P.mshadow.p); gl.uniformMatrix4fv(P.mshadow.u.uVP, false, sun); gl.uniform1f(P.mshadow.u.uTime, frame.time); for (const f of figs) if (f.shadow !== false) { rig(P.mshadow.u, f); gl.bindVertexArray(f.mesh.vao); gl.drawElements(gl.TRIANGLES, f.mesh.n, gl.UNSIGNED_INT, 0); } }

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.scene); gl.viewport(0, 0, s.sw, s.sh);
    gl.clearColor(0.01, 0.01, 0.03, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const u = P.scene.u; gl.useProgram(P.scene.p);
    gl.uniformMatrix4fv(u.uVP, false, frame.vp); gl.uniformMatrix4fv(u.uSun, false, sun); gl.uniform3fv(u.uSunDir, sunDir);
    const n = Math.min(lamps, frame.lights.length), lp = new Float32Array(24), lc = new Float32Array(24);
    for (let i = 0; i < n; i++) { lp.set(frame.lights[i].slice(0, 3), i * 3); lc.set(frame.lights[i].slice(3, 6), i * 3); }
    gl.uniform3fv(u.uLP, lp); gl.uniform3fv(u.uLC, lc); gl.uniform1i(u.uLN, n);
    const holes = new Float32Array(12); frame.holes.slice(0, 4).forEach((q, i) => holes.set(q, i * 3)); gl.uniform3fv(u.uHole, holes); gl.uniform3f(u.uRes, s.sw, s.sh, frame.aspect);
    gl.uniform3fv(u.uEye, frame.eye); bind(0, T.shadow, u.uShadow);
    const near = frame.close ? [Math.max(0.1, frame.close - 1.2), 2.4] : [4, 46];   // close — расстояние до героини вблизи: тоньше контуры
    gl.uniform2f(u.uDepth, ...near); gl.uniform4fv(u.uWorld, frame.world || [0, 0, 0, 0]);
    const st = frame.stones || []; gl.uniform1i(u.uTheme, frame.theme || 0); bind(7, T.land, u.uLand); bind(8, T.noise, u.uNoise); bind(9, T.trace, u.uTrace); gl.uniform1f(u.uSnow, frame.land?.cover || 0); gl.uniform1f(u.uTime, frame.time); gl.uniform3fv(u.uBurst, frame.burst || [0, 0, 0]); gl.uniform1f(u.uRush, frame.rush || 0); gl.uniform3fv(u.uDawn, frame.dawn || [0, 0, 0]); gl.uniform4fv(u.uFog, frame.fog || [0, 0, 0, 0]); gl.uniform1f(u.uMorn, frame.morn || 0); if (frame.land) { gl.uniform1f(u.uSpan, frame.land.span); gl.uniform3fv(u.uGrass, frame.land.grass); gl.uniform3fv(u.uBloom, frame.land.bloom); gl.uniform3fv(u.uTrail, frame.land.trail); } gl.uniform1i(u.uStoneN, Math.min(14, st.length)); if (st.length) gl.uniform3fv(u.uStones, st.slice(0, 14).flat());
    gl.uniform2fv(u.uCalm, frame.calm || (frame.land ? [1, 1.05] : [0.6, 0.55])); gl.uniform1f(u.uBoost, 0); still.draw(u.uRound); gl.uniform1f(u.uBoost, 1); live.draw(u.uRound);

    if (figs.length) {
      const q = P.toon.u; gl.useProgram(P.toon.p); gl.uniformMatrix4fv(q.uVP, false, frame.vp); gl.uniformMatrix4fv(q.uSun, false, sun); gl.uniform3fv(q.uSunDir, sunDir); gl.uniform3fv(q.uEye, frame.eye);
      gl.uniform3fv(q.uLP, lp); gl.uniform3fv(q.uLC, lc); gl.uniform1i(q.uLN, n); gl.uniform2f(q.uDepth, ...near); gl.uniform1f(q.uTime, frame.time); bind(0, T.shadow, q.uShadow);
      gl.uniform1i(q.uFace, 1); gl.uniform1i(q.uCloth, 6); gl.uniform3fv(q.uBias, frame.focus ? [0.006, 0.00016, 1.3 / shade] : [0.04, 0.002, 1 / shade]);
      for (const line of [0, 1]) for (const f of figs) {
        if (line && !f.line) continue;
        gl.uniform1f(q.uLine, line ? f.line : 0); rig(q, f); gl.uniform4fv(q.uRim, f.rim || [0.6, 0.7, 1, 0.35]); gl.uniform1f(q.uKey, f.key ?? 1); gl.uniform4fv(q.uTint, f.tint || [0, 0, 0, 0]); gl.uniform3fv(q.uBurst, frame.burst || [0, 0, 0]);
        if (f.cloth) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, f.cloth); }
        if (f.face) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, f.face); gl.uniform1f(q.uFrame, f.frame || 0); }
        gl.bindVertexArray(f.mesh.vao); gl.drawElements(gl.TRIANGLES, f.mesh.n, gl.UNSIGNED_INT, 0);
      }
    }

    if (frame.trailN) {   // след клинка светится поверх сцены
      gl.useProgram(P.tri.p); gl.uniformMatrix4fv(P.tri.u.uVP, false, frame.vp);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.bindVertexArray(trailVao); gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf); gl.bufferData(gl.ARRAY_BUFFER, frame.trail, gl.DYNAMIC_DRAW, 0, frame.trailN * 7);
      gl.drawArrays(gl.TRIANGLES, 0, frame.trailN); gl.disable(gl.BLEND); gl.depthMask(true);
    }

    gl.disable(gl.DEPTH_TEST);
    // осколки и разрезы ульты: снимок сцены рвётся на куски ещё до подбора символов
    if (frame.snap) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.snap); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 0, 0, s.sw, s.sh, 0); }
    if (frame.over) {   // { shards, lines } — Float32Array вершин [x, y, u, v, r, g, b, a]
      gl.useProgram(P.over.p); gl.bindVertexArray(overVao); bind(0, T.snap, P.over.u.uSnap); gl.bindBuffer(gl.ARRAY_BUFFER, overBuf);
      for (const [d, add] of [[frame.over.shards, false], [frame.over.lines, true]]) if (d.length) { if (add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, d.length / 8); }
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(emptyVao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, F.air); gl.viewport(0, 0, s.cols, s.rows); gl.useProgram(P.air.p); bind(0, T.scene, P.air.u.uScene); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D); gl.uniform2f(P.air.u.uCells, s.cols, s.rows); flares(P.air.u, frame); gl.drawArrays(gl.TRIANGLES, 0, 3);
    turn = 1 - turn; const [now, was] = turn ? ['grid2', 'grid'] : ['grid', 'grid2'];
    gl.bindFramebuffer(gl.FRAMEBUFFER, F[now]); gl.viewport(0, 0, s.cols, s.rows); gl.useProgram(P.pick.p); bind(2, T[was], P.pick.u.uPrev); gl.uniform1f(P.pick.u.uHold, hold); hold = 1;
    bind(0, T.scene, P.pick.u.uScene); bind(1, T.shape, P.pick.u.uShape);
    gl.uniform2i(P.pick.u.uCells, s.cols, s.rows); gl.uniform1i(P.pick.u.uN, SCENE_CHARS.length); gl.uniform1iv(P.pick.u.uRamp, RAMP); gl.uniform2f(P.pick.u.uEdge, ...(frame.close ? [0.03, 0.08] : [0.012, 0.03])); gl.uniform4fv(P.pick.u.uFlash, frame.flash); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, s.w, s.h); const o = P.out.u; gl.useProgram(P.out.p);
    bind(0, T[now], o.uGrid); bind(5, T.air, o.uAir); gl.uniform1f(o.uBright, frame.bright ?? 1); bind(1, T.atlas, o.uAtlas); bind(4, T.ui, o.uUI);
    bind(2, T.ua, o.uUA); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.uc, s.ur, gl.RGBA, gl.UNSIGNED_BYTE, ua);
    bind(3, T.ub, o.uUB); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, s.uc, s.ur, gl.RGBA, gl.UNSIGNED_BYTE, ub);
    gl.uniform2i(o.uCell, s.cw, s.ch); gl.uniform2i(o.uUCell, s.uw, s.uh); gl.uniform2i(o.uUGrid, s.uc, s.ur); gl.uniform2f(o.uSize, s.w, s.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Подобранные символы и цвета последнего кадра — для проверок. */
  const grid = () => { const d = new Uint8Array(size.cols * size.rows * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, turn ? F.grid2 : F.grid); gl.readPixels(0, 0, size.cols, size.rows, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return d; };
  return { gl, size, ui, resize, quality, render, grid, still, live: live.batch, mesh, faceTexture, clothTexture, setLand, setTrace, figs };
}
