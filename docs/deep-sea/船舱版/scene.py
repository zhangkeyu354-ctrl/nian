# blender -b --factory-startup -P scene.py -- OUT SPP name,name
import bpy,math,sys,random
from mathutils import Vector
A=sys.argv[sys.argv.index('--')+1:];OUT=A[0];SPP=int(A[1]);WANT=A[2].split(',')
D='D:/claude-tmp/dsv/'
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
def cabin(wide):
    global GL
    reset();GL=False;world('#1a3c58',.55)
    Y=5.2;W=Y+.1
    teak=mat('#a4602f',.42,0,.3,c2='#6d3817',scale=(.35,5,5),ns=2.4,bump=.12);dark=mat('#2b5763',.5,c2='#234753',ns=2);panel=mat('#34636c',.45,coat=.3);brass=mat('#d9a04a',.24,1);brassd=mat('#a97431',.35,1,c2='#7d5220',ns=5)
    k=0;y=-13
    while y<Y:
        for i in range(-4,5):box(i*6+(3 if k%2 else 0),y+.4,-.15,5.97,.78,.3,teak,.03)
        y+=.8;k+=1
    box(0,-4,-.6,44,19,.2,mat('#1a0c05',.9),0)
    xs=[0] if not wide else [-6.3,0,6.3];wx=3.0 if not wide else 2.62;wz=2.05 if not wide else 1.75;zc=2.75 if not wide else 2.35
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,W+.2,6));w=bpy.context.object;w.scale=(44,.4,14);bpy.ops.object.transform_apply(location=False,scale=True);fin(w,dark,0,False)
    for x in xs:
        bpy.ops.mesh.primitive_cylinder_add(radius=1,depth=3,location=(x,W,zc),rotation=(math.pi/2,0,0),vertices=96);q=bpy.context.object;q.scale=(wx,wz,1);q.hide_render=True;m=w.modifiers.new('c','BOOLEAN');m.object=q;m.operation='DIFFERENCE'
        t=tor(x,W-.02,zc,1,.075,brass,(math.pi/2,0,0));t.scale=(wx+.04,wz+.04,1.9)
        t=tor(x,W,zc,1,.04,brassd,(math.pi/2,0,0));t.scale=(wx+.42,wz+.4,1.6)
        for i in range(20):
            a=i/20*math.tau;sph(x+(wx+.25)*math.cos(a),W-.05,zc+(wz+.24)*math.sin(a),.07,brassd)
    # 舱壁上部：横梁、铆钉、管子、吊灯
    for z in(5.75 if not wide else 5.0,9.2):
        box(0,W-.12,z,44,.3,.34,panel,.05)
        for i in range(-24,25):sph(i*.62,W-.3,z,.05,brassd)
    pipe=mat('#c0562f',.35,.6)
    for s in(-1,1):
        x0=s*(4.0 if not wide else 9.75);tube([(x0,W-.2,13),(x0,W-.2,8),(x0,W-.2,3),(x0,W-.2,.2)],.13,pipe)
        for z in(3.6,5.6,7.4):cyl(x0,W-.2,z,.19,.16,brass,.02)
    if not wide:
        for x,z,r in((-2.4,7.4,.62),(2.4,7.4,.62)):
            cyl(x,W-.14,z,r,.24,brass,.04,(math.pi/2,0,0))
    face=mat('#f6ecd2',.4,emit=.12);red=mat('#d8452a',.4);ink=mat('#22303a',.5)
    for x,z,q in ([(-2.4,7.4,.62),(2.4,7.4,.62)] if not wide else [(-3.15,3.75,.42),(3.15,3.75,.42)]):
        cyl(x,W-.12,z,q,.22,brass,.04,(math.pi/2,0,0));cyl(x,W-.27,z,q*.82,.03,face,0,(math.pi/2,0,0))
        for i in range(9):
            a=math.radians(-30+i*30);box(x+q*.66*math.cos(a),W-.292,z+q*.66*math.sin(a),q*.16,.01,q*.05,ink,0,(0,-a,0))
        a=math.radians(55 if x<0 else 130);box(x+q*.25*math.cos(a),W-.3,z+q*.25*math.sin(a),q*.62,.012,q*.07,red,0,(0,-a,0));cyl(x,W-.31,z,q*.1,.03,brass,0,(math.pi/2,0,0))
    box(0,Y-.28,.12,44,.5,.5,mat('#6d3817',.4,0,.4,c2='#4a240e',scale=(.3,4,4),bump=.1),.08)
    tube([(-22,Y-.62,.42),(-5,Y-.62,.42),(5,Y-.62,.42),(22,Y-.62,.42)],.055,brass)
    for x in range(-12,13,3):cyl(x+1.5,Y-.62,.22,.05,.42,brass,0)
    mx=3.72 if not wide else 7.6;y0,y1=(-3.4,3.7) if not wide else (-3.6,3.3);cy=(y0+y1)/2;my=(y1-y0)/2
    bpy.ops.mesh.primitive_plane_add(size=1,location=(0,cy,.012));o=bpy.context.object;o.scale=(mx*2,my*2,1);bpy.ops.object.transform_apply(location=False,scale=True)
    o.data.materials.append(mat('#ffffff',.85,img='map.png'));q=o.modifiers.new('s','SOLIDIFY');q.thickness=.02
    if not wide:
        for v,uv in zip(o.data.uv_layers[0].data,[(1,0),(1,1),(0,1),(0,0)]):v.uv=uv
    if wide:
        for sx in(-1,1):cyl(sx*(mx+.02),cy,.09,.1,my*2+.15,mat('#e6d3a4',.8),0,(math.pi/2,0,0))
    else:
        for sy in(y0,y1):cyl(0,sy,.09,.1,mx*2+.15,mat('#e6d3a4',.8),0,(0,math.pi/2,0))
    if wide:
        px,py=10.2,1.6;cyl(px,py,.12,.8,.24,brass,.06);cyl(px,py,.245,.64,.02,face,0);box(px,py,.275,1.0,.1,.02,red,0,(0,0,.9));cyl(px,py,.29,.06,.05,brass,.01)
        for i in range(4):tor(-10.2,1.6,.08+i*.13,.85-i*.03,.085,mat('#d8bd84',.9,c2='#b7935a',ns=14,bump=.5))
    light('AREA',(-6,-9,11),(0,1,0),2700 if not wide else 4000,'#ffe2ba',4)
    light('AREA',(5,-7,9),(0,5,5),1300 if not wide else 2200,'#ffd09a',3)
    for x in xs:light('SPOT',(x,W-.35,3.0),(x,-1,0),420,'#7fe8ff',1.2,120)
    light('SPOT',(0,-3,9),(0,0,0),500,'#ffb468',.8,80)
    from bpy_extras.object_utils import world_to_camera_view as wv
    cd.sensor_fit='HORIZONTAL';H=1200 if not wide else 1000;WU=390 if not wide else 1366
    cam.location=(0,-15,15.5) if not wide else (0,-14.5,13.5);cam.rotation_euler=(Vector((0,1.2,0))-cam.location).to_track_quat('-Z','Y').to_euler();cd.angle=math.radians(21.5 if not wide else 52);cd.clip_end=500
    rx=(936 if not wide else 1912);sc.render.resolution_x=rx;sc.render.resolution_y=round(rx*H/WU);bpy.context.view_layer.update()
    want=.35 if not wide else .36
    f=lambda p:wv(sc,cam,Vector(p))
    for _ in range(3):
        cy0=1-f((0,Y-.62,0)).y;cd.shift_y+=(cy0-want)*-1*H/WU;bpy.context.view_layer.update()
    print('GEO','d' if wide else 'm','seam',round((1-f((0,Y-.62,0)).y)*H,1),'win',[[round(f((x,W,zc)).x*WU,1),round((1-f((x,W,zc)).y)*H,1),round((f((x+wx,W,zc)).x-f((x,W,zc)).x)*WU,1),round((f((x,W,zc+wz)).y-f((x,W,zc)).y)*H,1)] for x in xs],flush=True)
    sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.filepath=OUT+('/cabin-d' if wide else '/cabin-m')+'.png';bpy.ops.render.render(write_still=True);print('OK',flush=True)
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

