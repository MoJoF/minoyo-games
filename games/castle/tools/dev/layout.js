import { DEV as T } from './texts.js';

/** Сохраняет расположение панели без данных авторизации. На узком экране работает нижняя шторка.
 * @param {HTMLDialogElement} dialog Панель стенда. @returns {void} */
export function layout(dialog) {
  const key = 'castle:layout';
  let saved = {}, drag;
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; }
  catch { saved = {}; }
  const handle = dialog.querySelector('#handle'), pin = dialog.querySelector('#pin');
  const opacity = dialog.querySelector('#opacity');
  const narrow = matchMedia('(max-width: 650px)');
  const clamp = (n, max) => Math.min(Math.max(0, n), Math.max(0, max));
  const store = () => {
    try { localStorage.setItem(key, JSON.stringify(saved)); }
    catch (error) { console.warn(error.message); }
  };
  const position = () => {
    dialog.classList.toggle('floating', Boolean(saved.free) && !narrow.matches);
    pin.textContent = saved.free ? T.pin : T.unpin;
    if (!dialog.classList.contains('floating')) {
      for (const name of ['left','top','width','height']) dialog.style.removeProperty(name);
      return;
    }
    if (saved.width) dialog.style.width = Math.min(innerWidth, saved.width) + 'px';
    if (saved.height) dialog.style.height = Math.min(innerHeight, saved.height) + 'px';
    dialog.style.left = clamp(saved.x ?? 24, innerWidth - dialog.offsetWidth) + 'px';
    dialog.style.top = clamp(saved.y ?? 24, innerHeight - dialog.offsetHeight) + 'px';
  };
  opacity.value = saved.alpha ?? 100;
  opacity.oninput = event => {
    saved.alpha = opacity.valueAsNumber;
    dialog.style.opacity = saved.alpha / 100;
    if (event && !event.isTrusted) store();
  };
  opacity.oninput();
  opacity.onchange = store;
  pin.onclick = () => { saved.free = !saved.free; position(); store(); };
  handle.onpointerdown = e => {
    if (narrow.matches || e.button !== 0) return;
    const box = dialog.getBoundingClientRect();
    drag = [e.clientX - box.left, e.clientY - box.top];
    handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove = e => {
    if (!drag) return;
    saved.free = true;
    saved.x = e.clientX - drag[0];
    saved.y = e.clientY - drag[1];
    position();
  };
  handle.onlostpointercapture = () => { drag = null; store(); };
  dialog.addEventListener('pointerup', () => {
    if (!dialog.classList.contains('floating')) return;
    saved.width = dialog.offsetWidth;
    saved.height = dialog.offsetHeight;
    store();
  });
  new MutationObserver(() => { if (dialog.open) position(); }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  addEventListener('resize', position);
  position();
}
