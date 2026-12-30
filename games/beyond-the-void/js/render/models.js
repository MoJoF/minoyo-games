// Модели из GLB в кадре планеты: подготовка геометрии (чистые функции) и рендер на WebGL2.
// Правил игры здесь нет. Все числа для шейдера относительно камеры.
import { cross, dot, unit } from '../core/vector.js';
import { projection } from './camera.js';
import { MODEL_VS, modelFs, SHADOW_FS, SHADOW_GLSL, SHADOW_VS, SUN_POWER } from './model-shaders.js';

export { SHADOW_GLSL };

/** Чисел на вершину: место 3, нормаль 3, uv 2, цвет 4. */
export const STRIDE = 12;
/** Радиус модели на экране в точках, ниже которого берётся следующий уровень. */
const COARSER = [190, 50];
const MARGIN = 0.15;      // запас против мигания: порог отличается на ±15%
const CASTERS = 4;        // столько кораблей получают тень, каждый в своей четверти карты
const TINY = 0.7;         // меньше этого радиуса в точках не рисуем
const PLAIN = { name: '', color: [1, 1, 1, 1], metal: 0, rough: 0.7, glow: [0, 0, 0], image: -1, twoSided: false };
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// ---------------------------------------------------------------- чистые функции

/**
 * Произведение матриц 4×4 по столбцам: a · b.
 *
 * @param {Float32Array} out - Куда писать; не должен совпадать с a и b.
 * @param {Float32Array} a - Левая матрица.
 * @param {Float32Array} b - Правая матрица.
 * @param {number} [at] - Смещение в out.
 * @param {number} [aAt] - Смещение в a.
 * @returns {Float32Array} out.
 */
export function multiply(out, a, b, at = 0, aAt = 0) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[at + c * 4 + r] = a[aAt + r] * b[c * 4] + a[aAt + 4 + r] * b[c * 4 + 1] + a[aAt + 8 + r] * b[c * 4 + 2] + a[aAt + 12 + r] * b[c * 4 + 3];
  return out;
}

/**
 * Поворот вокруг оси на угол, по правилу правой руки.
 *
 * @param {Float32Array} out - Матрица 4×4.
 * @param {number[]} axis - Единичная ось [x, y, z].
 * @param {number} angle - Угол в радианах.
 * @returns {Float32Array} out.
 */
export function rotation(out, axis, angle) {
  const x = axis[0], y = axis[1], z = axis[2], c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  out[0] = t * x * x + c; out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
  out[4] = t * x * y - s * z; out[5] = t * y * y + c; out[6] = t * y * z + s * x; out[7] = 0;
  out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c; out[11] = 0;
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1; return out;
}

/**
 * Матрица объекта из поворота и смещения.
 *
 * @param {Float32Array} out - Куда писать, 16 чисел начиная с at.
 * @param {number[]|{x: number[], y: number[], z: number[]}|undefined} turn - 9 чисел по столбцам или базис: куда смотрят оси X, Y, Z модели. Без него поворота нет.
 * @param {number} x - Смещение от камеры, метры.
 * @param {number} y - То же.
 * @param {number} z - То же.
 * @param {number} [at] - Смещение в out.
 * @returns {Float32Array} out.
 */
export function placement(out, turn, x, y, z, at = 0) {
  for (let c = 0; c < 3; c++) {
    const axis = turn && !turn.length ? (c === 0 ? turn.x : c === 1 ? turn.y : turn.z) : null;
    for (let r = 0; r < 3; r++) out[at + c * 4 + r] = axis ? axis[r] : turn ? turn[c * 3 + r] : +(c === r);
    out[at + c * 4 + 3] = 0;
  }
  out[at + 12] = x; out[at + 13] = y; out[at + 14] = z; out[at + 15] = 1; return out;
}

