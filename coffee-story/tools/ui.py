"""Интерфейс: рамки, кнопки, часы, иконки, подсказки."""
from px import *
import equip as E
DG={'0':["aaa","a.a","a.a","a.a","aaa"],'1':[".a.","aa.",".a.",".a.","aaa"],'2':["aaa","..a","aaa","a..","aaa"],'3':["aaa","..a",".aa","..a","aaa"],'4':["a.a","a.a","aaa","..a","..a"],'5':["aaa","a..","aaa","..a","aaa"],'6':["aaa","a..","aaa","a.a","aaa"],'7':["aaa","..a","..a",".a.",".a."],'8':["aaa","a.a","aaa","a.a","aaa"],'9':["aaa","a.a","aaa","..a","aaa"],':':[".","a",".","a","."]}
def num(s,x,y,t,c='C6',sh='N1',k=2):
    for ch in t:
        g=DG[ch]
        for j,r in enumerate(g):
            for i,q in enumerate(r):
                if q=='a': s.rect(x+i*k+1,y+j*k+1,k,k,sh)
        for j,r in enumerate(g):
            for i,q in enumerate(r):
                if q=='a': s.rect(x+i*k,y+j*k,k,k,c)
        x+=len(g[0])*k+k-(k>1)+(k==1)*0
    return x
def frame(s,x,y,w,h,inner,t=5,corner=True):
    """Резная рамка с латунными уголками; inner рисует середину."""
    s.wood(x,y,w,t,'W',4,1); s.wood(x,y+h-t,w,t,'W',4,2); s.wood(x,y,t,h,'W',4,3,True); s.wood(x+w-t,y,t,h,'W',4,4,True)
    s.hl(x+1,y,w-2,'W6'); s.vl(x,y+1,h-2,'W6'); s.hl(x+1,y+1,w-2,'W5'); s.hl(x+1,y+h-1,w-2,'W2'); s.vl(x+w-1,y+1,h-2,'W2')
    s.rect(x+t-1,y+t-1,w-2*t+2,h-2*t+2,'W1'); s.hl(x+t,y+h-t,w-2*t+1,'W6'); s.vl(x+w-t,y+t,h-2*t+1,'W6')
    s.rect(x+t,y+t,w-2*t,h-2*t,inner)
    if corner:
        k=t+3
        for fx in(0,1):
            for fy in(0,1):
                for j in range(k):
                    for i in range(k-j):
                        X=x+i if not fx else x+w-1-i; Y=y+j if not fy else y+h-1-j
                        s.p(X,Y,'A2' if i+j==k-1 else ('A5' if (i==0 or j==0) and not(fx and fy) else ('A4' if not (fx and fy) else 'A3')))
                X=x+2 if not fx else x+w-4; Y=y+2 if not fy else y+h-4; s.rect(X,Y,2,2,'A2'); s.p(X,Y,'A6')
def panel(dark=False):
    s=Sp(66,66); frame(s,1,1,64,64,'C5' if not dark else 'N2',6)
    a,b=('C4','C6') if not dark else ('N1','N3')
    s.hl(7,7,52,'C3' if not dark else 'N0'); s.vl(7,7,52,'C3' if not dark else 'N0'); s.hl(8,8,50,a); s.vl(8,8,50,a)
    g=random.Random(1)
    for _ in range(16): X,Y=g.randint(12,48),g.randint(12,54); s.hl(X,Y,g.randint(3,7),a if g.random()<.6 else b)
    return s.outline()
