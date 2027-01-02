import { ease } from './motion.js';

// Прямоугольники в атласах 1254×1254. Последняя пара — точка крепления в исходном рисунке.
const pieces={
  mail:['armor',72,14,295,403,250,245], shield:['armor',495,41,250,360,621,219],
  cape:['armor',810,10,430,408,1184,65], upper:['armor',93,428,248,389,217,525],
  lower:['armor',524,426,195,389,612,479], fist:['armor',902,505,294,206,1091,615],
  thigh:['armor',95,823,228,422,202,897], shin:['armor',500,825,250,420,599,898],
  plume:['faces',0,0,402,401,232,336], hood:['faces',440,22,365,393,640,317],
  wings:['faces',853,0,395,405,1054,328], brim:['faces',5,424,414,400,246,692],
  empty:['faces',430,417,381,408,612,704], skull:['faces',883,426,303,393,1035,703],
  shroud:['faces',28,825,320,429,206,1041], ribs:['faces',423,828,367,426,617,1083],
  sash:['faces',797,868,454,386,1132,942],
  sword:['weapons',20,9,1218,269,181,148], spear:['weapons',8,296,1237,177,419,365],
  anchor:['weapons',111,466,1062,357,205,645], chain:['weapons',11,826,1230,189,83,891],
  deer:['relics',76,2,305,366,219,263], raven:['relics',448,32,373,331,603,249],
  bell:['relics',877,0,352,365,1049,290], crown:['relics',14,373,399,407,254,661],
  tower:['relics',493,365,264,430,629,559], moss:['relics',890,374,301,422,1030,565],
  sickle:['relics',42,789,358,460,165,1141], hammer:['relics',495,796,260,455,626,1126],
  bomb:['relics',883,799,328,423,1015,1067],
  back0:['turns',19,0,293,364,179,327], back1:['turns',329,29,279,365,470,338],
  back2:['turns',618,2,322,344,780,330], back3:['turns',944,25,303,389,1092,298],
  front0:['turns',22,389,295,370,170,704], front1:['turns',328,400,280,355,470,704],
  front2:['turns',620,388,321,361,780,700], front3:['turns',943,418,308,340,1094,668],
  mantle0:['turns',13,772,302,482,170,833], mantle1:['turns',321,772,293,482,478,833],
  mantle2:['turns',635,772,298,482,786,833], mantle3:['turns',935,772,318,482,1098,833],
  candles:['watchers',90,0,264,386,213,326], horns:['watchers',469,3,305,384,613,295],
  mask:['watchers',859,0,340,388,1038,309], robe:['watchers',54,391,328,391,220,593],
  cuirass:['watchers',459,391,336,385,613,700], dress:['watchers',866,391,339,392,1038,550],
  staff:['watchers',153,783,132,471,222,1128], axe:['watchers',496,779,281,475,600,1134],
  wave:['watchers',925,784,205,470,1026,1156],
};
const headgear=['plume','hood','wings','brim'];
const gear={
  spear:['skull','ribs',1.04],shield:['skull','ribs',1.14],
  reaper:['deer','moss',1.12],thrower:['raven','moss',1.03],
  sentinel:['crown','mail',1.17],bellman:['bell','shroud',1.35],boss:['empty','shroud',1.78],
  votive:['candles','robe',1.18],warden:['horns','cuirass',1.31],mourner:['mask','dress',1.08],
};
const [cos,sin]=[Math.cos,Math.sin];
const mix=(a,b,u)=>a+(b-a)*u;

/** Создаёт рисовальщик по декодированным атласам.
 * @param {CanvasRenderingContext2D} c Контекст. @param {object} sheets Атласы по имени.
 * @returns {Function} Отрисовка сочленённого персонажа поверх сцены. */
