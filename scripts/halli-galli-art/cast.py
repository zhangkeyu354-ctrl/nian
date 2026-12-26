"""会动的角色：极限的三只动物、八色小丑、会演奏的水果、唱歌的李子。
HG_OUT=输出目录 python cast.py [名字…]。名字：elephant monkey pig clown0h…clown7s banana-red-guitar… singer；不写就全画。"""
from kit import *
from fruit_light import lights
INK=lambda: mat("#2b1c18",.25,0,.4)
WHITE=lambda: mat("#fffaf0",.35,0,.3)
def eye(x,y,z,r=.12,look=(0,0),lid=None):
    ball((x,y,z),r,WHITE(),(1,1.12,.7)); ball((x+look[0]*r,y+look[1]*r,z+r*.52),r*.56,INK(),(1,1.1,.5)); ball((x+look[0]*r-r*.2,y+look[1]*r+r*.25,z+r*.82),r*.16,WHITE())
def dot(x,y,z,r=.085):
    ball((x,y,z),r,INK(),(1,1.15,.6)); ball((x-r*.3,y+r*.35,z+r*.5),r*.28,WHITE())
def smile(x,y,z,w,h,r=.03,m=None): tube([(x-w,y+h,z-.05),(x-w*.5,y+h*.1,z),(x,y-h*.12,z+.01),(x+w*.5,y+h*.1,z),(x+w,y+h,z-.05)],r,m or INK())
def mouth(x,y,z,w,h):
    """张开的嘴：深色口腔、舌头"""
    ball((x,y,z),1,mat("#6b1420",.5),(w,h,.06)); ball((x,y-h*.42,z+.03),1,mat("#f0716c",.45),(w*.62,h*.45,.06))
def printed(hue):
    """底纹再分一次颜色：红斜纹、黄圆点、绿横纹。按画面位置算，不跟着模型转"""
    k=("printed",hue)
    if k in mats: return mats[k]
    a,b={"red":("#e8392f","#ff9c86"),"yellow":("#ffc926","#e07f12"),"green":("#3f9f3a","#b4e07a")}[hue]
    m=clay(a,mix(a,"#000000",.08),.46,.14,5,.12).copy(); N,L=m.node_tree.nodes,m.node_tree.links; p=N["Principled BSDF"]; g=N.new("ShaderNodeNewGeometry"); s=N.new("ShaderNodeSeparateXYZ"); L.new(g.outputs["Position"],s.inputs[0])
    def op(kind,x,y=None):
        q=N.new("ShaderNodeMath"); q.operation=kind
        for i,v in enumerate((x,y)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i].default_value=v
            else: L.new(v,q.inputs[i])
        return q.outputs[0]
    X,Y=s.outputs[0],s.outputs[1]
    if hue=="yellow":
        f=3.1; row=op("FLOOR",op("MULTIPLY",Y,f)); u=op("ADD",op("MULTIPLY",X,f),op("MULTIPLY",row,.5)); du=op("SUBTRACT",op("FRACT",op("ADD",u,50)),.5); dv=op("SUBTRACT",op("FRACT",op("ADD",op("MULTIPLY",Y,f),50)),.5)
        on=op("LESS_THAN",op("ADD",op("MULTIPLY",du,du),op("MULTIPLY",dv,dv)),.062)
    else:
        t=op("ADD",X,Y) if hue=="red" else Y
        on=op("LESS_THAN",op("FRACT",op("ADD",op("MULTIPLY",t,2.7 if hue=="red" else 3.1),50.2)),.3)
    x=N.new("ShaderNodeMix"); x.data_type="RGBA"; old=p.inputs["Base Color"].links[0].from_socket; L.new(on,x.inputs[0]); L.new(old,x.inputs[6]); x.inputs[7].default_value=(*lin(b),1); L.new(x.outputs[2],p.inputs["Base Color"]); mats[k]=m; return m

