import { fort, loadFort } from './fort.js';
import { DEV as T } from './texts.js';
import { createCamera } from '../camera.js';
import { unproject } from '../iso.js';
import { render, teams, ground } from '../render.js';
import { village, walkers } from './village.js';

/** Подключает стенд к вкладке графики. @param {HTMLDialogElement} panel Панель F3.
 * @returns {Function} Показывает сцену, сохраняя состояние меню. */
export function graphics(panel) {
  const main = document.querySelector('main'), canvas = document.createElement('canvas');
  canvas.id = 'world';
  canvas.setAttribute('aria-label', T.label);
  canvas.hidden = true;
  const toggle = document.createElement('button'), bar = document.createElement('div');
  toggle.id = 'village';
  toggle.textContent = T.scene;
  bar.id = 'camera';
  bar.hidden = true;
  bar.innerHTML = `<button id="minus">−</button><button id="zoom">1:1</button><button id="plus">+</button>
    <button id="center">${T.resetView}</button><button id="assault" aria-pressed="false">${T.raid}</button><span id="cell"></span>`;
  document.body.append(canvas, toggle, bar);
  const area = panel.querySelector('#graphics');
  const opts = { grid:false, anchors:false, depth:false, shadows:true, smoke:true, flags:true, dust:true, motion:true, frame:0 };
  const demo={raid:false,elapsed:0,stage:1,arrows:true,hits:true,fire:true,ruins:true};
  let page=0;
  const rates = [.25,.5,1,2,4];
  const group = (id, labels) => `<div class="choices" id="${id}">${labels.map(x => `<button>${x}</button>`).join('')}</div>`;
  area.innerHTML = `<section id="fortControls">
    <div class="line"><button id="raid" aria-pressed="false">${T.raid}</button><button id="again">${T.again}</button><output id="phase"></output></div>
    <input type="range" min="0" max="11.95" step=".05" id="scrub" aria-label="${T.progress}">
    <div class="switches">${['arrows','hits','fire','ruins'].map(k=>`<button id="${k}" aria-pressed="true">${T[k]}</button>`).join('')}</div>
    <p>${T.stage}</p>${group('stage',T.stages)}
    </section>
    <button id="compareStyle">${T.old}</button><p>${T.help}</p>
    <div class="line"><b>${T.scale}</b><button id="unit">1:1</button></div>
    <div class="line"><input type="range" min=".5" max="4" step=".05" id="zoomRange" aria-label="${T.scale}">
    <input type="number" min=".5" max="4" step=".05" id="zoomValue" aria-label="${T.scale}"></div>
    <div class="switches">${Object.keys(opts).filter(k=>k!=='frame').map(k=>`<button id="${k}" aria-pressed="${opts[k]}">${T[k]}</button>`).join('')}</div>
    <p>${T.palette}</p>${group('team',[T.blue,...T.team.slice(1)])}
    <p>${T.anim}</p>${group('tempo',rates.map(n=>String(n).replace('.',',')+'×'))}
    <p>${T.frame}</p>${group('frame',[1,2,3,4])}
    <button id="showAtlas" aria-pressed="false">${T.atlas}</button><div id="sheets">${group('pages',T.sheets)}</div>`;
  const get = id => document.getElementById(id);
  const camera = createCamera(canvas), map = village(), ctx = canvas.getContext('2d');
  let sheet, atlas, plain, team=0, speed=1, last=0, t=0, frame, mark, start, showing=false;
  let modern=true, art, loading;
  const reset=()=>{camera.reset();if(modern) camera.setZoom(Math.round(Math.max(.65,Math.min(innerWidth/1400,innerHeight/820,1.35))*20)/20);};
  reset();
  get('compareStyle').onclick=()=>{
    modern=!modern;
    for(const id of ['fortControls','assault','sheets']) get(id).hidden=!modern;
    demo.raid=false;
    for(const id of ['raid','assault']) get(id).setAttribute('aria-pressed','false');
    get('compareStyle').textContent=modern?T.old:T.newer;
    get('team').firstChild.textContent=modern?T.blue:T.team[0];
    get('center').click();
  };
  /** Переключает только графический сценарий и наводит камеру на ворота.
   * @param {boolean} enable Включить осаду. @returns {void} */
  function raid(enable) {
    get('center').click();
    demo.raid=enable;
    demo.elapsed=0;
    if(enable) {
      camera.x=-5;camera.y=242;
      camera.setZoom(Math.max(.7,Math.min(2,innerWidth/540)));
    }
    for(const id of ['raid','assault']) get(id).setAttribute('aria-pressed',String(enable));
  }
  get('raid').onclick=get('assault').onclick=()=>raid(!demo.raid);
  get('again').onclick=()=>{
    raid(true);
    if(!opts.motion) get('motion').click();
  };
  get('scrub').oninput=e=>{
    if(!demo.raid || showing || camera.x>400) raid(true);
    demo.elapsed=e.target.valueAsNumber;
    if(opts.motion) get('motion').click();
  };
  const image = new Image();
  image.src = 'atlas.png';
  image.onload = () => {
    atlas = teams(image);
    plain = atlas.map(source=>{
      const copy=source.cloneNode(), c=copy.getContext('2d');
      c.drawImage(source,0,0);
      c.clearRect(35,1,10,6);
      c.clearRect(14,10,9,5);
      c.clearRect(52,10,10,5);
      return copy;
    });
    sheet = atlas[0];
    map.map = ground(map.tiles, sheet);
  };
  image.onerror = () => { get('cell').textContent = T.loadFail; };

  /** Выбор одного значения из группы кнопок. @param {string} id Группа.
   * @param {number} index Выбранный номер. @returns {void} */
  function select(id,index) {
    [...get(id).children].forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
  }
  for (const [id,index,action] of [
    ['stage',1,i=>{
      demo.stage=i;showing=false;get('showAtlas').setAttribute('aria-pressed','false');
      camera.x=570;camera.y=270;camera.setZoom(2);mark=null;demo.selected=null;get('cell').textContent='';
    }],
    ['pages',0,i=>{page=i;if(!showing)get('showAtlas').click();}],
    ['team',0,i=>{team=i;}],['tempo',2,i=>{speed=rates[i];}],
    ['frame',-1,i=>{opts.frame=i; opts.motion=false; get('motion').setAttribute('aria-pressed','false');}],
  ]) {
    select(id,index);
    [...get(id).children].forEach((button,i)=>button.onclick=()=>{ action(i); select(id,i); });
  }
  for (const button of area.querySelectorAll('.switches button')) button.onclick=()=>{
    const id=button.id;
    if(id in demo){
      demo[id]=!demo[id];button.setAttribute('aria-pressed',String(demo[id]));
      return;
    }
    opts[id]=!opts[id];
    button.setAttribute('aria-pressed',String(opts[id]));
    if (id==='motion') select('frame',opts.motion?-1:opts.frame);
  };
  get('showAtlas').onclick=()=>{
    showing=!showing;
    get('showAtlas').setAttribute('aria-pressed',String(showing));
  };
  const range=get('zoomRange'), value=get('zoomValue');
  const adjust = z => { camera.setZoom(z); range.value=value.value=camera.zoom; };
  range.oninput=()=>adjust(range.valueAsNumber);
  value.onchange=()=>adjust(value.valueAsNumber);
  get('unit').onclick=get('zoom').onclick=()=>adjust(1);
  get('minus').onclick=()=>adjust(camera.zoom-.5);
  get('plus').onclick=()=>adjust(camera.zoom+.5);
  get('center').onclick=()=>{reset();mark=null;demo.selected=null;get('cell').textContent='';showing=false;get('showAtlas').setAttribute('aria-pressed','false');};
  canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?[e.clientX,e.clientY]:null;});
  canvas.addEventListener('pointerup',e=>{
    if (!start || Math.hypot(e.clientX-start[0],e.clientY-start[1])>5) return;
    if(showing) return;
    const u=(e.clientX-canvas.width/2)/camera.zoom+camera.x+836;
    const v=(e.clientY-canvas.height/2)/camera.zoom+camera.y+470;
    demo.selected=modern && art?.hits?.findLast(o=>Math.abs(u-o.x)<o.w*.45 && v>=o.top && v<o.top+o.h);
    if(demo.selected) {
      mark=null;get('cell').textContent=T.objects[demo.selected.id];return;
    }
    mark=unproject((e.clientX-canvas.width/2)/camera.zoom+camera.x,(e.clientY-canvas.height/2)/camera.zoom+camera.y);
    if (mark.some(v=>v < -24 || v>23)) mark=null;
    get('cell').textContent=mark?T.cell+' '+mark.map(n=>n+24).join(', '):'';
  });

  /** Обновляет только видимую сцену. @param {number} now Время кадра. @returns {void} */
  function draw(now) {
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    camera.update(dt);
    if(modern && !panel.open) {
      const dx=Math.max(0,836-innerWidth/(2*camera.zoom)),dy=Math.max(0,470-innerHeight/(2*camera.zoom));
      camera.x=Math.max(-dx,Math.min(dx,camera.x));camera.y=Math.max(-dy,Math.min(dy,camera.y));
    } else if(!modern) {
    const limit=Math.max(1,Math.abs(camera.x)/736+Math.abs(camera.y+8)/368);
    camera.x/=limit;
    camera.y=(camera.y+8)/limit-8;
    }
    if (opts.motion) {
      t+=dt*speed;
      if(modern && demo.raid)demo.elapsed=(demo.elapsed+dt*speed)%12;
    }
    if(panel.open && modern) {
      get('scrub').value=demo.elapsed;
      const clock=demo.elapsed.toFixed(1).replace('.',',')+' / 12';
      if(get('phase').textContent!==clock)get('phase').textContent=clock;
    }
    if (canvas.width!==canvas.clientWidth || canvas.height!==canvas.clientHeight) {
      canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight;
    }
    const z=Number(camera.zoom.toFixed(2));
    if (document.activeElement!==value && value.valueAsNumber!==z) range.value=value.value=z;
    if (get('zoom').textContent!==z+'×') get('zoom').textContent=z+'×';
    if (atlas && (!modern || art)) {
      sheet=(opts.flags?atlas:plain)[team];
      if (showing) {
        const docked=panel.open && !panel.classList.contains('floating');
        const w=canvas.width-(docked && innerWidth>650?panel.offsetWidth:0);
        const h=canvas.height-(docked && innerWidth<=650?panel.offsetHeight:0);
        const k=Math.max(1,Math.floor(Math.min(w/128,(h-60)/96)));
        ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
        ctx.fillStyle='#263337';ctx.fillRect(0,0,canvas.width,canvas.height);
        if(modern && art) {
          const source=[art.buildings,art.people,art.siege][page];
          const s=Math.max(.05,Math.min(w/source.width,(h-60)/source.height));
          ctx.imageSmoothingEnabled=true;
          ctx.drawImage(source,(w-s*source.width)/2,54,s*source.width,s*source.height);
        } else ctx.drawImage(sheet,Math.floor((w-128*k)/2),Math.floor((h-96*k)/2)+20,128*k,96*k);
      } else {
        if(modern && art) {
          const dock=panel.open && !panel.classList.contains('floating');
          const view={...camera};
          if(dock && innerWidth>650)view.x+=panel.offsetWidth/(2*view.zoom);
          if(dock && innerWidth<=650){
            view.y+=panel.offsetHeight/(2*view.zoom);
            if(demo.raid && camera.x<400)view.y=242+panel.offsetHeight/(2*view.zoom);
          }
          fort(ctx,view,art,{...opts,...demo},t,team);
        }
        else render(ctx,camera,{map:map.map,objects:map.objects.concat(walkers(t)),sheet},opts,t);
        if (mark) {
          const [a,b]=mark, x=16*(a-b), y=8*(a+b);
          ctx.beginPath();ctx.moveTo(x-16,y);ctx.lineTo(x,y-8);ctx.lineTo(x+16,y);ctx.lineTo(x,y+8);ctx.closePath();
          ctx.strokeStyle='#fff8ac';ctx.lineWidth=2/camera.zoom;ctx.stroke();
        }
      }
    }
    frame=requestAnimationFrame(draw);
  }

  /** Переключает меню и тестовую сцену. @param {boolean} visible Показывать карту. @returns {void} */
  function show(visible) {
    main.hidden=visible;
    canvas.hidden=bar.hidden=!visible;
    toggle.textContent=visible?T.menu:T.scene;
    cancelAnimationFrame(frame);
    if (visible && !loading) loading=loadFort().then(result=>{art=result;}).catch(error=>{
      console.error(error);get('cell').textContent=T.loadFail;loading=null;
    });
    if (visible) { last=performance.now();frame=requestAnimationFrame(draw); }
    else main.querySelector('button')?.focus();
  }
  toggle.onclick=()=>show(canvas.hidden);
  const query=new URLSearchParams(location.search);
  if (query.has('scene') || query.has('siege')) show(true);
  if (query.has('siege')) raid(true);
  return ()=>show(true);
}
