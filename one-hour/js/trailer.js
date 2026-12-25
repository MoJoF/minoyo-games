// Трейлер из главного меню: видео поверх игры. Файл большой, поэтому качается только по кнопке.
// Берём его целиком, а не кусками: айфон просит видео кусками, а сайт их не отдаёт. Заодно виден ход загрузки.
import { T } from '../texts.js';

const FILE = 'trailer.mp4', L = T.trailer;

/** box — блок с <video>, <p> и кнопкой «закрыть». shut — что сделать, когда закрыли. */
export function createTrailer(box, shut) {
  const film = box.querySelector('video'), note = box.querySelector('p'), x = box.querySelector('button'); let stop = null, link = '', own = false;
  const tell = (s) => { note.textContent = s; note.hidden = !s; };
  x.setAttribute('aria-label', L.close);
  const play = () => { own = false; film.play().then(() => tell(''), (e) => { if (link && e.name !== 'AbortError') tell(L.tap); }); };   // без касания браузер звук не включает: попросим коснуться
  function close() {
    if (box.hidden) return; stop?.abort(); stop = null; film.pause(); film.removeAttribute('src'); film.load(); if (link) URL.revokeObjectURL(link); link = ''; box.hidden = true; shut();
  }
  async function open(vol) {
    if (!box.hidden) return; box.hidden = false; tell(L.wait); box.focus({ preventScroll: true }); film.volume = vol; film.muted = vol === 0; const mine = stop = new AbortController();
    try {
      const r = await fetch(FILE, { signal: mine.signal }); if (!r.ok) throw new Error(r.status); const all = +r.headers.get('content-length') || 0, parts = []; let got = 0;
      if (r.body?.getReader) { const q = r.body.getReader(); for (;;) { const { done, value } = await q.read(); if (done) break; parts.push(value); got += value.length; if (all && stop === mine) tell(`${L.wait} ${Math.min(99, Math.floor((got / all) * 100))}%`); } } else parts.push(await r.arrayBuffer());
      if (stop !== mine) return; link = URL.createObjectURL(new Blob(parts, { type: 'video/mp4' })); film.src = link; play();
    } catch { if (stop === mine) tell(L.fail); }
  }
  const turn = () => { if (!link) return; if (film.paused) play(); else { film.pause(); own = true; tell(L.pause); } };
  film.addEventListener('ended', close); film.addEventListener('error', () => { if (link) tell(L.fail); });
  film.addEventListener('pause', () => { if (link && !film.ended && !own) tell(L.tap); });   // остановил сам телефон: звонок, другая вкладка
  box.addEventListener('click', (e) => { if (x.contains(e.target)) close(); else turn(); });
  return {
    open, close, get on() { return !box.hidden; }, away() { if (link && !film.paused) film.pause(); },
    /** Кнопки те же, что в меню: взяться — пауза, влево и вправо — перемотка, назад — закрыть. */
    key(k) { if (k === 'back' || k === 'menu') close(); else if (k === 'use') turn(); else if ((k === 'left' || k === 'right') && link) film.currentTime = Math.max(0, Math.min((film.duration || 0) - 0.5, film.currentTime + (k === 'left' ? -5 : 5))); },
  };
}
