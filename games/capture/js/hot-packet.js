// --- ДВОИЧНЫЙ СНИМОК БОЯ: из чего он состоит и цел ли он ---
// Пишет и читает его netplay.js. Здесь только размеры частей и проверка, поэтому её можно запускать без игры.
//   вид (1) · часы хоста (4) · танков (2) · танки · снарядов (2) · снаряды · [пультов (1) · пульты]
export const HOT_KIND = 1;
export const ACTOR_BYTES = 19; // + модуль: флаги (щит, рывок, ремонт, запас щита) и перезарядка
export const BULLET_BYTES = 11;
export const SHELL_EXTRA_BYTES = 5; // мина: точка падения и сколько пролетела
export const ACK_BYTES = 6; // друг: номер танка, номер пульта, сколько мс хост по нему едет
// Вид снаряда в снимке: младшие 3 бита — вид, 8 — отскочил, 16 — ракета захватила цель.
export const BULLET_KINDS = ["", "pellet", "shell", "rocket", "bouncer", "tracer", "slag", "snow"];
const HEADER_BYTES = 7; // вид, часы и число танков
const BULLET_KIND_AT = BULLET_BYTES - 1; // вид снаряда — его последний байт

/**
 * Цел ли снимок: все танки, снаряды и пульты, которые в нём обещаны, на месте.
 * Снимок без пультов (так писали прежние версии) и лишние байты в конце (их допишут следующие) — не ошибка.
 *
 * @param {Uint8Array} bytes - Снимок, как он пришёл из сети.
 * @returns {boolean} true — читать можно, false — снимок обрезан, испорчен или другого вида.
 */
export function isWholeHotPacket(bytes) {
  if (bytes.length < HEADER_BYTES || bytes[0] !== HOT_KIND) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!Number.isFinite(view.getFloat32(1))) return false;
  let at = HEADER_BYTES + view.getUint16(5) * ACTOR_BYTES;
  if (at + 2 > bytes.length) return false;
  const bullets = view.getUint16(at);
  at += 2;
  for (let index = 0; index < bullets; index += 1) {
    if (at + BULLET_BYTES > bytes.length) return false;
    const isShell = BULLET_KINDS[bytes[at + BULLET_KIND_AT] & 7] === "shell";
    at += BULLET_BYTES + (isShell ? SHELL_EXTRA_BYTES : 0);
  }
  if (at >= bytes.length) return at === bytes.length;
  return at + 1 + bytes[at] * ACK_BYTES <= bytes.length;
}
