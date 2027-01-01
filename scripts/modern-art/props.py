"""金币、火漆、盖画的红布，Blender 渲染成透明图。用法：python3.13 props.py 输出目录 [coin seal cloth]"""
import bpy, math, sys
from mathutils import noise, Vector
out=sys.argv[1];want=sys.argv[2:] or ['coin','seal','cloth']
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene
lin=lambda h:[((int(h[i:i+2],16)/255)**2.2) for i in (1,3,5)]+[1]
def mat(c,metal,rough,coat=0,sheen=0):
    m=bpy.data.materials.new('m');m.use_nodes=True;p=m.node_tree.nodes['Principled BSDF'].inputs;p['Base Color'].default_value=lin(c);p['Metallic'].default_value=metal;p['Roughness'].default_value=rough;p['Coat Weight'].default_value=coat;p['Coat Roughness'].default_value=.12;p['Sheen Weight'].default_value=sheen;return m
def obj(v,f,m,smooth=True):
    me=bpy.data.meshes.new('l');me.from_pydata(v,[],f);o=bpy.data.objects.new('l',me);bpy.context.collection.objects.link(o);me.materials.append(m)
    for q in me.polygons:q.use_smooth=smooth
    return o
def lathe(prof,m,wob=0,n=160):
    v=[];f=[]
    for r,z in prof:
        for i in range(n):
            a=i/n*math.tau;k=1+wob*noise.noise(Vector((math.cos(a)*1.3,math.sin(a)*1.3,4)))*(r/1.0)**2;v.append((r*k*math.cos(a),r*k*math.sin(a),z))
    for j in range(len(prof)-1):
        for i in range(n):k=(i+1)%n;f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    f.append(tuple(range(n))[::-1]);f.append(tuple((len(prof)-1)*n+i for i in range(n)));o=obj(v,f,m);e=o.modifiers.new('e','EDGE_SPLIT');e.split_angle=.6;return o
def box(x,y,z,w,h,d,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.scale=(w,h,d);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m);b=o.modifiers.new('b','BEVEL');b.width=.025;b.segments=4
    for q in o.data.polygons:q.use_smooth=True
    return o
def frame(s,t,z,d,m):return [box(0,s*1.12,z,2*s+t,t,d,m),box(0,-s*1.12,z,2*s+t,t,d,m),box(s,0,z,t,2.24*s+t,d,m),box(-s,0,z,t,2.24*s+t,d,m)]
def group(L):
    e=bpy.data.objects.new('g',None);bpy.context.collection.objects.link(e)
    for o in L:o.parent=e
    return e
def area(loc,e,sz):
    l=bpy.data.lights.new('a','AREA');l.energy=e;l.size=sz;o=bpy.data.objects.new('a',l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler()
area((-3,3,4),260,1.8);area((3.4,1,3),60,1);area((0,-4,2.5),70,2.4)
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,.97,.92,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
c=bpy.data.cameras.new('c');c.type='ORTHO';cam=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(cam);S.camera=cam;cam.location=(0,0,8)
S.render.engine='CYCLES';S.cycles.samples=40;S.cycles.use_denoising=True;S.render.film_transparent=True;S.view_settings.view_transform='Standard';S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
parts={}
def shot(name,L,wd,px,py):
    for k,v in parts.items():
        for o in v:o.hide_render=k!=L
    c.ortho_scale=wd;S.render.resolution_x=px;S.render.resolution_y=py;S.render.filepath=f'{out}/{name}.png';bpy.ops.render.render(write_still=True)
if 'coin' in want:
    g=mat('#ecb352',1,.22);face=[(.0,.09),(.80,.09),(.84,.13),(.95,.13),(1,.09),(1,-.09),(.95,-.13),(.84,-.13),(.80,-.09),(0,-.09)]
    parts['coin']=[lathe(face[::-1],g)]+frame(.36,.10,.10,.07,g)+frame(.36,.10,-.10,.07,g)+[box(0,0,.10,.30,.36,.04,g),box(0,0,-.10,.30,.36,.04,g)];G=group(parts['coin'])
    for i in range(12):G.rotation_euler=(.18,i/12*math.pi,0);shot(f'coin{i:02d}','coin',2.1,80,80)
    G.rotation_euler=(-1.12,0,0);shot('coinlay','coin',2.1,168,108)
if 'seal' in want:
    r=mat('#b3140d',0,.3,.5);parts['seal']=[lathe([(0,.02),(.62,.02),(.66,.08),(.70,.16),(.80,.19),(.92,.15),(1,.05),(1.02,-.05),(0,-.05)][::-1],r,.16)]+frame(.27,.08,.05,.09,r);group(parts['seal']).rotation_euler=(0,0,.12);shot('seal','seal',2.35,168,168)
if 'cloth' in want:
    r=mat('#a5150e',0,.7,0,.12);w.node_tree.nodes['Background'].inputs[1].default_value=.12;[bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type=='LIGHT'];area((-4,1.6,2.2),330,1.2);area((2,3,4),60,2);W,H=1.0,1.25;nx,ny=260,320;v=[];f=[]
    for j in range(ny+1):
        t=j/ny
        for i in range(nx+1):
            x=(i/nx-.5)*2;k=.25+.75*t;q=x+.10*noise.noise(Vector((x*1.7,t*1.6,3)));z=.13*k*(1-abs(math.sin(q*6.2+.5*math.sin(t*2.6)+.6))**1.5*2)+.05*k*math.sin(q*19+t*2)+.12*noise.noise(Vector((x*2.2,t*2.0,1)))+.035*noise.noise(Vector((x*6,t*4,7)))
            sag=.05*math.cos(x*math.pi/2)*(1-t)*-1; y=H*(1-2*t)+sag-.03*t*math.sin(x*11+1.4*math.sin(t*2.2)+.8);v.append((x*W*(1+.05*t),y,z+.09*math.exp(-((1-t)*9)**0-((t)*26))))
    for j in range(ny):
        for i in range(nx):a=j*(nx+1)+i;f.append((a,a+nx+1,a+nx+2,a+1))
    parts['cloth']=[obj(v,f,r)];shot('cloth','cloth',2.66,480,596)
