"""Export-only neutral mission prompts; guarded by original line and literal."""
from pathlib import Path
import re,json
HERE=Path(__file__).resolve().parent
LIT=re.compile(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`(?:\\.|[^`\\])*`')
def patch_data():
    p=json.loads((HERE/'radio.json').read_text())
    return {row['id']:(row['source'],row.get('ru','')) for row in p['remove']+p['rewrite']}
def apply(s):
    lines=s.splitlines(keepends=True)
    for id,(before,after) in patch_data().items():
        _,line,index=id.split(':')
        line,index=int(line)-1,int(index)
        m=list(LIT.finditer(lines[line]))[index]
        if m.group()[1:-1]!=before:raise ValueError(f'Radio source changed at {id}')
        lines[line]=lines[line][:m.start()]+json.dumps(after,ensure_ascii=False)+lines[line][m.end():]
    return ''.join(lines)
