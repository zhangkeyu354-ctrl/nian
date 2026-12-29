# blender -b --factory-startup -P scene.py -- OUT SPP name,name
import bpy,math,sys,random
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:];OUT=A[0];SPP=int(A[1]);WANT=A[2].split(',')
D='D:/claude-tmp/dsui/'
def hx(h):
    h=h.lstrip('#');f=lambda v:((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
    return tuple(f(int(h[i:i+2],16)/255) for i in(0,2,4))+(1,)
def reset():
    global sc,cam,cd
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES'
    pf=bpy.context.preferences.addons['cycles'].preferences
    for t in('OPTIX','CUDA'):
        try:
            pf.compute_device_type=t;pf.get_devices();[setattr(d,'use',d.type==t) for d in pf.devices];sc.cycles.device='GPU';break
        except Exception as e:print(e)
    sc.cycles.samples=SPP;sc.cycles.use_denoising=True;sc.cycles.max_bounces=6
    sc.view_settings.view_transform='AgX'
    try: sc.view_settings.look='AgX - Medium High Contrast'
    except Exception as e: print(e)
    cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);sc.collection.objects.link(cam);sc.camera=cam
    MC.clear()
MC={};GL=False
def world(c,s):
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;b=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');b.inputs[0].default_value=hx(c);b.inputs[1].default_value=s
FOG=None
CAU=False
def mat(c,rough=.5,metal=0,coat=0,emit=0,c2=None,scale=(1,1,1),ns=3,bump=0,img=None,alpha=1,trans=0):
    k=(c,rough,metal,coat,emit,c2,scale,ns,bump,img,alpha,trans)
    if k in MC:return MC[k]
    m=bpy.data.materials.new('m');m.use_nodes=True;t=m.node_tree;p=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED');out=next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL')
    p.inputs['Base Color'].default_value=hx(c);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;p.inputs['Coat Weight'].default_value=coat;p.inputs['Transmission Weight'].default_value=trans;p.inputs['Alpha'].default_value=alpha
    if img:
        i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(D+img);t.links.new(i.outputs[0],p.inputs['Base Color'])
        if emit:t.links.new(i.outputs[0],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=emit
    elif emit:p.inputs['Emission Color'].default_value=hx(c);p.inputs['Emission Strength'].default_value=emit
    if c2 or bump:
        co=t.nodes.new('ShaderNodeTexCoord');mp=t.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=scale;t.links.new(co.outputs['Object'],mp.inputs[0])
        n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=ns;n.inputs['Detail'].default_value=6;t.links.new(mp.outputs[0],n.inputs['Vector'])
        if c2:
            r=t.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.36;r.color_ramp.elements[1].position=.64;r.color_ramp.elements[0].color=hx(c2);r.color_ramp.elements[1].color=hx(c);t.links.new(n.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],p.inputs['Base Color'])
        if bump:
            b=t.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=bump;b.inputs['Distance'].default_value=.05;t.links.new(n.outputs[0],b.inputs['Height']);t.links.new(b.outputs[0],p.inputs['Normal'])
    if CAU and FOG:
        g=t.nodes.new('ShaderNodeNewGeometry');n1=t.nodes.new('ShaderNodeTexNoise');n1.inputs['Scale'].default_value=.6;t.links.new(g.outputs['Position'],n1.inputs['Vector'])
        ad=t.nodes.new('ShaderNodeVectorMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=(1.3,1.3,1.3);t.links.new(n1.outputs[1],ad.inputs[0]);t.links.new(g.outputs['Position'],ad.inputs[2])
        vo=t.nodes.new('ShaderNodeTexVoronoi');vo.feature='DISTANCE_TO_EDGE';vo.inputs['Scale'].default_value=.62;t.links.new(ad.outputs[0],vo.inputs['Vector'])
        r2=t.nodes.new('ShaderNodeMapRange');r2.inputs[1].default_value=0;r2.inputs[2].default_value=.085;r2.inputs[3].default_value=.2;r2.inputs[4].default_value=0;r2.interpolation_type='SMOOTHERSTEP';t.links.new(vo.outputs[0],r2.inputs[0])
        p.inputs['Emission Color'].default_value=hx('#d9fff0');t.links.new(r2.outputs[0],p.inputs['Emission Strength'])
    if FOG:
        cam_=t.nodes.new('ShaderNodeCameraData');mr=t.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=FOG[1];mr.inputs[2].default_value=FOG[2];mr.inputs[4].default_value=FOG[3]
        e=t.nodes.new('ShaderNodeEmission');e.inputs[0].default_value=hx(FOG[0]);x=t.nodes.new('ShaderNodeMixShader');t.links.new(cam_.outputs['View Distance'],mr.inputs[0]);t.links.new(mr.outputs[0],x.inputs[0]);t.links.new(p.outputs[0],x.inputs[1]);t.links.new(e.outputs[0],x.inputs[2]);t.links.new(x.outputs[0],out.inputs[0])
    MC[k]=m;return m
def fin(o,m,bev=0,smooth=True,sub=0):
    o.data.materials.clear();o.data.materials.append(m)
    if bev:b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=3
    if sub:s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=sub
    if smooth:
        for q in o.data.polygons:q.use_smooth=True
    return o
def box(x,y,z,a,b,c,m,bev=.03,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z),rotation=rot);o=bpy.context.object;o.scale=(a,b,c);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return fin(o,m,bev,False)
def cyl(x,y,z,r,h,m,bev=.02,rot=(0,0,0),v=48,r2=None):
    if r2 is None:bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=(x,y,z),rotation=rot,vertices=v)
    else:bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r2,depth=h,location=(x,y,z),rotation=rot,vertices=v)
    o=bpy.context.object;fin(o,m,bev,False);bpy.ops.object.shade_auto_smooth();return o
