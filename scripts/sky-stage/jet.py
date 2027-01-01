"""窗外别的飞机（透明底的尾后视角）。用法：python3 scripts/sky-stage/jet.py 输出.png"""
import math, os, sys
out = sys.argv[1]; sys.argv = ["land.py", os.path.dirname(os.path.abspath(out))]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "land.py"), encoding="utf8").read().split("os.makedirs(OUT")[0]
src = src.replace("#1f4bc4", "#b5362c").replace("#ee6a1a", "#b5362c").replace("#2b55cc", "#4a5a64")  # 别家的飞机不用我们的配色
exec(compile(src, "land.py", "exec"))
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; r = s.render; r.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = 48; s.cycles.use_denoising = True; s.view_settings.view_transform = "Standard"; r.film_transparent = True; r.resolution_x, r.resolution_y = 480, 190; r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"
HAZE[0] = (.7, .8, .9); HAZE[1], HAZE[2] = 9000, 10000; w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.75, .85, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .7
d = bpy.data.lights.new("s", "SUN"); d.energy = 1.75; o = bpy.data.objects.new("s", d); o.rotation_euler = (math.radians(42), 0, math.radians(-30)); s.collection.objects.link(o)
jet(0, 0, 0, 1, math.pi + .12, False); c = bpy.data.cameras.new("c"); c.lens_unit = "FOV"; c.angle = math.radians(17); o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (0, -60, 11); o.rotation_euler = (math.pi / 2 - math.atan2(10.2, 60), 0, 0); s.camera = o; r.filepath = out; bpy.ops.render.render(write_still=True)
