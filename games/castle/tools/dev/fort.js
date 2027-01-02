// Координаты образца в пикселях земли. Центр камеры совпадает с площадью.
const cuts=[[60,26,330,393],[510,40,226,365],[852,72,373,320],[38,444,355,378],
  [430,460,392,330],[874,476,350,320],[38,860,353,368],[425,900,398,286],[875,866,342,346]];
import { colors, costumes, fireTexture, extras, siegeState, attackers, volley, blaze } from './siege.js';
const sites=[
  [0,849,348,207],[14,627,332,157],[3,532,383,111],[3,436,435,110],[3,531,493,106],
  [4,202,441,153],[4,322,558,141],[5,1027,338,91],[5,1125,388,89],[5,1221,438,88],
  [5,1163,492,87],[5,1079,535,84],[5,987,554,88],[3,1092,457,95],
  [8,706,441,66],[8,812,492,63],[8,708,541,64],[8,899,447,62],[8,904,531,56],[5,1006,226,73],[5,1130,255,78],
  [1,316,459,80],[1,845,195,78],[1,1390,467,78],[1,1070,603,79],[1,554,578,79],
  [2,781,694,171],[5,544,765,94],[5,1420,738,94],[5,1005,819,88],[12,1250,680,135],[5,1392,693,79],
  [13,299,321,126],[7,455,847,90],[7,1473,615,94],[7,1124,755,50],[7,644,157,45]];
const walls=[[316,459,845,195],[845,195,1390,467],[855,695,1390,467],
  [316,459,712,657]];
const paths=[[614,477,770,455],[791,572,793,621],[620,419,752,485],[827,408,960,474],
  [734,823,770,739],[835,554,982,481],[931,517,1044,461],[578,450,678,500],
  [836,589,934,540],[633,514,705,478],[678,379,790,412],[1046,465,1147,414],
  [1150,746,1240,789],[1284,831,1382,777],[422,535,495,572],[334,495,398,528]];

/** Готовит секцию кладки с детерминированной фактурой. @param {number[]} line Концы. @returns {HTMLCanvasElement} Стена. */
function masonry([x,y,u,v]) {
  const wall=document.createElement('canvas'), c=wall.getContext('2d');
  const w=Math.abs(u-x), dy=v-y;
  wall.width=w+2; wall.height=Math.abs(dy)+86;
  c.setTransform(1,dy/w,0,1,0,Math.max(0,-dy)+20);
  let seed=x;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  c.fillStyle='#605342';c.fillRect(0,0,w,64);
  for(let j=0;j<16;j++) for(let i=-(j%2)*5;i<w;i+=10) {
    const l=49+rand()*19+(dy>0?4:-5);
    c.fillStyle='hsl(36 22% '+l+'%)';c.fillRect(i,j*4,9.7,3.7);
    c.fillStyle='#fce7c94a';c.fillRect(i,j*4,9,.7);
    c.fillStyle='#39281844';c.fillRect(i+rand()*6,j*4+rand()*3,2,1);
  }
  c.fillStyle='#998768';c.fillRect(0,-9,w,13);
  for(let i=0;i<w;i+=8) {
    c.fillStyle='hsl(36 19% '+(46+rand()*15)+'%)';c.fillRect(i,-8,7,11);
  }
  c.fillStyle='#78654d';c.fillRect(0,4,w,2);
  for(let i=0;i<w;i+=16) {
    c.fillStyle='#817059';c.fillRect(i,-16,10,11);
    c.fillStyle='#e2d4b9';c.fillRect(i,-16,9,3);
    c.fillStyle='#ac9879';c.fillRect(i,-13,8,8);
    c.fillStyle='#eee0c2';c.fillRect(i,-5,10,1);
  }
  const pixels=c.getImageData(0,0,wall.width,wall.height);
  for(let i=0;i<pixels.data.length;i+=4){
    const grain=(rand()-.62)*57;
    for(let j=0;j<3;j++) pixels.data[i+j]+=grain;
  }
  c.putImageData(pixels,0,0);
  return wall;
}

