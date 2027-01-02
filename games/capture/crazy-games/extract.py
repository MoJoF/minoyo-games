#!/usr/bin/env python3
"""Extract stable text IDs. Each output row has the source literal and surrounding key/function context."""
from pathlib import Path
import json,re
from radio import patch_data
HERE=Path(__file__).resolve().parent
GAME=HERE.parent
ROOT=GAME.parent.parent
CYR=re.compile('[А-Яа-яЁё]')
LIT=re.compile(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`(?:\\.|[^`\\])*`')
KEY=re.compile(r'^\s*(?:"([^"]+)"|([\w.]+))\s*:')
OMIT=re.compile(r'^(story\[|relic\.lore$|renderNetRoom\.|renderSquad\.|renderTeamPicker\.|updatePrimary\.|showFinale\.|fullscreen\.|friends\.(?:create|join)|lobby\.(?:players|hostChose|notReady|locals)|LEFT_TEXT\.)')
rows=[]
radio_patch=patch_data()
def add(file, index, key, literal, expression, comment, radio=False):
    id=f'{file}:{index}'
    if id in radio_patch:
        before,after=radio_patch[id]
        if before!=literal:raise ValueError(f'Radio source changed at {id}')
        if not after:return
        expression=expression.replace(before,after);literal=after
    rows.append(dict(id=id,file=file,key=key,source=literal,context=expression.strip(),comment=comment,radio=radio))
def js(file,path):
    group=''; key=''; comment=''; finale=False
    for n,line in enumerate(path.read_text().splitlines(),1):
        if re.match(r'^\s*//',line):
            if len(line.lstrip())>2: comment=line.lstrip()[2:].strip()
            continue
        m=KEY.match(line)
        if m:
            key=m.group(1) or m.group(2)
            if line.startswith('  ') and not line.startswith('    ') and re.search(r':\s*\{',line):group=key
            if key=='FINALE_CREDITS':finale=True
            elif finale and line.startswith('    ') and not line.startswith('      '):finale=False
        if OMIT.search(key) or finale or group in ('net','netplay','pwa','roles'):continue
        for i,m in enumerate(LIT.finditer(line)):
            lit=m.group()
            if not CYR.search(lit):continue
            if line[m.end():].lstrip().startswith(':') and (m.start()==len(line)-len(line.lstrip())):continue
            # Record raw value without delimiter. JSON escaping is performed by writer.
            radio=bool(re.search(r'messages\[|waves\[|\.say\.text|\.hint\.text|\.line\.text|(?:Line|Text)\b',key,re.I)) and group not in ('ui','main')
            add(file,f'{n}:{i}',(group+'.' if group else '')+key,lit[1:-1],line,comment,radio)
js('texts.js',GAME/'js/texts.js')
js('card-text.js',ROOT/'card/text.js')
# Static HTML: text and human-readable attributes, only after excluding removed elements.
html=(GAME/'index.html').read_text()
for n,line in enumerate(html.splitlines(),1):
    if any(x in line for x in ('fullscreen','back-link','brand','splash')):continue
    for i,m in enumerate(re.finditer(r'(?<=>)([^<>]+)(?=<)|(?:title|aria-label|placeholder|content|data-pad-label)="([^"]*)"',line)):
        lit=m.group(1) or m.group(2) or ''
        if CYR.search(lit):add('index.html',f'{n}:{i}',f'html.{n}',lit,line,'')
(HERE/'source-strings.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n')
unique={}
for row in rows:
    unique.setdefault(row['source'],row)
(HERE/'dedup-strings.json').write_text(json.dumps(list(unique.values()),ensure_ascii=False,indent=2)+'\n')
print(len(rows),'rows;',sum(r['radio'] for r in rows),'radio')
