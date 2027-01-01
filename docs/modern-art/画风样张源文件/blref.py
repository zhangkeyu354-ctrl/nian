import bpy, math, random, sys
from mathutils import Vector
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=48; s.cycles.use_denoising=True
    s.render.resolution_x=960;s.render.resolution_y=1200;s.view_settings.view_transform='AgX'
    w=bpy.data.worlds.new('w');s.world=w; return s
def world(c,st=1.):
    n=bpy.context.scene.world; n.use_nodes=True; b=n.node_tree.nodes.get('Background') or n.node_tree.nodes.new('ShaderNodeBackground')
    b.inputs[0].default_value=(*c,1);b.inputs[1].default_value=st
    o=n.node_tree.nodes.get('World Output') or n.node_tree.nodes.new('ShaderNodeOutputWorld'); n.node_tree.links.new(b.outputs[0],o.inputs[0])
def lin(h): h=h.lstrip('#'); return tuple(((int(h[i:i+2],16)/255)**2.2) for i in(0,2,4))
def mat(c,rough=.6,metal=0,emit=0,spec=.5):
    m=bpy.data.materials.new('m');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(c),1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*lin(c),1);b.inputs['Emission Strength'].default_value=emit
    return m
def obj(name,v,f,m,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata(v,[],f);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    if m:me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def lathe(prof,m,loc=(0,0,0),rot=(0,0,0),sc=1,n=48):
    v=[];f=[]
    for (r,z) in prof:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(prof)-1):
        for i in range(n): f.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    o=obj('l',v,f,m);o.location=loc;o.rotation_euler=rot;o.scale=(sc,)*3;return o
def box(loc,size,m,rot=0):
    x,y,z=[s/2 for s in size];v=[(a*x,b*y,c*z) for a in(-1,1) for b in(-1,1) for c in(-1,1)]
    o=obj('b',v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m,False);o.location=loc;o.rotation_euler=(0,0,rot);return o
def cam(loc,tgt,lens=50):
    c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o;return o
def area(loc,tgt,size,e,c='#ffffff'):
    l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=e;l.color=lin(c);o=bpy.data.objects.new('a',l);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def render(p): bpy.context.scene.render.filepath=p;bpy.ops.render.render(write_still=True)
def smoothprof(pts,n=40):
    from numpy import interp,linspace
    import numpy as np
    from scipy.interpolate import PchipInterpolator
    t=np.linspace(0,1,len(pts));P=np.array(pts);T=np.linspace(0,1,n)
    return list(zip(PchipInterpolator(t,P[:,0])(T),PchipInterpolator(t,P[:,1])(T)))
PEAR=smoothprof([(0.01,-.02),(.45,.0),(.78,.3),(.82,.65),(.62,1.05),(.38,1.4),(.3,1.65),(.17,1.8),(.01,1.78)])
def pear(loc,c,sc=1,rot=(0,0,0),c2=None):
    lathe(PEAR,mat(c,.35),loc,rot,sc)
    import mathutils
    e=mathutils.Euler(rot).to_matrix(); p=Vector(loc)+e@Vector((0,0,1.95*sc))
    lathe([(.035,-.2),(.03,.2),(.05,.3),(.001,.3)],mat('#3a2412'),p,(rot[0]+.2,rot[1]+.25,0),sc)
def orange(loc,c='#e07a12',r=.72): lathe([(r*math.sin(math.pi*i/24)+.001,-r*math.cos(math.pi*i/24)*.94) for i in range(25)],mat(c,.45),(loc[0],loc[1],loc[2]+r*.94))
def cloth(seed,c,y0=-4,y1=7):
    r=random.Random(seed);v=[];f=[];n=90
    ph=[(r.uniform(.5,1.6),r.uniform(.3,1.2),r.uniform(0,6)) for _ in range(5)]
    for i in range(n):
        for j in range(n):
            x=-7+14*i/(n-1);y=y0+(y1-y0)*j/(n-1); z=sum(math.sin(a*x+b*y+p) for a,b,p in ph)*.035
            z+= -max(0,-y-2.3)*1.0*1.6 + (.16*math.sin(x*3+ph[0][2])*max(0,-y-2.0))
            v.append((x,y,z))
    for i in range(n-1):
        for j in range(n-1): f.append((i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1))
    return obj('c',v,f,mat(c,.9))
def still(k):
    reset();world((.10,.09,.13),.5)
    if k==0:
        cloth(3,'#e9dfc8');box((0,5,4),(20,.2,14),mat('#23433f',.9))
        lathe(smoothprof([(.01,0),(.75,0),(.95,.6),(.95,1.9),(.8,2.5),(.3,3.1),(.26,4.0),(.34,4.15),(.28,4.15)]),mat('#1f4a33',.12),(-1.0,1.6,0))
        pear((.9,.4,0),'#d8b82a',1.0,(.0,.08,0));pear((-.55,-.55,.05),'#b7b32c',.95,(0,-.12,0));pear((1.75,-.9,.62),'#c8641e',.9,(0,1.45,.5));orange((2.25,1.3,0),'#d9501a',.75)
        orange((-2.15,.1,0),'#b3201c',.62)
        area((-5,-3,6),(0,0,.5),2.2,900,'#ffe2b0')
        cam((0,-9.2,4.1),(0.05,0,1.35),46)
    else:
        cloth(8,'#8e2b2a');box((0,5,4),(20,.2,14),mat('#d79a3a',.9))
        lathe(smoothprof([(.01,0),(.6,0),(.7,.15),(1.35,.9),(1.5,1.5),(1.42,1.5),(1.2,.9),(.5,.3),(.01,.25)]),mat('#e8e6df',.2),(.1,.6,0),sc=1.25)
        for p,c in [((-.7,.4,1.2),'#e07a12'),((.75,.3,1.2),'#e89018'),((.05,1.2,1.25),'#cf5a10'),((.05,.2,2.05),'#f0a020')]: orange(p,c,.68)
        orange((-2.0,-.7,0),'#e6861a',.68);pear((2.15,-.6,0),'#6f8f2c',.85,(0,.1,0));
        area((5,-3,6),(0,0,.5),2.0,800,'#fff0d0');cam((0,-9.2,4.3),(0,0,1.45),46)
    render(f'/tmp/work/ref/still{k}.png')
