// Заставка и титры. Название — это слово usually: пока Юна одна, в нём нет букв «us», а в самом конце они возвращаются.
import { TEXT } from '../texts.js';
import { LINE, heft, width, wrap } from './font.js';
import { pixels } from './iso.js';
import { figure } from './juna.js';
import * as people from './people.js';
import { drawBeast } from './places/forest.js';

const WORD = 'usually', US = 'us', MEET = 8.5, AIR = 4, LIST = TEXT.credits;   // MEET — сколько секунд идёт встреча, до первого рисунка титров; AIR — просвет между ботинками и буквами: и те и другие тёмные и вплотную слипаются
const WHO = { mom: people.MOM, tim: people.TIM, timmom: people.TIMMOM, old: people.OLD, rita: people.RITA, post: people.POST, lady: people.LADY, duty: people.DUTY, busker: people.BUSKER, deer: drawBeast('look'), juna: figure() };
const part = (t, from, long) => { const u = Math.max(0, Math.min(1, (t - from) / long)); return u * u * (3 - 2 * u); }, tall = (rows) => rows.length;

/** scr — экран, calm() — просили ли меньше движения. */
export function createCredits(scr, calm) {
  const c = { i: -1, t: 0 };   // i: −1 — встреча, дальше номер рисунка, последний — благодарность; t — сколько секунд он уже виден
  /** Слово и те, кто на нём стоит. us — насколько поднялись две буквы, mom — насколько проступила мама, k — во сколько раз крупнее обычного. */
  function word(y, k, { us, mom, phones = '', blink = false }) {
    const x = Math.round((scr.W - width(WORD) * k) / 2), gap = (width(US) + 1) * k, base = y + 7 * k, up = Math.round(us * 5 * k), foot = base - 1 - up - Math.round(us * AIR), mid = x + Math.round(gap / 2) - 1, side = Math.round(mom * 8);
    scr.text(WORD, x, y, 0, k); scr.rect(x - 1, y - 2, gap, 10 * k, 1); if (up) { scr.text(US, x, y + 5 * k - up, 0, k); scr.rect(x - 1, base, gap, 5 * k + 1, 1); } scr.rect(x, base + 1, width(WORD) * k, 1, 0);
    if (mom > 0) { scr.art(WHO.mom, mid - side, foot, 0); if (mom < 1) scr.melt(mid - side - 9, foot - 25, 18, 25, 1 - mom, 1); } scr.art(figure({ phones, blink }), mid + side, foot, 0);
  }
  /** Фигурка ногами в точке (x, y), k — во сколько раз крупнее. */
  const stand = (rows, x, y, k) => { for (const [dx, dy, v] of pixels(rows)) scr.rect(x + dx * k, y + (dy - 1) * k, k, k, v === 2 ? 0 : v); };
  const middle = (t, y, k = 1) => scr.text(t, Math.round((scr.W - width(t) * k) / 2), y, 0, k), size = (most, room) => Math.max(2, Math.min(most, Math.floor(room / width(WORD)))), blinks = (t) => t % 4 > 3.85;
  /** Заставка: из usually пропадает «us», и на его месте остаётся Юна. Кто прошёл игру, видит слово целым. */
  c.title = (t, go, whole, quiet) => {
    scr.blank(true); const k = size(7, scr.W * 0.78), y = Math.round(scr.H * 0.4 - 4 * k), x = Math.round((scr.W - width(WORD) * k) / 2), gone = calm() ? 1.1 : Math.max(0, Math.min(1.1, (t - 1.6) / 1.5)), ready = calm() || whole || t > 3.4;
    if (whole) word(y, k, { us: 1, mom: 1, blink: blinks(t) }); else if (gone >= 1 && ready) word(y, k, { us: 0, mom: 0, phones: 'on', blink: blinks(t) });
    else { scr.text(WORD, x, y, 0, k); scr.melt(x - 1, y - 2, (width(US) + 1) * k, 10 * k, gone, 1); if (gone >= 1) scr.art(figure({ phones: 'on' }), x + Math.round((width(US) + 1) * k / 2) - 1, y + 7 * k - 1, 0); }
    if (ready && !quiet && (t % 1.5 < 1.05 || calm())) middle(go, Math.round(scr.H * 0.72), 1);
  };
  /** Сколько виден рисунок: столько, чтобы успеть прочитать. */
  const stay = (i) => (i < 0 ? MEET : 3.2 + heft(LIST[i].text) * 0.06);
  c.start = () => { c.i = -1; c.t = 0; };
  c.tick = (dt) => { c.t += dt; if (c.i < LIST.length && c.t > stay(c.i)) { c.i++; c.t = 0; return true; } return false; };
  /** Нажали: дальше. Вернёт true, когда титры кончились. Первую секунду не слушаем: нажимали ещё на реплику. */
  c.next = () => { if (c.i < 0 && c.t < 1.2) return false; if (c.i === LIST.length) return c.t > 0.8; if (c.i < 0 && c.t < 6 && !calm()) c.t = 6; else { c.i++; c.t = 0; } return false; };
  /** Что сейчас на экране, словами: для программ чтения с экрана. */
  c.said = () => (c.i < 0 ? WORD : c.i < LIST.length ? `${LIST[c.i].name}. ${LIST[c.i].text}` : TEXT.thanks.join('. '));
  c.draw = (menu) => {
    scr.blank(true); const t = c.i < 0 && !calm() ? c.t : 99, k = Math.min(size(7, scr.W * 0.78), Math.max(2, Math.floor(scr.H * 0.26 / 9))), y = scr.safe.t + Math.max(26 + AIR - 2 * k, Math.round(scr.H * 0.2) - 4 * k), top = y + 7 * k + 12, low = scr.H - scr.safe.b - 10;
    word(y, k, { us: part(t, 3.6, 1.8), mom: part(t, 1.2, 1.4), blink: blinks(c.t) }); if (c.i < 0) return;
    if (c.i === LIST.length) { const [name, by, bye] = TEXT.thanks, rows = wrap(bye, scr.W - 30), Y = Math.round(top + Math.max(0, (low - top - 62 - rows.length * LINE) * 0.4)); middle(name, Y, 2); middle(by, Y + 22); rows.forEach((r, i) => middle(r, Y + 42 + i * LINE)); if (!menu && c.t > 0.8 && (c.t % 1.5 < 1.05 || calm())) middle(TEXT.over, low - 8); }
    else {
      const { who, name, text } = LIST[c.i], figs = who.map((id) => WHO[id]), rows = wrap(text, Math.min(230, scr.W - 28)), under = 12 + LINE + rows.length * LINE, most = Math.max(...figs.map(tall)), big = low - top - under >= most * 2 + 8 ? 2 : 1, high = most * big, Y = Math.round(top + Math.max(0, (low - top - high - under) * 0.4)), wide = 19 * big;
      figs.forEach((f, i) => stand(f, (scr.W >> 1) + Math.round((i - (figs.length - 1) / 2) * wide), Y + high, big)); middle(name, Y + high + 8); scr.rect((scr.W - width(name)) >> 1, Y + high + 17, width(name), 1, 0); rows.forEach((r, i) => middle(r, Y + high + 12 + LINE + i * LINE));
    }
    const out = c.i < LIST.length ? Math.max(1 - c.t / 0.5, 1 - (stay(c.i) - c.t) / 0.4) : 1 - c.t / 0.5; if (!calm() && out > 0) scr.melt(0, top - 6, scr.W, scr.H - top + 6, out, 1);
  };
  return c;
}
