// Раздел компьютера «Персонал» (docs/06 §3–9, §17): сверху команда — имя, должность, чем занят, повышение и
// увольнение; ниже — кого можно нанять. Опыт (эффективность) — полоской без точного процента (docs/06 §17).

import { MAX_EFFICIENCY, MAX_STAFF_NAME_LENGTH, ROLES, ROLE_IDS, hireCostCents, raisedSalaryCents, staffLabel } from '../game/staff/roles.js';
import { ROOMS } from '../game/rooms/rooms.js';
import { formatMoney } from '../rendering/hud.js';
import { escapeHtml as escape, holdRenderWhilePressed, isEditing } from './html.js';
import { icon, personIcon } from './icons.js';
import { bar, button, empty, message, render, section, stat, stats } from './kit.js';
import { sendCommand } from '../net/command-bus.js';

/** Зачем нужна должность. */
const ROLE_TEXT = {
  cashier: 'Обслуживает на кассе',
  guard: 'Ловит воров',
  loader: 'Носит коробки на склад',
  seller: 'Раскладывает товар',
  technician: 'Чинит оборудование',
  cleaner: 'Следит за чистотой',
  baker: 'Печёт и носит выпечку в зал',
  barista: 'Подаёт кофе гостям',
};

/** Чем занят сотрудник — для списка. */
export function memberStatus(member) {
  const task = member.task;
  if (!task) return member.role === 'guard' ? 'патрулирует снаружи' : 'ждёт в кабинете';
  if (task.type === 'chase') return 'преследует вора';
  if (task.type === 'calm') return 'мирит покупателей';
  if (task.type === 'bake') return 'печёт';
  if (task.type === 'bread') return member.carrying ? 'несёт выпечку в зал' : 'идёт за выпечкой';
  if (task.type === 'guest') return 'обслуживает гостя';
  if (task.type === 'collect') return 'подбирает товар';
  if (task.type === 'clean') return task.timer > 0 ? 'убирает пятно' : 'идёт к пятну';
  if (task.type === 'repair') return task.timer > 0 ? 'чинит оборудование' : 'идёт чинить';
  if (task.type === 'checkout') return member.seatedAt ? 'за кассой' : 'идёт к кассе';
  if (task.type === 'deliver') return member.carrying ? 'несёт коробку на склад' : 'идёт за коробкой';
  if (task.type === 'restock') return member.carrying ? 'пополняет стеллаж' : 'идёт за товаром';
  return '';
}

export class StaffPanel {
  /** @param {HTMLElement} root  панель вкладки */
  constructor(root) {
    this.root = root;
    this.game = null;
    this.message = '';
    /** Кого увольняем: ждём подтверждения. */
    this.firing = null;
    this.renderedKey = '';
    holdRenderWhilePressed(root);
    root.addEventListener('click', (event) => this.#onClick(event));
    root.addEventListener('change', (event) => this.#onChange(event));
  }

  async #onClick(event) {
    const button = event.target.closest('button[data-action]');
    const game = this.game;
    if (!button || !game) return;
    const { action, role, id } = button.dataset;
    let result = { ok: true };
    if (action === 'hire') result = await sendCommand(game, 'staff.hire', { role });
    if (action === 'raise') result = await sendCommand(game, 'staff.raise', { id });
    if (action === 'fire') this.firing = id;
    else this.firing = null;
    if (action === 'fire-yes') result = await sendCommand(game, 'staff.fire', { id });
    this.message = result.ok ? '' : result.reason;
    this.renderedKey = '';
  }

  async #onChange(event) {
    const input = event.target.closest('input[data-action="name"]');
    if (input && this.game) {
      await sendCommand(this.game, 'staff.rename', { id: input.dataset.id, name: input.value });
      this.renderedKey = '';
      return;
    }
    const select = event.target.closest('select[data-action="role"]');
    if (!select || !this.game) return;
    const result = await sendCommand(this.game, 'staff.role', { id: select.dataset.id, role: select.value });
    this.message = result.ok ? '' : result.reason;
    if (!result.ok) {
      // Отказ виден сразу: пока список в фокусе, панель не перерисовывается — вернуть прежнюю должность
      // и показать причину на месте (баг пользователя 2026-12-07: смена «молча» не происходила).
      const member = this.game.staff.members.find((m) => m.id === select.dataset.id);
      if (member) select.value = member.pendingRole ?? member.role;
      const status = this.root.querySelector('[data-answer]');
      if (status) status.innerHTML = message(result.reason);
    }
    this.renderedKey = '';
  }

