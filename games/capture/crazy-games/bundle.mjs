// Bundle offline modules as one browser JS, select a translated dictionary before boot.
import { build } from 'esbuild';
import { parse } from 'acorn';
import obfuscator from 'javascript-obfuscator';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const [stage,...opts]=process.argv.slice(2);
if(!stage)throw Error('Usage: node bundle.mjs DIST [translation.json ...] [--check]');
const check=opts.includes('--check');
const files=opts.filter(x=>!['--check','--allow-incomplete'].includes(x));
const read=f=>fs.readFileSync(f,'utf8');
const rows=JSON.parse(read(path.join(here,'source-strings.json')));
const langs=['ru','en','de','es','fr','zh','ja','ko'];
const ids=new Map(rows.map(r=>[r.id,r]));
const catalog=new Map();
for(const row of rows){
  for(const source of row.file==='index.html'?[row.source,row.source.trim()]:[row.source]){
    if(!catalog.has(source))catalog.set(source,new Set());
    catalog.get(source).add(row.id);
  }
}
const translations=Object.fromEntries(langs.map(l=>[l,{}]));
for(const file of files){
  const value=JSON.parse(read(file));
  // Accept either {source/id: {en:..,...}} or {lang: {source/id: "..."}}
  function set(key,lang,text){
    if(!langs.includes(lang)||typeof text!=='string')return;
    const source=ids.get(key)?.source ?? key;
    if(!catalog.has(source))return; // ignore strings removed from this edition
    if(text && source.trim()!==source){
      const a=source.match(/^\s*/)[0],b=source.match(/\s*$/)[0];
      text=a+text.trim()+b;
    }
    translations[lang][source]=text;
  }
  for(const [key,val] of Object.entries(value)){
    if(langs.includes(key)&&typeof val==='object')for(const [k,t] of Object.entries(val))set(k,key,t);
    else if(typeof val==='object')for(const [l,t] of Object.entries(val))set(key,l,t);
  }
}
const used=new Set();
function localize(source){
  const edits=[];
  const tree=parse(source,{sourceType:'module',ecmaVersion:'latest'});
  function walk(n,parent,key){
    if(!n||!n.type)return;
    if(n.type==='Literal'&&typeof n.value==='string'&&/[А-Яа-яЁё]/.test(n.value)){
      if(key==='key'&&!parent.computed)return;
      const raw=n.raw.slice(1,-1);
      const original=catalog.has(raw)?raw:n.value;
      used.add(original);
      edits.push([n.start,n.end,'__captureT('+JSON.stringify(original)+','+JSON.stringify(n.value)+')']);
      return;
    }
    if(n.type==='TemplateLiteral'&&/[А-Яа-яЁё]/.test(source.slice(n.start,n.end))){
      const raw=source.slice(n.start+1,n.end-1);
      used.add(raw);
      const args=n.expressions.map(e=>JSON.stringify('${'+source.slice(e.start,e.end)+'}')+':('+source.slice(e.start,e.end)+')').join(',');
      edits.push([n.start,n.end,'__captureFmt('+JSON.stringify(raw)+',{'+args+'})']);
      return;
    }
    for(const [k,v] of Object.entries(n)){if(Array.isArray(v))v.forEach(e=>walk(e,n,k));else if(v?.type)walk(v,n,k);}
  }
  walk(tree,null,'');
  return edits.sort((a,b)=>b[0]-a[0]).reduce((s,[a,b,x])=>s.slice(0,a)+x+s.slice(b),source);
}
for(const rel of ['games/capture/js/texts.js','card/text.js']){
  const p=path.resolve(stage,rel);
  fs.writeFileSync(p,localize(read(p)));
}
const page=read(path.resolve(stage,'index.html'));
const htmlSources=rows.filter(r=>r.file==='index.html' && page.includes(r.source.trim())).map(r=>r.source.trim());
htmlSources.forEach(s=>used.add(s));
const data=Object.fromEntries(langs.map(lang=>[lang,Object.fromEntries([...used].filter(s=>typeof translations[lang][s]==='string').map(s=>[s,translations[lang][s]]))]));
const report={unknown:[...used].filter(s=>!catalog.has(s)),missing:Object.fromEntries(langs.filter(l=>l!=='ru').map(l=>[l,[...used].filter(s=>/[А-Яа-яЁё]/.test(s)&&typeof data[l][s]!=='string')]))};
fs.writeFileSync(path.join(here,'catalog-audit.json'),JSON.stringify(report,null,2));
if(!opts.includes('--allow-incomplete') && (report.unknown.length || Object.values(report.missing).some(list=>list.length))){
  throw Error('Incomplete language packs. See catalog-audit.json. Use --check or --allow-incomplete only for development.');
}
// Pure narrative removals apply to all languages via explicit RU blank entries.
for(const [s,value] of Object.entries(data.ru))if(value==='')for(const lang of langs)data[lang][s]='';
const payload=Buffer.from(JSON.stringify(data),'utf8');
const key=Buffer.from('MINOYO_CAPTURE_2027','utf8');
for(let i=0;i<payload.length;i++)payload[i]^=key[i%key.length];
const runtime=`
const raw=atob(${JSON.stringify(payload.toString('base64'))});
const key=${JSON.stringify([...key])};
const bytes=Uint8Array.from(raw,(c,i)=>c.charCodeAt(0)^key[i%key.length]);
const locales=JSON.parse(new TextDecoder().decode(bytes));
const available=${JSON.stringify(langs)};
const language=(navigator.languages||[navigator.language||'en']).map(s=>s.toLowerCase().split('-')[0]).find(l=>available.includes(l))||'en';
document.documentElement.lang=language;
const dict=locales[language], fallback=locales.en;
globalThis.__captureT=(s,original=s)=>dict[s]??(language==='ru'?original:fallback[s]??original);
globalThis.__captureFmt=(s,values)=>Object.entries(values).reduce((text,[k,value])=>text.split(k).join(String(value)),__captureT(s));
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
while(walker.nextNode()){
  const n=walker.currentNode,v=n.nodeValue,t=v.trim();
  if(t && (t in dict || t in fallback))n.nodeValue=v.replace(t,__captureT(t));
}
for(const el of document.querySelectorAll('[title],[aria-label],[placeholder],[data-pad-label],meta[content]')){
  for(const key of ['title','aria-label','placeholder','content','data-pad-label'])if(el.hasAttribute(key)){
    const v=el.getAttribute(key);if(v&&(v in dict||v in fallback))el.setAttribute(key,__captureT(v));
  }
}
`;
const localePath=path.resolve(stage,'locale-runtime.js');
fs.writeFileSync(localePath,runtime);
const entry=path.resolve(stage,'edition-entry.js');
fs.writeFileSync(entry,'import "./locale-runtime.js";\nimport "./games/capture/js/main.js";\n');
const result=await build({entryPoints:[entry],bundle:true,minify:!check,format:'iife',write:false,legalComments:'none',target:['es2020']});
let output=result.outputFiles[0].text;
if(!check){
  output=obfuscator.obfuscate(output,{compact:true,identifierNamesGenerator:'hexadecimal',stringArray:true,stringArrayEncoding:['base64'],stringArrayThreshold:1,controlFlowFlattening:false,deadCodeInjection:false,renameGlobals:false,sourceMap:false}).getObfuscatedCode();
}
fs.writeFileSync(path.resolve(stage,'capture.js'),output);
let html=read(path.resolve(stage,'index.html')).replace(/<script type="module" src="\.\/games\/capture\/js\/main\.js"><\/script>/,'<script defer src="./capture.js"></script>');
fs.writeFileSync(path.resolve(stage,'index.html'),html);
for(const f of ['locale-runtime.js','edition-entry.js'])fs.unlinkSync(path.resolve(stage,f));
for(const dir of ['games/capture/js'])fs.rmSync(path.resolve(stage,dir),{recursive:true});
for(const f of fs.readdirSync(path.resolve(stage,'card')))if(f.endsWith('.js'))fs.unlinkSync(path.resolve(stage,'card',f));
for(const lang of langs.filter(l=>l!=='ru')){
 const missing=[...used].filter(s=>/[А-Яа-яЁё]/.test(s)&&typeof data[lang][s]!=='string');
 console.log(lang,'translated',used.size-missing.length,'/',used.size,'missing',missing.length);
}
console.log('Standalone JS',Buffer.byteLength(output),'bytes; '+used.size+' unique strings');
