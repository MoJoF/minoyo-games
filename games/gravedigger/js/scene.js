// Горизонтальная галерея и вертикальная лестница занимают несколько экранов.
export const SCENES=['chapel','crypt','court','yard','bridge','grove','gallery','ascent'];
const bounds=(v,low,high)=>Math.max(low,Math.min(v,high));

/** Вычисляет прямоугольник камеры. В проходе локальный отряд остаётся целиком в кадре.
 * @param {number} room Сцена. @param {object[]} party Точки слежения.
 * @param {number} aspect Отношение ширины окна к высоте.
 * @param {boolean} narrow Узкий телефон. @returns {object} Экран в мировых единицах. */
export function camera(room,party,aspect,narrow) {
  const w=room===6?2172:room===7?941:1280,h=room===6?724:room===7?1672:720;
  const xs=party.map(p=>p.x),ys=party.map(p=>p.y);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const portrait=narrow&&party.length===1;
  const ratio=portrait?Math.max(.67,Math.min(1.12,aspect*1.5)):16/9;
  const base=portrait?Math.max(530,ratio*620):room===7?941:1280;
  const width=Math.max(base, x1-x0+225, (y1-y0+245)*ratio);
  const height=width/ratio;
  const left=width>=w?(w-width)/2:bounds((x0+x1-width)/2,0,w-width);
  const headroom=room===7?Math.min(106,(height-y1+y0)/2-55):48;
  const top=height>=h?(h-height)/2:bounds((y0+y1-height)/2-headroom,0,h-height);
  return {w,h,left,top,width,height};
}

/** Рисует блики ламп, пыль в часовне, снег, ветер и расходящиеся круги.
 * @param {CanvasRenderingContext2D} c Поле. @param {object} s Состояние. @param {number} t Секунды. */
export function weather(c,s,t){
  const lights=[
    [[180,90],[440,158],[584,154],[866,144]],
    [[234,404],[1042,404],[436,160],[844,160]],[],[],
    [[300,229],[981,229],[645,567]],[],
    [[245,317],[400,286],[556,278],[678,310],[827,353],[1035,269],[1142,269],[1222,420],[1405,335],[1564,280],[1732,265],[1900,292]],
    [[227,1321],[657,1320],[206,952],[611,948],[469,689],[697,579],[332,482],[335,311],[649,320]],
  ][s.room];
  c.save();
  for(const [x,y] of lights){
    const r=38+6*Math.sin(t*14+x)+3*Math.sin(t*19+y);
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#ffe78b90');g.addColorStop(1,'#ef752000');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  if(s.room===3||s.room===5){
    for(const p of [...s.players,...s.enemies]){
      const f=(t*1.7+p.id*.33)%1;
      c.strokeStyle='rgba(255,249,232,'+(.85-f*.8)+')';c.lineWidth=1.8;
      c.beginPath();c.ellipse(p.x,p.y,18+f*44,5+f*9,0,0,Math.PI*2);c.stroke();
    }
  }
  const snow=s.room===2,wind=s.room===4;
  for(let i=0;i<(snow?145:42);i++){
    const x=(i*377+t*(wind?150:17)+Math.sin(t+i)*14)% (s.room===6?2172:1280);
    const y=(i*91+t*(snow?36:9)+13*Math.cos(i+t*.6))%(s.room===7?1672:720);
    c.fillStyle=snow?'#fffaf0c0':wind?'#37271e70':'#ffd68080';
    c.fillRect(x,y,wind?4:1+i%3,1+i%2);
  }
  c.restore();
}

/** Опасность показывается до контакта, метательная цель остаётся на земле.
 * @param {CanvasRenderingContext2D} c Поле. @param {object} e Противник. */
export function warning(c,e){
  if(!['windup','strike','aim','throw'].includes(e.action))return;
  const lob=e.kind==='lob', hit=e.action==='strike', full=lob||e.arc>=Math.PI*2;
  const x=lob?e.aimX:e.x,y=lob?e.aimY:e.y;
  const a=full?0:e.angle-e.arc/2,b=full?Math.PI*2:a+e.arc;
  const f=lob&&e.action==='aim'?0:1-e.t/e.duration;
  c.beginPath();
  if(!full)c.moveTo(x,y);
  c.arc(x,y,e.range,a,b);c.closePath();
  c.fillStyle=hit?'#fff2ca91':'#981e1445';c.fill();
  c.strokeStyle=hit?'#fff2ca':'#84261d';c.lineWidth=2;c.stroke();
  c.beginPath();c.arc(x,y,e.range*Math.max(0,f),a,b);
  c.strokeStyle=e.t<.16?'#fff8d7':'#c55c23';c.lineWidth=4;c.stroke();
  if(e.kind==='flame'){
    // Искры бегут от посоха за несколько мгновений до вспышки.
    for(let i=0;i<45;i++){
      const t=(i*.39+f*2)%1, d=e.range*t*(hit?1:f);
      const dir=e.angle+Math.sin(i*1.86)*e.arc*.45;
      c.fillStyle=i%3?'#ffb533':'#fff4b2';
      c.fillRect(x+Math.cos(dir)*d,y+Math.sin(dir)*d-t*(hit?18:6),3,hit?18:5);
    }
  }
}

/** @param {CanvasRenderingContext2D} c Поле. @param {object} a Плита, в которой застревает якорь. */
export function crackedStone(c,a){
  c.save();c.translate(a.x,a.y);c.lineWidth=2;
  c.strokeStyle='#7a4729ae';c.beginPath();c.arc(0,0,a.r,0,Math.PI*2);c.stroke();
  for(let i=0;i<8;i++){
    const dir=i*.785;c.beginPath();c.moveTo(0,0);
    for(let k=1;k<=7;k++){
      const d=dir+.14*Math.sin(k*9+i);
      c.lineTo(10*k*Math.cos(d),10*k*Math.sin(d));
    }
    c.strokeStyle='#382421a0';c.stroke();
  }
  c.restore();
}
