"""把色块画稿变成有厚度的图：算高度图，用 Blender 打光渲染。
用法 python3 relief.py 材质(enamel|stone|clay) 输出目录 [物品名,...]"""
import sys, math, os, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
RES=600
def hexs(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
def lin(c): c=np.asarray(c,float); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
PALS=dict(
 enamel=dict(G='#f2b632',R='#c02a1c',B='#1c3fa8',T='#12a295',W='#f4ead2',N='#2c8a46',K='#16151d',O='#a3562a',D='#5b2a1c',S='#8d98a8',A='#e5762a',P='#ee9c98',L='#8ecbe4',V='#6a2f95'),
 stone=dict(G='#e6a52a',R='#b33a22',B='#26509a',T='#2f9a8c',W='#fbeed0',N='#4f8a3a',K='#2c2522',O='#985426',D='#55321f',S='#958b7e',A='#d6742a',P='#e0988a',L='#8fc0cf',V='#6f4288'),
 clay=dict(G='#f5b92e',R='#dd4130',B='#2f62c4',T='#2fb5a5',W='#f8ecd4',N='#55a548',K='#37303a',O='#b2713c',D='#70432b',S='#a49e99',A='#ee8a36',P='#f2a8a4',L='#a6d4e6',V='#7e4aa0'))
def polys(g): return [] if g.is_empty else [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon']
def mask(g,f,w,h):
    k=2; m=Image.new('L',(w*k,h*k),0); d=ImageDraw.Draw(m)
    for p in polys(g):
        d.polygon([(a*k,b*k) for a,b in map(f,p.exterior.coords)],fill=255)
        for q in p.interiors: d.polygon([(a*k,b*k) for a,b in map(f,q.coords)],fill=0)
    return np.asarray(m.resize((w,h),Image.LANCZOS),float)/255
def dome(d,R): u=np.clip(d/R,0,1); return R*np.sqrt(np.clip(1-(1-u)**2,0,1))
def noise(w,h,s,seed):
    r=np.random.default_rng(seed).standard_normal((h,w)); n=nd.gaussian_filter(r,s,mode='wrap'); return n/n.std()
def build(ls,style,f,w,h,u,base_h,base_c,seed=1):
    """f: 画稿坐标到像素；u: 一个画稿单位等于多少像素。返回 高度(单位) 颜色 金属 粗糙"""
    pal=PALS[style]; H=base_h.copy(); C=base_c.copy(); Me=np.zeros((h,w)); Ro=np.full((h,w),.6)
    ms=[(c,mask(g,f,w,h)) for c,g in ls]
    sil=np.zeros((h,w)); 
    for _,m in ms: sil=np.maximum(sil,m)
    if style=='enamel':
        lab=np.full((h,w),-1); thin=np.zeros((h,w),bool)
        din={}
        for i,(c,m) in enumerate(ms):
            b=m>.5; d=nd.distance_transform_edt(b)/u; r=d.max() if b.any() else 0
            lab[b]=i; din[i]=r; thin[b]=(r<2.1)
        edge=np.zeros((h,w),bool)
        for ax in (0,1):
            a=np.roll(lab,1,ax)!=lab; t=thin|np.roll(thin,1,ax)
            edge|=a&~(t&((lab>=0)&(np.roll(lab,1,ax)>=0)))
        out=nd.distance_transform_edt(~(sil>.5))/u; ins=nd.distance_transform_edt(sil>.5)/u
        de=nd.distance_transform_edt(~edge)/u; W=.95; rim=2.1
        b=sil>.5; lift=3.2
        H=np.where(b,base_h+lift+.5*dome(ins,6)/6*2,H)
        col=np.array([lin(hexs(pal[c])) for c,_ in ms])
        C=np.where(b[...,None],col[np.clip(lab,0,None)],C); Ro=np.where(b,.16,.45)
        wire=(de<W)&(out<.1)
        H=np.where(wire,H+.9*np.sqrt(np.clip(1-(de/W)**2,0,1)),H); 
        g=np.array(lin(hexs('#f3b548')))
        rm=(out>0)&(out<rim); H=np.where(rm,base_h+lift*np.sqrt(np.clip(1-(out/rim)**2,0,1))+.9*(out<.3),H)
        met=wire|rm; gm=(lab>=0)&np.isin(np.clip(lab,0,None),[i for i,(c,_) in enumerate(ms) if c=='G']); met=met|gm
        C=np.where(met[...,None],g,C); Me=np.where(met,1.,0.); Ro=np.where(met,.24,Ro)
        hm=noise(w,h,u*1.6,seed); H=H+np.where(met,hm*.05,0)
    elif style=='stone':
        ins=nd.distance_transform_edt(sil>.5)/u; out=nd.distance_transform_edt(~(sil>.5))/u
        b=sil>.5; cut=3.4
        groove=np.clip(1-out/1.1,0,1)
        H=np.where(b,base_h-cut+dome(ins,7)/7*cut*1.05,base_h-cut*groove**.6)
        wear=noise(w,h,u*1.1,seed)*.6+noise(w,h,u*.35,seed+1)*.5
        for i,(c,m) in enumerate(ms):
            m2=m>.5; d=nd.distance_transform_edt(m2)/u
            H=H+m*.55*np.clip(d/1.6,0,1)**.5+np.where(m2,.35*dome(d,4)/4,0)
            k=m*np.clip(.93-.10*np.clip(wear-1.2,0,2),0,1); C=C*(1-k[...,None])+lin(hexs(pal[c]))*k[...,None]
        sh=np.exp(-((ins-.2)/.8)**2)*b; C=C*(1-.35*sh[...,None]); C=C*(1-.3*(groove*(~b))[...,None])
        H=H+wear*.012; Ro[:]=.85
    else:
        for i,(c,m) in enumerate(ms):
            b=m>.5
            if not b.any(): continue
            d=nd.distance_transform_edt(b)/u; r=d.max(); R=min(max(r,1),8)
            under=nd.gaussian_filter(H,u*1.2)
            top=under+ (0.5 if i else 1.)+dome(d,R)*(.85 if r>4 else .8)
            H=np.where(b,np.maximum(top,H+.15),H)
            j=1+.05*np.random.default_rng(seed*31+i).standard_normal()
            C=np.where(b[...,None],lin(hexs(pal[c]))*j,C)
        H=nd.gaussian_filter(H,u*.22); H=H+noise(w,h,u*2.2,seed)*.10+noise(w,h,u*.7,seed+3)*.03
        Ro[:]=.55
    return H,C,Me,Ro
def tile(style,w,u,seed):
    """120x120 的方砖"""
    n=w; yy,xx=np.mgrid[0:n,0:n]; x=(xx+.5)/u; y=(yy+.5)/u; R=dict(enamel=9,stone=5,clay=17)[style]; pad=dict(enamel=1.5,stone=1.2,clay=2.5)[style]
    a=60-pad; qx=np.abs(x-60)-(a-R); qy=np.abs(y-60)-(a-R)
    sd=-(np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-R)
    if style=='stone': sd=sd+noise(n,n,u*5,seed)*.16+noise(n,n,u*1.4,seed+9)*.05
    H=np.where(sd>0,8*(dome(sd,dict(enamel=2,stone=1.8,clay=4)[style])/dict(enamel=2,stone=1.8,clay=4)[style]),0)
    c=dict(enamel='#101c3d',stone='#dcc59a',clay='#fbe6c2')[style]; C=np.broadcast_to(lin(hexs(c)),(n,n,3)).copy()
    if style=='stone':
        t=1+.05*noise(n,n,u*6,seed+2)+.03*noise(n,n,u*1,seed+4); C*=t[...,None]; H=H+(noise(n,n,u*9,seed)*.10+noise(n,n,u*.6,seed+5)*.012)*(sd>0)
    if style=='enamel':
        t=1+.25*noise(n,n,u*3,seed+2); C*=np.clip(t,.4,1.8)[...,None]
    return H,C,sd
_s={}
def scene(style,w,h,size,tilt=0,samples=16):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.cycles.device='CPU'
    sc.render.resolution_x,sc.render.resolution_y=size; sc.render.film_transparent=True; sc.render.image_settings.color_mode='RGBA'
    sc.view_settings.view_transform='Standard' if style!='enamel' else 'AgX'
    if style=='enamel': sc.view_settings.look='AgX - Punchy'
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes['Background']
    bg.inputs[0].default_value=dict(enamel=(.10,.13,.25,1),stone=(.55,.65,.85,1),clay=(.75,.8,1,1))[style]; bg.inputs[1].default_value=dict(enamel=2.2,stone=.3,clay=.55)[style]
    def area(x,y,z,sz,e,col,sy=None):
        l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=sz; l.color=col
        if sy: l.shape='RECTANGLE'; l.size_y=sy
        o=bpy.data.objects.new('a',l); o.location=(x,y,z); sc.collection.objects.link(o)
        from mathutils import Vector
        o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
    K=w/max(w,h)
    if style=='enamel':
        area(-1.9,1.9,1.5,.9,125,(1,.93,.8)); area(1.8,.4,1.2,.35,26,(1,.75,.45),1.8); area(-.2,-1.7,1.1,1.6,9,(.45,.65,1),.3)
    elif style=='stone':
        l=bpy.data.lights.new('s','SUN'); l.energy=3.6; l.angle=.03; l.color=(1,.90,.74); o=bpy.data.objects.new('s',l); o.rotation_euler=(0,math.radians(-56),math.radians(-42)); sc.collection.objects.link(o)
    else:
        area(-1.5,1.7,2.0,.8,58,(1,.93,.84)); area(1.8,-.6,1.4,1.5,9,(.8,.88,1))
    return sc
def mesh(sc,H,C,Me,Ro,style,scale):
    import bpy
    h,w=H.shape; st=2 if w*h>300000 else 1
    hh=H[::st,::st]; n,m=hh.shape
    X,Y=np.meshgrid((np.arange(m)+.5)/m,(np.arange(n)+.5)/n); L=max(w,h)
    V=np.stack([(X-.5)*w/L,(.5-Y)*h/L,hh*scale],-1).reshape(-1,3).astype('f')
    i=np.arange((n-1)*(m-1)).reshape(n-1,m-1); a=(np.arange(n-1)[:,None]*m+np.arange(m-1)[None]).ravel()
    F=np.stack([a,a+m,a+m+1,a+1],-1).astype('i')
    me=bpy.data.meshes.new('m'); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype='i')); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    uv=me.uv_layers.new(name='u'); q=np.stack([X,1-Y],-1).reshape(-1,2).astype('f'); uv.data.foreach_set('uv',q[F.ravel()].ravel()); me.update(calc_edges=True)
    ob=bpy.data.objects.new('o',me); sc.collection.objects.link(ob)
    mt=bpy.data.materials.new('k'); mt.use_nodes=True; nt=mt.node_tree; p=nt.nodes['Principled BSDF']
    def tex(a,name,cs):
        im=bpy.data.images.new(name,w,h,float_buffer=True,alpha=True); im.colorspace_settings.name=cs
        z=np.ones((h,w,4),'f'); z[...,:3]=a if a.ndim==3 else a[...,None]; im.pixels.foreach_set(z[::-1].ravel()); t=nt.nodes.new('ShaderNodeTexImage'); t.image=im; t.extension='EXTEND'; return t
    nt.links.new(tex(C,'c','Linear Rec.709').outputs[0],p.inputs['Base Color'])
    if style=='enamel': nt.links.new(tex(Me,'m','Non-Color').outputs[0],p.inputs['Metallic'])
    nt.links.new(tex(Ro,'r','Non-Color').outputs[0],p.inputs['Roughness'])
    if style=='enamel': p.inputs['Coat Weight'].default_value=.5; p.inputs['Coat Roughness'].default_value=.08
    if style=='clay':
        p.inputs['Subsurface Weight'].default_value=.12; p.inputs['Subsurface Scale'].default_value=.02; p.inputs['Subsurface Radius'].default_value=(1,.5,.3); p.inputs['Specular IOR Level'].default_value=.35
    me.materials.append(mt); return ob
