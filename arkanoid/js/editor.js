// --- РЕДАКТОР УРОВНЯ и окно «Уровень друга» ---
import { getBrickProps, IMPOSSIBLE_UNLOCK_HARD_LEVELS } from './config.js';
import { WORLDS } from './levels/index.js';
import {
  EDITOR_COLS, EDITOR_ROWS, MAX_NAME, validateGrid, trimGrid,
  encodeLevel, decodeLevel, extractCode
} from './custom-level.js';
import { settings, isImpossibleUnlocked, hardDoneCount } from './storage.js';
import { startRun, setDifficulty } from './game.js';
import { openOverlay, wakeAudio } from './ui.js';

const $ = (id) => document.getElementById(id);
const DRAFT_KEY = 'arkanoid_editor_draft';
const UNDO_LIMIT = 60;

// Палитра: символ карты, подпись на кнопке, описание
const PALETTE = [
  { ch: '.', label: '⌫', name: 'Ластик' },
  { ch: '1', label: '', name: 'Обычный (цвет по ряду)' },
  { ch: '2', label: '2', name: 'Лёд — 2 удара' },
  { ch: '3', label: '3', name: 'Золото — 3 удара' },
  { ch: 'K', label: '2', name: 'Тёмный — 2 удара' },
  { ch: 'S', label: '', name: 'Сталь — неразрушима' },
  { ch: 'B', label: '💣', name: 'Бомба — взрывает соседей' },
  { ch: 'X', label: '●●', name: 'Мультимяч — +1 мяч' },
  { ch: 'H', label: '⇆', name: 'Движущийся — один в ряду, нужна пустая клетка рядом' },
  { ch: 'E', label: '✚', name: 'Живой — залечивает трещины' },
  { ch: 'I', label: '?', name: 'Невидимый — проявляется от удара' },
  { ch: 'O', label: '◎', name: 'Портал — ставятся парами' },
  { ch: 'L', label: '🔒', name: 'Замок — открывается ключом' },
  { ch: 'Q', label: '🔑', name: 'Ключ — открывает все замки' },
  ...['R', 'A', 'Y', 'J', 'G', 'C', 'U', 'Z', 'V', 'M', 'P', 'T', 'N', 'D', 'W']
    .map(ch => ({ ch, label: '', name: 'Цветной блок' }))
];

const SYMBOLS = Object.fromEntries(PALETTE.map(p => [p.ch, p.label]));

// --- Черновик ---

function emptyRow(cols) {
  return '.'.repeat(cols);
}

function defaultDraft() {
  const cols = 12;
  const rows = Array.from({ length: EDITOR_ROWS }, () => emptyRow(cols));
  rows[1] = '..11111111..';
  rows[2] = '..12222221..';
  rows[3] = '..11111111..';
  return { name: '', theme: 0, cols, rows };
}

function loadDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (d && EDITOR_COLS.includes(d.cols) && Array.isArray(d.rows) && d.rows.length === EDITOR_ROWS &&
        d.rows.every(r => typeof r === 'string' && r.length === d.cols)) {
      return { name: String(d.name || '').slice(0, MAX_NAME), theme: Math.min(WORLDS.length - 1, d.theme | 0), cols: d.cols, rows: d.rows };
    }
  } catch { /* битый черновик — начинаем заново */ }
  return defaultDraft();
}

let draft = null;
let selected = '1';
let mirror = false;
let undoStack = [];

function saveDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* нет места — не страшно */ }
}

function pushUndo() {
  undoStack.push(JSON.stringify(draft));
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
}

function currentLevel() {
  return { name: draft.name.trim() || 'Мой уровень', theme: draft.theme, grid: trimGrid(draft.rows) };
}

// --- Отрисовка клетки ---

function paintCell(el, ch, r) {
  el.className = 'ed-cell';
  el.textContent = '';
  el.style.background = '';
  if (ch === '.') return;
  const props = getBrickProps(ch, r);
  el.classList.add(`ed-${ch === '1' ? 'one' : ch}`);
  if (ch === 'S') el.classList.add('ed-steel');
  else if (ch === 'I') el.classList.add('ed-ghost');
  else el.style.background = props.color;
  el.textContent = SYMBOLS[ch] || '';
}

