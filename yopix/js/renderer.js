// Холст: показывает собранный ядром кадр и поверх него сетку, рамку и курсор. Документ не меняет.
import { outlineOf } from './shapes.js';
import { checkSize, tileCorners, visibleCells } from './view.js';

const GRID_FROM = 8;         // сетка видна, когда пиксель рисунка не меньше этого, в CSS-пикселях
const COLORS = { check: ['#cfd3b4', '#bcc19c'], edge: '#29361f', grid: '#29361f2e', cursor: ['#29361f', '#fff6da'] };

const ANTS = 180;            // шаг бегущей рамки выделения, мс

const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

/** Рисует текущий кадр проекта на canvas. Перерисовка одна на кадр экрана, сколько бы раз её ни попросили. */
export class Renderer {
  #canvas; #c; #picture = null; #c2; #project = null; #shown = null; #asked = false; #check = null; #session; #lines = []; #selection = null; #trial; #film = null;

  constructor(canvas, session) {
    this.#canvas = canvas;
    this.#session = session;
    this.#c = canvas.getContext('2d');
    this.cell = null;        // пиксель под курсором
    this.cursorSize = [1, 1];   // ширина и высота кисти
    this.overlays = [];      // функции (c, project, dpr), которые рисуют поверх: выделение, направляющие
    this.underlays = [];     // функции (c, project), которые рисуют под кадром: соседние кадры
  }

