import {createRequire} from 'node:module';import fs from 'node:fs'; import {spawn} from 'node:child_process';
const require=createRequire(import.meta.url); const {createCanvas}=require('@napi-rs/canvas');
const W=+(process.env.W||960),H=+(process.env.H||540);
let seed=+(process.env.SEED||28521); Math.random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const canvas=createCanvas(W,H); const nodes=new Map();
function el(){return {style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){},contains(){return false}},dataset:{},hidden:false,value:'',checked:false,textContent:'',clientWidth:W,clientHeight:H,offsetWidth:W,offsetHeight:H,children:[],addEventListener(){},removeEventListener(){},querySelector(){return el()},querySelectorAll(){return []},append(){},appendChild(){},replaceChildren(){},setAttribute(){},removeAttribute(){},focus(){},getBoundingClientRect(){return {x:0,y:0,width:W,height:H,left:0,top:0,right:W,bottom:H}}}}
canvas.style={};canvas.parentElement={...el(),parentElement:el()};Object.assign(canvas,{getBoundingClientRect(){return {x:0,y:0,width:W,height:H,left:0,top:0,right:W,bottom:H}},addEventListener(){},removeEventListener(){},focus(){}});
const doc={getElementById(id){if(id==='battlefield')return canvas;if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)},createElement(tag){return tag==='canvas'?createCanvas(16,16):el()},querySelector(){return null},querySelectorAll(){return []},documentElement:el(),body:el(),addEventListener(){},removeEventListener(){},hidden:false};globalThis.document=doc;globalThis.window=globalThis;
Object.assign(globalThis,{location:{search:'',protocol:'http:',hostname:'localhost',href:'http://localhost/'},innerWidth:W,innerHeight:H,devicePixelRatio:1,matchMedia(s){return {matches:s==='(pointer: fine)',addEventListener(){},removeEventListener(){}}},addEventListener(){},removeEventListener(){},requestAnimationFrame(){return 0},cancelAnimationFrame(){},localStorage:{getItem(k){return /sound|music/i.test(k)?'off':null},setItem(){},removeItem(){}},getComputedStyle(){return {getPropertyValue(){return ''}}}});
Object.defineProperty(globalThis,'navigator',{value:{getGamepads(){return []},maxTouchPoints:0,userAgent:'node offline capture'}});
const base=new URL('../../js/', import.meta.url).href;
const c={};for(const n of ['state','match','campaign','render','ai','ui','tutorial','sound']){c[n]=await import(base+n+'.js');}
const settings={name:'Player',hull:'heavy',weapon:'shredder',module:'shield',difficulty:'normal',lineup:'7',map:process.env.MAP||'auto',season:'summer',daytime:'day',mode:'ffa',goals:{score:15,time:5},locals:[],squad:{mode:'solo',slots:[]},tab:'versus'};
function startCapture(id,scene=0){if(id==='free')c.match.startMatch({...settings});else c.campaign.startMission({...settings,tab:'campaign'},id,scene);const g=c.state.game;g.player.ai=c.ai.createBrain('hard',0); c.render.resizeCanvas(); c.render.updateCamera(1);c.render.draw(); console.log('START',id,canvas.width,canvas.height,g.map.id,g.actors.length,g.player.x,g.player.y);}
function tick(id){const g=c.state.game;const p=g.player;if(!p||g.phase!=='running')return;const t=g.elapsed;if(id==='free'){c.ai.updateBot(p,1/60);}else{
 let en=g.actors.filter(x=>x.team!==p.team&&x.alive).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
 let x=en?en.x:g.map.width/2,y=en?en.y:g.map.height/2;
 let dx=x-p.x,dy=y-p.y,len=Math.max(1,Math.hypot(dx,dy)),sgn=len>330?1:len<190?-0.7:0;
 let moveX=dx/len*sgn + Math.cos(t*0.82)*0.60*(-dy/len),moveY=dy/len*sgn+ Math.cos(t*0.82)*0.60*(dx/len);let l=Math.max(1,Math.hypot(moveX,moveY));
 Object.assign(p.controls,{moveX:moveX/l,moveY:moveY/l,aimX:x,aimY:y,fire:true,reload:false,module:Math.floor(t*60)%420<2});
 }c.match.updateMatch(1/60,p.controls);c.render.updateTankVisuals(1/60);c.render.updateCamera(1/60);
}

const id=process.argv[2], start=+(process.env.START||0), dur=+(process.env.DUR||8), out=process.argv[3];
startCapture(id,id==='free'?0:2);
for(let m=0;m<start*60;m++)tick(id);
const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','24','-i','pipe:0','-vf','scale='+process.env.SIZE+':force_original_aspect_ratio=increase,crop='+process.env.SIZE+',setsar=1','-c:v','libx264','-threads','2','-preset','fast','-crf','20','-pix_fmt','yuv420p','-an',out],{stdio:['pipe','inherit','inherit']});
import {once} from 'node:events';
for(let n=0;n<dur*24;n++){for(let j=0;j<(n%2?3:2);j++)tick(id); c.render.draw();
 if(n===Math.floor(dur*24/2))fs.writeFileSync(out+'.png',canvas.toBuffer('image/png'));
 if(!ff.stdin.write(canvas.toBuffer('image/jpeg',90)))await once(ff.stdin,'drain');
}
ff.stdin.end();const [code]=await once(ff,'exit');if(code)process.exit(code);
