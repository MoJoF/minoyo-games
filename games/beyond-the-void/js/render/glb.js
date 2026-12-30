// Разбор GLB (glTF 2.0 в одном файле) в простые массивы. Только данные: без WebGL, fetch и DOM.
// Понимает то, что выгружает Blender без сжатия: треугольники, нормали, uv, цвета вершин, материалы и картинки внутри файла.

const KNOWN = ['KHR_materials_emissive_strength'];
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = {
  5120: { bytes: 1, get: 'getInt8' }, 5121: { bytes: 1, get: 'getUint8', max: 255 },
  5122: { bytes: 2, get: 'getInt16' }, 5123: { bytes: 2, get: 'getUint16', max: 65535 },
  5125: { bytes: 4, get: 'getUint32', max: 4294967295 }, 5126: { bytes: 4, get: 'getFloat32' }
};
const FLOAT = 5126, UBYTE = 5121, USHORT = 5123, UINT = 5125;
const NEAREST = 9728, LINEAR = 9729, LINEAR_MIPMAP = 9987, REPEAT = 10497, CLAMP = 33071, MIRROR = 33648;

/** Бросает ошибку разбора с понятным текстом. */
const fail = (text) => { throw new Error(`GLB: ${text}`); };
const whole = (v) => Number.isSafeInteger(v) && v >= 0;

/** Список из описания: отсутствующий считается пустым. */
function list(value, what) {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : fail(`${what}: ожидался список`);
}

/** Элемент списка по ссылке из файла. */
function pick(items, i, what) {
  const item = whole(i) ? list(items, what)[i] : undefined;
  return item !== null && typeof item === 'object' ? item : fail(`${what}: ссылка на несуществующий номер ${i}`);
}

/** Набор из n конечных чисел или значение по умолчанию. */
function numbers(value, n, fallback, what) {
  if (value === undefined) return fallback;
  return Array.isArray(value) && value.length === n && value.every(Number.isFinite) ? value.slice() : fail(`${what}: нужно ${n} чисел`);
}

/** Делит файл на описание (JSON) и двоичный блок. */
function split(buffer) {
  if (!(buffer instanceof ArrayBuffer)) fail('нужен ArrayBuffer');
  const view = new DataView(buffer), size = buffer.byteLength;
  if (size < 4 || view.getUint32(0, true) !== 0x46546c67) fail('это не файл GLB');
  if (size < 20) fail('файл обрезан: нет заголовка');
  if (view.getUint32(4, true) !== 2) fail(`неверная версия ${view.getUint32(4, true)}, нужна 2`);
  if (view.getUint32(8, true) !== size) fail('файл обрезан или повреждён: длина не сходится с заголовком');
  let gltf = null, bin = new Uint8Array(0);
  for (let at = 12, n = 0; at < size; n++) {
    if (at + 8 > size) fail('файл обрезан: неполный заголовок блока');
    const length = view.getUint32(at, true), type = view.getUint32(at + 4, true);
    if (length > size - at - 8) fail('файл обрезан: блок длиннее файла');
    const body = new Uint8Array(buffer, at + 8, length);
    if (n === 0) {
      if (type !== 0x4e4f534a) fail('первый блок должен быть JSON');
      try { gltf = JSON.parse(new TextDecoder().decode(body)); } catch { fail('описание JSON повреждено'); }
    } else if (n === 1 && type === 0x004e4942) bin = body;
    at += 8 + length;
  }
  if (gltf === null || typeof gltf !== 'object') fail('в файле нет описания');
  return { gltf, bin };
}

/** Байты одного bufferView внутри двоичного блока. */
function viewBytes(file, index) {
  const view = pick(file.gltf.bufferViews, index, 'bufferView'), source = pick(file.gltf.buffers, view.buffer, 'buffer');
  if (view.buffer !== 0 || source.uri !== undefined) fail('данные лежат вне файла, нужен один GLB');
  const from = view.byteOffset ?? 0, length = view.byteLength;
  if (!whole(from) || !whole(length) || !whole(source.byteLength) || from + length > Math.min(source.byteLength, file.bin.length)) fail(`bufferView ${index} выходит за пределы буфера`);
  return { bytes: file.bin.subarray(from, from + length), stride: view.byteStride };
}