  get size() {
    return { width: this.#canvas.width, height: this.#canvas.height };
  }

  /** Размер холста в точках экрана. */
  resize(width, height) {
    if (this.#canvas.width === width && this.#canvas.height === height) return;
    Object.assign(this.#canvas, { width, height });
    this.draw();   // сразу: пустой холст мигнул бы
  }

  /** Показывает другой проект или другой кадр целиком. */
  show(project) {
    this.#project = project;
    this.#shown = null;
    if (project) {
      const { width, height } = project.canvas;
      if (this.#picture?.width !== width || this.#picture?.height !== height) {
        this.#picture = makeCanvas(width, height);
        this.#c2 = this.#picture.getContext('2d', { willReadFrequently: true });
      }
      this.#compose(project.canvas);
    }
    this.request();
  }

  /** Пересобирает только указанные области текущего кадра. */
  update(areas) {
    this.#shown = null;
    for (const { rect } of areas.filter((area) => area.frame === this.#project.frame)) this.#compose(rect);
    this.request();
  }

  /** Показывает незаконченный мазок; null убирает его. */
  preview(picture) {
    if (this.#shown) this.#compose(this.#shown);
    this.#shown = picture?.rect ?? null;
    if (picture) this.#put(picture.pixels, picture.rect);
    this.request();
  }

  /** Показывает готовую картинку вместо текущего кадра: так идёт анимация. null возвращает обычный вид. */
  film(picture) {
    this.#film = picture;
    this.request();
  }

  /** Рамка выделения во время выбора: отрезки или null; undefined возвращает настоящее выделение проекта. */
  showSelection(runs) {
    this.#trial = runs;
    this.request();
  }

  /** Просит перерисовать экран в следующем кадре. */
  request() {
    if (this.#asked) return;
    this.#asked = true;
    requestAnimationFrame(() => { this.#asked = false; this.draw(); });
  }

  draw() {
    const c = this.#c, project = this.#project, screen = this.size;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, screen.width, screen.height);
    if (!project?.view) return;
    const { view, canvas } = project, dpr = devicePixelRatio || 1, seen = visibleCells(view, screen, canvas);
    const width = canvas.width * view.zoom, height = canvas.height * view.zoom, copies = tileCorners(view, screen, canvas, this.#session.options);
    const edge = Math.max(1, Math.round((copies.length ? 1 : 3) * dpr));
    c.imageSmoothingEnabled = view.zoom < 1;
    for (const [x, y] of copies) {
      c.setTransform(1, 0, 0, 1, view.x + x * view.zoom, view.y + y * view.zoom);
      c.fillStyle = this.#checker(checkSize(view.zoom, dpr));
      c.fillRect(0, 0, width, height);
      c.drawImage(this.#film ?? this.#picture, 0, 0, width, height);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = COLORS.edge;
    c.fillRect(view.x - edge, view.y, width + edge * 2, height);
    c.fillRect(view.x, view.y - edge, width, height + edge * 2);
    c.setTransform(1, 0, 0, 1, view.x, view.y);
    c.fillStyle = this.#checker(checkSize(view.zoom, dpr));
    c.fillRect(0, 0, width, height);
    if (!seen) return;
    const part = [seen.x, seen.y, seen.width, seen.height], place = part.map((n) => n * view.zoom);
    if (this.#film) {
      c.drawImage(this.#film, ...part, ...place);
      return;
    }
    for (const under of this.underlays) under(c, project, part, place);
    c.drawImage(this.#picture, ...part, ...place);
    if (this.#session.get('grid') && view.zoom >= GRID_FROM * dpr) this.#grid(seen, view.zoom, dpr);
    for (const over of this.overlays) over(c, project, dpr);
    this.#ants(this.#trial === undefined ? project.selection.runs : this.#trial, view.zoom, dpr);
    if (this.cell) this.#cursor(this.cell, view.zoom, dpr);
  }

  #compose(rect) {
    this.#put(this.#project.compose(this.#project.frame, rect), rect);
  }

  #put(pixels, { x, y, width, height }) {
    this.#c2.putImageData(new ImageData(pixels, width, height), x, y);
  }

  #checker(size) {
    if (this.#check?.size !== size) {
      const tile = makeCanvas(size * 2, size * 2), c = tile.getContext('2d');
      c.fillStyle = COLORS.check[0];
      c.fillRect(0, 0, size * 2, size * 2);
      c.fillStyle = COLORS.check[1];
      c.fillRect(0, 0, size, size);
      c.fillRect(size, size, size, size);
      this.#check = { size, pattern: this.#c.createPattern(tile, 'repeat') };
    }
    return this.#check.pattern;
  }

  #grid({ x, y, width, height }, zoom, dpr) {
    const c = this.#c, line = Math.max(1, Math.round(dpr / 2));
    c.fillStyle = COLORS.grid;
    for (let i = x + 1; i < x + width; i++) c.fillRect(i * zoom, y * zoom, line, height * zoom);
    for (let i = y + 1; i < y + height; i++) c.fillRect(x * zoom, i * zoom, width * zoom, line);
  }

  /** Бегущая рамка вокруг выделения. Пока она есть, холст перерисовывается сам. */
  #ants(runs, zoom, dpr) {
    if (runs !== this.#selection) {
      this.#selection = runs;
      this.#lines = runs ? outlineOf(runs) : [];
    }
    if (!this.#lines.length) return;
    const c = this.#c, dash = 4 * dpr, line = Math.max(1, Math.round(dpr)), shift = Math.floor(performance.now() / ANTS) % 8;
    c.beginPath();
    for (const [ax, ay, bx, by] of this.#lines) {
      c.moveTo(ax * zoom, ay * zoom);
      c.lineTo(bx * zoom, by * zoom);
    }
    c.lineWidth = line;
    c.strokeStyle = COLORS.cursor[1];
    c.stroke();
    c.setLineDash([dash, dash]);
    c.lineDashOffset = -shift * dpr;
    c.strokeStyle = COLORS.cursor[0];
    c.stroke();
    c.setLineDash([]);
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => this.request(), ANTS);
  }

  #cursor([cellX, cellY], zoom, dpr) {
    const c = this.#c, line = Math.max(1, Math.round(dpr)), [wide, high] = this.cursorSize, [x, y] = [cellX - Math.floor(wide / 2), cellY - Math.floor(high / 2)];
    COLORS.cursor.forEach((color, i) => {
      const out = line * (i ? 0 : 1);
      c.strokeStyle = color;
      c.lineWidth = line;
      c.strokeRect(x * zoom - out + line / 2, y * zoom - out + line / 2, zoom * wide + out * 2 - line, zoom * high + out * 2 - line);
    });
  }
}
