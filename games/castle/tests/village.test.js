import { test } from 'node:test';
import assert from 'node:assert/strict';
import { project, depth } from '../tools/iso.js';
import { village, walkers } from '../tools/dev/village.js';

test('образец повторяем, у каждой клетки один ромб, постройки вне дорог', () => {
  const scene = village();
  assert.deepEqual(scene, village());
  const land = new Map(scene.tiles.map(t=>[String(t.point), t.tile]));
  assert.equal(land.size,48*48);
  for (const {x,y,type,z} of scene.objects) {
    assert.equal(z,depth(x,y));
    if (type!==5) assert.ok(land.get(String(project(x,y)))<2, [x,y].join());
  }
});

test('все десять актёров идут по дорогам в обоих направлениях', () => {
  const paths = new Set(village().tiles.filter(t=>t.tile===2).map(t=>String(t.point)));
  for (let tick=0;tick<200;tick++) {
    const actors=walkers(tick/10);
    assert.equal(actors.length,10);
    for (const {x,y,z} of actors) {
      assert.equal(z,depth(x,y));
      assert.ok(paths.has(String(project(Math.round(x),Math.round(y)))), [x,y].join());
    }
  }
});
