import sys; sys.argv=[sys.argv[0]]+sys.argv[1:]; A_=sys.argv[1:]
exec(open('m2.py').read().split("\nn=sys.argv")[0]); import textwrap
ns=dict(globals());TAU=2*np.pi
def R_(s): return np.random.default_rng(s)
# ---------- 宋弦：细线
def draw(img,L,w=4):
    for pts,c in L:
        q=np.round(np.asarray(pts)*16).astype(np.int32).reshape(-1,1,2);m=np.zeros((H,W),np.float32);cv2.polylines(m,[q+np.int32([[[32,56]]])],False,1.,w-1,cv2.LINE_AA,4);m=cv2.GaussianBlur(m,(0,0),1.6);img*=(1-.30*m)[...,None]
        cv2.polylines(img,[q],False,np.asarray(c).tolist(),w,cv2.LINE_AA,4);cv2.polylines(img,[q-np.int32([[[8,14]]])],False,np.clip(np.asarray(c)*1.12+.1,0,1).tolist(),1,cv2.LINE_AA,4)
    cv=Cv((0,0,0));cv.c=img;return cv.light(.5,.0,weave=1.)
def line3(k):
    r=R_(1100+k);bg={4:'#f3e6cf',5:'#1b2440',6:'#d9402c',7:'#efe9dd',8:'#2a1830',9:'#f2c33c',10:'#e9dccb',11:'#12302e'}[k];img=linen(r,bg).astype(np.float32);L=[];c=lambda u,s:ramp(np.array(u),s)
    if k==4:   # 涟漪
        for i in range(84):
            x=np.linspace(.07*W,.93*W,300);y=np.full(300,(.07+.86*i/83)*H);o=0
            for cx,cy,s in((.34,.36,1),(.70,.66,-1)):
                d=np.hypot(x-cx*W,y-cy*H);o=o+s*26*np.sin(d/21)*np.exp(-(d/250)**2)
            L.append((np.stack([x,y+o],1),c(i/83,[(0,'#1f3fae'),(.45,'#1f3fae'),(.55,'#e0402a'),(1,'#e0402a')])))
    if k==5:   # 回声
        for i in range(58):
            t=np.linspace(0,TAU,400);s=22+i*6.1;a=i*.024;n=3.2;u=np.sign(np.cos(t))*np.abs(np.cos(t))**(2/n)*s;v=np.sign(np.sin(t))*np.abs(np.sin(t))**(2/n)*s*1.22;L.append((np.stack([W*.5+u*np.cos(a)-v*np.sin(a),H*.5+u*np.sin(a)+v*np.cos(a)],1),c(i/57,[(0,'#ffe9b0'),(.35,'#f2a03c'),(.65,'#e2553a'),(1,'#7fb7c9')])))
    if k==6:   # 绕石
        for i in range(74):
            y=np.linspace(.05*H,.95*H,340);x0=(.08+.84*i/73)*W;x=np.full(340,x0)
            for cx,cy,R in((.40,.33,150),(.62,.68,118)):
                dx,dy=x-cx*W,y-cy*H;s=np.where(x0>=cx*W,1,-1);x=cx*W+s*np.sqrt(dx*dx+R*R*np.exp(-(dy/(R*1.15))**2)*np.exp(-np.abs(dx)/(R*2.6)))
            L.append((np.stack([x,y],1),c(.5+.5*np.sin(i*.17),[(0,'#fff3df'),(1,'#f6c9a0')])))
    if k==7:   # 绸带
        for i in range(90):
            u=i/89;t=np.linspace(0,1,320);a=t*np.pi*2.6;wd=92*np.cos(a*1.0+.4)*(u-.5)*2;cx=W*(.5+.30*np.sin(t*np.pi*2.15+.5));cy=H*(.05+.9*t);L.append((np.stack([cx+wd,cy+np.sin(a)*58*(u-.5)*2],1),c(u,[(0,'#0f4a5a'),(.5,'#e0402a'),(1,'#f0b23a')])))
    if k==8:   # 罗盘
        for i in range(44):
            t=np.linspace(0,TAU,720);R=(90+i*7.0)*(1+.24*np.cos(8*t+i*.035));L.append((np.stack([W*.5+np.cos(t+i*.012)*R,H*.5+np.sin(t+i*.012)*R],1),c(i/43,[(0,'#f7e3c0'),(.4,'#f29a8a'),(.75,'#c24a7a'),(1,'#7a4a9a')])))
    if k==9:   # 双蝶
        for i in range(64):
            t=np.linspace(0,TAU,500);s=.25+.75*i/63;L.append((np.stack([W*.5+np.sin(t+.02*i)*385*s,H*.5+np.sin(2*t+i*.030)*470*s],1),c(i/63,[(0,'#7a1634'),(.5,'#c2331f'),(1,'#1c1420')])))
    if k==10:  # 海螺
        for i in range(120):
            a=i/120*TAU;t=np.linspace(0,1,160);R=34+t**1.25*400;th=a+2.3*t**.8;L.append((np.stack([W*.5+np.cos(th)*R*.98,H*.47+np.sin(th)*R*1.10],1),c(.5+.5*np.cos(a),[(0,'#0f5a5a'),(.5,'#1f3f8a'),(1,'#6a2f6a')])))
    if k==11:  # 低语
        for i in range(40):
            x=np.linspace(.09*W,.91*W,420);e=np.exp(-((x/W-.5)/.155)**2);n=sum(r.uniform(.35,1)*np.sin(x/W*TAU*f+r.uniform(0,TAU)) for f in(2.5,4,6.5,10));y=(.20+.70*i/39)*H-e*(np.abs(n)*46+10);p=np.stack([x,y],1);m=np.zeros((H,W),np.float32)
            cv2.fillPoly(m,[np.round(np.vstack([p,[[x[-1],H+50],[x[0],H+50]]])*16).astype(np.int32)],1.,cv2.LINE_AA,4);img[:]=mix(img,hexc(bg),m);q=np.round(p*16).astype(np.int32).reshape(-1,1,2);cv2.polylines(img,[q],False,c(i/39,[(0,'#f6efe0'),(.5,'#8fd0b4'),(1,'#f0b23a')]).tolist(),5,cv2.LINE_AA,4)
        img*=(linen(r,'#ffffff')).astype(np.float32);return draw(img,[])
    return draw(img,L)
