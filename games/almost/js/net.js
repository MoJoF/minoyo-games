// Игра по сети: комнаты и возврат после обрыва общие (/net/rooms.js), здесь — порт сервера и слова Almost.
import { createRooms } from '../../../net/rooms.js';
import { TEXT } from '../texts.js';

/** on: { room(старый хозяин, вернулись ли после обрыва), msg(from, d), lost(), close(), error(text) } */
export const createNet = (on) => createRooms({ game: 'almost', port: 8087, noAnswer: TEXT.net.noAnswer, noConnect: TEXT.net.noAnswer, refusal: (m) => TEXT.errors[m.code] || TEXT.errors.other }, on);
