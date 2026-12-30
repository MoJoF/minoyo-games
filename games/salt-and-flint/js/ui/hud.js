// Панели во время матча: запасы, лента событий, стройка, выбранный отряд или здание.
import { BUILDINGS, BUILD_MENU, FORMS, RATIONS, RULES, TABS, UNITS } from '../data/rules.js';
import { foodLasts, foodTotal, housing } from '../sim/economy.js';
import { formationSlots } from '../sim/formation.js';
import { makeCanvas } from '../view/sprites.js';
import { TEXT, named } from '../../texts.js';
import { nextAdvice } from '../play/advice.js';
import { button, captioned, el, icon, reface, thumb } from './dom.js';

const ME = 0, FEED = 3, RARE = ['iron', 'salt', 'grain', 'flour'], TAB_ICON = { works: 'works', food: 'meals', fort: 'fort' };   // RARE видны в запасах, только когда они есть

/**
 * @param {HTMLElement} root - Куда положить панели.
 * @param {object} deps - { match, session, sprites, act, novice }: novice — показывать ли советы, act — действия из main.js (menu, pause, speed, plan, lookAt, focus, ui).
 */
export function createHud(root, { match, session, sprites, act, novice }) {
  const top = el('div', 'hud-top'), left = el('div', 'hud-left'), bottom = el('div', 'hud-bottom'), tip = el('p', 'tip'), advice = el('p', 'advice'), stocks = el('div', 'stocks'), tools = el('div', 'tools'), feed = el('div', 'feed'), map = el('canvas', 'map'), dock = el('div', 'dock'), side = el('div', 'dock-side'), panel = el('div', 'panel'), hint = el('p', 'hint'), still = el('p', 'still', TEXT.hud.stopped);
  feed.setAttribute('role', 'log'); map.setAttribute('aria-label', TEXT.hud.map); map.setAttribute('role', 'img');
  const cells = Object.fromEntries(['food', 'wood', 'stone', ...RARE, 'coins', 'people', 'army'].map((k) => { const box = el('div', `stock ${k}`), n = el('b'), more = el('small'); box.append(icon(k), n, more); box.title = TEXT.stock[k] ?? ''; stocks.append(box); return [k, { box, n, more }]; }));
  const pause = button('pause', TEXT.hud.pause, () => act.pause(), { pic: icon('pause') }), speed = button('speed', '', () => act.speed(1), { title: TEXT.hud.speedLabel }), menu = button('menu', TEXT.hud.menu, () => act.menu(), { pic: icon('menu') });
  tools.append(speed, pause, menu); left.append(stocks, still, advice, feed); top.append(left, tools); advice.hidden = !novice;
  const build = button('build', TEXT.hud.build, () => hud.toggleBuild(), { pic: icon('build'), name: 'big' }), army = button('army', TEXT.hud.army, () => { session.selectArmy(); hud.update(); }, { pic: icon('army'), name: 'big' });
  side.append(build, army); dock.append(side, panel); bottom.append(hint, tip, dock); tip.hidden = true; root.replaceChildren(top, map, bottom);
  let shown = '', live = () => {}, open = false, tab = TABS[0], sure = 0;   // sure — номер здания, которое уже спросили «Точно разобрать?»

  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const cost = (price, times = 1) => { const box = el('span', 'cost'); for (const [what, n] of Object.entries(price)) { const one = el('span', 'price', String(n * times)); one.dataset.what = what; one.dataset.n = n * times; one.prepend(icon(what)); box.append(one); } return box; };
  const poor = () => { const { stock } = match.state.sides[ME]; for (const p of panel.querySelectorAll('.price')) p.classList.toggle('short', stock[p.dataset.what] < Number(p.dataset.n)); };
  function formIcon(form) { const c = makeCanvas(28, 28), g = c.getContext('2d'); c.className = 'thumb'; g.fillStyle = '#b0f8ff'; for (const [x, y] of formationSlots(form, 10)) g.fillRect(Math.round(12.5 + x * 5.5), Math.round(12.5 - y * 5.5), 3, 3); return c; }

  /** Строка с названием кнопки со значком: под курсором, под пальцем или выбранной с геймпада. */
  let pointed = null; const point = (b) => { pointed = b; const name = b?.isConnected && b.getAttribute('aria-label'); tip.hidden = !name; if (name) text(tip, name); };
  const over = (e) => point(e.target.closest('button'));
  dock.addEventListener('pointerover', over); dock.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) over(e); }); dock.addEventListener('pointerout', () => point(dock.querySelector('button:focus-visible'))); dock.addEventListener('focusout', () => point(null));

  /** Сколько жителей ещё идёт в казарму или ждёт очереди. */
  const coming = (b) => b.queue.reduce((a, q) => a + q.left, 0) + match.state.units.filter((u) => u.enlist?.at === b.id).length;

  /** Ряд карточек: не влез — прокручивается пальцем и колесом. */
  const row = (name = '') => { const list = el('div', `cards ${name}`.trim()); list.onwheel = (e) => { list.scrollLeft += e.deltaY || e.deltaX; }; return list; };

  // ---------------------------------------------------------------- виды нижней панели
  const views = {
    build() {
      const list = row();
      const tabs = el('div', 'tabs'); for (const name of TABS) { const b = button(`tab-${name}`, TEXT.tab[name], () => { tab = name; hud.update(); }, { pic: icon(TAB_ICON[name]) }); b.setAttribute('aria-pressed', String(name === tab)); tabs.append(b); } panel.append(tabs);
      BUILD_MENU[tab].forEach((kind, i) => { const img = kind === 'road' ? null : sprites.building(kind, ME), b = button(`plan-${kind}`, TEXT.building[kind], () => { open = false; act.plan(kind); }, { name: 'card', pic: img ? thumb(img, 64) : thumb(sprites.ground, 64, [0, 64, 64, 32]), title: TEXT.info[kind] }); const name = el('span', 'name', TEXT.building[kind]); if (i < 9) name.prepend(el('kbd', '', String(i + 1))); list.append(captioned(b, name, cost(BUILDINGS[kind].cost))); });
      panel.append(list, button('close', TEXT.panel.close, () => { open = false; hud.update(); }, { pic: icon('cancel') })); live = poor;
    },
    plan() {
      const { kind, from } = session.plan, line = BUILDINGS[kind].line, info = el('div', 'info'), why = el('small'); info.append(el('b', '', TEXT.building[kind]), why); panel.append(info);
      const go = button('place', line ? (from ? TEXT.panel.lineTo : TEXT.panel.lineFrom) : TEXT.panel.place, () => { if (line && !from) session.startLine(); else session.commit(line); hud.update(); }, { pic: icon('accept'), name: 'main' });
      if (BUILDINGS[kind].turn) panel.append(button('turn', TEXT.panel.turn, () => { session.turn(); hud.update(); }));
      panel.append(go, button('cancel', TEXT.panel.cancel, () => { session.cancel(); hud.update(); }, { pic: icon('cancel') })); live = () => { const p = session.plan; if (!p) return; const bad = p.cells.some((o) => !o.why) ? null : p.why; text(why, bad ? TEXT.why[bad] : line ? (from ? TEXT.panel.lineTo : TEXT.panel.lineFrom) : TEXT.info[kind]); why.classList.toggle('short', !!bad); };
    },
    squads() {
      const info = el('div', 'info'), name = el('b'), about = el('small'), meter = el('div', 'meter'), fill = el('i'); meter.append(fill); info.append(name, about, meter); panel.append(info);
      if (session.wish) panel.append(button('go', session.wish.kind === 'attack' ? TEXT.panel.hit : TEXT.panel.go, () => { session.give(session.wish); hud.update(); }, { pic: icon(session.wish.kind === 'attack' ? 'attack' : 'move'), name: 'main' }));
      const forms = el('div', 'forms'); for (const form of FORMS) forms.append(button(`form-${form}`, TEXT.form[form], () => { session.form(form); hud.update(); }, { pic: formIcon(form) }));
      panel.append(forms, button('stop', TEXT.panel.stop, () => { session.stop(); hud.update(); }, { pic: icon('stop') }), button('cancel', TEXT.panel.cancel, () => { session.cancel(); hud.update(); }, { pic: icon('cancel') }));
      live = () => {
        const squads = [...session.squads].map((id) => match.squad(id)).filter(Boolean), men = squads.flatMap((q) => match.members(q.id)); if (!men.length) return;
        text(name, squads.length === 1 ? `${TEXT.unit[squads[0].kind]} №${squads[0].no}` : TEXT.panel.squads(squads.length)); const orders = new Set(squads.map((q) => TEXT.order[q.order.t])); text(about, `${TEXT.panel.men(men.length)}${orders.size === 1 ? `, ${[...orders][0]}` : ''}`);
        fill.style.width = `${Math.round((100 * men.reduce((a, u) => a + u.hp, 0)) / men.reduce((a, u) => a + UNITS[u.kind].hp, 0))}%`; for (const b of forms.children) b.setAttribute('aria-pressed', String(squads.every((q) => `form-${q.form}` === b.dataset.key)));
      };
    },
    house() {
      const b = match.building(session.building), rule = BUILDINGS[b.kind], info = el('div', 'info'), about = el('small'), meter = el('div', 'meter'), fill = el('i'); meter.append(fill); info.append(el('b', '', TEXT.building[b.kind]), about, meter); panel.append(info);
      const hires = b.done && rule.hires?.length ? row('hires') : null; if (hires) panel.append(hires);
      if (hires) for (const kind of rule.hires) { const h = button(`hire-${kind}`, TEXT.unit[kind], () => { if (session.hire(kind)) act.ui(); hud.update(); }, { pic: icon(kind), title: TEXT.unitInfo[kind] }); hires.append(captioned(h, el('span', 'name', TEXT.unit[kind]), cost(UNITS[kind].cost, UNITS[kind].squad))); }
      if (coming(b)) panel.append(button('unhire', TEXT.panel.unhire, () => { session.unhire(); hud.update(); }, { pic: icon('unhire') }));
      if (!rule.core) panel.append(button('raze', sure ? TEXT.panel.razeSure : TEXT.panel.raze, () => hud.raze(), sure ? { name: 'danger' } : { pic: icon('raze') }));
      panel.append(button('cancel', TEXT.panel.close, () => { session.cancel(); hud.update(); }, { pic: icon('cancel') }));
      live = () => {
        const now = match.building(session.building); if (!now) return; const { units } = match.state, builders = units.filter((u) => u.build === now.id).length, left = coming(now);
        text(about, !now.done ? `${TEXT.panel.building(Math.floor((100 * now.work) / rule.work))}${builders ? '' : `. ${TEXT.panel.noHands}`}` : rule.job ? TEXT.panel.workers(units.filter((u) => u.job === now.id).length, rule.job.count) : left ? TEXT.panel.queue(left) + (units.filter((u) => u.side === ME && u.kind === 'villager').length < 3 ? `. ${TEXT.feed.noPeople}` : '') : TEXT.info[now.kind]);
        fill.style.width = `${Math.round((100 * now.hp) / rule.hp)}%`; poor();
      };
    },
    none() { live = () => {}; },
  };
  /** Панель перерисовывается, только когда меняется её состав: иначе кнопка исчезала бы под пальцем. */
  function key() {
    if (session.plan) return ['plan', session.plan.kind, !!session.plan.from]; if (open) return ['build', tab]; if (session.squads.size) return ['squads', session.wish?.kind ?? ''];
    const b = session.building && match.building(session.building); return b ? ['house', b.id, b.done, coming(b) > 0, sure > 0] : ['none'];
  }

  const hud = {
    map, get open() { return open; },
    /** Здание на карточке с таким номером в открытом разделе. */
    cardAt: (index) => BUILD_MENU[tab][index] ?? null,
    turnTab() { tab = TABS[(TABS.indexOf(tab) + 1) % TABS.length]; hud.update(); },
    toggleBuild(on = !open) { open = on; if (on) { session.clear(); session.plan = null; } hud.update(); },
    /** Разобрать выбранное здание: первый раз спрашивает, второй разбирает. */
    raze() { const b = session.building && match.building(session.building); if (!b || BUILDINGS[b.kind].core) return; if (sure === b.id) { sure = 0; session.raze(); } else sure = b.id; hud.update(); },
    closeBuild() { if (!open) return false; open = false; hud.update(); return true; },
    update() {
      if (session.plan || session.squads.size || session.building) open = false; if (session.building !== sure) sure = 0;
      const now = key(), sig = now.join('|');
      if (sig !== shown) { shown = sig; const kept = panel.contains(document.activeElement) ? document.activeElement.dataset.key : null; panel.replaceChildren(); panel.dataset.view = now[0]; views[now[0]](); if (kept) (panel.querySelector(`[data-key="${kept}"]`) ?? panel.querySelector('button'))?.focus(); }
      if (pointed) point(pointed); live(); if (novice) { const [what, ...more] = nextAdvice(match.state, ME); text(advice, typeof TEXT.advice[what] === 'function' ? TEXT.advice[what](...more) : TEXT.advice[what]); } build.setAttribute('aria-expanded', String(open));
      const { state } = match, { stock } = state.sides[ME], mine = state.units.filter((u) => u.side === ME), villagers = mine.filter((u) => u.kind === 'villager'), food = foodTotal(stock), lasts = foodLasts(food, mine.length, RATIONS[state.sides[ME].ration].eats);
      for (const k of ['wood', 'stone', ...RARE, 'coins']) text(cells[k].n, String(Math.floor(stock[k]))); for (const k of RARE) cells[k].box.hidden = stock[k] < 1; text(cells.food.n, String(Math.floor(food))); text(cells.people.n, `${villagers.length}/${housing(state.buildings, ME)}`); text(cells.army.n, `${mine.length - villagers.length}/${RULES.armyLimit}`);
      text(cells.food.more, TEXT.hud.food(lasts)); cells.food.box.classList.toggle('alarm', lasts < 60); cells.food.box.title = `${TEXT.stock.food}, ${TEXT.hud.foodLabel}`;
      const free = villagers.filter((u) => !u.job && !u.build && !u.enlist).length; text(cells.people.more, free ? TEXT.hud.free(free) : '');
    },
    /** Скорость и пауза. */
    clock(rate, stopped) { text(speed.lastChild, TEXT.hud.speed(rate)); reface(pause, stopped ? 'play' : 'pause', stopped ? TEXT.hud.go : TEXT.hud.pause); pause.setAttribute('aria-pressed', String(stopped)); still.hidden = !stopped; },
    /** Подсказка с кнопками геймпада; пустая прячет строку. */
    pad(names) { hint.hidden = !names; if (names) text(hint, named(TEXT.padHint, names)); },
    /** Строка в ленту. spot — место [x, y], куда переедет камера по нажатию. */
    tell(message, tone = '', spot = null) {
      const same = [...feed.children].find((o) => o.dataset.text === message); if (same) same.remove(); const line = spot ? button('feed', message, () => { act.lookAt(...spot); act.focus(); }, { name: `line ${tone}` }) : el('p', `line ${tone}`, message); line.dataset.text = message; feed.append(line);
      while (feed.children.length > FEED) feed.firstChild.remove(); setTimeout(() => line.remove(), tone === 'bad' ? 7000 : 4500);
    },
    /** Выбор кнопки стрелками или крестовиной. Возвращает true, если было куда. */
    step(way) {
      const all = [...dock.querySelectorAll('button'), ...tools.querySelectorAll('button')].filter((b) => b.getClientRects().length), i = all.indexOf(document.activeElement); if (!all.length) return false;
      if (i < 0) { (panel.querySelector('button') ?? all[0]).focus(); return true; } all[(i + (way === 'right' || way === 'down' ? 1 : all.length - 1)) % all.length].focus(); return true;
    },
    focusPanel() { panel.querySelector('button')?.focus(); },
  };
  return hud;
}
