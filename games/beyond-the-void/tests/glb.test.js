import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGlb } from '../js/render/glb.js';

const BYTES = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, SET = { 5121: 'setUint8', 5123: 'setUint16', 5125: 'setUint32', 5126: 'setFloat32' }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Заготовка файла: копит двоичный блок и описание. */
function maker() {
  const chunks = []; let length = 0;
  const json = { asset: { version: '2.0' }, bufferViews: [], accessors: [], meshes: [], nodes: [] };
  const view = (bytes, stride) => {
    const pad = (4 - (length % 4)) % 4; chunks.push(new Uint8Array(pad), bytes); length += pad;
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(stride && { byteStride: stride }) }); length += bytes.length;
    return json.bufferViews.length - 1;
  };
  const write = (data, at, componentType, values) => values.forEach((v, k) => data[SET[componentType]](at + k * BYTES[componentType], v, true));
  const accessor = (type, componentType, values, extra = {}) => {
    const bytes = new Uint8Array(values.length * BYTES[componentType]); write(new DataView(bytes.buffer), 0, componentType, values);
    json.accessors.push({ bufferView: view(bytes), componentType, type, count: values.length / WIDTH[type], ...extra });
    return json.accessors.length - 1;
  };
  // Несколько атрибутов вперемежку в одном bufferView; каждый элемент выровнен на 4 байта.
  const interleaved = (streams) => {
    const count = streams[0].values.length / WIDTH[streams[0].type]; let stride = 0;
    const offsets = streams.map((s) => { const at = stride; stride += Math.ceil(WIDTH[s.type] * BYTES[s.componentType] / 4) * 4; return at; });
    const bytes = new Uint8Array(stride * count), data = new DataView(bytes.buffer);
    streams.forEach((s, n) => { const w = WIDTH[s.type]; for (let i = 0; i < count; i++) write(data, i * stride + offsets[n], s.componentType, s.values.slice(i * w, i * w + w)); });
    const v = view(bytes, stride);
    return streams.map((s, n) => { json.accessors.push({ bufferView: v, byteOffset: offsets[n], componentType: s.componentType, type: s.type, count, ...(s.normalized && { normalized: true }) }); return json.accessors.length - 1; });
  };
  const build = () => {
    json.buffers ??= [{ byteLength: length }];
    const bin = new Uint8Array(Math.ceil(length / 4) * 4); let at = 0; for (const c of chunks) { bin.set(c, at); at += c.length; }
    return pack(JSON.stringify(json), bin);
  };
  return { json, view, accessor, interleaved, build };
}

/** Складывает заголовок, блок JSON и двоичный блок. */
function pack(text, bin) {
  const raw = new TextEncoder().encode(text), head = Math.ceil(raw.length / 4) * 4, size = 12 + 8 + head + (bin.length ? 8 + bin.length : 0);
  const bytes = new Uint8Array(size), data = new DataView(bytes.buffer);
  [0x46546c67, 2, size, head, 0x4e4f534a].forEach((v, i) => data.setUint32(i * 4, v, true));
  bytes.fill(32, 20, 20 + head); bytes.set(raw, 20);
  if (bin.length) { data.setUint32(20 + head, bin.length, true); data.setUint32(24 + head, 0x004e4942, true); bytes.set(bin, 28 + head); }
  return bytes.buffer;
}

const PLACE = [0, 0, 0, 2, 0, 0, 0, 3, -1], UP = [0, 0, 1, 0, 0, 1, 0, 0, 1];

/** Один треугольник в одном узле; change правит заготовку перед сборкой. */
function triangle(change) {
  const m = maker();
  const primitive = { attributes: { POSITION: m.accessor('VEC3', 5126, PLACE), NORMAL: m.accessor('VEC3', 5126, UP) }, indices: m.accessor('SCALAR', 5123, [0, 1, 2]) };
  m.json.meshes.push({ primitives: [primitive] });
  m.json.nodes.push({ name: 'тело', mesh: 0 });
  change?.(m, primitive);
  return m.build();
}
const first = (model) => model.nodes[0].meshes[0];
const bad = (change, text) => assert.throws(() => parseGlb(triangle(change)), (e) => e.constructor === Error && text.test(e.message));

