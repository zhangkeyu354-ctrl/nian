"""渲染四种水果：HG_OUT=输出目录 python fruit.py [名字…]。要 pip install bpy numpy scipy"""
from kit import *
from fruit_light import lights
for n in (sys.argv[1:] or FR):
    clear(); topcam(360,360,2.5,48,True); lights(); FR[n]()
    s=bpy.context.scene; s.render.filepath=f"{OUT}/{n}.png"; bpy.ops.render.render(write_still=True)