def button(st='n',c='W'):
    s=Sp(66,24); b={'n':4,'h':5,'p':3,'d':3}[st]; r='S' if st=='d' else c; y=2 if st=='p' else 0
    if r in'S': b=3
    s.rect(2,1+y,62,20-y,f'{r}{b}'); s.rect(1,2+y,64,18-y,f'{r}{b}')
    if r=='W': s.wood(2,3+y,62,14-y,r,b,5,amt=.35)
    s.hl(2,1+y,62,f'{r}{b+2}' if r!='S' else 'S4'); s.hl(1,2+y,64,f'{r}{b+1}'); s.vl(1,3+y,15-y,f'{r}{b+1}'); s.vl(64,3+y,15-y,f'{r}{b-1}')
    s.rect(1,17,64,1,f'{r}{b-1}'); s.rect(1,18,64,3,f'{r}{b-2}'); s.rect(2,21,62,1,f'{r}{b-2}')
    if st=='p': s.rect(1,19,64,2,-1); s.rect(2,21,62,1,-1); s.hl(2,19,62,f'{r}{b-2}'); s.hl(2,1+y,62,f'{r}{b-1}')
    k='S5' if st=='d' else 'A5'; k2='S2' if st=='d' else 'A2'
    for x in(4,60): 
        for yy in(4+y,14): s.rect(x,yy,2,2,k); s.p(x+1,yy+1,k2)
    if st in'nh': s.hl(8,3,20,f'{r}{b+1}'); s.hl(30,3,5,f'{r}{b+1}')
    s.outline()
    if st=='h': s.outline('A5')
    return s.crop()
def bubble(w=64,h=36):
    s=Sp(w+2,h+12); s.rect(3,1,w-4,h,'C6'); s.rect(1,3,w,h-4,'C6'); s.rect(2,2,w-2,h-2,'C6'); s.rect(3,h-2,w-4,3,'C4'); s.rect(2,h-3,w-2,2,'C4'); s.vl(w,4,h-6,'C4'); s.vl(w-1,h-6,3,'C4')
    s.poly([(12,h),(24,h),(12,h+9)],'C6'); s.line(13,h+7,24,h,'C4'); s.hl(12,h,11,'C6')
    for x in range(6,w-4,3): s.p(x,4,'O5'); s.p(x,h-5,'O5')
    for y in range(6,h-5,3): s.p(4,y,'O5'); s.p(w-3,y,'O5')
    return s.outline()
def menu(st='n'):
    s=Sp(32,32); y=2 if st=='p' else 0; b={'n':4,'h':5,'p':3}[st]
    s.beam(1,1+y,30,30-y,'W',b,3); s.rect(1,28,30,3,'W2'); s.hl(1,1+y,30,'W7' if st!='p' else 'W2')
    for i in range(3): s.rect(8,8+y+i*6,16,3,'C6'); s.hl(8,10+y+i*6,16,'C3'); s.rect(8,11+y+i*6,16,1,f'W{b-2}')
    for x in(3,27): s.rect(x,3+y,2,2,'A5'); s.p(x+1,4+y,'A2'); s.rect(x,24+(y>0),2,2,'A5')
    s.outline()
    return s
def dial(t='day'):
    s=Sp(50,50); s.ball(1,1,48,48,'A',1,6); s.ell(4,4,42,42,'W2'); s.ell(5,5,40,40,'W4'); s.ell(6,6,39,39,'N1')
    m=s.em(7,7,36,36); Y,X=np.mgrid[0:50,0:50]
    sky={'day':('B3','B4','B5'),'eve':('P3','O4','A5'),'night':('B0','B1','B2')}[t]
    s.fill(m,sky[0]); s.fill(m&(Y>17),sky[1]); s.fill(m&(Y>25),sky[2]); s.fill(m&(Y==17)&(X%2==0),sky[1]); s.fill(m&(Y==25)&(X%2==0),sky[2])
    if t!='night':
        x,y=(13,12) if t=='day' else (28,21); s.ell(x-2,y-2,13,13,'A5' if t=='day' else 'O5'); s.ell(x,y,9,9,'A6')
        for k,(a,b,w) in enumerate(((26,14,13),(22,22,8))): s.fill(m&s.em(a,b,w,5),'C6' if t=='day' else 'P5')
    else:
        s.ell(14,12,11,11,'A6'); s.ell(18,10,10,10,'B0')
        for a,b in((30,13),(35,20),(27,20),(22,25),(13,26)): s.p(a,b,'C6')
    d=0 if t=='day' else -1 if t=='eve' else -2
    hill=lambda a,b,w,h,c: s.fill(m&s.em(a,b,w,h),c)
    hill(16,27,38,30,f'L{3+d}'); hill(17,28,36,30,f'L{4+d}'); hill(-4,31,38,30,f'L{2+d}' if d>-2 else 'L0'); hill(-3,32,36,30,f'L{3+d}')
    s.rect(28,30,7,6,'C5' if d==0 else 'C3'); s.poly([(26,30),(31,25),(36,30)],'R3'); s.rect(30,32,2,3,'A5')
    for a in range(12):
        an=a*math.pi/6; x,y=25+math.sin(an)*22,25-math.cos(an)*22; s.p(int(x),int(y),'A6' if a%3 else 'R4')
    return s.outline()
