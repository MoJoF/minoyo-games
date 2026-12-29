// Просвечивающие соседние кадры. Документ не меняется, это только показ.
import { onionFrames } from './animation.js';

/** Прошлое тёплое, будущее холодное: их не спутать ни друг с другом, ни с рисунком. */
const TINTS = { before: '#e2725b', after: '#4fabc0' };

/**
 * Слой для Renderer.underlays.
 * @param {Session} session настройки onion, onionBefore, onionAfter, onionOpacity, onionTint
 * @param {FramePictures} pictures готовые картинки кадров
 */
export function createOnion(session, pictures) {
  const sheet = document.createElement('canvas');
  return (c, project, part, place) => {
    if (!session.get('onion')) return;
    const ids = project.info.frames.map((frame) => frame.id), { width, height } = project.canvas;
    for (const { id, side, distance } of onionFrames(ids, project.frame, session.get('onionBefore'), session.get('onionAfter'))) {
      let picture = pictures.get(id);
      if (session.get('onionTint')) {
        Object.assign(sheet, { width, height });
        const tinted = sheet.getContext('2d');
        tinted.drawImage(picture, 0, 0);
        tinted.globalCompositeOperation = 'source-atop';
        tinted.globalAlpha = 0.6;
        tinted.fillStyle = TINTS[side];
        tinted.fillRect(0, 0, width, height);
        picture = sheet;
      }
      c.globalAlpha = session.get('onionOpacity') / 100 / distance;
      c.drawImage(picture, ...part, ...place);
      c.globalAlpha = 1;
    }
  };
}
