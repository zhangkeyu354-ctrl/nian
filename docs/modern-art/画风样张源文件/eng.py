import numpy as np, cv2
from scipy.ndimage import gaussian_filter, map_coordinates
W,H=960,1200
def hexc(s): s=s.lstrip('#'); return np.array([int(s[i:i+2],16) for i in (0,2,4)],float)/255
def mix(a,b,t): 
    t=np.asarray(t); t=t[...,None] if t.ndim else t
    return np.asarray(a)*(1-t)+np.asarray(b)*t
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def noise(r,scale,w=W,h=H,oct=5,pers=.5,ax=1.,ay=1.):
    o=np.zeros((h,w),np.float32);a=1;tot=0
    for k in range(oct):
        s=scale/2**k
        gw,gh=max(4,int(w/(s*ax))+4),max(4,int(h/(s*ay))+4)
        g=r.normal(size=(gh,gw)).astype(np.float32)
        M=np.float32([[s*ax,0,-s*ax*(1+r.random())],[0,s*ay,-s*ay*(1+r.random())]])
        o+=a*cv2.warpAffine(g,M,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
        tot+=a*a;a*=pers
        if s<2:break
    return o/np.sqrt(tot)/.72
def ramp(t,stops):
    t=np.clip(t,0,1);xs=[s[0] for s in stops];cs=np.array([hexc(s[1]) for s in stops])
    return np.stack([np.interp(t,xs,cs[:,i]) for i in range(3)],-1)
class Cv:
    def __init__(s,base,w=W,h=H):
        s.c=np.ones((h,w,3),np.float32)*np.asarray(base,np.float32); s.z=np.zeros((h,w),np.float32); s.w=w;s.h=h
    def stroke(s,pts,width,col,r,load=1.,jit=.035,dry=.0,z=1.,taper=.3,n=None):
        """one bristle-brush stroke. pts Nx2"""
        pts=np.asarray(pts,np.float32); d=np.gradient(pts,axis=0); d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-6
        nx=np.stack([-d[:,1],d[:,0]],1); L=len(pts)
        n=n or max(3,int(width/1.5)); col=np.asarray(col,float)
        t=np.linspace(0,1,L); prof=np.minimum(1,np.minimum(t/.12+.55,(1-t)/max(taper,.01)+.35))
        lk=.35+.9*float(np.mean(col)); jit=jit*lk; base=r.normal(0,jit*.7,3); order=r.permutation(n); wob=np.cumsum(r.normal(0,1,n))*.25; wob-=wob.mean(); wob/=max(1,np.abs(wob).max())
        for i in order:
            v=(i+.5)/n*2-1
            p=pts+nx*(v*width/2*prof)[:,None]
            a=int(L*max(0,r.normal(0,.05))); b=L-int(L*abs(r.normal(0,.10+.25*dry)))
            if b-a<2: continue
            cc=np.clip(col+base+wob[i]*jit*1.8+r.normal(0,jit*.35),0,1)
            ridge=(.45+.55*abs(v)**3+r.normal(0,.22))*load*z
            q=np.round(p[a:b]*8).astype(np.int32).reshape(-1,1,2); th=max(1,int(round(width/n*1.7)))
            if dry and r.random()<dry*.6: 
                m=(a+b)//2; q=q[:max(2,m-a)]
            cv2.polylines(s.c,[q],False,cc.tolist(),th,cv2.LINE_AA,3)
            cv2.polylines(s.z,[q],False,float(ridge),th,cv2.LINE_AA,3)
    def light(s,bump=1.6,spec=.10,weave=.25,r=None,amb=.0,ang=(-.55,-.7)):
        z=gaussian_filter(s.z,.7)*1.0
        if weave:
            y,x=np.mgrid[0:s.h,0:s.w]; wv=(np.sin(x*2*np.pi/4.2)*np.sin(y*2*np.pi/4.2)); z=z+wv*weave*.12
        z=(z*bump).astype(float); gx=cv2.Sobel(z,cv2.CV_64F,1,0,ksize=3)/8*2; gy=cv2.Sobel(z,cv2.CV_64F,0,1,ksize=3)/8*2
        nz=1/np.sqrt(1+gx**2+gy**2); nxn,ny=-gx*nz,-gy*nz
        l=np.array([ang[0],ang[1],.62]);l/=np.linalg.norm(l); d=(nxn*l[0]+ny*l[1]+nz*l[2])/l[2]
        h=l+np.array([0,0,1]);h/=np.linalg.norm(h); sp=np.clip(nxn*h[0]+ny*h[1]+nz*h[2],0,1)**60; s0=h[2]**60
        c=s.c*np.clip(1+(d-1)*.85,.35,1.6)[...,None]+((sp-s0)*spec*3).clip(0)[...,None]
        return np.clip(c,0,1)
def save(c,name): cv2.imwrite(f'out/{name}.png',(np.clip(c,0,1)[...,::-1]*255+.5).astype(np.uint8))
def paint(ref,ang,r,sizes=((70,1.),(36,1.),(18,.9),(9,.6)),detail=None,jit=.03,length=5.,under=None,curv=True,thr=.05,z=1.,sat=1.06):
    """layered stroke rendering of ref, following angle field"""
    h,w=ref.shape[:2]; g=ref.mean(-1,keepdims=True); ref=np.clip(g+(ref-g)*sat,0,1)
    cv=Cv(under if under is not None else ref.mean((0,1))*.8,w,h)
    for k,(R,den) in enumerate(sizes):
        b=np.stack([gaussian_filter(ref[...,i],R*.22) for i in range(3)],-1)
        step=R*.62/np.sqrt(den); gy,gx=np.mgrid[0:h+step:step,0:w+step:step]
        P=np.stack([gx.ravel(),gy.ravel()],1)+r.normal(0,step*.35,(gx.size,2)); r.shuffle(P)
        cur=np.stack([gaussian_filter(cv.c[...,i],R*.25) for i in range(3)],-1) if k else None
        err=np.linalg.norm(b-cur,axis=-1) if k else None
        for x,y in P:
            xi,yi=int(np.clip(x,0,w-1)),int(np.clip(y,0,h-1))
            dd=detail[yi,xi] if detail is not None else .5
            if k and err[yi,xi]<thr*(1.5-dd) and r.random()>.10: continue
            if k>=2 and r.random()>.35+dd: continue
            col=b[yi,xi]; n=7; st=R*length*r.uniform(.6,1.15)/n; half=[]
            for sg in(-1,1):
                px,py=x,y;L=[]
                for q in range(n//2+1):
                    a=ang[int(np.clip(py,0,h-1)),int(np.clip(px,0,w-1))]; px+=sg*np.cos(a)*st;py+=sg*np.sin(a)*st
                    ci=b[int(np.clip(py,0,h-1)),int(np.clip(px,0,w-1))]
                    if np.abs(ci-col).sum()>.34: break
                    L.append((px,py))
                half.append(L)
            pts=half[0][::-1]+[(x,y)]+half[1]
            if len(pts)<3: pts=[(x-np.cos(ang[yi,xi])*R*.5,y-np.sin(ang[yi,xi])*R*.5),(x,y),(x+np.cos(ang[yi,xi])*R*.5,y+np.sin(ang[yi,xi])*R*.5)]
            # subdiv
            pts=np.array(pts); t=np.linspace(0,len(pts)-1,14); pts=np.stack([np.interp(t,range(len(pts)),pts[:,0]),np.interp(t,range(len(pts)),pts[:,1])],1)
            cv.stroke(pts,R*r.uniform(.75,1.15),col,r,jit=jit,dry=r.random()*.5,z=z*(.6+.5*col.mean()*1.6)*(1.1 if R<40 else .8))
    return cv
