"""Маленький движок: холст из номеров цветов, цвета сгруппированы в ряды от тени к свету."""
import numpy as np, random, math
from PIL import Image
R={
'W':'2c1526 4a2230 6e3433 914c36 b36a3f cf8b4e e6af6b f7d696',      # тёплое дерево
'D':'21111f 361a28 4f2830 6b3a38 884f42 a66a51 c48c69 dfb48c',      # орех
'F':'4c2b3a 6d4140 8c5a47 a87050 bf8a5c d0a06b dfb67f eccc97 f8e3b4', # пол
'G':'16212b 1f3135 2a443c 375744 476b4a 5c8152 799a5e a3b974',      # обои
'P':'26102f 421a44 632755 863563 aa4d70 cb7280 e8a198 fad0b8',      # бархат
'C':'4b2f45 7b5564 a88179 cdab91 e8d1ab f8ebcb fffbec',             # сливочный
'S':'1a1a2e 2f344c 4b566e 6e8093 9bafb7 c9d7d3 f3f8ec',             # сталь
'A':'43202c 74372d a85a2c d6872f f0b341 fbd973 fff4bd',             # латунь
'L':'11282c 1a3f35 28603b 468540 76a94a b0cd62 e0ea98',             # листья
'R':'35102b 5c1833 8b2438 ba3a3f dc614a f2946a fbc79a',             # красный
'B':'191b3f 26356a 325b97 458bbd 78bfd6 bfe8e8 eefbf4',             # синий
'O':'3f1a26 733024 ab4f28 d97a34 f2a350 fbca80 ffeabb',             # рыжий, выпечка
'N':'170d17 241420 351d26 4b2b2c 664036 85593f',                    # кофе
}
PAL=[];IDX={};RAMP=[];
for k,v in R.items():
    cs=v.split(); st=len(PAL)
    for i,c in enumerate(cs):
        IDX[k+str(i)]=st+i; PAL.append(tuple(int(c[j:j+2],16) for j in(0,2,4))); RAMP.append((st,i,len(cs)))
