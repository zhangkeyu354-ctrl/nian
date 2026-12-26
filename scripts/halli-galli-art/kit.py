"""德国心脏病样张用的模型：四种水果、服务铃、台面。摄影棚借方鸟的 coop.py。"""
import sys, os, math, random
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE,"..","cubirds-art"))
OUT=os.environ.get("HG_OUT","hg-out"); os.makedirs(OUT,exist_ok=True); OUT=os.path.abspath(OUT)
from coop import *
import coop
def clay(col, col2=None, rough=.5, bump=.16, scale=5, coat=.1, fine=.25):
    """釉陶：底色轻轻不匀，表面有手捏的起伏"""
    k=("clay",col,col2,rough,bump,scale,coat)
    if k in mats: return mats[k]
    m=bpy.data.materials.new("clay"); m.use_nodes=True; N,L=m.node_tree.nodes,m.node_tree.links; p=N["Principled BSDF"]
    tc=N.new("ShaderNodeTexCoord"); n=N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value=scale*.5; n.inputs["Detail"].default_value=3; L.new(tc.outputs["Object"],n.inputs["Vector"])
    r=N.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position=.38; r.color_ramp.elements[1].position=.66
    r.color_ramp.elements[0].color=(*lin(col2 or mix(col,"#000000",.12)),1); r.color_ramp.elements[1].color=(*lin(col),1); L.new(n.outputs["Fac"],r.inputs[0]); L.new(r.outputs[0],p.inputs["Base Color"])
    n2=N.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value=scale; n2.inputs["Detail"].default_value=4; L.new(tc.outputs["Object"],n2.inputs["Vector"])
    b=N.new("ShaderNodeBump"); b.inputs["Strength"].default_value=bump*2; b.inputs["Distance"].default_value=.12; L.new(n2.outputs["Fac"],b.inputs["Height"]); L.new(b.outputs[0],p.inputs["Normal"])
    p.inputs["Roughness"].default_value=rough; p.inputs["Coat Weight"].default_value=coat; p.inputs["Coat Roughness"].default_value=.18; p.inputs["Subsurface Weight"].default_value=.06; p.inputs["Subsurface Radius"].default_value=(.1,.06,.04)
    mats[k]=m; return m
def group(objs,loc=(0,0,0),rot=(0,0,0),s=1):
    e=link(bpy.data.objects.new("g",None))
    for o in objs: o.parent=e
    e.location=loc; e.rotation_euler=rot; e.scale=(s,)*3; return e
def leaf(p,l,w,m,rot,bend=.25):
    n=13; k=7; P=np.zeros((k,n,3))
    for j in range(k):
        v=(j/(k-1)-.5)*2
        for i in range(n):
            t=i/(n-1); wd=w*math.sin(pi*min(1,t*.96+.04))**.75
            P[j,i]=(t*l, v*wd, bend*math.sin(t*pi)*l*.5+abs(v)*wd*.28)
    o=mesh(*grid(P,False),m); q=o.modifiers.new("s","SOLIDIFY"); q.thickness=.05; o.location=p; o.rotation_euler=rot; return o
# 所有水果平放在 XY 面上，镜头从 +Z 往下看，最大边约 1.9
def banana():
    P=[]; R=[]
    for i in range(9):
        t=i/8; a=math.radians(208+t*124); P.append((1.02*math.cos(a),1.02*math.sin(a)+.62,0)); R.append([.10,.2,.3,.345,.36,.345,.3,.2,.12][i])
    b=tube(P,R,clay("#ffc81e","#f3a80e"),res=16)
    a0,a1=P[0],P[-1]
    st=tube([(a1[0]-.05,a1[1]-.08,0),a1,(a1[0]+.1,a1[1]+.17,0),(a1[0]+.13,a1[1]+.33,0)],[.14,.13,.1,.115],clay("#8a5a22","#6b4218",.6))
    tip=ball((a0[0]-.03,a0[1]+.05,0),.12,clay("#5b3a1c","#472b12",.6))
    # 棱线
    r1=tube([(x*.93,(y-.62)*.93+.62,.27*(R[i]/.36)) for i,(x,y,_) in enumerate(P)][1:-1],.028,clay("#e39a10","#d88d0a"),res=16)
    return [b,st,tip,r1]