export function createPuppet(c,sheets){
  // Сначала усредняем мелкие штрихи. Иначе при поворотах меча они мелькают между кадрами.
  const textures={};
  for(const [name,[sheet,x,y,w,h]] of Object.entries(pieces)){
    const tile=document.createElement('canvas');
    const scale=['hammer','sickle','shroud','cape','staff','axe','wave'].includes(name)?.5:.25;
    tile.width=Math.ceil(w*scale);tile.height=Math.ceil(h*scale);
    const pen=tile.getContext('2d');
    pen.imageSmoothingQuality='high';
    pen.drawImage(sheets[sheet],x,y,w,h,0,0,tile.width,tile.height);
    textures[name]=tile;
  }
  /** Ставит деталь на шарнир. Размер у одной кости одинаков на всех кадрах.
   * @param {string} name Деталь. @param {number} x Ось X. @param {number} y Ось Y.
   * @param {number} angle Поворот в радианах. @param {number} k Масштаб гравюры. */
  function part(name,x,y,angle,k){
    const [,sx,sy,w,h,ox,oy]=pieces[name];
    c.save(); c.translate(x,y); c.rotate(angle);
    c.drawImage(textures[name],(sx-ox)*k,(sy-oy)*k,w*k,h*k);
    c.restore();
  }
  /** @param {number[][]} points Суставы. @param {boolean} leg Нога или рука. */
  function bones([a,b,d],leg){
    const upper=Math.atan2(a[0]-b[0],b[1]-a[1]);
    const lower=Math.atan2(b[0]-d[0],d[1]-b[1]);
    part(leg?'thigh':'upper',...a,upper+(leg?.12:-.08),leg?.096:.073);
    part(leg?'shin':'lower',...b,lower+(leg?0:.09),leg?.091:.07);
  }
  /** Свободная часть цепи провисает при сближении концов.
   * @param {number[]} hand Кисть. @param {number[]} ring Кольцо. @param {number} sag Провис. */
  function links(hand,ring,sag){
    let [x,y]=hand;
    for(let j=1;j<=7;j++){
      const u=j/7,nx=mix(hand[0],ring[0],u),ny=mix(hand[1],ring[1],u)+sag*4*u*(1-u);
      const length=Math.hypot(nx-x,ny-y);
      c.save(); c.translate(x,y); c.rotate(Math.atan2(ny-y,nx-x));
      c.drawImage(textures.chain,44,3,43,44,-2,-2.6,length+4,10);
      c.restore(); x=nx;y=ny;
    }
  }
  /** Путь якоря задают тип и доля замаха. На ударе конец попадает в точку, вычисленную боем.
   * @param {object} p Могильщик. @param {object} z Поза. @param {number[]} hand Кисть.
   * @param {number} size Масштаб. @param {number} sign Сторона. */
  function anchor(p,z,hand,size,sign){
    const r=p.range/size;
    const idleX=80+4*z.swing,idleY=-11+z.breath;
    const swept=p.kind==='sweep';
    const phase=(p.action==='windup'?z.f:p.action==='strike'?1+z.f*.12:1.12);
    const spin=swept?Math.PI*2*ease(.49,1.12,phase):0;
    const angle=Math.atan2(sin(p.angle),cos(p.angle)*sign)+spin;
    const impact=p.action==='stagger'?z.stuck:z.hit;
    const high=p.action==='windup'?ease(0,.55,z.f):0;
    const release=swept?Math.max(impact,p.action==='windup'?ease(.36,.59,z.f):0):impact;
    // Якорь проходит над головой, не пересекая руку при переносе за спину.
    const lift=high*(1-release);
    let x=mix(idleX-190*high,r*cos(angle),release);
    let y=mix(idleY-104*high,r*sin(angle)-(swept?31:0),release)-99*sin(Math.PI*lift);
    if(z.stop){x-=z.stop*19;y-=z.stop*51;}
    const dir=Math.atan2(y-hand[1],x-hand[0]);
    const ring=[x-60*cos(dir),y-60*sin(dir)];
    links(hand,ring,Math.max(0,7*(1-release)));
    part('anchor',...ring,dir,.063);
  }
  /** @param {object} p Боец. @param {object} z Поза. @param {number} size Рост. @param {number} sign Сторона. */
  function weapon(p,z,size,sign){
    const hand=z.weapon[2],type=p.type;
    if(p.boss)anchor(p,z,hand,size,sign);
    else if(type==='warden'||type==='votive'||type==='mourner'){
      const name=type==='warden'?'axe':type==='votive'?'staff':'wave';
      part(name,...hand,z.angle+Math.PI/2,type==='warden'?.254:.223);
    }else if(type==='reaper'||type==='bellman'){
      part(type==='reaper'?'sickle':'hammer',...hand,z.angle+Math.PI/2,type==='reaper'?.21:.28);
    }else if(type==='spear'||type==='sentinel'){
      part('spear',...hand,z.angle,.093);
    }else if(type==='thrower'&&p.kind==='lob'){
      if(p.action==='aim')part('bomb',...hand,-.28,.08);
    }else if(!z.brace){
      part('sword',...hand,z.angle,type==='thrower'?.042:.069);
    }
    part('fist',...hand,(z.angle+z.turn)*.43,.039);
  }
  /** @param {object} p Боец. @param {object} z Поза. @param {number} sign Направление. */
  function sparks(p,z,sign){
    const bright=p.parryFlash>0;
    const t=bright?1-p.parryFlash/.3:1-p.blockFlash/.16;
    if(!(t>=0&&t<1)||p.action==='stagger')return;
    c.save();
    c.translate(...(z.hero||p.type==='shield'?z.off:z.weapon)[2]);
    c.lineWidth=bright?2.1:1.3; c.globalAlpha=1-t;
    for(let i=0;i<(bright?16:6);i++){
      const a=i*2.4+sign*.3, r=(12+42*t)*(1+i%4*.14);
      c.strokeStyle=i%2?'#ffbd54':'#fffbea';
      c.beginPath(); c.moveTo(r*.35*cos(a),r*.35*sin(a)+t*t*26);
      c.lineTo(r*cos(a),r*sin(a)+t*t*26); c.stroke();
    }
    c.restore();
  }
  /** @param {object} p Боец. @param {object} m Сглаженный шаг. @param {number} time Время в секундах. */
  return function drawBody(p,m,time){
    const z=m.pose,sign=z.vertical?(z.aim<0?1:-1):m.facing;
    const [head,body,size]=z.hero?[headgear[p.id],'mail',1]:gear[p.type];
    c.save();c.scale(sign*size,size);
    if(z.turn){
      // Перенос веса на плечо, через согнутую спину и обратно на опорную ногу.
      c.translate(6*z.roll,-50+5*z.roll);c.rotate(z.turn);c.translate(-10*z.roll,50-8*z.roll);
    }
    const {hipX:x,hipY:y,sx,sy,lean}=z;
    const toss=.12*sin(time*4+p.id)+.25*z.walk+.67*z.roll+.23*z.hit;
    if(z.vertical){
      if(z.aim>0)part('mantle'+p.id,sx,sy,.09*z.swing,.134);
    }else if(z.hero&&p.id!==0){
      part('mantle'+p.id,sx-6,sy,toss+.43,.138);
    }else if(z.hero||p.boss||p.type==='sentinel'||p.type==='bellman'){
      part('cape',sx-6,sy-2,toss-.29,p.boss?.207:.17);
    }
    bones(z.legs[1],true);
    bones(z.weapon,false);
    bones(z.legs[0],true);
    const tunic={shroud:.18,mail:.151,robe:.166,cuirass:.142,dress:.185};
    part(body,x,y,lean,tunic[body]||.131);
    if(z.hero&&!p.id&&!z.vertical)part('sash',x,y,toss-.04,.104);
    if(z.vertical){
      if(z.aim<0)part('mantle'+p.id,sx,sy,.09*z.swing+.055*sin(time*4),.148);
      part((z.aim<0?'back':'front')+p.id,sx,sy-1,lean*.4,.123);
    }else part(head,sx+1,sy-1,lean*.42+z.aim*.17+z.stop*.34+z.roll*.5,
      head==='plume'||head==='crown'?.115:head==='empty'||head==='deer'||head==='horns'?.14:.106);
    weapon(p,z,size,sign);
    bones(z.off,false);
    if(z.hero||p.type==='shield'){
      part(p.type==='shield'?'tower':'shield',...z.off[2],.26-.56*z.guard+.54*z.parry+z.swing*.08,.135);
    }
    sparks(p,z,sign);
    c.restore();
    if(p.action==='throw'){
      const f=z.f, h=z.weapon[2], flight=4*f*(1-f);
      part('bomb',mix(h[0]*sign*size,p.aimX-m.x,f),mix(h[1]*size,p.aimY-m.y,f)-flight*133,f*6,.079);
    }
  };
}
