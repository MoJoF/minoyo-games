// Сохранения Арканоида: прогресс, перенос из первой версии, карта памяти и испорченные данные
import test from 'node:test';
import assert from 'node:assert/strict';

let memory, full = false;
/** Открыть игру заново с тем, что лежит в памяти браузера. */
async function start(saved = {}) {
  memory = new Map(Object.entries(saved)); full = false;
  globalThis.localStorage = { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('место кончилось'); memory.set(k, String(v)); }, removeItem: (k) => memory.delete(k) };
  return import(`../js/storage.js?${Math.random()}`);
}
const KEY = 'arkanoid_save_v2', RUN = { mode: 'campaign', world: 1, levelIndex: 4, endlessLevel: 0, runSeed: 5, score: 900, lives: 3, difficulty: 'hard' };

test('новый игрок: открыт первый уровень, на карту класть нечего', async () => { const s = await start(); assert.ok(s.isLevelUnlocked(0, 0) && !s.isLevelUnlocked(0, 1) && !s.isWorldUnlocked(1)); assert.equal(s.packSave(), null); });
test('прогресс сохраняется и открывает уровни', async () => {
  let s = await start(); for (let l = 0; l < 10; l++) s.recordLevelResult(0, l, 2, 'easy'); s.recordLevelResult(0, 0, 1, 'hard'); s = await start(Object.fromEntries(memory));
  assert.equal(s.getStars(0, 0), 2, 'худший результат лучшего не портит'); assert.equal(s.hardDoneCount(), 1); assert.ok(s.isWorldUnlocked(1) && s.isLevelUnlocked(0, 10) && !s.isLevelUnlocked(0, 11));
  assert.ok(s.submitRecord('campaign:easy', 50) && !s.submitRecord('campaign:easy', 50));
});
test('прогресс первой версии игры переносится', async () => { const s = await start({ arkanoid_max_unlocked: '4', arkanoid_high_score: '777', arkanoid_difficulty: 'hard' }); assert.deepEqual([s.getStars(0, 2), s.getStars(0, 3), s.getRecord('campaign:hard')], [1, 0, 777]); });
test('испорченное сохранение не ломает игру', async () => { for (const raw of ['{', 'null', '[]', '{"settings":{"difficulty":"нет такой"}}']) { const s = await start({ [KEY]: raw }); assert.equal(s.settings.difficulty, 'easy', raw); assert.ok(s.isLevelUnlocked(0, 0), raw); } });
test('карта памяти: туда и обратно', async () => {
  let s = await start(); s.recordLevelResult(0, 0, 3, 'hard'); s.submitRecord('campaign:hard', 900); s.saveRun(RUN); const text = JSON.stringify(s.packSave());
  s = await start(); assert.ok(s.putSave(s.readPack(text))); assert.equal(JSON.stringify(s.packSave()), text); assert.deepEqual((await start(Object.fromEntries(memory))).getSavedRun(), RUN);
});
test('карта с чужими и испорченными данными', async () => {
  const s = await start(); for (const text of ['', '{', 'null', '[]', '{"v":2,"save":{}}', '{"v":1}', '{"v":1,"save":{"stars":[]}}']) assert.equal(s.readPack(text), null, text);
  const pack = s.readPack(JSON.stringify({ v: 1, save: { difficulty: 'toString', stars: { '1-1': 3, '1-2': 9, '99-1': 3, __proto__: 1 }, hardDone: { '1-1': true, '1-2': 1 }, records: { 'campaign:easy': 5, 'campaign:hard': -1 }, run: { ...RUN, world: 50 } }, draft: 7 }));
  assert.deepEqual(pack, { v: 1, save: { difficulty: 'easy', stars: { '1-1': 3 }, hardDone: { '1-1': true }, records: { 'campaign:easy': 5 }, run: null }, draft: null });
});
test('память браузера кончилась: прежний прогресс цел', async () => {
  const s = await start(); s.recordLevelResult(0, 0, 3, 'easy'); const pack = s.readPack(JSON.stringify({ v: 1, save: { stars: {}, hardDone: {}, records: {} } })); full = true;
  assert.equal(s.putSave(pack), false); assert.equal(s.getStars(0, 0), 3);
});