/** Проверяет accessor и возвращает всё нужное для чтения по элементам. Память под него ещё не выделена. */
function open(file, index, what) {
  const a = pick(file.gltf.accessors, index, `accessor (${what})`);
  if (a.sparse !== undefined) fail(`${what}: разреженные accessors не поддерживаются`);
  if (a.bufferView === undefined) fail(`${what}: у accessor нет данных`);
  const type = TYPES[a.componentType], width = SIZES[a.type];
  if (!type || !width) fail(`${what}: неизвестный тип данных`);
  const { bytes, stride: given } = viewBytes(file, a.bufferView), element = type.bytes * width, stride = given ?? element, start = a.byteOffset ?? 0;
  if (!whole(a.count) || a.count === 0 || !whole(start) || !whole(stride) || stride < element) fail(`${what}: неверные count, byteOffset или byteStride`);
  if (start + stride * (a.count - 1) + element > bytes.length) fail(`${what}: данные выходят за пределы буфера`);
  const view = new DataView(bytes.buffer, bytes.byteOffset + start, bytes.length - start);
  return { count: a.count, width, componentType: a.componentType, normalized: a.normalized === true, type, stride, view };
}

/** Читает вершинный атрибут в Float32Array по out чисел на вершину; недостающие числа остаются единицами. */
function floats(a, out, what) {
  const data = new Float32Array(a.count * out).fill(1), scale = a.componentType === FLOAT ? 1 : 1 / a.type.max;
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.width; k++) {
    const v = a.view[a.type.get](i * a.stride + k * a.type.bytes, true) * scale;
    if (!Number.isFinite(v)) fail(`${what}: в данных не число`);
    data[i * out + k] = v;
  }
  return data;
}

/** Атрибут вершин с проверкой формата: float всегда, целые только нормализованные и только если разрешены. */
function attribute(file, index, widths, integers, out, count, what) {
  const a = open(file, index, what);
  const fits = a.componentType === FLOAT || (integers && a.normalized && (a.componentType === UBYTE || a.componentType === USHORT));
  if (!widths.includes(a.width) || !fits) fail(`${what}: неподдерживаемый формат`);
  if (count !== null && a.count !== count) fail(`${what}: число вершин не совпадает с POSITION`);
  return floats(a, out, what);
}

/** Индексы треугольников. Без accessor нумерует вершины по порядку. Наибольшее число типа в WebGL2 рвёт примитив, поэтому оно запрещено. */
function indices(file, index, vertices, what) {
  if (index === undefined) {
    if (vertices % 3) fail(`${what}: число вершин не делится на три`);
    const data = vertices <= 65535 ? new Uint16Array(vertices) : new Uint32Array(vertices);
    for (let i = 0; i < vertices; i++) data[i] = i;
    return data;
  }
  const a = open(file, index, what);
  if (a.width !== 1 || a.normalized || ![UBYTE, USHORT, UINT].includes(a.componentType)) fail(`${what}: неподдерживаемый формат индексов`);
  if (a.count % 3) fail(`${what}: число индексов не делится на три`);
  const data = a.componentType === UINT ? new Uint32Array(a.count) : new Uint16Array(a.count);
  for (let i = 0; i < a.count; i++) {
    const v = a.view[a.type.get](i * a.stride, true);
    if (v >= vertices || v === a.type.max) fail(`${what}: индекс ${v} за пределами вершин`);
    data[i] = v;
  }
  return data;
}

/** Одна часть сетки: геометрия с одним материалом. */
function part(file, primitive, name) {
  if (primitive === null || typeof primitive !== 'object') fail(`узел «${name}»: повреждённая сетка`);
  if ((primitive.mode ?? 4) !== 4) fail(`узел «${name}»: сетка не из треугольников`);
  const attributes = primitive.attributes ?? {}, material = primitive.material ?? -1;
  if (material !== -1) pick(file.gltf.materials, material, 'материал');
  if (attributes.POSITION === undefined) fail(`узел «${name}»: нет координат вершин`);
  if (attributes.NORMAL === undefined) fail(`узел «${name}»: нет нормалей, включите их при выгрузке`);
  const at = (what) => `узел «${name}», ${what}`;
  const positions = attribute(file, attributes.POSITION, [3], false, 3, null, at('POSITION')), count = positions.length / 3;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) { const k = i % 3; min[k] = Math.min(min[k], positions[i]); max[k] = Math.max(max[k], positions[i]); }
  return {
    material,
    positions,
    normals: attribute(file, attributes.NORMAL, [3], false, 3, count, at('NORMAL')),
    uvs: attributes.TEXCOORD_0 === undefined ? null : attribute(file, attributes.TEXCOORD_0, [2], true, 2, count, at('TEXCOORD_0')),
    colors: attributes.COLOR_0 === undefined ? null : attribute(file, attributes.COLOR_0, [3, 4], true, 4, count, at('COLOR_0')),
    indices: indices(file, primitive.indices, count, at('индексы')),
    min,
    max
  };
}

