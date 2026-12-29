// Открытые документы и какой из них показан.
import { newId } from './drafts.js';
import { PRESETS, SWAMP } from './palettes.js';
import { Project } from './project.js';

/** Прозрачный номер в палитре индексного документа. */
const TRANSPARENT = 0;

export class Workspace {
  #core; #bus; #drafts; #autosave; #cloud; #mayLose;

  /** @param {{core: object, bus: EventBus, drafts: Drafts | null, autosave: Autosave, cloud: Cloud, mayLose: (project: Project) => Promise<boolean>}} parts mayLose спрашивает, закрыть ли несохранённое */
  constructor({ core, bus, drafts, autosave, cloud, mayLose }) {
    this.#core = core;
    this.#bus = bus;
    this.#drafts = drafts;
    this.#autosave = autosave;
    this.#cloud = cloud;
    this.#mayLose = mayLose;
    this.projects = [];
    this.current = null;
    bus.on('project:changed', ({ outcome }) => { if (outcome.structure) bus.emit('project:list'); });
  }

  /**
   * Создаёт рисунок с одним слоем и показывает его. Пустой в память браузера не попадает, пока в нём ничего нет.
   * @param {{name: string, width: number, height: number, mode: 'rgba' | 'indexed' | 'grayscale', layerName: string}} options
   */
  create({ name, width, height, mode, layerName }) {
    const doc = this.#core.create({
      name, width, height,
      mode: mode === 'indexed' ? { indexed: { transparent: TRANSPARENT } } : mode,
      palette: mode === 'indexed' ? ['#00000000', ...SWAMP] : mode === 'grayscale' ? PRESETS.gray : SWAMP,
      layer: layerName,
    });
    this.#add(new Project(doc, this.#bus, newId()));
  }

  /**
   * Открывает файл новой вкладкой. Бросает CoreError, если файл не годится; открытые рисунки при этом целы.
   * @returns {string[]} чего из файла YoPix не перенял
   */
  open(bytes, options) {
    const doc = this.#core.open(bytes, options), project = new Project(doc, this.#bus, newId());
    if (!project.info.palette.length) project.run([{ type: 'set_palette', colors: SWAMP }]);
    this.#add(project);
    this.#autosave.write(project);
    return doc.lost;
  }

  /** Открывает рисунок с сервера. Если он уже есть в этом браузере, то вместе с правками, которые не успели уйти. */
  async openRemote(id) {
    const known = (await this.#drafts?.list() ?? []).find((draft) => draft.remote?.id === id), open = this.projects.find((project) => project.sync?.id === id);
    if (open) { this.show(open); return 'opened'; }
    if (known) return this.openDraft(known.id);
    const project = new Project(this.#core.open(await this.#cloud.file(id), { name: '', layer: '', cut: null }), this.#bus, newId());
    this.#add(project);
    this.#cloud.link(project, { id, revision: project.info.revision });
    return 'opened';
  }

  /** Кладёт рисунок из файла соседней вкладкой, не показывая её. */
  addCopy(bytes, name) {
    const project = new Project(this.#core.open(bytes, { name, layer: name, cut: null }), this.#bus, newId());
    project.run([{ type: 'rename_sprite', name }]);
    this.projects.push(project);
    this.#drafts?.hold(project.id);
    this.#number();
    this.#autosave.write(project);
    this.#bus.emit('project:list');
  }

  /** Читает файл в документ ядра. */
  reopen(bytes) {
    return this.#core.open(bytes, { name: '', layer: '', cut: null });
  }

  /** Картинка из файла без новой вкладки: первый кадр. null, если она пустая. */
  read(bytes, options) {
    const doc = this.#core.open(bytes, options);
    try {
      return doc.copy(doc.info().frames[0].id, []);
    } finally {
      doc.close();
    }
  }

  /** Весь первый кадр файла, вместе с пустыми краями: { width, height, pixels }. */
  readWhole(bytes, options) {
    const doc = this.#core.open(bytes, options);
    try {
      const { width, height, frames } = doc.info();
      return { width, height, pixels: doc.compose(frames[0].id, { x: 0, y: 0, width, height }) };
    } finally {
      doc.close();
    }
  }

  /**
   * Открывает рисунок из памяти браузера.
   * @returns {Promise<'opened' | 'busy' | 'missing'>} busy, если он открыт в другой вкладке браузера
   */
  async openDraft(id) {
    const open = this.projects.find((project) => project.id === id);
    if (open) { this.show(open); return 'opened'; }
    if (!await this.#drafts.hold(id)) return 'busy';
    const draft = await this.#drafts.get(id);
    if (!draft) { this.#drafts.release(id); return 'missing'; }
    try {
      const project = new Project(this.#readDraft(draft), this.#bus, id);
      this.#add(project);
      if (draft.remote) this.#cloud.link(project, draft.remote);
    } catch (error) {
      this.#drafts.release(id);
      throw error;
    }
    await this.#rememberTabs();
    return 'opened';
  }

  /** Последняя копия, а если она не открывается, то предыдущая. */
  #readDraft({ bytes, previous, name }) {
    try {
      return this.#core.open(bytes, { name, layer: name, cut: null });
    } catch (error) {
      if (!previous) throw error;
      console.error('Последняя копия рисунка не открылась, берём предыдущую', error);
      const doc = this.#core.open(previous, { name, layer: name, cut: null });
      this.#bus.emit('toast:show', { key: 'recovered', bad: true });
      return doc;
    }
  }

  /** Возвращает вкладки прошлого раза. Рисунок, который не открылся, остаётся в списке и остальным не мешает. */
  async restore() {
    const tabs = (await this.#drafts?.list() ?? []).filter((draft) => draft.tab !== null).sort((a, b) => a.tab - b.tab);
    for (const { id, name } of tabs) {
      try {
        await this.openDraft(id);
      } catch (error) {
        console.error(`Рисунок «${name}» не открылся`, error);
        this.#bus.emit('toast:show', { code: error.code, text: error.message, bad: true });
      }
    }
  }

  #add(project) {
    this.projects.push(project);
    this.#drafts?.hold(project.id);
    this.#number();
    this.show(project);
    this.#bus.emit('project:list');
  }

  #number() {
    this.projects.forEach((project, index) => { project.tab = index; });
  }

  async #rememberTabs() {
    this.#number();
    await Promise.all(this.projects.map((project) => this.#drafts?.mark(project.id, { tab: project.tab })));
  }

  show(project) {
    this.current?.selection.commit();
    this.current = project;
    this.#bus.emit('project:opened', { project });
  }

  /** Соседняя вкладка по кругу. */
  step(by) {
    const { projects } = this;
    this.show(projects[(projects.indexOf(this.current) + by + projects.length) % projects.length]);
  }

  /** Закрывает вкладку. Рисунок остаётся в памяти браузера; пустой забывается. */
  async close(project) {
    const at = this.projects.indexOf(project);
    if (at < 0) return;
    project.selection.commit();
    const { saved } = project;
    if (saved === 'waiting' || saved === 'failed') await this.#autosave.write(project);
    if (project.saved === 'failed' && !await this.#mayLose(project)) return;
    this.#autosave.forget(project);
    this.#cloud.forget(project);
    this.projects.splice(this.projects.indexOf(project), 1);
    this.#number();
    if (this.current === project) {
      this.current = null;
      const next = this.projects[Math.min(at, this.projects.length - 1)];
      if (next) this.show(next); else this.#bus.emit('project:empty');
    }
    await this.#drafts?.mark(project.id, { tab: null });
    await this.#rememberTabs();
    this.#drafts?.release(project.id);
    project.close();
    this.#bus.emit('project:list');
  }
}