# ---------- 动物：正脸，占满牌面
def elephant():
    g=clay("#7f9fc4","#6688b2",.5,.14,4,.1); d=clay("#f0a5a0","#e08c88",.5)
    for s in (-1,1):
        ball((s*.74,.16,-.2),.6,g,(.86,1.05,.25),(0,s*.25,s*-.12)); ball((s*.78,.12,-.05),.42,d,(.82,1.02,.2),(0,s*.25,s*-.12))
    ball((0,.18,.05),.66,g,(1,1.0,.8)); ball((0,.52,.12),.4,g,(1.15,.8,.8))
    tube([(0,.05,.55),(0,-.28,.72),(-.02,-.62,.74),(.08,-.9,.76),(.34,-.98,.78),(.5,-.8,.8)],[.27,.24,.2,.165,.14,.15],g,16)
    for k,y in enumerate((-.24,-.42,-.6)): tube([(-.17+k*.02,y,.86),(0,y-.05,.955-k*.012),(.15-k*.02,y,.86)],.016,clay("#5f80aa"))
    ball((.52,-.76,.86),.075,mat("#54749c",.6),(1,1,.6))
    for s in (-1,1):
        eye(s*.3,.3,.58,.125,(-s*.15,-.1)); tube([(s*.17,.52,.6),(s*.3,.56,.6),(s*.43,.49,.55)],.028,clay("#5f80aa"))
        tube([(s*.3,-.16,.5),(s*.42,-.4,.62),(s*.4,-.58,.72)],[.1,.085,.03],clay("#fff3da","#f3e2bd",.4))
    for x,a in ((-.12,.5),(0,0),(.12,-.5)): tube([(x*.6,.82,.1),(x*1.4,1.02,.12)],[.03,.012],g)
def monkey():
    f=clay("#8a5230","#6f3f24",.6,.22,7,.05); s0=clay("#ffd6a6","#f2bf88",.5)
    for s in (-1,1): ball((s*.84,.1,-.1),.34,f,(1,1.08,.5)); ball((s*.86,.09,.08),.21,s0,(1,1.1,.4))
    ball((0,.12,0),.8,f,(1,.98,.8))
    for s in (-1,1): ball((s*.24,.24,.5),.33,s0,(.95,1.1,.5))
    ball((0,-.24,.5),.5,s0,(1.1,.72,.72))
    for s in (-1,1): eye(s*.23,.27,.66,.135,(-s*.12,-.15)); ball((s*.07,-.1,.87),.035,INK(),(1,.8,.5)); tube([(s*.1,.55,.62),(s*.25,.6,.62),(s*.4,.5,.55)],.032,clay("#5b321c"))
    mouth(0,-.33,.84,.27,.14); tube([(-.34,-.22,.78),(0,-.27,.9),(.34,-.22,.78)],.022,INK())
    for x,h,r in ((-.12,.2,.3),(0,.3,.05),(.12,.2,-.25)): tube([(x*.5,.84,.1),(x,.96,.13),(x*1.6-.02,.84+h,.1)],[.09,.075,.015],f)
def pig():
    p=clay("#ff9fae","#f4869a",.45,.12,4,.14); d=clay("#f0687f","#dd5570",.45)
    for s in (-1,1):
        o=ball((s*.55,.72,.05),.34,p,(.75,1.15,.35),(0,0,-s*.55)); ball((s*.55,.69,.17),.2,d,(.75,1.2,.3),(0,0,-s*.55))
    ball((0,0,0),.88,p,(1.06,.96,.75))
    ball((0,-.18,.62),.36,d,(1.12,.82,.55)); ball((0,-.18,.72),.325,clay("#ffb3bd","#ff9fae",.4),(1.12,.8,.45))
    for s in (-1,1): ball((s*.13,-.17,.865),.066,mat("#8c2a40",.6),(.8,1.25,.4)); eye(s*.36,.22,.56,.12,(-s*.2,-.05)); ball((s*.62,-.18,.42),.15,clay("#ff7f93"),(1,.7,.35)); tube([(s*.24,.43,.58),(s*.38,.45,.56),(s*.48,.39,.5)],.026,clay("#c94e68"))
    smile(0,-.6,.52,.26,.08,.03,mat("#8c2a40",.5))
