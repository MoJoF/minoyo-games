import { project } from './iso.js';

// Области атласа и вертикальные опоры относительно верхнего края.
const sprites = [[0,0,64,64,47],[64,0,32,32,24],[96,0,32,32,24],[64,32,32,32,29],
  [96,32,32,16,11],[96,48,16,16,11]];

/** Загружает атлас и один раз перекрашивает диапазон стороны в каждом варианте.
 * @param {HTMLImageElement} image Загруженный PNG. @returns {HTMLCanvasElement[]} Кеш сторон. */
export function teams(image) {
  const base = [0x153f65,0x087f9f,0x42d6dc];
  return [base,[0x72212e,0xc83b34,0xff9362],[0x482353,0x8d4baf,0xe4a4f8],[0x74432d,0xd88d17,0xffed75]].map(colors => {
    const sheet = document.createElement('canvas');
    sheet.width = image.width;
    sheet.height = image.height;
    const ctx = sheet.getContext('2d');
    ctx.drawImage(image,0,0);
    const data = ctx.getImageData(0,0,sheet.width,sheet.height), a = data.data;
    for (let i=0;i<a.length;i+=4) {
      const index = base.indexOf(a[i]*65536+a[i+1]*256+a[i+2]);
      if (index < 0) continue;
      const rgb = colors[index];
      a[i] = rgb>>16; a[i+1] = rgb>>8 & 255; a[i+2] = rgb & 255;
    }
    ctx.putImageData(data,0,0);
    return sheet;
  });
}

/** Запекает ромбы в единое полотно без швов при дробном масштабе.
 * @param {Array} tiles Ромбы 48×48. @param {CanvasImageSource} sheet Атлас. @returns {HTMLCanvasElement} Земля. */
export function ground(tiles, sheet) {
  const map = document.createElement('canvas');
  map.width = 1536;
  map.height = 768;
  const ctx = map.getContext('2d');
  for (const {point:[x,y],tile} of tiles) ctx.drawImage(sheet,tile*32,64,32,16,x+752,y+384,32,16);
  return map;
}

/** Рисует мир с привязкой к опорам. @param {CanvasRenderingContext2D} ctx Экран.
 * @param {object} view Камера. @param {object} scene Земля, объекты и атлас.
 * @param {object} options Отладочное отображение. @param {number} t Секунды анимации. @returns {void} */
export function render(ctx,view,{map,objects,sheet},options,t) {
  const {width,height} = ctx.canvas, zoom = view.zoom;
  const ox = Math.round(width/2-view.x*zoom), oy = Math.round(height/2-view.y*zoom);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#102629';
  ctx.fillRect(0,0,width,height);
  ctx.setTransform(zoom,0,0,zoom,ox,oy);
  ctx.drawImage(map,-768,-392);
  if (options.grid) {
    ctx.beginPath();
    for (let i=-24.5;i<24;i++) {
      ctx.moveTo(...project(i,-24.5)); ctx.lineTo(...project(i,23.5));
      ctx.moveTo(...project(-24.5,i)); ctx.lineTo(...project(23.5,i));
    }
    ctx.lineWidth = 1/zoom;
    ctx.strokeStyle = '#10372766';
    ctx.stroke();
  }
  const visible = [];
  for (const o of objects) {
    const [u,v] = project(o.x,o.y);
    if (Math.abs((u-view.x)*zoom)>width/2+zoom*36 || Math.abs((v-view.y)*zoom)>height/2+zoom*64) continue;
    const x = Math.round(u), y = Math.round(v), unit = o.type >= 6;
    const frame = options.motion ? (Math.floor(t*10)+o.frame)%4 : options.frame;
    const rect = unit ? [(o.type-6)*32+frame*8,80,8,16,15] : sprites[o.type];
    visible.push({o,x,y,rect});
    if (options.shadows) {
      ctx.beginPath();
      ctx.fillStyle = '#102a2961';
      ctx.ellipse(x+rect[2]*.11,y+1,rect[2]*.48,unit?1.6:rect[2]*.2,0,0,Math.PI*2);
      ctx.fill();
    }
  }
  visible.sort((a,b)=>a.o.z-b.o.z || a.o.type-b.o.type);
  for (const {o,x,y,rect:[sx,sy,w,h,anchor]} of visible) {
    const left = x-w/2, top = y-anchor;
    if (o.flip && o.type!==5) { ctx.save(); ctx.translate(2*x,0); ctx.scale(-1,1); }
    ctx.drawImage(sheet,sx+(o.type===5 && o.flip?16:0),sy,w,h,left,top,w,h);
    if (o.flip && o.type!==5) ctx.restore();
    if (options.dust && o.type>=6) {
      const age=(t*3+o.frame*.25)%1;
      ctx.fillStyle='rgba(255,236,177,'+(.65*(1-age))+')';
      ctx.fillRect(x+(o.flip?1:-1)*(3+Math.floor(3*age)),y-Math.floor(age*4),2,1);
    }
    if (o.type===1 && options.smoke) {
      for (let k=0;k<4;k++) {
        const phase=(t*6+4*k+x+1024)%16;
        ctx.fillStyle='rgba(246,237,207,'+(.62-phase*.035)+')';
        ctx.fillRect(left+4+Math.round(phase*.45),top-Math.floor(phase),2+Math.floor(phase/7),2);
      }
    }
    if (options.anchors) { ctx.fillStyle='#ff4466'; ctx.fillRect(x-1,y-1,3,3); }
    if (options.depth) {
      ctx.font='7px monospace';ctx.fillStyle='#132228';ctx.fillRect(x-5,y-7,14,8);
      ctx.fillStyle='white';ctx.fillText(Math.floor(o.z),x-4,y);
    }
  }
}
