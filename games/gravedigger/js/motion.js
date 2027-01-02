// Поза в локальной системе бойца. Ось X направлена вперёд, ноль — под стопами.
// Длины костей не меняются при смене действий. Отдельно задаётся проекция экипировки.
const tau = Math.PI * 2;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = t => Math.max(0,Math.min(1,t));
/** @param {number} a Начало. @param {number} b Конец. @param {number} t Время. @returns {number} Плавный переход 0…1. */
export function ease(a,b,t) {
  const f = clamp((t-a)/(b-a));
  return f*f*(3-2*f);
}
const pulse = (a,b,c,d,t) => ease(a,b,t)*(1-ease(c,d,t));

/** Находит сустав между плечом и кистью или тазом и стопой.
 * @param {number[]} root Корень. @param {number[]} goal Цель.
 * @param {number} a Первая кость. @param {number} b Вторая.
 * @param {number} bend Сторона сгиба ±1. @returns {number[][]} Три точки, дальняя ограничена длиной конечности. */
export function limb(root,goal,a,b,bend) {
  const dx=goal[0]-root[0], dy=goal[1]-root[1];
  const angle=Math.atan2(dy,dx);
  const dist=Math.max(Math.abs(a-b)+.01,Math.min(a+b-.01,Math.hypot(dx,dy)));
  const turn=angle+bend*Math.acos((a*a+dist*dist-b*b)/(2*a*dist));
  return [root,[root[0]+a*Math.cos(turn),root[1]+a*Math.sin(turn)],
    [root[0]+dist*Math.cos(angle),root[1]+dist*Math.sin(angle)]];
}

/** Итоговые веса фаз. Контакт совпадает с переходом через момент урона в battle.macro.
 * @param {object} p Боец. @returns {object} Коэффициенты и доля времени действия. */
export function phases(p) {
  const f=p.duration?clamp(1-p.t/p.duration):0;
  const a=p.action;
  const heavy=a==='heavy', light=a==='attack';
  let load=0,hit=0,follow=0,roll=0,turn=0;
  if(light||heavy){
    const t=p.duration-p.t, contact=heavy?.43:.13;
    load=pulse(0,contact*.66,contact*.69,contact,t);
    hit=pulse(contact*.65,contact,contact+.035,p.duration,t);
    follow=pulse(contact,contact+.08,contact+.1,p.duration,t);
  }else if(a==='windup'||a==='aim'){
    load=pulse(0,.55,.78,1,f);
    hit=ease(.76,1,f);
  }else if(a==='strike'||a==='throw'){
    hit=1; follow=ease(0,1,f);
  }else if(a==='recover'&&p.duration!==.36){
    hit=1-ease(0,.92,f); follow=hit;
  }else if(a==='rollPrep'){
    roll=ease(0,1,f)*.32;
  }else if(a==='roll'){
    roll=pulse(0,.18,.70,1,f);
    turn=tau*ease(.04,.89,f);
  }
  return {f,light,heavy,load,hit,follow,roll,turn};
}

/** Отрабатывает перенос стопы. В опорной части цикла она движется назад со скоростью корпуса.
 * @param {number} step Количество циклов. @param {number} length Длина двойного шага.
 * @returns {number[]} Продольная координата и высота. */
export function foot(step,length) {
  const t=step-Math.floor(step);
  if(t<.5)return [(.25-t)*length,0];
  const phase=(t-.5)*2;
  return [(ease(0,1,phase)-.5)*length*.5,Math.sin(Math.PI*phase)**2];
}

/** Вычисляет позу с учётом опоры, поворота и тяжести оружия.
 * @param {object} p Боец. @param {object} m Шаг, стойка и направление.
 * @param {number} time Секунды игры. @returns {object} Кости, углы и фазы для рисунка. */
