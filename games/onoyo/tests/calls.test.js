// Дополнения открываются по одному, по ходу главного пути, а рис везде зовётся рисом
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newStory, readSave, saveOf, tale } from '../js/story.js';
import { CALLS, MAIN, SAGAS, called } from '../js/tale.js';
import { TEXT } from '../js/text.js';
import { addonOf } from '../js/credits.js';
import { act, run, settle } from './walk.js';

const LANDS = ['estate', 'village', 'plain', 'swamp', 'garden', 'hollow', 'temple', 'harbor', 'pass', 'snow', 'theatre', 'town', 'castle'];
/** Сохранение, где главный путь дошёл до задания main, а все фонари по дороге горят. */
function upTo(main, place = 'village', more = {}) {
  const n = MAIN.indexOf(main), T = JSON.parse(saveOf(newStory(3))); Object.assign(T, { place, spot: null, lit: Object.fromEntries(LANDS.map((id) => [id, 1])), q: { ...Object.fromEntries(MAIN.slice(0, n).map((id) => [id, -1])), [main]: 0, ...more.q }, pin: more.pin ?? '' });
  if (n > MAIN.indexOf('gatekeeper')) T.f.part1 = 1; if (n > MAIN.indexOf('curtain')) T.f.part2 = 1; const w = newStory(5, readSave(JSON.stringify(T))); settle(w, 1); return w;
}

test('дополнения зовут по одному, и каждое — на своём отрезке главного пути', () => {
  assert.deepEqual(Object.keys(CALLS).sort(), Object.values(SAGAS).map((X) => X.main[0]).sort(), 'у каждого дополнения есть своя веха'); const open = [];
  for (const main of MAIN) { const w = upTo(main), now = Object.keys(CALLS).filter((id) => tale(w).q(id) === 0); assert.ok(now.length - open.length <= 1, `${main}: сразу ${now}`); for (const id of now) if (!open.includes(id)) open.push(id); assert.deepEqual([...now].sort(), [...open].sort()); if (['ash', 'lamp', 'bolts'].includes(main)) assert.equal(now.length, 0, 'в начале не зовёт никто'); }
  assert.deepEqual(open, ['list', 'invite', 'sled', 'noon']); const at = open.map((id) => MAIN.indexOf(CALLS[id][0])); for (let i = 1; i < 4; i++) assert.ok(at[i] - at[i - 1] >= 2, 'между приглашениями есть чем заняться');
  for (const id of open) { const T = { q: Object.fromEntries([[CALLS[id][0], -1]]), lit: {} }; assert.equal(called(T, id), !CALLS[id][1]); }
  const w = upTo('dawn'); for (const id in SAGAS) assert.equal(addonOf(w.tale, id), 'open', 'к концу истории открыты все');
});

test('в деревне не видно ни саней, ни Тоси, пока не пришла пора', () => {
  const early = upTo('chains'), late = upTo('wind'); assert.ok(!early.folk.some((o) => o.who === 'toshi')); assert.ok(late.folk.some((o) => o.who === 'toshi'));
});

test('старое сохранение: ранние приглашения ждут своей очереди, а начатое остаётся', () => {
  const w = upTo('chains', 'village', { q: { list: 0, sled: 0, invite: 0, noon: 0 }, pin: 'sled' }); assert.deepEqual(['list', 'invite', 'sled', 'noon'].map((id) => w.tale.q[id]), [0, 0, undefined, undefined]); assert.equal(w.tale.pin, '');
  const v = upTo('bells', 'village', { q: { sled: 1, hundred: 0, invite: -1, noon: 2 } }); assert.deepEqual([v.tale.q.sled, v.tale.q.invite, v.tale.q.noon], [1, -1, 2]); assert.ok(v.folk.some((o) => o.who === 'toshi'), 'сани начатого дополнения на месте');
});

test('приглашение не перебивает выбранное задание, а после разговора за ним следят', () => {
  const w = upTo('wind', 'village', { pin: 'wind' }); assert.equal(w.tale.q.sled, 0); assert.equal(w.tale.pin, 'wind'); act(w, 'toshi'); run(w, 0.1); assert.equal(w.tale.q.sled, 1); assert.equal(w.tale.pin, 'sled');
});

test('рис — везде рис', () => {
  assert.doesNotMatch(readFileSync(new URL('../js/text.js', import.meta.url), 'utf8'), /онигири|рисов[а-я]+ (шарик|лепёшк)/i);
  for (const shop of Object.values(TEXT.shops)) for (const [what, name] of shop.goods) if (what === 'rice') assert.match(name, /^рис( |$)/, name);
});

test('листок «Внимание!»', () => { assert.ok(Object.values(TEXT.boards.list).some((b) => b.notes.some((n) => n[1] === 'Внимание! Спасибо за внимание.' && n[2] === 'доброжелатель')) || JSON.stringify(TEXT).includes('"Внимание! Спасибо за внимание.","доброжелатель"')); });