def skin(top,belly,z0,z1,stripe=False,rough=.45,emit=0):
    m=bpy.data.materials.new('sk');m.use_nodes=True;t=m.node_tree;N=t.nodes;p=next(n for n in N if n.type=='BSDF_PRINCIPLED');p.inputs['Roughness'].default_value=rough;p.inputs['Coat Weight'].default_value=.35
    co=N.new('ShaderNodeTexCoord');sp=N.new('ShaderNodeSeparateXYZ');t.links.new(co.outputs['Object'],sp.inputs[0]);mr=N.new('ShaderNodeMapRange');mr.inputs[1].default_value=z0;mr.inputs[2].default_value=z1;t.links.new(sp.outputs[2],mr.inputs[0])
    r=N.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=.42;e[1].position=.58;e[0].color=hx(belly);e[1].color=hx(top);t.links.new(mr.outputs[0],r.inputs[0]);t.links.new(r.outputs[0],p.inputs['Base Color'])
    if stripe:
        w=N.new('ShaderNodeTexWave');w.bands_direction='Z';w.inputs['Scale'].default_value=1.7;w.inputs['Distortion'].default_value=.4;t.links.new(co.outputs['Object'],w.inputs[0]);b=N.new('ShaderNodeBump');b.inputs['Strength'].default_value=.55;b.inputs['Distance'].default_value=.12;mm=N.new('ShaderNodeMath');mm.operation='MULTIPLY';iv=N.new('ShaderNodeMath');iv.operation='LESS_THAN';iv.inputs[1].default_value=.46;t.links.new(mr.outputs[0],iv.inputs[0]);t.links.new(w.outputs[1],mm.inputs[0]);t.links.new(iv.outputs[0],mm.inputs[1]);t.links.new(mm.outputs[0],b.inputs['Height']);t.links.new(b.outputs[0],p.inputs['Normal'])
    if emit:t.links.new(r.outputs[0],p.inputs['Emission Color']);p.inputs['Emission Strength'].default_value=emit
    return m