/** Местная матрица узла по столбцам: готовая или перенос · поворот · масштаб. */
function localMatrix(node, name) {
  const what = `узел «${name}»`, m = numbers(node.matrix, 16, null, `${what}, matrix`);
  if (m) return new Float32Array(m);
  const [tx, ty, tz] = numbers(node.translation, 3, [0, 0, 0], `${what}, translation`);
  const [x, y, z, w] = numbers(node.rotation, 4, [0, 0, 0, 1], `${what}, rotation`);
  const [sx, sy, sz] = numbers(node.scale, 3, [1, 1, 1], `${what}, scale`);
  return new Float32Array([
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1
  ]);
}

/** Дерево узлов в порядке «родитель раньше ребёнка». */
function readNodes(file) {
  const source = list(file.gltf.nodes, 'nodes'), parents = new Array(source.length).fill(-1), meshes = new Map();
  source.forEach((_, i) => {
    for (const child of list(pick(source, i, 'узел').children, 'children')) {
      pick(source, child, 'дочерний узел');
      if (parents[child] !== -1) fail(`у узла ${child} два родителя`);
      parents[child] = i;
    }
  });
  const order = [];
  parents.forEach((p, i) => { if (p === -1) order.push(i); });
  for (let k = 0; k < order.length; k++) order.push(...(source[order[k]].children ?? []));
  if (order.length !== source.length) fail('узлы замкнуты в кольцо');
  const place = new Map(order.map((from, to) => [from, to]));
  return order.map((from) => {
    const node = source[from], full = String(node.name ?? ''), lod = full.match(/_LOD([0-2])$/);
    const name = lod ? full.slice(0, lod.index) : full;
    // Узлы с общей сеткой делят одни и те же части: в видеокарту их нужно отдать один раз.
    if (node.mesh !== undefined && !meshes.has(node.mesh)) {
      meshes.set(node.mesh, list(pick(file.gltf.meshes, node.mesh, 'сетка').primitives, 'primitives').map((p) => part(file, p, full)));
    }
    return {
      name,
      level: lod ? Number(lod[1]) : 0,
      parent: parents[from] === -1 ? -1 : place.get(parents[from]),
      matrix: localMatrix(node, full),
      meshes: node.mesh === undefined ? [] : meshes.get(node.mesh).slice()
    };
  });
}

/** Настройки повтора и сглаживания текстуры числами WebGL; чего в файле нет, берётся по умолчанию. */
function readSampler(file, index, what) {
  const s = pick(file.gltf.samplers, index, `${what}, настройки текстуры`);
  const one = (value, fallback, allowed) => (value === undefined ? fallback : allowed.includes(value) ? value : fail(`${what}: неизвестная настройка текстуры ${value}`));
  const wraps = [REPEAT, CLAMP, MIRROR];
  return {
    wrapS: one(s.wrapS, REPEAT, wraps), wrapT: one(s.wrapT, REPEAT, wraps),
    min: one(s.minFilter, LINEAR_MIPMAP, [NEAREST, LINEAR, 9984, 9985, 9986, LINEAR_MIPMAP]), mag: one(s.magFilter, LINEAR, [NEAREST, LINEAR])
  };
}

/** Ссылка материала на картинку: номер картинки и настройки, если они заданы. null, если ссылки нет. */
function texture(file, info, what) {
  if (info === undefined) return null;
  if (info.texCoord) fail(`${what}: картинка на втором наборе uv не поддерживается`);
  const t = pick(file.gltf.textures, info.index, 'текстура');
  pick(file.gltf.images, t.source, 'картинка');
  return { image: t.source, ...(t.sampler !== undefined && { sampler: readSampler(file, t.sampler, what) }) };
}

