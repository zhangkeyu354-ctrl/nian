import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from lib3 import *
what,out,q=sys.argv[1],sys.argv[2],float(sys.argv[3]); S=64
RED=lin('#8f1429'); SH=(1,.45,.42)
def suns():
    world((.55,.42,.5),.28); light('SUN',(-3,-6,7),(0,0,0),3.2,(1,.88,.74),.12); light('SUN',(5,-6,2),(0,0,0),.7,(.75,.7,1),.3)
def rod(x,y,z,r,l,mat,ax='x'):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=l,location=(x,y,z),rotation=(0,math.pi/2,0) if ax=='x' else (0,0,0),vertices=32); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o
def fringe(pts,mat,l=.16,r=.009):
    """沿曲线垂一排流苏线"""
    V=[];F=[]
    for k,(x,y,z) in enumerate(pts):
        ll=l*(1+.05*math.sin(k*2.3)); b=len(V)
        for zz,rr in((0,r),(-ll*.9,r*1.15),(-ll,r*.5)):
            for a in range(6): V.append((x+rr*math.cos(a*math.pi/3),y+rr*math.sin(a*math.pi/3),z+zz))
        for t in range(2):
            for a in range(6): F.append((b+t*6+a,b+t*6+(a+1)%6,b+t*6+6+(a+1)%6,b+t*6+6+a))
    me=bpy.data.meshes.new('f'); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new('f',me); bpy.context.collection.objects.link(o); me.materials.append(mat)
if what=='curtain':   # 一整幅可左右拼接的大幕：宽 3 高 4，底边金流苏
    W,H=3,4; s=reset(int(900*q),int(1200*q),S,True); suns(); g=velvet('r',RED,SH,.8); go_=metal((.85,.55,.2),.5)
    x=np.linspace(-1.5*W,1.5*W,2700); z=np.linspace(0,H+.3,50); X,Z=np.meshgrid(x,z); u=(X/W)%1
    f=folds(u,11,9); f2=folds(u,5,9)
    k=Z/H; Y=.16*(f*(.75+.25*k)+.18*f2*(1-k)); 
    grid('c',X,Y,Z+.17,g)
    # 底边金边和流苏
    zz=np.linspace(.17,.29,4); X2,Z2=np.meshgrid(x,zz); Y2=.16*(folds((X2/W)%1,11,9)*.75+.18*folds((X2/W)%1,5,9))-.012; grid('hem',X2,Y2,Z2,go_)
    xs=np.linspace(-1.5*W,1.5*W,1000); ys=.16*(folds((xs/W)%1,11,9)*.75+.18*folds((xs/W)%1,5,9)); fringe(list(zip(xs,ys,[.18]*len(xs))),go_,.17,.008)
    cam((0,-10,H/2),(0,0,H/2),ortho=H)
