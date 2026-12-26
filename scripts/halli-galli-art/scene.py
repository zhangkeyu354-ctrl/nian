"""渲染铃和台面：HG_OUT=输出目录 python scene.py body button p w"""
from kit import *
def brass(col="#e8b44a",r=.2):
    m=bpy.data.materials.new("brass"); m.use_nodes=True; N,L=m.node_tree.nodes,m.node_tree.links; p=N["Principled BSDF"]; p.inputs["Base Color"].default_value=(*lin(col),1); p.inputs["Metallic"].default_value=1
    tc=N.new("ShaderNodeTexCoord"); n=N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=3; n.inputs["Detail"].default_value=6; L.new(tc.outputs["Object"],n.inputs["Vector"]); q=N.new("ShaderNodeMapRange"); q.inputs["To Min"].default_value=r*.7; q.inputs["To Max"].default_value=r*1.7; L.new(n.outputs["Fac"],q.inputs["Value"]); L.new(q.outputs[0],p.inputs["Roughness"]); return m
def arealight(x,y,z,size,e,col,to=(0,0,0)):
    d=bpy.data.lights.new("a","AREA"); d.energy=e; d.size=size; d.color=lin(col); q=link(bpy.data.objects.new("a",d)); q.location=(x,y,z); q.rotation_euler=(Vector(to)-Vector((x,y,z))).to_track_quat("-Z","Y").to_euler()
def nolights():
    for o in list(bpy.data.objects):
        if o.type=="LIGHT": bpy.data.objects.remove(o)
def bell(part):
    B=brass(); D=mat("#2a2320",.45,0,.3)
    if part!="button":
        lathe([(0,0),(1.28,0),(1.34,.04),(1.34,.13),(1.28,.2),(1.12,.24),(0,.24)],D)
        lathe([(1.10,.24),(1.14,.30),(1.10,.36),(.9,.38),(0,.38)],B)
        lathe([(1.16,.42),(1.19,.44),(1.18,.5),(1.12,.7),(.98,.93),(.76,1.12),(.48,1.24),(.2,1.29),(0,1.3)],B,n=128)
        lathe([(.2,1.28),(.22,1.32),(.18,1.37),(0,1.37)],B)
    if part!="body":
        lathe([(0,1.36),(.075,1.36),(.075,1.56),(0,1.56)],brass("#f3d58a",.25)); lathe([(0,1.5),(.13,1.52),(.21,1.58),(.23,1.65),(.18,1.72),(.08,1.755),(0,1.76)],brass("#f6d88a",.16))
def render(path,px,py): bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
def do_bell(part):
    clear(); studio(560,560,3.3,at=(0,0,.75),tilt=48,samples=64,alpha=True,world="#cfe0e4",amb=.9); nolights()
    arealight(-4,-2,7,2.6,700,"#fff0d8",(0,0,.6)); arealight(5,1,4,3,260,"#dfeaff",(0,0,.6)); arealight(0,-7,3,4,200,"#fff4e0",(0,0,.6))
    # 反射用的深色围挡，让黄铜有明暗
    for a in (20,150): o=box((6*math.cos(math.radians(a)),6*math.sin(math.radians(a)),2.5),(2.6,.1,5),mat("#26343a",.9),0,(0,0,math.radians(a+90)))
    bell(part); render(f"{OUT}/bell-{part}.png",560,560)
