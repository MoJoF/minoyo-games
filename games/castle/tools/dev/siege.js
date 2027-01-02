// Графический сценарий. Все координаты в пикселях карты, без команд симуляции.
export const colors=['#2061a0','#bc3523','#8d4bb3','#da9822'];
export const extras=[[9,3,400,414],[422,29,392,384],[838,48,407,363],
  [10,461,407,362],[418,502,417,284],[845,434,400,387],
  [7,920,408,282],[490,845,299,390],[923,845,298,390]];

/** Заменяет синий краситель с сохранением светотени. @param {Uint8ClampedArray} data Копия RGBA.
 * @param {number} team Индекс стороны. @returns {void} Меняет только окрашенные пиксели копии. */
export function dye(data,team) {
  const color=parseInt(colors[team].slice(1),16);
  for(let i=0;i<data.length;i+=4){
    const r=data[i], g=data[i+1], b=data[i+2];
    if(!data[i+3] || b-r<10 || b-g<5) continue;
    const light=Math.min(1.55,(b+g)*.006);
    data[i]=(color>>16)*light;
    data[i+1]=(color>>8&255)*light;
    data[i+2]=(color&255)*light;
  }
}

/** Готовит уменьшенные цветовые варианты атласа.
 * @param {HTMLImageElement} image Исходник. @param {number} scale Доля разрешения.
 * @returns {object} Холсты сторон и масштаб. */
export function costumes(image,scale) {
  const w=Math.round(image.width*scale), h=Math.round(image.height*scale);
  const variants=colors.map((_,i)=>{
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d');
    c.imageSmoothingQuality='high';
    c.drawImage(image,0,0,w,h);
    const pixels=c.getImageData(0,0,w,h);
    dye(pixels.data,i);
    c.putImageData(pixels,0,0);
    return canvas;
  });
  return {variants,scale};
}

/** Состояние зацикленного показа осады. @param {number} t Секунды от запуска.
 * @returns {object} Положение тарана, фазы пожара и разрушения. */
export function siegeState(t) {
  const time=t%12;
  const travel=time<5?time/5:1-.12*(1-Math.cos((time-5)*Math.PI*2));
  return {time,x:658+80*travel,y:839-122*travel,burning:time>=3 && time<9,ruined:time>=9};
}

/** Квадратичная дуга и угол касательной. @param {number[]} from Точка выстрела.
 * @param {number[]} to Точка попадания. @param {number} p Доля времени полёта 0…1.
 * @returns {number[]} Позиция и угол в радианах. */
export function trajectory([a,b],[x,y],p) {
  return [a+(x-a)*p,b+(y-b)*p-216*p*(1-p),Math.atan2(y-b-216+432*p,x-a)];
}

/** Добавляет отряд к общей сортировке по глубине. @param {object[]} batch Список кадра.
 * @param {number} time Время осады. @param {number} team Защитники. @returns {void} */
export function attackers(batch,time,team) {
  const {x,y}=siegeState(time), side=(team+1)%4;
  batch.push({id:15,x,y,w:80,side});
  for(let i=0;i<10;i++) {
    const row=Math.floor(i/5), step=i%5;
    batch.push({id:19+Math.floor(Math.min(time,5)*5+i)%2,side,x:x-81+step*25-row*12,y:y+26+row*19+step*3,w:22});
  }
  for(let i=0;i<4;i++) batch.push({id:11,side,x:821+20*i,y:872-8*i,w:24,frame:1});
}

/** Создаёт детерминированную текстуру пламени по слоям шума.
 * @returns {Function} По времени в секундах возвращает прозрачную текстуру. */