elif what=='drape':   # 左侧束起的边幕：宽 1.5 高 5
    W,H=1.5,5; s=reset(int(360*q),int(1200*q),S,True); suns(); g=velvet('r',RED,SH,.8); go_=metal((.85,.55,.2),.38)
    tie=1.75; z=np.linspace(0,H+.2,220); U=np.linspace(0,1,700)
    def width(z):
        up=.40+(1.12-.40)*(1-np.exp(-np.maximum(z-tie,0)*.95))*1.02; lo=.40+(.74-.40)*(1-np.exp(-np.maximum(tie-z,0)*2.2)); return np.where(z>tie,up,lo)
    UU,ZZ=np.meshgrid(U,z); w=width(ZZ); X=UU*w; 
    f=folds(UU*.93+.03,21,8); Y=f*(.055+.085*w)-.28*np.sin(np.pi*UU)*(1-w*.5)
    # 束口上方的布垂出弧度
    Zz=ZZ-.10*UU*np.exp(-((ZZ-tie-.35)/.5)**2)
    grid('d',X,Y,Zz,g)
    # 金边：内侧卷边
    zi=z; wi=width(z); XE=np.stack([wi-.045,wi+.004],1); yy=folds(np.array([[.96,.93+.03]]),21,8)
    YE=np.stack([yy[0,0]*(.055+.085*wi),yy[0,1]*(.055+.085*wi)],1)-.03; ZE=np.stack([zi-.10*np.exp(-((zi-tie-.35)/.5)**2)]*2,1); grid('edge',XE,YE,ZE,go_)
    # 束绳与流苏
    for dz,r in((0,.034),(.075,.034)):
        th=np.linspace(-.35,1.35,60); cu=bpy.data.curves.new('rope','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=5; sp=cu.splines.new('POLY'); sp.points.add(59)
        for i,t in enumerate(th): sp.points[i].co=(t*.36,-.40-.10*math.sin(math.pi*min(1,max(0,t))),tie+dz-.10*math.sin(math.pi*min(1,max(0,t)))+.03*t,1)
        o=bpy.data.objects.new('rope',cu); bpy.context.collection.objects.link(o); cu.materials.append(go_)
    for tx,tz in((.20,tie-.16),(.29,tie-.24)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.058,location=(tx,-.56,tz)); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(go_)
        P=[(tx+.05*math.cos(a)*rr,-.56+.05*math.sin(a)*rr,tz-.05) for rr in(.5,1) for a in np.linspace(0,6.28,18)]; fringe(P,go_,.30,.011)
    fz=0
    cam((W/2,-10,H/2),(W/2,0,H/2),ortho=H)
elif what=='swag':    # 檐口 + 垂花幕，横向可拼：宽 2 高 1.35
    W,H=2,1.3; s=reset(int(560*q),int(364*q),96,True); suns(); g=velvet('r',RED,SH,.8); go_=metal((.85,.55,.2),.4); gs=metal((.9,.62,.26),.22); bulb=emit((1,.74,.36),3.2)
    top=0
    for k in(-2,-1,0,1,2):
        x0=k*W-W/2
        sN,tN=160,160; ss=np.linspace(0,1,sN); tt=np.linspace(0,1,tN); SS,TT=np.meshgrid(ss,tt)
        dip=(4*SS*(1-SS))**.85; Dp=.30+.50*TT; Z=-.20-.62*TT*dip-.07*TT; X=x0+W*SS
        Y=-.10-.16*np.sin(np.pi*SS)**.7*np.sin(np.pi*(TT*.85+.08))-.045*np.sin(2*np.pi*(5.2*TT**1.15+.25*np.cos(2*np.pi*SS)))*(.25+.75*np.sin(np.pi*SS)**.6)
        grid('s',X,Y,Z,g)
        ex=x0+W*ss; ez=Z[-1]; ey=Y[-1]; 
        grid('trim',np.stack([ex,ex]),np.stack([ey-.02,ey-.02]),np.stack([ez+.045,ez-.005]),go_)
        n=150; si=np.linspace(0,1,n); fringe(list(zip(x0+W*si,np.interp(si,ss,ey)-.01,np.interp(si,ss,ez))),go_,.115,.0085)
        # 两幅之间的垂尾
        jx=np.linspace(-.15,.15,120); jz=np.linspace(0,1,40); JX,JZ=np.meshgrid(jx,jz); jy=-.30+.05*np.cos(JX/.15*np.pi*2.5); zb=-.62-.10*np.cos(JX/.15*np.pi/2); grid('j',x0+JX*(.75+.3*JZ),jy,-.17+(zb+.17)*JZ,g)
        zb1=-.62-.10*np.cos(jx/.15*np.pi/2); jj=-.30+.05*np.cos(jx/.15*np.pi*2.5); fringe(list(zip((x0+jx*1.05)[::4],jj[::4]-.01,zb1[::4])),go_,.10,.0085)
        for i in range(8):
            bx=x0+W*(i+.5)/8; bpy.ops.mesh.primitive_uv_sphere_add(radius=.036,location=(bx,-.44,-.105)); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(bulb)
            bpy.ops.mesh.primitive_torus_add(major_radius=.047,minor_radius=.012,location=(bx,-.41,-.105),rotation=(math.pi/2,0,0)); bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(gs)
    L=5*W+2
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-.2,-.105)); o=bpy.context.object; o.scale=(L,.4,.16); o.data.materials.append(velvet('box',lin('#5a0f22'),SH,.2,.4))
    for z,r in((-.012,.026),(-.198,.022),(-.232,.012)): rod(0,-.41,z,r,L,gs)
    cam((0,-10,-H/2),(0,0,-H/2),ortho=W)
elif what=='apron':   # 台口：木台沿 + 金线 + 贝壳脚灯，横向可拼：宽 2 高 .42
    W,H=2,.44; s=reset(int(560*q),int(124*q),96,True); suns(); gs=metal((.9,.62,.26),.25); wd=velvet('w',lin('#5d2c1a'),(1,.7,.5),.1,.35,.05); dk=velvet('w2',lin('#3b1626'),SH,.2,.45,.05); bulb=emit((1,.76,.4),4)
    L=5*W+2
    def box(z,h,y,m,bev=.02):
        bpy.ops.mesh.primitive_cube_add(size=1,location=(0,y,z)); o=bpy.context.object; o.scale=(L,.3,h); bpy.ops.object.transform_apply(location=False,scale=True); mm=o.modifiers.new('b','BEVEL'); mm.width=bev; mm.segments=4; o.data.materials.append(m)
    box(.235,.055,-.06,wd); box(.10,.24,0,dk,.005); rod(0,-.16,.195,.013,L,gs); rod(0,-.16,.02,.018,L,gs)
    for i in range(-10,11):
        x=i*W/4+W/8
        # 贝壳灯罩：半球壳朝观众这面是金属
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.085,location=(x,-.12,.262),segments=48,ring_count=24); o=bpy.context.object; o.scale=(1.15,.7,1.05); bpy.ops.object.shade_smooth(); o.data.materials.append(gs)
        for v in o.data.vertices:
            a=math.atan2(v.co.x,v.co.z); rr=1+.05*math.cos(a*14); v.co.x*=rr; v.co.z*=rr
            if v.co.z<-.0: v.co.z=0
        light('POINT',(x,.12,.36),(0,0,0),.6,(1,.7,.35),.05)
    cam((0,-10,H/2),(0,0,H/2),ortho=W)
go(out)
