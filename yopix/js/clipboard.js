// Буфер обмена редактора: общий для всех открытых рисунков.

/** Байты в base64: так пиксели уходят в команду draw_bitmap. */
export function toBase64(bytes) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** Куда вставить: на прежнее место, а если оно за холстом, то в середину. */
export function placeFor(rect, canvas) {
  const inside = rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= canvas.width && rect.y + rect.height <= canvas.height;
  return inside ? { x: rect.x, y: rect.y } : { x: Math.floor((canvas.width - rect.width) / 2), y: Math.floor((canvas.height - rect.height) / 2) };
}

export class Clipboard {
  #kept = null;

  get empty() {
    return !this.#kept;
  }

  /** Копирует выделенное с текущего слоя. false, если там пусто. */
  copy(project) {
    const found = project.copy(project.layer);
    this.take(found);
    return !!found;
  }

  /** Берёт готовую картинку: { rect, pixels }. */
  take(picture) {
    if (picture) this.#kept = { rect: picture.rect, data: toBase64(picture.pixels) };
  }

  paste(project) {
    const { rect, data } = this.#kept;
    project.selection.paste({ ...placeFor(rect, project.canvas), width: rect.width, height: rect.height, data });
  }
}
