import { start } from './main.js';
import { monitor } from './dev/network.js';
import { DEV as T } from './dev/texts.js';
import { connect, elapsed } from './dev/clock.js';
import { layout } from './dev/layout.js';
import { graphics } from './dev/graphics.js';

const open = document.createElement('button'), dialog = document.createElement('dialog');
const speeds = [0.25, 0.5, 1, 2, 4];
const factor = n => String(n).replace('.', ',') + '×';
const byId = id => dialog.querySelector('#' + id);
const text = (id, value) => {
  const node = byId(id);
  if (node.textContent !== String(value)) node.textContent = value;
};
open.id = 'debug';
open.textContent = T.open;
dialog.id = 'lab';
dialog.setAttribute('aria-label', T.open);
dialog.innerHTML = `
  <header><strong id="handle" title="${T.drag}">${T.build}</strong>
    <button id="pin">${T.pin}</button><button id="close">${T.close}</button>
  </header>
  <nav><button id="time">${T.time}</button><button id="art">${T.graphics}</button><button id="network">${T.net.title}</button><button id="budget">${T.title}</button></nav>
  <section id="connection" hidden></section>
  <section id="graphics" hidden></section>
  <section id="timing">
    <div class="line"><b id="room"></b><span id="source"></span></div>
    <div class="clocks"><div>${T.clock}<strong id="elapsed"></strong></div><div>${T.tick}<strong id="tick"></strong></div></div>
    <div class="controls"><button id="pause"></button><button id="one">${T.one}</button><button id="ten">${T.ten}</button></div>
    <p id="hint"></p>
    <div class="line"><b>${T.speed}</b><button id="restart">${T.restart}</button></div>
    <div id="rates">${speeds.map(n => `<button data-rate="${n}">${factor(n)}</button>`).join('')}</div>
    <div id="confirm" hidden><p id="question"></p><button id="yes">${T.confirm}</button> <button id="no">${T.cancel}</button></div>
    <div class="stats"><div>${T.queue}<b id="queue"></b></div><div>${T.calc}<b id="calc"></b></div><div>${T.delay}<b id="delay"></b></div></div>
    <div class="line reference"><span id="other"></span><b id="compare"></b></div>
    <button id="journal" aria-expanded="false" aria-controls="history">${T.history}</button>
    <ol id="history" hidden></ol>
    <p id="result" role="status"></p>
  </section>
  <section id="size" hidden><pre id="report" role="status"></pre><button id="refresh">${T.refresh}</button></section>
  <footer><span id="fps"></span><label>${T.opacity}<input id="opacity" type="range" min="50" max="100" step="5" value="100"></label></footer>`;
document.body.append(open, dialog);
layout(dialog);
const match = monitor(byId('connection'),start);
const showScene = graphics(dialog);
const rates = [...dialog.querySelectorAll('[data-rate]')];
byId('journal').onclick = () => {
  const history = byId('history');
  history.hidden = !history.hidden;
  byId('journal').setAttribute('aria-expanded', String(!history.hidden));
  if (!history.children.length) text('history', T.empty);
};
let link, current, lastFocus, frames = 0, since, frame;
const upper = room => room.toUpperCase();
const actions = { pause: T.pause, resume: T.resume, restart: T.restart, speed: T.speed };

/** Обновляет только подтверждённые значения. @param {object} state Текущие снимки. @returns {void} */
function render(state) {
  const { live, other, room, pending, latency } = state;
  current = live;
  const locked = !live || pending;
  text('room', T.room(upper(room || '·')));
  text('source', !live ? T.lost : pending ? T.pending : T.source + ' · ' + (live.paused ? T.paused : T.running));
  text('elapsed', live ? elapsed(live.elapsed_ms) : '—');
  text('tick', live?.tick ?? '—');
  text('pause', live?.paused ? T.resume : T.pause);
  text('hint', live?.paused ? T.pausedHint : T.hint);
  text('queue', live?.queued ?? '—');
  text('calc', live?.tick ? live.calc_ns + T.ns : '—');
  text('delay', latency === null ? '—' : latency + T.ms);
  text('other', T.watch(other ? upper(other.room) : '·'));
  text('compare', other ? T.tick + ' ' + other.tick + ' · ' + factor(other.speed) : '—');
  for (const button of rates) {
    button.setAttribute('aria-pressed', String(live?.speed === Number(button.dataset.rate)));
    button.setAttribute('aria-disabled', String(locked));
  }
  for (const id of ['pause', 'restart', 'yes', 'one', 'ten']) {
    const disabled = locked || (['one', 'ten'].includes(id) && !live?.paused);
    byId(id).setAttribute('aria-disabled', String(disabled));
  }
  if (!live) byId('confirm').hidden = true;
}

