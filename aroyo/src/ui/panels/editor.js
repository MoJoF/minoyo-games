// Плавающая панель редактора. Одна на всё приложение; про список заметок и AR не знает.

import { h, refill, select } from '../dom.js';
import { icon } from '../icons.js';
import { TEXTS } from '../../texts.js';
import { safeUrl } from '../../data/schema.js';
import { EditorSession } from '../../features/notes/editor-session.js';
import { ImageError, prepareImage } from '../../features/notes/image.js';
import { categoriesDialog, colorPicker, confirmDialog, hideToast, toast } from '../components/dialogs.js';
import { checklistEditor } from './checklist-editor.js';

const T = TEXTS.editor, SWIPE = 40;
const byName = (rows) => [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map((row) => [row.id, row.name]);
const date = (time) => new Date(time).toLocaleString('ru', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export class EditorPanel {
  #library; #attempt; #onClosed; #session = null; #imageUrl = null; #opening = 0; #failed = false;
  #body = h('div', { class: 'editor-body' }); #status = h('span', { class: 'editor-status', role: 'status' }); #star; #sizeButton; #links = h('div', { class: 'editor-links' }); #dates = h('p', { class: 'muted' }); #archive;

  /** @param {{library: object, attempt: Function, onClosed: (noteId: string) => void}} options */
  constructor({ library, attempt, onClosed }) {
    this.#library = library; this.#attempt = attempt; this.#onClosed = onClosed;
    this.#star = h('button', { type: 'button', class: 'icon-button star', onclick: () => this.toggleFavorite() }, icon('star'));
    this.#sizeButton = h('button', { type: 'button', class: 'icon-button', onclick: () => this.#resize(this.el.dataset.size !== 'full') });
    this.#archive = h('button', { type: 'button', class: 'button', onclick: () => this.#toggleArchive() });
    this.el = h('section', { class: 'editor', role: 'dialog', 'aria-label': T.label, tabindex: -1, hidden: true, onkeydown: (event) => { if (event.key === 'Escape' && !event.defaultPrevented) this.close(); } },
      this.#grip(),
      h('header', { class: 'editor-head' }, this.#star, this.#sizeButton, this.#status, h('button', { type: 'button', class: 'button primary', onclick: () => this.close() }, T.done)),
      this.#body);
    library.subscribe(() => { if (this.#session) this.#showLinks(); });
    this.#followKeyboard();
  }

  get noteId() { return this.#session?.note.id ?? null; }

  /** Открывает заметку. Прежняя сначала сохраняется. @returns {Promise<boolean>} */
  async open(note, { isNew = false } = {}) {
    const turn = this.#opening += 1;
    if (this.#session && !await this.#session.close()) { toast(TEXTS.errors.save); return false; }
    const attachment = note.attachmentId ? await this.#library.attachment(note.attachmentId) : null;
    if (turn !== this.#opening) return false;   // пока читали картинку, открыли другую
    this.#session = new EditorSession({ note, isNew, attachment, save: (n, a) => this.#library.saveNote(n, a), remove: (id) => this.#library.removeNote(id), onStatus: (status, error) => this.#showStatus(status, error) });
    this.#build(attachment);
    this.el.hidden = false; this.#resize(matchMedia('(min-width: 900px)').matches);
    this.el.scrollTop = 0; this.#body.scrollTop = 0;
    if (isNew) this.#body.querySelector('[data-first]')?.focus(); else this.el.focus({ preventScroll: true });
    return true;
  }

  /** @returns {Promise<boolean>} false — сохранить не удалось, панель осталась открытой */
  async close() {
    if (!this.#session) return true;
    if (!await this.#session.close()) return false;
    this.#hide();
    return true;
  }

  /** Дописывает несохранённое: вызывается, когда вкладку прячут. */
  flush() { return this.#session?.flush(); }

  toggleFavorite() {
    this.#session.update({ isFavorite: !this.#session.note.isFavorite }, { touch: false }); this.#showFlags();
  }

  #toggleArchive() { this.#session.update({ isArchived: !this.#session.note.isArchived }, { touch: false }); this.#showFlags(); }

  async #revert() {
    const session = this.#session;
    if (session.hasChanges && !await confirmDialog({ title: T.revertTitle, text: session.isNew ? T.revertNewText : T.revertText, action: T.revertAction, cancel: T.keep })) return;
    if (await session.revert()) this.#hide();
  }

  async #removeNote() {
    const session = this.#session;
    if (await confirmDialog({ title: T.removeTitle, text: T.removeText, action: TEXTS.common.delete }) && await session.remove()) this.#hide();
  }

  #hide() {
    const { id } = this.#session.note;
    this.#session = null; this.el.hidden = true; this.#body.replaceChildren(); this.#setImage(null);
    this.#onClosed(id);
  }

  // ---------- вид ----------

  #build(attachment) {
    const { note } = this.#session, update = (patch) => this.#session.update(patch);
    const title = h('input', { type: 'text', class: 'editor-title', placeholder: T.title, 'aria-label': T.title, value: note.title, maxlength: 300, autocomplete: 'off', oninput: () => update({ title: title.value }) });
    const label = note.type === 'text' ? T.text : TEXTS.common.description;
    const content = h('textarea', { class: 'editor-text', rows: note.type === 'text' ? 5 : 2, placeholder: note.type === 'text' ? T.textPlaceholder : T.descriptionPlaceholder, 'aria-label': label, value: note.content, oninput: () => { update({ content: content.value }); this.#grow(content); } });
    const kind = {
      text: () => content,
      checklist: () => checklistEditor(note.items, (items) => update({ items })),
      image: () => [this.#imageField(attachment), content],
      link: () => [this.#linkField(note), content],
    }[note.type]();
    this.el.style.setProperty('--c', note.color);
    refill(this.#body, title, kind,
      h('div', { class: 'editor-details' },
        colorPicker(note.color, (color) => { update({ color }); this.el.style.setProperty('--c', color); }), this.#links, this.#dates,
        h('div', { class: 'editor-actions' },
          h('button', { type: 'button', class: 'button', onclick: () => this.#revert() }, icon('undo'), T.revert), this.#archive,
          h('button', { type: 'button', class: 'button danger', onclick: () => this.#removeNote() }, icon('trash'), TEXTS.common.delete))));
    ({ text: content, checklist: title, image: title, link: this.#body.querySelector('[type="url"]') })[note.type].dataset.first = '';
    this.#showLinks(); this.#showFlags(); this.#showStatus('idle');
    this.#dates.textContent = this.#session.isNew ? '' : `${T.created}: ${date(note.createdAt)}. ${T.updated}: ${date(note.updatedAt)}.`;
    requestAnimationFrame(() => this.#grow(content));
  }

  /** Высота поля по тексту там, где браузер не умеет field-sizing. */
  #grow(area) { if (!CSS.supports('field-sizing', 'content')) { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; } }

  #showLinks() {
    const { note } = this.#session, none = ['', TEXTS.common.none], set = (field) => (value) => this.#session.update({ [field]: value || null });
    refill(this.#links,
      h('label', { class: 'field' }, h('span', {}, T.space), select(T.space, [none, ...byName(this.#library.spaces)], this.#library.spaces.has(note.spaceId) ? note.spaceId : '', set('spaceId'), { 'data-key': 'space' })),
      h('label', { class: 'field' }, h('span', {}, T.category), select(T.category, [none, ...byName(this.#library.categories)], this.#library.categories.has(note.categoryId) ? note.categoryId : '', set('categoryId'), { 'data-key': 'category' })),
      h('button', { type: 'button', class: 'icon-button', dataset: { key: 'manage' }, 'aria-label': TEXTS.notes.manage, title: TEXTS.notes.manage, onclick: () => categoriesDialog(this.#library, this.#attempt) }, icon('edit')));
  }

  #showFlags() {
    const { isFavorite, isArchived } = this.#session.note;
    this.#star.setAttribute('aria-pressed', String(isFavorite)); this.#star.setAttribute('aria-label', isFavorite ? TEXTS.card.unfavorite : TEXTS.card.favorite);
    this.#archive.replaceChildren(icon('archive'), isArchived ? T.unarchive : T.archive);
  }

  #showStatus(status, error) {
    if (error) { console.error('Заметка не сохранилась', error); toast(error.name === 'QuotaExceededError' ? TEXTS.errors.full : TEXTS.errors.save); }
    if (status === 'saved' && this.#failed) hideToast();   // ошибка уже не актуальна
    if (status === 'saved' || status === 'error') this.#failed = status === 'error';
    this.#status.dataset.status = status;
    this.#status.replaceChildren(T.status[status], ...(status === 'error' ? [' ', h('button', { type: 'button', class: 'link-button', onclick: () => this.#session.flush() }, T.retry)] : []));
  }

  #linkField(note) {
    const open = h('a', { class: 'button', target: '_blank', rel: 'noopener noreferrer' }, icon('open'), T.openLink), hint = h('p', { class: 'hint' }, T.badUrl);
    const input = h('input', { type: 'url', inputmode: 'url', placeholder: T.urlPlaceholder, 'aria-label': T.url, value: note.url, maxlength: 4000, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: () => { this.#session.update({ url: input.value }); show(); } });
    const show = () => { const url = safeUrl(input.value); open.hidden = !url; hint.hidden = Boolean(url) || !input.value.trim(); if (url) open.href = url; else open.removeAttribute('href'); };
    show();
    return h('div', { class: 'link-field' }, input, open, hint);
  }

  #imageField(attachment) {
    const session = this.#session, img = h('img', { class: 'editor-image', alt: '' }), caption = h('span', {}, attachment ? T.changeImage : T.pickImage);
    const show = (blob) => { this.#setImage(blob); img.hidden = !blob; if (blob) img.src = this.#imageUrl; };
    const input = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', onchange: async () => {
      const [file] = input.files; input.value = ''; if (!file) return;
      caption.textContent = T.imageLoading; input.disabled = true;
      try {
        const next = await prepareImage(file, session.note.id);
        if (this.#session !== session) return;   // заметку успели закрыть
        session.update({ attachmentId: next.id }, { attachment: next }); show(next.blob);
      } catch (error) {
        console.error('Картинка не подошла', error); toast(TEXTS.errors[error instanceof ImageError ? error.code : 'action']);
      } finally {
        input.disabled = false; caption.textContent = session.note.attachmentId ? T.changeImage : T.pickImage;
      }
    } });
    show(attachment?.blob ?? null);
    return h('div', { class: 'image-field' }, img, h('label', { class: 'button' }, input, icon('image'), caption));
  }

  #setImage(blob) {
    if (this.#imageUrl) URL.revokeObjectURL(this.#imageUrl);
    this.#imageUrl = blob ? URL.createObjectURL(blob) : null;
  }

  // ---------- размер и клавиатура ----------

  #resize(full) {
    this.el.dataset.size = full ? 'full' : 'compact';
    const label = full ? T.collapse : T.expand;
    this.#sizeButton.replaceChildren(icon(full ? 'down' : 'up')); this.#sizeButton.setAttribute('aria-label', label); this.#sizeButton.setAttribute('aria-expanded', String(full)); this.#sizeButton.title = label;
  }

  /** Полоска сверху: потянуть вверх — развернуть, вниз — свернуть, ещё раз вниз — закрыть. Кнопки делают то же самое. */
  #grip() {
    let from = null;
    return h('div', { class: 'editor-grip', 'aria-hidden': 'true',
      onpointerdown: (event) => { from = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); },
      onpointercancel: () => { from = null; },
      onpointerup: (event) => {
        if (from === null) return;
        const shift = event.clientY - from, full = this.el.dataset.size === 'full'; from = null;
        if (shift > SWIPE && !full) this.close(); else if (shift < -SWIPE || Math.abs(shift) <= SWIPE) this.#resize(shift < -SWIPE || !full); else this.#resize(false);
      } });
  }

  /** Держит панель над экранной клавиатурой: iOS не уменьшает страницу, а накрывает её. */
  #followKeyboard() {
    const view = window.visualViewport; if (!view) return;
    const place = () => {
      const covered = view.scale > 1.01 ? 0 : Math.max(0, innerHeight - view.height - view.offsetTop);
      this.el.style.setProperty('--keyboard', `${Math.round(covered)}px`); this.el.style.setProperty('--visible', `${Math.round(view.height)}px`);
    };
    view.addEventListener('resize', place); view.addEventListener('scroll', place); place();
  }
}
