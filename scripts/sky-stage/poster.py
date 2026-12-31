"""封面和入口大图：客机迎面飞来，下面是机场和城市。用法：SPP=64 python3 scripts/sky-stage/poster.py 输出目录 机场 名字:宽x高:飞机横向:飞机高:放大 …"""
import math, os, sys
out, who, *jobs = sys.argv[1:]; sys.argv = ["land.py", out]; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
exec(compile(open(os.path.join(here, "land.py"), encoding="utf8").read().split("os.makedirs(OUT")[0], "land.py", "exec"))
os.makedirs(out, exist_ok=True); build(who); s = bpy.context.scene; r = s.render
for j in jobs:
    name, size, dx, dz, q = j.split(":"); w, h = map(int, size.split("x")); dx, dz, q = float(dx), float(dz), float(q); r.resolution_x, r.resolution_y = w, h
    e = jet(dx, 26, 12 + dz, q, .62, False); e.rotation_euler = (.10, -.20, .62)
    c = bpy.data.cameras.new("c"); c.lens_unit = "FOV"; c.angle = math.radians(56); c.clip_end = 2000; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (0, 4, 12.5); o.rotation_euler = (math.pi / 2 - .10, 0, 0); s.camera = o; r.filepath = os.path.join(out, name + ".png"); bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o); [bpy.data.objects.remove(x) for x in list(e.children) + [e]]