# ---------- 小丑：帽子和领子每色都不一样
CLOWN=["#e2382e","#f58a1c","#ffd02a","#35a344","#1fb5b5","#2c62cf","#8a45b8","#f573ae"]
def collar(k,c,w):
    y=-.72
    if k==0:   # 圆褶
        for i in range(13): a=pi+pi*i/12; ball((.62*math.cos(a),y+.12+.3*math.sin(a),-.05+.12*(i%2)),.17,c if i%2 else w,(1,1,.5))
    elif k==1: # 大蝴蝶结
        for s in (-1,1): ball((s*.36,y-.1,.25),.33,c,(1.05,.72,.4),(0,0,s*.25)); [ball((s*x,y-.1+q,.4),.05,w,(1,1,.4)) for x,q in ((.3,.08),(.46,-.08),(.5,.12))]
        ball((0,y-.1,.38),.12,w,(1,1.1,.6))
    elif k==2: # 尖角带铃铛
        for i in range(7): a=pi+pi*(i+.0)/6; x,q=.52*math.cos(a),y+.16+.2*math.sin(a); tube([(x*.6,q+.1,.05),(x,q-.05,.12),(x*1.35,q-.24,.12)],[.17,.12,.03],c if i%2 else w); ball((x*1.38,q-.27,.14),.055,mat("#e8b44a",.25,1))
    elif k==3: # 串珠
        for i in range(11): a=pi+pi*i/10; ball((.6*math.cos(a),y+.2+.32*math.sin(a),.12),.115,c if i%3 else w)
    elif k==4: # 长领带
        tube([(-.5,y+.18,.05),(0,y+.02,.25),(.5,y+.18,.05)],.09,w); ball((0,y,.36),.13,c,(1.1,.9,.6)); tube([(0,y-.05,.32),(0,y-.24,.34),(0,y-.42,.34)],[.1,.17,.12],c); [box((0,y-.16-.12*j,.5),(.3,.035,.05),w,.01,(0,0,.3)) for j in range(2)]
    elif k==5: # 双层横褶
        for r,m,z in ((.66,c,-.05),(.5,w,.1),(.36,c,.2)):
            for i in range(11): a=pi+pi*i/10; ball((r*math.cos(a),y+.14+r*.45*math.sin(a),z),.12,m,(1,1,.5))
    elif k==6: # 围巾
        tube([(-.52,y+.16,.0),(-.2,y-.02,.28),(.25,y-.02,.28),(.52,y+.16,0)],.13,c); tube([(.18,y-.02,.38),(.3,y-.25,.36),(.26,y-.42,.34)],[.11,.12,.13],c)
        for q in (-.4,-.1,.2): ball((q,y+(.02 if abs(q)<.3 else .06),.41 if abs(q)<.3 else .22),.045,w,(1,1,.4))
    else:      # 花瓣和一朵花
        for i in range(9): a=pi+pi*i/8; ball((.55*math.cos(a),y+.14+.28*math.sin(a),.02),.2,w if i%2 else c,(.6,1.1,.4),(0,0,a+pi/2))
        for i in range(6): a=i*pi/3; ball((.34+.1*math.cos(a),y+.08+.1*math.sin(a),.4),.07,WHITE(),(1,1,.5))
        ball((.34,y+.08,.45),.06,mat("#ffc926",.4))