def cam(sc,w=1,h=1):
    import bpy
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=1; o=bpy.data.objects.new('c',c); o.location=(0,0,3); sc.collection.objects.link(o); sc.camera=o
def render(sc,path):
    import bpy
    sc.render.filepath=path; bpy.ops.render.render(write_still=True)
def item(style,ls,path,seed,px=300):
    w=RES; u=w/120; H,C,sd=tile(style,w,u,seed)
    k=.86; f=lambda p:((60+(p[0]-50)*k)*u,(48.5+(p[1]-50)*k)*u)
    H,C,Me,Ro=build(ls,style,f,w,w,u*k,H,C,seed)
    if style=='enamel':
        t=np.abs(sd-3.4)<.55; C[t]=lin(hexs('#f3b548')); Me[t]=1; Ro[t]=.25; H[t]+=.5
    sc=scene(style,w,w,(px,px)); ob=mesh(sc,H,C,Me,Ro,style,1/120); cam(sc)
    import bpy; 
    # 砖外面裁掉
    render(sc,path); im=Image.open(path).convert('RGBA'); a=np.asarray(im).copy()
    al=np.asarray(Image.fromarray((np.clip(sd*u*1.0+.5,0,1)*255).astype('uint8')).resize((px,px),Image.LANCZOS)); a[...,3]=al; Image.fromarray(a).save(path)
