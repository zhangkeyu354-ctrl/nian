"""拉密窗边牌桌渲染（Blender Python，pip install bpy numpy pillow）。
用法：python scene.py <light-tall|light-wide|rack|pouch|tea> <day|dusk|night> <输出.png>
light 是一整张绒布桌面的受光图：白天窗格和叶影，傍晚拉长变橙，夜里只剩台灯。"""
import bpy, math, sys, numpy as np
from mathutils import Vector
what, mood, out = sys.argv[1:4]
def lin(h):
    h = h.lstrip('#'); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 32; s.cycles.use_denoising = True; s.cycles.max_bounces = 6
s.render.image_settings.file_format = 'PNG'; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']
def sky(c, e): bg.inputs[0].default_value = (*lin(c), 1); bg.inputs[1].default_value = e
def mat(c, rough=.5, metal=0, **k):
    m = bpy.data.materials.new('m'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(c), 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m
def grain(m, scale, stretch, a, b, bump=.1, dist=.01):
    N, L = m.node_tree.nodes, m.node_tree.links; p = N['Principled BSDF']; tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = scale; no.inputs['Detail'].default_value = 9; no.inputs['Distortion'].default_value = .6
    cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .3, .7; e[0].color = (*lin(a), 1); e[1].color = (*lin(b), 1)
    bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump; bm.inputs['Distance'].default_value = dist
    L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], no.inputs['Vector']); L.new(no.outputs[0], cr.inputs[0]); L.new(cr.outputs[0], p.inputs['Base Color']); L.new(no.outputs[0], bm.inputs['Height']); L.new(bm.outputs[0], p.inputs['Normal'])
    return m
def put(o, m, smooth=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if smooth: o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def mesh(V, F, m, smooth=True):
    me = bpy.data.meshes.new('x'); me.from_pydata([tuple(v) for v in V], [], F); o = bpy.data.objects.new('x', me); bpy.context.collection.objects.link(o); return put(o, m, smooth)
def box(loc, dim, m, bevel=.02, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 5; return put(o, m)
def lathe(pr, loc, m, seg=72, warp=None):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); n = len(pr)
    V = [(r * math.cos(t) * (warp(t, z) if warp else 1), r * math.sin(t) * (warp(t, z) if warp else 1), z) for r, z in pr for t in a]
    F = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
    o = mesh(V, F, m); o.location = loc; return o
def curve(pts, r, m, cyc=False):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4; sp = c.splines.new('POLY'); sp.points.add(len(pts) - 1); sp.use_cyclic_u = cyc
    for a, b in zip(sp.points, pts): a.co = (*b, 1)
    o = bpy.data.objects.new('c', c); c.materials.append(m); bpy.context.collection.objects.link(o); return o
def light(kind, loc, to, e, c, size):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = c
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
def camera(loc, to, ortho, w, h):
    d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = ortho; o = bpy.data.objects.new('c', d); o.location = loc
    v = Vector(to) - Vector(loc); o.rotation_euler = (0, 0, 0) if abs(v.x) + abs(v.y) < 1e-6 else v.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o); s.camera = o; s.render.resolution_x, s.render.resolution_y = w, h