def hat(k,c,w):
    g=mat("#e8b44a",.25,1); y=.5
    if k==0:   # 尖帽加绒球
        lathe([(.46,0),(.44,.04),(.22,.42),(.03,.76),(0,.77)],c,(0,y,.05),(-pi/2,0,0),s=(1,.7,1)); [ball((x,y+q,z),.09,w) for x,q,z in ((0,.78,.05),(.0,.2,.38),(.0,.44,.24))]
    elif k==1: # 圆顶礼帽
        ball((0,y+.12,.05),.42,c,(1,1.0,.8)); ball((0,y+.02,.1),.62,c,(1,.16,.62)); tube([(-.42,y+.1,.12),(0,y+.09,.42),(.42,y+.1,.12)],.045,w)
    elif k==2: # 皇冠
        lathe([(.42,0),(.46,.3),(.42,.3),(.38,.02)],c,(0,y,.05),(-pi/2,0,0),s=(1,.75,1))
        for x,z in ((-.42,.08),(-.22,.3),(0,.36),(.22,.3),(.42,.08)): tube([(x,y+.22,z),(x*1.12,y+.52,z)],[.12,.02],c); ball((x*1.13,y+.55,z),.055,w)
    elif k==3: # 小高帽
        lathe([(.0,0),(.6,0),(.62,.04),(.6,.08),(.33,.09),(.38,.62),(.36,.66),(0,.66)],c,(0,y,.05),(-pi/2,0,0),s=(1,.72,1)); tube([(-.34,y+.17,.12),(0,y+.16,.34),(.34,y+.17,.12)],.055,w)
    elif k==4: # 三角铃铛帽
        for P in ([(-.12,y,.15),(-.45,y+.42,.15),(-.82,y+.2,.2)],[(0,y,.15),(0,y+.4,.2),(.06,y+.72,.2)],[(.12,y,.15),(.45,y+.42,.15),(.82,y+.2,.2)]): tube(P,[.33,.22,.05],c); ball(P[-1],.085,g)
        tube([(-.48,y+.02,.1),(0,y-.02,.46),(.48,y+.02,.1)],.07,w)
    elif k==5: # 水手平顶帽
        ball((0,y+.24,.08),.56,w,(1,.36,.7)); tube([(-.44,y+.06,.12),(0,y+.03,.46),(.44,y+.06,.12)],.12,c); ball((0,y+.48,.12),.1,c)
    elif k==6: # 歪巫师帽
        ball((0,y+.02,.1),.64,c,(1,.18,.62)); tube([(0,y+.05,.1),(.04,y+.36,.15),(.2,y+.62,.16),(.48,y+.6,.18)],[.36,.25,.13,.03],c); [ball((x,y+q,z),.055,w,(1,1,.5)) for x,q,z in ((-.12,.2,.38),(.13,.36,.36),(.03,.12,.44))]
    else:      # 贝雷帽
        ball((.12,y+.2,.08),.56,c,(1.05,.44,.7),(0,0,-.22)); tube([(.18,y+.42,.12),(.22,y+.58,.12)],[.05,.04],c); [ball((x,y+q,.44),.06,w,(1,1,.4)) for x,q in ((-.15,.24),(.12,.2),(.36,.12))]
def clown(k,happy):
    col=CLOWN[k]; c=clay(col,mix(col,"#000000",.12),.5,.14,5,.12); w=clay("#fff6e6","#f2e4c8",.5); skin=clay("#ffe0c2","#f7cda6",.5,.1)
    collar(k,c,w)
    for s in (-1,1):
        for x,y,r in ((.68,.22,.24),(.8,-.0,.23),(.68,-.2,.2),(.6,.4,.17)): ball((s*x,y,-.08),r,c)
    if not happy:
        for x,q,r in ((-.18,.6,.13),(.02,.68,.15),(.2,.6,.12)): ball((x,q,.1),r,c)
    ball((0,0,0),.68,skin,(1,1.0,.78)); ball((0,-.27,.38),.36,WHITE(),(1.18,.62,.5))
    for s in (-1,1):
        ball((s*.25,.16,.4),.2,WHITE(),(.86,1.15,.45)); dot(s*.24,.13 if happy else .1,.49,.082)
        tube([(s*.13,.44,.46),(s*.26,.49,.42),(s*.39,.42,.36)] if happy else [(s*.12,.45,.44),(s*.26,.4,.42),(s*.4,.3,.36)],.03,INK())
        ball((s*.46,-.1,.42),.12,clay("#ff9c8c"),(1,.8,.35))
    ball((0,-.05,.56),.15,mat("#e0251f",.18,0,.7))
    lip=mat("#c81f28",.3,0,.4)
    if happy: mouth(0,-.32,.55,.2,.085); tube([(-.3,-.2,.5),(-.17,-.3,.575),(0,-.33,.6),(.17,-.3,.575),(.3,-.2,.5)],.034,lip)
    else: tube([(-.26,-.4,.5),(-.14,-.3,.57),(0,-.27,.59),(.14,-.3,.57),(.26,-.4,.5)],.036,lip); ball((.34,-.08,.52),.07,mat("#5db7ee",.1,0,.8),(.8,1.25,.5)); ball((.34,.0,.53),.035,mat("#5db7ee",.1,0,.8),(.7,1.7,.5))
    if happy: hat(k,c,w)
