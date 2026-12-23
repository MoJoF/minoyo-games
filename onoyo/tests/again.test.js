// Огни и второй раз: дорога между фонарями, повтор боссов, разминка с Гэном, места сохранений и код переноса, беседы в журнале
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, STEP, isPlayer, alive } from '../js/sim.js';
import { newStory, leadOf, readSave, saveOf, tale, talkOf } from '../js/story.js';
import { PLACES } from '../js/places.js';
import { wordOf } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { BLOWS, WELL } from '../js/spar.js';
import { FOES } from '../js/foes.js';
import { fromCode, slotKey, toCode, PLAIN } from '../js/saves.js';
import { createHost, createGuest } from '../js/coop.js';
import { drawBook, TABS } from '../js/journal.js';

const idle = { mx: 0, mz: 0, aim: null, run: false, block: false }, F = TEXT.fire;
const run = (w, sec, inp = {}) => { const ev = []; for (let t = 0; t < sec; t += STEP) { step(w, [{ ...idle, ...(typeof inp === 'function' ? inp(w) : inp) }]); ev.push(...w.events); w.events.length = 0; } return ev; };
const skip = (w) => { for (let i = 0; i < 300 && w.phase === 'story'; i++) run(w, 0.1, { next: true, skip: true }); };
const put = (e, x, z) => { e.x = e.px = x; e.z = e.pz = z; e.vx = e.vz = 0; };
const base = () => JSON.parse(saveOf(newStory(5)));
const there = (place, more = {}) => { const w = newStory(5, { ...base(), place, spot: null, seen: { [place]: 1 }, ...more }); w.later = []; run(w, 0.3); skip(w); return w; };
const pick = (w, re) => { const l = wordOf(w.scene, w.line), n = l.ask.findIndex(([t]) => re.test(t)); assert.ok(n >= 0, `${w.scene}: есть ответ ${re}`); run(w, 0.4); return run(w, STEP, { pick: n + 1 }); };
const lamp = (w) => { const [x, z] = PLACES[w.tale.place].lantern; put(leadOf(w), x + 1.5, z + 1.5); run(w, 0.1); run(w, STEP, { use: true }); };

