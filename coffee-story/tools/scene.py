"""Сборка сцены 640×360 слоями: комната, задний ряд, передний ряд, персонажи, интерфейс."""
import os
from px import *
import furn as F, equip as E, ui as U, barista
W,H=640,360
Y,X=np.mgrid[0:H,0:W]
RACHEL=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','rachel.png')
def frame(im,c,r):
    q=im.crop((c*16,r*32,c*16+16,r*32+32)); return q.resize((32,64),0)
JARS=['beans','milk','sugar','jam','honey','cinn','tea','choco']
def build():
    room=Sp(W,H); w,f=F.wall(),F.floor()
    for x in range(0,W,192):
        for y in range(118,H,96): room.put(f,x,y)
    for x in range(0,W,64): room.put(w,x,0)
    fl=Y>=118
    def shadow(m,d=-2): room.shift(m&fl,d)
    def soft(x,y,w,h,d=-2):
        shadow(room.em(x-3,y-2,w+6,h+4)&~room.em(x,y,w,h)&((X+Y)%2==0),-1); shadow(room.em(x,y,w,h),d)
    room.shift((Y>=118)&(Y<122),-2); room.shift((Y>=122)&(Y<126),-1); room.shift((Y>=126)&(Y<128)&((X+Y)%2==0),-1)
    # солнечные квадраты на полу
    sun=np.zeros((H,W),bool)
    def quad(u0,u1,v0,v1):
        P=lambda u,v:(int(374+u*92-v*62),int(160+v*92)); return room.pm([P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)])
    for u in((0,.46),(.54,1)):
        for v in((0,.3),(.37,1)): sun|=quad(*u,*v)
    room.shift(sun,1); halo=quad(-.06,1.06,-.05,1.05)&~sun; room.shift(sun&(X%1==0)&quad(.05,.42,.42,.95),1)
    # полутени по краям комнаты
    e=np.maximum(0,(np.abs(X-330)/330)**3*1.1+((Y-118)/242.).clip(0)**3*.7-.55); room.shiftf(-e*1.3)
    # гирлянда
    bulbs=[]
    def swag(x0,x1,y,dip):
        for x in range(x0,x1+1):
            u=(x-x0)/(x1-x0); yy=round(y+dip*4*u*(1-u)); room.p(x,yy,'N1')
            if (x-x0)%14==7: bulbs.append((x,yy))
    for a,b in((200,260),(260,320),(320,380),(484,560),(560,640)): swag(a,b,10,9)
    for x,y in bulbs:
        room.shift(room.em(x-7,y-3,15,14)&(Y<74),1); room.shift(room.em(x-3,y,7,8)&(Y<74),1)
    for x,y in bulbs: room.p(x,y+1,'N3'); room.rect(x-1,y+2,3,3,'A5'); room.p(x,y+5,'A4'); room.p(x,y+3,'A6'); room.p(x-1,y+2,'A6')
    L1,L2,L3=Sp(W,H),Sp(W,H),Sp(W,H)
    def b(L,s,x,bot,fx=False): L.put(s,x,bot-s.h,fx)
    def ws(x,y,w,h): room.shift(room.rm(x+3,y+3,w,h)&(Y<112),-1)
    # на стене
    win=F.window(); room.shift(room.rm(374,4,116,74)&~room.rm(380,4,104,72),1); L1.put(win,380,3); room.shift(room.rm(382,75,104,3),-2)
    ws(12,8,186,52); L1.put(F.shelf(),10,3)
    for i,k in enumerate(JARS): j=E.jar(k); L1.shift(L1.rm(31+i*18,40,17,8),0); b(L1,j,30+i*18,3+45)
    for i,x in enumerate(range(44,176,22)):
        c=Sp(10,8); E.ucup(c,1,1,*(('C',5),('R',4),('C',5),('B',4),('C',5),('L',4))[i]); c.outline(); L1.put(c,x-4,56)
    ws(334,24,36,38); L1.put(F.picture(),332,21); ws(292,28,32,32); L1.put(F.clock(),290,26); L1.put(F.hanging(),252,11)
    # задний ряд
    soft(356,140,156,14); b(L1,F.sofa(),356,148); b(L1,F.pillow('A'),374,117); b(L1,F.pillow('C',1),466,117); b(L1,F.cat(),416,118)
    soft(322,148,42,10); b(L1,F.rack(),318,160)
    soft(280,144,36,12); b(L1,F.plant(),277,156)
    soft(526,138,28,10); b(L1,F.umbstand(),528,148)
    shadow(room.rm(570,132,66,12)); b(L1,F.cabinet(),572,142); b(L1,E.radio(),576,90); b(L1,E.vase(),612,91)
    shadow(room.rm(0,164,268,7)); shadow(room.rm(266,122,6,46),-1); shadow(room.rm(0,171,268,3)&((X+Y)%2==0),-1)
    for i in range(5): L1.put(F.counter_end(True) if i==4 else F.counter_mid(i,True),270-64*(5-i),102)
    def ob(L,s,x,bot,k=2):   # предмет на столешнице с тенью
        L.shift(L.rm(x+2,bot-3,s.w-1,k+2),-1); b(L,s,x,bot)
    for s,x,bt in((E.espresso(),8,120),(E.grinder(),54,120),(E.dripper(),80,120),(E.boiler(),110,121),(E.kettle(),141,120)): ob(L1,s,x,bt)
    for i,r in enumerate('AORL'): ob(L1,E.syrup(r),172+i*10,120)
    ob(L1,E.cuprack(),220,120)
    # передняя стойка
    shadow(L2.rm(0,238,318,8)); shadow(L2.rm(316,196,6,50),-1); shadow(L2.rm(0,246,320,3)&((X+Y)%2==0),-1)
    for i in range(5): L2.put(F.counter_end() if i==4 else F.counter_mid(i),318-64*(5-i),176)
    ob(L2,E.display(),6,198); ob(L2,E.register(),76,196); ob(L2,E.candle(),190,193); ob(L2,F.plant(1),286,195)
    ob(L2,E.plate(E.pastry('cro'),2),118,196)
    soft(30,244,32,9); b(L2,F.sign(),30,252)
    for x in(94,154,214,274): soft(x+1,278,30,10); b(L2,F.stool(),x,286)
    # столы
    room.put(F.rug(),534,288)
    shadow(room.em(504,222,34,12)); shadow(room.em(530,238,94,22)); shadow(room.em(558,270,36,12))
    b(L2,F.chair_front(),558,178); b(L2,F.chair_side(),500,232); b(L2,F.roundtable(),528,258)
    b(L2,E.bigcup(),548,206); b(L2,E.plate(E.pastry('cake')),584,212); b(L2,E.vase(),568,194)
    b(L2,F.chair_front(True),558,282)
    shadow(room.em(382,322,34,12)); shadow(room.em(410,336,94,22))
    b(L2,F.chair_side(),380,332); b(L2,F.roundtable(),408,358); b(L2,E.plate(E.pastry('cro'),2),446,310); b(L2,E.candle(),438,298)
    shadow(room.em(26,336,38,10)); b(L2,F.chair_front(),30,338); L2.put(F.recttable(),0,322); b(L2,E.books(),8,344); b(L2,E.bigcup(),62,350)
    b(L3,E.bigcup(),196,197)
    return room,L1,L2,L3
