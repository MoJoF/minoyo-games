// Панель «Слои»: список сверху вниз, группы, видимость, замок, наложение, непрозрачность.
import { t } from '../i18n.js';
import { ancestorsOf, isSeen, shownLayers } from '../layer-tree.js';
import { actionKey, choice, el, icon } from './dom.js';
import { createPanel } from './panel.js';

/** Режимы наложения, как их знает ядро. */
const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color_dodge', 'color_burn', 'hard_light', 'soft_light', 'difference', 'exclusion',
  'hue', 'saturation', 'color', 'luminosity', 'addition', 'subtract', 'divide'];
const KEYS = ['newLayer', 'newGroup', 'duplicateLayer', 'mergeDown', 'layerUp', 'layerDown', 'layerSettings', 'deleteLayer'];

export function createLayers({ bus, session, actions, current, renderer }) {
  const list = el('ul.layers', { role: 'listbox', 'aria-label': t('panels.layers') }), keys = KEYS.map((id) => actionKey(actions, id));
  const opacity = el('input', { type: 'range', min: 0, max: 255, 'aria-label': t('layers.opacity') }), percent = el('output');
  const change = () => [{ type: 'set_layer', layer: current().layer, opacity: Number(opacity.value) }];
  const showPercent = () => { percent.textContent = `${Math.round((opacity.value / 255) * 100)}%`; };
  opacity.oninput = () => { showPercent(); renderer.preview(current().preview(change(), current().canvas)); };
  opacity.onchange = () => { renderer.preview(null); current().run(change()); };
  const blend = choice('blend', BLENDS.map((name) => [name, t(`blend.${name}`)]), 'normal');
  blend.setAttribute('aria-label', t('blend.title'));
  blend.onchange = () => { current().run([{ type: 'set_layer', layer: current().layer, blend: blend.value }]); blend.blur(); };
  const panel = createPanel(session, 'layers', el('label.option', {}, el('span', { textContent: t('blend.title') }), blend), el('label.option', {}, el('span', { textContent: t('layers.opacity') }), opacity, percent), list, el('div.panel-keys', {}, ...keys.map((made) => made.node)));

  /** Маленький переключатель в строке: глаз или замок. */
  const toggle = (layer, field, on, off) => el('button.mini', {
    type: 'button', title: t(`layers.${layer[field] ? on : off}`), 'aria-label': `${t(`layers.${layer[field] ? on : off}`)}: ${layer.name}`,
    onclick: (event) => { event.stopPropagation(); current().run([{ type: 'set_layer', layer: layer.id, [field]: !layer[field] }]); },
  }, icon(layer[field] ? on : off));

  const fold = (project, group) => el('button.mini', {
    type: 'button', title: t(`layers.${project.folded.has(group.id) ? 'unfold' : 'fold'}`), 'aria-expanded': String(!project.folded.has(group.id)), 'aria-label': `${t('layers.groupTitle')}: ${group.name}`,
    onclick: (event) => { event.stopPropagation(); project.fold(group.id); },
  }, icon(project.folded.has(group.id) ? 'folder' : 'folderOpen'));

  function row(project, layer) {
    const { layers } = project.info, chosen = layer.id === project.layer;
    return el(`li.layer${chosen ? '.chosen' : ''}${isSeen(layers, layer) ? '' : '.unseen'}`, {
      role: 'option', 'aria-selected': String(chosen), style: `--depth:${ancestorsOf(layers, layer).length}`, onclick: () => project.select({ layer: layer.id }), ondblclick: () => actions.run('layerSettings'),
    }, toggle(layer, 'visible', 'eye', 'eyeOff'), layer.kind === 'group' ? fold(project, layer) : null, el('span', { textContent: layer.name }),
    layer.kind === 'tilemap' ? el('i.icon.icon-map', { title: t('layers.tilemap') }) : null, layer.kind === 'reference' ? el('i.icon.icon-reference', { title: t('layers.reference') }) : null, toggle(layer, 'locked', 'lock', 'unlock'));
  }

  /** Прокручивает список к строке. scrollIntoView сдвинул бы и всю колонку панелей. */
  function showRow(line) {
    if (!line) return;
    const frame = list.getBoundingClientRect(), box = line.getBoundingClientRect();
    if (box.top < frame.top) list.scrollTop -= frame.top - box.top; else if (box.bottom > frame.bottom) list.scrollTop += box.bottom - frame.bottom;
  }

  function update() {
    const project = current(), layer = project?.info.layers.find((one) => one.id === project.layer);
    list.replaceChildren(...(project ? shownLayers(project.info.layers, project.folded).toReversed().map((one) => row(project, one)) : []));
    showRow(list.querySelector('.chosen'));
    opacity.disabled = blend.disabled = !layer;
    blend.value = layer?.blend ?? 'normal';
    opacity.value = layer?.opacity ?? 255;
    showPercent();
    keys.forEach((made) => made.update());
  }
  for (const event of ['project:opened', 'project:changed', 'project:cursor', 'project:folded']) bus.on(event, update);
  return panel;
}