def strawberry():
    prof=[(0,-1.0),(.14,-.96),(.34,-.78),(.55,-.48),(.70,-.12),(.76,.18),(.70,.44),(.5,.6),(.25,.62),(0,.58)]
    c=np.array(prof); t=np.linspace(0,len(c)-1,48); pr=[(np.interp(q,range(len(c)),c[:,0]),np.interp(q,range(len(c)),c[:,1])) for q in t]
    b=lathe(pr,clay("#ea2f2c","#c9181f",.46,.12,4,.14)); b.rotation_euler=(-pi/2,0,0) ; b.scale=(1,.8,1)
    sm=b.modifiers.new("sm","SMOOTH"); sm.factor=.8; sm.iterations=6
    out=[b]; seed=clay("#ffd873","#f0b840",.5); 
    for row,(y,rr) in enumerate([(-.72,.38),(-.42,.575),(-.1,.695),(.22,.745)]):
        for k in range(5):
            an=(k-2+(.5 if row%2 else 0))*.52
            if abs(an)>1.3: continue
            x=rr*math.sin(an); z=rr*.8*math.cos(an); out.append(ball((x,y,z*.985),.052,seed,(.75,1.35,.6)))
    g=clay("#3f9a3a","#2b7a2c",.5)
    for k in range(6):
        an=k*pi/3+.3; out.append(leaf((0,.55,.12),.62,.17,g,(0,-.15,an),.3))
    out.append(tube([(0,.55,.2),(.03,.8,.24),(.12,1.0,.22)],[.07,.06,.075],clay("#4c8a34","#38702a",.5)))
    for o in out: pass
    return out
def lime():
    pr=[(0,-1.0),(.09,-.98),(.13,-.9),(.3,-.8),(.56,-.56),(.70,-.26),(.75,0),(.70,.26),(.56,.56),(.3,.8),(.13,.88),(.09,.92),(0,.93)]
    c=np.array(pr); t=np.linspace(0,len(c)-1,64); q=[(np.interp(x,range(len(c)),c[:,0]),np.interp(x,range(len(c)),c[:,1])) for x in t]
    m=clay("#62bd2c","#50ab22",.46,.14,12,.14); b=lathe(q,m); b.rotation_euler=(-pi/2,0,0); sm=b.modifiers.new("sm","SMOOTH"); sm.factor=.8; sm.iterations=8
    lf=leaf((.05,.82,.1),.78,.2,clay("#2f7f34","#1f6428",.5),(0,-.1,-.05),.3)
    return [b,lf]
def plum():
    b=ball((0,-.1,0),.86,clay("#7a3aa8","#53237f",.46,.12,3,.14),(1,.97,.9),n=64)
    me=b.data; 
    for v in me.vertices:
        # 一条竖沟
        x,y,z=v.co; 
        if z>0: d=math.exp(-((x-.12*math.cos(y*1.6))/.09)**2); v.co.z=z*(1-.10*d); 
        top=math.exp(-((x**2)+(y-.86)**2)/.08); v.co.y-=.16*top
    st=tube([(0,.5,.3),(0,.62,.2),(-.02,.85,.14),(-.12,1.04,.14)],[.06,.06,.05,.075],clay("#7b4a25","#5b3216",.6))
    lf=leaf((0,.7,.16),.72,.2,clay("#3f9a3a","#2b7a2c",.5),(0,-.12,.35),.3)
    return [b,st,lf]
FR=dict(banana=banana,strawberry=strawberry,lime=lime,plum=plum)
def topcam(px,py,width,samples,alpha,**k): return studio(px,py,width,tilt=90,samples=samples,alpha=alpha,**k)
def sun_top(e=1):
    pass
