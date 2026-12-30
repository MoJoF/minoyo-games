// Что внутри GLB: треугольники, материалы, размер в метрах. Ошибка, если файл не прочитает загрузчик игры.
//
//   node check-glb.mjs модель.glb [предел треугольников на один уровень]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/**
 * Разбирает GLB и собирает сведения о модели.
 *
 * @param {Buffer} bytes - Содержимое файла.
 * @returns {{parts: {name: string, triangles: number, size: number[]}[], materials: number, textures: number, problems: string[]}}
 *   Части с числом треугольников и собственным размером (без поворота и масштаба узла), число материалов и картинок, найденные ошибки.
 */
export function readGlb(bytes) {
  if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2) throw new Error('это не GLB версии 2');
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error('файл обрезан: длина не сходится с заголовком');
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))), problems = [], parts = [];
  for (const e of gltf.extensionsRequired ?? []) problems.push(`нужно расширение ${e}, загрузчик игры его не знает`);
  for (const node of gltf.nodes ?? []) {
    if (node.mesh === undefined) continue; let triangles = 0; const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (const p of gltf.meshes[node.mesh].primitives) {
      if ((p.mode ?? 4) !== 4) problems.push(`${node.name}: не треугольники`);
      const place = gltf.accessors[p.attributes.POSITION]; triangles += (p.indices === undefined ? place.count : gltf.accessors[p.indices].count) / 3;
      if (p.attributes.NORMAL === undefined) problems.push(`${node.name}: нет нормалей`); if (p.material === undefined) problems.push(`${node.name}: часть без материала`);
      for (let i = 0; i < 3; i++) { low[i] = Math.min(low[i], place.min[i]); high[i] = Math.max(high[i], place.max[i]); }
    }
    if ((node.scale ?? [1, 1, 1]).some((s) => Math.abs(s - 1) > 1e-4)) problems.push(`${node.name}: масштаб не применён`);
    parts.push({ name: node.name ?? '', triangles, size: high.map((v, i) => +(v - low[i]).toFixed(3)) });
  }
  if (!parts.length) problems.push('в файле нет ни одной модели');
  return { parts, materials: gltf.materials?.length ?? 0, textures: gltf.images?.length ?? 0, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, limit] = process.argv.slice(2); if (!file) { console.error('Нужно: check-glb.mjs модель.glb [предел треугольников]'); process.exit(1); }
  const bytes = readFileSync(file), { parts, materials, textures, problems } = readGlb(bytes), levels = new Map();
  for (const p of parts) { const level = p.name.match(/_LOD(\d)/)?.[1] ?? '0'; levels.set(level, (levels.get(level) ?? 0) + p.triangles); console.log(`${p.name}: ${p.triangles} тр., ${p.size.join(' × ')} м`); }
  for (const [level, n] of [...levels].sort()) { console.log(`LOD${level}: ${n} треугольников`); if (limit && n > +limit) problems.push(`LOD${level}: ${n} треугольников, предел ${limit}`); }
  console.log(`материалов ${materials}, картинок ${textures}, файл ${(bytes.length / 1024).toFixed(0)} КБ`);
  if (problems.length) { console.error(problems.map((p) => `ОШИБКА: ${p}`).join('\n')); process.exit(1); }
}