PALA=np.array(PAL,np.uint8); RA=np.array(RAMP)
assert len(set(PAL))==len(PAL)
B4=(np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])+.5)/16
def I(c): return c if isinstance(c,(int,np.integer)) else IDX[c]
class Sp:
    def __init__(s,w,h): s.w,s.h=w,h; s.a=np.full((h,w),-1,np.int16)
    def rect(s,x,y,w,h,c):
        if w>0 and h>0: s.a[max(0,y):max(0,y+h),max(0,x):max(0,x+w)]=I(c)
        return s
    def hl(s,x,y,w,c): return s.rect(x,y,w,1,c)
    def vl(s,x,y,h,c): return s.rect(x,y,1,h,c)
    def p(s,x,y,c):
        if 0<=x<s.w and 0<=y<s.h: s.a[y,x]=I(c)
        return s
    def ps(s,c,*pts):
        for x,y in pts: s.p(x,y,c)
    def line(s,x0,y0,x1,y1,c,t=1):
        n=max(abs(x1-x0),abs(y1-y0),1)
        for i in range(n+1):
            x=round(x0+(x1-x0)*i/n); y=round(y0+(y1-y0)*i/n); s.rect(x,y,t,t,c)
        return s
    def em(s,x,y,w,h):
        Y,X=np.mgrid[0:s.h,0:s.w]
        return ((X+.5-x-w/2)/(w/2))**2+((Y+.5-y-h/2)/(h/2))**2<=1.0
    def rm(s,x,y,w,h):
        m=np.zeros((s.h,s.w),bool); m[max(0,y):max(0,y+h),max(0,x):max(0,x+w)]=1; return m
    def pm(s,pts):
        from PIL import ImageDraw
        im=Image.new('1',(s.w,s.h)); ImageDraw.Draw(im).polygon(pts,fill=1); return np.array(im)
    def fill(s,m,c): s.a[m]=I(c); return s
    def ell(s,x,y,w,h,c): return s.fill(s.em(x,y,w,h),c)
    def poly(s,pts,c): return s.fill(s.pm(pts),c)
    def ball(s,x,y,w,h,ramp,lo,hi,lx=-.45,ly=-.75,m=None,dith=0.0):
        e=s.em(x,y,w,h)
        if m is not None:e=e&m
        Y,X=np.mgrid[0:s.h,0:s.w]
        nx=(X+.5-x-w/2)/(w/2); ny=(Y+.5-y-h/2)/(h/2); nz=np.sqrt(np.clip(1-nx*nx-ny*ny,0,1))
        v=np.clip((nx*lx+ny*ly+nz*.55+.55)/1.5,0,.999)
        t=lo+np.floor(v*(hi-lo+1)+(B4[Y%4,X%4]-.5)*dith).astype(int)
        s.a[e]=I(ramp+'0')+np.clip(t,lo,hi)[e]; return s
    def cyl(s,x,y,w,h,ramp,prof):
        for i in range(w): s.vl(x+i,y,h,ramp+str(prof[int(i*len(prof)/w)]))
        return s
    def rows(s,x,y,rows,lg):
        for j,r in enumerate(rows):
            for i,ch in enumerate(r):
                if ch in lg: s.p(x+i,y+j,lg[ch])
        return s
    def shift(s,m,d):
        """Сдвигает пиксели маски по их ряду: d>0 к свету, d<0 к тени."""
        m=m&(s.a>=0); v=s.a[m]; r=RA[v]
        d=d[m] if isinstance(d,np.ndarray) else d
        s.a[m]=r[:,0]+np.clip(r[:,1]+d,0,r[:,2]-1); return s
    def shiftf(s,f,amp=1.0):
        """То же дробным полем: доли превращаются в узор 4×4."""
        Y,X=np.mgrid[0:s.h,0:s.w]; d=np.floor(f+.5+(B4[Y%4,X%4]-.5)*amp).astype(int); return s.shift(d!=0,d)
    def wood(s,x,y,w,h,r,b,seed,vert=False,amt=.5,knots=0):
        """Доска: основной тон и длинные волокна светлее и темнее."""
        g=random.Random(seed); s.rect(x,y,w,h,f'{r}{b}'); L,T=(h,w) if vert else (w,h)
        def pt(u,v,c):
            if 0<=u<L and 0<=v<T: s.p(x+v,y+u,c) if vert else s.p(x+u,y+v,c)
        for v in range(T):
            u=-g.randint(0,14)
            while u<L:
                n=g.randint(5,16)
                if g.random()<amt:
                    c=f'{r}{b-1}' if g.random()<.62 else f'{r}{b+1}'
                    for k in range(n): pt(u+k,v,c)
                u+=n+g.randint(2,9)
        for _ in range(knots):
            if L<14 or T<5: break
            u=g.randint(5,L-8); v=g.randint(1,T-4)
            for k in range(-1,6): pt(u+k,v,f'{r}{b-1}'); pt(u+k,v+2,f'{r}{b-1}')
            pt(u-2,v+1,f'{r}{b-1}'); pt(u+6,v+1,f'{r}{b-1}')
            for k in range(0,5): pt(u+k,v+1,f'{r}{b-2}')
        return s
    def beam(s,x,y,w,h,r,b,seed,vert=False,amt=.45,knots=0):
        """Брус с фаской: свет сверху и слева, тень снизу и справа."""
        s.wood(x,y,w,h,r,b,seed,vert,amt,knots); n=7 if r in'WDPG' else 6
        s.vl(x+w-1,y,h,f'{r}{b-1}'); s.hl(x,y+h-1,w,f'{r}{max(0,b-2)}')
        s.vl(x,y,h,f'{r}{min(n,b+1)}'); s.hl(x,y,w,f'{r}{min(n,b+2)}'); return s
    def panel(s,x,y,w,h,r,b,seed,vert=True):
        """Филёнка: паз, а внутри выпуклая доска."""
        s.rect(x,y,w,h,f'{r}{b-2}'); s.hl(x+1,y+h-1,w-1,f'{r}{b+1}'); s.vl(x+w-1,y+1,h-1,f'{r}{b}')
        s.wood(x+2,y+2,w-4,h-4,r,b,seed,vert,.4)
        s.hl(x+2,y+2,w-4,f'{r}{b+1}'); s.vl(x+2,y+2,h-4,f'{r}{b+1}')
        s.hl(x+2,y+h-3,w-4,f'{r}{b-1}'); s.vl(x+w-3,y+2,h-4,f'{r}{b-1}'); return s
    def put(s,o,x,y,flip=False):
        a=o.a[:,::-1] if flip else o.a
        x0,y0=max(0,-x),max(0,-y); x1,y1=min(o.w,s.w-x),min(o.h,s.h-y)
        if x1<=x0 or y1<=y0: return s
        q=a[y0:y1,x0:x1]; t=s.a[y+y0:y+y1,x+x0:x+x1]; t[q>=0]=q[q>=0]; return s
    def outline(s,c=None):
        """Цветной контур: самый тёмный тон соседнего пикселя вместо одинакового чёрного."""
        o=s.a>=0; n=np.full_like(s.a,-1)
        for dy,dx in((0,-1),(0,1),(1,0),(-1,0)):
            q=np.full_like(s.a,-1); H,W=s.h,s.w
            q[max(0,dy):H+min(0,dy),max(0,dx):W+min(0,dx)]=s.a[max(0,-dy):H+min(0,-dy),max(0,-dx):W+min(0,-dx)]
            m=(~o)&(q>=0); n[m]=q[m]
        m=n>=0; s.a[m]=I(c) if c else RA[n[m]][:,0]; return s
    def crop(s):
        ys,xs=np.where(s.a>=0); o=Sp(xs.max()-xs.min()+1,ys.max()-ys.min()+1); o.a=s.a[ys.min():ys.max()+1,xs.min():xs.max()+1].copy(); return o
    def sub(s,x,y,w,h): o=Sp(w,h); o.a=s.a[y:y+h,x:x+w].copy(); return o
    def img(s):
        im=np.zeros((s.h,s.w,4),np.uint8); m=s.a>=0; im[m,:3]=PALA[s.a[m]]; im[m,3]=255; return Image.fromarray(im)
def leaves(s,cx,cy,rx,ry,n,seed,big=False,r='L'):
    """Листва: листья от дальних тёмных к ближним светлым."""
    g=random.Random(seed); A=[["ab.","bbc",".b."],[".ba","cbb",".b."],["ab..","bbbc",".bb."],["..ba",".bbb","cbb."]]
    Bg=[[".aab..","abbbbc","bbbbcc",".bbcc.","..c..."],["..baa.","cbbbba","ccbbbb",".ccbb.","...c.."]]
    for i in range(n):
        f=i/n; an=g.random()*6.283; q=math.sqrt(g.random())
        x=cx+math.cos(an)*q*rx; y=cy+math.sin(an)*q*ry; t=1+f*2.2-(y-cy)/ry*.8-(x-cx)/rx*.4; t=int(max(1,min(4,t)))
        k=g.choice(Bg if big else A); s.rows(round(x)-2,round(y)-2,k,{'a':f'{r}{t+1}','b':f'{r}{t}','c':f'{r}{t-1}'})
