// Задание, из которого собраны места: собрать вещи (item), сделать дела в разных местах (marks), включить главное (panel), подождать (wait) — и уйти.
// Чего у места нет, то пропускается. Слова для каждого шага — в texts.js: goal.find, goal.mark, goal.panel, goal.wait, goal.exit.
/** need — сколько вещей, marks — сколько дел, up — на какой высоте лежат вещи, ok(w, m, p, i) — выйдет ли сейчас дело i, turn — дела идут по очереди: пока не сделано одно, другого не тронуть; wrong — есть ложные выходы: до поры они ничем не отличаются от настоящего. */
export function quest({ item = null, need = 0, marks = 0, up = 0, panel = false, wait = 0, ok = null, wrong = false, turn = false } = {}) {
  const ready = (w) => w.it.every((i) => i.by || i.on) && w.task.on.every(Boolean), count = (w) => w.task.on.filter(Boolean).length;
  const finish = (w, m, p, api) => { w.task.power = 1; w.task.at = w.t; if (!wait) w.open = 1; const s = m.spots.panel || m.spots.exit; api.event('power', p, { x: s.x, z: s.z }); api.say(p, 'power'); };
  return {
    quest: true, late: wait,
    begin(w, m) { w.it = item ? m.spots.items.map(([x, z, y], i) => ({ id: i, kind: item, x, z, up: y ?? up, by: 0, on: 0 })) : []; w.task = { on: Array(marks).fill(0), power: 0, at: 0 }; w.open = !panel && !need && !marks ? 1 : 0; if (w.open) w.task.power = 1; },
    usable(w, m) { const s = m.spots, U = s.exit.hidden && !w.open ? [] : [{ kind: 'exit', id: 0, x: s.exit.x, z: s.exit.z }]; if (panel && !w.task.power) U.push({ kind: 'panel', id: 0, x: s.panel.x, z: s.panel.z }); s.marks.forEach((q, i) => { if (!w.task.on[i] && (!turn || i === count(w))) U.push({ kind: 'mark', id: i, x: q.x, z: q.z }); }); if (wrong) s.wrong.forEach((q, i) => U.push({ kind: 'wrong', id: i, x: q.x, z: q.z })); return U; },
    prompt: (w, p, t) => (t.kind === 'wrong' ? (w.open ? 'wrong' : 'exitShut') : t.kind === 'panel' ? (ready(w) ? 'panel' : 'panelEmpty') : t.kind + t.id),
    /** Какие дела сделаны: от них зажигаются лампы. Последнее число — главное дело. */
    on: (w) => [...w.task.on, w.task.power],
    /** Взяли вещь: последняя может завершить всё сама. */
    took(w, m, p, api) { if (!panel && ready(w) && !w.task.power) finish(w, m, p, api); },
    use(w, m, p, t, api) {
      if (t.kind === 'mark') { if (ok && !ok(w, m, p, t.id)) { api.event('nope', p, { x: t.x, z: t.z }); return; } w.task.on[t.id] = 1; api.event('mark', p, { x: t.x, z: t.z, id: t.id }); api.say(p, 'got', count(w) - 1); if (!panel && ready(w)) finish(w, m, p, api); }
      else if (t.kind === 'wrong') { api.event('nope', p, { x: t.x, z: t.z }); if (w.open) api.say(p, 'wrong'); }
      else if (t.kind === 'panel') { if (ready(w)) { for (const i of w.it) if (i.by) { i.by = 0; i.on = 1; } finish(w, m, p, api); } else { api.event('nope', p, { x: t.x, z: t.z }); api.say(p, 'empty'); } }
    },
    goal(w) { const got = w.it.filter((i) => i.by || i.on).length, n = count(w); return got < need ? ['find', got, need] : n < marks ? ['mark', n, marks] : !w.task.power ? ['panel'] : !w.open ? ['wait', Math.max(0, Math.ceil(wait - (w.t - w.task.at)))] : ['exit']; },
    step(w, m, api) { const n = count(w) + w.it.filter((i) => i.by || i.on).length + (w.task.power && (panel || wait) ? 1 : 0); if (n !== w.task.seen) { w.task.seen = n; w.task.turn = w.t; } if (wait && w.task.power && !w.open && w.t - w.task.at >= wait) { w.open = 1; api.event('opened', null, { x: m.spots.exit.x, z: m.spots.exit.z }); } },
    /** Сколько дел и вещей позади, плавно: за sec секунд после каждого. По нему темнеет или светает. */
    stage: (w, sec = 12) => (w.task.seen ? w.task.seen - 1 + Math.min(1, (w.t - w.task.turn) / sec) : 0),
    /** Что делать дальше — для бота в проверках: { kind, id, x, z, go }. */
    next(w, m, p) {
      const s = m.spots, all = []; for (const i of w.it) if (!i.by && !i.on) all.push({ kind: 'item', id: i.id, x: i.x, z: i.z }); s.marks.forEach((q, i) => { if (!w.task.on[i] && (!turn || i === count(w))) all.push({ kind: 'mark', id: i, x: q.x, z: q.z, go: q.out }); });
      if (all.length) return all; if (panel && !w.task.power) return [{ kind: 'panel', id: 0, x: s.panel.x, z: s.panel.z, go: s.panel.out }]; return [{ kind: w.open ? 'exit' : 'friend', id: 0, x: s.exit.x, z: s.exit.z, go: s.exit.out }];
    },
  };
}
