"""三个外星人的逐格动作。 python3 puppet.py 输出目录 第几份 共几份 [只要哪些,如 r_idle0]"""
import sys,os,math
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import clay; from clay import *
S=math.sin; PI=math.pi
def warp(p):
    sq,ln,hop,tw=p.get('sq',0),p.get('lean',0),p.get('hop',0),p.get('back',0)
    def f(v):
        k=1-sq; z=v.z*k; w=1+sq*.62; bend=max(v.z,0)
        return Vector((v.x*w+ln*bend*bend*.16,v.y*w+tw*bend*bend*.14,z+hop))
    return f
def eye(at,r,p,W,iris=None,pup=.46,lid='R',k=0):
    """眼球、瞳仁、高光、眼皮。lid 0 睁开 1 闭上；wide 放大"""
    wd=1+p.get('wide',0)*.16; r=r*wd; lx,lz=p.get('look',(0,0)); x,y,z=at
    ball('W',at,r,0,W,shine=1)
    dx,dz=lx*.42,lz*.42; L=math.sqrt(max(.1,1-dx*dx-dz*dz)); c=(x+dx*r*.9,y-L*r*(.72 if iris else .84),z+dz*r*.9)
    if iris: ball(iris,c,(r*.60,r*.34,r*.60),0,W,shine=1)
    q=pup*(1-.35*p.get('wide',0)); ball('K',(c[0]+dx*.04,c[1]-r*(.16 if iris else -.02),c[2]),(r*q*.82,r*.30,r*q*.82),0,W,shine=1)
    ball('W',(c[0]-r*.20,c[1]-r*.38,c[2]+r*.24),r*.12,0,W,shine=1)
    ang=p.get('ang',0)*(-1 if x<0 else 1)
    def shell(top,up):
        """比眼球大一圈的半个壳。up=1 上眼皮往下盖，-1 下眼皮往上托（笑眼）"""
        V=[];F=[];n=26;m=9;R=r*1.09; ph=-(PI*.5)*top
        for i in range(m+1):
            for j in range(n):
                a=2*PI*j/n; t=(PI*.5)*i/m; lx2,ly2,lz2=S(t)*math.cos(a),S(t)*S(a),math.cos(t)
                yy,zz=ly2*math.cos(ph)+lz2*S(ph),-ly2*S(ph)+lz2*math.cos(ph); zz*=up; A=ang if up>0 else 0
                xx,zz2=lx2*math.cos(A)-zz*S(A),lx2*S(A)+zz*math.cos(A); V.append((x+xx*R,y-yy*R,z+zz2*R))
        for i in range(m):
            for j in range(n): F.append((i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n))
        obj(V,F,mat(lid,finger=.5),0,warp=W)
    if p.get('lid',0)>0: shell(-.25+p['lid']*1.25,1)
    if p.get('low',0)>0: shell(-.75+p['low'],-1)
def mouth(at,w,p,W,teeth=False,lip='D'):
    """嘴：a 张开多少，c 嘴角上扬（负数是撇嘴），wav 波浪嘴"""
    a,c,wav=p.get('open',0),p.get('smile',.6),p.get('wav',0); x,y,z=at
    if a>.08 and c>=.8:
        # 咧开嘴笑：上边平、嘴角翘，底下一个大弧
        n=14; h=w*(.5+.75*a); q=w*1.12; cv=lambda u:y-(.09 if teeth else .05)+(.7 if teeth else 1.5)*(q*u)**2; U=[i/n*2-1 for i in range(n+1)]
        top=[(x+q*u,cv(u),z+.30*w*u*u+.10*w) for u in U]; bot=[(x+q*.97*u,cv(u),z+.30*w*u*u+.10*w-h*(1-abs(u)**2.4)**.62) for u in U[::-1][1:-1]]
        o=top+bot; N=len(o); V=o+[(a1,b1+.16,c1) for a1,b1,c1 in o]; F=[tuple(range(N))]+[(k,k+N,(k+1)%N+N,(k+1)%N) for k in range(N)]; obj(V,F,mat('K',finger=0),0,warp=W)
        ball('R',(x,y-(.07 if teeth else .03),z+.10*w-h*.70),(w*.50,.05,h*.20),0,W,finger=0)
        if teeth:
            for s in(-1,1): ball('W',(x+s*w*.50,y-.08,z+.10*w-h*.10),(w*.13,.04,h*.18),0,W,shine=1)
    elif a>.08:
        h=w*(.16+.62*a); ball('K',(x,y+.03,z-h*.15),(w*(1-.34*a*(c<.2)),.07,h),0,W,finger=0); ball('R',(x,y-.012,z-h*.62),(w*.56,.06,h*.42),0,W,finger=0)
        if teeth:
            for s in(-1,1): ball('W',(x+s*w*.42,y-.05,z+h*.52),(w*.13,.04,h*.34),0,W,shine=1)
    else:
        n=7; P=[(x+w*(i/(n-1)*2-1),y-.02+.05*abs(i/(n-1)*2-1),z+c*w*.42*((i/(n-1)*2-1)**2-.5)+wav*.06*(-1)**i) for i in range(n)]; tube(lip,P,.032,wob=0,warp=W)
        if teeth and c>.2:
            for s in(-1,1): ball('W',(x+s*w*.45,y-.04,z-c*w*.10-.035),(.045,.035,.07),0,W,shine=1)