# ---------- 苏满：渐变色面
def orb3(k):
    r=R_(1200+k);N=lambda s=300:noise(r,s);gr=lambda t,s:ramp(t+.04*N(),s)*(1+.04*r.normal(size=(H,W)))[...,None];circ=lambda cx,cy,R:R-np.hypot((X-cx)*W,(Y-cy)*H);ed=lambda f,w=1.4:sm(-w,w,f)
    def box(cx,cy,w,h,q=6): dx=np.abs((X-cx)*W)-w/2+q;dy=np.abs((Y-cy)*H)-h/2+q;return q-np.hypot(np.maximum(dx,0),np.maximum(dy,0))-np.minimum(np.maximum(dx,dy),0)
    if k==4:   # 三粒
        C=linen(r,'#efe4d6')
        for cy,R,s in((.22,170,[(0,'#fbe3a8'),(1,'#ee8a4a')]),(.49,200,[(0,'#f7b3a2'),(1,'#c92f5a')]),(.785,185,[(0,'#b98ad0'),(1,'#2d2f7a')])): f=circ(.5,cy,R);C=mix(C,gr(.5+(Y-cy)*H/(2*R),s),ed(f)*.94)
    if k==5:   # 潮汐
        C=linen(r,'#0f2f46');C=mix(C,gr(Y*2,[(0,'#123a55'),(1,'#f2b48a')]),ed((.5-Y)*H,1));f=circ(.5,.5,300);C=mix(C,gr((.5-Y)*H/300,[(0,'#e2452f'),(1,'#fbe0a0')]),ed(np.minimum(f,(.5-Y)*H)))
        w=np.sin((Y-.5)*H/10.)*(6+(Y-.5)*60);C=mix(C,gr((Y-.5)*2,[(0,'#0d3a4f'),(1,'#06141f')]),ed((Y-.5)*H,1));f2=300-np.hypot((X-.5)*W+w*2.2,(Y-.5)*H);C=mix(C,gr((Y-.5)*H/300,[(0,'#f08a4a'),(1,'#5a2450')]),ed(np.minimum(f2,(Y-.5)*H))*(.45+.55*(np.sin((Y-.5)*H/10.)>-.3)))
    if k==6:   # 斜日
        C=linen(r,'#f4cf5a');u=(X-.5)*W*.8+(Y-.5)*H*.6;f=circ(.5,.48,350);C=mix(C,gr(.5+u/700,[(0,'#fff1cf'),(1,'#f0743a')]),ed(f));C=mix(C,gr(.5-u/500,[(0,'#b81f3a'),(1,'#3a1746')]),ed(np.minimum(f,u+30)))
    if k==7:   # 晨昏线
        C=mix(gr(Y,[(0,'#f7d7c4'),(1,'#f3a68a')]),gr(Y,[(0,'#1a2a5a'),(1,'#0c1430')]),ed((X-.5)*W));f=circ(.5,.42,250);C=mix(C,mix(gr(Y*1.3,[(0,'#1f3a7a'),(1,'#101a3a')]),gr(Y*1.3,[(0,'#fff0d4'),(1,'#f0894a')]),ed((X-.5)*W)),ed(f))
    if k==8:   # 井
        C=gr(Y,[(0,'#f26a4a'),(1,'#d8345a')])
        for i,(w,h,s) in enumerate([(760,980,[(0,'#f0566a'),(1,'#b02a7a')]),(600,790,[(0,'#c43a8a'),(1,'#6a2f9a')]),(440,600,[(0,'#7a45b8'),(1,'#2f3fae')]),(280,410,[(0,'#4a7ae0'),(1,'#8ad4e8')])]): f=box(.5,.5,w,h,30);C=mix(C,gr(Y,s),sm(-26,26,f))
    if k==9:   # 露
        C=linen(r,'#16382f')
        for j in range(6):
            for i in range(5):
                cx,cy=.14+.18*i,.10+.16*j;R=66*(.55+.45*np.sin(i*1.3+j*.9)**2);f=circ(cx,cy,R);p=(i+j)%3;C=mix(C,gr(.5+((X-cx)*W*.5+(Y-cy)*H*.85)/(2*R),[[(0,'#f9f0d2'),(1,'#e8a53a')],[(0,'#cfeedd'),(1,'#2f9a7a')],[(0,'#ffd8cc'),(1,'#e2553a')]][p]),ed(f))
    if k==10:  # 远山
        C=gr(Y*1.3,[(0,'#f9e6cf'),(.5,'#f4b39a'),(1,'#e06a6a')]);C=mix(C,gr(Y*2,[(0,'#fff6df'),(1,'#f7c77a')]),ed(circ(.66,.24,95)))
        for i,(y0,c1,c2) in enumerate([(.40,'#d98aa0','#f2c0b0'),(.52,'#a8648f','#d99aa6'),(.64,'#6a4a86','#a87aa0'),(.77,'#33356a','#6a5a90'),(.89,'#141a3a','#39406e')]): r2=R_(50+i);h=y0+sum(.05/f*np.sin(X*TAU*f*.8+r2.uniform(0,6)) for f in(1,2,3.3));C=mix(C,gr((Y-h)*3.6,[(0,c1),(1,c2)]),ed((Y-h)*H))
    if k==11:  # 月相
        C=linen(r,'#201b3d')
        for i in range(5):
            cy=.12+.19*i;f=circ(.5,cy,98);off=(i-2)*.088;g=circ(.5+off,cy,98);s=[(0,'#fff4d8'),(1,'#f2b27a')];C=mix(C,ramp(np.full((H,W),.5),[(0,'#33305f'),(1,'#33305f')]),ed(f));C=mix(C,gr(.5+(Y-cy)*H/196,s),ed(f if i==2 else np.minimum(f,-g)))
    if k==12:  # 灯
        C=linen(r,'#2b1420');f=box(.5,.45,420,700,210);C=mix(C,gr(1-np.exp(-np.clip(-f,0,None)/120),[(0,'#a8324a'),(1,'#2b1420')]),.9);C=mix(C,gr(Y,[(0,'#fdf3cf'),(.35,'#f9c45a'),(.7,'#ef6a3a'),(1,'#c22a4a')]),sm(-5,5,f));C=mix(C,hexc('#f9c45a'),ed(box(.5,.90,420,12),1))
    cv=Cv((0,0,0));cv.c=C;cv.z=.05*noise(r,4,oct=2);return cv.light(.35,.0,weave=1.6)