def plaque(w,h):
    s=Sp(w+2,h+2); frame(s,1,1,w,h,'N1',4,False); s.hl(5,5,w-8,'N0'); s.vl(5,5,h-8,'N0'); s.hl(6,h-4,w-10,'N2')
    for x in(2,w-2):
        for y in(2,h-2): s.p(x,y,'A6'); s.p(x+1,y,'A4'); s.p(x,y+1,'A4'); s.p(x+1,y+1,'A2')
    return s.outline()
def slot(k='n'):
    s=Sp(34,34); frame(s,1,1,32,32,'N1' if k!='l' else 'N0',4,False); s.rect(5,5,24,4,'N0'); s.rect(5,23,24,5,'N2') if k!='l' else None; s.hl(5,28,24,'N3')
    if k=='s':
        s.hl(1,1,32,'A6'); s.vl(1,1,32,'A5'); s.hl(1,32,32,'A3'); s.vl(32,1,32,'A3'); s.hl(2,2,30,'A5'); s.vl(2,2,30,'A5'); s.hl(2,31,30,'A4'); s.vl(31,2,30,'A4'); s.ell(8,14,18,14,'N3'); s.ell(11,17,12,9,'N4')
    if k=='l':
        s.shift(s.a>=0,-1); s.rect(12,15,10,9,'A3'); s.hl(12,15,10,'A5'); s.vl(21,16,8,'A2'); s.hl(12,23,10,'A1'); s.rect(16,18,2,3,'N0'); s.rect(13,10,2,5,'S4'); s.rect(19,10,2,5,'S3'); s.rect(14,9,6,2,'S5')
    s.outline()
    return s
def bar(): 
    s=Sp(66,13); s.beam(1,1,64,11,'W',4,1); s.rect(3,3,60,7,'N0'); s.hl(4,9,58,'N2'); 
    for x in(1,62): s.rect(x,4,3,5,'A4'); s.vl(x,4,5,'A6'); s.hl(x,8,3,'A2')
    return s.outline()
def fill(r):
    s=Sp(56,5); s.rect(0,0,56,5,f'{r}4'); s.hl(0,0,56,f'{r}5'); s.hl(0,1,56,f'{r}6' if r!='L' else 'L6'); s.hl(0,3,56,f'{r}3'); s.hl(0,4,56,f'{r}2')
    for x in range(6,56,10): s.vl(x,0,5,f'{r}3')
    return s
def ticket():
    s=Sp(48,64); s.rect(1,6,46,52,'C6'); s.vl(46,6,52,'C4'); s.vl(45,6,52,'C5')
    for x in range(1,47,4): s.poly([(x,57),(x+3,57),(x+1,60)],'C5')
    s.rect(1,6,46,10,'R3'); s.hl(1,6,46,'R5'); s.hl(1,15,46,'R1'); s.rows(20,8,["a..a..","aaaaa.","aaaaaa","aaaaa.",".aaa.."],{'a':'C6'})
    s.rect(17,1,14,7,'S4'); s.hl(17,1,14,'S6'); s.hl(17,7,14,'S1'); s.rect(21,3,6,2,'S2')
    for i,(k,o) in enumerate((('g',1),('g',1),('r',0))):
        y=20+i*12; s.rect(6,y,8,8,'C3'); s.rect(7,y+1,6,6,'C5'); s.rect(18,y+1,20-i*4,2,'N4'); s.rect(18,y+5,12+i*3,1,'C2')
        if o: s.rows(7,y-1,["......a",".....aa","a...aa.","aa.aa..",".aaa...","..a...."],{'a':'L3'})
    for x in range(5,43,3): s.p(x,54,'C2')
    return s.outline()