/** Создаёт список построек и деревьев один раз. @returns {object[]} Объекты с глубиной. */
export function town() {
  const list=sites.map(([id,x,y,w])=>({id,x,y,w,z:id===1 && y!==195?675:id===5 && y<280?165:y}));
  for(const [x,y,r] of [[402,263,70],[448,643,48],[1349,251,103],[1456,534,78],
    [468,685,48],[1487,338,70],[1062,731,33],[625,817,38],[996,408,27],[359,366,24]]) {
    for(let i=0;i<r/8;i++) list.push({id:6,x:x+Math.cos(i*2.4)*r*Math.sqrt(i/12),y:y+Math.sin(i*2.4)*r*Math.sqrt(i/17),w:49+i*19%57});
  }
  return list;
}

/** Загрузка отдельных планов и атласов. @returns {Promise<object>} Ресурсы стенда. */
export async function loadFort() {
  const [land,buildings,people,siege]=await Promise.all(['meadow','buildings','people','siege'].map(async name=>{
    const image=new Image(); image.src=name+'.png'; await image.decode(); return image;
  }));
  const objects=town();
  for(const [x,y,u,v] of walls) objects.push({x,y,u,v,wall:masonry([x,y,u,v]),z:Math.min(y,v)===195?180:665});
  return {land,buildings,people,siege,objects,flame:fireTexture(),
    clothes:costumes(people,.25), heraldry:costumes(buildings,.5), equipment:costumes(siege,.5)};

}

/** Показывает живой образец. @param {CanvasRenderingContext2D} c Экран. @param {object} cam Камера.
 * @param {object} art Атласы. @param {object} opt Эффекты. @param {number} t Секунды. @param {number} team Цвет. @returns {void} */