def layers(ls):
    """Пять слоёв сцены снизу вверх в виде картинок."""
    room,L1,L2,L3=ls
    r=Image.open(RACHEL).convert('RGBA')
    staff=Image.new('RGBA',(W,H)); staff.alpha_composite(frame(barista.sheet(),0,0),(150,132))
    front=L2.img(); front.alpha_composite(L3.img()); front.alpha_composite(frame(r,2,1),(214,214))
    return [room.img(),L1.img(),staff,front,ui().img()]
def ui():
    s=Sp(W,H); s.put(U.hud(),482,3); s.put(U.menu(),604,5)
    its=[E.jar('beans'),E.jar('milk'),E.jar('cinn'),E.syrup('A')]
    for i in range(5):
        x=202+i*35; s.put(U.slot('s' if i==0 else 'l' if i==4 else 'n'),x,322)
        if i<4: o=its[i].crop(); s.put(o,x+17-o.w//2,322+17-o.h//2); U.num(s,x+26-(4 if i==1 else 0),346,('8','12','5','3')[i],k=1)
    b=U.bubble(56,34); s.put(b,222,170); s.put(E.bigcup().crop(),228,177); s.put(E.plate(E.pastry('cro'),2).crop(),252,183)
    s.put(U.bar(),217,157); f=U.fill('A'); s.put(f.sub(0,0,38,5),222,161); s.put(U.key('E'),157,113); return s
