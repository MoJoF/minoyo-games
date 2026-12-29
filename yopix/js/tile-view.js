// Как видны тайлы: сетка карты на холсте и картинки тайлов для панели и окон.

/** Сетка тайлов на выбранной карте. Подходит для Renderer.overlays. */
export const createTileGrid = (session) => (c, project, dpr) => {
  const { grid } = project.tiles, { zoom } = project.view, { width, height } = project.canvas;
  if (!grid || !session.get('grid') || Math.min(grid.width, grid.height) * zoom < 8 * dpr) return;
  const line = Math.max(1, Math.round(dpr / 2)), first = (start, step) => ((start % step) + step) % step;
  c.fillStyle = '#29361f88';
  for (let x = first(grid.x, grid.width); x < width; x += grid.width) c.fillRect(Math.round(x * zoom), 0, line, height * zoom);
  for (let y = first(grid.y, grid.height); y < height; y += grid.height) c.fillRect(0, Math.round(y * zoom), width * zoom, line);
};

/**
 * Картинки всех тайлов набора столбиком.
 * @returns {HTMLCanvasElement | null} null, если набор пуст
 */
export function drawTiles(project, set) {
  const picture = project.tilePictures(set.id);
  if (!picture) return null;
  const { width, height } = picture.rect, canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').putImageData(new ImageData(picture.pixels, width, height), 0, 0);
  return canvas;
}
