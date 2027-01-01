import sys; from eng import *
def rd(n,a=False):
    i=cv2.imread(f'ref/{n}.png',-1); i=i.astype(np.float32)/(65535 if i.dtype==np.uint16 else 255)
    return (i[...,[2,1,0]],i[...,3]) if a else i[...,[2,1,0]]
def orient(ref,s=5,base=None,w=.0):
    g=gaussian_filter(ref.mean(-1).astype(float),3);gx=cv2.Sobel(g,cv2.CV_64F,1,0);gy=cv2.Sobel(g,cv2.CV_64F,0,1)
    a=gaussian_filter(gx*gx,s*2);b=gaussian_filter(gy*gy,s*2);c=gaussian_filter(gx*gy,s*2)
    if base is not None: a=a+w*np.sin(base)**2;b=b+w*np.cos(base)**2;c=c-w*np.sin(base)*np.cos(base)
    return .5*np.arctan2(2*c,a-b)+np.pi/2
def det(ref):
    g=ref.mean(-1);e=np.abs(gaussian_filter(g,2)-gaussian_filter(g,10));e=gaussian_filter(e,7);return np.clip(e/np.percentile(e,95),0,1)
def still(k):
    r=np.random.default_rng(k+1);ref=rd(f'still{k}')
    n=noise(r,260)[...,None]; ref=np.clip(ref**(.8 if k==0 else .95)*(1+.16*n),0,1)
    ref=mix(ref,ref*np.array([.72,.86,1.25]),.45*(1-sm(.1,.45,ref.mean(-1))))  # cool shadows
    base=noise(r,300)*.5+.6
    cv=paint(ref,orient(ref,6,base,2e-5),r,sizes=((96,1.2),(54,1.4),(30,1.3),(15,.8)),detail=det(ref),jit=.06,length=2.6,sat=1.3,thr=.06)
    cv.c=(mix(cv.c,np.stack([gaussian_filter(cv.c[...,i],2.2) for i in range(3)],-1),.55)).astype(np.float32);cv.z=gaussian_filter(cv.z,1.5)
    return cv.light(1.25,.05)
