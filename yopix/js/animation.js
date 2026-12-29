// Анимация: чистые расчёты порядка кадров.

/**
 * Порядок показа за один проход.
 * @param {number[]} ids номера кадров по порядку
 * @param {'forward' | 'reverse' | 'ping_pong'} direction направление
 * @returns {number[]} у ping_pong крайние кадры показаны по одному разу
 */
export function playOrder(ids, direction) {
  if (direction === 'reverse') return ids.toReversed();
  return direction === 'ping_pong' ? [...ids, ...ids.slice(1, -1).reverse()] : [...ids];
}

/** Кадры тега по порядку; без тега все. */
export function framesOf(frames, tag) {
  const ids = frames.map((frame) => frame.id);
  return tag ? ids.slice(ids.indexOf(tag.from), ids.indexOf(tag.to) + 1) : ids;
}

/**
 * Какие соседние кадры просвечивают.
 * @param {number[]} ids номера кадров по порядку
 * @param {number} current текущий кадр
 * @param {number} before сколько прошлых
 * @param {number} after сколько будущих
 * @returns {{id: number, side: 'before' | 'after', distance: number}[]} дальние первыми: ближние рисуются поверх них
 */
export function onionFrames(ids, current, before, after) {
  const at = ids.indexOf(current), near = [];
  for (let distance = Math.max(before, after); distance > 0; distance--) {
    if (distance <= before && at - distance >= 0) near.push({ id: ids[at - distance], side: 'before', distance });
    if (distance <= after && at + distance < ids.length) near.push({ id: ids[at + distance], side: 'after', distance });
  }
  return near;
}

/** Все элементы списка между двумя, включая оба, в каком бы порядке их ни назвали. */
export function between(ids, a, b) {
  const [from, to] = [ids.indexOf(a), ids.indexOf(b)].sort((x, y) => x - y);
  return ids.slice(Math.max(0, from), to + 1);
}
