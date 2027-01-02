"""彩泥的共用工具：泥料、捏形、灯光。Blender 里 z 朝上，镜头从 -y 看过去。"""
import bpy, math, random
import numpy as np
from mathutils import Vector, noise as mn
COL=dict(G='#f7b52c',R='#e23f2c',B='#2c63cf',T='#22b3a3',W='#fbf0da',N='#55ab45',K='#2b2530',O='#a9663a',D='#6b3f28',A='#f08531',P='#f39b98',L='#9fd3ea',V='#7e4aa0',S='#a49e99',E='#d9934f',F='#9a5f3a',I='#26306b')
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
_m={}
SEED=0
def reset(w,h,ortho,at=(0,0,1),samples=16,tod='day',elev=8):
    """清空，架好镜头和灯。ortho 是画面高度对应几个单位"""
    global _m; _m={}
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; r=sc.render
    r.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; r.resolution_x,r.resolution_y=w,h; r.film_transparent=True; r.image_settings.color_mode='RGBA'; sc.view_settings.view_transform='Standard'; r.use_persistent_data=True
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=ortho*max(w,h)/h; o=bpy.data.objects.new('c',c); e=math.radians(elev); o.location=Vector(at)+Vector((0,-20*math.cos(e),20*math.sin(e))); o.rotation_euler=(math.radians(90)-e,0,0); sc.collection.objects.link(o); sc.camera=o
    T=dict(day=((1,.93,.82),3.9,(.62,.76,1),.52,(-48,0,-38)),dusk=((1,.60,.32),3.5,(.60,.45,.78),.62,(-66,0,-52)),night=((.55,.66,1),1.5,(.16,.20,.52),.75,(-44,0,40)))[tod]
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes['Background']; bg.inputs[0].default_value=(*T[2],1); bg.inputs[1].default_value=T[3]
    l=bpy.data.lights.new('k','SUN'); l.energy=T[1]; l.angle=.16; l.color=T[0]; o=bpy.data.objects.new('k',l); d=Vector((math.sin(math.radians(T[4][2])),-1.0,1.25 if tod!='dusk' else .62)); o.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
    return sc
