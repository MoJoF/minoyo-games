import assert from 'node:assert/strict';
import test from 'node:test';
import { createMotion, foot, limb, phases } from '../js/motion.js';
import { camera } from '../js/scene.js';
import { createGame, step } from '../js/game.js';

test('Клинок доходит до цели в момент списания здоровья, затем рука возвращается', () => {
  for (const [action, duration, t] of [['attack', .42, .29], ['heavy', .81, .38]]) {
    const pose = left => phases({action, duration, t: left});
    assert.equal(pose(duration).hit, 0);
    assert.ok(pose((t + duration) / 2).load > .75);
    assert.equal(pose(t).hit, 1);
    assert.equal(pose(t).load, 0);
    assert.equal(pose(0).follow, 0);
  }
});

test('Кувырок проходит через плечо и завершается полным оборотом', () => {
  let turn = 0;
  for (let i = 0; i <= 100; i++) {
    const pose = phases({action: 'roll', duration: .42, t: .42 * (1 - i / 100)});
    assert.ok(pose.turn >= turn && pose.turn - turn < .12);
    if (i === 50) assert.equal(pose.roll, 1);
    turn = pose.turn;
  }
  assert.equal(turn, Math.PI * 2);
});

test('Даже при недостижимой цели длины плеча и предплечья неизменны', () => {
  for (const goal of [[200, 150], [0, 0], [-13, 17], [8, -16]]) {
    const [a,b,d] = limb([0,0], goal, 18, 19, -1);
    assert.ok(Math.abs(Math.hypot(a[0]-b[0], a[1]-b[1])-18)<1e-8);
    assert.ok(Math.abs(Math.hypot(d[0]-b[0], d[1]-b[1])-19)<1e-8);
  }
});

test('Стопа в опоре не скользит. На 120 Гц шаг не прерывается между тактами', () => {
  for (let i=0; i<48; i++) assert.deepEqual(foot(i/96,96).map(Math.round), [24-i,0]);
  let s=createGame([0]), frame;
  const sample=createMotion();
  for (let i=0;i<120;i++) {
    if(i%2) s=step(s,[{my:-1}],1/60);
    frame=sample(s.players[0],7,i/120,false);
    if(i===65) {
      assert.ok(frame.walk>.99);
      assert.ok(frame.pose.vertical && frame.pose.aim<0);
    }
  }
  assert.ok(frame.walk<.2);
});

test('Камера охватывает отряд у разных концов коридора и на разных этажах', () => {
  for(const room of [6,7]){
    const party=room===6?[{x:75,y:500},{x:2097,y:490}]:[{x:490,y:194},{x:445,y:1600}];
    const view=camera(room,party,16/9,false);
    for(const {x,y} of party){
      assert.ok(x>=view.left && x<=view.left+view.width);
      assert.ok(y>=view.top+123 && y<=view.top+view.height-30);
    }
  }
});

test('Между двумя сетевыми снимками движение непрерывно, переход сразу сбрасывает позицию', () => {
  const sample=createMotion();
  const p=createGame([0]).players[0];
  sample(p,0,0,true);
  const next={...p,x:p.x+10,action:'walk'};
  sample(next,0,.04,true);
  assert.equal(sample(next,0,.062,true).x,p.x+5);
  assert.equal(sample(next,0,.09,true).x,next.x);
  assert.equal(sample({...p,x:p.x+17},6,.1,true).x,p.x+17);
});