def street(k):
    reset();r=random.Random(11+k);world((.03,.045,.11) if k==0 else (.09,.05,.10),1.)
    ground=box((0,20,-.05),(60,90,.1),mat('#20242c',.16));b=ground.data.materials[0].node_tree;n=b.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=9
    bu=b.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.25;b.links.new(n.outputs[0],bu.inputs['Height']);b.links.new(bu.outputs[0],b.nodes['Principled BSDF'].inputs['Normal'])
    cols=['#3b3a55','#5b3a45','#2c4256','#4c4340','#35324a']
    wins=[mat(c,emit=e) for c,e in[('#ffc45a',5),('#ff9a3a',5),('#ffe2a0',6),('#7ec8ff',2)]];dark=mat('#15161f')
    for sd in(-1,1):
        y=2
        while y<48:
            d=r.uniform(4,6);h=r.uniform(7,13);x=sd*(5.6+r.uniform(-.2,.3));box((x+sd*2.5,y+d/2,h/2),(5,d-.1,h),mat(r.choice(cols),.9))
            nz=int((h-3)/1.7);ny=3
            for a in range(nz):
                for q in range(ny):
                    box((x-sd*.0,y+(q+.5)*d/ny,3.9+a*1.7),(.1,.8,1.0),r.choice(wins) if r.random()<.5 else dark)
            box((x-sd*.02,y+d/2,1.45),(.12,d*.8,2.1),r.choice(wins)); box((x-sd*.6,y+d/2,2.9),(1.3,d*.9,.12),mat(r.choice(['#a5202a','#d9c9a0','#1f6f6a','#c9641e'])))
            y+=d
    box((0,55,6),(4,1,14),mat('#2d3350',.9));lathe([(2.6,0),(.02,7)],mat('#38406a',.9),(0,55,13),n=4)
    for sd in(-1,1):
        for y in(4,11,19,28): 
            box((sd*3.7,y,2.2),(.1,.1,4.4),dark);lathe([(.28*math.sin(math.pi*i/12)+.001,-.28*math.cos(math.pi*i/12)) for i in range(13)],mat('#ffd98a',emit=22),(sd*3.7,y,4.5))
    def person(x,y,c,u,h=1.):
        lathe(smoothprof([(.01,0),(.16,.0),(.2,.5),(.36,.7),(.27,1.15),(.3,1.42),(.1,1.56),(.13,1.72),(.01,1.86)]),mat(c,.8),(x,y,0),sc=h)
        lathe(smoothprof([(.95,1.72),(.75,2.02),(.4,2.2),(.01,2.27)]),mat(u,.35),(x+.1,y,0),sc=h);box((x+.1,y,1.7*h),(.03,.03,1.0),dark)
    if k==0: person(-.35,1.8,'#1b1c26','#c8201e');person(.55,1.9,'#d8c7a0','#c8201e',.94);person(2.4,9,'#20222e','#2b2f42');person(-2.3,14,'#20222e','#d9a520')
    else: person(.5,1.5,'#7a1420','#f0b020');person(-2.0,8,'#20222e','#1f6f8a');person(1.9,12,'#20222e','#a5202a')
    cam((0,-5.8,2.2),(0,10,3.3),33);render(f'/tmp/work/ref/street{k}.png')
def sea(k):
    reset();world((.02,.03,.06),.6)
    import numpy
    o=obj('s',[(0,0,0),(1,0,0),(1,1,0),(0,1,0)],[(0,1,2,3)],mat('#0d3b4a' if k==0 else '#1b6f78',.12));m=o.modifiers.new('o','OCEAN')
    m.geometry_mode='GENERATE';m.resolution=14;m.spatial_size=40;m.repeat_x=2;m.repeat_y=3;m.wave_scale=3.4 if k==0 else 2.2;m.choppiness=1.5;m.wind_velocity=14 if k==0 else 10;m.random_seed=3+k;m.time=2+k
    o.location=(-20,-4,0)
    l=bpy.data.lights.new('m','SUN');l.energy=2.2 if k==0 else 4;l.angle=.05;l.color=(.75,.88,1) if k==0 else (1,.72,.45);lo=bpy.data.objects.new('m',l);bpy.context.collection.objects.link(lo);lo.rotation_euler=(-1.2,.12,0)
    area((0,120,40),(0,0,0),60,90000,'#9fc4e8' if k==0 else '#ff9a5a')
    area((-30,-20,40),(0,20,0),30,16000,'#88aacc')
    cam((0,-3,5.4 if k==0 else 5.0),(0,40,6.3 if k==0 else 5.0),30);bpy.context.scene.render.film_transparent=True;render(f'/tmp/work/ref/sea{k}.png')
for a in sys.argv[1:]:
    globals()[a[:-1]](int(a[-1]))