  /** Перерисовка только при изменении данных: иначе клики и выбор в списке сбивались бы каждый кадр. */
  update(game) {
    this.game = game;
    const staff = game.staff;
    const key = JSON.stringify([
      this.message,
      this.firing,
      game.balanceCents,
      staff.slots,
      game.rooms,
      staff.members.map((m) => [m.id, m.name, m.role, m.pendingRole, m.salaryCents, m.raised, Math.floor(m.efficiency / 10), memberStatus(m)]),
    ]);
    if (key === this.renderedKey || isEditing(this.root)) return;
    this.renderedKey = key;
    render(this.root, this.#html(game));
  }

  #member({ staff, rooms }, m) {
    // Должность без свободного места выбрать нельзя — она видна, но неактивна.
    const options = ROLE_IDS.map((role) => {
      const current = (m.pendingRole ?? m.role) === role;
      const { name, room } = ROLES[role];
      const full = !current && role !== m.role && staff.countRole(role) >= staff.slots[role];
      const closed = Boolean(room) && !rooms[room];
      return `<option value="${role}"${current ? ' selected' : ''}${full || closed ? ' disabled' : ''}>${name}${full && !closed ? ' (занято)' : ''}</option>`;
    }).join('');
    const actions = this.firing === m.id
      ? `<span class="warn">Точно уволить?</span>${button('Нет', { action: 'fire-no', id: m.id })}${button('Уволить', { action: 'fire-yes', id: m.id }, { kind: 'danger' })}`
      : `${m.raised ? `<b class="good">${icon('rise')} Зарплата повышена</b>` : button(`Повысить до ${formatMoney(raisedSalaryCents(m))}`, { action: 'raise', id: m.id }, { iconName: 'rise' })}`;
    return `<article class="member">
      ${personIcon(m.skin)}
      <div class="member-main">
        <div class="member-line">
          <input type="text" data-action="name" data-id="${m.id}" maxlength="${MAX_STAFF_NAME_LENGTH}" value="${escape(m.name)}" placeholder="${escape(ROLES[m.role].name)}" aria-label="Имя сотрудника">
          <select data-action="role" data-id="${m.id}" aria-label="Должность">${options}</select>
        </div>
        <div class="member-line ui-dim"><span>${m.pendingRole ? 'сменит должность после задачи' : escape(memberStatus(m))}</span><span>${formatMoney(m.salaryCents)} в день</span></div>
        <div class="member-line"><span class="ui-dim">Опыт</span>${bar(m.efficiency / MAX_EFFICIENCY)}${this.firing === m.id ? '' : button('Уволить', { action: 'fire', id: m.id }, { kind: 'small', label: `Уволить: ${staffLabel(m)}` })}</div>
        <div class="member-line member-actions">${actions}</div>
      </div>
    </article>`;
  }

  #vacancy(game, role) {
    const { staff } = game;
    const count = staff.countRole(role);
    const reason = staff.hireBlockReason(game, role);
    const full = count >= staff.slots[role];
    const { room } = ROLES[role];
    const hire = full
      ? button('Ещё место', { goto: 'development', for: role }, { kind: 'small', label: `Открыть ещё одно место: ${ROLES[role].name}` })
      : button(formatMoney(hireCostCents(role)), { action: 'hire', role }, { iconName: 'plus', label: `Нанять: ${ROLES[role].name}`, disabled: Boolean(reason) });
    const closed = room && !game.rooms[room]
      ? button(ROOMS[room].name, { goto: 'stars', for: role }, { kind: 'small', iconName: 'lock', label: `Сначала откройте: ${ROOMS[room].name}` })
      : '';
    return `<div class="ui-row">
      <div class="ui-row-text"><span class="ui-row-title">${ROLES[role].name} <span class="ui-dim">${count} из ${staff.slots[role]}</span></span>
        <span class="ui-dim">${ROLE_TEXT[role]}</span>
        <span class="ui-dim">${formatMoney(ROLES[role].salaryCents)} в день</span></div>
      <div class="ui-row-aside">${closed || hire}</div>
    </div>`;
  }

  #html(game) {
    const { staff } = game;
    const team = staff.members.length
      ? `<div class="ui-grid">${staff.members.map((m) => this.#member(game, m)).join('')}</div>`
      : empty('Пока вы работаете одни');
    return `<div class="ui-stack" data-pane="staff">
      <div data-answer>${message(this.message)}</div>
      ${section('Команда', 'people', `${staff.members.length ? stats(stat('Сотрудников', staff.members.length), stat('Зарплаты за день', formatMoney(staff.dailySalaryCents))) : ''}${team}`)}
      ${section('Нанять', 'plus', `<div class="ui-grid">${ROLE_IDS.map((role) => this.#vacancy(game, role)).join('')}</div>`)}
    </div>`;
  }
}
