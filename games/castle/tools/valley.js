import { project, unproject } from './iso.js';
import { createCamera } from './camera.js';

const colors = ['#61c2ff','#ff785d'];

/** Ромб в пикселях игрового мира. @param {CanvasRenderingContext2D} c Холст.
 * @param {number} x Центр. @param {number} y Центр. @returns {void} */
function diamond(c,x,y) {
  c.beginPath();
  c.moveTo(x-16,y);c.lineTo(x,y-8);c.lineTo(x+16,y);c.lineTo(x,y+8);c.closePath();
}

/** Собирает статичный ландшафт один раз из серверной карты.
 * @param {object} world Снимок. @param {HTMLImageElement[]} images Текстуры.
 * @returns {HTMLCanvasElement} Карта с рамкой под кроны. */
export function landscape(world,[field,atlas]) {
  const surface=document.createElement('canvas');
  surface.width=1664;surface.height=1024;
  const c=surface.getContext('2d');
  c.translate(832,136);
  c.save();
  c.beginPath();c.moveTo(0,-8);c.lineTo(768,376);c.lineTo(0,760);c.lineTo(-768,376);c.closePath();c.clip();
  c.drawImage(field,390,196,887,490,-768,-8,1536,768);
  let s=world.seed;
  const rnd=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const sprites=[];
  for(let y=0;y<48;y++)for(let x=0;x<48;x++){
    const [u,v]=project(x,y), kind=world.terrain[y*48+x];
    if(kind==='f'||kind==='s') {
      const tree=kind==='f',w=tree?26+rnd()*24:22+rnd()*21;
      sprites.push({u:u+rnd()*9-4,v:v+rnd()*5-2,w,flip:rnd()>.5,rect:tree?[38,860,353,368]:[425,900,398,286]});
    }
    if(kind==='r'||kind==='w'||kind==='a') {
      c.save();diamond(c,u,v);c.clip();
      const [a,b]=kind==='w'?[29,316]:kind==='a'?[1275,739]:[756,490];
      c.drawImage(field,a+rnd()*10,b+rnd()*12,32,16,u-16,v-8,32,16);
      c.restore();
    }
  }
  c.restore();
  for(const [x,y,side] of [[5,24,0],[42,23,1]]){
    const [u,v]=project(x,y);
    sprites.push({u,v,side,w:109,rect:[60,26,330,393]});
  }
  for(const {u,v,w,rect,side,flip} of sprites.sort((a,b)=>a.v-b.v)){
    const h=w*rect[3]/rect[2], top=v-h*.87;
    c.fillStyle='#1a190f75';c.beginPath();c.ellipse(u+4,v,w*.46,w*.18,0,0,7);c.fill();
    c.save();c.translate(u,top);if(flip)c.scale(-1,1);
    c.drawImage(atlas,...rect,-w/2,0,w,h);c.restore();
    if(side!=null) {
      c.fillStyle='#291f16';c.fillRect(u,top-22,2,35);
      c.fillStyle=colors[side];c.fillRect(u+2,top-22,24,13);
      c.fillStyle='#fff6d7';c.fillRect(u+2,top-17,24,3);
    }
  }
  return surface;
}

/** Переводит координаты курсора в клетку. @param {object} camera Камера.
 * @param {number} u Смещение от центра. @param {number} v Смещение от центра.
 * @returns {number[]|null} Индексы в границах поля. */
export function pick(camera,u,v){
  const xy=unproject(u/camera.zoom+camera.x,v/camera.zoom+camera.y);
  return xy.every(n=>n>=0 && n<48)?xy:null;
}

/** Показывает только подтверждённое движение, интерполируя координаты снимков.
 * @param {HTMLCanvasElement} canvas Поле. @param {Function} order Приказ игрока.
 * @param {Function} fail Ошибка загрузки. @returns {object} Методы обновления и завершения. */
