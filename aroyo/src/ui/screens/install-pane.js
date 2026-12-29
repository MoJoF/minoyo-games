import { h, refill } from '../dom.js';
import { TEXTS } from '../../texts.js';

const T = TEXTS.install;

export function installPane(ctx) {
  const body = h('div', {}), { installer } = ctx;
  const update = () => refill(body, installer.installed ? h('p', {}, T.done)
    : installer.available ? h('button', { type: 'button', class: 'button', onclick: () => ctx.attempt(() => installer.install()) }, T.button)
      : h('p', {}, installer.ios ? T.ios : T.other));
  return { el: h('section', { class: 'pane' }, h('h2', {}, T.title), body), update };
}