function renderGrid() {
  const grid = $('edGrid');
  grid.style.gridTemplateColumns = `repeat(${draft.cols}, 1fr)`;
  grid.innerHTML = '';
  draft.rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const cell = document.createElement('div');
      cell.dataset.r = r;
      cell.dataset.c = c;
      paintCell(cell, ch, r);
      grid.appendChild(cell);
    });
  });
}

function cellEl(r, c) {
  return $('edGrid').children[r * draft.cols + c];
}

function setCell(r, c, ch) {
  const row = draft.rows[r];
  if (row[c] === ch) return;
  draft.rows[r] = row.slice(0, c) + ch + row.slice(c + 1);
  paintCell(cellEl(r, c), ch, r);
}

function renderPalette() {
  const box = $('edPalette');
  box.innerHTML = '';
  PALETTE.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ed-swatch';
    btn.title = p.name;
    btn.setAttribute('role', 'radio');
    btn.dataset.ch = p.ch;
    const chip = document.createElement('span');
    paintCell(chip, p.ch, 0);
    chip.classList.add('ed-chip');
    if (p.ch === '.') chip.textContent = p.label;
    btn.appendChild(chip);
    btn.addEventListener('click', () => selectTool(p.ch));
    box.appendChild(btn);
  });
  selectTool(selected);
}

function selectTool(ch) {
  selected = ch;
  document.querySelectorAll('.ed-swatch').forEach(b => {
    const on = b.dataset.ch === ch;
    b.classList.toggle('active', on);
    b.setAttribute('aria-checked', String(on));
  });
  const p = PALETTE.find(x => x.ch === ch);
  $('edPaletteHint').textContent = p ? p.name : '';
}

// --- Проверка и статус ---

function refreshStatus() {
  const errors = validateGrid(currentLevel().grid);
  const status = $('edStatus');
  status.classList.toggle('error', errors.length > 0);
  status.textContent = errors.length ? `⚠️ ${errors.join('\n⚠️ ')}` : '✅ Уровень готов: его можно проверить и отправить.';
  $('edCodeBox').classList.add('hidden'); // код устарел после правки
  return errors;
}

// --- Рисование по сетке (мышь и палец) ---

let stroke = null; // { ch } — чем рисует текущий мазок

function cellFromPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const cell = el && el.closest ? el.closest('.ed-cell') : null;
  if (!cell || !cell.parentElement || cell.parentElement.id !== 'edGrid') return null;
  return { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
}

function paintAt(pos) {
  if (!pos) return;
  setCell(pos.r, pos.c, stroke.ch);
  if (mirror) setCell(pos.r, draft.cols - 1 - pos.c, stroke.ch);
}

function bindGridPainting() {
  const grid = $('edGrid');
  grid.addEventListener('pointerdown', (e) => {
    const pos = cellFromPoint(e.clientX, e.clientY);
    if (!pos) return;
    e.preventDefault();
    pushUndo();
    // Нажали на такой же блок — мазок стирает (удобно исправлять без ластика)
    const ch = draft.rows[pos.r][pos.c] === selected ? '.' : selected;
    stroke = { ch };
    try { grid.setPointerCapture(e.pointerId); } catch { /* не критично */ }
    paintAt(pos);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!stroke) return;
    paintAt(cellFromPoint(e.clientX, e.clientY));
  });
  const end = () => {
    if (!stroke) return;
    stroke = null;
    saveDraft();
    refreshStatus();
  };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
}

// --- Настройки уровня ---

function fillSelects() {
  const theme = $('edTheme');
  theme.innerHTML = '';
  WORLDS.forEach((w, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = `${w.icon} ${w.name}`;
    theme.appendChild(opt);
  });
  const cols = $('edCols');
  cols.innerHTML = '';
  EDITOR_COLS.forEach(n => {
    const opt = document.createElement('option');
    opt.value = n;
    opt.textContent = `${n} блоков`;
    cols.appendChild(opt);
  });
}

