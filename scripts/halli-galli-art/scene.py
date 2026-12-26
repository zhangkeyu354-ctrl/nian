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
        coop.group(g0,((i%5-2)*.74+rnd.uniform(-.08,.08),(i//5-1.5)*.66+rnd.uniform(-.08,.08),1.0+rnd.uniform(0,.35)),(rnd.uniform(-.3,.3),rnd.uniform(-.3,.3),rnd.uniform(0,6.28)),.66)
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
def glove(P,rot):
    """拍下来的手：和会演奏的水果一样的白手套，露一截红袖子"""
    b=set(bpy.data.objects); g=clay("#fffaf0","#efe2c6",.5,.12,4,.1); r=clay("#d8402c","#b52d1f",.5)
    ball((0,0,0),.62,g,(1,.95,.36)); 
    for k,(x,l) in enumerate(((-.42,.82),(-.14,1.0),(.15,.96),(.42,.74))): tube([(x*.9,.3,.02),(x*1.12,.3+l*.55,.06),(x*1.22,.3+l,-.06)],[.2,.185,.165],g,14); ball((x*1.22,.3+l,-.06),.165,g,(1,1.1,1))
    ball((-1.02,.32,-.08),.16,g)
    tube([(-.42,-.2,.0),(-.82,.0,-.02),(-1.02,.32,-.08)],[.22,.19,.16],g,14)
    for x in (-.2,.0,.2): tube([(x,-.18,.23),(x*1.05,.12,.24)],.025,clay("#e3d3b2"))
    tube([(0,-.52,0),(0,-.74,0)],[.44,.46],g,12); tube([(0,-.72,0),(0,-1.8,.02),(0,-7,.1)],[.5,.62,.8],r,14); ring((0,-.76,0),.47,.09,clay("#ffd257"),(pi/2,0,0))
    coop.group(b,P,rot,1.18)
def cover(px,py,wide):
    clear(); W=9.8 if wide else 7.2; t=38
    studio(px,py,W,at=(0,0,1.5 if wide else 2.1),tilt=t,samples=56,world="#d8ecf0",amb=.75); nolights()
    d=bpy.data.lights.new("s","SUN"); d.energy=3.2; d.angle=.05; d.color=lin("#ffeccb"); o=link(bpy.data.objects.new("s",d)); o.rotation_euler=(math.radians(34),math.radians(-32),0); arealight(5,-6,5,5,420,"#dfeaff",(0,0,1))
    box((0,0,-.6),(60,60,.2),mat("#16292b",.9),0)
    for i in range(30): box(((i-15)*1.5,0,-.2),(1.465,40,.4),plank_mat(i),.035)
    bx=2.1 if wide else .35; b=set(bpy.data.objects); bell(""); coop.group(b,(bx,-.55,0),(0,0,0),1.12)
    glove((bx+.42,-.02,2.62),(math.radians(-24),math.radians(-14),math.radians(128)))
    def fly(n,P,rot,s): q=set(bpy.data.objects); FR[n](); coop.group(q,P,rot,s)
    up=math.radians(90-t)
    if wide: S=(("banana",(-4.0,-.9,.8),-.35,.72),("strawberry",(-1.5,-2.3,.8),-.4,.8),("lime",(4.3,-1.7,1.3),.5,.76),("plum",(-.35,1.7,3.6),-.3,.66),("lime",(-3.1,1.9,3.5),-.5,.6),("strawberry",(-4.4,2.6,3.2),.5,.5))
    else: S=(("banana",(-2.3,.2,1.7),-.3,.82),("strawberry",(-2.0,-2.1,1.0),-.4,.76),("lime",(2.75,-2.2,1.3),.5,.74),("plum",(2.85,.6,1.6),-.3,.62))
    for n,P,r,s in S: fly(n,P,(up*.8,0,r),s)
    if wide: crate(-3.6,7.2,.12,1,["strawberry","banana"]); crate(1.4,7.6,-.1,2,["lime","plum"])
    render(f"{OUT}/cover-{'wide' if wide else 'card'}.png",px,py)
def end(kind):
    """傍晚：太阳低了，灯串亮了，四周压暗，中间留给名次"""
    clear(); px,py,W=(780,1690,9) if kind=="p" else (1920,1080,24)
    H=W*py/px; topcam(px,py,W,40,False,world="#5b6fa8",amb=.38); nolights()
    d=bpy.data.lights.new("s","SUN"); d.energy=1.0; d.angle=.08; d.color=lin("#ff9a55"); o=link(bpy.data.objects.new("s",d)); o.rotation_euler=(math.radians(-30),math.radians(-58),0)
    box((0,0,-.6),(W*2,H*2,.2),mat("#16292b",.9),0); pw=1.5; n=int(W/pw)+3
    for i in range(n): box(((i-n/2+.5)*pw,0,-.2),(pw-.035,H*1.2,.4),plank_mat(i),.035)
    glow=mat("#ffc765",.4,emit=9); cap=mat("#2a2320",.5)
    def string(y,sag,k,z):
        P=[(-W*.56+W*1.12*i/k,y-sag*math.sin(pi*i/k),z) for i in range(k+1)]; tube(P,.035,cap)
        for i,(x,q,_) in enumerate(P[1:-1]):
            ball((x,q-.32,z),.19,glow,(1,1.2,1)); tube([(x,q,z),(x,q-.2,z)],.08,cap)
            l=bpy.data.lights.new("b","POINT"); l.energy=70 if kind=="p" else 120; l.color=lin("#ffb554"); l.shadow_soft_size=.25; u=link(bpy.data.objects.new("b",l)); u.location=(x,q-.5,z-.2)
    string(H/2-.6,1.0,5 if kind=="p" else 11,2.2); string(H/2-2.6 if kind=="p" else H/2-2.0,1.3,4 if kind=="p" else 9,2.0)
    if kind=="w": crate(-W/2+1.2,-H/2+1.4,-.25,5,["plum","lime"]); crate(W/2-1.2,-H/2+1.4,.28,7,["banana","strawberry"])
    else: crate(-W/2+.6,-H/2+.6,-.25,5,["plum","lime"]); crate(W/2-.6,-H/2+.5,.28,7,["banana","strawberry"])
    render(f"{OUT}/end-{kind}.png",px,py)
K=int(os.environ.get('HG_DRAFT',1))  # 先看小样时设 4
for a in sys.argv[1:]:
    if a in("body","button"): do_bell(a)
    elif a=="card": cover(1200//K,900//K,False)
    elif a=="wide": cover(1680//K,945//K,True)
    elif a in("endp","endw"): end(a[-1])
    else: table(a)