test('обычный треугольник: вершины, индексы, границы, значения по умолчанию', () => {
  const model = parseGlb(triangle()), mesh = first(model), node = model.nodes[0];
  assert.deepEqual([node.name, node.level, node.parent, model.levels], ['тело', 0, -1, 1]);
  assert.deepEqual([...node.matrix], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  assert.deepEqual([...mesh.positions], PLACE); assert.deepEqual([...mesh.normals], UP);
  assert.ok(mesh.indices instanceof Uint16Array); assert.deepEqual([...mesh.indices], [0, 1, 2]);
  assert.deepEqual([mesh.min, mesh.max], [[0, 0, -1], [2, 3, 0]]);
  assert.deepEqual([mesh.material, mesh.uvs, mesh.colors, model.materials, model.images], [-1, null, null, [], []]);
});

test('чередование с byteStride и нормализованные цвета и uv', () => {
  const model = parseGlb(triangle((m, p) => {
    const [position, normal, color, uv] = m.interleaved([
      { type: 'VEC3', componentType: 5126, values: PLACE }, { type: 'VEC3', componentType: 5126, values: UP },
      { type: 'VEC4', componentType: 5123, normalized: true, values: [65535, 0, 0, 65535, 0, 65535, 0, 13107, 0, 0, 65535, 0] },
      { type: 'VEC2', componentType: 5121, normalized: true, values: [0, 255, 51, 102, 255, 0] }
    ]);
    p.attributes = { POSITION: position, NORMAL: normal, COLOR_0: color, TEXCOORD_0: uv };
  })), mesh = first(model);
  assert.deepEqual([...mesh.positions], PLACE); assert.deepEqual([...mesh.normals], UP);
  assert.deepEqual([...mesh.colors], [...new Float32Array([1, 0, 0, 1, 0, 1, 0, 0.2, 0, 0, 1, 0])]);
  assert.deepEqual([...mesh.uvs], [...new Float32Array([0, 1, 0.2, 0.4, 1, 0])]);
});

test('цвет VEC3 из байтов получает непрозрачность 1', () => {
  const mesh = first(parseGlb(triangle((m, p) => { [p.attributes.COLOR_0] = m.interleaved([{ type: 'VEC3', componentType: 5121, normalized: true, values: [255, 0, 0, 0, 255, 0, 0, 0, 255] }]); })));
  assert.deepEqual([...mesh.colors], [1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1]);
});

test('без indices вершины берутся по порядку, индексы uint32 и uint8 читаются', () => {
  assert.deepEqual([...first(parseGlb(triangle((m, p) => { delete p.indices; }))).indices], [0, 1, 2]);
  const wide = first(parseGlb(triangle((m, p) => { p.indices = m.accessor('SCALAR', 5125, [2, 1, 0]); }))).indices;
  assert.ok(wide instanceof Uint32Array); assert.deepEqual([...wide], [2, 1, 0]);
  const narrow = first(parseGlb(triangle((m, p) => { p.indices = m.accessor('SCALAR', 5121, [1, 2, 0]); }))).indices;
  assert.ok(narrow instanceof Uint16Array); assert.deepEqual([...narrow], [1, 2, 0]);
});

test('дерево узлов, уровни, пустой узел, общая сетка', () => {
  const model = parseGlb(triangle((m) => {
    m.json.nodes = [
      { name: 'крепление', translation: [1, 2, 3] },
      { name: 'корпус_LOD0', mesh: 0, children: [0] },
      { name: 'корпус_LOD1', mesh: 0 },
      { name: 'корпус_LOD2', mesh: 0 },
      { name: 'корабль', children: [1, 2, 3], rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [2, 3, 4], translation: [5, 6, 7] }
    ];
  }));
  const by = (name, level = 0) => model.nodes.findIndex((n) => n.name === name && n.level === level);
  assert.equal(model.levels, 3);
  model.nodes.forEach((n, i) => assert.ok(n.parent < i, 'родитель раньше ребёнка'));
  for (const level of [0, 1, 2]) assert.equal(model.nodes[by('корпус', level)].parent, by('корабль'));
  const hook = model.nodes[by('крепление')];
  assert.equal(hook.parent, by('корпус')); assert.deepEqual(hook.meshes, []);
  assert.deepEqual([...hook.matrix].slice(12), [1, 2, 3, 1]);
  assert.equal(model.nodes[by('корпус', 1)].meshes[0], model.nodes[by('корпус', 2)].meshes[0]);
  // Сначала масштаб, потом поворот на 90° вокруг Z: ось X смотрит в +Y и растянута вдвое.
  [0, 2, 0, 0, -3, 0, 0, 0, 0, 0, 4, 0, 5, 6, 7, 1].forEach((v, i) => assert.ok(Math.abs(model.nodes[by('корабль')].matrix[i] - v) < 1e-6, `matrix[${i}]`));
});

test('готовая matrix берётся как есть', () => {
  const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 9, 8, 7, 1];
  assert.deepEqual([...parseGlb(triangle((m) => { m.json.nodes[0].matrix = matrix; })).nodes[0].matrix], matrix);
});

