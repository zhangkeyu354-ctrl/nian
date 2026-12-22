"""炸弹猫三维素材的公用零件：材质、建模、灯光。room.py 和 bomb.py 共用。"""
import bpy, math, numpy as np
from mathutils import Vector

def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
def start(w, h, samples, exposure=0, clear=False):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; r = s.render
    r.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
    r.resolution_x, r.resolution_y = int(w), int(h); r.image_settings.file_format = 'PNG'; r.film_transparent = clear
    if clear: r.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = exposure
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True
    return s, wd.node_tree.nodes['Background']
def mat(name, c, rough=.5, metal=0, glow=None, power=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if glow: p.inputs['Emission Color'].default_value = (*lin(glow), 1); p.inputs['Emission Strength'].default_value = power
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def grain(m, scale, strength, dist=.02, stretch=(1, 1, 1), mix=None):
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 8
    b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist
    L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], no.inputs['Vector']); L.new(no.outputs[0], b.inputs['Height']); L.new(b.outputs[0], p.inputs['Normal'])
    if mix:
        cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .32, .7
        e[0].color = (*lin(mix[0]), 1); e[1].color = (*lin(mix[1]), 1); L.new(no.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], p.inputs['Base Color'])
    return m
def add(o, m, smooth=True):
    o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def box(loc, dim, m, bevel=.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; return add(o, m)
def ball(loc, r, m, scale=(1, 1, 1), rot=(0, 0, 0), seg=64):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, rotation=rot, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.scale = scale; return add(o, m)
def lathe(profile, loc, m, seg=64, sx=1, sy=1, rot=(0, 0, 0)):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); n = len(profile)
    V = [(p[0] * math.cos(t) * sx, p[0] * math.sin(t) * sy, p[1]) for p in profile for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    me = bpy.data.meshes.new('l'); me.from_pydata(V, [], F); o = bpy.data.objects.new('l', me); o.location = loc; o.rotation_euler = rot; bpy.context.collection.objects.link(o); return add(o, m)
def curve(pts, r, m, cyclic=False, loc=(0, 0, 0), taper=None):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4; c.use_fill_caps = True
    sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyclic; sp.use_smooth = True
    for i, (a, b) in enumerate(zip(sp.points, pts)): a.co = (*b, 1); a.radius = 1 if taper is None else taper(i / (len(pts) - 1))
    o = bpy.data.objects.new('c', c); o.location = loc; c.materials.append(m); bpy.context.collection.objects.link(o); return o
def light(kind, loc, to, e, c, size, ang=1):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    if kind == 'SPOT': d.spot_size = ang; d.spot_blend = 1
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def camera(loc, to, lens, sx=0, sy=0):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.lens = lens; c.sensor_fit = 'VERTICAL'; c.shift_x = sx; c.shift_y = sy
    o = bpy.data.objects.new('c', c); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o; return o
def yarn(loc, r, c, seed=0):
    """一圈圈真的绕上去的毛线球"""
    m = grain(mat('yarn' + c + str(seed), c, .9, Sheen_Weight=.4), 60, .5, .01); rs = np.random.RandomState(seed)
    ball(loc, r * .93, m); th = r * .058
    for g in range(5):
        ax = rs.normal(size=3); ax /= np.linalg.norm(ax); u = np.cross(ax, (0, 0, 1) if abs(ax[2]) < .8 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(ax, u)
        for k in np.linspace(-.42, .42, 9):
            R = r * (.965 + .012 * g); q = math.sqrt(1 - k * k); t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
            curve([tuple(np.array(loc) + R * (ax * k + q * (u * math.cos(a) + w * math.sin(a)))) for a in t], th, m, True)
def bombcat(loc, s=1.0, mood='alert', yaw=0, fuse=True):
    """圆滚滚的炸弹猫：黑亮的球身、猫耳、大眼睛、头顶引线。朝 -y 方向看人。返回引线头位置。"""
    e = bpy.data.objects.new('cat', None); bpy.context.collection.objects.link(e); before = set(bpy.data.objects)
    ink = mat('ink', '#171b26', .42, Coat_Weight=.45, Coat_Roughness=.28); cream = mat('cream', '#fff1cb', .35, Coat_Weight=.5); pink = mat('pink', '#f98078', .5)
    brass = grain(mat('brass', '#c98a34', .3, 1), 20, .06); rope = grain(mat('rope', '#d8b27a', .9), 40, .6, .02)
    ball((0, 0, 1), 1, ink, seg=96)
    for sx in (-1, 1):
        base = Vector((sx * .56, .0, 1.74)); d = Vector((sx * .30, 0, .52))
        for m, k, off in ((ink, 1, 0), (pink, .6, -.115)):
            bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=.34 * k, radius2=.03, depth=.74 * k, location=base + d * .28 * (1 if k == 1 else .8) + Vector((0, off, 0)), rotation=(0, sx * .5, 0)); o = bpy.context.object; o.scale = (1, .5, 1)
            b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 3; add(o, m)
    def on(x, z, push=1.0):                      # 球面上的点
        y = -math.sqrt(max(0, 1 - x * x - (z - 1) ** 2)); return (x * push, y * push, 1 + (z - 1) * push)
    if mood == 'sleep':
        for sx in (-1, 1): curve([on(sx * .37 + .2 * math.cos(a), 1.12 + .1 * math.sin(a), 1.012) for a in np.linspace(math.pi, 2 * math.pi, 16)], .032, cream)
        curve([on(-.13 + .13 * math.cos(a), .80 + .07 * math.sin(a), 1.012) for a in np.linspace(math.pi, 2 * math.pi, 10)] + [on(.13 + .13 * math.cos(a), .80 + .07 * math.sin(a), 1.012) for a in np.linspace(math.pi, 2 * math.pi, 10)], .02, cream)
    else:
        for sx, r in ((-1, .33), (1, .29)):
            x, z = sx * .37, 1.13; p = Vector(on(x, z, .985)); n = Vector((p.x, p.y, p.z - 1)); rot = n.to_track_quat('Z', 'Y').to_euler()
            o = ball(p, r, cream, (1, 1.12, .3), rot); q = p + n.normalized() * r * .27
            ball(q + Vector((-sx * .055, 0, -.03)), r * .40, ink, (.8, 1.2, .3), rot); ball(q + Vector((-sx * .055 - .05, -.05, .05)), r * .1, mat('hi', '#ffffff', .2, glow='#ffffff', power=1.4))
        ball(on(0, .76, .99), .13, mat('mouth', '#7d1f22', .6), (.75, .3, 1))
    ball(on(0, .95, 1.0), .062, pink, (1.3, .7, .8))
    for sx in (-1, 1):
        for k, dz in enumerate((.1, 0, -.1)): curve([(sx * (.80 + .5 * t), -.60 - .14 * t + .1 * t * t, .9 + dz + dz * 1.3 * t - .05 * t * t) for t in np.linspace(0, 1, 10)], .014, cream, taper=lambda t: 1 - .8 * t)
        ball((sx * .36, -.78, .13), .2, ink, (1, 1.15, .72)); ball((sx * .36, -.93, .12), .115, cream, (1.05, .7, .75))
    lathe([(0, 0), (.3, 0), (.31, .03), (.31, .2), (.27, .24), (.12, .24), (.1, .2), (0, .2)], (0, 0, 1.93), brass)
    pts = [(.0 + .42 * t * t - .1 * math.sin(t * 3), .02, 2.1 + .85 * t - .28 * t ** 3) for t in np.linspace(0, 1, 24)]
    if fuse: curve(pts, .05, rope)
    for o in set(bpy.data.objects) - before: o.parent = e
    e.location = loc; e.scale = (s, s, s); e.rotation_euler = (0, 0, yaw); bpy.context.view_layer.update(); return e.matrix_world @ Vector(pts[-1])