def arm(c,sh,hand,W,r=.10,tip='A',bow=.2,tr=.16):
    mx=(sh[0]+hand[0])/2+(bow if sh[0]>0 else -bow)*.8; mz=(sh[2]+hand[2])/2-bow*.5; tube(c,[sh,(mx,(sh[1]+hand[1])/2-.05,mz),hand],r*1.25,r*.85,warp=W); ball(tip,hand,tr,.02,W)
# 手的几种姿势（右手边；左手镜像）：(x,y,z)
HAND=dict(rest=(.92,-.10,.62),wave=(1.02,-.12,1.62),up=(.62,-.05,2.42),hold=(.60,-.18,2.50),out=(1.12,-.30,1.05),chin=(.34,-.62,.95),stop=(.72,-.66,1.15),hug=(.34,-.66,.72),wide=(1.18,-.1,1.35),face=(.42,-.66,1.42))
def hands(p,k=1.,dz=0):
    o=[]
    for s,key in((1,'hr'),(-1,'hl')):
        v=p.get(key,'rest'); v=HAND[v] if isinstance(v,str) else v; d=p.get(key+'d',(0,0)); o.append((s*(v[0]*k+d[0]),v[1],v[2]+dz+d[1]))
    return o
def red(p):
    """红星人：高个子独眼，爱演，说话比手画脚"""
    W=warp(p); lathe('R',[(.01,0),(.66,.0),(.70,.10),(.56,.55),(.47,1.0),(.52,1.45),(.50,1.85),(.34,2.10),(.01,2.17)],warp=W,flat=.86)
    for r,z,c,t in((.655,.30,'G',.085),(.615,.44,'B',.05),(.60,.54,'G',.05)): tube(c,[(r*math.cos(a),r*.87*S(a),z) for a in[PI*2*i/14-.3 for i in range(15)]],t,wob=.01,warp=W)
    an=p.get('ant',0); tube('R',[(0,0,2.10),(-.05+an*.15,0,2.34),(.10+an*.5,-.02,2.50)],.05,.04,warp=W); ball('G',(.13+an*.55,-.03,2.55),.12,.012,W)
    hr,hl=hands(p); arm('R',(.50,-.05,1.02),hr,W,tip='A'); arm('R',(-.50,-.05,1.02),hl,W,tip='A')
    eye((0,-.34,1.50),.34,p,W,'T',lid='R'); mouth((0,-.50,1.02),.20,p,W)
    for x,z,s in((-.40,1.02,.05),(.42,1.12,.045),(-.34,1.92,.05),(.36,1.86,.04)): ball('A',(x,-.30,z),s,.005,W)