/** Материалы: то, что нужно шейдеру. Необязательные поля есть, только если они есть в файле. */
function readMaterials(file) {
  return list(file.gltf.materials, 'materials').map((_, i) => {
    const m = pick(file.gltf.materials, i, 'материал'), pbr = m.pbrMetallicRoughness ?? {}, what = `материал «${m.name ?? i}»`;
    const strength = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
    const metal = pbr.metallicFactor ?? 1, rough = pbr.roughnessFactor ?? 1;
    const scale = m.normalTexture?.scale ?? 1, cutoff = m.alphaCutoff ?? 0.5, blend = m.alphaMode ?? 'OPAQUE';
    if (![strength, metal, rough, scale, cutoff].every(Number.isFinite)) fail(`${what}: не число в свойствах`);
    if (!['OPAQUE', 'MASK', 'BLEND'].includes(blend)) fail(`${what}: неизвестный alphaMode ${blend}`);
    const base = texture(file, pbr.baseColorTexture, what), orm = texture(file, pbr.metallicRoughnessTexture, what);
    const normal = texture(file, m.normalTexture, what), glow = texture(file, m.emissiveTexture, what);
    return {
      name: String(m.name ?? ''),
      color: numbers(pbr.baseColorFactor, 4, [1, 1, 1, 1], `${what}, цвет`),
      metal,
      rough,
      glow: numbers(m.emissiveFactor, 3, [0, 0, 0], `${what}, свечение`).map((v) => v * strength),
      image: base ? base.image : -1,
      twoSided: m.doubleSided === true,
      ...(base?.sampler && { sampler: base.sampler }),
      ...(orm && { ormMap: orm }),
      ...(normal && { normalMap: { ...normal, scale } }),
      ...(glow && { glowMap: glow }),
      ...(blend !== 'OPAQUE' && { blend }),
      ...(blend === 'MASK' && { cutoff })
    };
  });
}

/** Картинки: сжатые байты как есть, копией, чтобы не держать весь файл. */
function readImages(file) {
  return list(file.gltf.images, 'images').map((_, i) => {
    const image = pick(file.gltf.images, i, 'картинка');
    if (image.bufferView === undefined) fail('картинка лежит вне файла, нужен один GLB');
    return { name: String(image.name ?? ''), type: String(image.mimeType ?? ''), bytes: viewBytes(file, image.bufferView).bytes.slice() };
  });
}

/**
 * Разбирает файл GLB.
 *
 * @param {ArrayBuffer} buffer - Содержимое файла целиком.
 * @returns {{
 *   nodes: {name: string, level: number, parent: number, matrix: Float32Array, meshes: {
 *     material: number, positions: Float32Array, normals: Float32Array, uvs: Float32Array|null, colors: Float32Array|null,
 *     indices: Uint16Array|Uint32Array, min: number[], max: number[]}[]}[],
 *   materials: {name: string, color: number[], metal: number, rough: number, glow: number[], image: number, twoSided: boolean,
 *     sampler?: object, ormMap?: {image: number, sampler?: object}, normalMap?: {image: number, scale: number, sampler?: object},
 *     glowMap?: {image: number, sampler?: object}, blend?: 'MASK'|'BLEND', cutoff?: number}[],
 *   images: {name: string, type: string, bytes: Uint8Array}[],
 *   levels: number
 * }} Узлы (родитель всегда раньше ребёнка; name без суффикса _LOD0.._LOD2; matrix местная, по столбцам),
 *   материалы, картинки и число уровней детализации среди узлов с сеткой. colors по 4 числа на вершину.
 *   Узел без сетки имеет пустой meshes: это и пустые узлы-метки, у них есть name и matrix.
 *   Узлы с общей сеткой делят одни и те же объекты частей. image и ...Map.image это номера в images.
 *   sampler: {wrapS, wrapT, min, mag} числами WebGL, есть, только если он задан в файле.
 * @throws {Error} Если файл обрезан, повреждён или в нём есть то, чего загрузчик не понимает.
 */
export function parseGlb(buffer) {
  try {
    const file = split(buffer);
    for (const name of list(file.gltf.extensionsRequired, 'extensionsRequired')) if (!KNOWN.includes(name)) fail(`нужно расширение ${name}, загрузчик его не знает`);
    const nodes = readNodes(file);
    return {
      nodes,
      materials: readMaterials(file),
      images: readImages(file),
      levels: new Set(nodes.filter((n) => n.meshes.length).map((n) => n.level)).size
    };
  } catch (error) {
    // Неожиданный тип в описании (например, null вместо объекта) тоже должен дать понятную ошибку.
    if (error instanceof TypeError || error instanceof RangeError) throw new Error(`GLB: описание модели повреждено (${error.message})`, { cause: error });
    throw error;
  }
}
