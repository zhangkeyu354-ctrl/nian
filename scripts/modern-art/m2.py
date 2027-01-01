import sys; exec(open('s2.py').read().split("\nn=sys.argv")[0])
SEED=0
def slab(C,Z,r,cx,cy,L,Wd,a,c1,c2,thick=1.,rag=.12):
    R=int(max(L,Wd)*.75)+20;x0,x1,y0,y1=max(0,int(cx-R)),min(W,int(cx+R)),max(0,int(cy-R)),min(H,int(cy+R))
    if x1-x0<4 or y1-y0<4:return
    gx,gy=xx[y0:y1,x0:x1]-cx,yy[y0:y1,x0:x1]-cy;u=gx*np.cos(a)+gy*np.sin(a);v=-gx*np.sin(a)+gy*np.cos(a)
    bend=r.normal(0,.05);v=v-bend*u*u/L;n=256;vi=np.clip((v/Wd+.5),0,1)*(n-1)
    def prof(s): return gaussian_filter(r.normal(size=n),s)*np.sqrt(s)*1.9
    st=np.interp(vi,range(n),prof(10)+.35*prof(2.2));end=np.interp(vi,range(n),prof(12)*.6+prof(1.5)*.35)*rag*L
    nz=noise(r,70,x1-x0,y1-y0,oct=4);f=np.minimum(np.minimum(u+L/2+end*.35,L/2+end-u),Wd/2-np.abs(v)+nz*2.2)
    m=sm(-.8,1.2,f);t=np.clip(u/L+.5,0,1)
    dry=sm(.62,1.05,t+.16*np.interp(vi,range(n),prof(1.6))+.05*nz)*rag*4;m=m*(1-np.clip(dry,0,1)*(.55+.45*(np.interp(vi,range(n),prof(1.2))>0)))
    q=np.clip(.5+.42*st+.25*(t-.5),0,1);col=mix(hexc(c1) if isinstance(c1,str) else c1,hexc(c2) if isinstance(c2,str) else c2,q)
    h=(1.2+.20*st+1.9*np.exp(-np.clip(f,0,None)/3.2)+1.5*np.exp(-((L/2+end-u)/7)**2)+.05*nz+.35*np.interp(vi,range(n),prof(1.1)))*thick
    sh=gaussian_filter(np.pad(m,((7,0),(5,0)),mode='edge')[:m.shape[0],:m.shape[1]],4);S=C[y0:y1,x0:x1];S*=(1-.20*sh*(1-m))[...,None];C[y0:y1,x0:x1]=mix(S,col,m);Zs=Z[y0:y1,x0:x1];Z[y0:y1,x0:x1]=Zs*(1-m)+(Zs*.25+h)*m
def knife(k):
    r=np.random.default_rng(700+k)
    P=[dict(bg='#efe7d8',far=['#e9dcc6','#f6efe2','#d9cdb8'],mid=['#d8402a','#ef7a4a','#f4b79a'],near=['#1d2f5a','#2a6f8a','#9cc0c4'],hz=.56),
       dict(bg='#f6efe0',far=['#f8f1e0','#efe4c8','#fbf7ec'],mid=['#f3b91f','#f7d774','#e89a1a'],near=['#1f1f22','#4a4a48','#8fa39c'],hz=.60),
       dict(bg='#f3d9d2',far=['#f6c9c4','#f9e6df','#ef9fa6'],mid=['#c22a4a','#e85a6a','#7a1634'],near=['#f4e9da','#d98a5a','#3f6f5a'],hz=.48),
       dict(bg='#16324a',far=['#1a3f5f','#2c6a8a','#0f2436'],mid=['#e9e2d0','#bcd0cc','#f6f1e2'],near=['#0f5a5a','#2f9a8a','#e9a23a'],hz=.52)][k]
    C=np.ones((H,W,3))*hexc(P['bg']);Z=.15*noise(r,8,oct=3)
    def put(z,n,wd,ls,sp,a0=.02):
        for i in range(n):
            y=z[0]+(z[1]-z[0])*r.random();c=P[sp];a,b=r.choice(len(c),2,replace=False);slab(C,Z,r,r.uniform(-.05,1.05)*W,y*H,r.uniform(*ls),r.uniform(*wd),a0+r.normal(0,.05)+(np.pi if r.random()<.5 else 0),c[a],c[b],1.,r.uniform(.05,.16))
    hz=P['hz'];put((0,hz),34,(110,230),(420,820),'far');put((hz,1.02),26,(90,190),(380,760),'near')
    put((hz-.17,hz+.10),15,(50,130),(200,520),'mid');put((hz+.10,1.0),8,(26,70),(140,420),'mid');put((.04,hz-.16),5,(24,60),(120,300),'mid');put((hz+.05,1),7,(30,80),(200,420),'far')
    for i in range(3): slab(C,Z,r,r.uniform(.2,.8)*W,(hz+r.uniform(-.14,.04))*H,r.uniform(200,360),r.uniform(40,90),np.pi/2+r.normal(0,.12),P['mid'][0],P['near'][0],1.1,.14)
    cv=Cv((0,0,0));cv.c=C;cv.z=gaussian_filter(Z,.9);return cv.light(1.5,.05)
