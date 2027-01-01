import sys; from eng import *
yy,xx=np.mgrid[0:H,0:W].astype(float);X=xx/W;Y=yy/H
def SH(m,a,b): return np.pad(m,((a,0),(b,0)),mode='edge')[:H,:W]
def linen(r,c): 
    y,x=yy,xx;w=np.sin(x*2*np.pi/4)*.5+np.sin(y*2*np.pi/4)*.5; return hexc(c)*(1+.05*w+.02*r.normal(size=(H,W))+.012*noise(r,200))[...,None]
def knife(k):
    r=np.random.default_rng(70+k)
    P=[['#f2ece0','#e9dcc8','#d8402a','#f08a5a','#1d2f5a','#f4c8b0','#2a6f8a'],['#f6efe2','#f3b91f','#e7e0d0','#1f1f22','#f7d774','#9db4b0','#e06a2a']][k]
    cv=Cv(hexc(P[0]));bands=noise(r,420,ax=3,ay=.55,oct=3)
    for lay,(wd,n) in enumerate([(230,60),(190,60),(130,46),(60,26)]):
        for i in range(n):
            x=r.uniform(-50,W+50);y=r.uniform(-20,H+20);b=bands[int(np.clip(y,0,H-1)),int(np.clip(x,0,W-1))]
            j=int(np.clip(3+b*2.3+r.normal(0,.5),0,6)) if lay else 0
            a=r.normal(0.02,.07) if r.random()<.85 else np.pi/2+r.normal(0,.1);L=wd*r.uniform(1.6,4.2);t=np.linspace(-.5,.5,16)
            c=hexc(P[j]); 
            if r.random()<.45: c=mix(c,hexc(P[0]),r.uniform(.2,.6))
            pts=np.stack([x+np.cos(a)*L*t,y+np.sin(a)*L*t+r.normal(0,4)*np.sin(t*5)],1)
            cv.stroke(pts,wd*r.uniform(.6,1.1),c,r,jit=.05,dry=r.random()*.5,z=1.5,taper=.05,n=int(wd/2.2))
            # ridge of paint pushed to edge
            e=pts+[-np.sin(a)*wd*.45,np.cos(a)*wd*.45];q=np.round(e*8).astype(np.int32).reshape(-1,1,2)
            if r.random()<.5: cv2.polylines(cv.z,[q],False,2.6,int(r.integers(3,8)),cv2.LINE_AA,3);cv2.polylines(cv.c,[q],False,np.clip(c*1.06,0,1).tolist(),4,cv2.LINE_AA,3)
    cv.z=gaussian_filter(cv.z,.8);return cv.light(2.3,.07)
def orb(k):
    r=np.random.default_rng(80+k);bg,cols=[('#e9dfd2',[(0,'#f6c75a'),(.35,'#f08a3c'),(.65,'#d9412f'),(.9,'#7a1f4a'),(1,'#3a1746')]),('#16324a',[(0,'#fdf0d0'),(.3,'#f7b7a0'),(.6,'#d8688a'),(.85,'#5a3f8a'),(1,'#1f2f66')])][k]
    C=linen(r,bg); C=C*(1-.10*sm(.3,1.1,np.hypot(X-.5,Y-.5)))[...,None]
    def disc(C,cx,cy,R,ang,cols,edge=1.5):
        dx=(X-cx)*W;dy=(Y-cy)*H;d=np.hypot(dx,dy);t=.5+(dx*np.cos(ang)+dy*np.sin(ang))/(2*R)+.05*noise(r,300)
        c=ramp(t,cols)*(1+.045*r.normal(size=(H,W)))[...,None]
        halo=np.exp(-np.clip(d-R,0,None)/60)*.22;C=mix(C,ramp(t,cols),halo*(d>=R));return mix(C,c,1-sm(R-edge,R+edge,d))
    if k==0: C=disc(C,.5,.43,385,1.35,cols); C=disc(C,.5,.43,150,1.35+np.pi,cols,40); C=mix(C,hexc('#3a1746'),((Y>.86)&(Y<.872)&(X>.1)&(X<.9)).astype(float)*.9)
    else: C=disc(C,.36,.34,265,.9,cols);C=disc(C,.63,.66,300,-2.3,cols)
    cv=Cv((0,0,0));cv.c=C;cv.z=.05*noise(r,4,oct=2);return cv.light(.35,.0,weave=1.6)
def flow(k):
    r=np.random.default_rng(91+k)
    a=noise(r,620,oct=2);b=noise(r,620,oct=2)
    def W_(f,u,v,s): return map_coordinates(f,[np.clip(yy+u*s,0,H-1),np.clip(xx+v*s,0,W-1)],order=1)
    a2=W_(a,b,a,210);b2=W_(b,a,b,150);a3=W_(a2,b2,a2,150);b3=W_(b2,a2,b2,130)
    t=(a3*.5+b2*.2+.5)%1.0; t=.5+.5*np.sin((a3*1.1+b3*.5)*2.9)
    S=[[(0,'#0b2b4a'),(.2,'#12607a'),(.4,'#4fb0ae'),(.52,'#f6efe0'),(.62,'#f2b6a0'),(.8,'#e2573e'),(1,'#7a1630')],[(0,'#17151c'),(.25,'#3a2f4a'),(.42,'#b9a7c9'),(.55,'#fbf7ef'),(.7,'#f4d9a0'),(.85,'#d79a2e'),(1,'#3f5a3a')]][k]
    C=ramp(t,S); fine=np.sin((a3*1.1+b3*.5)*30); C=C*(1+.09*fine)[...,None]
    g=np.exp(-np.abs(t-.57)/.012); C=mix(C,hexc('#d9a441' if k==0 else '#b57a1f'),np.clip(g,0,1)*.95)
    cv=Cv((0,0,0));cv.c=np.clip(C,0,1)
    # cells
    for i in range(190):
        x,y=r.uniform(0,W),r.uniform(0,H);q=t[int(y),int(x)]
        if q>.45 or abs(a[int(y),int(x)])>.8: continue
        R=r.gamma(2.2,6)+4;d=np.hypot(xx-x-6*b,(yy-y)*1.1-6*a);m=1-sm(R-1.5,R+1,d);m2=1-sm(R*.72-1.5,R*.72+1,d)
        cv.c=mix(cv.c,ramp(np.array(q*.6+.22),S),m);cv.c=mix(cv.c,ramp(np.array(q*.5),S),m2);cv.z+=m*.5
    cv.z=cv.z+gaussian_filter(t,3)*9+.3*fine;cv.z=gaussian_filter(cv.z,2.5);return cv.light(.5,.10,weave=0)
