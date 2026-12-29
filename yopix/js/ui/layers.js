// Панель «Слои»: список сверху вниз, видимость, замок, непрозрачность.
import { t } from '../i18n.js';
import { actionKey, el, icon } from './dom.js';
import { createPanel } from './panel.js';

const KEYS = ['newLayer', 'duplicateLayer', 'mergeDown', 'layerUp', 'layerDown', 'layerSettings', 'deleteLayer'];

export function createLayers({ bus, session, actions, current, renderer }) {
  const list = el('ul.layers', { role: 'listbox', 'aria-label': t('panels.layers') }), keys = KEYS.map((id) => actionKey(actions, id));
  const opacity = el('input', { type: 'range', min: 0, max: 255, 'aria-label': t('layers.opacity') }), percent = el('output');
  const change = () => [{ type: 'set_layer', layer: current().layer, opacity: Number(opacity.value) }];
  const showPercent = () => { percent.textContent = `${Math.round((opacity.value / 255) * 100)}%`; };
  opacity.oninput = () => { showPercent(); renderer.preview(current().preview(change(), current().canvas)); };
  opacity.onchange = () => { renderer.preview(null); current().run(change()); };
  const panel = createPanel(session, 'layers', el('label.option', {}, el('span', { textContent: t('layers.opacity') }), opacity, percent), list, el('div.panel-keys', {}, ...keys.map((made) => made.node)));

  /** Маленький переключатель в строке: глаз или замок. */
  const toggle = (layer, field, on, off) => el('button.mini', {
    type: 'button', title: t(`layers.${layer[field] ? on : off}`), 'aria-label': `${t(`layers.${layer[field] ? on : off}`)}: ${layer.name}`,
    onclick: (event) => { event.stopPropagation(); current().run([{ type: 'set_layer', layer: layer.id, [field]: !layer[field] }]); },
  }, icon(layer[field] ? on : off));

  function update() {
    const project = current(), layer = project?.info.layers.find((one) => one.id === project.layer);
    list.replaceChildren(...(project?.info.layers.toReversed() ?? []).map((one) => el(`li.layer${one.id === project.layer ? '.chosen' : ''}${one.visible ? '' : '.unseen'}`, {
      role: 'option', 'aria-selected': String(one.id === project.layer), onclick: () => project.select({ layer: one.id }), ondblclick: () => actions.run('layerSettings'),
    }, toggle(one, 'visible', 'eye', 'eyeOff'), el('span', { textContent: one.name }), toggle(one, 'locked', 'lock', 'unlock'))));
    list.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' });
    opacity.disabled = !layer;
    opacity.value = layer?.opacity ?? 255;
    showPercent();
    keys.forEach((made) => made.update());
  }
  for (const event of ['project:opened', 'project:changed', 'project:cursor']) bus.on(event, update);
  return panel;
}
