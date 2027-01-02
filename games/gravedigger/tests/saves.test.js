import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fresh,progress,readSave} from '../js/saves.js';
test('карта сохраняет проход и счёт',()=>{
  const s={...fresh(),begun:true,shortcut:true,veil:true,bell:true,cache:true,lift:true,seal:true,visited:255,deaths:7,wins:1};
  assert.deepEqual(readSave(JSON.stringify(s)),s);
});
test('не загружаем чужую карту и повреждённые данные',()=>{
  for (const bad of ['{',null,...[{game:'x'},{v:1},{shortcut:1},{wins:-1},{set:{sound:12}},{deaths:1.5},
    {visited:256},{visited:0},{visited:1.5},{bell:1},{lift:null},{cache:'true'}].map(p=>({...fresh(),...p}))]) assert.equal(readSave(bad),null);
});
test('прежняя карта версии 2 оставляет открытым путь во двор',()=>{
  const old={v:2,game:'gravedigger',begun:true,shortcut:true,deaths:2,wins:0,set:{sound:7}};
  assert.deepEqual(readSave(JSON.stringify(old)),{...fresh(),...old});
});
test('прогресс не сохраняет временную зачистку и координаты',()=>{
  const s={...fresh(),visited:0x53,bell:true};
  assert.deepEqual({...s,...progress({...s,cleared:88,room:1,players:[]})},s);
});
