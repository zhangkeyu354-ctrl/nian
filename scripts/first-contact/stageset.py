"""小舞台：后景天空、中景金字塔、前景沙地，各分白天、黄昏、夜里。 python3 stageset.py 输出目录 第几份 共几份 [back_day,...]"""
import sys,os,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import clay; from clay import *
W,H=1200,900
SKY=dict(day=['#bfe6ee','#a6dbea','#8ccfe6','#74c1e0','#5fb2da','#4ea3d2','#4296ca','#3a8ac2'],dusk=['#ffd07a','#ffb25a','#fb8f4e','#f0704f','#d4566a','#a34a80','#74448a','#4d3c86'],night=['#3a4fa8','#31439a','#29388a','#222e79','#1c2668','#171f59','#13194c','#101541'])
def back(t):
    r=random.Random(3)
    # 一条条搓好压平的泥条，叠成天
    for i,c in enumerate([SKY[t][0]]+SKY[t]+[SKY[t][-1]]*2):
        z=.4+i*.86; tube(c,[(x,2+.0*i,z+.13*math.sin(x*.55+i*1.3)+r.uniform(-.05,.05)) for x in[-9+1.5*k for k in range(13)]],.56,wob=.05,finger=.8)
    # 云的位置三个时候都一样，只换颜色，天色就是一点点染过去的；太阳、月亮单独出图，在网页上升落
    cl=dict(day='#fdf5e6',dusk='#f6a58c',night='#5a63ad')[t]
    for x,z,s in((-4.3,5.6,1.),(-.4,6.7,.75),(1.6,5.0,.6)):
        for dx,dz,q in((-.72,0,.36),(-.25,.20,.50),(.30,.12,.44),(.75,-.02,.32),(0,-.10,.42)): ball(cl,(x+dx*s,.9,z+dz*s),(q*s*1.2,.3,q*s*.82),.04)
    if t=='night':
        for k in range(34):
            x,z=r.uniform(-5.9,5.9),r.uniform(3.0,8.1)
            if min(abs(x-a)/1.1+abs(z-b)/.6 for a,b in((-4.3,5.6),(-.4,6.7),(1.6,5.0),(4.1,6.3)))<1.3: continue
            s=r.uniform(.035,.085); ball('#ffe9a0',(x,1.0,z),(s,s,s),.004,emit=1.6,seg=12)
def sun():
    ball('#ffd24a',(0,0,0),(.62,.3,.62),.03)
    for k in range(12): a=k*math.pi/6; tube('#ffbf3a',[(.82*math.cos(a),0,.82*math.sin(a)),(1.12*math.cos(a),0,1.12*math.sin(a))],.075,.05)
def moon():
    """弯月：一条两头细的泥捏的"""
    n=26; V=[];F=[]; m=10
    for i in range(n+1):
        a=-1.95+3.9*i/n; w=.02+.30*math.cos(a/1.95*math.pi/2)**.8; c=(-.78*math.cos(a)*1.0+.30,.78*math.sin(a))
        for j in range(m): b=2*math.pi*j/m; V.append((c[0]-math.cos(a)*w*math.cos(b)*-1,w*.8*math.sin(b),c[1]+math.sin(a)*w*math.cos(b)*-1))
    for i in range(n):
        for j in range(m): F.append((i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j))
    obj(V,F,mat('#f7ecc4',emit=.5),.02)
def pyramid(x,y,z,s,cs,n=7):
    for i in range(n):
        q=s*(1-i/n*.94); h=s*.92/n; V=[];F=[]; m=6
        # 圆角方块，一层一层摞
        o=[]; 
        for k in range(28): a=2*math.pi*k/28+math.pi/4; e=.34; c,d=math.cos(a),math.sin(a); o.append((q*math.copysign(abs(c)**e,c),q*math.copysign(abs(d)**e,d)))
        lv=[(0,.94),(.18,1),(.82,1),(1,.93)]
        for zz,k in lv:
            for a,b in o: ca,sa=math.cos(.62),math.sin(.62); a2,b2=a*k*ca-b*k*sa,a*k*sa+b*k*ca; V.append((x+a2*.78,y+b2*.78,z+(i+zz)*h))
        N=28
        for l in range(3):
            for k in range(N): F.append((l*N+k,l*N+(k+1)%N,(l+1)*N+(k+1)%N,(l+1)*N+k))
        F.append(tuple(3*N+k for k in range(N))); obj(V,F,mat('#ffcf4d' if i==n-1 else cs[i%len(cs)]),.05*s/2,1.4)
def palm(x,y,z,s=1.):
    tube('O',[(x,y,z),(x+.06*s,y,z+.8*s),(x+.22*s,y,z+1.6*s)],.13*s,.09*s)
    for i in range(5): tube('D',[(x-.11*s+.02*i,y-.10*s,z+(.25+.27*i)*s),(x+.15*s+.03*i,y-.11*s,z+(.28+.27*i)*s)],.022*s)
    for a in(200,160,120,60,20,-20): q=math.radians(a); tube('N',[(x+.22*s,y-.02,z+1.62*s),(x+.22*s+.45*s*math.cos(q),y-.1,z+1.66*s+.38*s*math.sin(q)+.10*s),(x+.22*s+.85*s*math.cos(q),y-.15,z+1.50*s+.40*s*math.sin(q)-.12*s)],.12*s,.04*s)
    for dx in(-.1,.1): ball('D',(x+.22*s+dx*s,y-.16*s,z+1.52*s),.10*s,.01)
