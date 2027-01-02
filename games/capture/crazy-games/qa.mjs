// Smoke test the exact standalone directory, including relative nested hosting.
// Install Playwright separately; use PLAYWRIGHT_PATH and CHROMIUM_PATH to override.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import os from 'node:os';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const DIST=path.resolve(process.argv[2]||path.join(HERE,'dist'));
const playwright=await import(process.env.PLAYWRIGHT_PATH?pathToFileURL(process.env.PLAYWRIGHT_PATH).href:'playwright');
const {chromium}=playwright;
const work=await fs.mkdtemp(path.join(os.tmpdir(),'capture-cg-qa-'));
const mimes={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
const server=createServer(async (req,res)=>{
  try {
    const prefix='/embed/test/';
    const url=new URL(req.url,'http://localhost');
    if(!url.pathname.startsWith(prefix)){res.writeHead(404).end();return;}
    const relative=decodeURIComponent(url.pathname.slice(prefix.length))||'index.html';
    const file=path.resolve(DIST,relative);
    if(file!==DIST&&!file.startsWith(DIST+path.sep)){res.writeHead(403).end();return;}
    res.writeHead(200,{'Content-Type':mimes[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const url=origin+'/embed/test/';
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const results=[], errors=[], external=[], requestsFailed=[];
const languageTests=[['ru-RU','ru'],['en-US','en'],['de-DE','de'],['es-ES','es'],['fr-FR','fr'],['zh-CN','zh'],['ja-JP','ja'],['ko-KR','ko'],['it-IT','en']];
function watch(page,label){
  page.on('pageerror',error=>errors.push({label,error:error.message}));
  page.on('request',request=>{
    if(!request.url().startsWith(origin+'/')&&!/^(?:blob|data):/.test(request.url()))external.push({label,url:request.url()});
  });
  page.on('websocket',ws=>external.push({label,url:ws.url()}));
  page.on('requestfailed',r=>requestsFailed.push({label,url:r.url(),failure:r.failure()?.errorText}));
  page.on('response',r=>{if(r.status()>=400)requestsFailed.push({label,url:r.url(),status:r.status()});});
}
const visibleText=page=>page.locator('body').innerText();
async function load(page){await page.goto(url);await page.locator('[data-page="campaign"]').waitFor({state:'visible'});}
async function go(page,selector){await page.locator(selector).click();await page.waitForTimeout(120);}
async function menuSnapshot(page,label,lang){
  const text=await visibleText(page);
  const accessibility=await page.evaluate(()=>[...document.querySelectorAll('[title],[aria-label],[placeholder],[data-pad-label]')].filter(n=>n.getClientRects().length).flatMap(n=>['title','aria-label','placeholder','data-pad-label'].map(a=>n.getAttribute(a)).filter(Boolean)));
  const small=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(n=>n.getClientRects().length&&n.children.length===0&&n.textContent.trim()&&parseFloat(getComputedStyle(n).fontSize)<11).map(n=>({text:n.textContent.trim().slice(0,70),size:getComputedStyle(n).fontSize})));
  // Russian Cyrillic in rendered menus is a useful regression signal; user-entered text is not used during this test.
  const residual=lang==='ru'?[]:[...text.split('\n'),...accessibility].filter(t=>/[А-Яа-яЁё]/.test(t));
  results.push({label,lang,text,small,residual});
}
async function phase(page){await page.waitForFunction(()=>document.body.classList.contains('in-match'));}
try {
  for(const [locale,lang] of languageTests){
    const context=await browser.newContext({locale,viewport:{width:800,height:450},deviceScaleFactor:1});
    const page=await context.newPage();watch(page,locale);
    await load(page);assert.equal(await page.locator('html').getAttribute('lang'),lang,locale);
    await menuSnapshot(page,locale+' home',lang);
    await go(page,'[data-page="settings"]');await menuSnapshot(page,locale+' settings',lang);
    await go(page,'#backButton');
    await go(page,'[data-page="card"]');await menuSnapshot(page,locale+' memory card',lang);
    await go(page,'#backButton');
    await go(page,'[data-page="versus"]');await menuSnapshot(page,locale+' skirmish menu',lang);
    await go(page,'#backButton');
    await go(page,'[data-page="campaign"]');
    await menuSnapshot(page,locale+' campaign',lang);
    await go(page,'#tankButton');await menuSnapshot(page,locale+' garage',lang);
    await go(page,'#backButton');
    await go(page,'[data-key="quests"]');await menuSnapshot(page,locale+' world quests',lang);
    await go(page,'#backButton');
    await go(page,'#primaryButton');await phase(page);
    await menuSnapshot(page,locale+' HUD',lang);
    await page.keyboard.press('Escape');await page.locator('#primaryButton').waitFor({state:'visible'});
    await menuSnapshot(page,locale+' pause',lang);
    if(['zh','ja','ko'].includes(lang)){
      const fonts=await page.evaluate(()=>{
        const el=document.querySelector('#dialogTitle'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        ctx.font=getComputedStyle(el).font;
        return {title:el.textContent,width:ctx.measureText(el.textContent).width,font:getComputedStyle(el).fontFamily,ready:document.fonts.status};
      });
      assert.ok(fonts.width>0,locale+' CJK text measures invisible');
      results.push({label:locale+' CJK',fonts});
      await page.screenshot({path:path.join(work,lang+'.png')});
    }
    await context.close();
  }
  // Fresh touch landscape context. Actual play transition via taps.
  const touch=await browser.newContext({locale:'en-US',viewport:{width:800,height:450},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const mobile=await touch.newPage();watch(mobile,'touch');await load(mobile);
  await mobile.locator('[data-page="campaign"]').tap();await mobile.locator('#primaryButton').tap();await phase(mobile);
  assert.ok(await mobile.locator('.touch-button:visible').count()>0);
  results.push({label:'Touch 800×450',visibleControls:await mobile.locator('.touch-button:visible').count()});
  await touch.close();

  // Virtual standard Xbox controller: confirm a second local player can join and launch.
  const local=await browser.newContext({locale:'en-US',viewport:{width:800,height:450},deviceScaleFactor:1});
  await local.addInitScript(()=>{
    const buttons=Array.from({length:17},()=>({pressed:false,touched:false,value:0}));
    Object.defineProperty(navigator,'getGamepads',{value:()=>[{id:'Xbox Controller',index:0,connected:true,mapping:'standard',buttons,axes:[0,0,0,0],timestamp:performance.now()}]});
  });
  const couch=await local.newPage();watch(couch,'local coop');await load(couch);
  await go(couch,'[data-page="friends"]');await go(couch,'[data-key="local"]');await go(couch,'[data-key="add"]');
  await couch.locator('[data-key="p2-pad"]').selectOption('0');await go(couch,'#primaryButton');await phase(couch);
  results.push({label:'Local two-player campaign',running:true,text:await visibleText(couch)});
  await local.close();

  const saves=await browser.newContext({locale:'ru-RU',viewport:{width:800,height:450},acceptDownloads:true});
  const save=await saves.newPage();watch(save,'skirmish and saves');await load(save);
  await go(save,'[data-page="versus"]');await go(save,'#primaryButton');await phase(save);
  results.push({label:'Skirmish',running:true});
  await save.evaluate(()=>localStorage.setItem('capture.campaign',JSON.stringify({'forest-1':2})));
  await save.reload();await go(save,'[data-page="card"]');
  const cardPath=path.join(work,'test-microSD.png');
  const [download]=await Promise.all([save.waitForEvent('download'),save.getByText('Вынуть карту: сохранить файл',{exact:true}).click()]);
  await download.saveAs(cardPath);await save.evaluate(()=>localStorage.removeItem('capture.campaign'));
  await save.reload();await go(save,'[data-page="card"]');await save.locator('input[type=file]').setInputFiles(cardPath);
  await save.waitForFunction(()=>JSON.parse(localStorage.getItem('capture.campaign')||'{}')['forest-1']===2);
  results.push({label:'PNG save export/import',restoredStars:2});await saves.close();
} finally {
  await fs.writeFile(path.join(work,'qa-results.json'),JSON.stringify({results,errors,external,requestsFailed},null,2));
  await browser.close();server.close();console.log('QA results: '+work);
}
const residual=results.flatMap(r=>(r.residual||[]).map(text=>({label:r.label,text})));
const smallText=results.flatMap(r=>(r.small||[]).map(text=>({label:r.label,...text})));
console.log(JSON.stringify({errors,external,requestsFailed,residual,smallText},null,2));
assert.deepEqual(errors,[],'runtime errors');
assert.deepEqual(external,[],'unexpected external requests/WebSockets');
assert.deepEqual(requestsFailed,[],'failed asset requests');
assert.deepEqual(residual,[],'untranslated Cyrillic text in non-RU screens');
assert.deepEqual(smallText,[],'visible labels smaller than 11px');