test('материалы, свечение с усилением и картинка', () => {
  const model = parseGlb(triangle((m, p) => {
    m.json.images = [{ name: 'краска', mimeType: 'image/png', bufferView: m.view(new Uint8Array([137, 80, 78, 71, 5])) }];
    m.json.textures = [{ source: 0 }];
    m.json.extensionsRequired = m.json.extensionsUsed = ['KHR_materials_emissive_strength'];
    m.json.materials = [
      { name: 'лампа', emissiveFactor: [1, 0.5, 0], extensions: { KHR_materials_emissive_strength: { emissiveStrength: 4 } }, doubleSided: true },
      { name: 'обшивка', pbrMetallicRoughness: { baseColorFactor: [0.1, 0.2, 0.3, 1], metallicFactor: 0.25, roughnessFactor: 0.75, baseColorTexture: { index: 0 } } }
    ];
    p.material = 1;
  }));
  assert.equal(first(model).material, 1);
  assert.deepEqual(model.materials[0], { name: 'лампа', color: [1, 1, 1, 1], metal: 1, rough: 1, glow: [4, 2, 0], image: -1, twoSided: true });
  assert.deepEqual(model.materials[1], { name: 'обшивка', color: [0.1, 0.2, 0.3, 1], metal: 0.25, rough: 0.75, glow: [0, 0, 0], image: 0, twoSided: false });
  assert.deepEqual(model.images, [{ name: 'краска', type: 'image/png', bytes: new Uint8Array([137, 80, 78, 71, 5]) }]);
});

test('не GLB, неверная версия, пустой вход', () => {
  assert.throws(() => parseGlb(new TextEncoder().encode('это обычный текст, не модель').buffer), /не файл GLB/);
  assert.throws(() => parseGlb(new ArrayBuffer(0)), /не файл GLB/);
  assert.throws(() => parseGlb(null), /ArrayBuffer/);
  const old = triangle(); new DataView(old).setUint32(4, 1, true);
  assert.throws(() => parseGlb(old), /неверная версия 1/);
});

test('обрезанный файл: ошибка на любой длине', () => {
  const whole = triangle();
  for (let n = 0; n < whole.byteLength; n++) assert.throws(() => parseGlb(whole.slice(0, n)), (e) => e.constructor === Error && /GLB/.test(e.message), `длина ${n}`);
  const lying = whole.slice(0); new DataView(lying).setUint32(12, 1e9, true);
  assert.throws(() => parseGlb(lying), /блок длиннее файла/);
  assert.throws(() => parseGlb(pack('{ "nodes": [', new Uint8Array(0))), /JSON повреждено/);
});

test('незнакомое обязательное расширение', () => bad((m) => { m.json.extensionsRequired = ['KHR_draco_mesh_compression']; }, /KHR_draco_mesh_compression/));
test('разреженные accessors', () => bad((m) => { m.json.accessors[0].sparse = { count: 1 }; }, /разреженные/));
test('не треугольники', () => bad((m, p) => { p.mode = 1; }, /не из треугольников/));
test('нет нормалей: в ошибке имя узла', () => bad((m, p) => { delete p.attributes.NORMAL; }, /«тело»: нет нормалей/));

test('ссылки и данные за пределами буфера', () => {
  bad((m) => { m.json.bufferViews[0].byteLength = 1e6; }, /за пределы буфера/);
  bad((m) => { m.json.bufferViews[0].byteOffset = -4; }, /за пределы буфера/);
  bad((m) => { m.json.accessors[0].count = 1e12; }, /за пределы буфера/);
  bad((m) => { m.json.accessors[0].byteOffset = 8; }, /за пределы буфера/);
  bad((m) => { m.json.bufferViews[0].byteStride = 4; }, /byteStride/);
  bad((m, p) => { p.attributes.POSITION = 99; }, /несуществующий номер 99/);
  bad((m) => { m.json.accessors[0].bufferView = 99; }, /несуществующий номер 99/);
  bad((m) => { m.json.nodes[0].mesh = 5; }, /несуществующий номер 5/);
  bad((m, p) => { p.material = 0; }, /несуществующий номер 0/);
  bad((m, p) => { p.indices = m.accessor('SCALAR', 5123, [0, 1, 3]); }, /индекс 3 за пределами/);
  bad((m) => { m.json.buffers = [{ byteLength: 80, uri: 'x.bin' }]; }, /вне файла/);
});

