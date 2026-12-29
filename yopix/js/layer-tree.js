// Дерево слоёв: чистые расчёты. Ядро хранит слои списком снизу вверх, содержимое группы стоит прямо под ней.

const byId = (layers, id) => layers.find((layer) => layer.id === id);

/** Группы, в которых лежит слой: ближняя первой. */
export function ancestorsOf(layers, layer) {
  const found = [];
  for (let at = byId(layers, layer.parent); at; at = byId(layers, at.parent)) found.push(at);
  return found;
}

/** Слои, которые видно в списке: без содержимого свёрнутых групп. */
export const shownLayers = (layers, folded) => layers.filter((layer) => !ancestorsOf(layers, layer).some((group) => folded.has(group.id)));

/** Виден ли слой на картинке: он сам и все его группы включены. */
export const isSeen = (layers, layer) => [layer, ...ancestorsOf(layers, layer)].every((one) => one.visible);

/** Слои той же группы снизу вверх. */
export const siblingsOf = (layers, layer) => layers.filter((other) => other.parent === layer.parent);

/**
 * Куда встанет слой, если сдвинуть его на строку. На краю группы он из неё выходит, а раскрытую группу на пути проходит насквозь.
 * @param {object[]} layers все слои
 * @param {number} id какой двигаем
 * @param {1 | -1} step 1 вверх, −1 вниз
 * @param {Set<number>} folded свёрнутые группы: через них слой перешагивает
 * @returns {{index: number, parent: number} | null} поля move_layer; null, если дальше некуда. parent 0 значит вне групп
 */
export function stepLayer(layers, id, step, folded) {
  const layer = byId(layers, id), siblings = siblingsOf(layers, layer), index = siblings.indexOf(layer), next = siblings[index + step];
  if (next?.kind === 'group' && !folded.has(next.id)) return { index: step > 0 ? 0 : layers.filter((one) => one.parent === next.id).length, parent: next.id };
  if (next) return { index: index + step, parent: layer.parent ?? 0 };
  const group = byId(layers, layer.parent);
  return group ? { index: siblingsOf(layers, group).indexOf(group) + (step > 0 ? 1 : 0), parent: group.parent ?? 0 } : null;
}

/**
 * Куда встанет слой, если бросить его на строку другого: по ту сторону, с которой его принесли.
 * @returns {{index: number, parent: number} | null} поля move_layer; null, если бросили на самого себя или внутрь себя
 */
export function dropLayer(layers, id, overId) {
  const layer = byId(layers, id), over = byId(layers, overId);
  if (id === overId || ancestorsOf(layers, over).includes(layer)) return null;
  const up = layers.indexOf(over) > layers.indexOf(layer), rest = siblingsOf(layers, over).filter((one) => one !== layer);
  return { index: rest.indexOf(over) + (up ? 1 : 0), parent: over.parent ?? 0 };
}

/** Место прямо над слоем, в той же группе: поля команд create_layer и move_layer. */
export function placeAbove(layers, layer) {
  return layer ? { index: siblingsOf(layers, layer).indexOf(layer) + 1, parent: layer.parent ?? 0 } : {};
}
