import { TEXT as T } from '../texts.js';
import { CACHE } from './world.js';
import { SCENES, camera, weather, warning, crackedStone } from './scene.js';
import { createMotion } from './motion.js';
import { createPuppet } from './puppet.js';

const paper='#fff1cf', ink='#191513', copper='#ecaa5d';
const colors=[copper,'#9ed4e3','#c3dd94','#e6a5bd'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** @param {HTMLCanvasElement} canvas Поле. @returns {Promise<Function>} Отрисовка после декодирования гравюр. */
export async function createRenderer(canvas){
  const sheets={};
  await Promise.all([...SCENES,'armor','faces','weapons','relics','turns','watchers'].map(async name=>{
    const img=new Image();
    img.src='assets/'+name+'.webp';
    await img.decode();sheets[name]=img;
  }));
  const c=canvas.getContext('2d'),body=createPuppet(c,sheets),sample=createMotion();
  let lastRoom,arrival=0;

  /** @param {string} text Подпись. @param {number} x Центр. @param {number} y Высота.
   * @param {number} size Кегль. @param {string} color Тон. @param {number} max Допустимая ширина. */
  function tag(text,x,y,size=21,color=paper,max=1250){
    c.font='bold '+size+'px Georgia,serif';c.textAlign='center';c.textBaseline='middle';
    const w=Math.min(max,c.measureText(text).width+20);
    c.fillStyle='#14100dee';c.fillRect(x-w/2,y-size*.76,w,size*1.52);
    c.fillStyle=color;c.fillText(text,x,y+1,max-15);
  }
  /** @param {number} x Начало. @param {number} y Высота. @param {number} w Длина. @param {number} f Доля. @param {string} color Тон. */
  function bar(x,y,w,f,color){
    c.fillStyle=ink;c.fillRect(x-2,y-2,w+4,11);c.fillStyle=color;c.fillRect(x,y,w*f,7);
  }
  /** @param {object} p Боец. @param {object} m Его поза. @param {number} time Время игры.
   * @param {object} s Мир с дарами и составом отряда. */
  function actor(p,m,time,s){
    const hero='flasks' in p,tone=hero?colors[p.id]:'#982a1b';
    c.save();c.translate(m.x,m.y);
    if(!p.hp){tag('† '+(p.id+1),0,-10,26,tone);c.restore();return;}
    c.beginPath();c.ellipse(0,0,p.boss?67:32,p.boss?15:8,0,0,Math.PI*2);
    c.fillStyle='#21160f80';c.fill();c.lineWidth=2;c.strokeStyle=tone;c.stroke();
    if(hero&&s.veil&&p.action==='roll'){
      for(let i=1;i<=9;i++){
        const r=5*i;
        c.beginPath();c.ellipse(-r*Math.cos(p.angle),-24-r*Math.sin(p.angle)+6*Math.sin(i+time*15),20-i*1.5,14-i,0,0,Math.PI*2);
        c.fillStyle='#27203944';c.fill();
      }
    }
    if(!hero&&!p.boss){
      const label=['bellman','warden','votive'].includes(p.type)?-184:-156;
      if(p.action==='idle'||p.action==='walk')tag(T.foes[p.type],0,label,15);
      else if(p.action==='stagger')tag(T.vulnerable,0,label,16,copper);
      if(p.hp<p.maxHp)bar(-34,label+13,68,p.hp/p.maxHp,'#ba4936');
    }
    body(p,m,time);
    if(hero){
      if(s.players.length>1)tag(String(p.id+1),0,16,17,tone);
      if(p.action==='heal'||p.action==='revive')tag(T.touch[p.action]||T.revive,0,-124,18,tone);
    }
    if(p.action==='stagger'&&(hero||p.boss))tag(T.vulnerable,0,hero?44:22,18,copper);
    c.restore();
  }
  /** @param {object} s Мир. @param {object} input Устройство. @param {object} cam Видимая часть.
   * @param {number} time Время. @param {object[]} party Игроки, видящие подсказки. */
  function doors(s,input,cam,time,party){
    const {left,top,width,height}=cam;
    const buttons=input.dev==='touch'?T.touch:T.controls[input.dev==='pad'?input.brand:'keys'];
    const targets=s.exits.slice();
    const labels=[];
    if(s.room===6&&!s.cache)targets.push({...CACHE,need:'heavy',to:null,open:s.bell});
    for(const e of targets){
      if(e.need==='fight')continue;
      const close=party.some(p=>p.hp&&Math.hypot(p.x-e.x,p.y-e.y)<=95);
      const canBreak=e.need==='heavy'&&s.bell;
      const active=e.open||canBreak;
      const x=e.x,y=e.y;
      const border=x<left||x>left+width||y<top||y>top+height;
      if(border){
        if(active){
          const arrow=x<left?'←':x>left+width?'→':y<top?'↑':'↓';
          tag(arrow,clamp(x,left+30,left+width-30),clamp(y,top+95,top+height-74),23,copper);
        }
        continue;
      }
      const title=e.to===null?T.cache:e.need==='heavy'?T.seal:T.names[e.to];
      const caption=close?(active?buttons[e.need]+'  ·  '+title:T.lock[e.need]):title;
      const center=clamp(x,left+124,left+width-124);
      const color=active?copper:'#cfc1af';
      const near=s.players.filter(p=>p.hp&&Math.abs(p.x-center)<148&&Math.abs(p.y-y)<148);
      const labelY=Math.max(top+88,Math.min(y-(close?137:43),...near.map(p=>p.y-142)));
      c.save();c.translate(x,y);c.rotate(Math.PI/4);
      const r=9+1.4*Math.sin(time*4);
      c.fillStyle=ink;c.strokeStyle=color;c.lineWidth=2;
      c.fillRect(-r,-r,r*2,r*2);c.strokeRect(-r,-r,r*2,r*2);
      if(active){c.fillStyle=color;c.fillRect(-4,-4,8,8);}
      c.restore();
      if(close||active||e.need==='roll'||e.need==='heavy'){
        labels.push([caption,center,labelY,close?21:18,color,242]);
      }
    }
    return labels;
  }
  /** @param {object} s Снимок. @param {object} input Управление. @param {number} time Время.
   * @param {string} hint Подсказка. @param {number} seat Сетевое место. @param {boolean} guest Сглаживать снимки. */
  return function draw(s,input,time,hint,seat,guest=false){
    if(lastRoom!==s.room){arrival=time;lastRoom=s.room;}
    const portrait=innerHeight>innerWidth&&innerWidth<750;
    const me=s.players.find(p=>p.id===seat)||s.players[0];
    const party=seat===undefined?s.players:[me];
    const sprites=[...s.players,...s.enemies.filter(e=>e.hp)].map(p=>({p,m:sample(p,s.room,time,guest)}));
    const tracked=sprites.filter(({p})=>party.includes(p)&&p.hp).map(o=>o.m);
    const cam=camera(s.room,tracked.length?tracked:party,innerWidth/innerHeight,portrait);
    const ratio=Math.min(devicePixelRatio,2),w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
    const scale=Math.min(innerWidth/cam.width,(portrait?Math.max(260,innerHeight-238):innerHeight)/cam.height);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);
    c.save();c.translate(w/2,h/2-(portrait?42*ratio:0));c.scale(scale*ratio,scale*ratio);
    c.translate(-cam.left-cam.width/2,-cam.top-cam.height/2);
    c.beginPath();c.rect(cam.left,cam.top,cam.width,cam.height);c.clip();
    c.drawImage(sheets[SCENES[s.room]],0,0,cam.w,cam.h);
    weather(c,s,time);
    for(const slab of s.slabs)crackedStone(c,slab);
    const labels=doors(s,input,cam,time,party);
    for(const e of s.enemies)if(e.hp)warning(c,e);
    for(const {p,m} of sprites.sort((a,b)=>a.m.y-b.m.y))actor(p,m,time,s);
    for(const label of labels)tag(...label);
    if(time-arrival<.24){
      c.fillStyle='rgba(12,9,6,'+(.7*(1-(time-arrival)/.24))+')';
      c.fillRect(cam.left,cam.top,cam.width,cam.height);
    }
    c.restore();
    // Интерфейс сохраняет размер, даже когда локальным игрокам приходится разойтись.
    c.setTransform(ratio,0,0,ratio,0,0);
    const ui=Math.min(innerWidth/1280,innerHeight/720);
    const unit=portrait?Math.min(innerWidth/550,1):ui;
    c.save();c.scale(unit,unit);
    const across=innerWidth/unit, y=portrait?Math.max(92,(innerHeight-84-cam.height*scale)/2/unit):0;
    const strip=portrait?Math.min(185,(across-20)/party.length):218;
    party.forEach((p,i)=>{
      const x=14+i*strip;
      tag((seat===p.id?T.you+' ':'')+(p.id+1)+'   ·   '+T.flasks+'  '+p.flasks,x+(strip-20)/2,y+25,19,colors[p.id],strip-15);
      bar(x,y+43,strip-20,p.hp/p.maxHp,'#c5533c');bar(x,y+56,strip-20,p.stamina/100,'#9aa56c');
    });
    tag(T.names[s.room],portrait?across*.5:across-300,portrait?y+92:32,24,paper,260);
    if(s.room===3&&s.enemies[0]?.hp){
      const span=portrait?across*.8:680;
      const row=portrait?y+cam.height*scale/unit-50:innerHeight/unit-70;
      tag(T.name,across/2,row-22,23,copper);bar((across-span)/2,row,span,s.enemies[0].hp/s.enemies[0].maxHp,'#bd462b');
    }
    if(hint&&!portrait)tag(hint,across/2,innerHeight/unit-25,19);
    c.restore();
    if(input.stick){
      for(const [x,y,r] of [[input.stick.x,input.stick.y,46],[input.stick.cx,input.stick.cy,19]]){
        c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle='#231a14a0';c.fill();c.strokeStyle=paper;c.lineWidth=2;c.stroke();
      }
    }
  };
}
