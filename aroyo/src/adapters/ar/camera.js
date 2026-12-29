// Упрощённый AR там, где нет WebXR (iPhone): картинка камеры и датчик поворота.
// Телефон знает, куда смотрит, но не знает, где стоит. Поэтому стол считаем плоскостью на обычной высоте ниже телефона,
// а заметки держатся в своей стороне, пока человек не сошёл с места. Кадры такие же, как у webxr.js.

import { cameraProjection, cameraRotation } from '../../spatial/orientation.js';
import { length, matrix, meetPlane, screenRay, toLocal, turn, UP, vec } from '../../spatial/math.js';

const TABLE = -0.5, REACH = 3, SENSOR_WAIT = 3000;
const EYE = vec(0, 0, 0), LEVEL = turn(UP, 0);

/** Ошибка запуска. name совпадает с ключом текста. */
const failure = (name) => Object.assign(new Error(name), { name });

async function openCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
  const video = document.createElement('video');
  Object.assign(video, { className: 'ar-camera', muted: true, playsInline: true, srcObject: stream });
  return { stream, video };
}

/**
 * @param {object} options как у startWebXR
 * @param {Promise<string>} options.motion ответ askMotion, запрошенный прямо в обработчике нажатия
 */
export async function startCamera({ overlay, onFrame, onReset, onEnd, motion }) {
  const answer = await motion; if (answer !== 'granted') throw failure(answer === 'late' ? 'LateMotion' : 'NoMotion');
  let rotation = null, closed = false, hidden = false, request = 0, stream = null, video = null, sensed;
  const canvas = document.createElement('canvas'); canvas.className = 'ar-canvas';
  const sense = ({ alpha, beta, gamma }) => { if (beta === null || gamma === null) return; rotation = cameraRotation(alpha ?? 0, beta, gamma, screen.orientation?.angle ?? 0); sensed?.(); };
  const watch = () => {
    if (document.visibilityState === 'hidden') { hidden = true; return; }
    if (!hidden) return;
    hidden = false; video?.play().catch((error) => console.warn('Камера не продолжилась', error)); onReset();   // после паузы датчик считает повороты заново
  };
  const release = () => { closed = true; cancelAnimationFrame(request); removeEventListener('deviceorientation', sense); document.removeEventListener('visibilitychange', watch); stream?.getTracks().forEach((track) => track.stop()); video?.remove(); canvas.remove(); };
  const end = async () => { if (closed) return; release(); onEnd(); };

  try {
    addEventListener('deviceorientation', sense);
    ({ stream, video } = await openCamera());
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true }); if (!gl) throw new Error('Нет WebGL 2');
    overlay.prepend(video, canvas); await video.play();
    if (!rotation) await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(failure('NoMotion')), SENSOR_WAIT); sensed = () => { clearTimeout(timer); sensed = null; resolve(); }; });
    stream.getVideoTracks()[0].addEventListener('ended', end);
    document.addEventListener('visibilitychange', watch);

    const loop = () => {
      if (closed) return;
      request = requestAnimationFrame(loop);
      const sharp = Math.min(devicePixelRatio, 2), width = Math.round(innerWidth * sharp), height = Math.round(innerHeight * sharp);
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      const pose = { position: EYE, rotation }, camera = matrix(pose), projection = cameraProjection({ width, height }, { width: video.videoWidth || 1920, height: video.videoHeight || 1080 });
      const point = meetPlane(screenRay(projection, camera, 0, 0), vec(0, TABLE, 0), UP);
      onFrame({
        framebuffer: null, camera, anchor: null, limited: false,
        views: [{ projection, inverse: matrix(toLocal(pose, { position: EYE, rotation: LEVEL })), viewport: { x: 0, y: 0, width, height } }],
        hit: point && length(point) < REACH ? matrix({ position: point, rotation: LEVEL }) : null,
      });
    };
    request = requestAnimationFrame(loop);
    return { gl, end, hold: async () => null, restore: async () => false, letGo() {} };
  } catch (error) {
    release(); throw error;
  }
}
