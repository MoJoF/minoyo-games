"""Мебель, растения, декор, плитки пола и стен."""
from px import *
def floor():
    s=Sp(192,96); g=random.Random(5)
    for r in range(8):
        y=r*12; cuts=sorted([(r*53)%192,(r*53+70)%192,(r*53+127)%192])
        for i,c in enumerate(cuts):
            w=(cuts[(i+1)%3]-c)%192; b=5 if (r*3+i*2)%4 else (4 if (r+i)%2 else 6)
            t=Sp(w,12); t.wood(0,0,w,12,'F',b,r*10+i,amt=.38,knots=1 if g.random()<.3 else 0)
            t.hl(0,0,w,f'F{b+1}'); t.hl(0,11,w,'F2'); t.hl(0,10,w,f'F{b-1}'); t.vl(w-1,0,12,'F2'); t.vl(0,1,10,f'F{b+1}')
            t.ps(f'F{b-2}',(3,3),(3,8),(w-5,3),(w-5,8))
            s.put(t,c,y); s.put(t,c-192,y)
    return s
def wall():
    """Плитка стены 64×118: карниз, обои с узором, панели, плинтус."""
    s=Sp(64,118); s.rect(0,0,64,118,'G3')
    mot=["...a...","..aba..",".a.b.a.","ab.b.ba",".bbbbb.","..bcb..",".b.c.b.","b..c..b","...c...","..ccc..","...c..."]
    for x,y in((4,14),(20,30),(36,14),(52,30),(4,46),(36,46),(20,62),(52,62)): s.rows(x,y,mot,{'a':'G5','b':'G4','c':'G4'})
    for x,y in((23,20),(55,20),(7,36),(39,36),(23,52),(55,52),(7,68),(39,68)): s.rows(x-1,y-1,[".a.","aba",".a."],{'a':'G4','b':'G5'})
    s.rect(0,0,64,3,'D2'); s.hl(0,3,64,'D5'); s.hl(0,4,64,'D4'); s.hl(0,5,64,'D3'); s.hl(0,6,64,'D1'); s.rect(0,7,64,3,'G2'); s.hl(0,10,64,'G2') 
    for x in range(0,64,2): s.p(x,10,'G3')
    # панели
    s.rect(0,74,64,44,'D3'); s.hl(0,73,64,'G2'); s.hl(0,74,64,'D7'); s.hl(0,75,64,'D5'); s.hl(0,76,64,'D4'); s.hl(0,77,64,'D2'); s.hl(0,78,64,'D1')
    for i in range(2):
        s.wood(i*32,79,32,30,'D',3,i+3,True,.3); s.panel(i*32+4,82,24,24,'D',4,i+9); s.vl(i*32,79,30,'D2'); s.vl(i*32+1,79,30,'D4')
    s.hl(0,109,64,'D1'); s.hl(0,110,64,'D6'); s.hl(0,111,64,'D5'); s.wood(0,112,64,4,'D',4,7); s.hl(0,116,64,'D2'); s.hl(0,117,64,'D0'); return s
def counter_mid(seed=0,back=False):
    """Секция стойки 64×64: столешница, панель, латунная рейка для ног."""
    s=Sp(64,64)
    for i,(y,h) in enumerate(((0,7),(7,8),(15,6))):
        s.wood(0,y,64,h,'W',5,seed+i,amt=.42,knots=1 if i==1 else 0); s.hl(0,y+h-1,64,'W4')
    s.hl(0,0,64,'W7'); s.hl(0,1,64,'W6')
    for x in(9,10,11,12,13,14,22,23,24,25,40,41,42,43,44,45,46,47,56,57): s.p(x,4,'W6')
    s.hl(0,21,64,'W7'); s.hl(0,22,64,'W5'); s.hl(0,23,64,'W4'); s.hl(0,24,64,'W3'); s.hl(0,25,64,'W1')
    s.wood(0,26,64,38,'D',3,seed+7,amt=.3); s.rect(0,26,64,2,'D1'); s.hl(0,28,64,'D2')
    for i in range(2):
        x=i*32
        s.panel(x+6,31,24,22,'D',4,seed+i+20)
        s.ps('D6',(x+17,40),(x+18,40),(x+16,41),(x+19,41),(x+17,43),(x+18,43)); s.ps('D2',(x+17,41),(x+18,41),(x+17,42),(x+18,42),(x+16,42),(x+19,42),(x+17,44),(x+18,44))
        s.cyl(x+0,28,4,28,'W',[5,4,3,2]); s.hl(x,31,4,'W6'); s.hl(x,32,4,'W1'); s.hl(x,52,4,'W6'); s.hl(x,53,4,'W1')
    s.rect(0,55,64,1,'D1')
    if not back:
        s.hl(0,56,64,'A5'); s.hl(0,57,64,'A3'); s.hl(0,58,64,'A1')
        for x in(4,36): s.rect(x,55,3,6,'A2'); s.vl(x,55,5,'A4')
        s.rect(0,59,64,3,'D1'); s.hl(0,61,64,'D2')
    else: s.hl(0,56,64,'D5'); s.rect(0,57,64,5,'D2'); s.hl(0,58,64,'D3')
    s.hl(0,62,64,'D0'); s.hl(0,63,64,'D0'); return s