def sph(x,y,z,r,m,s=(1,1,1),rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(x,y,z),segments=48,ring_count=24,rotation=rot);o=bpy.context.object;o.scale=s;return fin(o,m)
def tor(x,y,z,R,r,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,location=(x,y,z),rotation=rot,major_segments=72,minor_segments=20);return fin(bpy.context.object,m)
def tube(pts,r,m,taper=False):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=6;s=c.splines.new('NURBS');s.points.add(len(pts)-1)
    for i,(q,p) in enumerate(zip(s.points,pts)):q.co=(*p,1);q.radius=(1-i/len(pts)*.8) if taper else 1
    s.use_endpoint_u=True;s.order_u=4;o=bpy.data.objects.new('t',c);sc.collection.objects.link(o);c.materials.append(m);return o
def plane(x,y,z,a,b,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_plane_add(size=1,location=(x,y,z),rotation=rot);o=bpy.context.object;o.scale=(a,b,1);o.data.materials.append(m);return o
def light(kind,loc,to,e,c,size=1,spot=None):
    l=bpy.data.lights.new('l',kind);l.energy=e;l.color=hx(c)[:3]
    if kind=='SUN':l.angle=size
    elif kind=='AREA':l.size=size
    else:l.shadow_soft_size=size
    if spot:l.spot_size=math.radians(spot);l.spot_blend=.8
    o=bpy.data.objects.new('l',l);o.visible_glossy=(kind=='AREA' and GL);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
def look(loc,to,fov,w,h,name,tr=False):
    cam.location=loc;cam.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();cd.angle=math.radians(fov);cd.clip_end=500
    sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.film_transparent=tr;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA' if tr else 'RGB';sc.render.filepath=OUT+'/'+name+'.png';bpy.ops.render.render(write_still=True);print('OK',name,flush=True)
def cabin(wide,deep=False):
    reset();world('#0b2036',.35 if not deep else .18)
    X=9 if wide else 4.6;Y=5.2;n=3 if wide else 1
    teak=mat('#a4602f',.42,0,.35,c2='#6d3817',scale=(.35,5,5),ns=2.4,bump=.12);dark=mat('#2a4d58',.55,c2='#234350',ns=2);brass=mat('#d9a04a',.24,1);brassd=mat('#a97431',.35,1,c2='#7d5220',ns=5)
    k=0;y=-9
    while y<Y:
        for i in range(-3,4):box(i*6+(3 if k%2 else 0),y+.4,-.15,5.97,.78,.3,teak,.03)
        y+=.8;k+=1
    # 舱壁
    W=Y+.1
    r=1.75 if not wide else 1.75
    xs=[0] if not wide else [-6.2,0,6.2]
    wx=2.9 if not wide else 2.5
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,W+.2,3));w=bpy.context.object;w.scale=(40,.4,7);bpy.ops.object.transform_apply(location=False,scale=True);fin(w,dark,0,False)
    for x in xs:
        bpy.ops.mesh.primitive_cylinder_add(radius=1,depth=3,location=(x,W,2.55),rotation=(math.pi/2,0,0),vertices=96);c=bpy.context.object;c.scale=(wx,1.55,1) ;c.hide_render=True;m=w.modifiers.new('c','BOOLEAN');m.object=c;m.operation='DIFFERENCE'
        t=tor(x,W-.02,2.55,1,.09,brass,(math.pi/2,0,0));t.scale=(wx+.02,1.57,1.6)
        for i in range(18):
            a=i/18*math.tau;sph(x+(wx+.32)*math.cos(a),W-.04,2.55+1.87*math.sin(a),.075,brassd)
        t=tor(x,W-.0,2.55,1,.05,brassd,(math.pi/2,0,0));t.scale=(wx+.5,2.05,1.5)
    plane(0 if wide else -.1,W+2.2,1.55 if not wide else .1,20 if wide else 10.2,11.2 if wide else 5.74,mat('#ffffff',1,emit=1.0,img='deep.png' if deep else 'sea.png'),(math.pi/2,0,0))
    # 桌子和舱壁之间的铜栏和仪表台
    box(0,Y-.28,.12,40,.5,.5,mat('#6d3817',.4,0,.4,c2='#4a240e',scale=(.3,4,4),bump=.1),.08)
    tube([(-20,Y-.62,.42),(-5,Y-.62,.42),(5,Y-.62,.42),(20,Y-.62,.42)],.055,brass)
    for x in range(-9,10,3):cyl(x+1.5,Y-.62,.22,.05,.42,brass,0)
    # 仪表
    face=mat('#f6ecd2',.4,emit=.12);red=mat('#d8452a',.4);ink=mat('#22303a',.5)
    for x,z,q in ([(-3.75,.95,.36),(3.75,.95,.36)] if not wide else [(-3.1,3.6,.5),(-3.1,2.25,.4),(3.1,3.6,.5),(3.1,2.25,.4)]):
        cyl(x,W-.12,z,q,.22,brass,.04,(math.pi/2,0,0));cyl(x,W-.24,z,q*.82,.03,face,0,(math.pi/2,0,0))
        for i in range(9):
            a=math.radians(-30+i*30);box(x+q*.66*math.cos(a),W-.262,z+q*.66*math.sin(a),q*.16,.01,q*.05,ink,0,(0,-a,0))
        a=math.radians(55 if x<0 else 130);box(x+q*.25*math.cos(a),W-.275,z+q*.25*math.sin(a),q*.62,.012,q*.07,red,0,(0,-a,0));cyl(x,W-.28,z,q*.1,.03,brass,0,(math.pi/2,0,0))
    # 管子
    pipe=mat('#c0562f',.35,.6)
    for s in(-1,1):
        x0=s*(4.35 if not wide else 9.6);tube([(x0,W-.2,6),(x0,W-.2,4),(x0,W-.2,2),(x0,W-.2,.2)],.13,pipe)
        for z in(1.8,3.6):cyl(x0,W-.2,z,.19,.16,brass,.02)
    # 海图
    mx=3.62 if not wide else 6.6;my=2.3 if not wide else 2.55;cy=1.05 if not wide else .75
    bpy.ops.mesh.primitive_plane_add(size=1,location=(0,cy,.012));o=bpy.context.object;o.scale=(mx*2,my*2,1);bpy.ops.object.transform_apply(location=False,scale=True)
    o.data.materials.append(mat('#ffffff',.85,img='map.png'));s=o.modifiers.new('s','SOLIDIFY');s.thickness=.02
    if not wide:
        for v,uv in zip(o.data.uv_layers[0].data,[(0,.05),(1,.05),(1,.95),(0,.95)]):v.uv=uv
    for sx in(-1,1):
        cyl(sx*(mx+.02),cy,.09,.1,my*2+.15,mat('#e6d3a4',.8),.0,(math.pi/2,0,0))
    for sx,sy in((-1,1),(1,1)):sph(sx*(mx-.25),cy+sy*(my-.22),.16,.17,brass,(1,1,.75))
    # 桌上的小东西：指南针、绳圈
    px=3.55 if not wide else 8.3;py=-2.35 if not wide else .6
    if wide:
        cyl(px,py,.12,.72,.24,brass,.06);cyl(px,py,.245,.58,.02,face,0);box(px,py,.275,.9,.1,.02,red,.0,(0,0,.9));cyl(px,py,.29,.06,.05,brass,.01)
        for i in range(4):tor(-8.35,.6,.08+i*.13,.75-i*.03,.085,mat('#d8bd84',.9,c2='#b7935a',scale=(1,1,1),ns=14,bump=.5))
    light('AREA',(-6,-9,11),(0,1,0),1500*(.75 if deep else 1) if not wide else 2100,'#ffdcae',4)
    light('SPOT',(0,W-.6,5.6),(0,-1,0),700*(.25 if deep else 1) if not wide else 1500,'#7fe8ff',1.6,110)
    light('SPOT',(4,-6,7),(0,2,0),500*(2.2 if deep else 1),'#ffb468',.6,70)
    if wide:look((0,-9.9,8.9),(0,1.72,.5),50,2049,1152,'cabin-d')
    else:look((0,-11.4,12.6),(0,.02,0),44.5,780*13//10,1688*13//10,'cabin-m' if not deep else 'cabin-x')
def reef(wide,deep=False):
    global FOG,CAU
    FOG=('#0a6d9c' if not deep else '#04182f',18.5 if not deep else 14.5 if not wide else 16.5,36 if not wide else 32,1);reset();world('#3aa9cc' if not deep else '#123a66',.5 if not deep else .28);random.seed(5);CAU=True
    sand=mat('#ecd7a0',.9,c2='#d2b578',ns=1.4,bump=.35);rock=mat('#7d7fa6',.85,c2='#50557f',ns=1.8,bump=.7);slab=mat('#2f6f83',.7,c2='#1f5468',ns=1.6,bump=.55);CAU=False
    import bmesh
    bm=bmesh.new();N=120
    from mathutils import noise
    V=[[bm.verts.new(((i/N-.5)*70,(j/N)*62-16,0)) for i in range(N+1)] for j in range(N+1)]
    for r in V:
        for v in r:
            d=math.hypot(v.co.x/(6 if not wide else 11),(v.co.y-0)/6.6);v.co.z=-.35+(noise.noise(v.co*.22)*1.1+noise.noise(v.co*.8)*.2+max(0,(v.co.y-9)*.11))*min(1,max(0,d-.9)*1.3)
    for j in range(N):
        for i in range(N):bm.faces.new((V[j][i],V[j][i+1],V[j+1][i+1],V[j+1][i]))
    me=bpy.data.meshes.new('g');bm.to_mesh(me);o=bpy.data.objects.new('g',me);sc.collection.objects.link(o);fin(o,sand)
    def stone(x,y,z,r,m,s=(1,1,.7),seed=0):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=r,location=(x,y,z));o=bpy.context.object
        for v in o.data.vertices:
            n=v.co.normalized();k=1+.28*noise.noise(n*1.5+Vector((seed,x,y)))+.09*noise.noise(n*5+Vector((seed,0,0)));v.co=n*r*k
        o.scale=s;return fin(o,m)
    # 桌面：磨平的石台
    bpy.ops.mesh.primitive_cylinder_add(radius=1,depth=.42,location=(0,.35,-.16),vertices=140);o=bpy.context.object
    rx,ry=(4.35,4.3) if not wide else (9.4,3.75)
    for v in o.data.vertices:
        a=math.atan2(v.co.y,v.co.x);k=(abs(math.cos(a))**2.6+abs(math.sin(a))**2.6)**(-1/2.6)*(1+.03*math.sin(5*a+1)+.022*math.sin(11*a));v.co.x=math.cos(a)*rx*k;v.co.y=math.sin(a)*ry*k
    fin(o,slab,.12,False)
    cols=['#ff6f61','#ff9a4d','#f0528c','#b06be0','#ffd257','#4fd1b5']
    def coral(x,y,z,c,s,kind):
        m=mat(c,.6,bump=.3,ns=14)
        if kind==0:
            for i in range(9):
                a=random.random()*6.28;b=.5+random.random()*.8;h=s*(1+random.random()*.9);dx,dy=math.cos(a)*b*s*.8,math.sin(a)*b*s*.45;tube([(x,y,z),(x+dx*.3,y+dy*.3,z+h*.4),(x+dx,y+dy,z+h*.75),(x+dx*1.05,y+dy,z+h)],.13*s,m);sph(x+dx*1.05,y+dy,z+h,.15*s,m)
        elif kind==1:
            for i in range(7):
                a=i*.9;q=s*(.2+.1*i%.3);h=s*(.5+random.random()*1.1);px,py=x+math.cos(a)*s*.42*(i>0),y+math.sin(a)*s*.35*(i>0);cyl(px,py,z+h/2,.13*s,h,m,.02,r2=.22*s);tor(px,py,z+h,.18*s,.055*s,m);cyl(px,py,z+h-.01,.15*s,.04,mat('#4a1740',.9),0)
        elif kind==2:
            o=stone(x,y,z+s*.35,s*.75,m,(1,1,.8),x);o
        else:
            for i in range(5):
                sx=(i-2)*.28*s;h=s*(1.8+random.random()*1.7);w=.3;tube([(x+sx,y,z),(x+sx+w*s,y,z+h*.33),(x+sx-w*s,y,z+h*.66),(x+sx+w*.6*s,y,z+h)],.12*s,m,True)
    kelp='#2f9d6b'
    P=[(-5.3,4.6,1.5,rock),(5.5,5.0,1.7,rock),(-4.2,7.6,1.6,rock),(4.6,8.2,2.1,rock),(-5.6,-3.6,1.2,rock),(5.7,-3.2,1.1,rock),(-8,11,3,rock),(8.5,12.5,3.4,rock),(0.6,14.5,2.2,rock)] if not wide else [(-11.5,3.8,2.2,rock),(11.8,4.2,2.4,rock),(-6.5,7.4,1.7,rock),(7,8,2,rock),(-13,-2,1.9,rock),(13,-1.6,1.8,rock),(-15,12,4,rock),(16,13,4.4,rock),(1,15,2.6,rock),(-3,10.5,1.2,rock)]
    for i,(x,y,r,m) in enumerate(P):stone(x,y,-.1,r,m,(1.1,1,.95),i)
    C=[(-4.8,4.2,.9,0,.75,0),(4.7,4.9,.9,2,.8,1),(-3.4,6.0,-.1,4,.7,2),(3.2,6.4,-.1,1,.8,0),(-2.0,7.6,-.1,3,.75,1),(1.6,7.4,-.1,5,.6,2),(-5.0,-3.1,.7,1,.6,1),(5.0,-3.0,.55,0,.6,0),(4.7,8,1.6,3,.9,0)] if not wide else [(-10.6,3.2,1.2,0,1.0,0),(10.6,3.6,1.3,2,1.0,1),(-8.3,4.9,-.1,4,.8,2),(8.2,5.2,-.1,1,.95,0),(-5.6,6.2,.4,3,.9,1),(5.2,6.1,-.1,5,.7,2),(-12,-2.4,1.1,1,.9,1),(12,-2.2,1.1,0,.9,0),(7,8,1.4,3,1,0),(-2.6,8.6,-.1,2,.8,0),(2.4,7.6,-.1,0,.7,1)]
    for x,y,z,c,s,k in C:coral(x,y,z,cols[c],s,k)
    for x,y,s in ([(-3.9,8.6,1.1),(3.9,10,1.3),(-6,9,1.4),(6.2,8.8,1.2),(-1,11,1.0)] if not wide else [(-13,5.6,1.5),(-9.5,8.5,1.6),(13.2,6,1.6),(9.8,9.5,1.7),(-1,12,1.2),(3.6,11,1.3)]):coral(x,y,-.2,kelp,s,3)
    # 小鱼
    for i in range(16):
        x=random.uniform(-4,4)*(1 if not wide else 2.4);y=random.uniform(8,13);z=random.uniform(2.4,5.2);c=mat(['#ffd257','#ff8a4d'][i%2],.4);sph(x,y,z,.2,c,(1.5,.5,.9));cyl(x-.38,y,z,.17,.25,c,0,(0,math.pi/2,0),3,.01)
    # 海星贝壳
    for x,y,c in ([(-3.95,-3.2,'#ff8a4d')] if not wide else [(-8.6,-2.2,'#ff8a4d'),(8.7,-2.0,'#f0528c')]):
        for i in range(5):
            a=i*math.tau/5+.3;tube([(x,y,.1),(x+.2*math.cos(a),y+.2*math.sin(a),.12),(x+.36*math.cos(a),y+.36*math.sin(a),.1),(x+.5*math.cos(a),y+.5*math.sin(a),.07)],.14,mat(c,.7,bump=.5,ns=20),True)
    light('SUN',(-6,-3,18),(0,0,0),4.4 if not deep else .55,'#fff4da' if not deep else '#7fb8ff',.03);light('AREA',(6,-8,10),(0,4,0),700 if not deep else 160,'#9fe6ff',6)
    if deep:light('SPOT',(0,-9,9),(0,2,0),2600,'#ffe0a0',.5,48)
    if wide:look((0,-10.4,10.0),(0,1.5,.3),50,2049,1152,'reef-d')
    else:look((0,-11.4,12.6),(0,.45,0),44.5,780*13//10,1688*13//10,'reef-m' if not deep else 'reef-x')
    FOG=None

def crew():
    def base():
        global GL;GL=True
        reset();world('#8fb4cc',.55);light('AREA',(-3,-5,5),(0,0,1),420,'#ffe2b8',2.5);light('AREA',(4,2,4),(0,0,1.2),520,'#5fdcff',2);light('AREA',(0,-6,1),(0,0,1),60,'#ffffff',3)
    ink=mat;K='#15191e'
    def eyes(y,z,d,r=.085):
        for a in(-1,1):sph(a*d,y,z,r,mat(K,.15,coat=1),(1,.6,1.15));sph(a*d-.03,y-.05,z+.035,r*.28,mat('#ffffff',.3,emit=.8))
    def body(c,c2):
        sph(0,.05,-.25,.78,mat(c,.55),(1.15,.8,.85));tor(0,.02,.28,.46,.1,mat(c2,.35,.4 if c2=='#d9a04a' else 0))
    def shot(k):look((0,-9,2.3),(0,0,.62),19,420,420,'crew%d'%k,True)
    base();or_='#ff6a3d';body('#c4470f','#d9a04a');sph(0,0,1.05,.86,mat(or_,.3,coat=.8))
    for a in(-1,1):cyl(a*.86,0,1.05,.24,.2,mat('#d9a04a',.25,1),.03,(0,math.pi/2,0))
    cyl(0,-.62,1.05,.6,.36,mat('#d9a04a',.25,1),.05,(math.pi/2,0,0));sph(0,-.62,1.05,.52,mat('#fff3df',.4),(1,.5,1));eyes(-.9,1.05,.2);cyl(0,0,1.95,.15,.16,mat('#d9a04a',.25,1),.03);shot(0)
    base();body('#f8bb1a',K);sph(0,0,1.0,.8,mat('#a06a48',.6));sph(0,.05,1.12,.84,mat(K,.35,coat=.5),(1,1,.86));box(0,-.62,1.02,1.32,.42,.62,mat('#f8bb1a',.35,coat=.6),.16);box(0,-.8,1.04,1.1,.14,.42,mat('#eafaff',.12,coat=1),.1);eyes(-.88,1.04,.24);y=mat('#f8bb1a',.35,coat=.6);tube([(.5,-.55,.3),(.95,-.3,.35),(1.02,-.1,.8),(1.0,0,1.5),(.98,0,2.05)],.085,y);cyl(.98,0,2.02,.1,.26,mat(or_,.4),.02);shot(1)
    base();body('#3d7288','#9fb8c2');cyl(0,0,1.0,.68,1.36,mat('#7fb7c9',.3,.55),.05,r2=.86);cyl(0,0,1.62,.9,.16,mat('#3d7288',.3,.5),.04);cyl(0,0,.5,.76,.12,mat('#3d7288',.3,.5),.03);box(0,-.7,1.1,.98,.3,.5,mat('#2c5566',.3,.4),.1);box(0,-.8,1.1,.84,.18,.38,mat('#fffaf0',.4),.08);eyes(-.92,1.1,.2)
    t=tor(0,0,1.66,.8,.045,mat('#d7e6ec',.25,1),(math.radians(62),0,0));shot(2)
    base();body('#a3154a','#a3154a');sph(0,0,1.06,.62,mat('#4fd0c4',.25,alpha=.96),(1.18,1.05,.72));p=mat('#f2557f',.4,coat=.6);sph(-.06,-.52,1.12,.3,p,(1.35,.6,1));cyl(.43,-.52,1.12,.26,.36,p,.03,(0,-math.pi/2,0),3,.03);sph(-.22,-.7,1.2,.1,mat('#fffaf0',.3));sph(-.235,-.78,1.2,.055,mat(K,.1,coat=1))
    g=mat('#dffcff',.02,trans=1);sph(0,0,1.08,.9,g);tor(0,0,1.86,.42,.07,mat('#dffcff',.1,alpha=.7));shot(3)
    base();sk=mat('#5c7494',.55);body('#5c7494','#eef3f6');sph(0,.05,1.05,.88,sk,(1,.95,1));sph(0,-.36,.95,.62,mat('#6b2438',.6),(1.05,.85,.86));sph(0,-.5,.88,.5,mat('#f4c9a0',.55),(1.08,.9,.88));eyes(-.93,.95,.2)
    for i in range(7):
        a=math.radians(24+i*22);cyl(.52*math.cos(a),-.93+.12*abs(math.cos(a)),.98+.42*math.sin(a),.075,.17,mat('#fffaf0',.4),.0,(math.pi,0,0),4,.005)
    fn=sph(0,.25,1.95,.42,sk,(.28,1,1.1));
    for a in(-1,1):sph(a*.62,-.45,1.5,.09,mat(K,.1,coat=1))
    shot(4)
if 'crew' in WANT:crew()
GL=False
if 'cm' in WANT:cabin(False)
if 'cx' in WANT:cabin(False,True)
if 'rx' in WANT:reef(False,True)
if 'cd' in WANT:cabin(True)
if 'rm' in WANT:reef(False)
if 'rd' in WANT:reef(True)