def line(k):
    r=np.random.default_rng(100+k);bg=['#e8442a','#f1ede4'][k];C=linen(r,bg);col=np.zeros((H,W,4),np.float32)
    n=noise(r,500,oct=2);img=C.astype(np.float32).copy();z=np.zeros((H,W),np.float32)
    N=118
    for i in range(N):
        u=i/(N-1);xs=np.linspace(.06*W,.94*W,260)
        if k==0:
            y0=.06*H+u*.88*H;b1=np.exp(-((xs/W-.60)**2/.030+(u-.40)**2/.035));b2=np.exp(-((xs/W-.30)**2/.02+(u-.70)**2/.02))
            ys=y0-b1*200*np.cos((u-.40)*3)+b2*130;c=mix(hexc('#fff4e2'),hexc('#1c1420'),sm(.25,.9,np.array(u+.15*np.sin(u*9))))
            pts=np.stack([xs,ys],1)
        else:
            th=u*2*np.pi*3;t=np.linspace(0,2*np.pi,400);R=60+u*370;q=1+.20*np.sin(3*t+u*5)*u+.10*np.sin(5*t-u*9)*u
            pts=np.stack([W*.5+np.cos(t)*R*q,H*.5+np.sin(t)*R*q*1.2],1);c=ramp(np.array(u),[(0,'#e2352a'),(.35,'#f0862a'),(.6,'#1f5fae'),(1,'#14233f')])
        q_=np.round(pts*16).astype(np.int32).reshape(-1,1,2);sh=q_+np.int32([[[32,56]]])
        m=np.zeros((H,W),np.float32);cv2.polylines(m,[sh],False,1.,3,cv2.LINE_AA,4);m=cv2.GaussianBlur(m,(0,0),1.6);img*=(1-.38*m)[...,None]
        cv2.polylines(img,[q_],False,np.asarray(c).tolist(),4,cv2.LINE_AA,4);cv2.polylines(img,[q_-np.int32([[[8,14]]])],False,np.clip(np.asarray(c)*1.12+.1,0,1).tolist(),1,cv2.LINE_AA,4)
    cv=Cv((0,0,0));cv.c=img;return cv.light(.5,.0,weave=1.)
def cut(k):
    r=np.random.default_rng(112+k);S=[['#1f3fae','#f3ead8','#f5b52a','#e8472e','#f6a9b4','#123026'],['#f4e9d6','#e5482d','#f4b63a','#1f6f6a','#f3e7d2','#1d2a52']][k]
    C=np.ones((H,W,3))*hexc(S[0]);
    def lay(C,f,c,dep):
        m=sm(-1.2,1.2,f);s=gaussian_filter(SH(m,int(dep*1.1),int(dep*.8)),dep*.55);s2=gaussian_filter(SH(m,int(dep*.3),int(dep*.25)),2)
        C=C*(1-.34*s*(1-m))[...,None]*(1-.20*s2*(1-m))[...,None]
        ed=np.clip(m-SH(m,2,2),0,1);pc=hexc(c)*(1+.02*noise(r,3,oct=2)+.02*noise(r,300))[...,None]
        return C*(1-m[...,None])+np.clip(pc+ed[...,None]*.16,0,1)*m[...,None]
    def circ(cx,cy,R): return R-np.hypot(xx-cx*W,yy-cy*H)
    wv=lambda a,b,p: np.sin(X*a+p)*b
    if k==0:
        C=lay(C,(Y-.30-wv(5,.09,.4))*H,S[1],26);C=lay(C,circ(.70,.27,170),S[3],22);C=lay(C,(Y-.50-wv(6,.10,2.2))*H,S[2],28)
        f=np.minimum(circ(.30,.64,230),-circ(.38,.56,150));C=lay(C,f,S[5],20);C=lay(C,(Y-.74-wv(4.4,.08,4.))*H,S[4],28);C=lay(C,circ(.74,.80,92),S[0],18);C=lay(C,(Y-.90-wv(7,.035,1.))*H,S[3],22)
    else:
        for i,(R,c) in enumerate([(560,1),(440,2),(330,3),(225,4),(120,5)]):
            t=np.arctan2(yy-H*.55,xx-W*.48);f=R*(1+.13*np.sin(3*t+i*.75)+.06*np.sin(5*t-i*1.1))-np.hypot(xx-W*(.48+.012*i),(yy-H*(.55-.02*i))*.9);C=lay(C,f,S[c],26)
        C=lay(C,circ(.84,.12,66),S[5],16)
    cv=Cv((0,0,0));cv.c=C;return cv.light(.4,.0,weave=0)
n=sys.argv[1];save(globals()[n[:-1]](int(n[-1])),'s2_'+n)