def loft(rows,m,seg=28):
    """rows: x, 上下半径, 前后半径, z 中心"""
    v=[];f=[]
    for x,a,b,z in rows:
        for i in range(seg):
            t=i/seg*math.tau;v.append((x,b*math.cos(t),z+a*math.sin(t)))
    for r in range(len(rows)-1):
        for i in range(seg):f.append((r*seg+i,r*seg+(i+1)%seg,(r+1)*seg+(i+1)%seg,(r+1)*seg+i))
    f.append(tuple(range(seg)));f.append(tuple(reversed(range((len(rows)-1)*seg,len(rows)*seg))))
    me=bpy.data.meshes.new('l');me.from_pydata(v,[],f);o=bpy.data.objects.new('l',me);sc.collection.objects.link(o);me.materials.append(m)
    for q in me.polygons:q.use_smooth=True
    d=o.modifiers.new('s','SUBSURF');d.levels=d.render_levels=2;return o
def fin2(pts,m,thick=.12,loc=(0,0,0),rot=(0,0,0)):
    """平面轮廓（x,z）挤出成鳍"""
    n=len(pts);v=[(x,-thick/2,z) for x,z in pts]+[(x,thick/2,z) for x,z in pts];f=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    me=bpy.data.meshes.new('f');me.from_pydata(v,[],f);o=bpy.data.objects.new('f',me);sc.collection.objects.link(o);me.materials.append(m);o.location=loc;o.rotation_euler=rot
    b=o.modifiers.new('b','BEVEL');b.width=thick*.42;b.segments=3
    d=o.modifiers.new('s','SUBSURF');d.levels=d.render_levels=2
    for q in me.polygons:q.use_smooth=True
    return o