def flow(k):
    r=np.random.default_rng([731,742,757,764][k])
    pal=[['#0b2b4a','#12607a','#f6efe0','#e2573e','#f2b6a0','#0b2b4a','#f6efe0','#d9a441'],['#17151c','#fbf7ef','#d79a2e','#3a2f4a','#fbf7ef','#3f5a3a','#17151c','#c9b6d8'],['#f4ece0','#d8354a','#f4a6a0','#7a1634','#f4ece0','#f0b43a','#2a1a3a','#f4ece0'],['#0f5a4a','#f3ead2','#7fb59a','#0b2f2c','#f0a24a','#f3ead2','#0f5a4a','#e5532f']][k]
    px,py=xx.copy(),yy.copy()
    ops=[]
    cs=[(r.uniform(-.05,1.05)*W,r.uniform(-.05,1.05)*H,r.uniform(.6,1.5)) for _ in range(15)];J=[]
    for c in cs: J+=[(c,q) for q in range(13)]
    J.sort(key=lambda j:j[1]+r.random()*3)
    for c,q in J: ops.append(('d',c[0]+r.normal(0,5),c[1]+r.normal(0,5),r.choice([26,40,58,74],p=[.3,.3,.25,.15])*c[2],int((q+int(c[2]*9))%len(pal))))
    for i in range(5): ops.append(('w',r.uniform(0,np.pi),r.uniform(260,560),r.uniform(24,62),r.uniform(0,6)))
    for i in range(3): ops.append(('v',r.uniform(.15,.85)*W,r.uniform(.15,.85)*H,r.uniform(150,260),r.choice([-1,1])*r.uniform(1.3,2.4)))
    col=np.full((H,W),-1,int);edge=np.full((H,W),9.)
    for o in ops[::-1]:
        if o[0]=='w':
            dx,dy=np.cos(o[1]),np.sin(o[1]);d=-px*dy+py*dx;q=o[3]*np.sin(d*2*np.pi/o[2]+o[4]);px=px-dx*q;py=py-dy*q
        elif o[0]=='v':
            dx,dy=px-o[1],py-o[2];d=np.hypot(dx,dy);l=o[4]*np.exp(-(d/o[3])**2);c,s=np.cos(-l),np.sin(-l);px,py=o[1]+dx*c-dy*s,o[2]+dx*s+dy*c
        else:
            dx,dy=px-o[1],py-o[2];d=np.hypot(dx,dy);f=d-o[3];edge=np.where(col<0,np.minimum(edge,np.abs(f)),edge);ins=(f<0)&(col<0);col=np.where(ins,o[4],col);q=np.sqrt(np.clip(1-(o[3]/np.maximum(d,o[3]+1e-3))**2,0,1));px=np.where(col<0,o[1]+dx*q,px);py=np.where(col<0,o[2]+dy*q,py)
    pc=np.array([hexc(c) for c in pal]);C=pc[np.where(col<0,0,col)]
    C=np.stack([cv2.GaussianBlur(C[...,i],(0,0),.75) for i in range(3)],-1)
    var=noise(r,90)*.03+noise(r,500)*.04;C=C*(1+var)[...,None];b=.5*gaussian_filter((col%3).astype(float),2.2)+.10*noise(r,40)
    gl=sm(.7,1.9,noise(r,260,ax=1.5)+.4*(Y-.5))*.05;cv=Cv((0,0,0));cv.c=np.clip(C+gl[...,None],0,1);cv.z=b;return cv.light(.9,.05,weave=.5)
_orb=orb;_line=line;_cut=cut
def orb(k):
    if k<2: return _orb(k)
    r=np.random.default_rng(80+k)
    gr=lambda t,c:ramp(t+.04*noise(r,300),c)*(1+.04*r.normal(size=(H,W)))[...,None]
    if k==2:
        C=linen(r,'#f0e3d3')
        for i,(cy,c) in enumerate([(.20,[(0,'#f9d9c0'),(1,'#f08a6a')]),(.40,[(0,'#f6b49a'),(1,'#d9486a')]),(.60,[(0,'#e0607a'),(1,'#7a2f7a')]),(.80,[(0,'#8a3f8a'),(1,'#1f2f66')])]):
            dx=(X-.5)*W;dy=(Y-cy-.085)*H;R=330;f=np.minimum(R-np.hypot(dx,dy*1.55),-dy);m=sm(-1.4,1.4,f);C=mix(C,gr(np.clip(-dy/212,0,1),[(1-t,c_) for t,c_ in c[::-1]]),m)
    else:
        C=linen(r,'#101a2e');d=np.hypot((X-.5)*W,(Y-.45)*H);th=np.arctan2(Y-.45,X-.5)
        t=np.clip((d-190)/190,0,1);C=mix(C,gr(t,[(0,'#fff3d0'),(.25,'#f9b45a'),(.55,'#e0503a'),(.85,'#5a1f5a'),(1,'#101a2e')]),sm(188,191,d)*(1-sm(300,382,d+40*np.cos(th-1.2))));C=mix(C,gr(Y,[(0,'#18253f'),(1,'#0b1120')]),1-sm(188,191,d))
        m=((Y>.86)&(Y<.868)&(X>.3)&(X<.7)).astype(float);C=mix(C,hexc('#f9b45a'),m)
    cv=Cv((0,0,0));cv.c=C;cv.z=.05*noise(r,4,oct=2);return cv.light(.35,.0,weave=1.6)