test('дорога между фонарями: список горящих огней этой земли, дорога ставит у выбранного', () => {
  const w = there('village', { lit: { village: 1, estate: 1, plain: 1, ...(PLACES.quay ? { quay: 1 } : {}) } }); lamp(w); assert.equal(w.scene, 'fire:---:r'); assert.ok(!w.tale.heard[w.scene], 'меню — не беседа');
  pick(w, new RegExp(F.road)); assert.match(w.scene, /^ways:/); const names = wordOf(w.scene, 0).ask.map(([t]) => t); assert.ok(names.includes(PLACES.estate.name) && names.includes(PLACES.plain.name)); assert.ok(!names.includes(PLACES.village.name), 'здешнего в списке нет'); if (PLACES.quay?.area) assert.ok(!names.includes(PLACES.quay.name), 'чужая земля далеко');
  pick(w, new RegExp(F.back)); assert.match(w.scene, /^fire:/); pick(w, new RegExp(F.road)); pick(w, new RegExp(PLACES.plain.name)); run(w, 2.5);
  const [x, z] = PLACES.plain.lantern, l = leadOf(w); assert.equal(w.tale.place, 'plain'); assert.ok(Math.hypot(l.x - x, l.z - z) < 5, 'рядом с огнём'); assert.equal(w.phase, 'fight');
});
test('дорога: у каждого места есть где встать рядом с фонарём; длинный список листается', () => {
  for (const id in PLACES) { const other = Object.keys(PLACES).find((k) => k !== id && PLACES[k].area === PLACES[id].area), w = there(other, { lit: { [other]: 1, [id]: 1 }, party: ['yaomi', 'luna', 'reya', 'aurora'] }); tale(w).road(id); w.phase = 'story'; w.scene = null; run(w, 2.4); skip(w); const l = leadOf(w), x = l.x, z = l.z; assert.equal(w.tale.place, id); run(w, 0.8, { mx: 1 }); run(w, 0.8, { mz: 1 }); assert.ok(Math.hypot(l.x - x, l.z - z) > 0.5 || w.phase !== 'fight', `${id}: героиня застряла у фонаря`); }
  const all = Object.keys(PLACES).filter((k) => !PLACES[k].area), w = there('village', { lit: Object.fromEntries(all.map((k) => [k, 1])) }); lamp(w); pick(w, new RegExp(F.road)); const seen = new Set(); for (let i = 0; i < 9; i++) { const a = wordOf(w.scene, 0).ask; assert.ok(a.length <= 9, 'ответов не больше девяти'); for (const [t] of a) { assert.ok(t.length <= 40, t); seen.add(t); } if (!a.some(([t]) => t === F.more)) break; pick(w, new RegExp(F.more)); } for (const k of all) if (k !== 'village') assert.ok(seen.has(PLACES[k].name), k);
});
test('повтор босса: каждый побеждённый выходит снова, сюжет не меняется, остаётся лучшее время', () => {
  let n = 0; for (const place in PLACES) for (const [c, C] of Object.entries(PLACES[place].camps || {})) {
    if (!C.arena) continue; n++; const w = there(place, { lit: { [place]: 1 }, camps: { [c]: 2 } }); lamp(w); skip(w); if (!/^fire/.test(w.scene || '')) lamp(w); const name = FOES[C.foes[0]].name.split(',')[0], q = JSON.stringify(w.tale.q);
    pick(w, new RegExp(`${name}$`, 'i')); run(w, 2); skip(w); assert.equal(w.phase, 'fight', place); const boss = w.ents.find((e) => e.kind === C.foes[0]); assert.ok(boss, `${c}: босс вышел`); assert.equal(w.folk.length, 0); assert.ok(!w.arena, 'бой начнётся, когда шагнёт сама');
    put(leadOf(w), C.arena[0], C.line - 0.8); run(w, 0.2); assert.ok(w.arena, `${c}: круг закрылся`); assert.equal(w.phase, 'fight', 'без вступления'); run(w, 2.2, (o) => { leadOf(o).hp = 5; leadOf(o).grace = 1; return {}; }); boss.hp = 1; const ev = run(w, 0.1), a = ev.find((e) => e.type === 'again');
    assert.ok(a && a.n >= 1 && !a.best, `${c}: победа и рекорд`); assert.equal(w.tale.best[c], a.n); assert.equal(w.tale.camps[c], 2); assert.equal(JSON.stringify(w.tale.q), q, 'задания те же'); assert.ok(!w.arena && !w.again); run(w, 2); assert.equal(w.phase, 'fight', 'развязка не повторяется'); assert.match(tale(w).fire(), new RegExp(`${c}=${C.foes[0]}=${a.n}`)); assert.equal(readSave(saveOf(w)).best[c], a.n);
  } assert.ok(n >= 6, `боссов ${n}`);
});
test('повтор босса: проиграла — очнулась у огня, как обычно, и босса больше нет', () => {
  const w = there('temple', { lit: { temple: 1 }, camps: { tomoe: 2 } }), place = Object.keys(PLACES).find((k) => PLACES[k].camps?.tomoe), v = place === 'temple' ? w : there(place, { lit: { [place]: 1 }, camps: { tomoe: 2 } }); lamp(v); pick(v, /^Ещё раз: ТОМОЭ$/i); run(v, 2); put(leadOf(v), PLACES[place].camps.tomoe.arena[0], PLACES[place].camps.tomoe.line - 0.8); run(v, 0.2); assert.ok(v.arena); leadOf(v).hp = 0; run(v, 4.2); skip(v);
  assert.ok(!v.again && !v.arena && alive(leadOf(v))); assert.ok(!v.ents.some((e) => !isPlayer(e) && e.kind === 'tomoe')); assert.equal(v.tale.camps.tomoe, 2); assert.equal(v.tale.best.tomoe, undefined);
});

