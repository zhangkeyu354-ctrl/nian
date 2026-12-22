"""马戏星探舞台渲染公用函数（Blender Python，pip install bpy）。"""
import bpy, math, sys, numpy as np
def reset(w,h,samples=48,alpha=False,look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=samples; s.cycles.use_denoising=True
    s.cycles.device='CPU'; s.render.resolution_x=w; s.render.resolution_y=h; s.render.film_transparent=alpha
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
    s.view_settings.view_transform='AgX'
    try: s.view_settings.look=look
    except Exception as e: print(e)
    wd=bpy.data.worlds.new('w'); s.world=wd; wd.use_nodes=True
    s.cycles.max_bounces=5
    return s
def world(c,st):
    b=bpy.context.scene.world.node_tree.nodes['Background']; b.inputs[0].default_value=(*c,1); b.inputs[1].default_value=st
def lin(h):
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v)
def grid(name,X,Y,Z,mat,smooth=True):
    n,m=X.shape; V=np.stack([X,Y,Z],-1).reshape(-1,3)
    i=np.arange(n*m).reshape(n,m); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.from_pydata(V.tolist(),[],F.tolist()); 
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(mat); return o
def velvet(name,c,sheen=(1,.6,.6),sw=.7,rough=.75,bump=.15):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']
    p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=rough
    p.inputs['Sheen Weight'].default_value=sw; p.inputs['Sheen Roughness'].default_value=.35; p.inputs['Sheen Tint'].default_value=(*sheen,1)
    p.inputs['Specular IOR Level'].default_value=.2
    no=N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=60; b=N.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.01
    L.new(no.outputs[0],b.inputs['Height']); L.new(b.outputs[0],p.inputs['Normal']); return m
def metal(c=(.83,.52,.18),rough=.28):
    m=bpy.data.materials.new('gold'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=(*c,1); p.inputs['Metallic'].default_value=1; p.inputs['Roughness'].default_value=rough; return m
def emit(c,st):
    m=bpy.data.materials.new('em'); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value=(*c,1);p.inputs['Emission Color'].default_value=(*c,1); p.inputs['Emission Strength'].default_value=st; return m
def light(kind,loc,to,e,c=(1,1,1),size=1,**k):
    from mathutils import Vector
    d=bpy.data.lights.new('l',kind); d.energy=e; d.color=c
    if kind=='AREA': d.size=size
    elif kind=='SPOT': d.shadow_soft_size=size; d.spot_size=k.get('ang',.6); d.spot_blend=k.get('blend',.6)
    elif kind=='SUN': d.angle=size
    else: d.shadow_soft_size=size
    o=bpy.data.objects.new('l',d); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); return o
def cam(loc,to,lens=35,ortho=None,shift=(0,0)):
    from mathutils import Vector
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    if ortho: c.type='ORTHO'; c.ortho_scale=ortho
    else: c.lens=lens
    c.shift_x,c.shift_y=shift; bpy.context.collection.objects.link(o); bpy.context.scene.camera=o; return o
def folds(u,seed,n,period=None):
    """u in 0..1 periodic; uneven rounded pleats"""
    r=np.random.RandomState(seed); ph=2*np.pi*n*u
    for k in range(1,5): ph=ph+r.uniform(-.55,.55)*np.sin(2*np.pi*k*u+r.uniform(0,6.28))*n/(6+3*k)
    y=np.sin(ph); y=np.sign(y)*np.abs(y)**.8
    y=y*(1+.35*np.sin(2*np.pi*2*u+1.3))+.22*np.sin(2*ph+1)
    return y
def go(path): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
