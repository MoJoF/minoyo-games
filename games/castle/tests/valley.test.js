import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pick } from '../tools/valley.js';
import { project } from '../tools/iso.js';

test('приказ попадает в клетку после смещения и масштабирования карты',()=>{
  for(const zoom of [.5,1.25,4]){
    const view={zoom,x:116,y:408};
    for(let x=0;x<48;x++)for(let y=0;y<48;y++){
      const [u,v]=project(x,y);
      assert.deepEqual(pick(view,(u-view.x)*zoom,(v-view.y)*zoom),[x,y]);
    }
    assert.equal(pick(view,-9999,0),null);
  }
});
