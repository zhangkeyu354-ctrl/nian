"""渲染四种水果：HG_OUT=输出目录 python fruit.py [名字…]。要 pip install bpy numpy scipy"""
from kit import *
import coop
def lights():
    for o in list(bpy.data.objects):
        if o.type=="LIGHT": bpy.data.objects.remove(o)
    for x,y,z,size,e,col in ((-3,3.5,5,2.6,520,"#fff1dc"),(4,-2,4,5,170,"#dfe8ff"),(0,-5,2.5,3,90,"#fff")):
        d=bpy.data.lights.new("a","AREA"); d.energy=e; d.size=size; d.color=lin(col if len(col)>4 else "#ffffff"); q=link(bpy.data.objects.new("a",d)); q.location=(x,y,z); q.rotation_euler=(-Vector((x,y,z))).to_track_quat("-Z","Y").to_euler()
for n in (sys.argv[1:] or FR):
    clear(); topcam(360,360,2.5,48,True); lights(); FR[n]()
    s=bpy.context.scene; s.render.filepath=f"{OUT}/{n}.png"; bpy.ops.render.render(write_still=True)
