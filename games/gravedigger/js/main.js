import { TEXT as T } from '../texts.js';
import { createCardWindow } from '../../../card/window.js';
import { createGame, step, syncParty } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createMap } from './map.js';
import { progress, load, readSave, store } from './saves.js';
import { createSound } from './sound.js';
import { createNetwork } from './network.js';

const $=id=>document.getElementById(id);
const canvas=$('game'), box=$('menu'), pauseBtn=$('pause'), touch=$('touch');
const save=load(), inp=createInput(canvas), snd=createSound(save.set);
let screen='loading', state=null, count=1, cardWindow, previous=title, draw;
let last=0, accumulator=0, sent=0, entered=0, pads=-1;
const remote=new Map(), atlas=createMap(T,play);
let clock=0, gift='', giftUntil=0;
const marks=['shortcut','veil','bell','cache','lift','seal'];
const net=createNetwork(T.network,{
  room(){
    remote.clear();
    if(!state) return lobby();
    if(net.isHost){
      accept(syncParty(state,net.ids));
      net.say({state});
      if(state.phase!=='play') result();
    }
  },
  msg(id,data){
    if(data.state) return accept(data.state);
    if(!state)return;
    const input=data.input, old=remote.get(id)?.input;
    for(const k of ['attack','heavy','roll','heal','use'])input[k] ||= !!old?.[k];
    remote.set(id,{input,at:performance.now()});
  },
  lost(){if(!state)panel('waiting',T.lost,button(T.back,title));},
  close(){title(T.network.noConnect);}, error:message=>title(message),
});

