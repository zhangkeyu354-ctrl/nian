"""药水瓶图标：真玻璃渲染。用法：python3 potion.py 输出目录"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import kit
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
C = {'p0': '#ff4b3e', 'p1': '#2f8dff', 'p2': '#ffb81f', 'p3': '#37cf62', 'p4': '#a957ff', 'p5': '#ff74b4', 'ph': '#8fe01f', 'pe': None, 'phe': None}
for name, c in C.items():
    if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
    kit._m.clear(); kit.reset(); S = bpy.context.scene; k = Kit(name)
    def glassy(col, rough=0, ior=1.45, emit=0):
        m = bpy.data.materials.new('g'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(col), 1); b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = rough; b.inputs['IOR'].default_value = ior
        if emit: b.inputs['Emission Color'].default_value = (*lin(col), 1); b.inputs['Emission Strength'].default_value = emit
        return m
    def solid(col, rough=.5, metal=0, emit=0):
        m = bpy.data.materials.new('s'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(col), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Emission Color'].default_value = (*lin(col), 1); b.inputs['Emission Strength'].default_value = emit; return m
    hag = name.startswith('ph'); R = .62
    body = [(R * math.sin(t), .62 - R * math.cos(t)) for t in [math.pi * i / 22 for i in range(0, 18)]]
    if hag: body = [(0, 0), (.62, 0), (.66, .05), (.5, .5), (.3, .95), (.2, 1.1)]
    prof = [p for p in body if p[1] < 1.13] + [(.19, 1.2), (.18, 1.5), (.25, 1.53), (.25, 1.6), (.16, 1.6)]
    k.lathe(prof, glassy('#dff3ff' if c else '#cfe4ee', .02, 1.25 if c else 1.38), 48, flip=False)
    if c:
        r2 = R - .055; liq = [(r2 * math.sin(t), .62 - r2 * math.cos(t)) for t in [math.pi * i / 20 for i in range(0, 13)]] if not hag else [(0, .05), (.57, .05), (.59, .08), (.46, .48), (.36, .68)]
        top = liq[-1]; k.lathe(liq + [(0, top[1])], solid(c, .25, 0, .55), 48, flip=False); k.lathe([(0, top[1] + .012), (top[0] * .97, top[1] + .012)], solid(c, .2, 0, 1.3), 40, flip=False)
        for x, z, q in ((-.2, .42, .05), (.14, .58, .035), (.02, .34, .03), (.25, .36, .045), (-.08, .68, .03)): k.ball(q, (x, -.50 if not hag else -.42, z), solid('#ffffff', .2, 0, .5), sub=2)
    k.lathe([(0, 1.44), (.15, 1.44), (.17, 1.78), (.12, 1.82), (0, 1.82)], solid('#b27a48', .9), 20); k.lathe([(.20, 1.17), (.235, 1.19), (.235, 1.25), (.20, 1.27)], solid('#e6b450', .3, 1), 32, flip=False)
    bpy.ops.object.light_add(type='AREA', location=(-2.5, -3, 4)); L = bpy.context.object; L.data.energy = 420; L.data.size = 2; L.rotation_euler = (.75, 0, -.68)
    bpy.ops.object.light_add(type='AREA', location=(3, 1.5, 2)); L = bpy.context.object; L.data.energy = 260; L.data.size = 1.2; L.rotation_euler = (1.0, 0, 2.0)
    bpy.ops.object.camera_add(location=(0, -7, 1.9), rotation=(math.radians(82), 0, 0)); cam = bpy.context.object; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.1; S.camera = cam
    S.render.film_transparent = True; S.cycles.film_transparent_glass = True; S.render.resolution_x = S.render.resolution_y = 192; S.cycles.samples = 90; S.cycles.use_denoising = True; S.view_settings.view_transform = 'Standard'; S.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True)
