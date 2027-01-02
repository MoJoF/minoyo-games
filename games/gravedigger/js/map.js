// География карты. Соседние клетки без соединения не дают прохода.
const PLACES = [[1,1], [2,2], [1,0], [0,0], [2,0], [0,1], [1,2], [2,1]];
const ROADS = [[0,6], [6,1], [1,7], [7,4,'seal'], [4,2], [2,3],
  [0,5,'veil'], [0,7,'lift'], [0,2,'shortcut']];
const DIR = { left:[-1,0], right:[1,0], up:[0,-1], down:[0,1] };

// Знаки часовни, костницы, двора, шлюза, моста, рощи, галереи и лестницы.
const SIGNS = [
  'M16 3v7m-3-4h6M5 19l11-10 11 10M8 17v11h16V17m-11 11v-5a3 3 0 0 1 6 0v5',
  'M10 26v-5C0 12 8 5 16 5s16 7 6 16v5zM14 23v3m4-3v3M9 13l5 2-2 3H9zm14 0-5 2 2 3h3z',
  'M5 27h22M10 24l2-11-4 6 8-14 8 14-4-6 2 11M16 12v12m-9-1-2 2m20-2 2 2',
  'M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6v16M10 14h12M5 19q11 16 22 0M5 24v-5l5 1m12 0 5-1v5',
  'M5 11v16m22-16v16M5 20q11-16 22 0M3 10h26M9 14v-4m14 0v4M10 25h12',
  'M17 27l-2-9 2-10m-2 11-6-7m7 4 6-5M5 20Q1 5 16 5t11 15M8 9l-1 7m17-7 1 7M5 27q6-2 11 0t11 0',
  'M5 27V14Q5 7 16 4q11 3 11 10v13M10 27V14q0-4 6-6 6 2 6 6v13M3 20h8m10 0h8M3 27h26',
  'M4 27h24M5 26v-5h6v-5h6v-5h6V6h5v21M5 15V6h9M5 6l7 7',
];
const LOCK = 'M8 14h16v13H8zM11 14V9a5 5 0 0 1 10 0v5M16 19v4';

/** Подбирает заметку по выбранному месту и возможностям отряда.
 * @param {number} id Номер места. @param {object} s Снимок.
 * @returns {string} Ключ подсказки. */
function clue(id,s) {
  if(id===3) return 'end';
  if(id===6&&!s.cache&&s.bell) return 'breakCache';
  if(id===7&&!s.lift) return 'lift';
  if(id===2&&!s.shortcut) return 'shortcut';
  if(!s.veil) return 'seekVeil';
  if(!s.bell) return id===0?'gate':'seekBell';
  if(!s.seal) return 'breakSeal';
  if(id===0) return 'home';
  if(!s.cache&&id===1) return 'breakCache';
  return s.shortcut?'end':'shortcut';
}

/** Выбирает ближайшую видимую точку в направлении стрелки, предпочитает ту же линию.
 * @param {number} from Выбор. @param {number[]} ids Видимые места.
 * @param {number[]} axis Направление. @returns {number} Новый выбор либо исходный. */
function neighbour(from,ids,[dx,dy]) {
  const [x,y]=PLACES[from];
  let best=Infinity, result=from;
  for(const id of ids){
    const [u,v]=PLACES[id], distance=(u-x)*dx+(v-y)*dy;
    const cost=distance+3*Math.abs((u-x)*dy-(v-y)*dx);
    if(distance>0&&cost<best){best=cost;result=id;}
  }
  return result;
}

/** Рисует гравированный знак. @param {string} path Контур. @returns {SVGElement} Значок. */
function sign(path){
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 32 32');
  icon.setAttribute('aria-hidden','true');
  const line=document.createElementNS(icon.namespaceURI,'path');
  line.setAttribute('d',path);
  icon.append(line);
  return icon;
}

/** Создаёт окно один раз на игру. Не меняет игровой снимок, не переносит героев.
 * @param {object} text Локализация игры. @param {Function} close Закрыть через основной цикл.
 * @returns {object} Показ, скрытие, навигация и обновление при смене состояния. */