# ---------- 季裁云：剪纸
def cut3(k):
    r=R_(1300+k);g=dict(globals(),r=r);exec(textwrap.dedent(LAY),g);lay,circ=g['lay'],g['circ'];PL=dict(R='#e8472e',Y='#f5b52a',P='#f6a9b4',G='#1f6f6a',B='#1f3fae',K='#123026',W='#f6efe0',S='#8cc4d8',O='#ef7f3a');base=lambda c:np.ones((H,W,3))*hexc(PL.get(c,c))
    def poly(pts,rd=2.): p=(np.array(pts)*[W,H]).astype(np.int32);m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[p],255);return cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5)+rd
    def ell(cx,cy,a,b,t=0): u=(xx-cx*W)*np.cos(t)+(yy-cy*H)*np.sin(t);v=-(xx-cx*W)*np.sin(t)+(yy-cy*H)*np.cos(t);q=np.sqrt((u/a)**2+(v/b)**2)+1e-6;return (1-q)*min(a,b)*.95
    def algae(cx,cy,h,n,a,w=30):
        m=np.zeros((H,W),np.uint8);ax,ay=np.sin(a),-np.cos(a);P=lambda t,o=0:(cx*W+ax*h*t-ay*o,cy*H+ay*h*t+ax*o)
        t=np.linspace(0,1,40);p=np.array([P(x,np.sin(x*4)*14) for x in t]);cv2.polylines(m,[p.astype(np.int32)],False,255,w,cv2.LINE_AA)
        for i in range(n):
            f=(i+.6)/n;L=h*.30*np.sin(np.pi*(.18+.72*f))
            for s in(-1,1): q=np.array([P(f+.16*x**1.5,s*(L*x)) for x in np.linspace(0,1,14)]);[cv2.circle(m,tuple(np.int32(z)),int(w*(.50+.28*np.sin(np.pi*i_/13))),255,-1,cv2.LINE_AA) for i_,z in enumerate(q)]
        m=cv2.GaussianBlur(m,(0,0),5);m=(m>127).astype(np.uint8)*255;return cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5)
    L=16
    if k==4:   # 海藻
        C=base('W');C=lay(C,poly([(0,0),(.52,0),(.52,.5),(0,.5)]),PL['B'],L);C=lay(C,poly([(.52,.5),(1,.5),(1,1),(.52,1)]),PL['R'],L);C=lay(C,poly([(.52,0),(1,0),(1,.5),(.52,.5)]),PL['Y'],L);C=lay(C,algae(.27,.47,480,5,.05),PL['W'],L);C=lay(C,algae(.76,.97,480,5,-.06),PL['W'],L);C=lay(C,algae(.76,.47,470,5,.03),PL['G'],L);C=lay(C,algae(.27,.97,490,5,0),PL['K'],L)
    if k==5:   # 窗
        C=base('K');C=lay(C,poly([(.10,.08),(.90,.08),(.90,.92),(.10,.92)]),PL['S'],22);C=lay(C,circ(.64,.27,105),PL['Y'],18);C=lay(C,ell(.34,.92,330,300),PL['G'],18);C=lay(C,ell(.82,1.0,300,290),PL['O'],18)
        for x in(.10,.485,.87): C=lay(C,poly([(x,.06),(x+.035,.06),(x+.035,.94),(x,.94)]),PL['W'],20)
        for y in(.06,.475,.90): C=lay(C,poly([(.08,y),(.93,y),(.93,y+.03),(.08,y+.03)]),PL['W'],20)
    if k==6:   # 群鱼
        C=base('B')
        for j in range(6):
            for i in range(4):
                cx=.105+.25*i+(.065 if j%2 else 0)-.01;cy=.11+.158*j;s=1 if j%2 else -1;c=['R','W','Y','P'][(i*2+j)%4];C=lay(C,np.maximum(ell(cx,cy,82,40),poly([(cx-s*.055,cy),(cx-s*.125,cy-.034),(cx-s*.125,cy+.034)])),PL[c],12);C=lay(C,circ(cx+s*.045,cy-.006,8),PL['K'],3)
    if k==7:   # 静物
        C=base('#f3c9bb');C=lay(C,(Y-.66)*H,PL['G'],22);C=lay(C,poly([(.34,.44),(.66,.44),(.62,.53),(.70,.72),(.64,.86),(.36,.86),(.30,.72),(.38,.53)],8),PL['B'],22)
        for a,c in((-.55,'R'),(0,'Y'),(.55,'W')): cx,cy=.5+.30*np.sin(a),.27+.10*abs(a);C=lay(C,poly([(.49,.46),(.51,.46),(cx+.008,cy),(cx-.008,cy)],3),PL['K'],8);[globals().__setitem__('_c',None)];C=lay(C,np.max([circ(cx+.062*np.cos(q),cy+.05*np.sin(q),46) for q in np.linspace(0,TAU,6)[:-1]],0),PL[c],16);C=lay(C,circ(cx,cy,30),PL['O' if c!='Y' else 'R'],8)
        C=lay(C,circ(.80,.83,72),PL['O'],18);C=lay(C,circ(.19,.86,60),PL['Y'],18)
    if k==8:   # 台阶
        C=base('#f7d68a');C=lay(C,circ(.74,.20,120),PL['R'],20);cs=['B','S','W','P','O','R','K']
        for i in range(7): x=.02+.14*i;y=.80-.105*i+.08;C=lay(C,poly([(x,y),(1.1,y),(1.1,1.1),(x,1.1)]),PL[cs[i]],22)
    if k==9:   # 三山
        C=base('P');C=lay(C,circ(.5,.27,150),PL['W'],20);C=lay(C,poly([(-.1,.80),(.24,.34),(.62,.80)],4),PL['B'],22);C=lay(C,poly([(.38,.84),(.74,.26),(1.12,.84)],4),PL['G'],22);C=lay(C,poly([(.13,.90),(.49,.48),(.86,.90)],4),PL['R'],22);C=lay(C,poly([(.40,.585),(.49,.48),(.583,.585),(.53,.565),(.49,.60),(.45,.565)],2),PL['W'],8);w=.80+.022*np.sin(X*TAU*2.2);C=lay(C,(Y-w)*H,PL['K'],22);w=.90+.018*np.sin(X*TAU*2.6+2);C=lay(C,(Y-w)*H,PL['Y'],18)
    if k==10:  # 半圆
        C=base('W');cs=['R','B','Y','G','P','K','O','S']
        for j in range(5):
            for i in range(4):
                x0,y0=i/4,j/5;cx,cy=x0+.125,y0+.1;q=(i*3+j*5)%8;a=(i+j*2)%4*np.pi/2;C=lay(C,poly([(x0,y0),(x0+.25,y0),(x0+.25,y0+.2),(x0,y0+.2)],0),PL[cs[(q+3)%8]],4);f=np.minimum(106-np.hypot((X-cx)*W,(Y-cy)*H),((X-cx)*W*np.cos(a)+(Y-cy)*H*np.sin(a)));C=lay(C,f,PL[cs[q]],14)
    if k==11:  # 蜗牛
        C=base('S');cs=['W','G','O','R','B','Y','P','K','O','G'];a=-1.2
        for i in range(10): R=330*.84**i;cx,cy=.53+.235*(.80**i)*np.cos(a),.50+.205*(.80**i)*np.sin(a);C=lay(C,circ(cx,cy,R*.92),PL[cs[i]],20);a+=.95
    if k==12:  # 帆
        C=base('Y');C=lay(C,circ(.24,.20,90),PL['R'],18)
        for cx,cy,s,c1,c2 in((.66,.52,1.0,'W','R'),(.30,.66,.72,'B','W')): C=lay(C,poly([(cx+.02,cy-.36*s),(cx+.02,cy),(cx+.27*s,cy)],3),PL[c1],18);C=lay(C,poly([(cx-.012,cy-.30*s),(cx-.012,cy),(cx-.19*s,cy)],3),PL[c2],18);C=lay(C,poly([(cx-.22*s,cy+.018),(cx+.28*s,cy+.018),(cx+.20*s,cy+.085*s),(cx-.14*s,cy+.085*s)],3),PL['K'],16)
        for i,c in enumerate(['S','G','B']): w=.72+.10*i+.02*np.sin(X*TAU*(2+i*.4)+i*2);C=lay(C,(Y-w)*H,PL[c],20)
    if k==13:  # 舞者
        C=base('R');C=lay(C,ell(.5,.52,370,500),PL['P'],24)
        def limb(ps,w): m=np.zeros((H,W),np.uint8);p=(np.array(ps)*[W,H]);t=np.linspace(0,len(p)-1,60);f=lambda d:np.interp(t,range(len(p)),p[:,d]);q=np.stack([gaussian_filter(f(0),4,mode='nearest'),gaussian_filter(f(1),4,mode='nearest')],1);[cv2.circle(m,tuple(np.int32(z)),int(np.interp(i/59,np.linspace(0,1,len(w)),w)),255,-1) for i,z in enumerate(q)];return cv2.distanceTransform(m,cv2.DIST_L2,5)-cv2.distanceTransform(255-m,cv2.DIST_L2,5)
        for ox,c,f in((-.15,'B',1),(.17,'K',-1)):
            b=np.max([circ(.5+ox+.02*f,.24,52),limb([(.5+ox,.30),(.5+ox-.03*f,.44),(.5+ox+.02*f,.58)],[44,40,62]),limb([(.5+ox,.33),(.5+ox+.13*f,.26),(.5+ox+.19*f,.13)],[30,24,15]),limb([(.5+ox,.33),(.5+ox-.14*f,.36),(.5+ox-.20*f,.25)],[30,24,15]),limb([(.5+ox,.58),(.5+ox+.09*f,.72),(.5+ox-.02*f,.86)],[56,38,20]),limb([(.5+ox,.58),(.5+ox-.11*f,.68),(.5+ox-.21*f,.77)],[56,36,18])],0);C=lay(C,b,PL[c],20)
        C=lay(C,circ(.13,.12,44),PL['Y'],14);C=lay(C,circ(.88,.90,56),PL['Y'],14)
    cv=Cv((0,0,0));cv.c=C;return cv.light(.4,.0,weave=0)
