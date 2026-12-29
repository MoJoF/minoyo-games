// Подготовка картинки к хранению: большие уменьшаем, для карточек делаем миниатюру.

const MAX_SIDE = 2560, THUMB_SIDE = 640, MAX_BYTES = 40 * 1024 * 1024;

export class ImageError extends Error {
  /** @param {'image'|'imageHeavy'} code ключ текста ошибки */
  constructor(code, cause) { super(code, { cause }); this.name = 'ImageError'; this.code = code; }
}

async function scaled(bitmap, side, type) {
  const ratio = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio)); canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  // Safari не пишет WebP и сам отдаёт PNG: прозрачность в любом случае цела
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.86));
  if (!blob) throw new ImageError('image');
  return { blob, width: canvas.width, height: canvas.height };
}

/**
 * @param {File} file
 * @param {string} noteId
 * @returns {Promise<object>} вложение, готовое к записи
 * @throws {ImageError}
 */
export async function prepareImage(file, noteId) {
  if (file.size > MAX_BYTES) throw new ImageError('imageHeavy');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch (error) { throw new ImageError('image', error); }
  try {
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const keep = file.type === 'image/gif' || Math.max(bitmap.width, bitmap.height) <= MAX_SIDE;   // GIF при уменьшении потерял бы движение
    const full = keep ? { blob: file.slice(0, file.size, file.type), width: bitmap.width, height: bitmap.height } : await scaled(bitmap, MAX_SIDE, type);
    const thumb = await scaled(bitmap, THUMB_SIDE, type);
    return { id: crypto.randomUUID(), noteId, ...full, thumb: thumb.blob, createdAt: Date.now() };
  } finally {
    bitmap.close();
  }
}