export function createMap(text,close){
  const t=text.atlas;
  const make=(name,parent,content='')=>{
    const node=document.createElement(name);
    node.textContent=content;
    parent.append(node);
    return node;
  };
  const layer=make('dialog',document.body);
  layer.className='grave-map';
  layer.setAttribute('aria-label',t.title);
  layer.oncancel=e=>{e.preventDefault();close();};
  const page=make('div',layer);
  const header=make('header',page);
  make('h2',header,t.title);
  make('button',header,text.back).onclick=close;
  const plan=make('div',page);
  plan.className='gm-plan';
  const notes=make('footer',page);
  const location=make('strong',notes);
  location.setAttribute('aria-live','polite');
  const hint=make('p',notes);
  const fauna=make('p',notes);
  fauna.className='gm-foes';
  const powers=make('div',notes);
  const gifts=['veil','bell','cache'].map(key=>[key,make('span',powers,t[key])]);
  const places=new Map();
  let selected, signature, current, seen;

  /** Выбор знака без смены комнаты. @param {number} id Место. @param {boolean} focus Сместить фокус. */
  function select(id,focus=true){
    selected=id;
    for(const [key,button] of places){
      button.setAttribute('aria-pressed',key===id);
      button.tabIndex=key===id?0:-1;
    }
    const status=current.room===id?t.here:seen(id)?t.seen:t.near;
    location.textContent=status+' · '+text.names[id];
    hint.textContent=t[clue(id,current)];
    fauna.textContent=seen(id)?t.bestiary[id]:'';
    if(focus) places.get(id).focus({preventScroll:true});
  }

  /** При сетевой игре перестраивает схему только после открытия новых путей и смены места.
   * @param {object} s Снимок отряда. */
  function update(s){
    if(!layer.open)return;
    const next=[s.room,s.visited,s.veil,s.bell,s.cache,s.lift,s.seal,s.shortcut].join('/');
    if(next===signature)return;
    signature=next;
    if(s.room!==current?.room)selected=s.room;
    current=s;
    seen=id=>id===s.room||!!(s.visited&(1<<id));
    places.clear();
    plan.replaceChildren();
    const visible=new Set([s.room]);
    for(const [a,b,flag] of ROADS){
      if(!seen(a)&&!seen(b))continue;
      visible.add(a);visible.add(b);
      const [x,y]=PLACES[a], [u,v]=PLACES[b];
      const road=make('div',plan);
      road.className='gm-road '+(x===u?'gm-v':'gm-h');
      road.style.gridColumn=Math.min(x,u)+1;
      road.style.gridRow=Math.min(y,v)+1;
      if(!seen(a)||!seen(b))road.classList.add('gm-dim');
      if(flag&&!s[flag]){
        road.classList.add('gm-locked');
        road.setAttribute('role','img');
        road.setAttribute('aria-label',[text.names[a],text.names[b],t.locked].join(' · '));
        road.append(sign(LOCK));
      }
    }
    for(const id of visible){
      const [x,y]=PLACES[id];
      const place=make('div',plan);
      place.className='gm-site';
      place.style.gridColumn=x+1;
      place.style.gridRow=y+1;
      const button=make('button',place);
      button.append(sign(SIGNS[id]));
      button.title=text.names[id];
      button.setAttribute('aria-label',text.names[id]);
      if(id===s.room)button.setAttribute('aria-current','location');
      if(!seen(id))place.classList.add('gm-dim');
      make('span',place,text.names[id]);
      place.onclick=()=>select(id);
      places.set(id,button);
    }
    for(const [flag,label] of gifts)label.classList.toggle('gm-owned',!!s[flag]);
    select(places.has(selected)?selected:s.room);
  }

  return {
    show(s){
      signature=null;selected=s.room;
      if(!layer.open)layer.showModal();
      update(s);
    },
    hide(){layer.close();},
    key(k){
      if(!layer.open)return;
      if(['use','map','menu','back'].includes(k))return close();
      if(DIR[k])select(neighbour(selected,[...places.keys()],DIR[k]));
    },
    update,
  };
}