def counter_end(back=False):
    s=counter_mid(3,back); s.vl(63,0,64,-1); s.a[0,62]=-1
    s.vl(62,1,20,'W4'); s.vl(61,2,19,'W6'); s.a[26:,60:]=-1; s.cyl(55,26,5,36,'W',[5,5,4,3,2]); s.hl(55,31,5,'W6'); s.hl(55,32,5,'W1'); s.hl(55,53,5,'W6')
    s.rect(55,26,5,1,'W1'); s.vl(60,26,38,'D0'); s.vl(63,1,25,'W0'); s.rect(60,25,3,1,'W0'); return s
def shelf():
    s=Sp(188,58)
    for x in(12,170):
        s.beam(x,8,7,46,'D',4,x,True); s.poly([(x-1,46),(x+7,46),(x+3,56)],'D2')
    s.rect(19,10,151,36,'G1'); s.a[10:46,19:170]=-1
    for y,h in((1,9),(43,9)):
        s.beam(1,y,186,h,'W',5,y,amt=.5,knots=3); s.hl(1,y+3,186,'W6'); s.hl(1,y+4,186,'W3'); s.wood(1,y+5,186,h-6,'W',4,y+5); s.hl(1,y+h-1,186,'W2')
        for x in(14,172): s.ps('A5',(x,y+6)); s.ps('A3',(x+1,y+6),(x,y+7)); s.p(x+1,y+7,'A1')
    # крючки
    for x in range(34,166,22): s.vl(x,52,2,'A4'); s.p(x+1,54,'A3'); s.p(x-1,54,'A3'); s.p(x-1,53,'A4')
    return s.outline()
def tablelegs(s,xs,y,h,r='W'):
    for x,dx in xs:
        for j in range(h):
            f=j/h; o=round(dx*f); w=6 if j<4 else (4 if j%9 in(7,8) else 5)
            for k in range(w): s.p(x+o+k,y+j,f'{r}{[5,4,4,3,2,2][k] if j>3 else [4,3,3,2,2,1][k]}')
            if j%9==6: s.hl(x+o,y+j,w,f'{r}6')
def roundtable():
    s=Sp(94,98); tablelegs(s,((16,-4),(72,4)),58,38); tablelegs(s,((30,-1),(58,1)),60,26,'D')
    s.beam(18,80,58,4,'W',3,3); s.rect(18,84,58,1,'W1')
    m=s.em(1,5,92,68); s.fill(m,'W2'); s.fill(s.em(1,3,92,68),'W3'); s.fill(s.em(1,2,92,68),'W4'); top=s.em(1,1,92,68)
    t=Sp(94,98)
    for i in range(8): t.wood(0,i*9,94,9,'W',5 if i%3 else 4,i*7+2,amt=.45,knots=1 if i in(2,5) else 0); t.hl(0,i*9+8,94,'W3')
    s.a[top]=t.a[top]
    # кант, вставка кольцом, блик
    ed=top&~s.em(3,2,88,64); s.fill(ed,'W5'); Y,X=np.mgrid[0:98,0:94]
    s.fill(ed&(Y<34)&(X+Y<78),'W7'); s.fill(ed&(Y<24)&(X+Y>=78),'W6'); s.fill(ed&(Y>44),'W4')
    s.fill(s.em(3,2,88,64)&~s.em(4,3,86,62),'W3')
    ring=s.em(17,12,60,44)&~s.em(19,13.5,56,41); s.fill(ring,'D3'); s.fill(ring&(Y>36),'W6')
    ring2=s.em(41,30,12,9); s.fill(ring2,'D3'); s.fill(s.em(43,31,8,7),'W6'); s.fill(s.em(45,32,4,5),'D3')
    gl=s.em(4,3,86,62)&(((X+Y*1.6)>34)&((X+Y*1.6)<50)|((X+Y*1.6)>54)&((X+Y*1.6)<59)); s.shift(gl,1)
    return s.outline()
def recttable():
    s=Sp(104,66); tablelegs(s,((4,0),(94,0)),34,30)
    s.beam(8,38,88,8,'D',4,4); s.rect(8,37,88,2,'W1')
    s.panel(42,39,20,7,'D',4,2,False); s.p(51,42,'A5'); s.p(52,42,'A3')
    for i in range(4): s.wood(1,1+i*8,102,8,'W',5 if i%2 else 4,i*5+1,amt=.45,knots=1 if i in(1,2) else 0); s.hl(1,8+i*8,102,'W3')
    s.hl(1,1,102,'W7'); s.vl(1,1,32,'W7'); s.vl(102,2,31,'W4'); s.rect(1,33,102,1,'W6'); s.rect(1,34,102,2,'W4'); s.hl(1,36,102,'W2')
    Y,X=np.mgrid[0:66,0:104]; q=X+Y*1.6
    s.shift((Y>1)&(Y<33)&(X>1)&(X<102)&(((q>30)&(q<44))|((q>48)&(q<53))|((q>104)&(q<112))),1); return s.outline()