ICO={}
def icon(k):
    s=Sp(18,18)
    if k=='coin': s.ball(2,2,14,14,'A',2,6); s.ell(4,4,10,10,'A3'); s.ell(4.5,4.5,9,9,'A4'); s.ell(6,5,6,8,'A2'); s.vl(9,6,6,'A5'); s.p(8,8,'A5')
    if k in('star','star0'):
        r,b=('A',5) if k=='star' else ('N',3); pts=[(9+7.5*(1 if i%2==0 else .45)*math.sin(i*math.pi/5),9.5-7.5*(1 if i%2==0 else .45)*math.cos(i*math.pi/5)) for i in range(10)]; m=s.pm(pts); s.fill(m,f'{r}{b}'); Y,X=np.mgrid[0:18,0:18]; s.fill(m&(X>10)&(Y>8),f'{r}{b-1}'); s.fill(m&(Y>13),f'{r}{b-2}'); 
        if k=='star': s.fill(m&(X<8)&(Y<9),'A6')
    if k in('heart','heart1','heart0'):
        m=s.em(2,3,8,8)|s.em(8,3,8,8)|s.pm([(2,8),(15,8),(9,15),(8,15)]); r='R'; s.fill(m,'R3'); s.fill(m&(np.mgrid[0:18,0:18][0]>10),'R2'); s.rect(4,5,2,3,'R5'); s.p(6,4,'R5'); s.p(4,5,'R6')
        if k!='heart': m2=m&(np.mgrid[0:18,0:18][1]>(8 if k=='heart1' else 0)); s.fill(m2,'N3'); s.fill(m2&(np.mgrid[0:18,0:18][0]>10),'N2')
    if k=='gear':
        for i in range(8): a=i*math.pi/4; s.rect(round(8+6*math.sin(a))-0,round(8-6*math.cos(a)),3,3,'S4')
        s.ball(3,3,12,12,'S',3,6); s.ell(6.5,6.5,5,5,'N2')
    if k=='pause':
        for x in(4,10): s.rect(x,3,4,12,'C6'); s.vl(x+3,3,12,'C4'); s.hl(x,14,4,'C3')
    if k=='play': m=s.pm([(5,2),(14,8),(14,9),(5,15)]); s.fill(m,'L4'); s.fill(m&(np.mgrid[0:18,0:18][0]>9),'L3'); s.vl(5,3,6,'L6'); s.line(6,3,11,6,'L5')
    if k in('snd','mute'):
        s.rect(2,7,3,5,'C4'); s.poly([(5,7),(9,3),(9,15),(5,11)],'C6'); s.vl(9,4,11,'C3'); 
        if k=='snd': s.ps('A5',(11,7),(12,8),(12,9),(12,10),(11,11),(13,4),(14,5),(15,7),(15,8),(15,9),(15,10),(15,11),(14,13),(13,14))
        else: s.line(11,6,15,11,'R4'); s.line(15,6,11,11,'R4')
    if k=='no': s.line(4,4,12,12,'R3',3); s.line(12,4,4,12,'R3',3); s.line(4,4,12,12,'R5'); s.line(12,4,4,12,'R4')
    if k=='ok': s.line(3,8,6,12,'L4',3); s.line(6,12,13,3,'L4',3); s.line(3,8,6,11,'L6'); s.line(7,11,13,3,'L6')
    if k in('left','right'): 
        s.poly([(3,9),(9,3),(9,15)],'A4'); s.rect(9,7,6,5,'A4'); s.line(3,9,9,3,'A6'); s.hl(9,7,6,'A6'); s.hl(9,11,6,'A2')
        if k=='right': s.a=s.a[:,::-1].copy()
    if k=='sd':
        s.rect(4,2,9,14,'B2'); s.rect(12,5,2,11,'B2'); s.p(12,4,'B2'); s.vl(4,2,14,'B4'); s.hl(4,2,8,'B4'); s.rect(5,9,8,6,'C6'); s.hl(6,11,6,'B2'); s.hl(6,13,4,'B2')
        for x in(6,8,10): s.rect(x,3,1,4,'A5')
    if k=='bean': s.ball(3,2,12,14,'O',0,3); s.line(10,4,8,8,'N1'); s.line(8,8,10,11,'N1'); s.line(10,11,8,14,'N1'); s.ps('O4',(5,6),(5,7),(6,5))
    return s.outline()
