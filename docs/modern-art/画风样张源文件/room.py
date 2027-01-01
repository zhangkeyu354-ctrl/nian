import sys; A=sys.argv[1:]; sys.argv=['x']; exec(open('/tmp/work/blref.py').read()); import os
def img(p,cs='sRGB'): i=bpy.data.images.load(p,check_existing=True); i.colorspace_settings.name=cs; return i
def texmat(p,rough=.55,spec=.3,emit=0,bump=0):
    m=bpy.data.materials.new('t');m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexImage');t.image=img(p);n.links.new(t.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=rough
    if emit: n.links.new(t.outputs[0],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=emit
    if bump: q=n.nodes.new('ShaderNodeBump');q.inputs['Strength'].default_value=bump;q.inputs['Distance'].default_value=.01;n.links.new(t.outputs[0],q.inputs['Height']);n.links.new(q.outputs[0],b.inputs['Normal'])
    return m
def quad(c,w,h,m,y=0):  # facing -Y
    x,z=c;o=obj('q',[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)],[(0,1,2,3)],m,False);u=o.data.uv_layers.new();
    for i,c_ in enumerate([(0,0),(1,0),(1,1),(0,1)]): u.data[i].uv=c_
    return o
def sweep(c,w,h,prof,m,y=0):
    """prof: list (out, depth toward viewer)"""
    x,z=c;v=[];f=[]
    for (o,d) in prof:
        for sx,sz in((-1,-1),(1,-1),(1,1),(-1,1)): v.append((x+sx*(w/2+o),y-d,z+sz*(h/2+o)))
    for i in range(len(prof)-1):
        for k in range(4): a=i*4+k;b=i*4+(k+1)%4; f.append((a,b,b+4,a+4))
    return obj('f',v,f,m,False)
def sph(r,m,n=10):
    return lathe([(r*math.sin(math.pi*i/n)+1e-4,-r*math.cos(math.pi*i/n)) for i in range(n+1)],m,n=14)
def gold(bump=True,c='#c98f2e'):
    m=mat(c,.27,1.0);n=m.node_tree;b=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=16;t.inputs['Detail'].default_value=8
    r=n.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.3;r.color_ramp.elements[0].color=(*lin('#8a4f14'),1);r.color_ramp.elements[1].position=.6;r.color_ramp.elements[1].color=(*lin('#e9b650'),1);n.links.new(t.outputs[0],r.inputs[0]);n.links.new(r.outputs[0],b.inputs['Base Color'])
    return m
def gilt(c,w,h,y=0,s=1.):
    G=gold();P=[(-.005,.02),(.0,.05),(.02,.055),(.03,.035),(.045,.032),(.07,.05),(.10,.10),(.125,.125),(.145,.125),(.155,.105),(.17,.10),(.19,.085),(.20,.05),(.20,0)]
    P=[(a*s,b*s) for a,b in P];
    # smooth profile
    sweep(c,w,h,P,G,y)
    base=sph(.013*s,G);x,z=c
    def inst(px,pz,d,sc=(1,1,1),rot=0):
        o=bpy.data.objects.new('i',base.data);bpy.context.collection.objects.link(o);o.location=(px,y-d,pz);o.scale=sc;o.rotation_euler=(0,rot,0)
    off=.037*s
    for L,hor in((w+2*off,True),(h+2*off,False)):
        n=int(L/(.027*s));
        for i in range(n+1):
            t=-L/2+L*i/n
            for sg in(-1,1): inst(x+t,z+sg*(h/2+off),.036*s) if hor else inst(x+sg*(w/2+off),z+t,.036*s)
    # leaf scallops along the swell
    off=.085*s
    for L,hor in((w+2*off,True),(h+2*off,False)):
        n=int(L/(.06*s))
        for i in range(n):
            t=-L/2+L*(i+.5)/n
            for sg in(-1,1):
                for q in(-.5,.5): 
                    a=q*1.0
                    inst(x+t+q*.02*s,z+sg*(h/2+off),.078*s,(.75,1.0,2.6),a*sg) if hor else inst(x+sg*(w/2+off),z+t+q*.02*s,.078*s,(2.6,1.0,.75),-a*sg)
    for sx in(-1,1):
        for sz in(-1,1):
            X=x+sx*(w/2+.10*s);Z=z+sz*(h/2+.10*s)
            inst(X,Z,.125*s,(3,2,3))
            for k in range(9):
                a=k*2*math.pi/9;inst(X+.062*s*math.cos(a),Z+.062*s*math.sin(a),.11*s,(3.4,1.8,1.3),-a)
            for dx,dz in((-sx,0),(0,-sz)):
                for k in range(1,5): inst(X+dx*(.07+.045*k)*s,Z+dz*(.07+.045*k)*s,.118*s,(2.6-.4*k,1.6,2.6-.4*k))
    base.hide_render=True
