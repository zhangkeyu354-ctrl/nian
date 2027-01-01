import sys; from eng import *
yy,xx=np.mgrid[0:H,0:W].astype(float);X=xx/W;Y=yy/H
def xuan(r,c='#efe4cc',gold=0):
    f=noise(r,9,oct=3)*.012+noise(r,380)*.025; C=hexc(c)*(1+f)[...,None]
    fb=np.zeros((H,W),np.float32)
    for i in range(500):
        x,y,a,L=r.uniform(0,W),r.uniform(0,H),r.uniform(0,6.3),r.uniform(15,50);t=np.linspace(0,1,8);b=r.normal(0,8)
        cv2.polylines(fb,[np.int32(np.stack([x+np.cos(a)*L*t,y+np.sin(a)*L*t+b*t*t],1)*8).reshape(-1,1,2)],False,float(r.uniform(.2,1)),1,cv2.LINE_AA,3)
    return np.clip(C+fb[...,None]*.035,0,1)
def leaf(r,dark=0): # gold leaf squares
    C=np.ones((H,W,3))*hexc('#c9973a');s=192
    for j in range(-1,H//s+2):
        for i in range(-1,W//s+2):
            a=r.normal(0,.05);x0,y0=i*s+int(r.normal(0,3)),j*s+int(r.normal(0,3));C[max(0,y0):max(0,y0+s),max(0,x0):max(0,x0+s)]*=1+a
            for q in(y0,): C[max(0,q):max(0,q+4),max(0,x0):max(0,x0+s)]*=1.10
            C[max(0,y0):max(0,y0+s),max(0,x0):max(0,x0+4)]*=1.10
    n=noise(r,60)*.05+noise(r,6,oct=2)*.03+noise(r,500)*.07; C=C*(1+n)[...,None]; wr=sm(1.9,2.6,noise(r,24)+.5*noise(r,200));return np.clip(mix(C,hexc('#7a3a1e'),wr*.7),0,1)
def ink(C,m,c='#15161a',gran=None): m=np.clip(m,0,1);return C*(1-m[...,None])+C*hexc(c)*m[...,None]*.9+hexc(c)*m[...,None]*.1
def wash(r,f,soft=3,rough=10,edge=.35,seed=None):
    """f signed distance(px, inside +) -> ink density w/ pooled edges"""
    f=f+noise(r,40)*rough*.5+noise(r,9,oct=2)*rough*.18;m=sm(-soft,soft,f);return m*(1-edge+edge*np.exp(-np.clip(f,0,None)/9)*1.6)*(1+.18*noise(r,90))*(1+.05*noise(r,3,oct=1))
def sealp(C,x,y,s=58,c='#b3261e',txt='乙'):
    from PIL import Image,ImageDraw,ImageFont
    im=Image.new('L',(s*4,s*4),255);d=ImageDraw.Draw(im);d.text((s*2,s*2),txt,font=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',int(s*3.0)),fill=0,anchor='mm');d.rectangle([10,10,s*4-10,s*4-10],outline=0,width=9)
    a=1-np.array(im.resize((s,s),Image.LANCZOS))/255.; rr=np.random.default_rng(s);a=(1-a)*(1-.5*(rr.random((s,s))>.93));C[y:y+s,x:x+s]=mix(C[y:y+s,x:x+s],hexc(c),a*.92);return C
def shan(k):
    r=np.random.default_rng(200+k);C=xuan(r,'#e6d2a2') if k==0 else leaf(r)*.0+ramp(Y+.04*noise(r,300),[(0,'#123a44'),(.45,'#2f6a6c'),(.8,'#b9c9a8'),(1,'#e6dcb8')])
    d=np.hypot(xx-W*(.74 if k==0 else .28),yy-H*.17);C=mix(C,hexc('#c9382a' if k==0 else '#f5e6b8'),(1-sm(66,69,d))*.95)
    N=7
    for i in range(N):
        t=i/(N-1);base=.30+.56*t;x=np.arange(W);pk=np.zeros(W)
        for j in range(4):
            c=r.uniform(-.05,1.05)*W;wd=r.uniform(60,150)*(1.1-.2*t);hh=r.uniform(.5,1)*(.30-.10*t)*H;pk=np.maximum(pk,hh*np.exp(-np.abs((x-c)/wd)**1.5))
        pk=pk+9*noise(r,60,h=8)[3]+3*noise(r,14,h=8)[3]; top=base*H+60-pk; f=yy-top[None,:]
        m=sm(-1,1,f);dep=np.clip(f/(190+60*t),0,1)
        tex=noise(r,70,ay=2.4)*.10+noise(r,16,ay=3.)*.05
        P=[(0,'#1d5f9a'),(.28,'#2f8fa0'),(.6,'#5fae86'),(.85,'#cdb878'),(1,'#e6d2a2')] if k==0 else [(0,'#0f4a5a'),(.3,'#1f7f7a'),(.6,'#6fae84'),(.9,'#d8cf9c'),(1,'#e9e0bc')]
        c=ramp(dep+tex,P);c=mix(c,hexc('#e6d2a2' if k==0 else '#4f8483'),(1-t)*.42)
        al=m*(1-sm(.62,1.,dep)*.92);C=mix(C,c,al)
        # texture folds (cun) gold + dark contour
        folds=np.exp(-((np.sin(xx/ (26+10*t)+noise(r,120)*2.2+f*.014)+.96)/.05)**2)*m*(1-dep)*sm(4,40,f);C=mix(C,hexc('#123f5c'),folds*.35)
        C=mix(C,hexc('#e8bf58'),np.exp(-(np.abs(f-2)/2.0)**2)*.95)
        if i in(3,5,6):
            for q in range(int(7+5*t)):
                px=r.uniform(.05,.95)*W;py=top[int(px)]+r.uniform(8,50);h_=r.uniform(26,44)*(.7+.5*t)
                cv2.line(C,(int(px),int(py)),(int(px+r.normal(0,3)),int(py-h_)),(.20,.13,.08),3,cv2.LINE_AA)
                for b in range(3): cv2.ellipse(C,(int(px+r.normal(0,6)),int(py-h_*(.55+.27*b))),(int(h_*(.52-.13*b)),int(h_*.15)),0,0,360,tuple(hexc(['#173f35','#1f5a48','#2f7a58'][b])),-1,cv2.LINE_AA)
    mist=sm(.2,1.6,noise(r,300,ax=3.2)+2.2*np.exp(-((Y-.60)/.05)**2)-.8);C=mix(C,hexc('#efe2bf' if k==0 else '#dfe3cc'),mist*.55)
    # boat + water
    if 1:
        wy=sm(.90,.915,Y);rw=np.exp(-((np.sin(yy/7+noise(r,200,ax=3)*2)+1)/.08)**2);C=mix(C,ramp(Y*0+.5,[(0,'#9fc3b0'),(1,'#9fc3b0')]),wy*.75);C=mix(C,hexc('#3f7f80'),wy*rw*.35)
        bx=int(W*.30);by=int(H*.945);cv2.fillPoly(C,[np.int32([[bx-70,by-6],[bx+74,by-8],[bx+50,by+12],[bx-46,by+12]])],tuple(hexc('#4a2414')),cv2.LINE_AA);cv2.ellipse(C,(bx,by-8),(30,20),0,180,360,tuple(hexc('#8a5a2a')),-1,cv2.LINE_AA);cv2.line(C,(bx+48,by-8),(bx+48,by-34),(.12,.1,.1),5,cv2.LINE_AA)
    C=C*(1+.03*noise(r,4,oct=2))[...,None];return sealp(np.clip(C,0,1),W-92,H-100,txt='青')
def he(k):
    r=np.random.default_rng(222+k);C=xuan(r,'#f0e8d6');C=ink(C,np.clip(noise(r,420)*.10+.06,0,1),'#6f7f7a')
    L=[(.30,.30,235,.72,.25),(.74,.46,215,.62,-.3),(.34,.66,190,.55,.15),(.80,.78,150,.5,.2)] if k==0 else [(.68,.36,270,.66,-.2),(.24,.58,200,.6,.3),(.70,.76,170,.5,0)]
    def stem(C,x0,y0,x1,y1,w,a):
        t=np.linspace(0,1,60);px=x0+(x1-x0)*t+np.sin(t*3)*18;py=y0+(y1-y0)*t;m=np.zeros((H,W),np.float32)
        cv2.polylines(m,[np.int32(np.stack([px,py],1)*8).reshape(-1,1,2)],False,1.,w,cv2.LINE_AA,3);m=m*(.7+.3*noise(r,8));return ink(C,cv2.GaussianBlur(m.astype(np.float32),(0,0),.8)*a)
    for (x,y,R,sq,ro) in L: C=stem(C,x*W,y*H,(x+.06*np.sign(.5-x))*W,H*1.02,9,.75)
    fl=[(.66,.20,1.0),(.20,.50,.62)] if k==0 else [(.30,.25,1.15),(.52,.60,.6)]
    for (x,y,s) in fl: C=stem(C,x*W,y*H+40*s,(x+.03)*W,H*1.02,6,.6)
    for (x,y,R,sq,ro) in L[::-1]:
        dx=xx-x*W;dy=yy-y*H;c,s=np.cos(ro),np.sin(ro);u=dx*c+dy*s;v=(-dx*s+dy*c)/sq;d=np.hypot(u,v);th=np.arctan2(v,u)
        ed=R*(1+.07*np.sin(5*th+x*9)+.05*np.sin(9*th+y*20));f=ed-d;w=wash(r,f*.8,5,34,.25);w*=(.62+.45*noise(r,130))*np.where(u+v>0,1.08,.72)
        fly=sm(.2,1.1,noise(r,26,ax=2)+.9*(d/R)-.2);w=w*(1-.35*fly)
        veins=np.exp(-(np.abs(np.sin(th*7+.2*noise(r,80)))/.035/(1+60/(d+10)))**2)*sm(10,40,d)*sm(0,30,f);C=ink(C,np.clip(w,0,1)*.93*(1-.55*veins),'#14181b' if R>160 else '#2a3634');C=mix(C,hexc('#e9e4d0'),np.exp(-(d/15)**2)*.5)
    for (x,y,s) in fl:
        pc=hexc('#d8476a') if k==0 else hexc('#e2604a')
        for a,l,wd in [(-2.75,1,.3),(-.4,1,.3),(-2.35,1.15,.34),(-.8,1.15,.34),(-1.95,1.25,.36),(-1.2,1.25,.36),(-1.57,1.32,.40),(-2.9,.7,.28),(-.25,.7,.28)]:
            R=150*s*l;u=(xx-x*W)*np.cos(a)+(yy-y*H-30*s)*np.sin(a);v=-(xx-x*W)*np.sin(a)+(yy-y*H-30*s)*np.cos(a);t=u/R;wid=R*wd*np.sin(np.pi*np.clip(t,0,1)**.8)**.8
            f=np.where((t>0)&(t<1),wid-np.abs(v),-20);m=sm(-1.5,1.5,f+2*noise(r,20));C=mix(C,hexc('#f8ece0'),m*.95)
            sh=m*(sm(.25,1.,t)*.85+.12)*(1+.2*noise(r,24));C=mix(C,pc,np.clip(sh,0,1));ve=np.exp(-(np.sin(v/ (4.5*s))/.25)**2)*m*t*.22;C=mix(C,hexc('#8a1f3a'),ve);C=mix(C,hexc('#7a1a34'),np.exp(-(f/1.7)**2)*.6)
        C=mix(C,hexc('#d9b23a'),1-sm(15*s,19*s,np.hypot(xx-x*W,(yy-y*H-8*s)*1.5)))
    for i in range(60):
        px,py=r.uniform(0,W),r.uniform(.05,1)*H;R=r.gamma(1.5,2.)+1;cv2.circle(C,(int(px*8),int(py*8)),int(R*8),tuple(hexc('#3a403f')),-1,cv2.LINE_AA,3)
    return sealp(np.clip(C,0,1),60,H-120,txt='荷')
def li(k):
    r=np.random.default_rng(240+k);C=xuan(r,'#e9e2cd') if k==0 else ramp(.5+.16*noise(r,300)+.2*(Y-.5),[(0,'#0d2b33'),(.5,'#17505a'),(1,'#3f8a86')])*(1+.03*noise(r,5,oct=2))[...,None]
    if k==0: C=ink(C,np.clip(.10+.16*noise(r,260,ax=2),0,.6),'#4f7f80')
    rp=np.zeros((H,W))
    for cx,cy in([(.35,.35),(.72,.70)] if k==0 else [(.6,.3),(.3,.75)]):
        d=np.hypot(xx-cx*W,(yy-cy*H)*1.25);rp+=np.exp(-((np.sin(d/23+noise(r,300)*.8)+1)/.05)**2)*np.exp(-d/330)
    C=mix(C,hexc('#36686a') if k==0 else hexc('#bfe0d4'),np.clip(rp,0,1)*.35)
    def fish(C,cx,cy,L,a0,bend,pat):
        n=160;t=np.linspace(0,1,n);ang=a0+bend*np.sin(t*np.pi*1.25);ds=L/n;px=cx+np.cumsum(np.cos(ang))*ds;py=cy+np.cumsum(np.sin(ang))*ds
        # coords map
        pad=int(L*.55);x0,x1=max(0,int(px.min()-pad)),min(W,int(px.max()+pad));y0,y1=max(0,int(py.min()-pad)),min(H,int(py.max()+pad));gx,gy=xx[y0:y1:1,x0:x1],yy[y0:y1,x0:x1]
        best=np.full(gx.shape,1e9);bt=np.zeros(gx.shape);bv=np.zeros(gx.shape)
        for i in range(0,n,2):
            dx=gx-px[i];dy=gy-py[i];d=dx*dx+dy*dy;m=d<best;best=np.where(m,d,best);bt=np.where(m,t[i]+0*d,bt);bv=np.where(m,-dx*np.sin(ang[i])+dy*np.cos(ang[i]),bv)
        u=(gx-px[-1])*np.cos(ang[-1])+(gy-py[-1])*np.sin(ang[-1])
        wd=L*np.interp(bt,[0,.05,.16,.32,.55,.8,.95,1],[.028,.07,.105,.118,.10,.055,.03,.03]);f=wd-np.sqrt(best)
        S=C[y0:y1,x0:x1].copy()
        shd=gaussian_filter(sm(-2,2,np.roll(np.roll(f,34,0),22,1)),9);S*= (1-.34*shd)[...,None]
        # fins
        def fin(S,i,side,ln,an,c,al=.8,k_=1.6):
            ox=px[i]-np.sin(ang[i])*side*L*.07;oy=py[i]+np.cos(ang[i])*side*L*.07;A=ang[i]+an*side;U=(gx-ox)*np.cos(A)+(gy-oy)*np.sin(A);V=-(gx-ox)*np.sin(A)+(gy-oy)*np.cos(A);T=U/(ln*L);w=ln*L*.5*np.clip(T,0,1)**.7
            g=np.where((T>0),np.minimum(w-np.abs(V),(1-T-.12*np.cos(V/ (ln*L)*9))*ln*L*.6),-9);m=sm(-1,1.5,g);ray=.5+.5*np.sin(np.arctan2(V,U+8)*38);return mix(S,hexc(c),m*al*(.45+.45*ray)*(1-.45*np.clip(T,0,1)))
        for sd in(-1,1):S=fin(S,int(n*.2),sd,.20,.95,'#f6efe0' if pat!=2 else '#2a2c33');S=fin(S,int(n*.55),sd,.12,.8,'#f6efe0' if pat!=2 else '#2a2c33')
        for an in(-.42,-.1,.28): 
            A=ang[-1]+an;U=(gx-px[-4])*np.cos(A)+(gy-py[-4])*np.sin(A);V=-(gx-px[-4])*np.sin(A)+(gy-py[-4])*np.cos(A);T=U/(L*.30);w=L*.075*np.sin(np.pi*np.clip(T,0,1)**.6)**.8;g=np.where((T>0)&(T<1),w-np.abs(V),-9);m=sm(-1,1.5,g);S=mix(S,hexc('#f4e6d6' if pat!=2 else '#33353d'),m*(.85-.5*np.clip(T,0,1))*(.7+.3*np.sin(V/2.4)))
        m=sm(-1.2,1.2,f);v=bv/(wd+1e-6);body=ramp(1-np.abs(v)**2*.55+.0*v,[(0,'#b9a48c'),(.5,'#eadfcb'),(1,'#fffaf0')]) if pat!=2 else ramp(1-np.abs(v)**2*.8,[(0,'#0e1014'),(.6,'#22252c'),(1,'#4a4f58')])
        nz=noise(r,L*.20,oct=3)[y0:y1,x0:x1]
        if pat!=2: q=sm(-.05,.25,nz+.45*np.cos(bt*15+pat)*1.3+.1-.6*(bt>.9));col=mix(hexc('#e2421f'),hexc('#b81f14'),np.clip(np.abs(v)*1.0,0,1));body=mix(body,col,q)
        else: q=sm(.55,.8,nz+.3);body=mix(body,hexc('#e2902a'),q*.9)
        sc=np.clip(np.cos(bt*L/5.2*1.2)*np.cos(v*9+(np.floor(bt*L/5.2*1.2/np.pi)%2)*np.pi/2),0,1);body*= (1-.10*sc*(bt>.2))[...,None];S=mix(S,body,m);S=mix(S,hexc('#3a2420'),np.exp(-(f/1.5)**2)*.55)
        S=mix(S,hexc('#fffdf5' if pat!=2 else '#8d949c'),np.exp(-(v/.10)**2)*m*np.sin(np.pi*np.clip((bt-.15)/.7,0,1))*.28)
        for sd in(-1,1):
            i=int(n*.07);ex=px[i]-np.sin(ang[i])*sd*L*.052;ey=py[i]+np.cos(ang[i])*sd*L*.052;d=np.hypot(gx-ex,gy-ey);S=mix(S,hexc('#14110f'),1-sm(L*.013,L*.017,d));S=mix(S,hexc('#ffffff'),1-sm(L*.003,L*.006,np.hypot(gx-ex+2,gy-ey+2)))
        C[y0:y1,x0:x1]=S;return C
    F=[(.70,.10,600,2.0,.85,0),(.27,.93,560,-1.2,.85,2)] if k==0 else [(.30,.12,560,1.2,.9,1),(.78,.88,470,-1.9,.8,5),(.16,.66,330,.1,-.8,2)]
    for a in F: C=fish(C,a[0]*W,a[1]*H,a[2],a[3],a[4],a[5])
    for i in range(7 if k==0 else 9): # lily pads/petals
        x,y=(r.choice([r.uniform(.02,.14),r.uniform(.86,.98)]))*W,r.uniform(.24,.97)*H;R=r.uniform(36,70);d=np.hypot(xx-x,(yy-y)*1.15);th=np.arctan2(yy-y,xx-x);f=np.where(np.abs(((th-i)+np.pi)%(2*np.pi)-np.pi)<.22,-5,R-d);m=sm(-1.5,1.5,f)
        C*=(1-.2*gaussian_filter(np.roll(m,14,0),7)*(1-m))[...,None];C=mix(C,mix(hexc('#2f6b4f'),hexc('#8fb56a'),np.clip(d/R*.6+.2*noise(r,30),0,1)),m*.95);C=mix(C,hexc('#dfe3a8'),np.exp(-(np.sin(th*6)/.06)**2)*m*.3)
    return sealp(np.clip(C,0,1),W-110,60,txt='鱼')
def po(k):
    r=np.random.default_rng(262+k);C=leaf(r) if k==0 else xuan(r,'#f2ebdc')
    a=noise(r,420,oct=3);b=noise(r,420,oct=3);f=noise(r,520,oct=6,pers=.48)
    f=map_coordinates(f,[np.clip(yy+a*190,0,H-1),np.clip(xx+b*190,0,W-1)],order=1)
    shape=1.15-((X-.52)/.44)**2*1.1-((Y-(.55+.0*k))/.36)**2*1.0 if k==0 else 1.1-((X-.5-.3*(Y-.5))/.30)**2-((Y-.5)/.48)**4
    g=f*.62+shape*1.05-.62;m=sm(-.02,.05,g)
    den=np.clip(.35+g*.75+.25*noise(r,120),0,1)
    P=[(0,'#2f7f8a'),(.25,'#14506e'),(.5,'#10284a'),(.8,'#0b1020'),(1,'#07080d')] if k==0 else [(0,'#c9c4b8'),(.2,'#8f8f8a'),(.5,'#4a4c4e'),(.75,'#1c1d20'),(1,'#0c0c0e')]
    c=ramp(den,P);cells=map_coordinates(noise(r,90,oct=5),[np.clip(yy+b*160,0,H-1),np.clip(xx+a*160,0,W-1)],order=1);c=mix(c,hexc('#39b3a0' if k==0 else '#d8d2c4'),sm(.5,1.4,cells+a)*.55);rim=np.exp(-(g/.035)**2)
    C=mix(C,c,m*.97);C=mix(C,hexc('#071018' if k==0 else '#2a2a2c'),rim*.6)
    v=np.exp(-(np.abs(map_coordinates(noise(r,260,oct=5),[np.clip(yy+b*90,0,H-1),np.clip(xx+a*90,0,W-1)],order=1))/.018)**2)*m;C=mix(C,hexc('#f0c658' if k==0 else '#c23a22'),v*(.95 if k==0 else .0))
    if k==0:
        q=sm(1.5,1.7,cells*.6+noise(r,220))*m;C=mix(C,hexc('#d23a22'),q*.9)
    else:
        d=np.hypot(xx-W*.69,yy-H*.24);C=mix(C,hexc('#cf2f1e')*(1+.05*noise(r,30))[...,None],(1-sm(92,98,d+5*noise(r,40)))*.96)
    for i in range(260):
        an=r.uniform(0,6.28);q=r.uniform(.3,.95);px=W*.5+np.cos(an)*q*W*.55;py=H*.52+np.sin(an)*q*H*.5;R=r.gamma(1.1,3)+.8
        c_=hexc(r.choice(['#0b1020','#0b1020','#f0c658','#d23a22'] if k==0 else ['#1a1a1c','#1a1a1c','#6a6a68','#cf2f1e']));cv2.circle(C,(int(px*8),int(py*8)),int(R*8),tuple(c_),-1,cv2.LINE_AA,3)
    cv=Cv((0,0,0));cv.c=np.clip(C,0,1);cv.z=(m*1.2+gaussian_filter(den,2)*3*m+v*1.2).astype(np.float32);return sealp(cv.light(.9,.06,weave=0),60,60,txt='墨')
def mei(k):
    r=np.random.default_rng(285+k);C=ramp(Y*.9+.05*noise(r,300),[(0,'#16243f'),(.5,'#2f4a6c'),(1,'#8ea7ac')]) if k==0 else leaf(r)
    if k==0: C*=(1+.03*noise(r,5,oct=2))[...,None]
    d=np.hypot(xx-W*.60,yy-H*.33);C=mix(C,mix(hexc('#f7edcf'),hexc('#e2cf9f'),sm(-.5,1.5,noise(r,120))),1-sm(268,272,d)) if k==0 else mix(C,hexc('#c7341f')*(1+.04*noise(r,40))[...,None],(1-sm(228,231,np.hypot(xx-W*.36,yy-H*.34))))
    if k==0: C=mix(C,hexc('#f7edcf'),np.exp(-np.clip(d-270,0,None)/70)*.28*(d>270))
    M=np.zeros((H,W),np.float32);tips=[]
    def br(x,y,a,w,L,dep):
        P=[(x,y)];n=int(L/14);ww=[w]
        for i in range(n):
            a+=r.normal(0,.13);
            if r.random()<.14: a+=r.choice([-1,1])*r.uniform(.25,.55)
            x+=np.cos(a)*14;y+=np.sin(a)*14;w_=w*(1-.72*(i+1)/n);P.append((x,y));ww.append(w_)
            if dep<3 and r.random()<(.16 if dep else .12) and i>2: br(x,y,a+r.choice([-1,1])*r.uniform(.5,1.05),w_*.66,L*r.uniform(.35,.6),dep+1)
            if w_<11 and r.random()<.5: tips.append((x+r.normal(0,8),y+r.normal(0,8),a))
        for i in range(len(P)-1): cv2.line(M,tuple(int(v*8) for v in P[i]),tuple(int(v*8) for v in P[i+1]),float(1.),max(3,int(ww[i]*(1+r.normal(0,.10)))),cv2.LINE_AA,3)
        tips.append((x,y,a))
    if k==0: br(-20,H*.93,-.72,46,1050,0);br(W*.02,H*.70,-.55,20,520,1)
    else: br(W+20,H*.98,-2.25,50,1080,0);br(W*1.0,H*.55,-2.7,20,560,1)
    fb=sm(.9,1.7,noise(r,10,ax=3)+.6*noise(r,60));Mm=M*(1-.5*fb);C=mix(C,mix(hexc('#17120f'),hexc('#5a4636'),np.clip(.35+.3*noise(r,18),0,1)),Mm);hl=np.clip(M-np.roll(np.roll(M,5,0),3,1),0,1);C=mix(C,hexc('#c9b79a' if k==0 else '#e8c878'),hl*.35)
    r.shuffle(tips);used=[]
    for (x,y,a) in tips:
        if any(np.hypot(x-u[0],y-u[1])<30 for u in used) or len(used)>95: continue
        used.append((x,y));R=r.uniform(15,31);pc=[hexc('#d1283a'),hexc('#ee6a72'),hexc('#8a1224')] if k==0 else [hexc('#f7f0e4'),hexc('#ffffff'),hexc('#d9c4b4')]
        x0,x1,y0,y1=int(max(0,x-R*2.4)),int(min(W,x+R*2.4)),int(max(0,y-R*2.4)),int(min(H,y+R*2.4))
        if x1-x0<6 or y1-y0<6: continue
        gx,gy=xx[y0:y1,x0:x1],yy[y0:y1,x0:x1];S=C[y0:y1,x0:x1];o=r.uniform(0,6)
        if r.random()<.3: d=np.hypot(gx-x,gy-y);S=mix(S,pc[0],1-sm(R*.5-1,R*.5+1,d));S=mix(S,pc[1],np.exp(-(np.hypot(gx-x+R*.15,gy-y+R*.15)/(R*.25))**2)*.7)
        else:
            sq=r.uniform(.7,1)
            for j in range(5):
                an=o+j*1.2566;d=np.hypot(gx-x-np.cos(an)*R*.66,gy-y-np.sin(an)*R*.66*sq);m=1-sm(R*.56-1.2,R*.56+.8,d);S*=(1-.22*(1-sm(R*.56,R*.56+5,d))*(1-m))[...,None];S=mix(S,mix(pc[1],pc[0],np.clip(1.25-np.hypot(gx-x,gy-y)/R*.75,0,1)),m);S=mix(S,pc[2],np.exp(-((d-R*.56)/1.2)**2)*.45)
            for j in range(11): an=r.uniform(0,6.3);q=R*r.uniform(.3,.62);e=(int((x+np.cos(an)*q-x0)*8),int((y+np.sin(an)*q*sq-y0)*8));S=S.copy();cv2.line(S,(int((x-x0)*8),int((y-y0)*8)),e,tuple(hexc('#f6dd8a' if k==0 else '#c23a2a')),1,cv2.LINE_AA,3);cv2.circle(S,e,14,tuple(hexc('#f3c64a' if k==0 else '#d8a02a')),-1,cv2.LINE_AA,3)
        C[y0:y1,x0:x1]=S
    return sealp(np.clip(C,0,1),W-110 if k==0 else 54,H-120,txt='梅')
n=sys.argv[1];save(globals()[n[:-1]](int(n[-1])),'s4_'+n)