/** @param {string} tag Элемент. @param {string} text Содержимое. @returns {HTMLElement} Узел. */
function el(tag,text){const node=document.createElement(tag);node.textContent=text;return node;}
const note=text=>el('p',text);
/** @param {string} text Подпись. @param {Function} run Переход. @returns {HTMLElement} Кнопка. */
function button(text,run){
  const b=el('button',text); b.type='button'; b.onclick=()=>{snd.start();snd.ui();run();};return b;
}
/** @param {string} name Экран. @param {string} heading Заголовок. @param {...HTMLElement} rows Содержимое. */
function panel(name,heading,...rows){
  atlas.hide();screen=name;inp.clear();box.dataset.screen=name;
  const wrap=document.createElement('div');wrap.append(el('h1',heading),...rows.filter(Boolean));
  box.replaceChildren(wrap);box.hidden=false;wrap.querySelector('button')?.focus();$('live').textContent=heading;
}
/** @param {string} [error] Сообщение после выхода из сети. */
function title(error){
  net.leave();state=null;remote.clear();count=1;previous=title;
  panel('title',T.name,error&&note(error),button(save.begun?T.resume:T.begin,()=>intro(1)),
    button(T.local,()=>local(2)),button(T.online,online),button(T.settings,()=>settings(title)),button(T.card,card));
}
/** @param {number} size Число мест. */
function local(size){
  count=size; pads=inp.pads;
  const n=button(T.count(size),()=>local(size===4?2:size+1));
  panel('local',T.local,n,note(T.pads(pads)),note(T.gear),size>pads+1?note(T.missing):button(T.start,()=>intro(size)),button(T.back,title));
}
/** @param {number} size Мест за экраном. */
function intro(size){
  count=size;
  if(save.begun)return start();
  panel('intro',T.names[0],note(T.intro),note(T.old),note(T.help),button(T.start,start),button(T.back,title));
}
/** Код вводится обычной клавиатурой устройства. */
function online(){
  const code=document.createElement('input');code.placeholder=T.code;code.maxLength=5;code.autocomplete='off';
  code.onkeydown=e=>{if(e.key==='Enter'&&code.value.trim())join(code.value);};
  panel('online',T.online,button(T.create,()=>join('')),code,button(T.join,()=>code.value.trim()?join(code.value):code.focus()),button(T.back,title));
}
/** @param {string} code Код или пустая строка для создания. */
function join(code){
  panel('waiting',T.connecting,button(T.back,title));net.enter(T.nickname,code);
}
/** Места назначает сервер комнаты. */
function lobby(){
  panel('lobby',T.room(net.room),note(T.party(net.ids.length)),note(T.help),
    net.isHost?button(T.start,start):note(T.waiting),button(T.exit,title));
}
/** Начинает попытку, сохраняя открытую решётку. */
function start(){
  inp.resetSlots();remote.clear();
  accept(createGame(net.room?net.ids:Array.from({length:count},(_,i)=>i),save));
  if(net.room)net.say({state});
}
/** Скрывает меню и освобождает зажатые кнопки. */
function play(){
  atlas.hide();screen='play';box.hidden=true;canvas.focus();inp.clear();accumulator=0;
}
/** @param {object} next Снимок ведущего либо локального боя. */
function accept(next){
  const old=state;state=next;
  if(old?.room!==next.room||old?.phase!==next.phase) entered=performance.now();
  if(screen==='map')atlas.update(next);
  const changed=old&&marks.find(k=>old[k]!==next[k]);
  if(changed){gift=T.gifts[changed];giftUntil=performance.now()+5400;}
  if(!old)giftUntil=0;
  if(!old || old.phase!==next.phase || changed || old.visited!==next.visited){
    if(!net.room||net.isHost){
      Object.assign(save,progress(next),{begun:true});
      if(!store(save))$('live').textContent=T.saveError;
    }
    if(next.phase==='play'){if(!old||old.phase!=='play')play();}
    else result();
  }
  if(next.enemies.some((e,i)=>e.hurt>0&&!old?.enemies[i]?.hurt))snd.use();
  if(next.players.some((p,i)=>p.hurt>0&&!old?.players[i]?.hurt))snd.step();
}
/** Итог появляется у всех, повтор назначает ведущий. */
function result(){
  const win=state.phase==='won';
  panel('result',win?T.won:T.dead,win&&note(T.ending),note(T.about(state)),
    !net.room||net.isHost?button(win?T.newRun:T.retry,start):note(T.waiting),button(net.room?T.exit:T.title,title));
}
/** Локальный бой на паузе, сетевой продолжается. */
function pause(){
  panel('pause',net.room?T.onlineMenu:T.paused,net.room&&note(T.room(net.room)),
    button(T.resume,play),button(T.settings,()=>settings(pause)),button(net.room?T.exit:T.title,title));
}
/** @param {Function} from Экран возврата. */
function settings(from){
  previous=from;
  panel('settings',T.settings,note(T.keys),note(T.xbox),note(T.ps),note(T.finger),note(T.help),
    button(T.sound(save.set.sound),()=>{save.set.sound=(save.set.sound+1)%11;store(save);settings(from);}),button(T.back,from));
}
/** Импортируем только проверенную карту своей игры. */
function card(){
  cardWindow ||= createCardWindow({
    game:'GRAVEDIGGER',look:{cover:'icons/icon.svg',size:T.size,stripe:'#c5894f'},main:'main',side:'side',limits:{longest:2e4,heaviest:2e5},
    read:()=>save.begun?{text:JSON.stringify(save),lines:T.lines(save),tag:'save'}:null,
    parse:readSave,about:T.about,write:s=>{
      if(!store(s))return false;
      Object.assign(save.set,s.set);Object.assign(save,s,{set:save.set});return true;
    },
  });
  panel('card',T.card,cardWindow.root,button(T.back,title));cardWindow.open();
}
/** @param {string} k Команда меню. */
function key(k){
  if(screen==='map'){atlas.key(k);return;}
  if(screen==='play'){
    if(k==='menu')pause();
    else if(k==='map'){inp.clear();screen='map';atlas.show(state);}
    return;
  }
  if(k==='menu'||k==='back'){
    if(screen==='pause')play();else if(screen==='settings')previous();else if(screen!=='title')title();
    return;
  }
  const all=[...box.querySelectorAll('button,input,textarea')].filter(b=>!b.disabled&&b.getClientRects().length);
  const i=all.indexOf(document.activeElement);
  if(k==='up'||k==='down')all[(i+(k==='down'?1:all.length-1)+all.length)%all.length]?.focus();
  else if(k==='use')(all[i]||all[0])?.click();
}
/** @param {number} now Время кадра. @returns {object} Одноразовые действия сбрасываются после шага. */
function commands(now){
  const own=screen==='play'?inp.commands(count):[];
  if(!net.room)return own;
  const batch={[net.you]:own[0]||{}};
  for(const [slot,r] of remote){
    if(now-r.at>300)continue;
    const {mx,my,guard}=r.input;batch[slot]=r.input;r.input={mx,my,guard};
  }
  return batch;
}
/** @param {number} now Время кадра в мс. @returns {string} Нижняя строка боя. */
function hint(now){
  if(net.lost||net.hostAway)return T.lost;
  if(net.room&&!state.players.find(p=>p.id===net.you)?.hp)return T.fallen;
  if(now<giftUntil)return gift;
  if(now-entered<3800)return state.room===3?T.boss:T.tips[state.room];
  if(state.room===0){
    if(state.shortcut)return T.gifts.shortcut;
    if(state.veil&&!state.bell)return T.atlas.gate;
    if(state.bell&&!state.seal)return T.atlas.breakSeal;
  }
  if(state.room===7&&!state.bell)return T.atlas.lift;
  if(state.room===6&&state.bell&&!state.cache)return T.atlas.breakCache;
  if(state.room===1&&state.veil&&!state.bell)return T.turn;
  if(state.room===3)return T.tips[3];
  return inp.dev==='touch'?T.finger:inp.dev==='pad'?T[inp.brand]:T.keys;
}
/** @param {number} now Время requestAnimationFrame. */
function frame(now){
  const dt=Math.min(.1,(now-last)/1000);last=now;inp.poll();
  for(const {k} of inp.take())key(k);
  if(screen==='local'&&pads!==inp.pads)local(count);
  pauseBtn.hidden=screen!=='play';touch.hidden=screen!=='play'||inp.dev!=='touch';
  $('atlas').hidden=pauseBtn.hidden;
  canvas.hidden=!state;
  if(state){
    const running=state.phase==='play'&&!net.lost&&!net.hostAway;
    if(running&&net.room&&!net.isHost){
      if(now-sent>=24){net.say({input:screen==='play'?inp.commands(1)[0]:{mx:0,my:0}});sent=now;}
    }else if(running&&(screen==='play'||net.room)){
      accumulator+=dt;
      while(accumulator>=1/60&&state.phase==='play'){
        accumulator-=1/60;accept(step(state,commands(now),1/60));
      }
      if(net.room&&(now-sent>=40||state.phase!=='play')){net.say({state});sent=now;}
    }
    const line=hint(now);
    if($('hint').textContent!==line)$('hint').textContent=line;
    if(running&&(net.room||screen==='play'))clock+=dt;
    draw(state,inp,clock,line,net.you,!!net.room&&!net.isHost);
  }
  $('hint').hidden=screen!=='play';
  requestAnimationFrame(frame);
}
$('atlas').textContent=T.map;
$('atlas').onclick=()=>key('map');
pauseBtn.textContent=T.pause;pauseBtn.setAttribute('aria-label',T.paused);pauseBtn.onclick=pause;
for(const [action,label] of Object.entries(T.touch)){
  const b=el('button',label);b.dataset.action=action;touch.append(b);
}
inp.onFirst=()=>snd.start();
inp.busy=e=>e.target.matches?.('input,textarea')&&e.code!=='Escape';
panel('loading',T.loading);
try{draw=await createRenderer(canvas);title();requestAnimationFrame(frame);}
catch(error){console.error(error);panel('error',T.loadError);}