/** Показывает последние подтверждения и причины отказа.
 * @param {object} command Запрос. @param {object|null} data Снимок. @param {string} error Код отказа. @returns {void} */
function log(command, data, error) {
  const name = command.op === 'step' ? (command.count === 1 ? T.one : T.ten) : actions[command.op];
  const item = document.createElement('li');
  const value = command.op === 'speed' ? ' ' + factor(data?.speed ?? command.factor) : '';
  item.textContent = name + value + ' · ' + (data ? upper(data.room) + ' · ' + T.tick + ' ' + data.tick : T.errors[error] || T.rejected);
  text('result', item.textContent);
  const list = byId('history');
  if (!list.children.length) list.replaceChildren();
  list.prepend(item);
  if (list.children.length > 10) list.lastChild.remove();
}

/** Пересобирает релиз в памяти. @returns {Promise<void>} */
async function measure() {
  const refresh = byId('refresh');
  if (refresh.ariaBusy === 'true') return;
  refresh.ariaBusy = 'true';
  text('report', T.wait);
  try {
    const response = await fetch('/budget.json', { cache: 'no-store' });
    if (!response.ok) throw Error(response.status);
    text('report', T.summary(await response.json()));
  } catch (error) {
    console.error(error);
    text('report', T.error);
  } finally { refresh.ariaBusy = 'false'; }
}

/** Переключает рабочую вкладку. @param {string} active Ключ вкладки. @returns {void} */
function tab(active) {
  for (const [id,section] of [['time','timing'],['art','graphics'],['network','connection'],['budget','size']]) {
    byId(section).hidden = id !== active;
    byId(id).setAttribute('aria-pressed', String(id === active));
  }
  byId('confirm').hidden = true;
  if (active === 'budget') measure();
  if (active === 'art') showScene();
  if (active === 'network' && !document.querySelector('#world').hidden) document.querySelector('#village').click();
}

/** Замер частоты кадров браузера, отдельно от частоты сервера. @param {number} now Время кадра. @returns {void} */
function count(now) {
  frames++;
  if (now - since >= 1000) {
    text('fps', Math.round(frames * 1000 / (now - since)) + ' FPS');
    frames = 0;
    since = now;
  }
  frame = requestAnimationFrame(count);
}

/** Открывает панель и подписывается на снимки. @returns {void} */
function toggle() {
  if (dialog.open) return dialog.close();
  disconnect();
  lastFocus = document.activeElement;
  open.hidden = true;
  dialog.showModal();
  const active = match.active() ? 'network' : document.querySelector('#world').hidden ? 'time' : 'art';
  tab(active);
  byId(active).focus();
  link = connect(render, log);
  since = performance.now();
  frames = 0;
  text('fps', '— FPS');
  frame = requestAnimationFrame(count);
}
/** Закрывает старую подписку даже при повторном открытии до события close. @returns {void} */
function disconnect() {
  if (!link) return;
  link.close();
  link = null;
  cancelAnimationFrame(frame);
  open.hidden = false;
  (lastFocus === document.body ? open : lastFocus).focus();
}
dialog.onclose = () => { if (!dialog.open) disconnect(); };
byId('close').onclick = () => dialog.close();
for (const id of ['time','art','network','budget']) byId(id).onclick = () => tab(id);
byId('refresh').onclick = measure;
byId('pause').onclick = () => link.send({ op: current?.paused ? 'resume' : 'pause' });
for (const [id, count] of [['one', 1], ['ten', 10]]) {
  byId(id).onclick = () => { if (current?.paused) link.send({ op: 'step', count }); };
}
for (const button of rates) button.onclick = () => link.send({ op: 'speed', factor: Number(button.dataset.rate) });
byId('restart').onclick = () => {
  if (!current) return;
  text('question', T.reset(upper(current.room)));
  byId('confirm').hidden = false;
  byId('no').focus();
};
byId('no').onclick = () => { byId('confirm').hidden = true; byId('restart').focus(); };
byId('yes').onclick = () => { byId('no').click(); link.send({ op: 'restart' }); };
dialog.addEventListener('click', e => {
  if (e.target.getAttribute('aria-disabled') === 'true') e.stopPropagation();
  else if (!e.target.closest('#confirm, #restart')) byId('confirm').hidden = true;
}, true);
open.onclick = toggle;
addEventListener('keydown', e => {
  if (e.key === 'F3') {
    e.preventDefault();
    if (!e.repeat) toggle();
  }
});