def blue(p):
    """蓝星人：矮胖三只眼，大嘴，性子急"""
    W=warp(p); lathe('B',[(.01,0),(.74,0),(.80,.12),(.88,.55),(.90,.95),(.74,1.38),(.40,1.60),(.01,1.64)],warp=W,flat=.80)
    for r,z,c,t in((.815,.22,'G',.09),(.845,.36,'R',.05),(.865,.46,'G',.045)): tube(c,[(r*math.cos(a),r*.81*S(a),z) for a in[PI*2*i/14-.3 for i in range(15)]],t,wob=.01,warp=W)
    an=p.get('ant',0)
    for s in(-1,1): tube('B',[(s*.36,0,1.5),(s*.50+an*.1,0,1.78),(s*.42+an*.3,-.02,1.98)],.055,.045,warp=W); ball('G',(s*.42+an*.33,-.03,2.04),.125,.012,W)
    hr,hl=hands(p,1.04,-.12); arm('B',(.78,-.05,.80),hr,W,tip='L',tr=.17); arm('B',(-.78,-.05,.80),hl,W,tip='L',tr=.17)
    for x,z,r in((-.45,1.12,.19),(0,1.25,.23),(.45,1.12,.19)): eye((x,-.58+.18*abs(x),z),r,p,W,lid='B')
    mouth((0,-.70,.78),.27,p,W,teeth=True,lip='K')
    for x,z,s in((-.68,.78,.05),(.69,.80,.05),(-.60,.62,.035),(.62,.64,.035)): ball('L',(x,-.42,z),s,.005,W)
def green(p):
    """绿星人：眼睛长在两根柄上，慢性子，害羞"""
    W=warp(p); lathe('N',[(.01,0),(.60,0),(.64,.10),(.55,.50),(.56,.95),(.50,1.28),(.26,1.48),(.01,1.52)],warp=W,flat=.84)
    for r,z,c,t in((.615,.26,'G',.08),(.585,.39,'T',.05),(.575,.48,'G',.045)): tube(c,[(r*math.cos(a),r*.85*S(a),z) for a in[PI*2*i/14-.3 for i in range(15)]],t,wob=.01,warp=W)
    an=p.get('ant',0); sp=p.get('stalk',0)
    for s in(-1,1):
        e=(s*(.44+.05*sp)+an*.28,-.12,1.98+sp*.18); tube('N',[(s*.24,-.02,1.34),(s*.36+an*.1,-.03,1.64),(e[0],0,e[2]-.12)],.09,.075,warp=W); ball('N',(e[0],e[1]+.07,e[2]),.285,.012,W); eye(e,.25,p,W,lid='N')
    hr,hl=hands(p,.94,-.10); arm('N',(.50,-.05,.88),hr,W,tip='N',tr=.13); arm('N',(-.50,-.05,.88),hl,W,tip='N',tr=.13)
    mouth((0,-.50,.95),.24,p,W); 
    for s in(-1,1): ball('P',(s*.36,-.40,1.02),(.075,.04,.055),0,W)
    for x,z,y in((-.1,1.40,-.28),(.12,1.33,-.34)): ball('G',(x,y,z),.045,.004,W)
