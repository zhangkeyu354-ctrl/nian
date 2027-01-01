"""拍卖槌和底座，Blender 渲染成透明图。用法：python3.13 gavel.py 输出目录"""
import bpy, math, sys
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; out=sys.argv[1]
lin=lambda h:[((int(h[i:i+2],16)/255)**2.2) for i in (1,3,5)]+[1]
def wood(c1,c2,ax):
    m=bpy.data.materials.new('w');m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];tc=n.nodes.new('ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=ax;t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=5;t.inputs['Detail'].default_value=9;t.inputs['Distortion'].default_value=.6
    r=n.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.34;r.color_ramp.elements[0].color=lin(c1);r.color_ramp.elements[1].position=.66;r.color_ramp.elements[1].color=lin(c2);n.links.new(tc.outputs['Object'],mp.inputs[0]);n.links.new(mp.outputs[0],t.inputs[0]);n.links.new(t.outputs[0],r.inputs[0]);n.links.new(r.outputs[0],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.24;b.inputs['Coat Weight'].default_value=.35;b.inputs['Coat Roughness'].default_value=.08;return m
brass=bpy.data.materials.new('b');brass.use_nodes=True;p=brass.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=lin('#d9a548');p.inputs['Metallic'].default_value=1;p.inputs['Roughness'].default_value=.2
def lathe(prof,m,rot=(0,0,0),loc=(0,0,0),n=96):
    v=[];f=[]
    for z,r in prof:
        for i in range(n): a=i/n*math.tau;v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(prof)-1):
        for i in range(n): k=(i+1)%n;f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    f.append(tuple(range(n))[::-1]);f.append(tuple((len(prof)-1)*n+i for i in range(n)))
    me=bpy.data.meshes.new('l');me.from_pydata(v,[],f);o=bpy.data.objects.new('l',me);bpy.context.collection.objects.link(o);me.materials.append(m);[setattr(q,'use_smooth',True) for q in me.polygons];o.rotation_euler=rot;o.location=loc;e=o.modifiers.new('e','EDGE_SPLIT');e.split_angle=.7;b=o.modifiers.new('b','BEVEL');b.width=.008;b.segments=3;return o
W1=wood('#3a160a','#8a4420',(3,3,.5));W2=wood('#4a1e0e','#a0562a',(3,3,.4))
gav=[lathe([(-.50,.0),(-.50,.25),(-.46,.30),(-.36,.30),(-.33,.25),(-.30,.25),(-.27,.285),(-.10,.27),(0,.265),(.10,.27),(.27,.285),(.30,.25),(.33,.25),(.36,.30),(.46,.30),(.50,.25),(.512,.20),(.50,.18),(.512,.16),(.525,.08),(.53,.0)],W1)]
for s in(-1,1): gav.append(lathe([(-.022,.27),(-.015,.262),(.015,.262),(.022,.27)],brass,(0,0,0),(0,0,s*.315)))
gav.append(lathe([(.2,.075),(.5,.06),(1.0,.052),(1.5,.062),(1.9,.085),(2.1,.095),(2.2,.08),(2.25,.05),(2.27,.0)],W2,(0,math.pi/2,0)));gav.append(lathe([(.26,.095),(.27,.105),(.31,.105),(.32,.095)],brass,(0,math.pi/2,0)))
base=[lathe([(0,0),(0,.55),(.05,.60),(.11,.60),(.14,.54),(.17,.50),(.24,.50),(.26,.47),(.26,.0)],W1,(0,0,0),(0,0,-1.5)),lathe([(0,.505),(.012,.515),(.03,.515),(.042,.505)],brass,(0,0,0),(0,0,-1.35))]
def area(loc,e,sz,rot): l=bpy.data.lights.new('a','AREA');l.energy=e;l.size=sz;o=bpy.data.objects.new('a',l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=rot
area((-3.2,-2.2,2.6),170,1.6,(.85,-.75,0));area((3,-2,2),90,1.5,(.9,.9,0));area((0,3,2),120,3,(-1,0,0))
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(1,.98,.95,1);w.node_tree.nodes['Background'].inputs[1].default_value=.55
c=bpy.data.cameras.new('c');c.type='ORTHO';cam=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(cam);S.camera=cam
S.render.engine='CYCLES';S.cycles.samples=48;S.cycles.use_denoising=True;S.render.film_transparent=True;S.view_settings.view_transform='Standard';S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA'
def shot(on,off,ctr,wd,px,py,name):
    for o in on: o.hide_render=False
    for o in off: o.hide_render=True
    c.ortho_scale=wd;S.render.resolution_x=px;S.render.resolution_y=py;a=.30;cam.location=(ctr[0],-6*math.cos(a),ctr[1]+6*math.sin(a));cam.rotation_euler=(math.pi/2-a,0,0);S.render.filepath=f'{out}/{name}.png';bpy.ops.render.render(write_still=True)
shot(gav,base,(.97,0),2.75,660,312,'gavel');shot(base,gav,(0,-1.37),1.35,324,168,'block')