if what.startswith('light'):
    tall = what.endswith('tall'); W, H = (480, 1040) if tall else (1120, 700); half = (3.2, 6.93) if tall else (8, 5)
    felt = mat({'day': '#33775c', 'dusk': '#5f7a55', 'night': '#3a7a62'}[mood], .95, Sheen_Weight=.35, Sheen_Roughness=.6); mesh([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], felt)
    dark = mat('#0a0a0a', 1); rs = np.random.RandomState(11)
    if mood != 'night':
        # 光从左上方的窗子斜着进来；挡光板放在 z=6 的平面上，按光线方向挪位置
        d = Vector((.52, -.62, -1.25)) if mood == 'day' else Vector((1.0, -.42, -.78)); d.normalize()
        z = 6; off = -d * (z / -d.z)
        def shade(cx, cy, w, h): p = Vector((cx, cy, 0)) + off; mesh([(p.x - w / 2, p.y - h / 2, z), (p.x + w / 2, p.y - h / 2, z), (p.x + w / 2, p.y + h / 2, z), (p.x - w / 2, p.y + h / 2, z)], [(0, 1, 2, 3)], dark)
        bw, bh = (4.6, 8.2) if tall else (10.5, 7.2); cx, cy = (.35, 1.3) if tall else (-1.6, .5); nx, ny = (2, 4) if tall else (4, 3)
        big = 26
        for sx in (-1, 1): shade(cx + sx * (bw / 2 + big / 2), cy, big, big * 2)
        for sy in (-1, 1): shade(cx, cy + sy * (bh / 2 + big / 2), bw + .1, big)
        for i in range(1, nx): shade(cx - bw / 2 + bw * i / nx, cy, .17, bh)
        for j in range(1, ny): shade(cx, cy - bh / 2 + bh * j / ny, bw, .17)
        # 橄榄枝，离桌面更近，影子一层清楚一层淡
        def leaf(p, ang, l, wd):
            c, si = math.cos(ang), math.sin(ang); t = np.linspace(0, 1, 9); up = [(x * l, wd * math.sin(math.pi * x ** .8)) for x in t]; dn = [(x, -y) for x, y in up[::-1][1:-1]]
            mesh([(p.x + x * c - y * si, p.y + x * si + y * c, p.z) for x, y in up + dn], [tuple(range(len(up + dn)))], dark)
        def branch(x, y, ang, n, zz, k=1.0):
            o2 = -d * (zz / -d.z); p = Vector((x, y, 0)) + o2; p.z = zz
            for i in range(n):
                q = p.copy(); ang += rs.uniform(-.09, .09) + .025; p = p + Vector((math.cos(ang), math.sin(ang), 0)) * .26 * k
                curve([tuple(q), tuple(p)], .018 * k, dark); f = 1 - .4 * i / n
                for sd in (-1, 1): leaf(p, ang + sd * rs.uniform(.5, .95), rs.uniform(.62, .85) * k * f, .1 * k * f)
        if tall:
            branch(3.6, 6.4, -2.35, 17, 2.4, 1.15); branch(4.2, 3.4, 2.85, 12, 3.6, 1.0); branch(-3.8, -5.6, .75, 11, 2.2, 1.1); branch(3.6, -2.4, 3.6, 9, 3.4, .9)
        else:
            branch(8.6, 4.8, 3.55, 24, 2.2, 1.35); branch(7.2, 5.8, -2.0, 16, 3.4, 1.15); branch(-8.6, -4.6, .5, 17, 2.2, 1.25); branch(1.2, 5.8, -2.6, 13, 3.2, 1.0)
        light('SUN', tuple(-d * 10), (0, 0, 0), 2.6 if mood == 'day' else 3.2, (1, .86, .62) if mood == 'day' else (1, .5, .2), .035 if mood == 'day' else .05)
        sky('#bcd6e6' if mood == 'day' else '#b98a9c', 1.5 if mood == 'day' else 1.25)
    else:
        sky('#3a5a92', .95); light('POINT', (0, 2.2 if tall else 1.4, 4.3 if tall else 5.6), (0, 0, 0), 620 if tall else 1300, (1, .7, .38), .6)
        rs = np.random.RandomState(3)
    camera((0, 0, 12), (0, 0, 0), max(half) * 2, W, H)
elif what == 'rack':
    # 一层牌架：上面是斜靠背，下面是托牌的横条。网页按牌的高度一层层叠起来
    wood = grain(mat('#6b4024', .5), 2.4, (.22, 3.2, 3.2), '#3d200f', '#7d4e2b', .12)
    W, H = 1400, 160; hh = 160 / 1400 * 10
    box((0, .12, -.1), (10.6, hh * 1.4, .12), wood, .01, (math.radians(-14), 0, 0))
    box((0, -hh / 2 + .115, .16), (10.6, .2, .34), wood, .07)
    sky('#cfe0e6', .5); light('SUN', (-3, 6, 8), (0, 0, 0), 3.6, (1, .86, .66), .12); camera((0, 0, 8), (0, 0, 0), 10, W, H)