def mat(c,shine=0,emit=0,finger=1.):
    k=(c,shine,emit,finger)
    if k in _m: return _m[k]
    m=bpy.data.materials.new(str(k)); m.use_nodes=True; nt=m.node_tree; p=nt.nodes['Principled BSDF']; N=nt.nodes.new; L=nt.links.new
    base=lin(COL.get(c,c)); p.inputs['Roughness'].default_value=.12 if shine else .5; p.inputs['Specular IOR Level'].default_value=.6 if shine else .38
    if shine: p.inputs['Coat Weight'].default_value=.6
    else: p.inputs['Subsurface Weight'].default_value=.10; p.inputs['Subsurface Scale'].default_value=.06; p.inputs['Subsurface Radius'].default_value=(1,.5,.35)
    tc=N('ShaderNodeTexCoord'); mp=N('ShaderNodeMapping'); mp.inputs['Location'].default_value=(SEED*.013,SEED*.009,SEED*.011); L(tc.outputs['Object'],mp.inputs[0])
    n1=N('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value=3.2; L(mp.outputs[0],n1.inputs['Vector'])
    mix=N('ShaderNodeMix'); mix.data_type='RGBA'; mix.inputs[6].default_value=[x*.84 for x in base[:3]]+[1]; mix.inputs[7].default_value=[min(1,x*1.10+.004) for x in base[:3]]+[1]; L(n1.outputs[0],mix.inputs[0]); L(mix.outputs[2],p.inputs['Base Color'])
    if emit: p.inputs['Emission Color'].default_value=base; p.inputs['Emission Strength'].default_value=emit
    if finger and not shine:
        # 指纹：一圈圈的细纹，只在几块地方露出来；再加大一点的手捏坑
        w=N('ShaderNodeTexWave'); w.wave_type='RINGS'; w.inputs['Scale'].default_value=9; w.inputs['Distortion'].default_value=5.5; w.inputs['Detail'].default_value=1; w.inputs['Detail Scale'].default_value=.7; L(mp.outputs[0],w.inputs['Vector'])
        n2=N('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=2.3; n2.inputs['Detail'].default_value=0; L(mp.outputs[0],n2.inputs['Vector'])
        r=N('ShaderNodeMapRange'); r.inputs[1].default_value=.50; r.inputs[2].default_value=.64; L(n2.outputs[0],r.inputs[0])
        mu=N('ShaderNodeMath'); mu.operation='MULTIPLY'; L(w.outputs[1],mu.inputs[0]); L(r.outputs[0],mu.inputs[1])
        b1=N('ShaderNodeBump'); b1.inputs['Strength'].default_value=.34*finger; b1.inputs['Distance'].default_value=.02; L(mu.outputs[0],b1.inputs['Height'])
        n3=N('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value=5.5; n3.inputs['Detail'].default_value=1; L(mp.outputs[0],n3.inputs['Vector'])
        b2=N('ShaderNodeBump'); b2.inputs['Strength'].default_value=.5; b2.inputs['Distance'].default_value=.06; L(n3.outputs[0],b2.inputs['Height']); L(b1.outputs[0],b2.inputs['Normal']); L(b2.outputs[0],p.inputs['Normal'])
    _m[k]=m; return m
def obj(V,F,m,wob=.02,freq=1.7,smooth=True,warp=None):
    """wob 是手捏的不匀。warp 是整体变形（挤压、歪身子）"""
    out=[]
    for v in V:
        v=Vector(v)
        if wob: v=v+mn.noise_vector(v*freq+Vector((SEED*.37,3.1,7.7)))*wob
        out.append(warp(v) if warp else v)
    me=bpy.data.meshes.new('m'); me.from_pydata(out,[],F); me.update()
    if smooth:
        for p in me.polygons: p.use_smooth=True
    me.materials.append(m); o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); return o
def ball(c,at,r,wob=.015,warp=None,shine=0,seg=28,rot=0,finger=1.,freq=1.7,emit=0):
    r=(r,r,r) if not isinstance(r,tuple) else r; V=[];F=[]; n=seg;k=seg//2; ca,sa=math.cos(rot),math.sin(rot)
    for i in range(k+1):
        for j in range(n):
            t=math.pi*i/k; a=2*math.pi*j/n; x,y,z=r[0]*math.sin(t)*math.cos(a),r[1]*math.sin(t)*math.sin(a),r[2]*math.cos(t); x,z=x*ca-z*sa,x*sa+z*ca; V.append((at[0]+x,at[1]+y,at[2]+z))
    for i in range(k):
        for j in range(n): F.append((i*n+j,(i+1)*n+j,(i+1)*n+(j+1)%n,i*n+(j+1)%n))
    return obj(V,F,mat(c,shine,emit,finger),wob,freq,warp=warp)
def lathe(c,prof,wob=.03,warp=None,flat=1.,seg=40,at=(0,0,0)):
    """一圈转出来的身子。prof 是 (半径, 高度) 从下到上，会插成圆滑曲线"""
    from draw import _spline
    P=_spline([(a,b,False) for a,b in prof],False,7); V=[];F=[];n=seg
    for r,z in P:
        for j in range(n): a=2*math.pi*j/n; V.append((at[0]+max(r,.001)*math.cos(a),at[1]+max(r,.001)*math.sin(a)*flat,at[2]+z))
    for i in range(len(P)-1):
        for j in range(n): F.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    F.append(tuple(range(n))[::-1]); F.append(tuple((len(P)-1)*n+j for j in range(n)))
    return obj(V,F,mat(c),wob,warp=warp)
def tube(c,pts,r0,r1=None,wob=.012,warp=None,seg=14,sub=8,shine=0,finger=1.):
    """一条搓出来的泥条"""
    r1=r0 if r1 is None else r1; P=[Vector(p) for p in pts]; C=[]
    for i in range(len(P)-1):
        a,b=P[i],P[i+1]; z=P[i-1] if i else a; d=P[i+2] if i+2<len(P) else b
        for k in range(sub):
            u=k/sub; C.append(.5*((2*a)+(b-z)*u+(2*z-5*a+4*b-d)*u*u+(3*a-z-3*b+d)*u**3))
    C.append(P[-1]); V=[];F=[];n=seg; up=Vector((0,-1,.01)); N=len(C)
    rs=[r0+(r1-r0)*i/(N-1) for i in range(N)]
    # 两头收圆
    ext=[]; t0=(C[1]-C[0]).normalized(); t1=(C[-1]-C[-2]).normalized()
    for k in range(4,0,-1): a=k/4*math.pi/2; ext.append((C[0]-t0*rs[0]*math.sin(a),rs[0]*max(math.cos(a),.02),t0))
    for i in range(N): ext.append((C[i],rs[i],(C[min(i+1,N-1)]-C[max(i-1,0)]).normalized()))
    for k in range(1,5): a=k/4*math.pi/2; ext.append((C[-1]+t1*rs[-1]*math.sin(a),rs[-1]*max(math.cos(a),.02),t1))
    for p,r,t in ext:
        s=t.cross(up); s=s.normalized() if s.length>1e-4 else Vector((1,0,0)); q=s.cross(t)
        for j in range(n): a=2*math.pi*j/n; V.append(tuple(p+s*r*math.cos(a)+q*r*math.sin(a)))
    for i in range(len(ext)-1):
        for j in range(n): F.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    return obj(V,F,mat(c,shine,0,finger),wob,warp=warp)
def shot(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