export function valley(canvas,order,fail){
  const camera=createCamera(canvas), c=canvas.getContext('2d'), figures=[];
  let state,slot,map,assets,frame,press,goal,last=performance.now(),disposed=false;
  camera.y=376;
  camera.setZoom(Math.min(1.6,Math.max(1,innerWidth/1030)));
  Promise.all(['meadow','buildings','people'].map(async name=>{
    const image=new Image();image.src='assets/'+name+'.webp';await image.decode();return image;
  })).then(images=>{if(!disposed)assets=images;}).catch(()=>{if(!disposed)fail();});
  const locate=e=>pick(camera,e.clientX-canvas.clientWidth/2,e.clientY-canvas.clientHeight/2);
  const move=e=>{
    const target=locate(e);
    if(target && order(...target))goal=target;
  };
  canvas.onpointerdown=e=>{press=e.isPrimary && e.button===0?e:null;};
  canvas.onpointercancel=()=>{press=null;};
  canvas.onpointerup=e=>{
    if(press && press.pointerId===e.pointerId && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)<6)move(e);
    press=null;
  };
  canvas.oncontextmenu=e=>{e.preventDefault();move(e);};

  /** @param {number} now Время браузера. @returns {void} */
  function draw(now){
    const dt=Math.min(.1,(now-last)/1000);last=now;
    camera.update(dt);
    const z=camera.zoom;
    const bound=Math.max(1,Math.abs(camera.x)/745+Math.abs(camera.y-376)/375);
    camera.x/=bound;camera.y=376+(camera.y-376)/bound;
    if(canvas.width!==canvas.clientWidth||canvas.height!==canvas.clientHeight){
      canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;
    }
    if(assets && state){
      map??=landscape(state,assets);
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
      c.setTransform(z,0,0,z,canvas.width/2-camera.x*z,canvas.height/2-camera.y*z);
      c.drawImage(map,-832,-136);
      if(goal) {
        diamond(c,...project(...goal));c.strokeStyle='#ffe7a3';c.lineWidth=2/z;c.stroke();
      }
      figures.forEach((p,i)=>{
        const [x,y]=p.pos, d=state.players[i];
        const fraction=p.left<=dt?1:dt/p.left;
        p.pos=[x+(d.x-x)*fraction,y+(d.y-y)*fraction];p.left=Math.max(0,p.left-dt);
        const [u,v]=project(...p.pos);
        if(i===slot && goal && goal[0]===d.x && goal[1]===d.y)goal=null;
        c.save();c.translate(u,v);c.globalAlpha=d.online?1:.45;
        c.fillStyle='#16221ccc';c.strokeStyle=colors[i];c.lineWidth=i===slot?2.5:1.5;
        c.beginPath();c.ellipse(0,0,13,6,0,0,7);c.fill();c.stroke();
        if(p.flip)c.scale(-1,1);
        const step=p.left>0?Math.floor(now/120)%4:1;
        c.drawImage(assets[2],step*362,362,362,362,-16,-32,32,32);
        c.fillStyle=colors[i];c.beginPath();c.moveTo(-6,-43);c.lineTo(6,-43);c.lineTo(0,-35);c.fill();c.restore();
      });
    }
    frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);
  const focus=()=>{
    const p=state.players[slot];
    [camera.x,camera.y]=project(p.x,p.y);camera.setZoom(2);
  };
  return {
    focus,
    zoom:delta=>camera.setZoom(camera.zoom+delta),
    update(next,side){
      const first=!state;
      next.players.forEach((p,i)=>{
        if(!p)return;
        const old=state?.players[i];
        if(!old || next.tick-state.tick>5)figures[i]={pos:[p.x,p.y],left:0,flip:i===1};
        else if(old.x!==p.x || old.y!==p.y){
          figures[i].left=.3;
          figures[i].flip=p.x-p.y<old.x-old.y;
        }
      });
      state=next;slot=side;
      if(first && innerWidth<850)focus();
    },
    clear(){goal=null;},
    destroy(){disposed=true;camera.destroy();cancelAnimationFrame(frame);},
  };
}
