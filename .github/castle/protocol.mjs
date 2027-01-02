// Сравниваем одинаковые дельты двух игроков. Снимок и команды в обоих вариантах остаются JSON.
import { gzipSync } from 'node:zlib';
import { transform } from 'esbuild';
import assert from 'node:assert/strict';

/** @param {object} frame Изменения тика без перехода фазы. @returns {Uint8Array} Тик и два места. */
function pack({patch:{tick,players}}){
  const data=new Uint8Array(players?10:4);
  new DataView(data.buffer).setUint32(0,tick);
  players?.forEach(({online,ready,x,y},i)=>data.set([Number(online)+2*Number(ready),x,y],4+3*i));
  return data;
}

/** @param {Uint8Array|string} frame Дельта или полное текстовое сообщение. @returns {object} Общий формат. */
function binary(frame){
  if(typeof frame==='string')return JSON.parse(frame);
  const patch={tick:new DataView(frame.buffer,frame.byteOffset).getUint32(0)};
  if(frame.length===10)patch.players=[4,7].map(i=>({
    online:!!(frame[i]&1),ready:!!(frame[i]&2),x:frame[i+1],y:frame[i+2],
  }));
  return {op:'delta',patch};
}
const json=frame=>JSON.parse(frame);
const frames=Array.from({length:600},(_,n)=>({op:'delta',patch:{
  tick:n+100,...(n%3?{}:{players:[8+n%30,39].map(x=>({online:true,ready:true,x,y:24}))}),
}}));
for(const frame of frames)assert.deepEqual(binary(pack(frame)),frame);
for(const [name,decode,data] of [['JSON',json,frames.map(f=>JSON.stringify(f))],['Mixed',binary,frames.map(pack)]]){
  const {code}=await transform('export const decode='+decode.toString(),{minify:true,format:'esm'});
  const times=[];
  let check=0;
  for(let n=0;n<101;n++){
    const begin=performance.now();
    for(const frame of data)check+=decode(frame).patch.tick;
    if(n)times.push(performance.now()-begin);
  }
  assert.ok(check>0);
  times.sort((a,b)=>a-b);
  console.log(name,{decoderGzip:gzipSync(code,{level:9}).length,bytes:data.reduce((sum,f)=>sum+f.length,0),ms600:times[50].toFixed(3)});
}
