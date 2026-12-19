/* ============================================================================
   МОНОПОЛИЯ — HTML-поле ввода поверх холста
   Модуль вынесен из index.html; порядок зависимостей — в js/main.js.
   ============================================================================ */

import { canvas } from './engine.js';
import { invalidate } from './state.js';
/* ---------------------------- HTML text field over the canvas ---------------------------- */
export const fieldEl = document.getElementById('field');
export let fieldEdit = null;   // {max, upper, onInput, onClose}

export function placeField(r) {
  const cr = canvas.getBoundingClientRect();
  fieldEl.style.left = Math.round(cr.left + offX + r.x * scale) + 'px';
  fieldEl.style.top = Math.round(cr.top + offY + r.y * scale) + 'px';
  fieldEl.style.width = Math.max(60, Math.round(r.w * scale)) + 'px';
  fieldEl.style.height = Math.round(r.h * scale) + 'px';
  fieldEl.style.fontSize = Math.max(13, Math.round(r.h * scale * 0.42)) + 'px';
}
export function openField(r, value, opts) {
  closeField();
  fieldEdit = opts || {};
  fieldEl.maxLength = fieldEdit.max || 16;
  fieldEl.value = String(value == null ? '' : value);
  placeField(r);
  fieldEl.style.display = 'block';
  try { fieldEl.focus({ preventScroll: true }); fieldEl.select(); } catch (e) { fieldEl.focus(); }
}
export function closeField() {
  if (!fieldEdit) return;
  const ed = fieldEdit;
  fieldEdit = null;
  fieldEl.style.display = 'none';
  if (ed.onClose) { try { ed.onClose(fieldEl.value); } catch (e) { /* ignore */ } }
}
fieldEl.addEventListener('input', () => {
  if (!fieldEdit) return;
  let v = fieldEl.value;
  if (fieldEdit.upper) v = v.toUpperCase().replace(/[^A-ZА-Я0-9]/g, '');
  v = v.slice(0, fieldEdit.max || 16);
  if (v !== fieldEl.value) fieldEl.value = v;
  if (fieldEdit.onInput) fieldEdit.onInput(v);
  invalidate();
});
fieldEl.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); closeField(); }
  else if (e.key === 'Escape') { e.preventDefault(); closeField(); }
});
fieldEl.addEventListener('blur', () => closeField());

