"""第一类接触：物品画稿。每件东西是一摞色块（后画的在上面），画框 100x100，y 向下。
C 圆滑闭合形（点后加 ! 是尖角），P 直边形，E 椭圆，S 线条（粗细可变），M 左右对称复制。"""
import math
from shapely.geometry import Polygon, LineString, Point
from shapely import affinity
from shapely.ops import unary_union

def _pts(s):
    out=[]
    for t in s.split():
        c=t.endswith('!'); x,y=t.rstrip('!').split(','); out.append((float(x),float(y),c))
    return out

def _spline(p, closed, n=10):
    N=len(p); out=[]
    for i in range(N if closed else N-1):
        a,b=p[i],p[(i+1)%N]
        z=p[(i-1)%N] if (closed or i>0) else a
        d=p[(i+2)%N] if (closed or i+2<N) else b
        k=.5
        t1=(0,0) if a[2] else ((b[0]-z[0])*k,(b[1]-z[1])*k)
        t2=(0,0) if b[2] else ((d[0]-a[0])*k,(d[1]-a[1])*k)
        L=math.hypot(b[0]-a[0],b[1]-a[1])
        def lim(t):
            l=math.hypot(*t); m=1.25*L
            return t if l<=m or l==0 else (t[0]*m/l,t[1]*m/l)
        t1,t2=lim(t1),lim(t2)
        for j in range(n):
            u=j/n; h1=2*u**3-3*u*u+1; h2=u**3-2*u*u+u; h3=-2*u**3+3*u*u; h4=u**3-u*u
            out.append((h1*a[0]+h2*t1[0]+h3*b[0]+h4*t2[0], h1*a[1]+h2*t1[1]+h3*b[1]+h4*t2[1]))
    if not closed: out.append(p[-1][:2])
    return out

def C(c,s): return (c, Polygon(_spline(_pts(s),True)).buffer(0))
def P(c,s,r=.8): return (c, Polygon([q[:2] for q in _pts(s)]).buffer(0).buffer(-r).buffer(r*2).buffer(-r))
def E(c,x,y,rx,ry=None,rot=0):
    g=affinity.scale(Point(0,0).buffer(1,32),rx,ry or rx)
    return (c, affinity.translate(affinity.rotate(g,rot,origin=(0,0)),x,y))
def S(c,s,w=3,w2=None):
    l=_spline(_pts(s),False)
    if w2 is None: return (c, LineString(l).buffer(w/2))
    n=len(l)-1
    parts=[LineString([l[i],l[i+1]]).buffer((w+(w2-w)*i/n)/2) for i in range(n)]
    return (c, unary_union(parts))
def M(*ls):
    out=[]
    for c,g in ls: out+=[(c,g),(c,affinity.scale(g,-1,1,origin=(50,0)))]
    return out
def X(c,a,*bs):
    """从 a 里挖掉 bs"""
    g=a[1]
    for b in bs: g=g.difference(b[1])
    return (c,g)
def I(c,a,b): return (c,a[1].intersection(b[1]))
def R(ls,deg,o=(50,50)): return [(c,affinity.rotate(g,deg,origin=o)) for c,g in ls]
def T(ls,dx=0,dy=0,s=1): return [(c,affinity.translate(affinity.scale(g,s,s,origin=(50,50)),dx,dy)) for c,g in ls]