export function fireTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=84;canvas.height=84;
  const ctx=canvas.getContext('2d'), pixels=ctx.createImageData(84,84);
  const noise=(x,y)=>{
    const v=Math.sin(x*73.71+y*113.27)*43758.54;
    return v-Math.floor(v);
  };
  const sample=(x,y)=>{
    const a=Math.floor(x), b=Math.floor(y), f=x-a, g=y-b;
    return (noise(a,b)*(1-f)+noise(a+1,b)*f)*(1-g)+(noise(a,b+1)*(1-f)+noise(a+1,b+1)*f)*g;
  };
  let last=-1;
  return time=>{
    const frame=Math.floor(time*24);
    if(frame===last)return canvas;
    last=frame;
    pixels.data.fill(0);
    time=frame/24;
  for(let y=0;y<84;y++) for(let x=0;x<84;x++){
    const h=(72-y)/72, u=x-42-8*h;
    const v=y+time*66;
    const wave=sample(x/10,v/19)*.7+sample(x/4,v/7)*.22+sample(x/2,v/3)*.08;
    const heat=wave+.40-Math.abs(h)*1.05-Math.max(0,h-.69)*1.5-Math.pow(u/35,4)-Math.max(0,-h*6);
    if(heat<=0)continue;
    const i=(y*84+x)*4;
    pixels.data[i]=210+heat*170;
    pixels.data[i+1]=44+heat*270;
    pixels.data[i+2]=Math.max(0,heat-.54)*430;
    pixels.data[i+3]=Math.min(238,heat*615)*Math.min(1,y/12,(83-y)/6,x/7,(83-x)/7);
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
  };
}

/** Рисует огонь на крыше, дым и искры. @param {CanvasRenderingContext2D} c Холст.
 * @param {number} time Секунды цикла. @param {Function} flame Текстура. @param {object} opt Настройки эффектов. @returns {void} */
export function blaze(c,time,opt,flame) {
  c.save();c.translate(1005,782);
  const strength=Math.min(1,(time-3)*2);
  if(opt.smoke) for(let i=0;i<28;i++){
    const p=(i/28+time*.54)%1;
    c.fillStyle='rgba(44,39,34,'+(.32*(1-p)*strength)+')';
    c.beginPath();c.arc(40*p+Math.sin(i*33)*13,-p*130-15,7+20*p,0,7);c.fill();
  }
  if(opt.fire) {
    c.globalCompositeOperation='lighter';
    const aura=c.createRadialGradient(0,-9,0,0,-9,60);
    aura.addColorStop(0,'#ff5300aa');aura.addColorStop(1,'#ff3d0000');
    c.globalAlpha=strength;c.fillStyle=aura;c.fillRect(-60,-69,120,120);
    c.globalCompositeOperation='source-over';
    c.drawImage(flame(time),-42,-72);
    c.fillStyle='#ffcd55';
    for(let i=0;i<17;i++){
      const p=(i/17+time*.69)%1;
      c.globalAlpha=strength*(1-p);
      c.fillRect(26*Math.sin(i*8)+p*15,-105*p,1,2);
    }
  }
  c.restore();
}

/** Рисует залп и частицы при попадании. @param {CanvasRenderingContext2D} c Холст.
 * @param {number} t Секунды цикла. @param {object} opt Переключатели. @returns {void} */
export function volley(c,t,opt) {
  const state=siegeState(t);
  for(let i=0;i<7;i++){
    const incendiary=i===6;
    if(incendiary && (state.time<2.05 || state.time>3.55))continue;
    const p=incendiary?state.time-2.05:(state.time+i*.25)%1.5;
    const from=incendiary?[881,838]:i%2?[1054,497]:[538,471];
    const target=siegeState(Math.min(11.99,Math.max(0,state.time+.95-p)));
    const to=incendiary?[1005,775]:[target.x-26+i*9,target.y-23];
    if(p<.95 && opt.arrows){
      const [x,y,a]=trajectory(from,to,p/.95);
      c.save();c.translate(x,y);c.rotate(a);
      c.fillStyle='#382216';c.fillRect(-19,-1,19,2);
      c.fillStyle='#ffe6a7';c.fillRect(-18,-1.5,4,3);
      c.fillStyle=incendiary?'#ff7920':'#d2d3ce';
      c.beginPath();c.moveTo(-3,-2);c.lineTo(3,0);c.lineTo(-3,2);c.fill();
      c.restore();
    }
    if(p>=.95 && opt.hits) {
      c.save();c.translate(...to);
      const q=(p-.95)/.55;
      c.globalAlpha=1-q;
      for(let k=0;k<11;k++){
        c.fillStyle=k%2?'#ffe78e':'#db8532';
        c.fillRect(Math.cos(k*13)*19*q,Math.sin(k*13)*21*q+22*q*q,3,2);
      }
      c.restore();
    }
  }
}