/** Переносит вершины части в свою группу: места матрицей, нормали кофакторами; зеркальный узел переворачивает обход. */
function bake(group, mesh, m, color) {
  const cof = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8],
    m[9] * m[2] - m[10] * m[1], m[10] * m[0] - m[8] * m[2], m[8] * m[1] - m[9] * m[0],
    m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]];
  const flip = m[0] * cof[0] + m[1] * cof[1] + m[2] * cof[2] < 0 ? -1 : 1, { positions: p, normals: n, uvs, colors } = mesh, count = p.length / 3, first = group.count;
  const data = new Float32Array(count * STRIDE);
  for (let i = 0; i < count; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2], at = i * STRIDE;
    for (let r = 0; r < 3; r++) data[at + r] = m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r];
    const nx = cof[0] * a + cof[3] * b + cof[6] * c, ny = cof[1] * a + cof[4] * b + cof[7] * c, nz = cof[2] * a + cof[5] * b + cof[8] * c, long = flip / (Math.hypot(nx, ny, nz) || 1);
    data[at + 3] = nx * long; data[at + 4] = ny * long; data[at + 5] = nz * long;
    if (uvs) { data[at + 6] = uvs[i * 2]; data[at + 7] = uvs[i * 2 + 1]; }
    for (let k = 0; k < 4; k++) data[at + 8 + k] = colors ? colors[i * 4 + k] : color;
  }
  const indices = new Uint32Array(mesh.indices.length);
  for (let i = 0; i < indices.length; i += 3) { indices[i] = mesh.indices[i] + first; indices[i + 1] = mesh.indices[i + (flip < 0 ? 2 : 1)] + first; indices[i + 2] = mesh.indices[i + (flip < 0 ? 1 : 2)] + first; }
  group.chunks.push({ data, indices }); group.count += count;
}

/** Склеивает куски группы в два массива. */
function join({ joint, material, chunks, count }) {
  const vertices = new Float32Array(count * STRIDE), indices = new Uint32Array(chunks.reduce((s, c) => s + c.indices.length, 0));
  let at = 0, to = 0; for (const c of chunks) { vertices.set(c.data, at); at += c.data.length; indices.set(c.indices, to); to += c.indices.length; }
  return { joint, material, vertices, indices };
}

/**
 * Готовит разобранный файл к отрисовке: узлы одного уровня с одним материалом склеены, подвижные отдельно.
 *
 * @param {object} parsed - Результат parseGlb.
 * @param {Object<string, number[]>} [axes] - Подвижные узлы: имя без _LOD → ось поворота в осях самого узла. Дети подвижного узла движутся с ним.
 * @returns {{levels: {joint: number, material: number, vertices: Float32Array, indices: Uint32Array}[][],
 *   joints: {name: string, parent: number, base: Float32Array, axis: number[]}[],
 *   spots: {name: string, matrix: Float32Array, at: number[]}[], center: number[], radius: number}}
 *   Три уровня (одинаковые делят один массив), подвижные группы (родитель раньше ребёнка), пустые узлы-метки
 *   в осях модели и шар вокруг неё в позе покоя.
 */