def look2(name,w,h,span,at=(0,0,0),frm=(0,-30,1.5)):
    cam.location=frm;cam.rotation_euler=(Vector(at)-cam.location).to_track_quat('-Z','Y').to_euler();cd.type='ORTHO';cd.ortho_scale=span;sc.render.resolution_x=w;sc.render.resolution_y=h;sc.render.film_transparent=True;sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA';sc.render.filepath=OUT+'/'+name+'.png';bpy.ops.render.render(write_still=True);print('OK',name,flush=True)
def sea0(k=1):
    global GL;GL=True;reset();world('#3f93bf',.75);light('AREA',(-2,-4,9),(0,0,0),900*k,'#dff6ff',5);light('AREA',(3,-9,-2),(0,0,0),420*k,'#9fdcf2',6)
def animals():
    K='#0d1418'
    sea0(1.25);W=skin('#1f5c90','#d6eaf0',-2.3,1.35,True)
    loft([(-6.6,.16,.12,1.35),(-5.6,.3,.22,.95),(-4.2,.62,.5,.5),(-2.4,1.15,.95,.12),(-.2,1.6,1.4,-.1),(2,1.78,1.6,-.15),(4,1.6,1.45,-.12),(5.3,1.14,1.08,-.05),(5.95,.66,.66,-.02),(6.25,.28,.3,0),(6.32,.05,.05,0)],W)
    top=mat('#1b5384',.45,coat=.35)
    for s_ in(-1,1):fin2([(0,0),(-.9,s_*.55),(-1.9,s_*1.7),(-2.5,s_*2.1),(-2.0,s_*.8),(-1.3,0)],top,.2,(-6.2,0,1.3),(.95 if s_>0 else -.75,-.35,0))
    fin2([(.7,0),(.1,-.7),(-1.1,-2.3),(-1.9,-2.7),(-1.5,-1.4),(-.7,0)],top,.24,(2.0,-1.35,-.75),(.5,0,0));fin2([(.6,0),(-.3,.75),(-.75,.8),(-.6,0)],top,.2,(-2.9,0,1.05))
    sph(4.35,-1.3,.12,.2,mat(K,.12,coat=1),(1,.6,1));sph(4.28,-1.42,.2,.055,mat('#ffffff',.3,emit=1));tube([(6.05,-.35,-.42),(5.2,-1.05,-.5),(4.3,-1.36,-.42),(3.7,-1.5,-.2)],.05,mat('#0f3557',.6))
    look2('whale',1000,440,16.6,(-.9,0,-.3))
    for k,(a,b,c) in enumerate((('#ff8a3a','#ffe0a8','#ffb14a'),('#ffd23f','#fff3c0','#ffe27a'))):
        sea0(1.1);loft([(-1.5,.12,.06,0),(-1.0,.3,.14,0),(-.2,.62,.3,0),(.6,.66,.34,0),(1.15,.44,.26,0),(1.42,.22,.15,-.02),(1.54,.05,.05,-.02)],skin(a,b,-.75,.35))
        f=mat(c,.4,coat=.5);fin2([(0,0),(-.75,.62),(-.95,.6),(-.7,0),(-.95,-.6),(-.75,-.62)],f,.09,(-1.35,0,0));fin2([(.5,0),(-.1,.5),(-.75,.42),(-.7,0)],f,.08,(.15,0,.55));fin2([(.2,0),(-.4,-.45),(-.6,-.05)],f,.08,(.3,-.34,-.1),(.5,0,0))
        if k==0:
            for x in(.55,-.35):tor(x,0,0,.47 if x>0 else .43,.05,mat('#fffaf0',.4),(0,math.pi/2,0)).scale=(1.28 if x>0 else 1.22,.68 if x>0 else .62,1.4)
        sph(1.02,-.24,.12,.13,mat('#ffffff',.3),(1,.5,1));sph(1.06,-.31,.12,.075,mat(K,.1,coat=1),(1,.5,1));look2('fish%d'%k,200,130,3.6)
    sea0(1);p=mat('#ff8fc4',.25,coat=.6,emit=.35,alpha=.88);bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=48,ring_count=24,location=(0,0,.9));o=bpy.context.object;o.scale=(1.15,1.15,.95);o.data.materials.append(p)
    import bmesh
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z<-.18],context='VERTS');bm.to_mesh(o.data);bm.free();o.modifiers.new('s','SOLIDIFY').thickness=.09
    for q in o.data.polygons:q.use_smooth=True
    for i in range(12):
        a=i/12*math.tau;sph(1.08*math.cos(a),1.08*math.sin(a),.74,.13,mat('#ffd0e6',.3,emit=.6))
    sph(0,0,1.0,.55,mat('#ffe3a0',.4,emit=1.4),(1,1,.7));q=mat('#ffb5da',.35,emit=.5,alpha=.9)
    for i in range(7):
        x=-.78+i*.26;tube([(x,-.2,.75),(x+.16*math.sin(i*2),-.2,0),(x-.18*math.cos(i*1.7),-.2,-.9),(x+.14*math.sin(i*1.3),-.2,-1.5-.5*(i%3))],.06 if i%2 else .1,q)
    look2('jelly',240,420,5.0,(0,0,-.45))
    sea0(.55);B=skin('#3a2f5c','#6b4a72',-1.6,.4,False,.55);loft([(-2.6,.2,.14,.1),(-1.9,.5,.4,.08),(-.9,1.25,1.0,0),(.2,1.65,1.35,-.05),(1.2,1.55,1.3,-.1),(1.8,1.15,1.1,-.13),(2.15,.6,.66,-.18),(2.28,.12,.14,-.2)],B)
    f=mat('#5a3f78',.5);fin2([(0,0),(-.9,.95),(-1.25,.8),(-1.0,0),(-1.25,-.8),(-.9,-.95)],f,.12,(-2.4,0,.1));fin2([(.6,0),(-.2,.8),(-.9,.55),(-.8,0)],f,.1,(-.5,0,1.35));fin2([(.2,0),(-.7,-.6),(-.9,0)],f,.1,(-.1,-1.3,-.3),(.5,0,0))
    sph(1.25,-.88,-.6,.72,mat('#1c0b1c',.7),(1.05,.7,.62),(0,.25,0))
    for i in range(8):
        a=i/7;x=.68+a*1.3;cyl(x,-1.32+.28*a,-.2-.08*math.sin(a*3),.07,.32,mat('#fff6dd',.35),0,(math.pi,0,0),12,.005)
        if i%2==0:cyl(x+.06,-1.3+.28*a,-.98+.1*a,.07,.3,mat('#fff6dd',.35),0,(0,0,0),12,.005)
    sph(1.0,-1.12,.55,.3,mat('#f6f0d8',.3),(1,.6,1));sph(1.06,-1.28,.55,.14,mat(K,.1,coat=1),(1,.6,1));tube([(.6,-.2,1.5),(1.0,-.4,2.6),(2.0,-.6,2.75),(2.55,-.7,2.0)],.06,f);sph(2.55,-.7,1.85,.24,mat('#eaff9a',.3,emit=9));light('POINT',(2.5,-1.6,1.4),(0,0,0),190,'#e6ff9a',.3)
    look2('angler',520,400,7.4,(-.2,0,.4))
    sea0(.5);light('AREA',(3,-9,5),(0,0,0),700,'#ffe0a8',2);sph(0,.8,0,3.0,mat('#0b3a55',.55,c2='#06273c',ns=3,bump=.4),(1.25,.5,1));sph(0,-.35,0,1.95,mat('#ffb52e',.22,coat=1,emit=.55,c2='#e2641a',scale=(1,1,1),ns=5),(1,.55,1));sph(0,-1.28,0,.95,mat('#06090c',.06,coat=1),(.42,.35,1.25))
    tor(0,-.55,0,2.08,.2,mat('#0a2c42',.5),(math.pi/2,0,0));look2('eye',420,420,5.6)
if 'crew' in WANT:crew()
GL=False
if 'cm' in WANT:cabin(False)
if 'cd' in WANT:cabin(True)
if 'an' in WANT:animals()