/** Двор усадьбы, где с Гэном обо всём уже поговорили. */
const yard = (more = {}) => there('estate', { q: { ash: -1, gate: 0 }, heard: { wake: 'estate', gen0: 'estate', gen2: 'estate', genIdle: 'estate' }, spot: { place: 'estate', x: 2.4, z: 4.8 }, ...more });
const spar = (w, re) => { const o = w.folk.find((q) => q.who === 'gen'); assert.equal(talkOf(w, o), 'genSpar'); put(leadOf(w), o.x, o.z + 1.4); run(w, 0.1); run(w, STEP, { use: true }); run(w, 0.6); assert.equal(w.scene, 'genSpar'); pick(w, re); for (let i = 0; i < 40 && w.phase === 'story'; i++) run(w, 0.1, { next: true }); assert.ok(w.spar); };
test('разминка с Гэном: кто ставит блок вовремя, тот отбивает; жизней не отнимают', () => {
  for (const [re, kind] of [[/^Давай/, 'broom'], [/^Не сдерживайся/, 'broomfast']]) {
    const w = yard(); spar(w, re); const l = leadOf(w); assert.ok(!w.folk.some((o) => o.who === 'gen'), 'Гэн вышел во двор'); assert.ok(w.ents.some((e) => e.kind === kind)); let on = 0;
    const ev = run(w, 60, (o) => { if (!o.spar) return {}; const e = o.ents.find((q) => q.spar), need = (e.chain ? FOES[kind].wind2 : FOES[kind].wind); if (e.st === 'wind' && e.t > need - 0.09) on = 14; return { block: on-- > 0, aim: Math.atan2(e.x - l.x, e.z - l.z) }; });
    assert.equal(l.hp, l.maxHp); assert.ok(!w.spar && !w.ents.some((e) => e.spar)); assert.equal(w.tale.f.sparOn, 0); const good = ev.filter((e) => e.type === 'parry').length; assert.ok(good >= WELL, `${kind}: отбито ${good}`); if (kind === 'broom') assert.ok(ev.filter((e) => e.type === 'cue').length >= BLOWS - 1, 'знак перед ударом');
    skip(w); run(w, 0.5); assert.equal(w.tale.items.mon, 15, 'монеты из копилки'); assert.ok(w.folk.some((o) => o.who === 'gen'), 'Гэн вернулся'); assert.ok(w.tale.heard.sparFirst);
  }
});
test('разминка: стоишь — «поздно», держишь блок — «рано», ушла — закончилась; Гэна не поранить, подруги ждут', () => {
  const w = yard({ party: ['yaomi', 'luna'] }); spar(w, /^Давай/); const l = leadOf(w); let ev = run(w, 5); assert.ok(ev.some((e) => e.type === 'spar' && e.how === 'late')); assert.equal(l.hp, l.maxHp);
  ev = run(w, 5, { block: true, aim: 0 }); const g = w.ents.find((e) => e.spar); ev.push(...run(w, 5, () => ({ block: true, aim: Math.atan2(g.x - l.x, g.z - l.z) }))); assert.ok(ev.some((e) => e.type === 'spar' && e.how === 'early')); assert.ok(!ev.some((e) => e.type === 'swing' && e.by === 1), 'Луна не вмешивается');
  run(w, 1, () => ({ atk: Math.round(w.time * 60) % 20 === 0, aim: Math.atan2(g.x - l.x, g.z - l.z) })); assert.equal(g.hp, 1); if (w.spar) { put(l, w.spar.x, w.spar.z + 13); run(w, 0.2); assert.ok(!w.spar); } assert.ok(!w.later.some((q) => /^spar/.test(q.id)) || w.tale.heard.sparLow);
});
test('разминка по сети: гость видит счёт и Гэна', () => {
  const w = yard(), host = createHost(), guest = createGuest(1); spar(w, /^Давай/); const copy = JSON.parse(JSON.stringify(w)); copy.ghost = true; copy.events = []; for (let i = 0; i < 240; i++) { host.step(w, [0, idle]); const m = host.snap(w, [0, idle]); if (m) guest.apply(copy, JSON.parse(JSON.stringify(m))); }
  assert.ok(copy.spar.n >= 1); assert.ok(copy.ents.some((e) => e.as === 'gen'));
});

test('код переноса: туда и обратно то же самое; чужое, обрезанное и испорченное не берём', async () => {
  const w = there('village', { lit: { village: 1 }, boons: ['crit'] }), s = saveOf(w), code = await toCode(s); assert.match(code, /^ONOYO1\.[\w-]+$/); assert.ok(code.length < s.length, 'код короче самого сохранения'); assert.deepEqual(await fromCode(code), JSON.parse(s));
  const mail = `Вот:\n ${code.replace(/(.{60})/g, '$1\n')} \n`; assert.equal((await fromCode(mail.replace('Вот:', '')))?.place, 'village', 'переносы строк не мешают'); assert.ok(await fromCode(PLAIN + Buffer.from(s).toString('base64url')), 'без сжатия');
  for (const bad of ['', 'привет', code.slice(0, -40), code.slice(0, 60) + 'AAAA' + code.slice(64), PLAIN + Buffer.from('{"v":1}').toString('base64url'), PLAIN + Buffer.from(JSON.stringify({ ...JSON.parse(s), heard: 5 })).toString('base64url'), PLAIN + Buffer.from(JSON.stringify({ ...JSON.parse(s), place: 'toString' })).toString('base64url')]) assert.equal(await fromCode(bad), null, bad.slice(0, 20));
  assert.deepEqual([0, 1, 2].map(slotKey), ['story', 'story1', 'story2']);
});

test('журнал помнит беседы: место, слова и выбранный ответ; старое сохранение тоже годится', () => {
  const w = yard({ heard: { wake: 1, gen0: 1, genIdle: 'estate' } }); spar(w, /^Давай/); const out = [], ui = { text: (x, y, s) => out.push(String(s)) }, g = { tab: TABS.length - 1, scroll: 0, taps: [], seats: [], mine: [0], world: w, rows: [], view: [0, 0, 0], names: [], pin: undefined };
  drawBook({ ui, g, W: 110, H: 60, ux: 8, uy: 14, top: 0, box: () => {} }); const all = out.join('\n'); assert.match(all, /УСАДЬБА АСАГИРИ/); assert.match(all, /Гэн: Разомнёмся/); assert.match(all, /> Давай, только не сильно/); assert.match(all, /РАНЬШЕ/); assert.ok(all.indexOf('Разомнёмся') < all.indexOf('Идите, госпожа'), 'сверху свежие');
});