def plain(c,w,h,m,y=0,o=.02,d=.05): sweep(c,w,h,[(0,.0),(0,d),(o,d),(o,0)],m,y)
def setup(w,h,s=64):
    sc=reset();sc.render.resolution_x=w;sc.render.resolution_y=h;sc.cycles.samples=s;sc.view_settings.view_transform='Standard';sc.cycles.max_bounces=5;return sc
def spot(loc,tgt,e,ang=50,c='#ffe0b0',blend=.7,size=.06):
    l=bpy.data.lights.new('s','SPOT');l.energy=e;l.spot_size=math.radians(ang);l.spot_blend=blend;l.color=lin(c);l.shadow_soft_size=size;o=bpy.data.objects.new('s',l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def damwall(w,h,z0,tile=.5,a='#4a0f1a',b='#7a1f2a'):
    m=bpy.data.materials.new('d');m.use_nodes=True;n=m.node_tree;B=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexImage');t.image=img('/tmp/work/ref/damask.png','Non-Color')
    mx=n.nodes.new('ShaderNodeMix');mx.data_type='RGBA';C=[i for i in mx.inputs if i.type=='RGBA'];C[0].default_value=(*lin(a),1);C[1].default_value=(*lin(b),1);n.links.new(t.outputs[0],mx.inputs[0]);n.links.new([o for o in mx.outputs if o.type=='RGBA'][0],B.inputs['Base Color'])
    rr=n.nodes.new('ShaderNodeMapRange');rr.inputs[3].default_value=.85;rr.inputs[4].default_value=.38;n.links.new(t.outputs[0],rr.inputs[0]);n.links.new(rr.outputs[0],B.inputs['Roughness'])
    o=quad((0,z0+h/2),w,h,m);
    for d in o.data.uv_layers[0].data: d.uv=(d.uv[0]*w/tile,d.uv[1]*h/(tile*1.4))
def wood(c1='#2a130a',c2='#5a2c14',rough=.3,sc=3,fl=0):
    m=mat(c1,rough);n=m.node_tree;b=n.nodes['Principled BSDF'];tc=n.nodes.new('ShaderNodeTexCoord');mp=n.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(sc*6,sc*.35,sc) if fl else (sc*.3,sc,sc*5);t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Detail'].default_value=8;t.inputs['Distortion'].default_value=1.2
    r=n.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.35;r.color_ramp.elements[0].color=(*lin(c1),1);r.color_ramp.elements[1].position=.65;r.color_ramp.elements[1].color=(*lin(c2),1)
    n.links.new(tc.outputs['Object'],mp.inputs[0]);n.links.new(mp.outputs[0],t.inputs[0]);n.links.new(t.outputs[0],r.inputs[0]);n.links.new(r.outputs[0],b.inputs['Base Color']);return m
def lamp(x,z,w=.5):
    br=mat('#b8862e',.25,1);o=lathe([(.03,-w/2),(.03,w/2)],br,(x,-.24,z),(0,math.pi/2,0));box((x,-.13,z+.0),(.02,.24,.02),br);box((x,-.01,z-.0),(.1,.02,.1),br)
    l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.size=w;l.size_y=.03;l.energy=7;l.color=lin('#ffd9a0');q=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(q);q.location=(x,-.24,z-.035);q.rotation_euler=(math.radians(38),0,0)
S=lambda n:f'/tmp/work/out/{n}.png'
def p1():  # phone backplate 780x1688 => wall 1.56 x 3.376 ; ortho
    sc=setup(1170,2532,48);world((.03,.02,.02),1);damwall(3,5,-1,.42)
    c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=3.376;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=(0,-5,1.688);o.rotation_euler=(math.pi/2,0,0);sc.camera=o
    # painting area centre z=2.06, .80 x 1.0
    quad((0,2.04),.80,1.0,mat('#777777',.8),-.03);gilt((0,2.04),.80,1.0);lamp(0,2.80,.42)
    w=wood();box((0,-.03,.52),(3,.06,1.04),w);box((0,-.06,1.06),(3,.14,.05),w);box((0,-.045,.98),(3,.1,.02),gold())
    for x in(-.52,0,.52): sweep((x,.5),.36,.66,[(0,.06),(.0,.075),(.02,.09),(.035,.075),(.04,.06)],w)
    spot((0,-2.6,4.4),(0,0,2.0),260,42);spot((-1.6,-2.4,3.6),(0,0,.9),60,60,'#ffc890');sc.view_settings.exposure=.5;render('/tmp/work/out/bg_p1.png')
def w1():
    sc=setup(1600,900,48);world((.05,.035,.03),1);damwall(9,5,-.5,.62);w=wood();box((0,-.03,.3),(9,.06,.9),w);box((0,-.06,.77),(9,.14,.05),w);box((0,-.045,.70),(9,.1,.02),gold())
    items=[('s1_sea0',-1.98,1.86,.72),('s1_street1',-.97,1.92,.86),('s1_flower0',.16,1.96,1.08),('s1_field0',1.25,1.92,.86),('s1_still1',2.22,1.86,.72)]
    for n,x,z,w_ in items: quad((x,z),w_,w_*1.25,texmat(S(n),.5),-.03);gilt((x,z),w_,w_*1.25,s=.95);spot((x,-2.6,4.3),(x,0,z-.1),130,26);lamp(x,z+w_*.625+.33,.36)
    # podium + hammer
    box((0,-1.35,.42),(1.05,.5,.95),w);box((0,-1.35,.91),(1.2,.62,.05),w);sweep((0,.45),.7,.6,[(0,.0),(.0,.03),(.03,.045),(.05,0)],gold(),-1.6)
    br=gold();lathe([(.001,0),(.13,0),(.14,.02),(.13,.045),(.001,.05)],w,(.12,-1.38,.935));H_=(.1,-1.4,1.06);lathe([(.001,-.13),(.05,-.13),(.06,-.11),(.055,-.07),(.05,0),(.055,.07),(.06,.11),(.05,.13),(.001,.13)],wood('#4a1c0c','#8a4220',.2),H_,(0,math.pi/2+.25,.5));lathe([(.012,0),(.016,.2),(.022,.36),(.001,.38)],wood('#4a1c0c','#8a4220',.2),H_,(.1,-math.pi/2-.16,.5+math.pi/2*3))
    for q in(-.075,.075): lathe([(.0565,-.008),(.0585,0),(.0565,.008)],br,(H_[0]+q*math.cos(.5)*.95,H_[1]+q*math.sin(.5)*.95,H_[2]-q*.25),(0,math.pi/2+.25,.5))
    spot((.8,-3.6,3.8),(0,-1.35,.9),110,30);sc.view_settings.exposure=1.15;cam((0,-5.9,1.74),(0,0,1.62),36);render('/tmp/work/out/wide1.png')
def w2():
    sc=setup(1600,900,36);world((.9,.95,1),.45);W_=mat('#f3f1ec',.9)
    quad((0,2.2),12,5.6,W_);fl=wood('#b08a5e','#d8b58a',.28,.8,1);box((0,-5,-.05),(12,10,.1),fl)
    for i in range(-20,21): box((i*.28,-5,.0005),(.004,10,.001),mat('#7a5a38',.9))
    obj('sw',[(-3.6,0,0),(-3.6,-10,0),(-3.6,-10,5),(-3.6,0,5)],[(0,1,2,3)],W_,False);box((0,-.02,.05),(12,.03,.1),mat('#dedad2'))
    for n,x,z,w_ in [('m_line2',-2.45,1.62,1.0),('m_orb3',-1.12,1.62,1.0),('m_cut0',.36,1.68,1.34),('m_flow0',1.82,1.62,1.0),('m_knife1',3.1,1.62,1.0)]:
        quad((x,z),w_,w_*1.25,texmat(S(n),.6),-.07);plain((x,z),w_,w_*1.25,mat('#d9b98a' if n!='m_cut0' else '#fafafa',.6),0,.014,.085);quad((x+w_/2+.10,z-w_*.5),.10,.07,mat('#ffffff'),-.006);spot((x,-3.,4.4),(x,0,z),75,30,'#fff3e2')
    area((1,-3.5,4.9),(0,-1,0),4,150,'#eef5ff')
    box((-.2,-2.2,.40),(1.7,.42,.07),wood('#7a4f2c','#a87444',.4));[box((x,-2.2,.18),(.07,.36,.37),mat('#1c1c1c',.5)) for x in(-.85,.45)]
    cam((.3,-6.3,1.62),(.3,0,1.5),33);render('/tmp/work/out/wide2.png')
def w3():
    sc=setup(1600,900,48);world((1,.97,.92),.55)
    wl=mat('#f2395a',.95);n=wl.node_tree;t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=30;t.inputs['Detail'].default_value=10;b=n.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.35;b.inputs['Distance'].default_value=.02;n.links.new(t.outputs[0],b.inputs['Height']);n.links.new(b.outputs[0],n.nodes['Principled BSDF'].inputs['Normal']);quad((0,1.5),9,4,wl)
    r=random.Random(4);K_=[('s3_fruit0',-2.28,1.6),('s3_phone0',-1.14,1.62),('s3_cat0',0,1.6),('s3_pool0',1.14,1.62),('s3_lips0',2.28,1.6)]
    def sheet(nm,x,z,w_,rot,dy,curl=.05):
        N=24;v=[];f=[];h=w_*1.25;cr=[r.uniform(.3,1)*curl for _ in range(4)]
        for j in range(N+1):
            for i in range(N+1):
                a,b_=i/N,j/N;d=sum(c*max(0,1-math.hypot(a-ca,b_-cb)/.34)**2 for c,(ca,cb) in zip(cr,[(0,0),(1,0),(0,1),(1,1)]))+.006*math.sin(a*5+x*3)*math.sin(b_*4)
                px,pz=(a-.5)*w_,(b_-.5)*h;v.append((x+px*math.cos(rot)-pz*math.sin(rot),-dy-d,z+px*math.sin(rot)+pz*math.cos(rot)))
        for j in range(N):
            for i in range(N): k=j*(N+1)+i;f.append((k,k+1,k+N+2,k+N+1))
        o=obj('s',v,f,texmat(nm,.8));u=o.data.uv_layers.new()
        for p in o.data.polygons:
            for li in p.loop_indices: k=o.data.loops[li].vertex_index;u.data[li].uv=((k%(N+1))/N,(k//(N+1))/N)
    for i,(nm,x,z) in enumerate([('s3_pool1',-2.9,.62),('s3_lips1',-1.72,.52),('s3_phone1',-.58,.5),('s3_fruit1',.6,.54),('s3_cat1',1.74,.5),('s3_lips0',2.88,.55),('s3_cat1',-2.75,2.75),('s3_fruit1',-1.62,2.82),('s3_pool1',-.5,2.8),('s3_lips1',.62,2.84),('s3_phone1',1.74,2.8),('s3_fruit0',2.85,2.78)]): sheet(S(nm),x,z,1.0,r.uniform(-.05,.05),.02+.012*i,.008)
    for i,(nm,x,z) in enumerate(K_): sheet(S(nm),x,z,1.10,r.uniform(-.045,.045),.20+.012*i,.05)
    area((-4,-4,5.5),(0,0,1.4),1.2,420,'#fff2dc');cam((0,-5.2,1.6),(0,0,1.62),31);render('/tmp/work/out/wide3.png')
def w4():
    sc=setup(1600,900,64);world((.35,.30,.24),.5);quad((0,1.9),10,5,mat('#d9c7a2',.95));fl=wood('#2a140b','#4a2716',.18,1.2);box((0,-5,-.05),(12,10,.1),fl);dk=wood('#1e0e08','#3c1d10',.35)
    box((0,-.06,3.42),(10,.16,.14),dk);box((0,-.03,.09),(10,.08,.18),dk)
    for x in(-3.05,3.05):
        box((x,-.1,1.7),(.13,.2,3.5),dk)
        for k in range(7): box((x+(.28+.16*k)*(1 if x>0 else -1),-.05,1.9),(.028,.05,3.0),dk)
        for k in range(12): box((x+.75*(1 if x>0 else -1),-.05,.55+k*.25),(1.3,.045,.024),dk)
    silk=['#8a9a86','#7a8f9a','#b58a7a','#3f4a52','#8a7a9a']
    for (n,x),s_ in zip([('s4_he1',-2.3),('s4_li1',-1.18),('s4_shan0',0),('s4_mei0',1.18),('s4_po1',2.3)],silk):
        w_=.86 if x else 1.06;z=1.92;h=w_*1.25
        quad((x,z+.04),w_+.16,h+.95,mat(s_,.75),-.035);quad((x,z),w_+.05,h+.05,mat('#efe6d0',.8),-.037);quad((x,z),w_,h,texmat(S(n),.85),-.039)
        for zz,rr,L in((z+.04+(h+.95)/2,.018,w_+.18),(z+.04-(h+.95)/2,.034,w_+.30)): lathe([(.001,-L/2),(rr*1.25,-L/2),(rr*1.25,-L/2+.05),(rr,-L/2+.05),(rr,L/2-.05),(rr*1.25,L/2-.05),(rr*1.25,L/2),(.001,L/2)],dk,(x,-.05,zz),(0,math.pi/2,0))
        for q in(-.16,.16): quad((x+q,z+.04+(h+.95)/2-.2),.03,.4,mat('#e6dcc4'),-.041)
        spot((x,-3,4.6),(x,0,z-.1),62,26,'#ffe2b8')
    # altar table with vase
    box((0,-.95,.42),(2.6,.46,.06),dk);[box((x,-.95,.2),(.08,.36,.42),dk) for x in(-1.15,1.15)]
    lathe(smoothprof([(.001,0),(.07,0),(.13,.1),(.12,.2),(.05,.3),(.045,.36),(.065,.38)]),mat('#7fa89a',.12),(-.95,-.95,.45));lathe(smoothprof([(.001,0),(.09,0),(.15,.06),(.16,.12),(.13,.15),(.11,.15)]),mat('#2c3a4a',.15),(.9,-.95,.45))
    sc.view_settings.exposure=1.5;area((-3,-4,4.6),(0,0,1.8),2.5,160,'#ffe6c0');cam((0,-6.3,1.75),(0,0,1.66),35);render('/tmp/work/out/wide4.png')
def prj(c,x0,z0,w,h):
    from bpy_extras.object_utils import world_to_camera_view as f
    bpy.context.view_layer.update();a=f(bpy.context.scene,c,Vector((x0-w/2,-.08,z0+h/2)));b=f(bpy.context.scene,c,Vector((x0+w/2,-.08,z0-h/2)));print('RECT',a.x,1-a.y,b.x,1-b.y)
def p2():
    sc=setup(1170,2532,48);world((.9,.95,1),.5);W_=mat('#f4f2ed',.9);quad((0,2.5),8,7,W_);fl=wood('#b08a5e','#d8b58a',.25,.8);box((0,-5,-.05),(12,10,.1),fl)
    for i in range(-14,15): box((i*.24,-5,.0005),(.005,10,.001),mat('#7a5a38',.9))
    box((0,-.02,.05),(8,.03,.1),mat('#dedad2'));quad((-.0,1.95),1.2,1.5,mat('#eeeeee',.8),-.08);plain((0,1.95),1.2,1.5,mat('#d9b98a',.6),0,.018,.10)
    spot((-.9,-3,4.6),(0,0,1.9),170,40,'#fff3e2');area((1,-3.5,5.2),(0,0,1),3,90,'#eef5ff');c=cam((0,-5.2,1.62),(0,0,1.62),50);prj(c,0,1.95,1.2,1.5);render('/tmp/work/out/bg_p2.png')
def p4():
    sc=setup(1170,2532,48);world((.5,.44,.36),.55);quad((0,2.0),8,7,mat('#dccba6',.95));dk=wood('#1e0e08','#3c1d10',.35);sc.view_settings.exposure=.75
    x=0;z=1.98;w_=1.14;h=w_*1.25
    quad((x,z+.02),w_+.20,h+.72,mat('#5f7f86',.7),-.035);quad((x,z+.02),w_+.14,h+.66,mat('#6f9095',.7),-.036);quad((x,z),w_+.06,h+.06,mat('#f1e9d6',.8),-.037);quad((x,z),w_,h,mat('#eeeeee',.85),-.039)
    for zz,rr,L in((z+.02+(h+.72)/2,.018,w_+.22),(z+.02-(h+.72)/2,.036,w_+.34)): lathe([(.001,-L/2),(rr*1.25,-L/2),(rr*1.25,-L/2+.05),(rr,-L/2+.05),(rr,L/2-.05),(rr*1.25,L/2-.05),(rr*1.25,L/2),(.001,L/2)],dk,(x,-.05,zz),(0,math.pi/2,0))
    for q in(-.2,.2): quad((x+q,z+.02+(h+.72)/2-.15),.03,.3,mat('#e6dcc4'),-.041)
    for xx in(-1.02,1.02):
        box((xx,-.08,1.8),(.05,.1,5),dk)
        for k in range(1,4): box((xx+(.07*k)*(1 if xx>0 else -1),-.05,1.8),(.016,.04,5),dk)
    box((0,-.5,.62),(3,.9,.06),dk)
    spot((-.8,-3,4.8),(0,0,1.9),190,42,'#ffe2b8');c=cam((0,-5.2,1.62),(0,0,1.62),50);prj(c,x,z,w_,h);render('/tmp/work/out/bg_p4.png')
def wall(w,h,c_,out):
    sc=setup(w*2//3,h*2//3,40);sc.view_settings.exposure=.28;world((1,.995,.985),.72);W_=mat('#f7f6f3',.92);n=W_.node_tree;t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=60;t.inputs['Detail'].default_value=6;b=n.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=.06;n.links.new(t.outputs[0],b.inputs['Height']);n.links.new(b.outputs[0],n.nodes['Principled BSDF'].inputs['Normal'])
    quad((0,2.5),9,7,W_);fl=wood('#b98f60','#dcbd92',.22,.8,1);box((0,-5,-.05),(12,10,.1),fl)
    for i in range(-22,23): box((i*.2,-5,.0005),(.004,10,.001),mat('#86623a',.9))
    box((0,-.02,.05),(9,.03,.1),mat('#ebe7e0'));spot((-.5,-3.4,4.4),(0,0,1.45),150,46,'#fff4e6',1);area((2.5,-3.5,5),(0,0,.8),3,60,'#eef5ff')
    cam((0,-5.2,c_),(0,0,c_),50);render(out)
def wp(): wall(1170,2532,.60,'/tmp/work/out/wall_p.png')
def wd(): wall(1920,1080,.44,'/tmp/work/out/wall_d.png')
for a in A: globals()[a]()