function syncInputs() {
  $('edName').value = draft.name;
  $('edTheme').value = String(draft.theme);
  $('edCols').value = String(draft.cols);
  $('edMirror').setAttribute('aria-pressed', String(mirror));
  $('edMirror').classList.toggle('active', mirror);
}

// Смена ширины: рисунок остаётся по центру, лишнее по краям обрезается
function resizeCols(n) {
  if (n === draft.cols) return;
  pushUndo();
  const diff = n - draft.cols;
  const left = Math.trunc(diff / 2);
  draft.rows = draft.rows.map(row => {
    if (diff > 0) return emptyRow(left) + row + emptyRow(diff - left);
    const cut = -left;
    return row.slice(cut, cut + n);
  });
  draft.cols = n;
  saveDraft();
  renderGrid();
  refreshStatus();
}

function applyDraft(d) {
  draft = d;
  saveDraft();
  syncInputs();
  renderGrid();
  refreshStatus();
}

// --- Код ---

function shareLink(code) {
  return `${location.origin}${location.pathname}#level=${code}`;
}

async function copyText(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    // Запасной путь для старых браузеров и http
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
  }
  const old = button.dataset.label || button.textContent;
  button.dataset.label = old;
  button.textContent = ok ? '✅ Скопировано' : '⚠️ Не удалось — выделите и скопируйте';
  setTimeout(() => { button.textContent = old; }, 1800);
}

function makeCode() {
  const errors = refreshStatus();
  if (errors.length) return null;
  const code = encodeLevel(currentLevel());
  $('edCode').value = code;
  $('edCodeBox').classList.remove('hidden');
  $('edShare').classList.toggle('hidden', !navigator.share);
  return code;
}

// --- Открытие редактора ---

export function openEditor() {
  if (!draft) draft = loadDraft();
  syncInputs();
  renderGrid();
  renderPalette();
  refreshStatus();
  openOverlay('editorOverlay');
}

// --- Окно «Уровень друга» ---

let customLevel = null;

function drawPreview(level) {
  const canvas = $('customPreviewCanvas');
  const ctx = canvas.getContext('2d');
  const cols = level.grid[0].length;
  const rows = level.grid.length;
  const gap = 3;
  const w = Math.floor((canvas.width - gap * (cols + 1)) / cols);
  const h = Math.max(6, Math.min(14, Math.floor(w / 2.4)));
  canvas.height = rows * (h + gap) + gap;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  level.grid.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const x = gap + c * (w + gap);
    const y = gap + r * (h + gap);
    if (ch === 'I') {
      ctx.strokeStyle = 'rgba(226,232,240,0.5)';
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = getBrickProps(ch, r).color;
    ctx.fillRect(x, y, w, h);
  }));
}

function onCustomInput() {
  const text = $('customCode').value;
  const err = $('customError');
  customLevel = null;
  $('customPreview').classList.add('hidden');
  if (!text.trim()) {
    err.textContent = '';
  } else {
    try {
      customLevel = decodeLevel(text);
      err.textContent = '';
      const world = WORLDS[customLevel.theme];
      $('customName').textContent = `«${customLevel.name}»`;
      $('customInfo').textContent = `Тема: ${world.icon} ${world.name} · ${customLevel.grid[0].length}×${customLevel.grid.length}`;
      $('customPreview').classList.remove('hidden');
      drawPreview(customLevel);
    } catch (e) {
      err.textContent = `⚠️ ${e.message}`;
    }
  }
  $('customPlay').disabled = !customLevel;
  $('customEdit').disabled = !customLevel;
}

function refreshCustomDifficulty() {
  const box = $('customOverlay');
  box.querySelector('.diff-hint').textContent = '';
  const imp = box.querySelector('.diff-btn[data-diff="impossible"]');
  const unlocked = isImpossibleUnlocked();
  imp.classList.toggle('locked', !unlocked);
  imp.querySelector('.diff-info').textContent = unlocked
    ? '2 мяча · ❤ · 2.0x'
    : `🔒 ${Math.min(hardDoneCount(), IMPOSSIBLE_UNLOCK_HARD_LEVELS)}/${IMPOSSIBLE_UNLOCK_HARD_LEVELS}`;
  setDifficulty(settings.difficulty); // подсветка выбранной кнопки
}