# ---------- 会演奏的水果
def hand(p,m): ball(p,.115,m)
def arm(P,m): tube(P,.05,INK()); hand(P[-1],m)
def body(fruit,m):
    """返回脸的中心和这里的厚度"""
    if fruit=="banana":
        P=[]; R=[]
        for i in range(9):
            t=i/8; a=math.radians(118+t*128); P.append((1.12*math.cos(a)+.62,1.18*math.sin(a),0)); R.append([.1,.22,.33,.39,.41,.39,.32,.21,.12][i])
        tube(P,R,m,16); a=P[0]; tube([a,(a[0]+.13,a[1]+.1,0),(a[0]+.24,a[1]+.24,0)],[.13,.1,.12],clay("#8a5a22","#6b4218",.6)); b=P[-1]; ball((b[0]+.05,b[1]-.02,0),.12,clay("#5b3a1c","#472b12",.6)); return (-.44,.22,.38)
    before=set(bpy.data.objects); FR[fruit](); new=[o for o in bpy.data.objects if o not in before]
    big=max((o for o in new if o.type=="MESH"),key=lambda o:len(o.data.vertices) if fruit=="lime" else 1e6 if len(o.data.vertices)>2500 else 0); big.data.materials.clear(); big.data.materials.append(m)
    coop.group(before,(0,.08 if fruit=="strawberry" else .06,0),(0,0,0),1.06 if fruit=="lime" else 1.04); return (0,.2,.6 if fruit=="strawberry" else .76)
def guitar(at,rot):
    b=set(bpy.data.objects); wd=clay("#b5672c","#94501f",.35,.08,4,.4); ball((0,-.12,0),.36,wd,(1,.88,.28)); ball((0,.24,0),.27,wd,(1,.85,.36)); ball((0,-.02,.1),.12,mat("#3a2016",.5),(1,1,.15))
    box((0,.72,.09),(.13,.86,.07),mat("#4a2a1a",.5),.02); box((0,1.2,.09),(.22,.24,.08),wd,.03); box((0,-.26,.11),(.24,.05,.05),mat("#3a2016",.5),.01)
    for x in (-.04,0,.04): tube([(x,-.26,.15),(x,1.14,.15)],.008,mat("#fff4d8",.3,.6))
    for y in (1.13,1.25):
        for s in (-1,1): ball((s*.15,y,.09),.04,mat("#e8b44a",.25,1))
    coop.group(b,at,(0,0,rot),1)
def sax(at,rot):
    b=set(bpy.data.objects); g=mat("#f2b63c",.22,1)
    tube([(-.42,.86,.1),(-.2,.92,.1),(-.08,.78,.1),(-.06,.2,.1),(-.02,-.36,.12),(.2,-.58,.14),(.42,-.4,.16),(.46,-.08,.2)],[.035,.045,.06,.09,.13,.16,.17,.2],g,16)
    ball((.47,.0,.22),.29,g,(1,.5,.8),(.5,0,0)); ball((.47,.05,.31),.21,mat("#7a4a12",.4,.6),(1,.45,.7),(.5,0,0)); tube([(-.42,.86,.1),(-.55,.8,.12)],.045,INK())
    for y in (.5,.3,.1,-.1,-.28): ball((-.05+(.1-y)*.03,y,.23),.055,mat("#fff4d8",.25,.2),(1,1,.5))
    coop.group(b,at,(0,0,rot),1)
def drum(at):
    b=set(bpy.data.objects); g=mat("#e8b44a",.25,1)
    lathe([(0,0),(.52,0),(.52,.5),(0,.5)],clay("#2f6fbd","#255a9c",.4,.06),(0,-.5,0),(-pi/2,0,0),s=(1,.8,1)); 
    for q in (-.48,.0): tube([(.55*math.cos(a),q,.44*math.sin(a)) for a in np.linspace(0,2*pi,17)[:-1]],.045,g,6,True)
    for i in range(7): a=.25+i*.44; x,z=.55*math.cos(a),.45*math.sin(a); a2=a+.22; tube([(x,-.46,z),(.55*math.cos(a2),-.02,.45*math.sin(a2))],.018,WHITE())
    ball((0,.0,0),.52,clay("#fff3da","#f3e2bd",.5),(1,.1,.8)); coop.group(b,at,(.62,0,0),1)
