// Карта памяти The Capture: прогресс туда и обратно, испорченное сохранение, нехватка места
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : nothing), apply: () => nothing, construct: () => nothing, set: () => true });
Object.assign(globalThis, { document: nothing, addEventListener() {} });   // окно карты рисует общий код, здесь проверяем только сохранение
let memory, room = Infinity;
globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => { if (room-- <= 0) throw new Error('место кончилось'); memory.set(k, String(v)); }, removeItem: (k) => memory.delete(k) };
const { parse, read, write } = await import('../js/card.js');
const { MISSIONS } = await import('../js/missions.js');
const id = MISSIONS[2].id, put = (o) => { for (const [k, v] of Object.entries(o)) memory.set(`capture.${k}`, JSON.stringify(v)); };
beforeEach(() => { memory = new Map(); room = Infinity; });

test('новому игроку сохранять нечего', () => { assert.equal(read(), null); put({ settings: { name: 'Аня' } }); assert.equal(read(), null, 'одни настройки — не прогресс'); });
test('прогресс переносится целиком', () => {
  put({ campaign: { [id]: 3 }, side: { [id]: ['a'] }, relics: { r1: true }, kills: { desert: { scout: 4 } }, settings: { name: 'Аня' } }); const { text, lines, tag } = read(); assert.equal(tag, id); assert.equal(lines.length, 2);
  memory = new Map(); assert.ok(write(parse(text))); assert.equal(read().text, text);
});
test('чужое и испорченное', () => {
  for (const text of ['', '{', 'null', '[]', '{"v":2,"campaign":{}}', '{"v":1}', '{"v":1,"campaign":[]}']) assert.equal(parse(text), null, text);
  const save = parse(JSON.stringify({ v: 1, campaign: { [id]: 3, 'a b': 1, x: 9, y: -1 }, relics: { r: 1 }, kills: { w: { t: 1.5 } }, settings: { name: '<b>Очень длинное имя игрока</b>' } }));
  assert.deepEqual([save.campaign, save.relics, save.kills], [{ [id]: 3 }, {}, { w: {} }]); assert.ok(!/[<>]/.test(save.settings.name) && save.settings.name.length <= 16);
});
test('место кончилось на полпути: всё остаётся как было', () => {
  put({ campaign: { [id]: 2 }, relics: { r1: true } }); const before = [...memory].sort(), next = parse(JSON.stringify({ v: 1, campaign: { [id]: 1 } }));
  const set = localStorage.setItem; let n = 0; localStorage.setItem = (k, v) => { if (++n === 3) throw new Error('место кончилось'); memory.set(k, String(v)); };
  assert.equal(write(next), false); localStorage.setItem = set; assert.deepEqual([...memory].sort(), before);
});