def pad(k):
    s=Sp(18,18); col={'A':'L','B':'R','X':'B','Y':'A','cr':'B','ci':'R','sq':'P','tr':'L'}[k]
    s.ball(1,1,16,16,'S',0,3); s.ell(3,3,12,12,'S1' if k in('cr','ci','sq','tr') else f'{col}3')
    if k in'ABXY': s.ell(3,3,12,7,f'{col}4'); s.ell(4,4,10,10,f'{col}3')
    G={'A':[".aa.","a..a","aaaa","a..a","a..a"],'B':["aaa.","a..a","aaa.","a..a","aaa."],'X':["a..a","a..a",".aa.","a..a","a..a"],'Y':["a..a","a..a",".aa.",".aa.",".aa."],
     'cr':["a....a",".a..a.","..aa..","..aa..",".a..a.","a....a"],'ci':[".aaaa.","a....a","a....a","a....a","a....a",".aaaa."],'sq':["aaaaaa","a....a","a....a","a....a","a....a","aaaaaa"],'tr':["..aa..","..aa..",".a..a.",".a..a.","a....a","aaaaaa"]}[k]
    s.rows(9-len(G[0])//2,6,G,{'a':'S6' if k in'ABXY' else {'B':'B4','R':'R4','P':'P5','L':'L5'}.get(col,'A5')}); return s.outline()
def key(ch):
    G={'E':["aaaa","a...","aaa.","a...","aaaa"],'Q':[".aa.","a..a","a..a","a.aa",".aaa"],'F':["aaaa","a...","aaa.","a...","a..."]}[ch]
    s=Sp(18,18); s.rect(1,1,16,16,'C3'); s.rect(1,1,16,13,'C5'); s.hl(1,1,16,'C6'); s.vl(1,1,13,'C6'); s.vl(16,2,12,'C4'); s.hl(1,16,16,'C2'); s.rect(3,2,12,10,'C6'); s.rows(7,5,G,{'a':'N2'}); return s.outline()
def mouse(l=True):
    s=Sp(18,18); s.ball(3,1,12,16,'C',3,6); s.fill(s.em(3,1,12,16)&s.rm(3,0,6 if l else 0,8),'R4'); s.hl(3,8,12,'C2'); s.vl(8,1,7,'C2'); s.rect(8,4,2,3,'N3'); return s.outline()
def cursor(k):
    s=Sp(18,18)
    if k=='a': s.poly([(2,1),(2,13),(5,10),(8,15),(10,14),(8,9),(12,9)],'C6'); s.p(8,13,'C3'); s.p(9,14,'C3')
    else: s.rect(6,1,3,10,'C6'); s.rect(9,6,6,8,'C6'); s.rect(3,8,3,4,'C6'); s.rect(5,10,9,5,'C6'); s.vl(9,5,4,'C3'); s.vl(12,6,3,'C3'); s.vl(14,7,7,'C4'); s.hl(5,15,9,'C4')
    return s.outline()
ICONS=['coin','star','star0','heart','heart1','heart0','gear','pause','play','snd','mute','no','ok','left','right','sd','bean']
def hud(time='08:34',money='1250'):
    s=Sp(120,52); s.put(plaque(72,42),46,2); num(s,64,8,time); s.put(icon('coin'),53,23); num(s,73,27,money,'A6'); s.put(dial(),1,0); return s
def sheet():
    L=[('panel',panel()),('panel_dark',panel(True)),('bubble',bubble()),('ticket',ticket()),('dial_day',dial()),('dial_eve',dial('eve')),('dial_night',dial('night')),
     ('button',button()),('button_hover',button('h')),('button_pressed',button('p')),('button_disabled',button('d')),('button_green',button('n','L')),('button_green_pressed',button('p','L')),('button_red',button('n','R')),
     ('menu',menu()),('menu_hover',menu('h')),('menu_pressed',menu('p')),('slot',slot()),('slot_on',slot('s')),('slot_locked',slot('l')),('plaque',plaque(72,42)),('bar',bar()),('fill_green',fill('L')),('fill_yellow',fill('A')),('fill_red',fill('R'))]
    L+=[(k,icon(k)) for k in ICONS]+[('pad_'+k,pad(k)) for k in('A','B','X','Y','cr','ci','sq','tr')]+[('key_'+k,key(k)) for k in'EQF']+[('mouse_l',mouse()),('cursor',cursor('a')),('hand',cursor('h'))]
    return L