A=dict(r=red,b=blue,g=green)
def clips(k):
    """每套动作一格一格的参数。12 格一秒"""
    c={}
    look=dict(r=[(0,0)]*3+[(-.7,-.3)]*2+[(.7,-.3)]*2+[(0,0)],b=[(0,0),(.6,0),(.6,0),(-.6,0),(-.6,0),(0,-.5),(0,0),(0,0)],g=[(0,0)]*5+[(0,-.6)]*3)[k]
    c['idle']=[dict(sq=.025*S(2*PI*i/8),look=look[i],lid=[0,0,0,0,0,0,.95,.35][i],ant=.12*S(2*PI*i/8),smile=.6) for i in range(8)]
    g=dict(r=[('out','wave'),('wave','out'),('up','rest'),('out','out'),('rest','up'),('wave','wave')],b=[('stop','rest'),('wide','wide'),('rest','stop'),('stop','stop'),('wide','rest'),('out','out')],g=[('chin','rest'),('chin','rest'),('out','rest'),('out','chin'),('rest','chin'),('rest','out')])[k]
    c['talk']=[dict(open=[.75,.15,.9,.35,.6,.1][i],hr=g[i][0],hl=g[i][1],lean=.14*S(2*PI*i/6),sq=[.05,-.05,.04,-.06,.05,-.02][i],ant=.35*S(2*PI*i/6+1),look=(.25*S(2*PI*i/6),0),wide=.4,hop=[0,.05,0,.06,0,.03][i]) for i in range(6)]
    c['think']=[dict(hr='chin',lean=.16+.03*S(i*PI/2),look=(.5,-.55),lid=[.25,.25,.3,.3][i],smile=.05,ant=.25*S(i*PI/2),sq=.01*i) for i in range(4)]
    c['yes']=[dict(sq=.20,wide=.9,look=(0,.2),smile=.9),dict(sq=.26,wide=1,smile=1),dict(sq=-.14,hop=.30,hr='up',hl='up',open=.9,smile=1,wide=1,ant=-.5),dict(sq=-.08,hop=.46,hr='up',hl='up',open=1,smile=1,wide=1,ant=-.7),dict(sq=-.05,hop=.22,hr='up',hl='up',open=1,smile=1,wide=.8),dict(sq=.22,hr='hold',hl='hold',open=.8,smile=1,low=.85),dict(sq=-.07,hr='hold',hl='hold',open=.7,smile=1,low=.95,wide=.4,look=(0,.6)),dict(sq=.03,hr='hold',hl='hold',open=.55,smile=1,low=.85,look=(0,.6),wide=.3)]
    c['love']=[dict(hr='hold',hl='hold',hrd=(.02*S(i*PI/2),.03*S(i*PI/2)),hld=(.02*S(i*PI/2),.03*S(i*PI/2)),sq=.05*S(i*PI/2),lean=.16*math.cos(i*PI/2),open=[.6,.45,.6,.45][i],smile=1,look=(0,.6),low=.8,ant=.3*S(i*PI/2)) for i in range(4)]
    c['no']=[dict(wide=.8,smile=0,look=(0,-.5)),dict(sq=.08,lid=.45,smile=-.5,look=(.2,-.6),hr='stop'),dict(back=.30,lean=-.25,lid=.55,ang=.25,smile=-1,wav=.5,hr='stop',hl='out',look=(.7,-.4)),dict(back=.36,lean=-.34,lid=.62,ang=.3,smile=-1,wav=.7,hr='stop',hl='stop',look=(.8,-.3),ant=.4),dict(back=.34,lean=-.30,lid=.6,ang=.3,smile=-1,wav=-.7,hr='stop',hl='stop',hrd=(.12,.05),look=(.8,-.3)),dict(back=.36,lean=-.34,lid=.62,ang=.3,smile=-1,wav=.7,hr='stop',hl='stop',look=(-.6,.5),ant=.4)]
    c['eek']=[dict(sq=-.12,hop=.18,wide=1.6,open=1,smile=0,hr='wide',hl='wide',ant=.6),dict(sq=.24,wide=1.8,open=.7,smile=0,hr='face',hl='face'),dict(sq=.20,lean=.12,wide=1.8,open=.9,smile=0,hr='face',hl='face',ant=.3),dict(sq=.22,lean=-.12,wide=1.8,open=.8,smile=0,hr='face',hl='face',ant=-.3)]
    c['win']=[dict(lean=.38*S(2*PI*i/8),hop=.16*abs(S(2*PI*i/8*1)),sq=-.1*abs(S(2*PI*i/8))+.08*(i%4==0),hr='up' if i<4 else 'wave',hl='wave' if i<4 else 'up',open=.5+.4*(i%2),low=.8,wide=.2,smile=1,ant=-.5*S(2*PI*i/8)) for i in range(8)]
    return c
W,H=400,480
if __name__=='__main__':
    out=os.path.abspath(sys.argv[1]); a,n=int(sys.argv[2]),int(sys.argv[3]); want=sys.argv[4].split(',') if len(sys.argv)>4 else None; os.makedirs(out,exist_ok=True)
    J=[(k,c,i,p) for k in A for c,l in clips(k).items() for i,p in enumerate(l)]
    if want: J=[j for j in J if f'{j[0]}_{j[1]}{j[2]}' in want]
    for q,(k,c,i,p) in enumerate(J):
        if q%n!=a: continue
        clay.SEED=i%3*1.0; reset(W,H,3.9,(0,0,1.72)); A[k](p); shot(f'{out}/{k}_{c}{i}.png')