test('прочие повреждения тоже дают Error и не зависают', () => {
  bad((m) => { m.json.nodes = [{ children: [1] }, { children: [0] }]; }, /кольцо/);
  bad((m) => { m.json.nodes = [{ children: [2] }, { children: [2] }, {}]; }, /два родителя/);
  bad((m) => { m.json.nodes[0].children = [0]; }, /кольцо/);
  bad((m) => { m.json.nodes = [null]; }, /несуществующий номер 0/);
  bad((m) => { m.json.nodes = {}; }, /ожидался список/);
  bad((m) => { m.json.materials = [{ pbrMetallicRoughness: { baseColorFactor: [1, 1] } }]; }, /нужно 4 чисел/);
  bad((m, p) => { p.attributes.NORMAL = m.accessor('VEC3', 5126, [0, 0, 1]); }, /не совпадает с POSITION/);
  bad((m, p) => { p.indices = m.accessor('SCALAR', 5123, [0, 1]); }, /не делится на три/);
  bad((m, p) => { p.attributes.COLOR_0 = m.accessor('VEC3', 5121, [1, 2, 3, 4, 5, 6, 7, 8, 9]); }, /неподдерживаемый формат/);
  bad((m) => { m.json.images = [{ uri: 'a.png' }]; }, /вне файла/);
});

test('карты нормалей и ORM, свечение с картой, прозрачность, повтор текстур', () => {
  const model = parseGlb(triangle((m, p) => {
    const bytes = () => m.view(new Uint8Array([1, 2, 3, 4]));
    m.json.images = [0, 1, 2].map(() => ({ mimeType: 'image/png', bufferView: bytes() }));
    m.json.samplers = [{ wrapS: 33071, magFilter: 9728 }];
    m.json.textures = [{ source: 0, sampler: 0 }, { source: 1 }, { source: 2 }];
    m.json.materials = [
      { name: 'обшивка', normalTexture: { index: 1, scale: 0.6 }, emissiveTexture: { index: 2 }, emissiveFactor: [1, 1, 1], alphaMode: 'MASK', alphaCutoff: 0.3,
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } } },
      { name: 'стекло', alphaMode: 'BLEND', doubleSided: true }
    ];
    p.material = 0;
  }));
  const [hull, glass] = model.materials;
  assert.deepEqual(hull.sampler, { wrapS: 33071, wrapT: 10497, min: 9987, mag: 9728 });
  assert.deepEqual([hull.image, hull.normalMap, hull.ormMap, hull.glowMap], [0, { image: 1, scale: 0.6 }, { image: 2 }, { image: 2 }]);
  assert.deepEqual([hull.blend, hull.cutoff, glass.blend, glass.cutoff, glass.twoSided], ['MASK', 0.3, 'BLEND', undefined, true]);
});

test('пустой узел-метка сохраняет имя и матрицу', () => {
  const node = parseGlb(triangle((m) => { m.json.nodes.push({ name: 'сопло_1', translation: [1, 2, 3] }); })).nodes[1];
  assert.deepEqual([node.name, node.meshes, [...node.matrix].slice(12)], ['сопло_1', [], [1, 2, 3, 1]]);
});

test('повреждённые настройки материала дают понятную ошибку', () => {
  bad((m) => { m.json.materials = [{ alphaMode: 'ЧТО' }]; }, /alphaMode/);
  bad((m) => { m.json.materials = [{ normalTexture: { index: 3 } }]; }, /несуществующий номер 3/);
  bad((m) => { m.json.images = [{ bufferView: 0 }]; m.json.textures = [{ source: 0, sampler: 0 }]; m.json.materials = [{ normalTexture: { index: 0 } }]; }, /несуществующий номер 0/);
  bad((m) => { m.json.materials = [{ normalTexture: { index: 0, scale: 'a' } }]; }, /не число/);
});