# ---------- 孟漾：流彩
def flow3(k):
    pal={4:['#1a0f14','#d8301f','#f58a2a','#fbe3b0','#1a0f14','#7a1a1a','#f5c23a'],5:['#0a3f5a','#1fa39a','#e9d9a0','#3a1f6a','#0a3f5a','#7ad0b8','#c9902a'],6:['#eef6ec','#9fd8c0','#2f8a78','#eef6ec','#f6d8c8','#5ab09a','#0f4a46'],7:['#f9e3d8','#f2a0a0','#c86aa0','#f9e3d8','#f7c86a','#8a5ab0','#f4b8a0'],8:['#0e0e10','#f5f2ec','#3a3a3e','#0e0e10','#9a958c','#f5f2ec','#c0392b'],9:['#fff0e4','#ff6f5a','#ffb59a','#0f6f78','#fff0e4','#f2a23a','#d83a4a'],10:['#0a1230','#3ae0a0','#1a5a8a','#0a1230','#b070e0','#e8f8e0','#12305a'],11:['#3a1a08','#e08a1a','#fbd88a','#8a3a0a','#fff3d8','#c05a10','#3a1a08'],12:['#0f2a14','#4a9a3a','#c8d85a','#0f2a14','#f0e8c0','#e04a6a','#1f6a3a'],13:['#120c28','#3a2a7a','#f0e6ff','#120c28','#e06ac0','#2a6ad0','#f6d87a'],14:['#f6f2e8','#f05a8a','#3ab0d0','#f8d03a','#f6f2e8','#8a5ad0','#4ac08a']}[k]
    r=R_(2731+k*13);px,py=xx.copy(),yy.copy();ops=[];nd=int(r.integers(9,18))
    sty=k%3;cs=[(r.uniform(-.05,1.05)*W,r.uniform(-.05,1.05)*H,r.uniform(.6,1.6)) for _ in range(nd)];J=sorted([(c,q) for c in cs for q in range(13)],key=lambda j:j[1]+r.random()*3)
    for c,q in J: ops.append(('d',c[0]+r.normal(0,5),c[1]+r.normal(0,5),r.choice([24,40,60,78],p=[.3,.3,.25,.15])*c[2],int((q+int(c[2]*9))%len(pal))))
    if sty==0:
        for i in range(7): ops.append(('w',np.pi/2*(i%2)+r.normal(0,.12),r.uniform(200,420),r.uniform(30,64),r.uniform(0,6)))
    elif sty==1:
        for i in range(5): ops.append(('v',r.uniform(.1,.9)*W,r.uniform(.1,.9)*H,r.uniform(170,300),r.choice([-1,1])*r.uniform(1.6,3.2)))
        for i in range(2): ops.append(('w',r.uniform(0,np.pi),r.uniform(380,620),r.uniform(20,44),r.uniform(0,6)))
    else:
        a=r.uniform(0,np.pi)
        for i in range(6): ops.append(('w',a+r.normal(0,.35),r.uniform(240,620),r.uniform(36,84),r.uniform(0,6)))
        ops.append(('v',.5*W,.5*H,430,r.choice([-1,1])*1.9))
    col=np.full((H,W),-1,int)
    for o in ops[::-1]:
        if o[0]=='w': dx,dy=np.cos(o[1]),np.sin(o[1]);d=-px*dy+py*dx;q=o[3]*np.sin(d*TAU/o[2]+o[4]);px=px-dx*q;py=py-dy*q
        elif o[0]=='v': dx,dy=px-o[1],py-o[2];d=np.hypot(dx,dy);l=o[4]*np.exp(-(d/o[3])**2);c,s=np.cos(-l),np.sin(-l);px,py=o[1]+dx*c-dy*s,o[2]+dx*s+dy*c
        else: dx,dy=px-o[1],py-o[2];d=np.hypot(dx,dy);ins=(d<o[3])&(col<0);col=np.where(ins,o[4],col);q=np.sqrt(np.clip(1-(o[3]/np.maximum(d,o[3]+1e-3))**2,0,1));px=np.where(col<0,o[1]+dx*q,px);py=np.where(col<0,o[2]+dy*q,py)
    pc=np.array([hexc(c) for c in pal]);C=pc[np.where(col<0,0,col)];C=np.stack([cv2.GaussianBlur(C[...,i],(0,0),.75) for i in range(3)],-1);C=C*(1+noise(r,90)*.03+noise(r,500)*.04)[...,None];b=.5*gaussian_filter((col%3).astype(float),2.2)+.10*noise(r,40);gl=sm(.7,1.9,noise(r,260,ax=1.5)+.4*(Y-.5))*.05;cv=Cv((0,0,0));cv.c=np.clip(C+gl[...,None],0,1);cv.z=b;return cv.light(.9,.05,weave=.5)
