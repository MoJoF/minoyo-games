import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trajectory, siegeState, attackers, dye, extras } from '../tools/dev/siege.js';
import { town } from '../tools/dev/fort.js';
import { readFileSync } from 'node:fs';

test('графическая осада повторяется, пожар сменяется руинами',()=>{
  assert.deepEqual(siegeState(0),siegeState(12));
  assert.equal(siegeState(2.99).burning,false);
  assert.equal(siegeState(3).burning,true);
  assert.equal(siegeState(9).burning,false);
  assert.equal(siegeState(9).ruined,true);
  assert.equal(siegeState(5).x,siegeState(10).x);
  assert.deepEqual(siegeState(17),siegeState(5));
});

test('стрела попадает в заданную точку и меняет наклон',()=>{
  const from=[538,471], to=[720,740];
  const a=trajectory(from,to,0), b=trajectory(from,to,1);
  assert.deepEqual(a.slice(0,2),from);
  assert.deepEqual(b.slice(0,2),to);
  assert.ok(a[2]<b[2]);
  assert.equal(trajectory(from,to,.5)[1],(471+740)/2-54);
});

test('все четыре стороны отличаются от атакующих, цвет кожи и альфа сохраняются',()=>{
  const colors=new Set();
  for(let team=0;team<4;team++){
    const units=[];
    attackers(units,4,team);
    assert.equal(units.length,15);
    assert.ok(units.every(o=>o.side!==team && o.side<4));
    const data=new Uint8ClampedArray([41,74,156,169,186,156,105,255]);
    dye(data,team);
    colors.add(String(data.slice(0,3)));
    assert.deepEqual([...data.slice(3)],[169,186,156,105,255]);
  }
  assert.equal(colors.size,4);
});

test('все области помещаются в PNG, ферма, казармы и каменоломня есть в поселении',()=>{
  const png=readFileSync(new URL('../tools/art/siege.png',import.meta.url));
  assert.equal(extras.length,9);
  for(const [x,y,w,h] of extras){
    assert.ok(x>=0 && y>=0 && x+w<=png.readUInt32BE(16) && y+h<=png.readUInt32BE(20));
  }
  for(const id of [12,13,14]) assert.ok(town().some(o=>o.id===id));
});
