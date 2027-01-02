import { DEV as T } from './texts.js';
import { TEXT } from '../texts.js';
import { delayedSocket } from './lag.js';

/** Монитор транспорта. Отображает общие данные без ключей возврата.
 * @param {HTMLElement} root Раздел диалога. @param {Function} start Запуск интерфейса.
 * @returns {object} Управление сетевой игрой. */
export function monitor(root,start){
  const settings={delay:0,jitter:0};
  const get=id=>root.querySelector('#'+id);
  root.innerHTML=`<p id="netState"></p><pre id="traffic"></pre>
    ${Object.keys(settings).map(key=>`<label>${T.net[key]}<span class="line">
      <input type="range" min="0" max="500" value="0" id="${key}Range">
      <input type="number" min="0" max="500" value="0" id="${key}Value"></span></label>`).join('')}
    <p id="bounds">${T.net.bounds}</p>
    <div class="controls"><button id="drop" disabled>${T.net.drop}</button>
    <button id="sync" disabled>${T.net.sync}</button></div>
    <button id="second">${T.net.second}</button>`;
  for(const key of Object.keys(settings)){
    const range=get(key+'Range'),field=get(key+'Value');
    const set=value=>{
      const next=Math.max(0,Math.min(500,Math.round(value)));
      settings[key]=Number.isFinite(next)?next:0;
      range.value=field.value=settings[key];
      get('bounds').textContent=value===settings[key]?T.net.bounds:T.net.adjust;
    };
    range.oninput=()=>set(range.valueAsNumber);
    field.onchange=()=>set(field.valueAsNumber);
  }
  let event;
  const match=start(()=>delayedSocket(settings),data=>{event=data;render();});
  get('second').onclick=()=>window.open(location.pathname,'_blank','noopener');
  get('drop').onclick=()=>event.status==='online'?match.link.drop():match.link.restore();
  get('sync').onclick=()=>match.link.send({op:'sync'});
  /** Перерисовка счётчиков и полей общего снимка. @returns {void} */
  function render(){
    const {status,metrics,state,code}=event||{};
    get('drop').disabled=!['online','offline'].includes(status);
    get('drop').textContent=status==='offline'?T.net.recover:T.net.drop;
    get('sync').disabled=status!=='online';
    get('netState').textContent=status && status!=='closed'?(code||'—')+' · '+TEXT.net[status]:T.net.intro;
    get('traffic').textContent=state?T.net.report(state,metrics):'';
  }
  render();
  return match;
}