# ---------- 石垒：刮刀
def knife3(k):
    P={4:('#e8eef0',['#f6f8f6','#dfe8ea','#c9d8de'],['#8fb0c0','#f6f8f6','#5a7f96'],['#f8faf8','#26465a','#b8ccd4'],.44),5:('#3a2418',['#c8541c','#e88a24','#7a2f14'],['#f2b23a','#d8401c','#5a2412'],['#3a2418','#8a3a14','#e8a040'],.5),6:('#f0d8b0',['#f7e6c4','#f2cf9a','#fbf0d8'],['#e0a050','#c87a34','#f4d8a8'],['#b8602a','#e8b070','#8a4420'],.46),7:('#3c4650',['#2a333c','#5a6872','#1c242c'],['#8a98a0','#d8dcd8','#3c4650'],['#c8a030','#4a5a3a','#22301e'],.62),8:('#4a2a4a',['#e8d8c8','#d0b8c8','#f4e8dc'],['#6a3a7a','#8a5a9a','#3a5a2a'],['#4a1a3a','#7a2a5a','#8aa04a'],.40),9:('#f2e4e2',['#f8ecea','#eec8cc','#faf4f0'],['#f4a8b0','#f8ecea','#d87a90'],['#f8f4f0','#a8c8c8','#e8b8c0'],.50),10:('#123a5a',['#1a4a70','#2a6a94','#0e2c48'],['#f4f0e4','#e0452c','#f4f0e4'],['#0e2c48','#f0c040','#1f5f80'],.60),11:('#7a2a18',['#f4c8a0','#f0a878','#f8e0c8'],['#c84420','#a83018','#e87844'],['#7a2a18','#4a1810','#c85a30'],.36),12:('#e8f0e0',['#f4f8ec','#d8e8d0','#e8f0e0'],['#4a9a5a','#8ac46a','#f0e070'],['#2a6a5a','#68b0a8','#f4f8ec'],.46),13:('#c8ccc8',['#dcdeda','#c0c6c4','#ecece6'],['#a8b0b0','#8a9698','#dcdeda'],['#7a8688','#b8c0be','#56646a'],.55),14:('#f8e8c0',['#fbf2d8','#f8d880','#fff8e8'],['#f4a830','#f07830','#fbe0a0'],['#4a8aa0','#f8e8c0','#28607a'],.52),15:('#1c1210',['#2a1a16','#4a221a','#140c0a'],['#f06a1c','#f8c040','#d83018'],['#2a1a16','#8a2a14','#f8e0a0'],.66)}[k]
    bg,far,mid,near,hz=P;r=R_(1400+k);C=np.ones((H,W,3))*hexc(bg);Z=.15*noise(r,8,oct=3)
    def one(c,x,y,L,w,a,t=1.,rg=None): i,j=r.choice(len(c),2,replace=False);slab(C,Z,r,x*W,y*H,L,w,a,c[i],c[j],t,rg or r.uniform(.05,.16))
    fl=lambda:np.pi if r.random()<.5 else 0
    if k in(5,8):      # 竖着刮：树林、葡萄园
        for i in range(34): one(far,r.uniform(0,1),r.uniform(0,.75),r.uniform(300,620),r.uniform(70,150),np.pi/2+r.normal(0,.06)+fl())
        for i in range(20): one(near,r.uniform(0,1),r.uniform(.78,1.02),r.uniform(300,640),r.uniform(60,120),r.normal(0,.06)+fl())
        for i in range(26 if k==5 else 18): one(mid,r.uniform(.02,.98),r.uniform(.25,.78),r.uniform(260,640),r.uniform(18,56),np.pi/2+r.normal(0,.05)+fl(),1.15)
        for i in range(16): one([mid[0],mid[1],near[2]],r.uniform(0,1),r.uniform(.08,.9),r.uniform(70,170),r.uniform(28,64),r.uniform(-.6,.6)+fl(),1.1)
    elif k in(7,11):   # 斜着刮：雨、坡
        a=1.15 if k==7 else -.42
        for i in range(36): one(far,r.uniform(0,1),r.uniform(0,hz+.05),r.uniform(380,760),r.uniform(80,170),(a if k==7 else .03)+r.normal(0,.06)+fl())
        for i in range(30): one(near,r.uniform(0,1),r.uniform(hz+.04,1.02),r.uniform(360,720),r.uniform(70,150),(a if k==11 else 0)+r.normal(0,.05)+fl())
        for i in range(16): one(mid,r.uniform(.05,.95),hz+r.uniform(-.14,.16),r.uniform(180,520),r.uniform(28,90),a+r.normal(0,.08)+fl(),1.15)
    elif k==15:        # 炉火：往上蹿
        for i in range(44): one(far,r.uniform(0,1),r.uniform(0,1),r.uniform(340,700),r.uniform(90,180),r.normal(0,.08)+fl())
        for i in range(44): x=r.normal(.5,.17);h=np.exp(-((x-.5)/.2)**2);y=.84-h*r.uniform(0,.52);a=np.pi/2+(x-.5)*1.3+r.normal(0,.16);u=(.84-y)/.52;c=[mid[2],near[1]] if u>.62 or r.random()<.25 else [mid[0],mid[1]] if u>.25 else [mid[1],near[2]];slab(C,Z,r,x*W,y*H,r.uniform(130,330)*(1.1-.5*u),r.uniform(34,86)*(1.1-.5*u),a+fl(),c[0],c[1],1.2,.13)
        for i in range(9): one([near[0],near[1]],r.uniform(.15,.85),r.uniform(.84,.94),r.uniform(200,420),r.uniform(40,80),r.normal(0,.1)+fl(),1.15)
    else:
        for i in range(34): one(far,r.uniform(0,1),r.uniform(0,hz),r.uniform(420,820),r.uniform(110,230),.02+r.normal(0,.05)+fl())
        for i in range(26): one(near,r.uniform(0,1),r.uniform(hz,1.02),r.uniform(380,760),r.uniform(90,190),.02+r.normal(0,.05)+fl())
        for i in range(15): one(mid,r.uniform(0,1),hz+r.uniform(-.12,.10),r.uniform(200,520),r.uniform(50,130),.02+r.normal(0,.06)+fl())
        for i in range(8): one(mid,r.uniform(0,1),r.uniform(hz+.1,1),r.uniform(140,420),r.uniform(26,70),r.normal(0,.06)+fl())
        if k==4:       # 雪线：尖山
            for cx,cy,s in((.74,.27,.80),(.24,.22,.95),(.52,.10,1.25)):
                for i in range(15):
                    u=(14-i)/14*.98+.03
                    for sg,c in((-1,['#5a7f96','#26465a']),(1,['#c9dce4','#8fb0c0'])): w=150*s*u+40;slab(C,Z,r,(cx+sg*.125*s*u)*W,(cy+.36*s*u)*H,w*1.25,r.uniform(46,74),sg*(.98-.25*u)+r.normal(0,.05),c[0],c[1],1.05,.06)
                for i in range(6): u=i/6*.30+.02;[slab(C,Z,r,(cx+sg*.11*s*u)*W,(cy+.36*s*u)*H,70*s+90*u,r.uniform(34,50),sg*1.0+r.normal(0,.08),'#fbfbf8','#e4ecee',1.25,.08) for sg in(-1,1)]
            for i in range(14): one([far[0],near[0],near[2]],r.uniform(0,1),r.uniform(.56,.66),r.uniform(200,460),r.uniform(50,100),r.normal(0,.05)+fl(),1.1)
        if k==10:      # 灯塔
            for i in range(7): y=.26+.06*i;slab(C,Z,r,.60*W,y*H,120+i*9,82,fl()+r.normal(0,.03),*([mid[0],far[1]] if i%2==0 else [mid[1],'#f0684c']),1.3,.05)
            for sg in(-1,1): slab(C,Z,r,(.60+sg*.24)*W,(.19-.02*sg)*H,330,40,sg*.06,near[1],'#f8e8a0',1.2,.2)
            slab(C,Z,r,.60*W,.195*H,90,86,0,near[1],'#fff4c8',1.3,.05)
        if k in(6,9,14): # 太阳或倒影
            cx,cy=(.70,.20) if k==6 else (.34,.24) if k==14 else (.62,.30);c=[near[0],mid[1]] if k==6 else ['#f07830','#f4a830'] if k==14 else ['#d87a90','#f4a8b0']
            for i in range(9): a=i/9*np.pi;slab(C,Z,r,cx*W+r.normal(0,8),cy*H+r.normal(0,8),150,52,a,c[0],c[1],1.25,.07)
            for i in range(7): slab(C,Z,r,(cx+r.normal(0,.04))*W,(hz+.06+.055*i)*H,r.uniform(70,190),r.uniform(16,30),r.normal(0,.05),c[0],c[1],1.15,.14)
        if k==12:
            for i in range(20): one([mid[2],mid[1]],r.uniform(0,1),r.uniform(hz-.06,hz+.26),r.uniform(36,80),r.uniform(20,38),r.uniform(0,3),1.3)
        if k==13:
            for i in range(5): x=.15+.19*i+r.normal(0,.03);slab(C,Z,r,x*W,(hz-.10)*H,r.uniform(200,380),r.uniform(14,30),np.pi/2+r.normal(0,.04),near[2],near[0],1.1,.12)
    cv=Cv((0,0,0));cv.c=C;cv.z=gaussian_filter(Z,.9);return cv.light(1.5,.05)
for n in A_:
    f=n.rstrip('0123456789');save(globals()[f+'3'](int(n[len(f):])),'m_'+n);print(n,flush=True)