def mid(t):
    for x,z,a,b,c in((-4.4,.55,3.4,.95,'#e8a24a'),(2.2,.35,4.6,1.10,'#eeb057'),(6.0,.5,2.6,1.2,'#e29a45')): ball(c,(x,1.6,z),(a,1.,b),.08,seg=44,freq=.8)
    pyramid(-3.55,0,1.15,1.62,('#efb04f','#e6a142')); pyramid(3.35,0,1.05,2.1,('#f0b454','#e7a445'),8); pyramid(-5.35,.8,1.2,.95,('#e2a04a','#d99440'),5)
    palm(-1.75,-1.2,1.0,.95); palm(5.35,-1.6,.85,1.05)
    for x,z,a,b,c in((-2.8,.25,3.8,.95,'#f3b95c'),(3.4,.15,4.4,.95,'#f0b052')): ball(c,(x,-2.2,z),(a,.9,b),.07,seg=44,freq=.8)
def front(t):
    for x,z,a,b,c in((-3.6,-.35,4.2,.92,'#f8c76c'),(3.9,-.42,4.4,.98,'#f6c063'),(0,-.55,5.0,.86,'#fbd07a')): ball(c,(x,-1+abs(x)*.05,z),(a,1.1,b),.05,seg=48,freq=.9)
    r=random.Random(5)
    for i in range(7): x=-5.7+i*.20; h=r.uniform(.9,1.9); tube('N' if i%2 else '#3f8f4a',[(x,-2,.1),(x+.05,-2,h*.6),(x+r.uniform(-.25,.25),-2,h+.1)],.055,.035); ball('O',(x+r.uniform(-.1,.1),-2.1,h+.15),(.075,.075,.20),.004)
    for x,z,s,c in((4.9,.36,.22,'#c98f52'),(5.25,.34,.15,'#b97f46'),(4.55,.33,.12,'#d9a262')): ball(c,(x,-2,z),(s*1.2,s,s),.05)
    for i in range(3): x=5.55+i*.18; tube('#3f8f4a',[(x,-2,.1),(x,-2,.6),(x+.05*i,-2,.95+.2*i)],.05,.03); ball('P',(x+.05*i,-2.1,1.0+.2*i),(.13,.1,.15),.01)
def ufo(f):
    lathe('L',[(.01,.25),(1.12,.25),(1.16,.5),(.95,.95),(.5,1.25),(.01,1.32)],flat=.8,wob=.03)
    lathe('B',[(.01,-.36),(.9,-.34),(2.0,-.05),(2.55,.13),(2.62,.22),(2.3,.34),(1.2,.50),(.01,.52)],flat=.62,wob=.05,seg=56)
    tube('G',[(2.55*math.cos(a),2.55*.62*math.sin(a),.20) for a in[math.pi*2*i/28 for i in range(29)]],.10,wob=.02); tube('G',[(1.2*math.cos(a),1.2*.68*math.sin(a),.47) for a in[math.pi*2*i/20 for i in range(21)]],.08,wob=.02)
    for i in range(9): a=math.pi*(1+(i+.5)/9); on=(i+f)%2==0; ball(('R','T','W')[i%3],(2.12*math.cos(a),2.12*.66*math.sin(a)-.05,.04),.155,.01,emit=.9 if on else 0)
    lathe('A',[(.01,-.62),(.55,-.6),(.72,-.45),(.80,-.28),(.01,-.2)],flat=.7,wob=.02); ball('#fff3b0',(0,-.1,-.62),(.42,.3,.10),0,emit=1.5)
def lid():
    """盖住礼物的泥罩子"""
    lathe('T',[(.01,0),(1.02,0),(1.08,.10),(1.0,.18),(.98,.55),(.78,1.05),(.38,1.34),(.01,1.38)],flat=.8,wob=.035)
    tube('G',[(1.05*math.cos(a),1.05*.82*math.sin(a),.12) for a in[math.pi*2*i/20 for i in range(21)]],.075,wob=.015); ball('G',(0,-.05,1.50),.19,.02); ball('R',(0,-.72,.72),(.17,.10,.17),.01)
    for s in(-1,1): ball('W',(s*.48,-.66,.60),(.11,.08,.11),.01)
if __name__=='__main__':
    out=os.path.abspath(sys.argv[1]); a,n=int(sys.argv[2]),int(sys.argv[3]); os.makedirs(out,exist_ok=True); want=sys.argv[4].split(',') if len(sys.argv)>4 else None
    J=[(l,t) for t in('day','dusk','night') for l in('back','mid','front')]+[('ufo','0'),('ufo','1'),('lid','0'),('sun','0'),('moon','0')]
    for q,(l,t) in enumerate([j for j in J if not want or '_'.join(j) in want]):
        if q%n!=a: continue
        if l=='ufo': reset(700,360,2.9,(0,0,.30),samples=20,elev=10); ufo(int(t))
        elif l=='sun': reset(320,320,2.7,(0,0,0),samples=20,elev=4); sun()
        elif l=='moon': reset(320,320,2.5,(0,0,0),samples=20,elev=4); moon()
        elif l=='lid': reset(300,260,1.95,(0,0,.80),samples=20,elev=10); lid()
        else: reset(W,H,9,(0,0,4.05),samples=20,tod=t,elev=6); dict(back=back,mid=mid,front=front)[l](t)
        shot(f'{out}/{l}_{t}.png')