def street(k):
    r=np.random.default_rng(k+5);ref=rd(f'street{k}');y=np.mgrid[0:H,0:W][0]/H
    sky=(np.abs(ref-ref[10,W//2]).sum(-1)<.05)
    n=noise(r,260,ax=1.6);S=ramp(.5+.22*n+.5*(y-.25),[(0,'#1d2b57'),(.4,'#3d4f8a'),(.7,'#7d6aa0'),(1,'#e0906a')] if k==0 else [(0,'#43265a'),(.4,'#8a3f72'),(.7,'#d8705a'),(1,'#f6b25a')])
    ref=np.where(sky[...,None],S,ref); 
    glow=np.stack([gaussian_filter(np.clip(ref[...,i]-.55,0,1),45) for i in range(3)],-1); ref=np.clip(ref*1.05+glow*np.array([1.2,.75,.35]),0,1)
    sat=ref.max(-1)-ref.min(-1);um=((ref[...,0]>ref[...,1]*1.35)&(ref[...,0]>ref[...,2]*1.25)&(y>.52)&(y<.68)&(np.abs(np.mgrid[0:H,0:W][1]/W-.5)<.28))
    ref=np.clip(ref*(1+1.5*gaussian_filter(um.astype(float),2))[...,None],0,1)
    br=(y>.62)*noise(r,70,ax=3)*.16; ref=np.clip(ref*(1+br[...,None]),0,1)
    lum=ref.mean(-1);ref=mix(ref,ref*np.array([1.1,.86,.5]),sm(.6,.95,lum)*.75)
    o=orient(ref,5,np.full((H,W),np.pi/2-.04)+noise(r,200)*.16,8e-4)
    cv=paint(ref,o,r,sizes=((70,1.2),(40,1.5),(22,1.6),(12,1.1)),detail=np.clip(det(ref)+.2,0,1),jit=.06,length=2.0,sat=1.45)
    cv.z=gaussian_filter(cv.z,1.0);return cv.light(1.9,.07)
def sea(k):
    r=np.random.default_rng(k+9);f,a=rd(f'sea{k}',True);yy,xx=np.mgrid[0:H,0:W];y=yy/H;x=xx/W
    cx,cy=(.64,.2) if k==0 else (.40,.44); d=np.hypot((x-cx)*W,(y-cy)*H)
    n=noise(r,330,ax=2.,oct=6)+.5*noise(r,120,ax=2.4)
    if k==0: S=ramp(.25+.55*y+.17*n,[(0,'#0c1a2c'),(.35,'#1f3d52'),(.6,'#4f7480'),(.8,'#a9b7a6'),(1,'#d9c79a')]); S=mix(S,hexc('#f7efc8'),np.exp(-d/95)*.75); S=mix(S,hexc('#fff8df'),1-sm(44,50,d))
    else: S=ramp(.12+1.25*y+.14*n,[(0,'#24446b'),(.3,'#6f7fa3'),(.55,'#e39a78'),(.72,'#f6c36b'),(1,'#fbe3a0')]); S=mix(S,hexc('#fff3c0'),np.exp(-d/130)*.8); S=mix(S,hexc('#fffbe6'),1-sm(52,60,d))
    f=np.clip(f,0,1); l=f.mean(-1)
    f=ramp(np.sqrt(l)*1.05,[(0,'#071c2c'),(.25,'#0f4255'),(.5,'#2f7d86'),(.75,'#a9d0c3'),(1,'#fbf6e0')]) if k==0 else ramp(np.sqrt(l)*1.05,[(0,'#123247'),(.3,'#1f6674'),(.5,'#5a9a92'),(.72,'#eda66c'),(1,'#fff0c4')])
    ref=S*(1-a[...,None])+f*a[...,None]
    if k==0:# sailboat
        m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[np.array([[300,610],[300,420],[215,590]])],255);ref=mix(ref,hexc('#efe3c4'),m/255.)
        m[:]=0;cv2.fillPoly(m,[np.array([[308,600],[308,440],[360,592]])],255);ref=mix(ref,hexc('#c9a877'),m/255.)
        m[:]=0;cv2.fillPoly(m,[np.array([[205,615],[375,608],[345,655],[235,658]])],255);ref=mix(ref,hexc('#3a1c14'),m/255.)
    flow=noise(r,420,ax=1.6)*.5; o=orient(ref,7,np.where(a>.5,0.05,flow),1e-3)
    return paint(ref,o,r,sizes=((84,1.2),(44,1.3),(22,1.3),(12,.8)),detail=np.clip(det(ref)+.1,0,1),jit=.045,length=4,sat=1.15).light(1.9,.08)
def field(k):
    r=np.random.default_rng(k+30);yy,xx=np.mgrid[0:H,0:W].astype(float);x=xx/W;y=yy/H
    # swirling sky angle from vortices
    vs=[(.25,.16,.16),(.74,.25,.2),(.5,.02,.14)] if k==0 else [(.15,.08,.16)]
    vx=np.ones((H,W))*.9;vy=noise(r,400)*.35;swirl=np.zeros((H,W))
    for i,(a,b,s) in enumerate(vs):
        dx,dy=x-a,(y-b)*H/W;q=np.exp(-(dx**2+dy**2)/(s*s)*1.3)*(1 if i%2 else -1)*9;vx+=-dy*q*1.4;vy+=dx*q*1.4;rr=np.hypot(dx,dy)/s;swirl+=np.cos(rr*9)*np.exp(-rr**2*1.2)
    ang=np.arctan2(vy,vx)
    t=.45+.3*swirl+.12*noise(r,160,ax=2)+.35*(y-.2)
    S=ramp(t,[(0,'#173a7a'),(.35,'#2f6fb4'),(.6,'#7fb7cf'),(.85,'#e8e2b0'),(1,'#f8c84a')] if k==0 else [(0,'#4a2c6a'),(.3,'#a8446a'),(.6,'#ee8a4a'),(.85,'#f9c95a'),(1,'#fff0b0')])
    if k==1:
        d=np.hypot((x-.66)*W,(y-.27)*H);S=mix(S,hexc('#ffe27a'),np.exp(-d/150)*.9);S=mix(S,hexc('#fff6cf'),1-sm(70,80,d));ang=np.where(d<330,np.arctan2((y-.27)*H,(x-.66)*W)+np.pi/2,ang)
    ref=S;o=ang
    def ridge(h0,amp,s): 
        q=noise(r,s,h=8)[3];return h0+amp*q
    layers=[(.50,.02,500,['#4a6fa0','#6f93b8'] if k==0 else ['#6a3f78','#9a5a80'],.1),(.56,.014,400,['#2c5a4a','#5f8f52'] if k==0 else ['#43305a','#7a4a62'],.2)]
    for h0,am,s,cs,av in layers:
        hh=ridge(h0,am,s);m=sm(-.002,.002,y-hh[None,:]);ref=mix(ref,mix(hexc(cs[0]),hexc(cs[1]),sm(0,.06,y-hh[None,:]+.01*noise(r,60))),m);o=np.where(m>.5,av,o)
    hh=ridge(.62,.012,500);m=sm(-.002,.002,y-hh[None,:]);dep=np.clip((y-.62)/.38,0,1)
    rows=np.sin((x-.35-.1*k)/(dep+.16)*13+noise(r,200)*.5)
    F=ramp(.55+.25*rows+.16*noise(r,50),[(0,'#8a4a14'),(.35,'#c98a1e'),(.65,'#edb92e'),(1,'#fbe68a')] if k==0 else [(0,'#5a1f3a'),(.35,'#a83c3a'),(.65,'#e0743a'),(1,'#f8c060')]);ref=mix(ref,F,m)
    fa=np.arctan2(dep+.16,(x-.35-.1*k)*1.2);o=np.where(m>.5,fa,o)
    # cypresses
    for cx,bw,top,bt in ([(.80,.075,.16,.72),(.91,.05,.34,.70)] if k==0 else [(.17,.07,.2,.74),(.30,.04,.42,.68)]):
        u=(y-top)/(bt-top);wd=bw*np.sqrt(np.clip(u,0,1))*np.clip((1.06-u)*3,0,1)*(1+.18*noise(r,50));m=sm(-.006,.006,wd-np.abs(x-cx-.012*np.sin(u*9)))*(u>0)
        C=ramp(.45+.25*noise(r,40,ay=3)-(x-cx)/bw*.28,[(0,'#0c241e'),(.5,'#1f4a34'),(1,'#7f9a3c')]);ref=mix(ref,C,m);o=np.where(m>.5,np.pi/2+.35*np.sin(u*14+x*30),o)
    # cottage
    def poly(p,c):
        nonlocal ref;m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[(np.array(p)*[W,H]).astype(int)],255);ref=mix(ref,hexc(c),m/255.)
    ox=.36 if k==0 else .62
    poly([(ox,.585),(ox+.10,.585),(ox+.10,.635),(ox,.635)],'#f4ead0');poly([(ox-.015,.588),(ox+.02,.55),(ox+.13,.55),(ox+.115,.588)],'#c2452c');poly([(ox+.045,.60),(ox+.065,.60),(ox+.065,.635),(ox+.045,.635)],'#2c4a6a')
    dt=np.clip(det(ref)+.35,0,1)
    return paint(ref,o,r,sizes=((64,1.2),(32,1.4),(17,1.5),(10,.8)),detail=dt,jit=.07,length=4.6,sat=1.1,thr=.04).light(2.6,.09)
def flower(k):
    r=np.random.default_rng(k+50);yy,xx=np.mgrid[0:H,0:W].astype(float);x=xx/W;y=yy/H
    bg=ramp(.5+.2*noise(r,300)+.5*(x-.5)+.1*(y-.5),[(0,'#1f2f3a'),(.5,'#3f6470'),(1,'#8fb0a8')] if k==0 else [(0,'#7a2f22'),(.5,'#c4603a'),(1,'#eaa95a')])
    tb=.80;m=sm(tb-.003,tb+.003,y+.006*noise(r,300));T=ramp(.5+.25*noise(r,160,ax=3)+.3*(.5-x),[(0,'#6a3a24'),(.5,'#b47a4a'),(1,'#ecc890')] if k==0 else [(0,'#1f3a4a'),(.5,'#3f7282'),(1,'#a8ccc4')]);ref=mix(bg,T,m)
    # shadow + vase
    sh=np.exp(-(((x-.60)/.2)**2+((y-.90)/.028)**2));ref=ref*(1-.5*np.clip(sh*1.5,0,1))[...,None]
    u=(y-.60)/.31;pr=np.interp(u,[0,.06,.18,.55,.9,1],[.105,.095,.09,.185,.13,.10]);s=(x-.5)/pr;m=(np.abs(s)<1)&(u>0)&(u<1)
    V=ramp(.62-.42*s-.25*s**4+.03*noise(r,60),[(0,'#1c3560'),(.45,'#3f74a8'),(.8,'#c6dce0'),(1,'#ffffff')] if k==0 else [(0,'#1d3b34'),(.45,'#3c7a5c'),(.8,'#bcd69a'),(1,'#fdfbe0')]);ref=np.where(m[...,None],V,ref)
    o=noise(r,260)*.6+.7;o=np.where(y>tb,.03,o);o=np.where(m,np.pi/2-s*.5,o)
    cv=paint(ref,o,r,sizes=((84,1.2),(44,1.3),(22,1.2)),detail=np.where(m,.9,.3),jit=.05,length=4,sat=1.1)
    # leaves & stems
    G=['#1f4a2c','#39703a','#6f9a44','#a8bc5a'] if k==0 else ['#20402c','#4a6a30','#8a9a3a','#c6c060']
    C=(W*.5,H*.60)
    for i in range(150):
        a=r.uniform(-np.pi,0) if r.random()<.8 else r.uniform(-.3,.5)*r.choice([1,1])+ (np.pi if r.random()<.5 else 0);q=r.uniform(.25,1)
        if np.sin(a)>.12: continue
        ex,ey=C[0]+np.cos(a)*q*400,C[1]-60+np.sin(a)*q*480;L=r.uniform(50,120);aa=a+r.normal(0,.5);t=np.linspace(0,1,14);b=r.normal(0,30)
        P=np.stack([ex-np.cos(aa)*L*(1-t)-np.sin(aa)*b*t*(1-t)*4,ey-np.sin(aa)*L*(1-t)+np.cos(aa)*b*t*(1-t)*4],1)
        cv.stroke(P,r.uniform(16,34),hexc(G[min(3,int(r.integers(0,3)+(r.random()<.3)))]),r,jit=.05,z=1.1,taper=.6)
    pal=[['#f7f0e0','#f3d6d0','#e89aa4','#c4455a'],['#fff6d0','#f9dc6a','#f0a92a','#b8641a'],['#dfe6f4','#a9bce6','#6a7fc8','#3c4690']] if k==0 else [['#ffffff','#f6ecd6','#dccab0','#a88a74'],['#ffe0c8','#f79a6a','#e0452e','#8e1a20'],['#f4d8ec','#d88ac0','#9a3f8a','#5a1f5a']]
    fl=[]
    for tr in range(4000):
        a=r.uniform(0,2*np.pi);q=np.sqrt(r.random());px,py=C[0]+np.cos(a)*q*345,C[1]-235+np.sin(a)*q*300;R=r.choice([95,78,60,42],p=[.2,.3,.3,.2])
        if py>C[1]+10: continue
        if all(np.hypot(px-f[0],py-f[1])>(R+f[2])*.72 for f in fl): fl.append((px,py,R))
        if len(fl)>27: break
    fl.sort(key=lambda f:f[2])
    for px,py,R in fl:
        p=pal[r.choice(3,p=[.5,.25,.25])];tx,ty=(px-C[0])/345*.3,(py-C[1]+235)/300*.25
        for ring,(rr,nn) in enumerate([(1,11),(.8,10),(.58,8),(.36,6),(.16,4)]):
            off=r.random()*6
            for i in range(nn):
                a=off+i*2*np.pi/nn+r.normal(0,.12);t=np.linspace(-.5,.5,12);span=2*np.pi/nn*1.45
                lit=.5+.5*np.cos(a-(-2.2)); ci=np.clip(3-lit*1.9-(.9 if ring in(1,3) else .4)+(1.1 if ring==4 else 0)+r.normal(0,.25),0,3);c=ramp(ci/3,[(0,p[0]),(1/3,p[1]),(2/3,p[2]),(1,p[3])])
                rad=R*rr*(1-.28*(2*t)**2*.5);P=np.stack([px+tx*R*(1-rr)+np.cos(a+t*span)*rad,py+ty*R*(1-rr)+np.sin(a+t*span)*rad*.9],1)
                cv.stroke(P,max(6,R*.34*(1.1-.4*(ring/4))),c,r,jit=.035,z=1.9,taper=.5)
    for i in range(70):
        a=r.uniform(-np.pi*1.05,.05);q=r.uniform(.85,1.18);px,py=C[0]+np.cos(a)*q*370,C[1]-225+np.sin(a)*q*350
        p=pal[r.integers(0,3)]
        for j in range(4): b=r.uniform(0,6.3);cv.stroke(np.stack([px+np.cos(b)*np.linspace(0,15,6),py+np.sin(b)*np.linspace(0,15,6)],1),11,hexc(p[r.integers(0,2)]),r,z=1.9,n=5)
    for i in range(3):
        px=W*r.uniform(.14,.34) if i<2 else W*.8;py=H*r.uniform(.86,.94)
        for j in range(5): b=r.uniform(0,6.3);cv.stroke(np.stack([px+np.cos(b)*np.linspace(0,24,6),py+np.sin(b)*np.linspace(0,14,6)],1),18,hexc(pal[0][j%3]),r,z=1.8,n=7)
    return cv.light(2.1,.08)
n=sys.argv[1];save(globals()[n[:-1]](int(n[-1])),'s1_'+n)
