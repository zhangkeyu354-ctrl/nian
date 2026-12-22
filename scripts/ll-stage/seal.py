"""情书火漆印（顶视，透明底）：python seal.py <输出.png> <像素>"""
import bpy, math, sys, numpy as np
from mathutils import Vector
out, px = sys.argv[1], int(sys.argv[2])
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.samples = 96; s.cycles.use_denoising = True; s.render.film_transparent = True
s.render.resolution_x = s.render.resolution_y = px; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .4, .4, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
n = 420; g = np.linspace(-1.25, 1.25, n); X, Y = np.meshgrid(g, g); R = np.hypot(X, Y); A = np.arctan2(Y, X)
edge = 1.02 + .055 * np.sin(3 * A + .7) + .04 * np.sin(5 * A + 2) + .02 * np.sin(11 * A)
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
rim = np.sqrt(np.clip(1 - (np.clip((R / edge - .76) / .24, -1, 1)) ** 2, 0, 1)) * .2         # 外圈鼓起
disc = .1 + 0 * R; Z = np.where(R / edge > .76, rim, disc + (.2 - .1) * sm(.68, .76, R / edge))
hx, hy = X / .43, (Y + .10) / .43; heart = (hx ** 2 + hy ** 2 - 1) ** 3 - hx ** 2 * hy ** 3
Z += .075 * sm(.02, -.05, heart) * (R < .7)
def seg(x0, y0, x1, y1, r):
    t = np.clip(((X - x0) * (x1 - x0) + (Y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1); return sm(r, r * .4, np.hypot(X - x0 - t * (x1 - x0), Y - y0 - t * (y1 - y0)))
crown = np.maximum.reduce([seg(-.2, .42, .2, .42, .035), seg(-.2, .42, -.25, .6, .03), seg(-.25, .6, -.1, .48, .03), seg(-.1, .48, 0, .64, .03), seg(0, .64, .1, .48, .03), seg(.1, .48, .25, .6, .03), seg(.25, .6, .2, .42, .03)])
Z += .055 * crown + .02 * (np.abs(R - .66) < .015)
Z += .004 * np.sin(X * 9 + Y * 4) * np.sin(Y * 7)
keep = R < edge; V = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(n * n).reshape(n, n); k = keep[:-1, :-1] & keep[1:, 1:] & keep[:-1, 1:] & keep[1:, :-1]
F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)[k]
me = bpy.data.meshes.new('s'); me.from_pydata(V.tolist(), [], F.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o)
m = bpy.data.materials.new('wax'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (.17, .004, .014, 1); p.inputs['Roughness'].default_value = .33; p.inputs['Coat Weight'].default_value = .5; p.inputs['Coat Roughness'].default_value = .12; me.materials.append(m)
for loc, e, c, z in (((-2.6, 3, 3.2), 260, (1, .86, .7), 1.6), ((3, -1, 2.2), 70, (1, .6, .5), 2)):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = e; d.color = c; d.size = z; l = bpy.data.objects.new('l', d); l.location = loc; l.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(l)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2.4; o = bpy.data.objects.new('c', c); o.location = (0, 0, 5); bpy.context.collection.objects.link(o); s.camera = o
s.render.filepath = out; bpy.ops.render.render(write_still=True)