export function openCustom(prefill = '') {
  if (prefill) $('customCode').value = prefill;
  refreshCustomDifficulty();
  onCustomInput();
  openOverlay('customOverlay');
}

// Ссылка вида …/arkanoid/#level=ARK-… открывает уровень друга сразу
export function openCustomFromHash() {
  const m = location.hash.match(/level=(ARK-[A-Za-z0-9_-]+)/);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  openCustom(m[1]);
  return true;
}

// --- Кнопки ---

export function bindEditor() {
  fillSelects();
  bindGridPainting();

  $('edName').addEventListener('input', (e) => {
    draft.name = e.target.value.slice(0, MAX_NAME);
    saveDraft();
    $('edCodeBox').classList.add('hidden');
  });
  $('edTheme').addEventListener('change', (e) => {
    draft.theme = Number(e.target.value) || 0;
    saveDraft();
    $('edCodeBox').classList.add('hidden');
  });
  $('edCols').addEventListener('change', (e) => resizeCols(Number(e.target.value)));

  $('edUndo').addEventListener('click', () => {
    const prev = undoStack.pop();
    if (prev) applyDraft(JSON.parse(prev));
  });
  $('edMirror').addEventListener('click', () => {
    mirror = !mirror;
    syncInputs();
  });
  $('edClear').addEventListener('click', () => {
    pushUndo();
    applyDraft({ ...draft, rows: draft.rows.map(() => emptyRow(draft.cols)) });
  });

  $('edTest').addEventListener('click', () => {
    wakeAudio();
    if (refreshStatus().length) return;
    const level = currentLevel();
    startRun('custom', { custom: { ...level, code: encodeLevel(level) }, test: true });
  });
  $('edMakeCode').addEventListener('click', () => {
    if (makeCode()) $('edCode').select();
  });
  $('edCopyCode').addEventListener('click', (e) => copyText($('edCode').value, e.currentTarget));
  $('edCopyLink').addEventListener('click', (e) => copyText(shareLink($('edCode').value), e.currentTarget));
  $('edShare').addEventListener('click', () => {
    const code = $('edCode').value;
    const name = currentLevel().name;
    navigator.share({
      title: `Арканоид: «${name}»`,
      text: `Сможешь пройти мой уровень «${name}» в Арканоиде? Код: ${code}`,
      url: shareLink(code)
    }).catch(() => { /* пользователь закрыл окно */ });
  });

  $('customCode').addEventListener('input', onCustomInput);
  const paste = $('customPaste');
  if (!navigator.clipboard || !navigator.clipboard.readText) paste.classList.add('hidden');
  paste.addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      $('customCode').value = extractCode(text) || text;
      onCustomInput();
    } catch {
      $('customError').textContent = '⚠️ Браузер не дал прочитать буфер. Вставьте код вручную (долгое нажатие → Вставить).';
    }
  });
  $('customPlay').addEventListener('click', () => {
    if (!customLevel) return;
    wakeAudio();
    startRun('custom', { custom: customLevel });
  });
  $('customEdit').addEventListener('click', () => {
    if (!customLevel) return;
    const cols = customLevel.grid[0].length;
    const fitCols = EDITOR_COLS.find(n => n >= cols) || EDITOR_COLS[EDITOR_COLS.length - 1];
    const pad = fitCols - cols;
    const rows = customLevel.grid.map(row => emptyRow(Math.floor(pad / 2)) + row + emptyRow(pad - Math.floor(pad / 2)));
    while (rows.length < EDITOR_ROWS) rows.push(emptyRow(fitCols));
    if (!draft) draft = loadDraft();
    pushUndo();
    draft = { name: customLevel.name, theme: customLevel.theme, cols: fitCols, rows };
    saveDraft();
    openEditor();
  });
}
