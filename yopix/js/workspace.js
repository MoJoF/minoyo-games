// Открытые документы и какой из них показан.
import { SWAMP } from './palettes.js';
import { Project } from './project.js';

/** Прозрачный номер в палитре индексного документа. */
const TRANSPARENT = 0;

export class Workspace {
  #core; #bus;

  constructor(core, bus) {
    this.#core = core;
    this.#bus = bus;
    this.projects = [];
    this.current = null;
  }

  /**
   * Создаёт рисунок с одним слоем и показывает его.
   * @param {{name: string, width: number, height: number, indexed: boolean, layerName: string}} options
   */
  create({ name, width, height, indexed, layerName }) {
    const doc = this.#core.create({
      name, width, height,
      mode: indexed ? { indexed: { transparent: TRANSPARENT } } : 'rgba',
      palette: indexed ? ['#00000000', ...SWAMP] : SWAMP,
      layer: layerName,
    });
    this.add(new Project(doc, this.#bus));
  }

  add(project) {
    this.projects.push(project);
    this.#bus.emit('project:list');
    this.show(project);
  }

  show(project) {
    this.current = project;
    this.#bus.emit('project:opened', { project });
  }
}