def sprite(style,ls,path,px,box=100,seed=3):
    w=int(min(RES,px*2)); u=w/box; f=lambda p:(p[0]*u,p[1]*u)
    H0=np.zeros((w,w)); C0=np.broadcast_to(lin(hexs(PALS[style]['G'])),(w,w,3)).copy()
    H,C,Me,Ro=build(ls,style if style!='stone' else 'stone',f,w,w,u,H0+(4 if style=='stone' else 0),C0,seed)
    sil=np.zeros((w,w))
    for _,g in ls: sil=np.maximum(sil,mask(g,f,w,w))
    if style=='enamel': sil=np.clip((2.1-nd.distance_transform_edt(~(sil>.5))/u)*u+.5,0,1)
    sc=scene(style,w,w,(px,px)); mesh(sc,H,C,Me,Ro,style,1/box); cam(sc); render(sc,path)
    a=np.asarray(Image.open(path).convert('RGBA')).copy(); a[...,3]=np.asarray(Image.fromarray((sil*255).astype('uint8')).resize((px,px),Image.LANCZOS)); Image.fromarray(a).save(path)
def plate(style,ls,path,W,Hh,px,bg,seed=5,sky=None):
    """宽幅布景 W x Hh 单位"""
    u=4; w,h=W*u,Hh*u; f=lambda p:(p[0]*u,p[1]*u)
    H0=np.zeros((h,w))+4; C0=np.broadcast_to(lin(hexs(bg)),(h,w,3)).copy()
    if style=='enamel': C0*=np.clip(1+.3*noise(w,h,u*5,seed),.4,1.8)[...,None]
    else: C0*=(1+.035*noise(w,h,u*8,seed))[...,None]; H0=H0+noise(w,h,u*7,seed)*.12
    H,C,Me,Ro=build(ls,style,f,w,h,u,H0,C0,seed) if ls else (H0,C0,np.zeros((h,w)),np.full((h,w),.5))
    sc=scene(style,w,h,(px,px*h//w)); mesh(sc,H,C,Me,Ro,style,1/max(W,Hh)); cam(sc); render(sc,path)
if __name__=='__main__':
    from items import ITEMS
    style,out=sys.argv[1:3]; want=sys.argv[3].split(',') if len(sys.argv)>3 else None; os.makedirs(out,exist_ok=True)
    for i,(n,fn) in enumerate(ITEMS):
        if want and n not in want: continue
        item(style,fn(),os.path.abspath(f'{out}/{i:02d}.png'),i+1)