export function skeleton(p,m,time) {
  const z=phases(p), {load,hit,follow,roll,turn,f}=z;
  const hero='flasks' in p, boss=p.boss, type=p.type;
  const guard=m.guard, walk=m.walk;
  const injury=p.hurt>0?Math.sin(Math.PI*clamp(p.hurt/(hero?.26:.13))):0;
  const stagger=p.action==='stagger'&&!p.stuck?1-ease(.25,1,f):0;
  const brace=p.action==='heal'||p.action==='revive'?pulse(0,.3,.74,1,f):0;
  const stuck=p.action==='stagger'&&p.stuck?1-ease(.76,1,f):0;
  const stop=stagger+injury*.6;
  const parry=p.parryFlash>0&&!stagger?Math.sin(Math.PI*p.parryFlash/.3):0;
  const recoil=(p.blockFlash||0)/.16;
  const swing=Math.sin(m.step*tau)*walk;
  const breath=Math.sin(time*3.2+p.id*1.9)*1.3;
  const slash=z.heavy||boss||type==='bellman'||type==='reaper'||p.kind==='return';
  const aim=Math.sin(p.angle);
  const vertical=hero&&Math.abs(aim)>.78&&p.action!=='roll';
  const lean=vertical?.07*swing-.21*load+.09*hit-.18*stop:.1+.17*walk+.27*hit+.08*follow-.28*load-.37*stop+.34*stuck+.74*roll+.15*guard+.3*brace;
  const hipX=10*hit-6*load-8*stop-3*guard;
  const hipY=-49+walk*(4+Math.cos(m.step*tau*2)*2)+5*guard+6*load+5*hit+7*stop+12*stuck+brace*13+roll*15;
  const sx=hipX+Math.sin(lean)*29,sy=hipY-Math.cos(lean)*29+breath;
  const legs=[-1,1].map(side=>{
    const [stride,up]=foot(m.step+(side>0?.5:0),m.length);
    if(vertical){
      const x=side*(13-4*walk)+stride*walk*.12;
      const y=-6+(stride*aim*.38-up*(m.stairs?18:12))*walk;
      const root=hipX+side*6;
      // На виде со спины сгиб колена направлен в глубину кадра.
      return [[root,hipY],[(root+x)*.5+side*2,(hipY+y)*.5],[x,y]];
    }
    const x=mix(side*(16+hit*7+guard*4),stride*m.dir+side*5,walk);
    const y=-5-up*walk*(m.stairs?19:13)+side*1.6;
    return limb([hipX+side*4,hipY],[mix(x,side*12-4,roll),mix(y,-31+side*4,roll)],26,26,-1);
  });
  const spear=type==='spear'||type==='sentinel';
  let handX=23+5*swing,handY=16+5*swing;
  let angle=-.35+.12*swing+aim*.35;
  if(spear){
    handX=16-17*load+22*hit+5*parry;
    handY=16-8*load+hit*(aim*18-10);
    angle=mix(-.84+.12*swing+load*.79,aim*1.12+.12,hit);
    angle=mix(angle,-1.43+.74*parry,guard);
  }else if(boss||type==='bellman'||type==='warden'){
    handX=18-21*load+15*hit-8*stuck;
    handY=17-52*load+13*stuck+hit*(aim*15-7);
    angle=.73-2.95*load+hit*(aim-.17)+stuck*.3;
  }else if(type==='votive'){
    handX=20-15*load+16*hit;
    handY=13-24*load+hit*aim*18;
    angle=mix(-1.44-.48*load+.07*swing,aim*.94+.22,hit);
  }else if(type==='thrower'&&p.kind==='lob'){
    handX=13-34*load+22*hit;
    handY=12-39*load-28*hit;
  }else{
    handX+=-load*(slash?30:11)+14*hit-10*follow;
    handY+=-load*(slash?49:26)+hit*(aim*21-10)+16*follow;
    angle+=-load*(slash?2.15:1.2)+hit*(.42+.75*aim)+.95*follow;
  }
  angle+=stop*.93-guard*.88*(spear?0:1)-.35*recoil;
  handX+=-8*stop-8*guard-10*recoil;
  handY+=10*stop-22*brace;
  if(vertical){
    handX=25+3*swing+load*12-hit*11;
    handY=mix(20-9*swing+guard*5-load*(z.heavy?41:19),32*aim,hit)-22*brace;
    const forward=Math.atan2(aim,Math.cos(p.angle)*(aim<0?1:-1));
    const ready=-.66+.2*swing+.62*aim-.37*guard;
    angle=mix(ready+load*(aim<0?.9:-1.3),forward,hit)+.34*follow;
  }
  const weapon=limb([sx+4,sy],[sx+mix(handX,9,roll),sy+mix(handY,26,roll)],18,19,1);
  const supportX=vertical?-24+guard*13-parry*10:hero||type==='shield'?(-12+guard*40+parry*12-recoil*7+hit*(hero?-4:46)):(handX-14);
  const supportY=vertical?22-15*guard-parry*14+7*swing:hero||type==='shield'?(22-12*guard-parry*10-7*hit):(handY+6);
  const off=limb([sx-6,sy+2],[sx+mix(supportX,7,roll),sy+mix(supportY,13,roll)],18,19,vertical?-1:1);
  return {...z,hero,vertical,lean,sx,sy,legs,weapon,off,hipX,hipY,stop,stuck,brace,
    angle:mix(angle,-.17-.16*Math.sin(turn),roll)-turn,guard,parry,swing,walk,breath,aim};
}