export function fort(c,cam,art,opt,t,team) {
  const {width,height}=c.canvas, z=cam.zoom;
  c.setTransform(1,0,0,1,0,0); c.fillStyle='#14221e';c.fillRect(0,0,width,height);
  c.setTransform(z,0,0,z,width/2-cam.x*z,height/2-cam.y*z);
  c.imageSmoothingEnabled=true;
  c.save();c.translate(-836,-470);
  c.drawImage(art.land,0,0);
  if(opt.grid) {
    c.beginPath();
    for(let i=-24.5;i<=23.5;i++)for(const s of [-1,1]){
      c.moveTo(836+s*16*(i+24.5),470+8*(i-24.5));c.lineTo(836+s*16*(i-23.5),470+8*(i+23.5));
    }
    c.strokeStyle='#fff9cd66';c.lineWidth=1/z;c.stroke();
  }
  const state=siegeState(opt.elapsed);
  const batch=art.objects.map(site=>{
    if(site.x===1005 && opt.raid && state.ruined && opt.ruins) return {...site,id:16};
    if(site.x===1420) return {...site,id:[18,17,5][opt.stage]};
    return site;
  });
  if(opt.raid) attackers(batch,state.time,team);
  paths.forEach(([a,b,d,e],i)=>{
    if(i===4 && opt.raid) return;
    const phase=(t*27/Math.hypot(a-d,b-e)+i*.31)%2, p=1-Math.abs(phase-1);
    batch.push({id:i>=12?9:9+i%3,x:a+(d-a)*p,y:b+(e-b)*p,w:21,flip:phase>1,frame:opt.motion?(Math.floor(t*8)+i)%4:opt.frame});
  });
  batch.sort((a,b)=>(a.z??a.y)-(b.z??b.y));
  art.hits=[];
  for(const {x,y,id,w,flip,frame,wall,v,side=team,z:order} of batch) {
    if(wall){c.drawImage(wall,x,Math.min(y,v)-84);continue;}
    const human=id>=9 && id<=11, actor=human || id>=19;
    const [sx,sy,sw,sh]=human?[frame*362,(id-9)*362,362,362]:id>=12?extras[id-12]:cuts[id];
    const tint=human?art.clothes:id===2?art.heraldry:id===14 || id>=19?art.equipment:null;
    const src=tint?tint.variants[side]:id>=12?art.siege:art.buildings, k=tint?.scale??1;
    const h=w*sh/sw, base=y+h*(actor?0:id===6?.02:.13), top=base-h;
    if(!actor && id!==15){
      art.hits.push({x,y,top,w,h,id});
      if(opt.selected?.x===x && opt.selected?.y===y){
        c.beginPath();c.moveTo(x-w*.57,y);c.lineTo(x,y-w*.285);c.lineTo(x+w*.57,y);c.lineTo(x,y+w*.285);c.closePath();
        c.fillStyle='#ffdd6638';c.fill();c.lineWidth=2/z;c.strokeStyle='#ffe29b';c.stroke();
      }
    }
    if(opt.shadows) {
      c.save();c.translate(x+w*.09,y);c.scale(w*.69,w*(actor ? .18 : .31));
      const shade=c.createRadialGradient(0,0,.14,0,0,1);
      shade.addColorStop(0,'#180f08b8');shade.addColorStop(1,'#180f0800');
      c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
    }
    c.save();c.translate(x,top);if(flip)c.scale(-1,1);
    c.drawImage(src,sx*k,sy*k,sw*k,sh*k,-w/2,0,w,h);c.restore();
    if(opt.raid && id===2) {
      c.save();c.translate(x-6,y-10);
      c.beginPath();c.arc(0,-13,17,Math.PI,Math.PI*2);c.lineTo(17,14);c.lineTo(-17,14);c.clip();
      c.fillStyle='#251c14';c.fillRect(-17,-31,34,45);
      for(let dx=-17;dx<17;dx+=5){
        c.fillStyle='#664327';c.fillRect(dx,-31,4.5,45);
        c.fillStyle='#927551';c.fillRect(dx,-31,1,45);
        for(let j=0;j<25;j++){
          c.fillStyle=j%2?'#20160f48':'#ffc77521';
          c.fillRect(dx+2+Math.sin(j*3+dx)*2,-31+j*1.6,.6,5);
        }
      }
      for(const dy of [-17,-2,11]){
        c.fillStyle='#332d25';c.fillRect(-17,dy,34,3);
        c.fillStyle='#a69577';for(let x=-14;x<16;x+=6)c.fillRect(x,dy+.4,.9,.9);
      }
      const shade=c.createRadialGradient(0,4,4,0,4,27);
      shade.addColorStop(0,'#120e0600');shade.addColorStop(1,'#100d09d6');
      c.fillStyle=shade;c.fillRect(-17,-31,34,45);
      c.restore();
    }
    if(opt.raid && x===1005 && state.burning) blaze(c,state.time,opt,art.flame);
    if(id<2){
      for(let i=0;i<(id===0?4:1);i++) {
        const dx=id===0?[-54,-21,31,53][i]:-16;
        c.drawImage(art.clothes.variants[team],90.5,181,90.5,90.5,x+dx-11,top+(id===0?36:6),22,22);
      }
    }
    if(opt.flags && id<2){
      c.fillStyle='#41341f';c.fillRect(x,top-25,2,34);
      for(let i=0;i<28;i++){
        const dy=top-25+Math.sin(i*.2-t*4)*2+i*.1;
        c.fillStyle=colors[team];c.fillRect(x+2+i,dy,1.2,13);
        c.fillStyle='#ebe3c5';c.fillRect(x+2+i,dy+5,1.2,3);
      }
    }
    if(opt.smoke && id===3) for(let j=0;j<9;j++){
      const p=(t*.42+j/9+x)%1;
      c.beginPath();c.arc(x-w*.17+p*18,top-p*41,2+p*8,0,7);c.fillStyle='rgba(229,223,207,'+(.24-p*.24)+')';c.fill();
    }
    if(actor && opt.dust && side===team){
      const p=(t*3+frame*.2)%1;c.fillStyle='rgba(236,202,153,'+(.6-p*.6)+')';
      c.fillRect(x+(flip?1:-1)*(4+p*4),y-4*p,3,2);
    }
    if(opt.anchors){c.fillStyle='#ff416b';c.fillRect(x-2,y-2,5,5);}
    if(opt.depth){c.fillStyle='#142823';c.fillRect(x-12,y-13,30,15);c.fillStyle='white';c.font='12px monospace';c.fillText(Math.round(order??y),x-10,y-1);}
  }
  if(opt.raid) volley(c,state.time,opt);
  c.restore();
}