def cushion(s,x,y,w,h,r):
    s.ell(x,y,w,h,f'{r}2'); s.ball(x,y-1,w,h,r,2,5); 
    s.p(x+w//2,y+h//2-1,f'{r}1')
def chair_front(back=False):
    s=Sp(34,54)
    # спинка
    if not back:
        for x in(4,25): s.cyl(x,2,5,32,'W',[6,5,4,3,2]); s.ell(x,0,5,4,'W6'); s.p(x+1,1,'W7')
        s.beam(8,5,18,6,'W',5,1); s.hl(8,10,18,'W2'); s.ps('W2',(16,7),(17,7),(15,8),(18,8)); s.ps('W7',(16,8),(17,8))
        for x in(11,15,20): s.cyl(x,11,2 if x!=15 else 3,14,'W',[5,3]); s.hl(x,17,2,'W6')
        s.beam(8,24,18,3,'W',4,2)
        s.rect(4,28,26,10,'W3'); s.wood(4,28,26,8,'W',5,4); s.hl(4,28,26,'W7'); s.hl(4,36,26,'W6'); s.rect(4,37,26,3,'W3'); s.hl(4,39,26,'W1')
        cushion(s,6,26,22,10,'L'); legs=((5,40),(25,40)); 
        s.beam(9,45,16,3,'W',3,3)
        for x,y in legs: s.cyl(x,y,4,12,'W',[5,4,3,2]); s.hl(x,y+4,4,'W6'); s.hl(x,y+5,4,'W2')
    else:
        s.wood(4,20,26,8,'W',4,4); cushion(s,6,18,22,9,'L')
        for x in(5,25): s.cyl(x,34,4,18,'W',[5,4,3,2])
        s.beam(9,44,16,3,'W',3,3)
        s.rect(4,26,26,10,'W3'); s.rect(4,34,26,2,'W1')
        for x in(4,25): s.cyl(x,4,5,34,'W',[6,5,4,3,2]); s.ell(x,2,5,4,'W6'); s.p(x+1,3,'W7')
        s.beam(8,7,18,6,'W',5,1); s.hl(8,12,18,'W2'); s.ps('W2',(16,9),(17,9),(15,10),(18,10)); s.ps('W7',(16,10),(17,10))
        for x in(11,15,20): s.cyl(x,13,2 if x!=15 else 3,18,'W',[5,3]); s.hl(x,20,2,'W6')
        s.beam(8,30,18,4,'W',4,2)
    return s.outline()
def chair_side():
    s=Sp(34,56)
    s.cyl(20,30,4,18,'D',[4,3,2]); s.cyl(7,32,4,16,'D',[4,3,2])
    s.wood(4,26,28,10,'W',5,3); s.hl(4,26,28,'W7'); s.hl(4,36,28,'W6'); s.rect(4,37,28,3,'W3'); s.hl(4,39,28,'W1')
    cushion(s,9,24,22,11,'L')
    s.cyl(3,3,5,37,'W',[6,5,4,3,2]); s.ell(2,0,6,5,'W6'); s.p(4,1,'W7'); s.hl(3,9,5,'W7'); s.hl(3,10,5,'W2'); s.hl(3,22,5,'W7'); s.hl(3,23,5,'W2')
    s.beam(8,46,20,3,'W',3,3)
    for x in(4,27): s.cyl(x,40,4,14,'W',[5,4,3,2]); s.hl(x,44,4,'W6'); s.hl(x,45,4,'W2')
    return s.outline()
def stool():
    s=Sp(32,44)
    for x,dx in((10,0),(19,0)): s.cyl(x,14,3,20,'D',[4,3,2])
    s.beam(7,31,18,2,'D',4,2)
    for x,d in((5,-1),(23,1)):
        for j in range(28):
            o=round(d*j/12); s.ps('W6',(x+o,14+j)); s.ps('W5',(x+o+1,14+j)); s.ps('W3',(x+o+2,14+j)); s.p(x+o+3,14+j,'W2')
        s.hl(x,20,4,'W7'); s.hl(x,21,4,'W2')
    s.hl(6,26,20,'A5'); s.hl(6,27,20,'A3'); s.hl(6,28,20,'A1')
    s.ell(2,5,28,14,'W2'); s.ell(2,3,28,14,'W4'); s.ell(2,1,28,14,'W6'); s.ell(3,2,26,12,'W5')
    m=s.em(4,2.5,24,11); s.fill(m,'P3'); s.ball(4,2,24,11,'P',2,5,m=s.em(4,2,24,11)); s.ps('A5',(4,10),(8,13),(13,14),(18,14),(23,13),(27,10)); s.p(15,7,'P2'); s.p(16,7,'P2')
    return s.outline()
def sofa(w=156,r='P'):
    s=Sp(w,80); n=2 if w>100 else 1; il=16; iw=w-32
    for x in(6,w-14): s.cyl(x,66,8,12,'W',[5,4,3,2]); s.hl(x+1,71,6,'W6'); s.hl(x+1,72,6,'W1'); s.ell(x,73,8,6,'W3'); s.p(x+2,74,'W6')
    # резной верх рамы
    s.rect(12,8,w-24,50,'W3')
    for x in range(w-24):
        f=x/(w-25); y=round(7-5*math.sin(f*math.pi)**.7); s.vl(12+x,y,12,'W4'); s.p(12+x,y,'W7'); s.p(12+x,y+1,'W6'); s.p(12+x,y+2,'W5'); s.p(12+x,y+4,'W2')
    c=w//2; s.rows(c-8,1,["......abba......","..a..abccba..a..",".aba.bccccb.aba.","abcbabcddcbabcba",".bccbbcddcbbccb."],{'a':'W7','b':'W6','c':'W4','d':'W2'})
    # спинка с пуговицами
    s.rect(il,9,iw,36,f'{r}3'); Y,X=np.mgrid[0:80,0:w]; reg=s.rm(il,9,iw,34)
    u=((X-il)%20-10)/10.; v=((Y-9)%16-8)/8.; 
    d=np.abs(u)+np.abs(v); lum=np.where(d<1,(-u*.5-v*.8)*(1)+(1-d)*.9, (np.sign(u)*(1-np.abs(u))*-.5+np.sign(v)*(1-np.abs(v))*-.8)*-1*-1+(d-1)*.9)
    t=np.clip(np.round(3.2+lum*1.5),2,5).astype(int); s.a[reg]=I(f'{r}0')+t[reg]
    fold=reg&(np.abs(d-1)<.1); s.fill(fold,f'{r}1')
    for yy in range(9,45,8):
        for xx in range(il,il+iw+1,10):
            if ((xx-il)//10+(yy-9)//8)%2 and il<xx<il+iw-1 and yy<42: s.rect(xx-1,yy-1,2,2,'A3'); s.p(xx-1,yy-1,'A6')
    s.hl(il,9,iw,f'{r}1'); s.hl(il,10,iw,f'{r}5'); s.shift(s.rm(il,36,iw,8),-1)
    # сиденья
    sw=iw//n
    for i in range(n):
        x=il+i*sw; s.rect(x,42,sw,20,f'{r}3'); s.rect(x+1,42,sw-2,9,f'{r}5'); s.hl(x+2,42,sw-4,f'{r}6'); s.rect(x+1,51,sw-2,2,f'{r}4'); s.rect(x+1,53,sw-2,8,f'{r}3'); s.hl(x+1,53,sw-2,f'{r}6'); s.hl(x+1,54,sw-2,f'{r}2'); s.rect(x+1,59,sw-2,3,f'{r}2'); s.vl(x+sw-1,42,20,f'{r}1'); s.vl(x,42,20,f'{r}1')
        for k in range(5): s.hl(x+6+k*9%(sw-14),44+k%4*2,7,f'{r}4')
        for k in range(4): s.hl(x+4+k*13%(sw-12),56+k%2,8,f'{r}4')
        s.p(x+1,42,f'{r}1'); s.p(x+sw-2,42,f'{r}1')
    s.beam(12,62,w-24,8,'W',5,9,knots=2); s.hl(12,61,w-24,f'{r}0'); s.hl(12,69,w-24,'W2')
    c=w//2; s.rows(c-6,63,["a..bccb..a..",".bccddccb...","a..bccb..a.."],{'a':'W3','b':'W3','c':'W7','d':'W2'})
    # подлокотники
    for x,f in((1,0),(w-17,1)):
        s.rect(x,30,16,40,'W4'); s.beam(x,38,16,32,'W',4,x+1,True); s.panel(x+3,46,10,20,f'{r}',3,1)
        s.ball(x,24,16,16,r,2,6); s.rect(x+1,33,14,8,f'{r}4'); s.ball(x,25,16,14,r,3,6); s.hl(x+1,39,14,f'{r}2'); s.hl(x,40,16,'W7'); s.hl(x,41,16,'W5'); s.hl(x,42,16,'W2')
    return s.outline()
def pillow(r1,kind=0):
    s=Sp(24,22); m=s.pm([(2,3),(11,1),(21,3),(20,11),(21,19),(11,20),(2,19),(3,11)]); s.fill(m,f'{r1}4'); s.ball(-2,-2,28,26,r1,2,6,m=m)
    if kind==0:
        for i in range(-20,24,6):
            for j in range(22):
                if 0<=i+j<24 and m[j,i+j]: s.shift(s.rm(i+j,j,2,1),-1)
    else: s.rows(8,7,["..a.a..",".aaaaa.",".aaaaa.","..aaa..","...a..."],{'a':'R3'})
    return s.outline()
def cabinet():
    s=Sp(66,62)
    for x in(4,54): s.cyl(x,54,7,7,'D',[5,4,3,2])
    s.wood(3,14,60,42,'D',4,3); s.vl(3,14,42,'D6'); s.vl(62,14,42,'D2'); s.rect(3,14,60,3,'D1')
    s.panel(6,18,26,9,'D',4,3,False); s.panel(34,18,26,9,'D',4,4,False)
    for x in(18,46): s.hl(x-1,22,4,'A5'); s.hl(x-1,23,4,'A2')
    for i,x in enumerate((6,34)):
        s.rect(x,29,26,24,'D2'); s.beam(x,29,26,24,'D',5,x,True); s.rect(x+4,33,18,16,'N1'); s.hl(x+4,49,18,'D6'); s.vl(x+22,33,17,'D6')
        s.hl(x+4,41,18,'D4'); s.hl(x+4,42,18,'D2')
        for k,(r,h) in enumerate((('R',7),('B',6),('A',7),('L',5),('P',7),('C',6),('B',7))):
            if i==0 or k<3: s.rect(x+5+k*2,41-h,2,h,f'{r}3'); s.vl(x+5+k*2,41-h,h,f'{r}4'); s.p(x+5+k*2,39,f'{r}5')
        for k in range(3 if i==0 else 2): cup(s,x+5+k*6,44)
        if i==1: s.ball(x+13,35,7,6,'A',2,5); cup(s,x+17,44)
        for k in range(16):
            if 0<=k-4<5: s.p(x+4+17-(k-4)-6,33+k-4,'S4')
        s.ps('S4',(x+6,34),(x+5,35)); s.p(x+(23 if i==0 else 2),40,'A6'); s.p(x+(23 if i==0 else 2),41,'A4')
    s.beam(1,1,64,11,'W',5,8,knots=1); s.wood(1,3,64,7,'W',5,2); s.hl(1,10,64,'W7'); s.rect(1,11,64,2,'W4'); s.hl(1,13,64,'W2'); return s.outline()
def cup(s,x,y):
    s.rows(x,y,["cccb.","ccba","bba."],{'a':'C3','b':'C4','c':'C6'})
def rack():
    s=Sp(44,98)
    for x0,x1 in((21,6),(21,37)): s.line(x0,84,x1,94,'D2',3); s.line(x0,83,x1,93,'W4',2); s.line(x0,82,x1,92,'W6')
    s.ell(5,92,6,5,'W3'); s.ell(35,92,6,5,'W3'); s.cyl(20,6,5,86,'W',[6,5,4,3,2]); 
    for y in(24,56,78): s.rect(19,y,7,4,'W4'); s.hl(19,y,7,'W7'); s.hl(19,y+3,7,'W1'); s.vl(25,y,4,'W2')
    s.ball(18,0,9,8,'A',2,6)
    for d in(-1,1):
        x=22; pts=[(x,18),(x+d*7,14),(x+d*12,8)]
        for a,b in zip(pts,pts[1:]): s.line(*a,*b,'W5',2); 
        s.ell(x+d*12-1,5,5,5,'W6'); s.line(x,26,x+d*9,22,'W4',2); s.ell(x+d*9-1,19,4,4,'W6')
    # пальто
    Y,X=np.mgrid[0:98,0:44]; s.line(33,9,33,13,'S4')
    m=s.pm([(31,12),(36,12),(40,16),(42,42),(40,60),(28,61),(27,40),(28,16)]); s.fill(m,'B2')
    s.fill(m&(X<31),'B3'); s.fill(m&(X==28)&(Y>18),'B4'); s.fill(m&(X>39),'B1')
    s.line(38,20,37,44,'B0'); s.line(39,20,38,43,'B3'); s.rect(36,42,6,2,'B1'); s.rect(36,41,6,1,'B4'); s.vl(33,24,36,'B0'); s.vl(34,24,36,'B3')
    s.poly([(30,13),(33,24),(29,20)],'B4'); s.poly([(36,13),(34,24),(38,19)],'B3'); s.poly([(32,12),(35,12),(33,20)],'R4'); s.p(33,20,'R3')
    for y in(28,35,42): s.p(31,y,'A6'); s.p(31,y+1,'A3')
    s.hl(28,48,4,'B0'); s.hl(28,47,4,'B4'); s.hl(28,60,12,'B1')
    # шляпа
    s.ell(3,4,15,7,'N3'); s.ball(5,0,11,8,'N',2,5); s.hl(5,6,11,'R3'); s.hl(3,8,15,'N2'); s.hl(5,7,11,'N4')
    # шарф
    s.rect(8,21,5,26,'R3'); s.vl(8,21,26,'R5'); s.vl(12,21,26,'R2')
    for y in range(24,46,6): s.hl(8,y,5,'C5'); s.hl(8,y+1,5,'C3')
    s.ps('R4',(8,47),(10,47),(12,47),(8,48),(10,48),(12,48)); return s.outline()
def umbstand():
    s=Sp(26,56)
    for x,r,h in((6,'B',4),(14,'R',8)):
        s.line(x+3,h-2,x+3,h+4,'S3'); s.poly([(x+3,h),(x+7,h+34),(x-1,h+34)],f'{r}3'); s.poly([(x+3,h),(x+4,h+34),(x-1,h+34)],f'{r}4'); s.vl(x+1,h+14,22,f'{r}5'); s.vl(x+5,h+12,24,f'{r}2'); s.hl(x,h+20,6,'A5')
    m=s.pm([(2,30),(23,30),(21,54),(4,54)]); s.fill(m,'A3'); Y,X=np.mgrid[0:56,0:26]; s.fill(m&(X<7),'A4'); s.fill(m&(X==5),'A6'); s.fill(m&(X>17),'A2'); s.fill(m&(X>20),'A1')
    for y in(30,40,52): s.fill(m&(Y==y),'A5'); s.fill(m&(Y==y+1),'A1')
    s.ell(2,28,22,5,'A5'); s.ell(4,29,18,3,'N1'); 
    for x,r in((8,'B'),(16,'R')): s.rect(x-2,27,6,4,f'{r}3'); s.vl(x-1,27,4,f'{r}5')
    return s.outline()
def bigleaves(s):
    """Фикус: каждый лист отдельно, с прожилкой и тёмным краем."""
    T=[(20,38,8,42,2),(20,38,33,42,2),(20,36,4,33,2),(20,36,36,32,2),(20,34,13,10,2),(20,34,28,9,2),(20,36,3,22,3),(20,36,37,21,3),(20,36,9,14,3),(20,36,32,14,3),(20,34,20,3,3),(20,38,10,36,3),(20,38,30,36,3),(20,36,8,25,4),(20,36,32,26,4),(20,34,15,16,4),(20,34,26,17,4),(20,38,16,32,4),(20,38,25,31,4),(20,36,20,22,4)]
    for x0,y0,x1,y1,t in T:
        s.line(x0,y0+6,x1,y1,'L1')
    for x0,y0,x1,y1,t in T:
        dx,dy=x1-x0,y1-y0; n=math.hypot(dx,dy) or 1; dx/=n; dy/=n; Y,X=np.mgrid[0:s.h,0:s.w]
        u=(X-x1)*dx+(Y-y1)*dy; v=-(X-x1)*dy+(Y-y1)*dx; e=(u/7.5)**2+(v/(4.2-u*.22))**2
        s.fill((e<=1.25)&(u<8),'L1'); m=(e<=.8)&(u<7); s.fill(m,f'L{t}'); up=(v*(1 if dx>=0 else -1)<0); s.fill(m&up,f'L{min(5,t+1)}'); s.fill(m&(np.abs(v)<.5)&(u<5),f'L{max(1,t-1)}')
        s.fill((e<=.8)&(e>.45)&up&(u<2),f'L{min(6,t+1+(t>3))}')
def plant(kind=0):
    s=Sp(40,72) if kind==0 else Sp(26,34)
    if kind==0:
        for x in(16,20,23): s.line(20,52,x,24,'L1',2)
        bigleaves(s)
        m=s.pm([(8,48),(32,48),(29,70),(11,70)]); s.fill(m,'O3'); Y,X=np.mgrid[0:72,0:40]; s.fill(m&(X<15),'O4'); s.fill(m&(X==12),'O5'); s.fill(m&(X>25),'O2'); s.rect(7,46,26,6,'O4'); s.hl(7,46,26,'O6'); s.hl(7,51,26,'O1'); s.rect(28,47,5,4,'O2'); s.ell(9,45,22,4,'N2')
        for x in range(12,28,4): s.rows(x,58,[".a.","a.a",".a."],{'a':'C5'})
        leaves(s,20,41,13,5,14,9,True)
    else:
        leaves(s,13,13,11,11,44,8); s.shift(s.a>=0,1)
        for x,y in((6,8),(14,4),(19,11),(10,15)): s.rows(x,y,[".a.","aba",".a."],{'a':'R5','b':'A5'})
        s.poly([(6,21),(19,21),(17,32),(8,32)],'O3'); s.rect(5,20,16,3,'O5'); s.hl(5,22,16,'O2'); s.vl(9,23,9,'O4'); s.vl(16,23,8,'O2'); s.hl(8,31,10,'O1')
    return s.outline()
def hanging():
    s=Sp(34,48); s.line(17,0,8,16,'C3'); s.line(17,0,25,16,'C2'); s.ball(6,12,22,14,'O',2,5); s.hl(6,16,22,'O5'); s.hl(7,17,20,'O2'); leaves(s,17,12,13,7,36,3)
    g=random.Random(2)
    for x,l in((5,24),(9,30),(14,18),(20,27),(26,33),(29,19)):
        for j in range(l):
            xx=x+round(math.sin(j/5+x)*1.4); s.p(xx,13+j,'L2')
            if j%3==0: s.rows(xx-(2 if j%2 else 0),13+j,["ab","bc"],{'a':'L5','b':'L4' if j<l*.6 else 'L3','c':'L2'})
    return s.outline()
def window():
    s=Sp(104,72); s.rect(8,6,88,56,'B4')
    for y,h,c in((6,12,'B3'),(18,12,'B4'),(30,14,'B5'),(44,18,'C5')): s.rect(8,y,88,h,c)
    for y,a,b in((17,'B3','B4'),(29,'B4','B5'),(43,'B5','C5')):
        for x in range(8,96,2): s.p(x,y,b)
    s.ell(64,14,13,13,'A5'); s.ell(66,15,9,10,'A6')
    for x,y,w in((18,13,20),(26,10,12),(44,24,18),(50,21,9),(78,30,14)): s.ell(x,y,w,6,'C6'); s.hl(x+2,y+4,w-5,'B5')
    # городок
    hs=[(8,42,13,'P','R'),(21,36,12,'O','P'),(33,44,14,'C','B'),(47,38,11,'R','D'),(58,45,14,'O','L'),(72,37,12,'C','P'),(84,43,12,'P','R')]
    for x,y,w,r,rf in hs:
        s.rect(x,y,w,62-y,f'{r}4'); s.rect(x+w-2,y,2,62-y,f'{r}3'); s.poly([(x-1,y),(x+w//2,y-7),(x+w,y)],f'{rf}3'); s.line(x-1,y,x+w//2,y-7,f'{rf}5')
        for yy in range(y+3,60,6):
            for xx in range(x+2,x+w-3,5): s.rect(xx,yy,2,3,'A5'); s.p(xx+1,yy+2,'A3')
    leaves(s,20,60,10,5,16,1); leaves(s,54,61,14,4,20,2); leaves(s,88,60,8,5,14,3)
    s.shift(s.pm([(14,6),(26,6),(10,62),(8,62),(8,24)]),1); s.shift(s.pm([(62,6),(68,6),(48,62),(42,62)]),1)
    # рама
    for x,y,w,h in((4,2,96,5),(4,60,96,5)): s.beam(x,y,w,h,'W',5,y)
    for x in(4,95): s.beam(x,2,5,62,'W',5,x,True)
    s.beam(50,6,4,55,'W',5,6,True); s.beam(9,24,86,3,'W',5,5); s.vl(9,7,53,'B2'); s.hl(9,7,86,'B2')
    s.beam(0,64,104,6,'W',5,8); s.hl(0,69,104,'W1')
    # занавески
    for x0,d in((3,1),(100,-1)):
        for j in range(58):
            wd=round(20-11*math.sin(min(1,j/40)*math.pi/2)) if j<40 else round(9+(j-40)*.35)
            for k in range(wd):
                x=x0+d*k; f=(k*3//2+j//14)%6; s.p(x,5+j,f"C{[4,5,6,5,4,3][f] if wd-k>1 else 3}")
        s.rect(x0 if d>0 else x0-9,43,10,3,'R3'); s.hl(x0 if d>0 else x0-9,43,10,'R5')
    s.rect(0,1,104,3,'A3'); s.hl(0,1,104,'A6'); s.hl(0,3,104,'A1'); s.ball(0,0,5,5,'A',2,6); s.ball(99,0,5,5,'A',2,6)
    # цветы на подоконнике
    for x,r in((22,'R'),(70,'A')):
        leaves(s,x+5,55,6,5,14,x); s.ps(f'{r}4',(x+2,52),(x+6,50),(x+9,54)); s.ps(f'{r}5',(x+3,52),(x+7,50),(x+9,53)); s.rect(x,59,11,5,'O3'); s.hl(x-1,58,13,'O5'); s.vl(x+9,59,5,'O2'); s.hl(x,63,11,'O1')
    return s.outline()
def picture():
    s=Sp(38,40); s.beam(1,1,36,38,'A',3,1); s.rect(1,1,36,38,'A3'); s.hl(1,1,36,'A6'); s.vl(1,1,38,'A5'); s.hl(1,38,36,'A1'); s.vl(36,2,36,'A1'); s.rect(4,4,30,32,'A1'); s.rect(5,5,29,31,'A4'); s.rect(6,6,26,28,'C4'); s.rect(6,6,26,1,'C2'); s.vl(6,6,28,'C2')
    for x,y in((1,1),(33,1),(1,35),(33,35)): s.rect(x,y,4,4,'A4'); s.p(x+1,y+1,'A6'); s.p(x+2,y+2,'A2')
    s.rect(8,26,22,6,'O4'); s.hl(8,26,22,'O5'); s.ell(10,24,18,5,'C6'); s.ell(12,25,14,3,'C3'); s.poly([(11,15),(26,15),(23,25),(14,25)],'R3'); s.vl(13,16,7,'R5'); s.vl(23,16,7,'R2'); s.ell(11,13,16,5,'C6'); s.ell(13,14,12,3,'N3'); s.p(15,15,'O4'); s.p(16,15,'O4'); s.rect(26,17,3,1,'R3'); s.vl(28,17,5,'R3'); s.rect(25,21,3,1,'R3')
    for x,p in((15,0),(19,1),(23,0)): s.ps('C6',(x,11-p),(x+1,10-p),(x+1,9-p),(x,8-p))
    return s.outline()
def clock():
    s=Sp(34,34); s.ell(1,1,32,32,'W2'); s.ball(1,1,32,32,'W',3,7); s.ell(4,4,26,26,'A2'); s.ell(4,4,25,25,'A5'); s.ell(5,5,24,24,'C2'); s.ell(6,6,22,22,'C5'); s.ell(6,6,21,21,'C6'); 
    for k in range(12):
        a=k*math.pi/6; x=16.5+math.sin(a)*9; y=16.5-math.cos(a)*9; s.p(int(x),int(y),'N2'); 
        if k%3==0: s.p(int(16.5+math.sin(a)*8),int(16.5-math.cos(a)*8),'N2')
    s.line(16,16,11,13,'N1',2); s.line(16,16,19,23,'N1'); s.rect(16,16,2,2,'R3'); return s.outline()
def rug(w=100,h=68):
    s=Sp(w,h)
    for y in range(3,h-2,2): s.hl(0,y,3,'C5'); s.hl(w-3,y,3,'C4'); s.hl(0,y+1,2,'C2'); s.hl(w-2,y+1,2,'C2')
    s.rect(3,1,w-6,h-2,'R2'); s.rect(5,3,w-10,h-6,'A4'); s.rect(6,4,w-12,h-8,'B1'); s.rect(13,11,w-26,h-22,'A4'); s.rect(14,12,w-28,h-24,'R3')
    for x in range(9,w-10,6): s.rows(x,6,[".a.","aba",".a."],{'a':'A5','b':'R3'}); s.rows(x,h-9,[".a.","aba",".a."],{'a':'A4','b':'R3'})
    for y in range(12,h-13,6): s.rows(8,y,[".a.","aba",".a."],{'a':'A5','b':'R3'}); s.rows(w-11,y,[".a.","aba",".a."],{'a':'A4','b':'R3'})
    cx,cy=w//2,h//2
    Y,X=np.mgrid[0:h,0:w]; inn=s.rm(14,12,w-28,h-24)
    d=np.abs(X+.5-cx)/1.45+np.abs(Y+.5-cy)
    for a,b,c in((21,22.5,'A4'),(0,21,'B1'),(17,18.2,'O4'),(0,16,'R2'),(12,13.2,'A5'),(0,11,'B2'),(6,7.2,'C5'),(0,5,'R4'),(0,2,'A6')): s.fill(inn&(d>=a)&(d<b),c)
    cor=np.minimum(X-14,w-15-X)/1.4+np.minimum(Y-12,h-13-Y); s.fill(inn&(cor<9),'B1'); s.fill(inn&(cor>=9)&(cor<10.2),'A4'); s.fill(inn&(cor<5)&(cor>3),'R4'); s.fill(inn&(cor<2),'A5')
    m=s.rm(3,1,w-6,h-2)&(Y%2==1); g=np.random.RandomState(3).rand(h,w); s.shift(m&(g<.28),-1); s.shift(s.rm(3,1,w-6,h-2)&(Y%2==0)&(g>.9),1)
    s.hl(3,1,w-6,'R4'); s.hl(3,h-2,w-6,'R1'); return s
def sign():
    s=Sp(34,50); s.line(6,40,3,48,'W3',3); s.line(26,40,29,48,'W3',3); s.beam(3,3,28,38,'W',5,3,True); s.rect(3,3,28,3,'W6'); s.hl(3,3,28,'W7'); s.rect(6,6,22,31,'G1'); s.hl(6,6,22,'G0'); s.vl(6,6,31,'G0'); s.hl(6,37,22,'W6'); s.rect(7,33,20,3,'G2')
    s.rows(7,8,["a...a.aaa.a.a.a.aa.","aa.aa.a...a.a.aa..a","a.a.a.aa..aaa.aa..a","a...a.a...a.a.aa..a","a...a.aaa.a.a.a.aa."],{'a':'C6'}); s.hl(8,14,18,'A4'); s.rows(10,17,["..a..a..",".a..a...","aaaaaaa.","aaaaaaaa","aaaaaaa.",".aaaaa.."],{'a':'C6'})
    for y,a,r in((25,8,'C4'),(28,6,'R5'),(31,9,'C4')): s.hl(9,y,a,r); s.hl(21,y,4,'A5')
    s.rows(20,18,[".a.a.","aaaaa",".aaa.","..a.."],{'a':'R5'}); return s.outline()
def lamp():
    """Бра: латунный кронштейн и плафон со светом."""
    s=Sp(18,28); s.rect(7,4,4,8,'A3'); s.vl(7,4,8,'A5'); s.ell(5,1,8,6,'A4'); s.p(7,2,'A6'); s.poly([(5,11),(12,11),(16,21),(1,21)],'O5'); s.poly([(6,12),(9,12),(8,20),(3,20)],'O6'); s.hl(1,21,16,'A3'); s.vl(13,14,7,'O4'); s.vl(14,17,4,'O4'); s.ell(6,20,6,5,'A6'); return s.outline()
def cat():
    s=Sp(40,24); s.ball(9,4,28,18,'O',2,5); 
    for x in(20,24,28,32):
        for j in range(6): s.p(x+(j//3),5+j+(abs(x-26)//3),'O2'); s.p(x+1+(j//3),5+j+(abs(x-26)//3),'O2')
    # хвост
    for i in range(26): x=34-i; y=19+round(1.5*math.sin(i/8)); s.rect(x,y,1,3,'O4'); s.p(x,y,'O5'); s.p(x,y+2,'O2')
    for x in(30,25,20,15): s.rect(x,19,2,3,'O2')
    s.rect(8,19,3,3,'C6')
    s.poly([(2,9),(3,3),(8,7)],'O3'); s.poly([(12,7),(17,3),(17,10)],'O3'); s.p(4,6,'R5'); s.p(15,6,'R5'); s.ball(1,5,18,14,'O',3,5); s.ps('O2',(9,6),(9,7),(10,6),(10,7),(6,6),(6,7),(13,6),(13,7)); s.ell(6,12,8,6,'C6'); s.hl(4,11,3,'N1'); s.p(3,10,'N1'); s.hl(12,11,3,'N1'); s.p(15,10,'N1'); s.rect(9,13,2,1,'R4'); s.p(9,14,'N2'); s.ps('R6',(3,13),(16,13)); return s.outline()
def deep(s,keep=6):
    m=(s.a>=I('W2'))&(s.a<I('W'+str(keep))); return s.shift(m,-1)
for _n in('roundtable','recttable','chair_front','chair_side','stool','counter_mid'):
    globals()[_n]=(lambda f:lambda *a,**k:deep(f(*a,**k)))(globals()[_n])
