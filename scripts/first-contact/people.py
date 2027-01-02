"""四个地球人，各三种表情：0 平常 1 高兴 2 失望。 python3 people.py 输出目录 第几份 共几份"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import clay; from clay import *
def face(sk,m,eyes=.17,brow='K',gap=.25,z=1.55,lash=False,old=False):
    for s in(-1,1):
        if m==1:
            # 笑眯眼：一道往上拱的弯
            tube('K',[(s*gap+eyes*.95*(k/5-1),-.66+.05*abs(k/5-1),z-.05+eyes*.85*(1-(k/5-1)**2)) for k in range(11)],.045,.04,wob=0); tube(brow,[(s*(gap-.15),-.68,z+.33),(s*gap,-.70,z+.40),(s*(gap+.17),-.60,z+.32)],.035,.025,wob=0); continue
        h=(1,1.05,.8)[m]; ball('W',(s*gap,-.60,z),(eyes*.95,.10,eyes*h),0,shine=1); dz=(0,.02,-.05)[m]; ball('K',(s*gap+.01,-.69,z+dz),(eyes*.50,.06,eyes*.56),0,shine=1); ball('W',(s*gap-.03,-.745,z+.05+dz),.025,0,shine=1)
        if lash: tube('K',[(s*(gap-eyes),-.66,z+.06),(s*gap,-.70,z+eyes*1.05),(s*(gap+eyes*1.05),-.62,z+.05),(s*(gap+eyes*1.9),-.50,z+.03)],.026,.018,wob=0)
        b=(.0,.09,.02)[m]; t=(0,.02,-.13)[m]; tube(brow,[(s*(gap-.14),-.68,z+.27+b-t),(s*gap,-.70,z+.32+b),(s*(gap+.16),-.60,z+.26+b+t*.6)],.035,.025,wob=0)
    ball(sk,(0,-.72,z-.20),(.085,.10,.09),.004)
    y=z-.42
    if m==1:
        # 咧嘴笑：上边平、嘴角翘
        q,h,n=.25,.25,14; U=[k/n*2-1 for k in range(n+1)]; cv=lambda u:-.69+.14*u*u
        o=[(q*u,cv(u),y+.07+.07*u*u) for u in U]+[(q*.97*u,cv(u),y+.07+.07*u*u-h*(1-abs(u)**2.4)**.62) for u in U[::-1][1:-1]]; N=len(o)
        obj(o+[(a,b+.2,c) for a,b,c in o],[tuple(range(N))]+[(k,k+N,(k+1)%N+N,(k+1)%N) for k in range(N)],mat('K',finger=0),0); tube('W',[(q*.8*u,cv(u)-.012,y+.055+.06*u*u) for u in U],.028,wob=0); ball('R',(0,-.69,y-.11),(.11,.04,.05),0,finger=0)
    else: c=(.05,0,-.10)[m]; tube('D',[(-.17,-.60,y+c),(0,-.66,y-c*.4),(.17,-.60,y+c)],.03,wob=0)
def bust(sk,cl,tr):
    lathe(sk,[(.01,.5),(.20,.5),(.19,1.05),(.01,1.1)],wob=.01); lathe(cl,[(.01,-.2),(.95,-.2),(.92,.25),(.62,.58),(.30,.70),(.01,.72)],flat=.62)
    for r,z,c,t in((.72,.44,tr[0],.085),(.58,.57,tr[1],.07),(.44,.66,tr[0],.06)): tube(c,[(r*math.cos(a),r*.66*math.sin(a),z-.05*math.sin(a)*-1) for a in[math.pi*2*i/14 for i in range(15)]],t,wob=.01)
    ball(sk,(0,0,1.5),(.60,.62,.68),.02)
def scribe(m):
    """书记官阿努：圆脸齐耳发，耳后别一支芦苇笔，脸上蹭了墨"""
    bust('F','W',('B','G')); face('F',m)
    ball('K',(0,.10,1.78),(.68,.66,.52),.02)
    for i in range(7): x=-.48+i*.16; tube('K',[(x*.9,-.45,2.06),(x*1.02,-.60,1.93),(x*1.05,-.61,1.86)],.085,wob=.006)
    for s in(-1,1): ball('K',(s*.60,.02,1.50),(.17,.34,.34),.02); ball('F',(s*.62,-.18,1.42),(.09,.10,.13),.005)
    tube('G',[(.58,-.34,1.50),(.78,-.20,1.90),(.96,-.1,2.28)],.045,.03,wob=0); ball('K',(.36,-.52,1.26),(.07,.03,.04),.0)
def priest(m):
    """女祭司：长直发编金珠，额上一朵莲花，画长眼线"""
    bust('E','T',('G','R')); face('E',m,lash=True)
    ball('K',(0,.14,1.72),(.72,.62,.62),.02)
    for s in(-1,1):
        for j in range(4): tube('K',[(s*(.50+.07*j),-.34+.16*j,1.9),(s*(.64+.05*j),-.34+.15*j,1.35),(s*(.66+.05*j),-.32+.15*j,.74)],.105,wob=.01); ball('G',(s*(.66+.05*j),-.36+.15*j,.72),.085,.004)
    tube('G',[(.66*math.cos(a),.66*math.sin(a),1.98-.04*math.sin(a)) for a in[math.pi*(1+i/12) for i in range(13)]],.05,wob=.004)
    for a in(-50,-25,0,25,50): r=math.radians(a); tube('P' if abs(a)<30 else 'W',[(0,-.70,1.99),(.13*math.sin(r),-.74,2.0+.16*math.cos(r)),(.24*math.sin(r),-.70,2.02+.30*math.cos(r))],.06,.02,wob=0)
    ball('G',(0,-.75,2.0),.06,0)
def farmer(m):
    """老农：歪草帽，白胡子，红鼻头"""
    bust('E','O',('G','O')); face('E',m,eyes=.14,brow='W',gap=.24)
    ball('P',(0,-.74,1.35),(.12,.12,.11),.004); lathe('G',[(.01,2.02),(.98,1.98),(1.02,2.05),(.60,2.10),(.52,2.42),(.34,2.56),(.01,2.58)],wob=.05,warp=lambda v:Vector((v.x+.10*(v.z-2),v.y,v.z+.13*v.x)))
    tube('R',[(.57*math.cos(a)+.02,.57*math.sin(a),2.17+.075*math.cos(a)) for a in[math.pi*2*i/14 for i in range(15)]],.05,wob=.004)
    for i,(x,z,r) in enumerate([(-.42,1.10,.17),(-.24,.96,.19),(0,.90,.20),(.24,.96,.19),(.42,1.10,.17),(-.10,.74,.15),(.10,.74,.15),(0,.60,.11)]): ball('W',(x,-.50,z),(r,.13,r),.01)
    for s in(-1,1): ball('W',(s*.13,-.72,1.235),(.15,.07,.055),.004,rot=s*.35)
def kid(m):
    """小男孩：光头留一撮侧辫，大耳朵，缺颗牙，戴一只耳环"""
    bust('F','R',('T','W')); face('F',m,eyes=.20,gap=.26,z=1.50)
    for s in(-1,1): ball('F',(s*.63,-.02,1.46),(.14,.09,.19),.006); ball('P',(s*.655,-.10,1.46),(.07,.03,.11),0)
    ball('K',(.30,.05,2.02),(.34,.40,.20),.015); tube('K',[(.46,-.05,2.02),(.80,-.15,1.84),(.84,-.18,1.40),(.74,-.2,1.06)],.13,.08,wob=.01); ball('G',(.80,-.19,1.30),(.13,.13,.06),.0); tube('G',[(-.66,-.08,1.26),(-.72,-.12,1.18),(-.66,-.14,1.10),(-.60,-.12,1.18),(-.655,-.08,1.26)],.025,wob=0)
    for x,z in((-.40,1.30),(-.32,1.24),(.34,1.25),(.42,1.31)): ball('D',(x,-.53,z),.022,0)
    if m==1: ball('K',(.05,-.73,1.14),(.035,.02,.04),0,finger=0)
P=[scribe,priest,farmer,kid]
if __name__=='__main__':
    out=os.path.abspath(sys.argv[1]); a,n=int(sys.argv[2]),int(sys.argv[3]); os.makedirs(out,exist_ok=True); want=sys.argv[4].split(',') if len(sys.argv)>4 else None
    for q,(i,m) in enumerate([(i,m) for i in range(4) for m in range(3)]):
        if q%n!=a or want and f'{i}{m}' not in want: continue
        clay.SEED=m; reset(260,300,2.9,(0,0,1.32),samples=20); P[i](m); shot(f'{out}/h{i}{m}.png')