/** Выполняет только визуальное сглаживание, не меняя хитбоксы. @returns {Function} Опрос на кадре. */
export function createMotion(){
  const tracks=new Map();
  let room=-1;
  return function sample(p,scene,time,guest){
    if(scene!==room){tracks.clear();room=scene;}
    const key=('flasks' in p?'p':'e')+p.id;
    let m=tracks.get(key);
    const face=Math.cos(p.angle);
    if(!m||time<m.time||time-m.time>.3||Math.hypot(m.x-p.x,m.y-p.y)>115){
      m={x:p.x,y:p.y,step:0,time,walk:0,guard:0,dir:1,facing:face<0?-1:1,action:'idle'};
      tracks.set(key,m);
    }
    const dt=Math.min(.08,time-m.time);
    const oldX=m.x,oldY=m.y;
    // В гостевом браузере между двумя снимками доводим движение до цели за один сетевой такт.
    if(guest&&(m.target!==p)){
      m.target=p;m.fromX=m.x;m.fromY=m.y;m.at=time;
    }
    const u=guest?clamp((time-m.at)/.044):1;
    m.x=guest?mix(m.fromX,p.x,u):p.x;m.y=guest?mix(m.fromY,p.y,u):p.y;
    const distance=Math.hypot(m.x-oldX,m.y-oldY);
    if(Math.abs(face)>.07)m.facing=Math.sign(face);
    const walking=p.action==='walk'||p.action==='guard';
    // Частота кадров может превысить частоту симуляции. Считаем скорость между изменениями координат.
    if(distance>0){
      m.stride=clamp(distance/Math.max(.001,time-(m.moved??m.time))/80);
      m.moved=time;
    }
    m.walk=mix(m.walk,walking&&time-m.moved<.065?m.stride:0,1-Math.exp(-dt*26));
    m.stairs=scene===7;
    m.length=m.stairs?62:p.boss?86:96;
    if(walking&&distance>0){
      m.step+=distance/m.length/(p.boss?1.75:1);
      m.dir=mix(m.dir,Math.sign(m.x-oldX)*m.facing||1,.28);
    }
    const guarding=p.action==='guard'||(p.parryFlash>0&&p.action!=='stagger'&&p.action!=='attack'&&p.action!=='heavy');
    m.guard=mix(m.guard,Number(guarding),1-Math.exp(-dt*31));
    if(p.action!==m.action){m.action=p.action;m.started=time;}
    m.time=time;
    const visual=guest&&p.t>0?{...p,t:Math.max(0,p.t-Math.min(.05,time-m.at))}:p;
    return {...m,pose:skeleton(visual,m,time)};
  };
}