def plank_mat(i):
    rnd=random.Random(i); m=bpy.data.materials.new("p"); m.use_nodes=True; N,L=m.node_tree.nodes,m.node_tree.links; p=N["Principled BSDF"]
    tc=N.new("ShaderNodeTexCoord"); mp=N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value=(2.2,.16,2); mp.inputs["Location"].default_value=(rnd.random()*50,rnd.random()*50,0); L.new(tc.outputs["Object"],mp.inputs["Vector"])
    n=N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=4; n.inputs["Detail"].default_value=9; n.inputs["Roughness"].default_value=.62; L.new(mp.outputs[0],n.inputs["Vector"])
    base=mix("#4f9a94","#3f8783",rnd.random()); r=N.new("ShaderNodeValToRGB"); e=r.color_ramp.elements; e[0].position=.36; e[0].color=(*lin(mix(base,"#1f4a4c",.35)),1); e[1].position=.62; e[1].color=(*lin(base),1); q=r.color_ramp.elements.new(.735); q.color=(*lin(mix(base,"#e9d9b8",.12)),1); q=r.color_ramp.elements.new(.77); q.color=(*lin("#b98d5c"),1)
    L.new(n.outputs["Fac"],r.inputs[0]); L.new(r.outputs[0],p.inputs["Base Color"]); b=N.new("ShaderNodeBump"); b.inputs["Strength"].default_value=.35; b.inputs["Distance"].default_value=.05; L.new(n.outputs["Fac"],b.inputs["Height"]); L.new(b.outputs[0],p.inputs["Normal"]); p.inputs["Roughness"].default_value=.62; return m
def crate(cx,cy,rot,seed,kinds):
    rnd=random.Random(seed); before=set(bpy.data.objects); W=mat("#c99a62",.7); W2=mat("#b5854f",.7)
    for z in (.25,.75,1.25):
        for s in (-1,1): box((0,s*1.65,z),(4.4,.12,.4),W if z!=.75 else W2,.03); box((s*2.15,0,z),(.12,3.3,.4),W2 if z!=.75 else W,.03)
    for sx in (-1,1):
        for sy in (-1,1): box((sx*2.05,sy*1.55,.75),(.25,.25,1.6),W2,.03)
    for i in range(20):
        k=kinds[i%len(kinds)]; g0=set(bpy.data.objects); FR[k]()
        coop.group(g0,((i%5-2)*.82+rnd.uniform(-.1,.1),(i//5-1.5)*.8+rnd.uniform(-.1,.1),1.0+rnd.uniform(0,.35)),(rnd.uniform(-.3,.3),rnd.uniform(-.3,.3),rnd.uniform(0,6.28)),.66)
    coop.group(before,(cx,cy,0),(0,0,rot),1)
def table(kind):
    clear(); px,py,W=(780,1690,9) if kind=="p" else (1920,1080,24)
    H=W*py/px; topcam(px,py,W,40,False,world="#cfe2ea",amb=.55); nolights()
    d=bpy.data.lights.new("s","SUN"); d.energy=3.0; d.angle=.03; d.color=lin("#ffeccb"); o=link(bpy.data.objects.new("s",d)); o.rotation_euler=(math.radians(-34),math.radians(-30),0)
    box((0,0,-.6),(W*2,H*2,.2),mat("#16292b",.9),0)
    pw=1.5; n=int(W/pw)+3
    for i in range(n): box(((i-n/2+.5)*pw,0,-.2),(pw-.035,H*1.2,.4),plank_mat(i),.035)
    # 画面外的枝叶，把影子投进来
    rnd=random.Random(4); lm=mat("#3a7a3a",.6)
    for bx,by in (((-W*.62,H*.30),(-W*.45,H*.62)) if kind=="p" else ((-3,H*.68),(6,H*.72))):
        for i in range(60): leaf((bx+rnd.gauss(0,1.5)-3.0,by+rnd.gauss(0,1.5)+3.2,5.2+rnd.uniform(-.6,.6)),rnd.uniform(.7,1.2),.26,lm,(rnd.uniform(-.7,.7),rnd.uniform(-.7,.7),rnd.uniform(0,6.28)))
    if kind=="w": crate(-W/2+1.2,H/2-1.0,.32,1,["strawberry","banana"]); crate(W/2-1.0,H/2-1.1,-.3,2,["lime","plum"]); crate(-W/2+.6,-H/2+.9,-.25,5,["plum","lime"]); crate(W/2-.7,-H/2+.9,.28,7,["banana","strawberry"])
    render(f"{OUT}/table-{kind}.png",px,py)
for a in sys.argv[1:]: do_bell(a) if a in("body","button") else table(a)