export function buildModel(parsed, axes = {}) {
  const joints = [], rest = [], owner = [], local = [], world = [], spots = [], variants = new Map(), known = new Map();
  parsed.nodes.forEach((node, i) => {
    const p = node.parent, above = p < 0 ? IDENTITY : local[p];
    if (Object.hasOwn(axes, node.name)) {
      let j = known.get(node.name);
      if (j === undefined) {
        const parent = p < 0 ? -1 : owner[p], base = multiply(new Float32Array(16), above, node.matrix);
        j = joints.push({ name: node.name, parent, base, axis: unit(axes[node.name]) }) - 1; known.set(node.name, j);
        rest.push(parent < 0 ? base : multiply(new Float32Array(16), rest[parent], base));
      }
      owner.push(j); local.push(IDENTITY);
    } else { owner.push(p < 0 ? -1 : owner[p]); local.push(multiply(new Float32Array(16), above, node.matrix)); }
    world.push(owner[i] < 0 ? local[i] : multiply(new Float32Array(16), rest[owner[i]], local[i]));
    if (!node.meshes.length) spots.push({ name: node.name, matrix: world[i], at: [world[i][12], world[i][13], world[i][14]] });
    else { const v = variants.get(node.name) ?? []; v[node.level] = i; variants.set(node.name, v); }
  });
  const levels = [], signs = [];
  for (let level = 0; level < 3; level++) {
    const chosen = [...variants.values()].map((v) => { for (let l = level; l >= 0; l--) if (v[l] !== undefined) return v[l]; return v.find((i) => i !== undefined); });
    const sign = chosen.join(); if (signs.includes(sign)) { levels.push(levels[signs.indexOf(sign)]); signs.push(sign); continue; }
    signs.push(sign); const groups = new Map();
    for (const i of chosen) for (const mesh of parsed.nodes[i].meshes) {
      const key = `${owner[i]}|${mesh.material}`; let g = groups.get(key); if (!g) groups.set(key, g = { joint: owner[i], material: mesh.material, chunks: [], count: 0 });
      bake(g, mesh, local[i], 1);
    }
    levels.push([...groups.values()].map(join));
  }
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  const walk = (visit) => { for (const g of levels[0]) { const m = g.joint < 0 ? IDENTITY : rest[g.joint], v = g.vertices; for (let i = 0; i < v.length; i += STRIDE) visit(m[0] * v[i] + m[4] * v[i + 1] + m[8] * v[i + 2] + m[12], m[1] * v[i] + m[5] * v[i + 1] + m[9] * v[i + 2] + m[13], m[2] * v[i] + m[6] * v[i + 1] + m[10] * v[i + 2] + m[14]); } };
  walk((x, y, z) => { [x, y, z].forEach((v, k) => { low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); }); });
  const center = low[0] > high[0] ? [0, 0, 0] : low.map((v, k) => (v + high[k]) / 2); let radius = 0;
  walk((x, y, z) => { radius = Math.max(radius, Math.hypot(x - center[0], y - center[1], z - center[2])); });
  return { levels, joints, spots, center, radius };
}

/** Радиус шара на экране в точках. distance — до середины шара, ty — тангенс половины угла обзора по высоте, height — высота вида в точках. */
export const screenRadius = (radius, distance, ty, height) => (radius / (Math.max(distance, radius) * ty)) * height / 2;

/**
 * Уровень подробности по размеру на экране с запасом против мигания.
 *
 * @param {number} pixels - Радиус модели на экране.
 * @param {number} previous - Уровень прошлого кадра или -1.
 * @returns {number} 0, 1 или 2. Уровень меняется, только если порог перейдён на 15%.
 */
export function pickLevel(pixels, previous) {
  const fresh = pixels >= COARSER[0] ? 0 : pixels >= COARSER[1] ? 1 : 2;
  if (previous < 0 || fresh === previous) return fresh;
  if (fresh > previous) return pixels < COARSER[previous] * (1 - MARGIN) ? fresh : previous;
  return pixels > COARSER[previous - 1] * (1 + MARGIN) ? fresh : previous;
}

/**
 * Матрицы карты теней для шара: вид от Солнца и переход из мест относительно камеры в координаты карты.
 *
 * @param {Float32Array} view - 16 чисел: матрица для отрисовки в карту.
 * @param {Float32Array} sample - Куда писать матрицу выборки (16 чисел начиная с at): даёт (u, v, глубина), глубина 0 ближе к Солнцу.
 * @param {number[]} c - Середина шара относительно камеры.
 * @param {number} radius - Радиус шара.
 * @param {number[]} sun - Единичное направление на Солнце.
 * @param {number[]} tile - Место в карте [u, v, доля стороны].
 * @param {boolean} reversed - Включён ли диапазон глубины 0..1 (EXT_clip_control).
 * @param {number} bias - Сдвиг глубины против ряби, в долях диаметра.
 * @param {number} [at] - Смещение в sample.
 */
