// Окно «Карта памяти»: вынуть сохранение картинкой, вставить обратно, перенести текстом. Общее для Арканоида, The Capture
// и Supermarket Paradise. Окно — просто блок без рамки и заголовка: каждая игра кладёт его в своё меню со своими кнопками.
import { codec } from './code.js';
import { makeCard } from './draw.js';
import { GAMES, HEAVY, gameOf, unseal } from './png.js';
import { TEXT } from './text.js';

const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const low = (t) => t[0].toLowerCase() + t.slice(1);
const el = (tag, name, text = '') => { const e = document.createElement(tag); e.className = name; e.textContent = text; return e; };

/**
 * game — имя из GAMES; look — { cover, size, stripe }: обложка, строка под «КАРТА ПАМЯТИ», цвет полоски;
 * main, side — классы кнопок этой игры; limits — см. codec.
 * words и locale — слова окна и формат даты, если игра говорит не по-русски. words.hand, если есть, — что сказать, когда файл выбирают геймпадом: браузер этого не разрешает.
 * read() — { text, lines, tag } или null, если сохранять нечего: lines — две строки на этикетку, tag — кусочек имени файла.
 * parse(text) — проверенное сохранение или null; about(save) — что на карте, коротко; write(save) — записать, false — не вышло.
 */
export function createCardWindow({ game, look, main, side, limits, read, parse, about, write, words: T = TEXT, locale = 'ru-RU' }) {
  const { toCode, fromCode } = codec(game, limits), root = el('div', 'memcard');
  const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
  const pic = el('img', 'memcard-pic'), how = el('p', 'memcard-how'), status = el('p', 'memcard-status'), file = el('input', ''), box = el('div', 'memcard-box'), code = el('textarea', 'memcard-code');
  pic.width = 600; pic.height = 818; pic.alt = ''; status.setAttribute('role', 'status'); file.type = 'file'; file.hidden = true; box.hidden = true; code.rows = 3; code.spellcheck = false; code.placeholder = T.code; code.setAttribute('aria-label', T.code);
  let card = null, link = '', spare = null, turn = 0;   // card — готовый файл карты, spare — прочитанное сохранение, которое ждёт «да, заменить»
  const told = (t) => { status.textContent = t; };
  const ask = (s) => { spare = s; swap.hidden = !s; };

  const save = button(main, T.save, async () => {
    if (!card) return; if (APPLE && navigator.canShare?.({ files: [card] })) { try { await navigator.share({ files: [card] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = link; a.download = card.name; a.click(); told(T.saved);
  });
  const pick = button(main, T.pick, () => { if (T.hand && navigator.userActivation?.isActive === false) told(T.hand); else file.click(); }), swap = button(main, T.swap, () => { if (spare) land(spare); });
  const by = button(side, T.by, () => { box.hidden = !box.hidden; by.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) box.scrollIntoView({ block: 'nearest' }); });
  const copy = button(side, T.copy, async () => { const now = read(); if (!now) return; const text = code.value = await toCode(now.text); try { await navigator.clipboard.writeText(text); told(T.copied); } catch { code.focus(); code.select(); told(T.byHand); } });
  const load = button(side, T.load, () => take(code.value, T.bad));

  /** Готовим карту заранее: айфон открывает окно «поделиться» только сразу по нажатию. */
  async function print() {
    const mine = ++turn, now = read(); card = null; URL.revokeObjectURL(link); link = ''; pic.removeAttribute('src'); pic.hidden = !now; copy.disabled = !now; save.disabled = true; how.textContent = now ? T.how : T.none; if (!now) return;
    const day = new Date(), stamp = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((k) => String(k).padStart(2, '0')).join('-');
    const made = await makeCard({ kind: T.kind, ...look }, await toCode(now.text), [...now.lines, T.date(day.toLocaleDateString(locale))], `${game.toLowerCase()}-${now.tag}-${stamp}.png`);
    if (mine !== turn) return; card = made; link = URL.createObjectURL(made); pic.src = link; save.disabled = false;
  }
  function land(s) { ask(null); const ok = write(s); code.value = ''; print(); told(ok ? T.done(low(about(s))) : T.closed); }
  /** Код с карты или из поля: записать, а если здесь уже есть сохранение — сначала спросить. */
  async function take(from, wrong) {
    ask(null); const text = await fromCode(from), s = text === null ? null : parse(text), whose = gameOf(from);
    if (!s) told(whose && whose !== game ? T.other(GAMES[whose]) : wrong); else if (!read()) land(s); else { ask(s); told(T.busy(low(about(s)))); swap.focus(); swap.scrollIntoView({ block: 'nearest' }); }
  }
  async function insert(f) { if (!f) return; ask(null); const got = f.size > HEAVY ? { why: 'alien' } : unseal(new Uint8Array(await f.arrayBuffer())); if (got.code) await take(got.code, T.old); else told(T[got.why]); }
  file.onchange = async () => { const f = file.files[0]; await insert(f); file.value = ''; };
  // файл можно бросить в окно; мимо окна — страница не должна уйти
  const shown = () => root.isConnected && root.getClientRects().length > 0;
  addEventListener('dragover', (e) => { if (shown()) e.preventDefault(); }); addEventListener('drop', (e) => { if (!shown()) return; e.preventDefault(); insert(e.dataTransfer.files[0]); });

  swap.hidden = true; by.setAttribute('aria-expanded', 'false'); box.append(code, copy, load); root.append(pic, how, save, pick, file, status, swap, by, box);
  return { root, /** Окно открыли: всё сначала. */ open() { ask(null); told(''); code.value = ''; box.hidden = true; by.setAttribute('aria-expanded', 'false'); print(); } };
}
