// Куда смотрит задняя камера телефона по показаниям датчика поворота. Только чистые функции.

import { mulQuat, turn, vec } from './math.js';

const X = vec(1, 0, 0), Y = vec(0, 1, 0), Z = vec(0, 0, 1), RAD = Math.PI / 180;

/**
 * @param {number} alpha поворот вокруг вертикали, градусы
 * @param {number} beta наклон вперёд-назад: 0 — лежит экраном вверх, 90 — стоит
 * @param {number} gamma наклон вбок
 * @param {number} screen поворот картинки на экране: 0, 90, 180 или 270
 * @returns {{x: number, y: number, z: number, w: number}} поворот камеры, ось Y вверх
 */
export function cameraRotation(alpha, beta, gamma, screen) {
  const device = mulQuat(mulQuat(turn(Y, alpha * RAD), turn(X, beta * RAD)), turn(Z, -gamma * RAD));
  return mulQuat(mulQuat(device, turn(X, -Math.PI / 2)), turn(Z, -screen * RAD));
}

const LONG_SIDE = 65 * RAD;   // угол основной камеры телефона по длинной стороне видео; точнее браузер не говорит

/**
 * Проекция, при которой нарисованное поворачивается вместе с картинкой камеры. Видео заполняет экран с обрезкой краёв.
 * @param {{width: number, height: number}} view размер экрана
 * @param {{width: number, height: number}} video размер кадра камеры
 * @returns {Float32Array}
 */
export function cameraProjection(view, video) {
  const cover = Math.max(view.width / video.width, view.height / video.height), focus = (Math.max(video.width, video.height) / 2 / Math.tan(LONG_SIDE / 2)) * cover;
  const near = 0.02, far = 30;
  return new Float32Array([(2 * focus) / view.width, 0, 0, 0, 0, (2 * focus) / view.height, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
}
