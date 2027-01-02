import { TEXT } from './texts.js';
import { connectMatch } from './wire.js';
import { valley } from './valley.js';

const T=TEXT.net;

/** Связывает меню, комнату и подтверждённые снимки.
 * @param {HTMLElement} menu Оболочка. @param {Function} home В главное меню.
 * @param {Function} [socket] Фабрика сокета. @param {Function} [observe] Получатель состояния без секрета.
 * @returns {object} Управление сеансом. */
export function roomMenu(menu,home,socket,observe) {
  let current, map, failed=false, screen='', active=false;
  const link=connectMatch(change,socket);
  const get=id=>menu.querySelector('#'+id);
  const put=(id,value)=>{const node=get(id);if(node && node.textContent!==value)node.textContent=value;};

  /** Переход между экранами. @param {string} mode Имя. @param {string} html Статическая разметка. @returns {void} */
  function display(mode,html){
    if(screen===mode)return;
    screen=mode;
    map?.destroy();map=null;
    menu.className=mode;
    menu.innerHTML=html;
    get('exit').onclick=()=>{
      if(current?.state && current.status!=='closed' && !confirm(T.leave))return;
      active=false;screen='';
      map?.destroy();map=null;
      menu.className='';
      link.leave();home();
    };
  }
  const exit='<button id="exit">'+T.exit+'</button>';
  const notice='<p role="status" id="notice"></p><button id="retry" hidden>'+T.again+'</button>';
  const code='<strong id="code"></strong>';
  const seats='<div class="seats">'+T.players.map((name,i)=>'<div><b id="name'+i+'">'+name+'</b><span id="seat'+i+'"></span></div>').join('')+'</div>';

  /** Открывает форму входа. @returns {void} */
  function open(){
    active=true;
    display('entry',`<small>${TEXT.name}</small><h1>${T.title}</h1>
      <button id="create">${T.create}</button>
      <form><label for="joinCode">${T.enter}</label>
        <div><input id="joinCode" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="000000">
        <button>${T.join}</button></div></form>${notice}${exit}`);
    get('create').onclick=()=>link.start({op:'create'});
    menu.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const value=get('joinCode').value.trim();
      if(!/^\d{6}$/.test(value))return put('notice',T.format);
      link.start({op:'join',code:value});
    };
    get('create').focus();
    if(!navigator.onLine)put('notice',TEXT.offline);
  }

  /** Экран ожидания и обмен кодом. @returns {void} */
  function lobby(){
    display('lobby',`<small>${T.room}</small>${code}<button id="copy">${T.copy}</button>
      ${seats}<p id="lobbyHint"></p><button id="ready"></button>${notice}${exit}`);
    get('copy').onclick=async()=>{
      try { await navigator.clipboard.writeText(current.code);put('copy',T.copied); }
      catch { const range=document.createRange();range.selectNodeContents(get('code'));getSelection().removeAllRanges();getSelection().addRange(range); }
    };
    get('ready').onclick=()=>link.send({op:'ready',ready:!current.state.players[current.slot].ready});
    get('ready').focus();
  }

  /** Включает карту с одного общего снимка. @returns {void} */
  function play(){
    display('battle',`<canvas id="valley" aria-label="${T.area}"></canvas>
      <header>${T.resources.map((s,i)=>'<span>'+s+' <b id="r'+i+'"></b></span>').join('')}</header>
      <aside>${code}${seats}</aside>
      <footer><div id="message"><b id="phaseName"></b>${notice}</div>
      <div class="orders"><button id="less" aria-label="${T.less}">−</button><button id="follow">${T.follow}</button>
      <button id="more" aria-label="${T.more}">+</button>${exit}</div></footer>`);
    failed=false;
    map=valley(get('valley'),(x,y)=>current.state.phase==='play' && link.send({op:'move',x,y}),
      ()=>{failed=true;put('phaseName',T.imageError);});
    get('follow').onclick=map.focus;
    get('less').onclick=()=>map.zoom(-.5);
    get('more').onclick=()=>map.zoom(.5);
  }

  /** Применяет новое состояние без пересоздания поля на каждом тике.
   * @param {object} event Состояние соединения. @returns {void} */
  function change(event){
    current=event;
    observe?.(event);
    if(!active)return;
    const {state,slot,status,error}=event;
    if(status==='closed'){
      open();
      put('notice',error?(T.errors[error]||T.errors.network):T.ended);
      return;
    }
    if(!state){
      display('connecting','<h1>'+T.connecting+'</h1>'+notice+exit);
    }else{
      if(state.phase==='lobby'){
        if(screen!=='lobby')lobby();
        const peer=state.players[1-slot];
        put('lobbyHint',!peer?T.help:!peer.online?T.hold:T.both);
        get('ready').disabled=status!=='online';
        put('ready',state.players[slot].ready?T.cancel:T.ready);
      }else{
        if(!map)play();
        map.update(state,slot);
        if(error)map.clear();
        const r=state.resources;
        [r.wood,r.stone,r.food,r.gold,r.population+'/'+r.housing,r.popularity+'%'].forEach((n,i)=>put('r'+i,String(n)));
        if(!failed)put('phaseName',state.phase==='prep'?T.prep+' · '+Math.ceil((state.until-state.tick)/10):T.move);
      }
      put('code',event.code);
      state.players.forEach((player,i)=>{
        put('name'+i,T.players[i]+(slot===i?' · '+T.me:''));
        put('seat'+i,!player?T.empty:!player.online?T.absent:map?player.x+', '+player.y:player.ready?T.ready:T.waiting);
      });
    }
    put('notice',error?(T.errors[error]||T.errors.network):status==='online'?'':T[status]);
    get('retry').hidden=status!=='offline';
    get('retry').onclick=link.restore;
  }
  return {open,link,active:()=>active,resume(){
    active=true;
    if(!link.resume())active=false;
  }};
}