def band(fruit,hue,inst):
    m=printed(hue); fx,fy,fz=body(fruit,m); g=clay("#fffaf0","#efe2c6",.5)
    for s in (-1,1): eye(fx+s*.19,fy+.14,fz-.05,.125,(.1 if inst!="saxophone" else .2,-.25))
    if inst=="saxophone":
        ball((fx+.0,fy-.14,fz),.06,INK(),(1.2,.8,.5)); sax((fx+.5,fy-.8,.72),-.08)
        arm([(fx-.4,fy-.3,.3),(fx-.12,fy-.62,.9),(fx+.42,fy-.5,1.02)],g); arm([(fx+.52,fy-.2,.2),(fx+.8,fy-.62,.8),(fx+.5,fy-.88,1.05)],g)
    elif inst=="guitar":
        mouth(fx,fy-.17,fz+.03,.15,.1); guitar((fx+.1,fy-.68,.82),-1.02 if fruit!="banana" else -.95)
        arm([(fx-.5,fy-.2,.2),(fx-.52,fy-.6,.8),(fx-.02,fy-.72,1.08)],g); arm([(fx+.45,fy-.15,.3),(fx+.9,fy-.5,.8),(fx+.82,fy-.24,1.02)],g)
    else:
        mouth(fx,fy-.16,fz+.03,.17,.12); drum((fx+.12,fy-.62,.72))
        for s in (-1,1):
            h=(fx+.1+s*.66,fy-.2+(.16 if s>0 else 0),1.0); arm([(fx+s*.42,fy-.12,.2),(fx+s*.72,fy-.42,.6),h],g); e=(fx+.12+s*.18,fy-.5+(.26 if s>0 else 0),1.25); tube([h,e],.032,clay("#c98a4a")); ball(e,.065,clay("#c98a4a"))
def singer():
    before=set(bpy.data.objects); plum(); coop.group(before,(-.05,.08,0),(0,0,.08),1.12); g=clay("#fffaf0","#efe2c6",.5)
    for s in (-1,1): tube([(-.05+s*.12,.3,.8),(-.05+s*.26,.4,.8),(-.05+s*.4,.3,.74)],.042,INK())
    mouth(-.08,-.22,.86,.32,.36); box((-.08,.07,.93),(.3,.08,.06),WHITE(),.02)
    arm([(.7,-.1,.2),(.98,-.5,.6),(.52,-.62,1.1)],g); tube([(.62,-.88,1.05),(.36,-.38,1.2)],[.05,.08],mat("#2b2b33",.4,.3)); ball((.3,-.26,1.24),.17,mat("#b9bec8",.3,.9)); tube([(.18,-.3,1.3),(.34,-.4,1.36),(.42,-.24,1.3)],.022,mat("#e8b44a",.25,1))
    arm([(-.8,.0,.2),(-1.05,.3,.3),(-1.0,.72,.4)],g)
    for x,y,k in ((.92,.72,1),(-1.0,-.62,.8)): ball((x,y,.3),.1*k,mat("#e8b44a",.3,.6),(1.2,.9,.7)); tube([(x+.1*k,y,.3),(x+.1*k,y+.36*k,.3),(x+.24*k,y+.28*k,.3)],.028*k,mat("#e8b44a",.3,.6))
FRU=("banana","strawberry","lime"); HU=("red","yellow","green"); INS=("guitar","saxophone","drums")
ALL={**{n:(f,(400,400,2.62)) for n,f in (("elephant",elephant),("monkey",monkey),("pig",pig))},
 **{f"clown{k}{'h' if h else 's'}":((lambda k=k,h=h:clown(k,h)),(360,440,2.36)) for k in range(8) for h in (1,0)},
 **{f"{f}-{h}-{i}":((lambda f=f,h=h,i=i:band(f,h,i)),(360,400,2.62)) for f in FRU for h in HU for i in INS}, "singer":(singer,(360,400,2.6))}
def shift(n):
    """乐器伸出去的那边多留一点，别切掉"""
    return 0 if "-" not in n else -.24 if n.startswith("banana") and n.endswith("drums") else 0 if n.startswith("banana") or n.endswith("drums") else .16
if __name__=="__main__":
    for n in sys.argv[1:] or ALL:
        f,(px,py,w)=ALL[n]; clear(); mats.clear(); topcam(px,py,w,40,True,at=(shift(n),.1 if n[0]=='c' else -.06 if '-' in n else 0,0)); lights(); f()
        s=bpy.context.scene; s.render.filepath=f"{OUT}/{n}.png"; bpy.ops.render.render(write_still=True)