else:
    s.render.film_transparent = True; sky('#cfe0ee', .75); light('SUN', (-3.4, 3.6, 7), (0, 0, 0), 3.4, (1, .84, .6), .06); light('AREA', (3, -4, 4), (0, 0, .5), 60, (.8, .88, 1), 3)
    floor = mesh([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], mat('#ffffff', 1)); floor.is_shadow_catcher = True
    ivory = mat('#f5efdc', .32, Coat_Weight=.5, Coat_Roughness=.15); ink = {c: mat(h, .5) for c, h in zip('RBOK', ('#c02d29', '#087092', '#b06a08', '#242120'))}
    def tile(x, y, z, rz, face=None, tilt=(0, 0)):
        o = box((x, y, z), (.62, .86, .2), ivory, .05, (*tilt, rz))
        if face:
            bpy.ops.object.text_add(location=(0, 0, 0)); t = bpy.context.object; t.data.body = face[1:]; t.data.align_x = 'CENTER'; t.data.align_y = 'CENTER'; t.data.size = .62; t.data.offset = .014; t.data.extrude = .003
            t.parent = o; t.location = (0, .03, .102); t.data.materials.append(ink[face[0]])
    if what == 'pouch':
        velvet = grain(mat('#8c2333', .8, Sheen_Weight=.9, Sheen_Roughness=.4), 7, (1, 1, 1), '#7a1a2b', '#a53043', .2, .03); gold = mat('#d9a84e', .3, 1)
        ph = lambda t, z: 1 + (.05 + .13 * max(0, 1 - abs(z - 1.42) / .5)) * math.sin(11 * t + 2 * z) + .035 * math.sin(3 * t + 1)
        pr = [(0, 0), (.75, .01), (1.08, .12), (1.2, .36), (1.16, .66), (.98, .96), (.7, 1.2), (.46, 1.36), (.42, 1.46), (.6, 1.66), (.84, 1.84), (.8, 1.86), (.55, 1.68), (.34, 1.5), (.3, 1.2)]
        lathe(pr, (-.35, .35, 0), velvet, 132, ph)
        curve([(-.35 + .47 * math.cos(t), .35 + .47 * math.sin(t), 1.42 + .02 * math.sin(5 * t)) for t in np.linspace(0, 6.28, 40)], .05, gold, True)
        for sx in (0, 1):
            pts = [(-.2 + sx * .16 + .75 * t * (1 if sx else -.25), -.12 - .72 * t, 1.4 - 1.1 * t ** 1.6) for t in np.linspace(0, 1, 14)]; curve(pts, .032, gold); x, y, z = pts[-1]; lathe([(0, .12), (.07, .1), (.09, .02), (.06, -.02), (.11, -.2), (0, -.2)], (x, y, z), gold, 24)
        tile(1.05, -.62, .1, -.35, 'R7'); tile(.42, -1.12, .1, .3, 'B13'); tile(1.5, .2, .1, .9, 'K1'); tile(-.62, -1.18, .1, -.5, 'O8')
        camera((0, -5.2, 7.6), (.2, -.12, .42), 3.9, 640, 640)
    else:
        china = mat('#f4f0e6', .22, Coat_Weight=.7); blue = mat('#2f6d8e', .3); glass = mat('#ffffff', .02, Transmission_Weight=1, IOR=1.3); tea = mat('#a8420c', .05, Transmission_Weight=.55); brass = mat('#d8ab58', .28, 1)
        lathe([(0, .05), (.7, .05), (.95, .1), (1.3, .2), (1.33, .23), (1.28, .24), (.93, .15), (.68, .1), (0, .1)], (-.5, .3, 0), china); curve([(-.5 + 1.16 * math.cos(t), .3 + 1.16 * math.sin(t), .205) for t in np.linspace(0, 6.28, 80)], .022, blue, True)
        lathe([(0, .14), (.44, .15), (.5, .3), (.46, .6), (.52, .95), (.64, 1.2), (.61, 1.2), (.49, .95), (.43, .6), (.46, .32), (0, .2)], (-.5, .3, 0), glass); lathe([(0, .21), (.45, .32), (.42, .6), (.47, .92), (0, .92)], (-.5, .3, 0), tea)
        curve([(-.5 + .64 * math.cos(t), .3 + .64 * math.sin(t), 1.2) for t in np.linspace(0, 6.28, 60)], .018, brass, True)
        leafm = mat('#4f8a3a', .5)
        for a in (.3, 1.5, 2.6): mesh([(-.5 + .05 * math.cos(a), .3 + .05 * math.sin(a), .96), (-.5 + .2 * math.cos(a - .5), .3 + .2 * math.sin(a - .5), 1.0), (-.5 + .36 * math.cos(a), .3 + .36 * math.sin(a), .97), (-.5 + .2 * math.cos(a + .5), .3 + .2 * math.sin(a + .5), 1.0)], [(0, 1, 2, 3)], leafm)
        curve([(-1.0, -.62, .3), (-.3, -.72, .27), (.3, -.5, .3)], .035, brass); lathe([(0, 0), (.13, .02), (.16, .06), (0, .03)], (.4, -.46, .27), brass, 24)
        cook = grain(mat('#c58b46', .8), 6, (1, 1, 1), '#a96f30', '#dba861', .5, .05); choc = mat('#3a1c0d', .5); rs = np.random.RandomState(2)
        for x, y, z in ((1.15, .55, 0), (1.35, -.35, 0), (1.05, .02, .17)):
            lathe([(0, 0), (.42, 0), (.5, .07), (.44, .15), (0, .2)], (x, y, z), cook, 48, lambda t, q: 1 + .03 * math.sin(5 * t + x * 9))
            for _ in range(7): a, r = rs.uniform(0, 6.28), rs.uniform(.05, .34); bpy.ops.mesh.primitive_uv_sphere_add(radius=.055, location=(x + r * math.cos(a), y + r * math.sin(a), z + .175 - r * .09)); put(bpy.context.object, choc)
        camera((0, -4.4, 7.8), (.2, 0, .3), 4.1, 640, 560)
if what.startswith('light'):
    for o in bpy.data.objects:            # 窗框和树枝只留影子，不进镜头
        if o.type in ('MESH', 'CURVE') and o.data.materials and o.data.materials[0] == dark: o.visible_camera = False
s.render.filepath = out; bpy.ops.render.render(write_still=True)
