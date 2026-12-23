"""牛头王渲染共用：材质、几何、灯、相机（Blender Python，pip install bpy numpy pillow）。"""
import bpy, math, numpy as np
from mathutils import Vector
def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def setup(W, H, samples, transparent=False, exposure=0.0, look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    s.render.resolution_x, s.render.resolution_y = int(W), int(H); s.render.image_settings.file_format = 'PNG'
    s.render.film_transparent = transparent; s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = look; s.view_settings.exposure = exposure
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; return s, w.node_tree.nodes['Background']
def mat(name, c, rough=.6, metal=0, emit=None, es=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*lin(emit), 1); p.inputs['Emission Strength'].default_value = es
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def grain(m, scale, strength, dist=.02, stretch=(1, 1, 1), mix=None, lo=.32, hi=.7):
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], no.inputs['Vector']); L.new(no.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    if mix:
        cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = lo, hi; e[0].color = (*lin(mix[0]), 1); e[1].color = (*lin(mix[1]), 1)
        L.new(no.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], p.inputs['Base Color'])
    return m
def link(o): bpy.context.collection.objects.link(o); return o
def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def box(loc, dim, m, bevel=.03, rot=(0, 0, 0), seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); b = o.modifiers.new('b', 'BEVEL'); b.width = min(bevel, min(dim) * .48); b.segments = seg; return add(o, m)
def ball(loc, r, m, scale=(1, 1, 1), rot=(0, 0, 0), seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2, rotation=rot); o = bpy.context.object; o.scale = scale; return add(o, m)
def lathe(profile, loc, m, seg=40, rot=(0, 0, 0)):
    n = len(profile); a = np.linspace(0, 2 * np.pi, seg, endpoint=False); V = [(p[0] * math.cos(t), p[0] * math.sin(t), p[1]) for p in profile for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    me = bpy.data.meshes.new('l'); me.from_pydata(V, [], F); o = link(bpy.data.objects.new('l', me)); o.location = loc; o.rotation_euler = rot; return add(o, m)
def curve(pts, r, m, cyclic=False, radii=None):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.use_fill_caps = True
    sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic; sp.use_smooth = True
    for i, (a, b) in enumerate(zip(sp.points, pts)): a.co = (*b, 1); a.radius = radii[i] if radii is not None else 1
    o = link(bpy.data.objects.new('c', c)); c.materials.append(m); return o
def grid(X, Y, Z, m, smooth=True):
    h, w = X.shape; V = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(h * w).reshape(h, w); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('g'); me.from_pydata(V.tolist(), [], F.tolist()); return add(link(bpy.data.objects.new('g', me)), m, smooth)
def light(kind, loc, to, e, c, size, ang=None):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = ang; d.spot_blend = 1
    o = link(bpy.data.objects.new('l', d)); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
def camera(s, loc, to, lens=None, ortho=None, fit='AUTO', sensor=36):
    c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); s.camera = o; o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    else: c.lens = lens; c.sensor_fit = fit; c.sensor_width = c.sensor_height = sensor
    return o
def render(s, out): s.render.filepath = out; bpy.ops.render.render(write_still=True)