export function shadowFit(view, sample, c, radius, sun, [ou, ov, k], reversed, bias, at = 0) {
  const x = unit(cross(Math.abs(sun[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], sun)), y = cross(sun, x), r = radius * 1.04, deep = reversed ? 1 : 2;
  for (let i = 0; i < 3; i++) {
    view[i * 4] = x[i] / r; view[i * 4 + 1] = y[i] / r; view[i * 4 + 2] = -sun[i] * deep / (2 * r); view[i * 4 + 3] = 0;
    sample[at + i * 4] = x[i] * k / (2 * r); sample[at + i * 4 + 1] = y[i] * k / (2 * r); sample[at + i * 4 + 2] = -sun[i] / (2 * r); sample[at + i * 4 + 3] = 0;
  }
  const cx = dot(x, c) / r, cy = dot(y, c) / r, cz = dot(sun, c) / (2 * r);
  view[12] = -cx; view[13] = -cy; view[14] = (0.5 + cz) * deep - (deep - 1); view[15] = 1;
  sample[at + 12] = (0.5 - cx / 2) * k + ou; sample[at + 13] = (0.5 - cy / 2) * k + ov; sample[at + 14] = 0.5 + cz - bias; sample[at + 15] = 1;
}

/**
 * Свет для моделей у поверхности тела: куда смотрит «верх» и сколько света отдаёт грунт снизу.
 *
 * @param {{low: number[], high: number[]}} look - Цвета грунта тела из BODIES.
 * @param {number} radius - Радиус тела, м.
 * @param {number[]} eye - Камера от центра тела, м.
 * @param {number[]} sun - Единичное направление на Солнце.
 * @param {{sun: number[], up: number[], ground: number[]}} out - Переиспользуемый объект, чтобы не создавать массивы в кадре.
 * @returns {object} out.
 */
export function skyLight(look, radius, eye, sun, out) {
  const far = Math.hypot(eye[0], eye[1], eye[2]), near = Math.min(1, radius / far) ** 2;
  for (let k = 0; k < 3; k++) out.up[k] = eye[k] / far;
  const lit = Math.max(0, dot(out.up, sun)) * SUN_POWER * near;
  for (let k = 0; k < 3; k++) out.ground[k] = (look.low[k] + look.high[k]) / 2 * lit;
  out.sun = sun; return out;
}

// ---------------------------------------------------------------- рендер

/**
 * Создаёт рендер моделей в чужом кадре (буфер, размер и глубину задаёт planet.js).
 *
 * @param {WebGL2RenderingContext} gl - Контекст.
 * @param {{reversed: boolean, shadow?: number, near?: number, far?: number}} options - reversed: включён EXT_clip_control, глубина обратная;
 *   без него глубину пишет шейдер логарифмом. shadow: сторона карты теней, 0 — без теней.
 * @returns {{add: Function, cast: Function, draw: Function, spots: Function, forget: Function, restore: Function, setShadow: Function,
 *   shadows: Function, bindShadow: Function, destroy: Function, stats: object}} Описание каждого метода у самой функции.
 */
export function createModelRenderer(gl, { reversed, shadow = 2048, near = 0.1, far = 1e8 }) {
  const models = new Map(), places = new WeakMap();
  const stats = { calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0 };
  const maps = { texture: null, count: 0, size: shadow, matrices: new Float32Array(16 * CASTERS), rects: new Float32Array(4 * CASTERS) };
  let paint, depthOnly, white, flat, shadowBuffer = null, anisotropy = null, most = 1, castList = null;
  let room = 0, entry = [], worlds, distance, pixels, level, tile, blendOrder;
  const lightView = new Float32Array(16), turned = new Float32Array(16), moved = new Float32Array(16), world = new Float32Array(16), centre = [0, 0, 0];
  const casters = new Int32Array(CASTERS), TILES = [[0, 0, 0.5], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.5, 0.5, 0.5]], WHOLE = [0, 0, 1];

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.deleteShader(s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    return { p, u: locations(p) };
  }
  function locations(p) {
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); } return u;
  }
  function solid(rgba) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t;
  }
  /** Карта теней; при shadow = 0 точка 1×1, чтобы шейдеру с тенью всегда было что читать. */
  function shadowMap() {
    gl.deleteTexture(maps.texture); gl.deleteFramebuffer(shadowBuffer); const side = Math.max(1, Math.min(maps.size, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 1));
    maps.texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, maps.texture); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, side, side);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    shadowBuffer = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, maps.texture, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearDepth(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); maps.count = 0; castList = null;
  }
  function init() {
    paint = program(MODEL_VS, modelFs(!reversed)); depthOnly = program(SHADOW_VS, SHADOW_FS); white = solid([255, 255, 255, 255]); flat = solid([128, 128, 255, 255]);
    anisotropy = gl.getExtension('EXT_texture_filter_anisotropic'); most = anisotropy ? Math.min(8, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
    shadowMap();
  }

  // ---------------------------------------------------------------- загрузка
  function texture(bitmap, srgb, sampler) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, sampler?.wrapS ?? gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, sampler?.wrapT ?? gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, sampler?.min ?? gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampler?.mag ?? gl.LINEAR);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, most); return t;
  }
  async function upload(item) {
    const stamp = ++item.stamp, { parsed, data } = item;
    const bitmaps = await Promise.all(parsed.images.map((i) => createImageBitmap(new Blob([i.bytes], { type: i.type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })));
    // Пока картинки разбирались, модель могли забыть, перезаписать, или пропала видеокарта.
    if (models.get(item.name) !== item || item.stamp !== stamp || gl.isContextLost()) { bitmaps.forEach((b) => b.close()); return; }
    const textures = new Map();
    const use = (ref, srgb, empty) => {
      if (!ref) return empty; const s = ref.sampler, key = `${ref.image}:${srgb}:${s ? `${s.wrapS},${s.wrapT},${s.min},${s.mag}` : ''}`;
      if (!textures.has(key)) textures.set(key, texture(bitmaps[ref.image], srgb, s)); return textures.get(key);
    };
    const materials = [...parsed.materials, PLAIN].map((m) => ({
      color: new Float32Array(m.color), glow: new Float32Array(m.glow), twoSided: m.twoSided, mode: m.blend === 'MASK' ? 1 : m.blend === 'BLEND' ? 2 : 0,
      metal: m.metal, rough: m.rough, bump: m.normalMap ? m.normalMap.scale : 0, cutoff: m.cutoff ?? 0.5,
      base: use(m.image >= 0 ? { image: m.image, sampler: m.sampler } : null, true, white), orm: use(m.ormMap, false, white), normal: use(m.normalMap, false, flat), glowMap: use(m.glowMap, true, white),
    }));
    const made = new Map(), buffers = [], arrays = [];
    const levels = data.levels.map((groups) => {
      if (made.has(groups)) return made.get(groups);
      const list = groups.map((g) => {
        const vao = gl.createVertexArray(), vertices = gl.createBuffer(), indices = gl.createBuffer(); arrays.push(vao); buffers.push(vertices, indices);
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vertices); gl.bufferData(gl.ARRAY_BUFFER, g.vertices, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.indices, gl.STATIC_DRAW);
        [[3, 0], [3, 3], [2, 6], [4, 8]].forEach(([n, at], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, at * 4); }); gl.bindVertexArray(null);
        return { vao, count: g.indices.length, joint: g.joint, material: materials[g.material < 0 ? materials.length - 1 : g.material] };
      });
      const sorted = { solid: list.filter((g) => g.material.mode !== 2), clear: list.filter((g) => g.material.mode === 2) }; made.set(groups, sorted); return sorted;
    });
    bitmaps.forEach((b) => b.close()); item.gpu = { levels, buffers, arrays, textures: [...textures.values()] };
  }
  function release(item) {
    if (!item.gpu) return; item.gpu.arrays.forEach((a) => gl.deleteVertexArray(a)); item.gpu.buffers.forEach((b) => gl.deleteBuffer(b)); item.gpu.textures.forEach((t) => gl.deleteTexture(t)); item.gpu = null;
  }
  function forget(name) { const item = models.get(name); if (!item) return; release(item); models.delete(name); }

  // ---------------------------------------------------------------- кадр
  function grow(count) {
    room = Math.max(8, count * 2); worlds = new Float32Array(room * 16); distance = new Float64Array(room); pixels = new Float64Array(room); level = new Int8Array(room); tile = new Int8Array(room).fill(-1); blendOrder = new Int32Array(room); entry = new Array(room).fill(null);
  }
  /** Место, расстояние, размер на экране и уровень каждого объекта списка. Повторный вызов с теми же числами ничего не меняет. */
  function prepare(camera, list, height) {
    if (list.length > room) { grow(list.length); castList = null; }
    for (let i = 0; i < list.length; i++) {
      const thing = list[i], item = models.get(thing.name); entry[i] = item?.gpu ? item : null; if (!entry[i]) continue;
      const o = thing.offset, at = thing.at, e = camera.eye;
      placement(worlds, thing.turn, o ? o[0] : at[0] - e[0], o ? o[1] : at[1] - e[1], o ? o[2] : at[2] - e[2], i * 16);
      const c = item.data.center, m = i * 16;
      distance[i] = Math.hypot(worlds[m] * c[0] + worlds[m + 4] * c[1] + worlds[m + 8] * c[2] + worlds[m + 12], worlds[m + 1] * c[0] + worlds[m + 5] * c[1] + worlds[m + 9] * c[2] + worlds[m + 13], worlds[m + 2] * c[0] + worlds[m + 6] * c[1] + worlds[m + 10] * c[2] + worlds[m + 14]);
      pixels[i] = screenRadius(item.data.radius, distance[i], camera.ty, height);
      const key = thing.id ?? i, before = item.memory.get(key) ?? -1; level[i] = pickLevel(pixels[i], before); if (level[i] !== before) item.memory.set(key, level[i]);
    }
  }
  /** Середина модели объекта i относительно камеры, в centre. */
  function middle(i) {
    const c = entry[i].data.center, m = i * 16;
    for (let r = 0; r < 3; r++) centre[r] = worlds[m + r] * c[0] + worlds[m + 4 + r] * c[1] + worlds[m + 8 + r] * c[2] + worlds[m + 12 + r];
    return centre;
  }
  /** Матрицы подвижных узлов объекта в его entry.turns. */
  function pose(i, joints) {
    const item = entry[i], all = item.data.joints;
    for (let j = 0; j < all.length; j++) {
      const { name, parent, base, axis } = all[j];
      rotation(turned, axis, joints?.[name] ?? 0); multiply(moved, base, turned);
      multiply(item.turns, parent < 0 ? worlds : item.turns, moved, j * 16, (parent < 0 ? i : parent) * 16);
    }
  }
  function modelMatrix(u, i, joint) {
    const from = joint < 0 ? worlds : entry[i].turns, at = (joint < 0 ? i : joint) * 16;
    for (let k = 0; k < 16; k++) world[k] = from[at + k];
    gl.uniformMatrix4fv(u, false, world);
  }

  /** Рисует карту теней. Вызывать до привязки буфера кадра: оставляет привязанным null. */
  function cast(camera, list, light, height = gl.drawingBufferHeight) {
    stats.shadowCalls = stats.shadowTriangles = 0; maps.count = 0; castList = null; if (gl.isContextLost() || !maps.size) return;
    prepare(camera, list, height); let n = 0;
    for (let i = 0; i < list.length; i++) {
      tile[i] = -1; if (!entry[i] || pixels[i] < 3) continue;
      let at = Math.min(n, CASTERS); while (at > 0 && pixels[casters[at - 1]] < pixels[i]) { if (at < CASTERS) casters[at] = casters[at - 1]; at--; }
      if (at < CASTERS) { casters[at] = i; n = Math.min(CASTERS, n + 1); }
    }
    if (!n) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowBuffer); gl.viewport(0, 0, maps.size, maps.size); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depthOnly.p);
    for (let s = 0; s < n; s++) {
      const i = casters[s], item = entry[i], place = n > 1 ? TILES[s] : WHOLE, side = maps.size * place[2];
      shadowFit(lightView, maps.matrices, middle(i), item.data.radius, light.sun, place, reversed, 0.6 / side, s * 16);
      maps.rects[s * 4] = place[0]; maps.rects[s * 4 + 1] = place[1]; maps.rects[s * 4 + 2] = place[0] + place[2]; maps.rects[s * 4 + 3] = place[1] + place[2]; tile[i] = s;
      gl.viewport(place[0] * maps.size, place[1] * maps.size, side, side); gl.uniformMatrix4fv(depthOnly.u.uLightVP, false, lightView); pose(i, list[i].joints);
      for (const g of item.gpu.levels[level[i]].solid) { modelMatrix(depthOnly.u.uModel, i, g.joint); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0); stats.shadowCalls++; stats.shadowTriangles += g.count / 3; }
    }
    maps.count = n; castList = list; gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.depthFunc(gl.GREATER); gl.clearDepth(0);
  }

  function bind(slot, t) { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, t); }
  function drawGroups(groups, i) {
    const u = paint.u;
    for (const g of groups) {
      const m = g.material; if (m.twoSided) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE);
      modelMatrix(u.uModel, i, g.joint); gl.uniform4fv(u.uColor, m.color); gl.uniform3fv(u.uGlow, m.glow); gl.uniform4f(u.uSurface, m.metal, m.rough, m.bump, m.cutoff); gl.uniform1i(u.uMode, m.mode);
      bind(0, m.base); bind(1, m.orm); bind(2, m.normal); bind(3, m.glowMap);
      gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0); stats.calls++; stats.triangles += g.count / 3;
    }
  }
  function ready(i, list, camera, shaded) {
    const item = entry[i]; pose(i, list[i].joints); gl.uniform1i(paint.u.uTile, shaded ? tile[i] : -1);
    // Сдвиг по нормали — полтора шага карты теней.
    if (shaded && tile[i] >= 0) gl.uniform1f(paint.u.uBias, 3 * item.data.radius / (maps.size * (maps.count > 1 ? 0.5 : 1)));
  }
  /** Рисует модели в уже привязанный буфер с глубиной: сначала непрозрачное, потом стёкла от дальних к ближним. */
  function draw(camera, list, light, height = gl.drawingBufferHeight) {
    stats.calls = stats.triangles = 0; if (gl.isContextLost()) return;
    prepare(camera, list, height); const shaded = castList === list && maps.count > 0, u = paint.u;
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.GREATER); gl.depthMask(true); gl.disable(gl.BLEND); gl.useProgram(paint.p);
    gl.uniformMatrix4fv(u.uVP, false, projection(camera, near, reversed)); gl.uniform3fv(u.uSun, light.sun); gl.uniform3fv(u.uUp, light.up); gl.uniform3fv(u.uGround, light.ground);
    const low = Math.max(0, Math.min(1, (dot(light.up, light.sun) + 0.02) / 0.08));
    gl.uniform1f(u.uLit, light.lit ?? low * low * (3 - 2 * low)); gl.uniform1f(u.uFill, (light.fill ?? 0.025) * SUN_POWER); if (u.uFar) gl.uniform1f(u.uFar, far);
    gl.uniform1i(u.uBase, 0); gl.uniform1i(u.uOrm, 1); gl.uniform1i(u.uNormal, 2); gl.uniform1i(u.uGlowMap, 3); gl.uniform1i(u.uShadow, 4); bind(4, maps.texture);
    gl.uniformMatrix4fv(u.uShadowMat, false, maps.matrices); gl.uniform4fv(u.uShadowRect, maps.rects);
    let clear = 0;
    for (let i = 0; i < list.length; i++) {
      const item = entry[i]; if (!item || pixels[i] < TINY) continue;
      const c = middle(i), r = item.data.radius * 1.15; let out = false;
      for (const p of camera.planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] < -r) { out = true; break; }
      if (out) continue;
      const groups = item.gpu.levels[level[i]];
      ready(i, list, camera, shaded); drawGroups(groups.solid, i);
      if (groups.clear.length) { let at = clear++; while (at > 0 && distance[blendOrder[at - 1]] < distance[i]) { blendOrder[at] = blendOrder[at - 1]; at--; } blendOrder[at] = i; }
    }
    if (clear) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      for (let k = 0; k < clear; k++) { const i = blendOrder[k]; ready(i, list, camera, shaded); drawGroups(entry[i].gpu.levels[level[i]].clear, i); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    gl.enable(gl.CULL_FACE); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
  }

  init();
  return {
    /**
     * Добавляет модель (или заменяет одноимённую). parsed — из parseGlb, options.joints — подвижные узлы и их оси.
     * Промис готовности; до неё модель не рисуется. Отклоняется, если картинка не разобралась.
     */
    add(name, parsed, options = {}) {
      forget(name); const data = buildModel(parsed, options.joints);
      const item = { name, parsed, data, gpu: null, stamp: 0, memory: new Map(), turns: new Float32Array(16 * data.joints.length) };
      models.set(name, item); return upload(item);
    },
    /**
     * Карта теней на этот кадр: cast(camera, list, light, height). list — [{name, offset: [x,y,z] от камеры или at: от центра тела,
     * turn, joints: {имяУзла: радианы}, id}], light — {sun, up, ground, fill, lit}, height — высота вида в точках.
     */
    cast,
    /** Отрисовка: draw(camera, list, light, height). Тот же список, что в cast, иначе без тени. */
    draw,
    /** Пустые узлы-метки модели: [{name, matrix, at}] в осях модели. */
    spots: (name) => models.get(name)?.data.spots ?? [],
    forget,
    /** После возврата контекста: программы, карта теней и все модели собираются заново из сохранённых данных. */
    restore() { for (const item of models.values()) item.gpu = null; maps.texture = shadowBuffer = null; init(); return Promise.all([...models.values()].map(upload)); },
    setShadow(size) { if (size === maps.size) return; maps.size = size; shadowMap(); },
    /** Карта теней прошлого cast: {texture, count, size, matrices, rects}. Объект один и тот же. */
    shadows: () => maps,
    /** Отдаёт тень чужой программе с SHADOW_GLSL: вызывать после useProgram, unit — свободный номер текстуры. */
    bindShadow(target, slot) {
      let u = places.get(target); if (!u) places.set(target, u = locations(target));
      bind(slot, maps.texture); gl.uniform1i(u.uShadow, slot); gl.uniform1i(u.uShadowCount, maps.count); gl.uniformMatrix4fv(u.uShadowMat, false, maps.matrices); gl.uniform4fv(u.uShadowRect, maps.rects); gl.activeTexture(gl.TEXTURE0);
    },
    destroy() {
      for (const name of [...models.keys()]) forget(name);
      gl.deleteTexture(maps.texture); gl.deleteTexture(white); gl.deleteTexture(flat); gl.deleteFramebuffer(shadowBuffer); gl.deleteProgram(paint.p); gl.deleteProgram(depthOnly.p);
    },
    stats,
  };
}