def line(k):
    if k<2: return _line(k)
    r=np.random.default_rng(100+k);img=linen(r,['','','#163a3c','#f5d9cf'][k]).astype(np.float32);L=[]
    if k==2:
        for i in range(130):
            u=i/129;y=np.linspace(.05*H,.95*H,260);t=y/H;tw=np.cos((t-.05)/.9*np.pi*2.0);x=W*.5+(u-.5)*W*.84*tw*(1-.15*np.sin(t*np.pi))+np.sin(t*9+u*5)*10*(1-abs(tw));L.append((np.stack([x,y],1),ramp(np.array(u),[(0,'#f6efe0'),(.4,'#f2c14a'),(.7,'#ef7a4a'),(1,'#f6efe0')]),tw.mean()))
    else:
        for cx,cy,c in((.38,.38,'#1f3f8a'),(.62,.60,'#d8392a')):
            for i in range(46):
                t=np.linspace(0,2*np.pi,420);R=14+i*8.6;L.append((np.stack([W*cx+np.cos(t)*R*(1+.03*np.sin(4*t+i*.12)),H*cy+np.sin(t)*R*(1+.03*np.sin(4*t+i*.12))],1),hexc(c),0))
    for pts,c,_ in L:
        q=np.round(pts*16).astype(np.int32).reshape(-1,1,2);m=np.zeros((H,W),np.float32);cv2.polylines(m,[q+np.int32([[[32,56]]])],False,1.,3,cv2.LINE_AA,4);m=cv2.GaussianBlur(m,(0,0),1.6);img*=(1-.34*m)[...,None]
        cv2.polylines(img,[q],False,np.asarray(c).tolist(),4,cv2.LINE_AA,4);cv2.polylines(img,[q-np.int32([[[8,14]]])],False,np.clip(np.asarray(c)*1.12+.1,0,1).tolist(),1,cv2.LINE_AA,4)
    cv=Cv((0,0,0));cv.c=img;return cv.light(.5,.0,weave=1.)
src=open('s2.py').read();i=src.index("    def lay(C,f,c,dep):");j=src.index("    wv=lambda");LAY=src[i:j]
def cut(k):
    if k<2: return _cut(k)
    r=np.random.default_rng(112+k);ns=dict(globals(),r=r);import textwrap;exec(textwrap.dedent(LAY),ns);lay,circ=ns['lay'],ns['circ']
    if k==2:
        C=np.ones((H,W,3))*hexc('#f4b9a6')
        def arch(cx,b,w,h): return np.minimum(np.where(yy<(b*H-h+w),w-np.hypot(xx-cx*W,yy-(b*H-h+w)),w-np.abs(xx-cx*W)),b*H-yy)
        C=lay(C,circ(.70,.24,150),'#f6efe0',22)
        for w,h,c in((330,760,'#1f3fae'),(250,680,'#f5b52a'),(170,600,'#e8472e'),(90,520,'#123026')): C=lay(C,arch(.44,.93,w,h),c,24)
        C=lay(C,(Y-.90)*H,'#f6efe0',22);C=lay(C,arch(.84,1.1,90,520),'#123026',22)
    else:
        C=np.ones((H,W,3))*hexc('#123f3a')
        def leaf(cx,cy,L,w,a): u=(xx-cx*W)*np.cos(a)+(yy-cy*H)*np.sin(a);v=-(xx-cx*W)*np.sin(a)+(yy-cy*H)*np.cos(a);t=np.clip(u/L+.5,0,1);return np.minimum(w*np.sin(np.pi*t)**.75-np.abs(v),(L/2-np.abs(u))*.6)
        C=lay(C,circ(.56,.42,350),'#f4e9d6',24)
        for i,(t,c) in enumerate(zip(np.linspace(0,1,7),['#e8472e','#f5b52a','#f6a9b4','#1f6f6a','#f5b52a','#e8472e','#1f3fae'])):
            cy=.90-.66*t;C=lay(C,leaf(.47-.17,cy-.03,360-90*t,62-12*t,.55),c,16);C=lay(C,leaf(.47+.19,cy-.06,360-90*t,62-12*t,np.pi-.55),c if i%2 else '#f6a9b4' if c!='#f6a9b4' else '#e8472e',16)
        C=lay(C,10-np.abs(xx-W*(.475+.02*np.sin(Y*4)))-np.clip(.16-Y,0,1)*900,'#0b201e',12)
    cv=Cv((0,0,0));cv.c=C;return cv.light(.4,.0,weave=0)
n=sys.argv[1];save(globals()[n[:-1]](int(n[-1])),'m_'+n)
