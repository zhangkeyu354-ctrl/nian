# blender -b --factory-startup -P scene.py -- <输出目录> <采样> <要渲染的名字前缀,逗号分隔> [wood|ink|paper]
# 所有立体素材都由这个脚本搭出来：同一台相机（正交，俯角 40°）、同一盏太阳，所以拼在一起光影对得上。
import bpy, math, sys, os, json, random
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; SPP = int(A[1]); WANT = A[2].split(','); THEME = A[3] if len(A) > 3 else 'wood'; INK, PAPER = THEME == 'ink', THEME == 'paper'
EL = math.radians(40); SI, CO = math.sin(EL), math.cos(EL); S = 1.1; TAU = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; cy = sc.cycles
P = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try:
        P.compute_device_type = t; P.get_devices(); [setattr(d, 'use', d.type == t) for d in P.devices]; cy.device = 'GPU'; break
    except Exception as e: print(t, e)
cy.samples = SPP; cy.use_denoising = True; cy.max_bounces = 6
sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = 0.05
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; bg = next(n for n in W.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.62, .74, 1, 1); bg.inputs[1].default_value = .75
sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = 4.1; sl.angle = .09; sl.color = (1, .87, .68); so = bpy.data.objects.new('sun', sl); so.rotation_euler = Vector((.62, -.42, -1)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); sc.collection.objects.link(cam); sc.camera = cam; cd.clip_end = 400
if INK: sl.angle = .004; sl.energy = 3.2; bg.inputs[1].default_value = .25; sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = 0
if PAPER: sl.angle = .05; sl.energy = 3.4; bg.inputs[1].default_value = 1.0; bg.inputs[0].default_value = (.8, .82, 1, 1)
def stylize(lines=0):  # 漫画版：两层明暗 + 墨线；纸艺版：哑光、细纤维
    sc.render.use_freestyle = bool(INK and lines)
    if INK and lines:
        fs = bpy.context.view_layer.freestyle_settings; fs.crease_angle = math.radians(128); ls = fs.linesets[0] if fs.linesets else fs.linesets.new('l'); ls.select_silhouette = True; ls.select_border = True; ls.select_crease = True; ls.select_material_boundary = False; ls.select_by_collection = True; ls.collection = NOFS; ls.collection_negation = 'EXCLUSIVE'
        if not ls.linestyle: ls.linestyle = bpy.data.linestyles.new('s')
        q = ls.linestyle; q.color = hx('#3a1c10')[:3]; q.thickness = lines; q.caps = 'ROUND'; sc.render.line_thickness_mode = 'ABSOLUTE'; sc.render.line_thickness = 1
        if not q.thickness_modifiers: m = q.thickness_modifiers.new('n', 'PERLIN_NOISE_1D' if False else 'CALLIGRAPHY'); m.orientation = .8; m.thickness_min = lines * .6; m.thickness_max = lines * 1.35
    if not (INK or PAPER): return
    for m in bpy.data.materials:
        if m.get('sty') or not m.use_nodes: continue
        m['sty'] = 1; t = m.node_tree; b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); o = next((n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not b or not o or not o.inputs[0].links or o.inputs[0].links[0].from_node != b: continue
        c = b.inputs['Base Color']
        if INK:
            T = t.nodes.new('ShaderNodeBsdfToon'); T.inputs['Size'].default_value = .82; T.inputs['Smooth'].default_value = .04; E = t.nodes.new('ShaderNodeEmission'); E.inputs[1].default_value = .4; A_ = t.nodes.new('ShaderNodeAddShader')
            for q in (T.inputs[0], E.inputs[0]):
                if c.links: t.links.new(c.links[0].from_socket, q)
                else: q.default_value = c.default_value
            t.links.new(T.outputs[0], A_.inputs[0]); t.links.new(E.outputs[0], A_.inputs[1]); src = A_
            if b.inputs['Alpha'].default_value < 1: tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value = b.inputs['Alpha'].default_value; t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(A_.outputs[0], mx.inputs[2]); src = mx
            t.links.new(src.outputs[0], o.inputs[0])
        else:
            b.inputs['Coat Weight'].default_value = 0; b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .95; b.inputs['Specular IOR Level'].default_value = .1
            g = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 26; n.inputs['Detail'].default_value = 6; bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .22; bu.inputs['Distance'].default_value = .02; t.links.new(g.outputs['Object'], n.inputs[0]); t.links.new(n.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal'])
def shoot(name, w, h, ppu, sx=0, sy=0, tr=True):  # 画面中心对准屏幕坐标 (sx, sy)，w×h 是世界单位
    stylize(0 if name[:2] in ('sh', 'sa') else 2.6 if name[:2] == 'bg' and SPP > 40 else 1.4 if name[:2] == 'bg' else 2.8)
    d = Vector((0, -CO, SI)); up = Vector((0, SI, CO)); cam.location = d * 100 + Vector((sx, 0, 0)) + up * sy
    sc.render.resolution_x = round(w * ppu); sc.render.resolution_y = round(h * ppu); cd.ortho_scale = max(w, h); sc.render.film_transparent = tr
    sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('OK', name, flush=True)
SWAP = dict(paper={'#dfae69': '#e8946a', '#ebc27d': '#f1ab7d', '#f4d69a': '#f7c497', '#c99a68': '#2f7a7c', '#b07f50': '#27696c', '#8a5c36': '#1f5659', '#3b2414': '#173f45', '#9a6a3c': '#c9653f', '#5f3c1e': '#a94e2d', '#8a5a32': '#2f7a7c', '#5a361a': '#246366', '#c98a4b': '#e58a4f', '#e0a862': '#f0a45f', '#f0c684': '#f7bf7c', '#cf9350': '#e5924f', '#efc27c': '#f6b873', '#f4e2bd': '#fdf1dc', '#e6cb98': '#f9e6c8', '#c9a56c': '#f3d9b4', '#b9864b': '#d67a4d'},
    ink={'#dfae69': '#f3c86b', '#ebc27d': '#f7d27a', '#f4d69a': '#fadb8c', '#f4e2bd': '#fff0c4', '#e6cb98': '#fbe6b0', '#c9a56c': '#f1d592', '#e0a862': '#f2b45c', '#c98a4b': '#e29a45', '#f0c684': '#ffd083', '#cf9350': '#e8a24c', '#efc27c': '#ffc974'}).get(THEME, {})
def hx(h, a=1): h = SWAP.get(h, h).lstrip('#'); f = lambda v: ((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92; return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (a,)
class N:  # 简短的材质节点写法
    def __init__(s, name): s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.p = next(n for n in s.t.nodes if n.type == 'BSDF_PRINCIPLED')
    def n(s, ty, **k):
        o = s.t.nodes.new(ty)
        for a, v in k.items():
            if a.startswith('i_'): o.inputs[a[2:].replace('_', ' ')].default_value = v
            else: setattr(o, a, v)
        return o
    def l(s, a, b): s.t.links.new(a, b)
    def co(s, scale=(1, 1, 1), kind='Object'):
        c = s.n('ShaderNodeTexCoord'); m = s.n('ShaderNodeMapping'); m.inputs['Scale'].default_value = scale; s.l(c.outputs[kind], m.inputs[0]); return m.outputs[0]
    def noise(s, vec, sc_, det=5, rough=.55): o = s.n('ShaderNodeTexNoise'); o.inputs['Scale'].default_value = sc_; o.inputs['Detail'].default_value = det; o.inputs['Roughness'].default_value = rough; s.l(vec, o.inputs['Vector']); return o.outputs[0]
    def ramp(s, f, stops, ip='LINEAR'):
        r = s.n('ShaderNodeValToRGB'); r.color_ramp.interpolation = ip; e = r.color_ramp.elements
        while len(e) < len(stops): e.new(1)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = hx(c) if isinstance(c, str) else c
        s.l(f, r.inputs[0]); return r.outputs[0]
    def bump(s, h, st, dist=.05): b = s.n('ShaderNodeBump'); b.inputs['Strength'].default_value = st; b.inputs['Distance'].default_value = dist; s.l(h, b.inputs['Height']); s.l(b.outputs[0], s.p.inputs['Normal'])
    def mix(s, f, a, b, mode='MIX'):
        m = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode); i = [x for x in m.inputs if x.type == 'RGBA']; fi = m.inputs[0]
        for q, v in ((fi, f), (i[0], a), (i[1], b)):
            if hasattr(v, 'links'): s.l(v, q)
            else: q.default_value = hx(v) if isinstance(v, str) else v
        return next(o for o in m.outputs if o.type == 'RGBA')
    def col(s, c): s.l(c, s.p.inputs['Base Color'])
_mc = {}
def flat(c, rough=.55, coat=0, metal=0):
    k = (c, rough, coat, metal)
    if k not in _mc:
        m = N('f' + c); m.p.inputs['Base Color'].default_value = hx(c); m.p.inputs['Roughness'].default_value = rough; m.p.inputs['Coat Weight'].default_value = coat; m.p.inputs['Coat Roughness'].default_value = .15; m.p.inputs['Metallic'].default_value = metal; _mc[k] = m.m
    return _mc[k]
def lacquer(c, d):
    if INK or PAPER: return flat(c)
    return lacquer_(c, d)
def lacquer_(c, d):  # 上了漆的木头：隔着漆还能看见一点木纹
    m = N('lac' + c); g = m.noise(m.co((1.1, 6, 7)), 2.2, 6, .6); m.col(m.ramp(g, [(.22, d), (.46, c), (.8, c)])); m.bump(g, .07, .02); m.p.inputs['Roughness'].default_value = .36; m.p.inputs['Coat Weight'].default_value = .55; m.p.inputs['Coat Roughness'].default_value = .22; return m.m
def wood(a, b, sc_=(1, 7, 7)):
    m = N('wood' + a); g = m.noise(m.co(sc_), 2.4, 6, .62); m.col(m.ramp(g, [(.32, b), (.6, a)])); m.bump(g, .35, .04); m.p.inputs['Roughness'].default_value = .62; return m.m
def stone(a, b, c, sc_=1.3):
    if PAPER or INK: return flat(b if INK else a)
    return stone_(a, b, c, sc_)
def stone_(a, b, c, sc_=1.3):
    m = N('st' + a); v = m.co(kind='Object'); inf = m.n('ShaderNodeObjectInfo'); base = m.ramp(m.noise(v, sc_, 8, .62), [(.3, c), (.5, b), (.72, a)]); base = m.mix(m.ramp(inf.outputs['Random'], [(0, '#000000'), (1, '#5a5a5a')]), base, m.mix(1, base, '#e9c08a', 'MULTIPLY')); m.col(base); m.bump(m.noise(v, 7, 8, .65), .4, .05); m.p.inputs['Roughness'].default_value = .85; return m.m
def add(o, mat=None): sc.collection.objects.link(o); (mat and o.data.materials.append(mat)); return o
def mesh(name, v, f, mat, bev=0, seg=3, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.validate(); me.update(); o = add(bpy.data.objects.new(name, me), mat)
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = .5
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    if bev: w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    return o
def box(x, y, z, w, d, h, mat, bev=.04, rz=0):
    a, b = w / 2, d / 2; o = mesh('box', [(i * a, j * b, k * h) for k in (0, 1) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, bev); o.location = (x, y, z); o.rotation_euler[2] = rz; return o
def lathe(prof, mat, loc=(0, 0, 0), n=40, sx=1, sy=1):
    if PAPER: n = min(n, 9)
    v = [(r * math.cos(TAU * i / n) * sx, r * math.sin(TAU * i / n) * sy, z) for r, z in prof for i in range(n)]; f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(prof) - 1) for i in range(n)]; f += [tuple(range(n))[::-1], tuple((len(prof) - 1) * n + i for i in range(n))]; o = mesh('la', v, f, mat, 0, 3, not PAPER); o.location = loc; PAPER or o.data.set_sharp_from_angle(angle=.7); return o
def ball(loc, r, mat, sc_=(1, 1, 1)):
    if PAPER and r > .15: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=loc); o = bpy.context.object; o.scale = sc_; o.data.materials.append(mat); return o
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=r, location=loc); o = bpy.context.object; o.scale = sc_; o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
def curve(pts, ext, bev, mat, name='cv', closed=True, two=True, auto=True, res=8):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D' if two else '3D'; c.resolution_u = res; c.extrude = ext; c.bevel_depth = bev; c.bevel_resolution = 5
    if two: c.fill_mode = 'BOTH'; c.offset = -bev if closed else 0
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = closed
    for b, p in zip(s.bezier_points, pts): b.co = (*p, 0)[:3]; b.handle_left_type = b.handle_right_type = 'AUTO' if auto else 'VECTOR'
    return add(bpy.data.objects.new(name, c), mat)
def tube(pts, r, mat): return curve(pts, 0, r, mat, 'tube', False, False)
NOFS = bpy.data.collections.new('nofs'); sc.collection.children.link(NOFS)
def text(t, size, mat, loc, rx=0, ext=.012, sy=1):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = ext; c.offset = .012; o = add(bpy.data.objects.new('t', c), mat); INK and NOFS.objects.link(o); o.location = loc; o.rotation_euler[0] = rx; o.scale[1] = sy; return o
def group(objs, loc=(0, 0, 0), rz=0, s=1):
    e = bpy.data.objects.new('g', None); sc.collection.objects.link(e); bpy.context.view_layer.update()
    for o in objs:
        if not o.parent: o.parent = e
    e.location = loc; e.rotation_euler[2] = rz; e.scale = (s,) * 3; return e
def clear():
    for o in list(sc.objects):
        if o not in (cam, so): bpy.data.objects.remove(o, do_unlink=True)
def catcher(): bpy.ops.mesh.primitive_plane_add(size=60); o = bpy.context.object; o.is_shadow_catcher = True; return o
# ---------- 骆驼：厚木片，驼峰正好卡进上一只的肚子 ----------
BODY = [(-1.0, 0), (-.7, 0), (-.6, .12), (-.52, .38), (-.34, .58), (-.13, .65), (.08, .58), (.26, .38), (.34, .12), (.44, 0), (.72, 0), (.82, .12), (.86, .4), (.98, .5), (1.15, .53), (1.28, .66), (1.36, .85), (1.5, .9), (1.78, .85), (1.91, .96), (1.87, 1.13), (1.66, 1.24), (1.48, 1.4), (1.3, 1.42), (1.17, 1.28), (1.1, 1.05), (1.0, .93), (.88, .98), (.72, 1.1), (.44, 1.1), (.34, 1.22), (.26, 1.48), (.08, 1.68), (-.13, 1.75), (-.34, 1.68), (-.52, 1.48), (-.6, 1.22), (-.7, 1.1), (-1.0, 1.09), (-1.13, .94), (-1.11, .45), (-1.1, .12)]
CAMELS = [('#fbf3e2', '#e9dbbf', '#c0392b', '#f1c453', '#7b1f1a', .30), ('#1f7fd0', '#155a9a', '#f3c13a', '#c8391f', '#7a2a12', .62), ('#2f9e4f', '#1c6d35', '#f7ead0', '#7a3f9d', '#e08a1e', .0), ('#ffcb1f', '#e0a010', '#6b3fa0', '#59c2b0', '#f7ead0', .12), ('#f7861a', '#cf5f0c', '#1f5f8f', '#f7ead0', '#f1c453', .45),
    # 5 红、6 紫：第二版的参赛骆驼；7 白、8 黑：倒着走的两只；9：裁判
    ('#dc3a33', '#9c1f1e', '#f7ead0', '#1f5f8f', '#f1b52c', 0), ('#8a4bb4', '#5d2c80', '#ffcb1f', '#2f7f86', '#f7ead0', .5), ('#fbf3e2', '#e9dbbf', '#2b2326', '#e0452f', '#fbf3e2', 0), ('#40383c', '#1f1a1c', '#e0452f', '#f1b52c', '#fbf3e2', 0), ('#40383c', '#1f1a1c', '#fbf3e2', '#2b2326', '#2b2326', 0)]
KIND = [0, 1, 2, 3, 4, 2, 0, 3, 4, 1]  # 鞍毯用哪种花纹
TH = .36
def inter(o, b, op='INTERSECT'): m = o.modifiers.new('x', 'BOOLEAN'); m.operation = op; m.object = b; m.solver = 'EXACT'
def cloth(a, b, c, i):  # 鞍毯花纹各不相同
    i = KIND[i]
    m = N('cl' + str(i)); s = m.n('ShaderNodeSeparateXYZ'); m.l(m.co(), s.inputs[0]); M = lambda op, x, y=0: (lambda q: ([m.l(v, q.inputs[k]) if hasattr(v, 'links') else setattr(q.inputs[k], 'default_value', v) for k, v in enumerate((x, y))], q.outputs[0])[1])(m.n('ShaderNodeMath', operation=op))
    x, z = s.outputs[0], s.outputs[1]; tri = M('PINGPONG', M('ADD', x, 5), .13); f = {0: M('ADD', z, tri), 1: z, 2: M('ADD', z, M('MULTIPLY', tri, 1.6)), 3: M('SUBTRACT', z, tri), 4: z}[i]
    pat = m.ramp(M('PINGPONG', M('ADD', f, .03), [.2, .13, .24, .17, .22][i]), [(0, b), (.045, c), (.075, a)] if i != 1 else [(0, b), (.06, a), (.11, c), (.125, a)], 'CONSTANT'); m.col(m.mix(M('LESS_THAN', z, .82), pat, b)); w = m.n('ShaderNodeTexWave', i_Scale=16.0); m.l(m.co(), w.inputs['Vector']); m.bump(w.outputs[1], .25, .02); m.p.inputs['Roughness'].default_value = .9; return m.m
def flatcurve(pts, th, mat, y=0, auto=True, bev=.012):
    o = curve(pts, th, bev, mat, auto=auto); o.rotation_euler[0] = math.pi / 2; o.location[1] = y; return o
PAPERCAMEL = [(-1.0, 0), (-.72, 0), (-.62, .42), (-.36, .64), (.08, .64), (.34, .42), (.44, 0), (.72, 0), (.78, .5), (.98, .62), (1.2, .74), (1.32, 1.05), (1.86, .92), (1.94, 1.06), (1.62, 1.34), (1.46, 1.44), (1.42, 1.62), (1.3, 1.42), (1.1, 1.12), (.92, .98), (.7, 1.1), (.4, 1.12), (.12, 1.66), (-.13, 1.78), (-.36, 1.66), (-.64, 1.12), (-1.0, 1.1), (-1.16, .9)]
def papercamel(i):  # 五层卡纸：两边是腿和鞍毯，中间是身子
    c, d, a, b, e, lid = CAMELS[i]; C, D, B_, A_, E_ = flat(c), flat(d), flat(b), flat(a), flat(e); o = [flatcurve(PAPERCAMEL, .05, C, 0, False)]
    leg = lambda x: [(x - .17, 0), (x + .14, 0), (x + .2, .62), (x + .02, .84), (x - .22, .62)]
    for s in (-1, 1):
        y = s * .15; o += [flatcurve(leg(-.86), .035, D if s > 0 else C, y, False), flatcurve(leg(.58), .035, D if s > 0 else C, y, False)]
        for k, (m, g) in enumerate(((A_, 0), (B_, .09), (A_, .19), (E_, .28))): o.append(flatcurve([(-.52 + g * .9, .74 + g * .6), (-.4 + g * .7, .66 + g * .8), (-.27 + g * .5, .74 + g * .6), (-.13, .66 + g * .8), (.01 - g * .5, .74 + g * .6), (.14 - g * .7, .66 + g * .8), (.27 - g * .9, .74 + g * .6), (.22 - g * .5, 1.42 - g * .1), (.06 - g * .2, 1.72 - g * .7), (-.13, 1.82 - g * .8), (-.32 + g * .2, 1.72 - g * .7), (-.47 + g * .5, 1.42 - g * .1)], .014, m, s * (.12 + k * .035), False, .006))
        o.append(flatcurve([(1.3, 1.36), (1.16, 1.5), (1.24, 1.7), (1.42, 1.44)], .012, D, s * .09, False, .006)); w = flat('#fffaf0'); o.append(flatcurve([(1.36 + .1 * math.cos(t / 10 * TAU), 1.23 + .1 * math.sin(t / 10 * TAU)) for t in range(10)], .012, w, s * .075, False, .004)); o.append(flatcurve([(1.39 + .05 * math.cos(t / 8 * TAU), 1.22 + .05 * math.sin(t / 8 * TAU)) for t in range(8)], .01, flat('#1d1411'), s * .1, False, .004))
        if lid: o.append(flatcurve([(1.24, 1.26 - lid * .06), (1.48, 1.27 - lid * .13), (1.44, 1.37), (1.28, 1.37)], .01, D, s * .115, False, .004))
        o.append(flatcurve([(.98, .6), (1.08, .66), (1.02, 1.08), (.94, 1.0)], .012, A_, s * .085, False, .006)); o.append(flatcurve([(1.7, 1.03), (1.9, .985), (1.89, 1.0), (1.7, 1.055)], .008, D, s * .07, False, .003))
    o.append(flatcurve([(-1.08, .92), (-1.3, .62), (-1.36, .36), (-1.22, .42), (-1.2, .62), (-1.02, .8)], .02, D, 0, False)); return o
def inkcamel(i):  # 漫画骆驼：一整块软乎乎的身子，大头，各有各的脾气
    c, d, a, b, e, lid = CAMELS[i]; C, D = flat(c), flat(d); fat = (1, 1.14, .92, .9, 1.06)[i]; parts = []; P_ = lambda *k, **q: parts.append(ball(*k, C, **q))
    P_((-.55, 0, .86), .47, sc_=(1.08, .82 * fat, .86)); P_((.4, 0, .86), .44, sc_=(1.05, .8 * fat, .84)); P_((-.1, 0, .92), .44, sc_=(1.3, .78 * fat, .82)); P_((-.12, 0, 1.24), .42, sc_=(.92, .72, 1.16))
    neck = [(.72, .84), (.94, .8), (1.12, .92), (1.2, 1.12), (1.24, 1.32)]
    for (x, z), (X, Z) in zip(neck, neck[1:]):
        for k in range(4): P_((x + (X - x) * k / 4, 0, z + (Z - z) * k / 4), .235)
    P_((1.32, 0, 1.45), .3, sc_=(1.05, .95, .92)); P_((1.62, 0, 1.33), .27, sc_=(1.12, 1.0, .8))
    for x in (-.78, .56):
        for s in (-1, 1):
            for k in range(6): P_((x + .02 * k, s * .23, .12 + k * .12), .15 + .012 * k)
            P_((x + .06, s * .23, .08), .17, sc_=(1.15, 1, .55))
    for s in (-1, 1): P_((1.12, s * .27, 1.62), .11, sc_=(.8, .6, 1.7))
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in parts]; bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); q = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); r = q.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .035; r.use_smooth_shade = True; k = q.modifiers.new('k', 'SMOOTH'); k.iterations = 7; k.factor = .5; o = [q]
    import bmesh; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.materials.clear(); me.materials.append(cloth(a, b, e, i)); bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    for v in bm.verts: v.co += v.normal * .035
    for co_, no in (((-.52, 0, 0), (1, 0, 0)), ((.26, 0, 0), (-1, 0, 0)), ((0, 0, .7), (0, 0, 1))): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co_, plane_no=no, clear_inner=True)
    bm.to_mesh(me); bm.free(); bl = add(bpy.data.objects.new('bl', me)); so_ = bl.modifiers.new('s', 'SOLIDIFY'); so_.thickness = .04; o.append(bl)
    # 鞍毯花纹在模型坐标里是竖直方向，换成 z
    for n in me.materials[0].node_tree.nodes:
        if n.type == 'SEPXYZ': n.outputs[1].links and [me.materials[0].node_tree.links.new(n.outputs[2], l.to_socket) for l in list(n.outputs[1].links)]
    W_, K_ = flat('#fffdf5'), flat('#24120c')
    for s in (-1, 1):
        o.append(ball((1.42, s * .235, 1.66), .2, W_, (.95, .7, 1.08))); o.append(ball((1.49 + (.05 if i == 3 else 0), s * .345, 1.63 + (.07 if i == 3 and s < 0 else 0)), .08, K_, (.9, .6, 1.1)))
        if lid: L_ = ball((1.415, s * .238, 1.665), .222, C, (.96, .74, 1.07)); cut = L_.modifiers.new('m', 'BOOLEAN'); bx = box(1.44, s * .24, 1.665 + .19 - lid * .14, 1, .7, -1, None, 0); bx.rotation_euler[1] = .35 if i == 4 else -.08; bx.hide_render = True; cut.operation = 'DIFFERENCE'; cut.object = bx; cut.solver = 'EXACT'; o += [L_, bx]
        o.append(ball((1.84, s * .1, 1.4), .035, K_)); o.append(tube([(1.88, s * .06, 1.24), (1.72, s * .25, 1.2), (1.5, s * .27, 1.27 if i != 1 else 1.2)], .017, K_))
    if i == 3: o.append(ball((1.8, -.12, 1.1), .1, flat('#e0452f'), (.8, .6, 1.5)))
    if i == 4: o.append(tube([(1.9, -.07, 1.33), (1.99, -.1, 1.22), (1.95, .02, 1.17), (1.92, .07, 1.3)], .028, flat('#ffd84a')))
    if i == 2: o += [ball((1.8, s * .1, 1.2), .06, W_, (.7, 1.1, 1)) for s in (-1, 0, 1)]
    o.append(ball((1.2, 0, 1.76), .13, D, (1.2, .8, .8))); o += [tube([(-1.0, 0, 1.0), (-1.2, 0, .85), (-1.24, 0, .55)], .045, C), ball((-1.24, 0, .46), .1, D, (.8, .8, 1.4))]; return o
def camel(i, eye=True):
    if PAPER: return papercamel(i)
    if INK: return inkcamel(i)
    c, d, a, b, e, lid = CAMELS[i]; L = lacquer(c, d); o = []; body = curve(BODY, TH - .1, .1, L); body.rotation_euler[0] = math.pi / 2; o.append(body)
    bl = curve(BODY, TH - .1 + .028, .1, cloth(a, b, e, i)); bl.data.offset = -.075; bl.rotation_euler[0] = math.pi / 2; bl.data.use_fill_caps = True
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(bl.evaluated_get(dg)); q = add(bpy.data.objects.new('bl', me)); q.rotation_euler[0] = math.pi / 2; bpy.data.objects.remove(bl)
    import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for co_, no in (((-.5, 0, 0), (1, 0, 0)), ((.24, 0, 0), (-1, 0, 0)), ((0, .74, 0), (0, 1, 0))): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co_, plane_no=no, clear_inner=True)
    bm.to_mesh(me); bm.free(); sol = q.modifiers.new('s', 'SOLIDIFY'); sol.thickness = .03; sol.offset = -1; o.append(q)
    gold = flat('#d9a02b', .35, 0, .8); mad = i in (7, 8)
    if i == 9: o += [tube([(1.13, -.3, 1.0), (1.02, -.44, .82), (1.0, -.46, .74)], .02, flat('#c0392b', .7)), ball((1.0, -.47, .66), .12, gold, (1.25, .7, .85)), box(1.16, -.47, .64, .2, .12, .09, gold, .02)]
    for s in (-1, 1):
        y = s * TH
        for k in range(6): o.append(ball((-.45 + k * .127, y + s * .035, .7), .038, flat(b, .8), (1, .8, 1.5)))
        o.append(ball((1.45, y - s * .005, 1.17), .15 if mad else .115, flat('#fffaf0', .2, 1), (1, .45, 1))); o.append(ball((1.47, y + s * (.06 if mad else .044), 1.17 if mad else 1.155), .045 if mad else .06, flat('#1d1411', .15, 1), (1, .35, 1.1)))
        if lid: 
            k = ball((1.45, y - s * .002, 1.175), .13, L, (1, .52, 1)); cut = k.modifiers.new('m', 'BOOLEAN'); bx = box(1.45, y, 1.175 + .11 - lid * .24, .6, .6, -1, None, 0); bx.rotation_euler[1] = -.25 if i == 4 else .12; bx.hide_render = True; cut.operation = 'DIFFERENCE'; cut.object = bx; cut.solver = 'EXACT'; o += [k, bx]
        o.append(ball((1.8, y - s * .035, 1.04), .026, flat(d, .6), (1.3, .6, 1))); o.append(tube([(1.52, y - s * .012, 1.0), (1.66, y - s * .012, .965), (1.8, y - s * .05, .985)], .013, flat(d, .6)))
        ear = lathe([(.001, 0), (.07, .02), (.085, .1), (.05, .2), (.001, .27)], L, (1.26, s * .2, 1.36), 16, 1, .55); ear.rotation_euler = (s * -.35, -.35, 0); o.append(ear)
        o.append(tube([(1.14, y - s * .03, 1.17), (1.23, y + s * .012, 1.06), (1.38, y - s * .02, .9)], .026, flat(a, .7)))
    o.append(tube([(-1.1, 0, .82), (-1.27, 0, .7), (-1.3, 0, .48)], .045, L)); o.append(ball((-1.3, 0, .42), .075, flat(d, .8), (.9, .9, 1.5))); return o
YAW = dict(t=-14, r=-42, b=-166, l=146)
# ---------- 棋盘 ----------
def ring(w, h, r):  # 屏幕坐标里的圆角长方形，顺时针，从上边左端起
    a, b = w / 2 - r, h / 2 - r; seg = [('l', (-a, b + r), (a, b + r)), ('c', (a, b), 90), ('l', (a + r, b), (a + r, -b)), ('c', (a, -b), 0), ('l', (a, -b - r), (-a, -b - r)), ('c', (-a, -b), -90), ('l', (-a - r, -b), (-a - r, b)), ('c', (-a, b), 180)]; ln = [math.dist(s[1], s[2]) if s[0] == 'l' else math.pi / 2 * r for s in seg]; T = sum(ln)
    def at(t, off=0):
        t = t % 1 * T
        for s, L_ in zip(seg, ln):
            if t <= L_ or s is seg[-1]:
                k = t / L_
                if s[0] == 'l': (x, y), (X, Y) = s[1:]; dx, dy = (X - x) / L_, (Y - y) / L_; return x + (X - x) * k - dy * off, y + (Y - y) * k + dx * off, math.degrees(math.atan2(dy, dx))
                g = math.radians(s[2] - 90 * k); return s[1][0] + (r + off) * math.cos(g), s[1][1] + (r + off) * math.sin(g), s[2] - 90 * k - 90
            t -= L_
    return at
def g2(x, y, z=0): return (x, y / SI, z)   # 屏幕位置 → 地面
TW = 1.36  # 石板半宽
BOARD = dict(p=(10.2, 13.4, 4.2), w=(17.6, 11.6, 4.6), pl=(10.2, 17.0, 4.2), wl=(17.6, 11.6, 4.6)); CNT = dict(p=16, w=16, pl=20, wl=20)
def palm(x, y, h=3.2, s=1, seed=0):
    R = random.Random(seed); o = []; tr = wood('#a9764a', '#6d4526', (3, 3, 9)); lean = R.uniform(-.5, .5); n = 11; P0 = lambda k: (lean * k * k, .15 * k, h * k)
    for i in range(n): c = lathe([(.17 - .006 * i, 0), (.2 - .006 * i, h / n * .8), (.13, h / n * 1.05)], tr, P0(i / n), 14); o.append(c)
    top = P0(1); lf = [flat('#3f8f3a', .55), flat('#5aa83f', .5), flat('#2f7535', .6)]
    for i in range(13):
        an = TAU * i / 13 + R.uniform(-.2, .2); L_ = R.uniform(1.35, 1.75); dr = R.uniform(.5, 1.15); m = 9; v = []; f = []
        for k in range(m + 1):
            u = k / m; q = Vector((math.cos(an) * L_ * u, math.sin(an) * L_ * u, .55 * math.sin(u * 2.2) - dr * u * u)); wd = .3 * math.sin(math.pi * min(1, u * .93 + .07)) ** .7; sd = Vector((-math.sin(an), math.cos(an), 0)) * wd; dn = Vector((0, 0, -wd * .55)); v += [q + sd + dn, q, q - sd + dn]
            if k: b = k * 3; f += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
        # 叶子剪成羽状
        g = mesh('lf', [Vector(p) + Vector(top) for p in v], f, lf[i % 3]); sb = g.modifiers.new('s', 'SOLIDIFY'); sb.thickness = .03; o.append(g)
    for i in range(3): o.append(ball((top[0] + .16 * math.cos(i * 2.1), top[1] + .16 * math.sin(i * 2.1), top[2] - .1), .12, flat('#7a4a22', .5)))
    return group(o, g2(x, y), 0, s)
def sandmat():
    if INK or PAPER:
        m = N('sand'); v = m.co(); n = m.noise(v, .13 if PAPER else .2, 1.2 if PAPER else 3, .4)
        if PAPER: m.col(m.ramp(n, [(0, '#e8946a'), (.4, '#eda074'), (.47, '#f1ab7d'), (.545, '#f4b88a'), (.62, '#f7c497')], 'CONSTANT'))
        else: w = m.n('ShaderNodeTexWave', i_Scale=.35, i_Distortion=7.0, i_Detail=1.0); m.l(m.co((.3, 1.5, 1)), w.inputs['Vector']); m.col(m.mix(m.ramp(w.outputs[1], [(0, '#000000'), (.93, '#000000'), (.95, '#8a8a8a')]), m.ramp(n, [(.42, '#ecb965'), (.47, '#f1c474')]), '#d79f4c'))
        return m.m
    m = N('sand'); v = m.co((1, 1, 1)); big = m.noise(v, .16, 4, .5); m.col(m.mix(.35, m.ramp(big, [(.32, '#dfae69'), (.52, '#ebc27d'), (.7, '#f4d69a')]), m.ramp(m.noise(v, 5, 8, .7), [(.35, '#d3a05e'), (.6, '#f5d79a')]))); w = m.n('ShaderNodeTexWave', i_Scale=.55, i_Distortion=5.0, i_Detail=3.0); m.l(m.co((.5, 1.3, 1)), w.inputs['Vector']); m.bump(w.outputs[1], .16, .12); m.p.inputs['Roughness'].default_value = .95; return m.m
def board(k):
    C_ = CNT[k]; w, h, r = BOARD[k]; at = ring(w, h, r); R = random.Random(4); bpy.ops.mesh.primitive_plane_add(size=160); bpy.context.object.data.materials.append(sandmat())
    st = stone('#f4e2bd', '#e6cb98', '#c9a56c'); cb = stone('#c99a68', '#b07f50', '#8a5c36', 2.5); dark = flat('#3b2414', .6); yel = flat('#ffd35a', .5); out = {}
    def band(t0, t1, a, b, z0, z1, mat, bev, n=8):
        v = []; f = []
        for i in range(n + 1):
            t = t0 + (t1 - t0) * i / n; p, q = at(t, a), at(t, b); v += [g2(*p[:2], z0), g2(*q[:2], z0), g2(*q[:2], z1), g2(*p[:2], z1)]
            if i: c = i * 4; f += [(c - 4 + j, c - 4 + (j + 1) % 4, c + (j + 1) % 4, c + j) for j in range(4)]
        f += [(0, 3, 2, 1), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]; o = mesh('bd', v, f, mat, bev); import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
    band(0, .99999, -TW - .12, TW + .12, 0, .03, flat('#b9864b', .95), 0, 160)
    for i in range(C_):
        t0, t1 = i / C_, (i + 1) / C_; e = .0016; band(t0 + e, t1 - e, -TW, TW, 0, .15 + R.uniform(-.015, .02), st, .06, 14); x, y, a = at((t0 + t1) / 2); out[i + 1] = [round(x, 3), round(y, 3), round(a, 1)]
        nx, ny, _ = at((t0 + t1) / 2, -TW - .3); box(nx, ny / SI, 0, .84, .84, .34, dark, .06); text(str(i + 1), .74, yel, (nx, ny / SI, .345), 0, .01, 1.15)
    N_ = 80
    for i in range(N_): t = i / N_; band(t + .0012, t + 1 / N_ - .0012, -TW - .5, -TW - .12, 0, .24 + R.uniform(-.03, .03), cb, .06, 3)
    wd = wood('#9a6a3c', '#5f3c1e'); M = 44; tops = []
    for i in range(M):
        x, y, a = at(i / M, TW + .36); c = lathe([(.075, 0), (.07, .5), (.05, .58)], wd, g2(x, y), 10); tops.append(g2(x, y))
    for z in (.22, .42):
        for i in range(M): p, q = tops[i], tops[(i + 1) % M]; tube([(p[0], p[1], z + R.uniform(-.03, .03)), (q[0], q[1], z + R.uniform(-.03, .03))], .035, wd)
    n = 10  # 起终点：黑白石条
    for i in range(n):
        for j in range(2): o0 = -TW + 2 * TW * i / n; band((j - 1) * .0062, j * .0062, o0, o0 + 2 * TW / n, .14, .185, flat('#2b1d18' if (i + j) % 2 else '#fff4de', .6), 0, 1)
    for off in (TW + .36,):
        x, y, a = at(0, off); gx, gy, _ = g2(x, y); lathe([(.09, 0), (.075, 2.3), (.02, 2.4)], wd, (gx, gy, 0), 12); ball((gx, gy, 2.45), .12, flat('#e0a92e', .3, 0, .9)); fv = []; ff = []; nx_, ny_ = 14, 7
        for a_ in range(nx_ + 1):
            for b_ in range(ny_ + 1): u = a_ / nx_; fv.append((gx - .08 - u * 1.45, gy - .14 * math.sin(u * 7) * u, 2.3 - b_ / ny_ * .85 - .12 * u + .05 * math.sin(u * 7)))
        for a_ in range(nx_):
            for b_ in range(ny_): q = a_ * (ny_ + 1) + b_; ff.append((q, q + 1, q + ny_ + 2, q + ny_ + 1))
        fl = mesh('flag', fv, ff, flat('#fff4de', .8)); fl.data.materials.append(flat('#2b1d18', .8))
        for q in fl.data.polygons: a_, b_ = divmod(q.index, ny_); q.material_index = (a_ // 2 + b_ // 2) % 2 if b_ < 6 else (a_ // 2 + 1) % 2
    # 石台：骰子的毯子、押注的木盘
    if k[0] == 'p': dice = [(-2.44 + i * 1.22, -1.55) for i in range(5)]; bets = [(-1.55, -3.55), (1.55, -3.55)]; pyr = (0, 1.0)
    else: dice = [(1.0 + i * 1.18, 1.55) for i in range(5)]; bets = [(1.95, -.95), (4.75, -.95)]; pyr = (-3.1, -.9)
    cl = [flat('#a5352a', .9), flat('#f0d9a8', .9)]
    a_, b_ = dice[0][0] - .82, dice[-1][0] + .82; X, Y, _ = g2((a_ + b_) / 2, dice[0][1]); L_ = b_ - a_; box(X, Y, 0, L_, 1.7, .05, cl[0], .02); box(X, Y, .012, L_ - .2, 1.44, .05, cl[1], .02); box(X, Y, .024, L_ - .34, 1.26, .05, cl[0], .02)
    for e_ in (a_, b_):
        for q in range(9): X, Y, _ = g2(e_ + (-.1 if e_ == a_ else .1), dice[0][1]); box(X, Y - .72 + q * .18, 0, .22, .06, .035, cl[1], .01)
    tray = wood('#8a5a32', '#5a361a')
    for x, y in bets:
        X, Y, _ = g2(x, y); box(X, Y, 0, 2.4, 2.5, .1, tray, .05)
        for dx, dy, a, b in ((0, 1.2, 2.5, .14), (0, -1.2, 2.5, .14), (1.2, 0, .14, 2.5), (-1.2, 0, .14, 2.5)): box(X + dx, Y + dy, 0, a, b, .26, tray, .04)
    J = dict(cells=out, dice=dice, bets=bets, pyr=pyr, size=(w + 2 * TW, h + 2 * TW)); json.dump(J, open(os.path.join(OUT, 'board-' + k + '.json'), 'w'))
    rk = stone('#d8b184', '#b98c5c', '#8c6238', 1.6)
    def rock(x, y, s): o = ball(g2(x, y), s, rk, (R.uniform(.9, 1.4), R.uniform(.8, 1.2), R.uniform(.55, .85))); o.rotation_euler[2] = R.random() * 6; d = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('v', 'VORONOI'); tx.noise_scale = .5; d.texture = tx; d.strength = .22 * s
    a, b = w / 2 + TW, h / 2 + TW
    def tuft(x, y):
        X, Y, _ = g2(x, y)
        for i in range(9): an = R.random() * TAU; q = R.uniform(.18, .4); tube([(X, Y, 0), (X + math.cos(an) * q * .4, Y + math.sin(an) * q * .4, q * .8), (X + math.cos(an) * q, Y + math.sin(an) * q, q * .9)], .025, flat('#7f9a3f', .7))
    for sx, sy, h_, s_ in ((-1, 1, 3.4, 1), (1, 1, 2.7, .95), (1, -1, 2.6, .85)): palm(sx * (a - .15), sy * (b - .1) - (.35 if sy > 0 else .3), h_, s_, int(h_ * 10)); tuft(sx * (a - .5), sy * (b - .1) - .5); rock(sx * (a - .75), sy * (b - .05) - (.2 if sy > 0 else .3), .3)
    rock(-a + .3, -b + .25, .42); rock(-a + .75, -b - .05, .24); tuft(-a + .1, -b + .75)
    for _ in range(70):
        x, y = R.uniform(-22, 32), R.uniform(-32, 14)
        if abs(x) > a + .6 or y > b + .8 or (y < -b - .7 and R.random() < .35): rock(x, y, R.uniform(.05, .13))
    return J
# ---------- 其他零件 ----------
def bricks():
    m = N('brick'); v = m.co(); m.col(m.mix(.5, m.ramp(m.noise(v, 1.1, 6, .6), [(.3, '#c98a4b'), (.5, '#e0a862'), (.72, '#f0c684')]), m.ramp(m.n('ShaderNodeObjectInfo').outputs['Random'], [(0, '#cf9350'), (1, '#efc27c')]))); m.bump(m.noise(v, 6, 8, .65), .4, .05); m.p.inputs['Roughness'].default_value = .85; return m.m
def pyramid():
    if PAPER:
        o = [box(0, 0, 0, 4.7, 4.7, .1, flat('#c99a68'), .01)]; z = .1; cs = ('#e0703f', '#f7c497', '#e0703f', '#f7c497', '#e0703f', '#f7c497')
        for k in range(6): w = 3.9 - k * .56; t = w / 2; u = t - .22; h = .5; o.append(mesh('ti', [(-t, -t, z), (t, -t, z), (t, t, z), (-t, t, z), (-u, -u, z + h), (u, -u, z + h), (u, u, z + h), (-u, u, z + h)], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], flat(cs[k]), 0, 3, False)); z += h
        return o + [box(0, 0, z - .01, .5, .5, .02, flat('#173f45'), 0)], z, .72
    R = random.Random(2); m = bricks(); o = []; n = 9; B = 3.9; H = .33; o.append(box(0, 0, 0, B + .9, B + .9, .16, stone('#c99a68', '#b07f50', '#8a5c36', 2), .05))
    for k in range(n):
        w = B * (1 - k / (n + 1.6)); z = .16 + k * H; cnt = max(2, round(w / .72)); L_ = w / cnt; dp = .42
        for s in range(4):
            for i in range(cnt):
                p = -w / 2 + (i + .5) * L_ - (0 if (k + s) % 2 else 0); q = -w / 2 + dp / 2; x, y = [(p, q), (-q, p), (-p, -q), (q, -p)][s]; o.append(box(x, y, z, L_ - .025, dp, H - .015, m, .035, s * math.pi / 2)); o[-1].location.z += R.uniform(-.008, .008)
        o.append(box(0, 0, z, w - .5, w - .5, H, flat('#5b3a1f', .9), 0))
    return o, .16 + n * H, B * (1 - n / (n + 1.6))
def cap(z, w):
    g = flat('#f0b429', .28, 0, .85); t = w * .5 + .02; o = [box(0, 0, z, w + .1, w + .1, .1, g, .03), mesh('cap', [(-t, -t, z + .1), (t, -t, z + .1), (t, t, z + .1), (-t, t, z + .1), (0, 0, z + .1 + t * 1.7)], [(3, 2, 1, 0), (0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], g, .04, 3, False)]; return o
def die(i, k, extra=False):  # extra：支援骰，圆一圈、银点；i 为 'w' 'b' 是灰骰的白字、黑字面
    grey = isinstance(i, str); c, d = ('#a39c96', '#7d766f') if grey else CAMELS[i][:2]; o = [box(0, 0, 0, .95, .95, .95, lacquer(c, d), .3 if extra else .13)]; pip = flat('#fffaf0', .4) if i == 'w' else flat('#241a16', .5) if i == 'b' else flat('#8f949e', .3, 0, .8) if extra else flat('#2a1a12' if i in (0, 3) else '#fff6e0', .5); P_ = {0: [], 1: [(0, 0)], 2: [(-.2, .2), (.2, -.2)], 3: [(-.24, .24), (0, 0), (.24, -.24)]}
    for x, y in P_[k]: o.append(ball((x, y, .945), .1, pip, (1, 1, .16)))
    for x, y in P_[{0: 0, 1: 2, 2: 3, 3: 1}[k]]: o.append(ball((x, -.47, .475 + y), .1, pip, (1, .16, 1)))
    for x, y in P_[{0: 0, 1: 3, 2: 1, 3: 2}[k]]: o.append(ball((.47, x, .475 + y), .1, pip, (.16, 1, 1)))
    return o
def pawn(p):  # 看台上的八个人：木头小人，靠帽子和身上的布认
    coat, trim, skin = [('#b23a2e', '#f1c453', '#e8b184'), ('#2f6f73', '#f3e2bd', '#c98a5b'), ('#6b3f7d', '#f1c453', '#f0c49a'), ('#8a5a2b', '#f3e2bd', '#a5683e'), ('#d08a1f', '#7b1f1a', '#e8b184'), ('#3e6b3a', '#f1c453', '#7a4a2c'), ('#c45b7a', '#fff1d6', '#f0c49a'), ('#2d4a7c', '#e9e2d0', '#c98a5b'), ('#59a3a0', '#7b1f1a', '#a5683e'), ('#3a3440', '#f1c453', '#e8b184')][p]; C, T, K = flat(coat, .5, .3), flat(trim, .55, .2), flat(skin, .5, .3); g = flat('#e0a92e', .3, 0, .9); hair = flat('#2b1a12', .7)
    o = [lathe([(.001, 0), (.5, 0), (.52, .06), (.44, .35), (.3, .85), (.22, 1.02), (.001, 1.05)], C), lathe([(.525, .02), (.545, .06), (.52, .16), (.49, .16)], T), lathe([(.2, .9), (.33, .92), (.31, 1.04), (.18, 1.08)], T), ball((0, 0, 1.36), .4, K)]
    for s in (-1, 1): o.append(ball((s * .15, -.365, 1.4), .05, hair, (1, .5, 1.25)))
    o.append(ball((0, -.41, 1.29), .06, K)); z = 1.36
    if p == 0: o += [lathe([(.3, z + .22), (.25, z + .66), (.001, z + .67)], flat('#8e1f1c', .7)), tube([(0, 0, z + .67), (.2, -.12, z + .66), (.3, -.18, z + .4)], .03, g), tube([(-.16, -.4, 1.24), (0, -.43, 1.26), (.16, -.4, 1.24)], .045, hair)]
    if p == 1: o += [lathe([(.72, z + .12), (.7, z + .17), (.32, z + .22), (.3, z + .5), (.2, z + .6), (.001, z + .6)], wood('#ecca82', '#cfa04f', (6, 6, 9))), lathe([(.33, z + .22), (.33, z + .33), (.3, z + .33)], flat('#b23a2e', .8))]
    if p == 2: o += [lathe([(.42, z + .1), (.5, z + .22), (.47, z + .42), (.3, z + .6), (.001, z + .66)], flat('#f3e2bd', .85)), ball((0, -.46, z + .3), .085, flat('#c0392b', .1, 1)), lathe([(.02, z + .62), (.05, z + .7), (.09, z + .95), (.001, z + 1.1)], flat('#59c2b0', .7), (0, -.2, 0), 12)]
    if p == 3: o += [lathe([(.6, z + .14), (.62, z + .18), (.42, z + .22), (.4, z + .42), (.22, z + .6), (.001, z + .63)], flat('#d9c08a', .8)), lathe([(.43, z + .2), (.42, z + .31), (.4, z + .31)], flat('#6d4526', .7))]; [o.append(ball((s * .16, -.3, 1.4), .13, flat('#2b1a12', .1, 1), (1, .5, 1))) for s in (-1, 1)]
    if p == 4: o += [ball((0, .06, z + .06), .45, hair, (1, .95, 1)), ball((0, .1, z + .56), .2, hair), lathe([(.42, z + .2), (.44, z + .25), (.4, z + .3)], g)]; o[3].location.y = -.1; [setattr(q.location, 'y', q.location.y - .1) for q in o[4:7]]
    if p == 5: o += [lathe([(.3, z + .24), (.31, z + .5), (.27, z + .56), (.001, z + .57)], T), tube([(-.24, -.3, 1.18), (0, -.42, 1.1), (.24, -.3, 1.18)], .1, flat('#e9e2d0', .9))]
    if p == 6: o += [ball((0, .07, z + .02), .46, flat('#7a3415', .6), (1.05, .95, 1.05)), lathe([(.4, z + .14), (.42, z + .32), (.3, z + .5), (.001, z + .56)], flat('#fff1d6', .85), (.1, .05, 0))]; o[3].location.y = -.12; [setattr(q.location, 'y', q.location.y - .12) for q in o[4:7]]
    if p == 8: o += [lathe([(.44, z + .02), (.47, z + .14), (.42, z + .34), (.22, z + .5), (.001, z + .52)], flat('#7b1f1a', .8), (0, .05, 0)), tube([(-.42, -.1, z + .16), (0, -.42, z + .26), (.42, -.1, z + .16)], .035, g)] + [ball((s * .41, -.12, z - .12), .07, g) for s in (-1, 1)]
    if p == 9: o += [lathe([(.56, z + .24), (.56, z + .29), (.33, z + .3), (.31, z + .84), (.001, z + .85)], flat('#2b2326', .5)), lathe([(.335, z + .31), (.33, z + .42), (.3, z + .42)], flat('#c0392b', .7)), tube([(.15 + .11 * math.cos(t / 12 * TAU), -.42, 1.4 + .11 * math.sin(t / 12 * TAU)) for t in range(13)], .018, g), tube([(-.18, -.4, 1.24), (0, -.44, 1.22), (.18, -.4, 1.24)], .04, hair)]
    if p == 7: o += [lathe([(.47, z - .32), (.5, z - .1), (.46, z + .24), (.26, z + .46), (.001, z + .5)], flat('#e9e2d0', .9), (0, .09, 0)), lathe([(.45, z + .16), (.47, z + .22), (.44, z + .28)], flat('#b23a2e', .8), (0, .03, 0))]; o[3].location.y = -.12; [setattr(q.location, 'y', q.location.y - .12) for q in o[4:7]]
    return o
def tile(good):
    c = ('#e7bf74', '#2f7f86') if good else ('#c98f6a', '#8c3b52'); card = flat('#d8c3a0', .9); o = [box(0, 0, 0, 2.25, 2.6, .1, card, .04), box(0, 0, .09, 2.2, 2.55, .03, flat(c[1], .6), .02), box(0, 0, .105, 1.98, 2.3, .03, flat(c[0], .85), .02)]
    if good:
        o += [lathe([(.66, .1), (.74, .2), (.66, .21), (.6, .17)], flat('#b98c5c', .9), (-.1, -.35, 0), 40, 1.1, 1.1), lathe([(.001, .19), (.6, .19), (.6, .1)][::-1], flat('#2f9fc4', .06, 1), (-.1, -.35, 0), 40, 1.1, 1.1)]; g = palm(0, 0, 1.75, .62, 5); g.location = (.45, .55, .1); o.append(g)
    else:
        lil = flat('#f6dcd2', .7); pk = flat('#d98a94', .7)
        for i in range(3): o.append(tube([(-.75 + j * .14, -.55 - i * .2 + .07 * math.sin(j * 1.25 + i), .13) for j in range(12)], .04, (lil, pk, lil)[i]))
        g = palm(0, 0, 1.75, .62, 5); g.location = (.35, .5, .1); o.append(g); gh = N('ghost'); gh.p.inputs['Base Color'].default_value = hx('#fbe9ee'); gh.p.inputs['Alpha'].default_value = .62; gh.p.inputs['Roughness'].default_value = .6; gh.p.inputs['Emission Color'].default_value = hx('#f3c3cf'); gh.p.inputs['Emission Strength'].default_value = .25
        for q in g.children_recursive: q.data.materials.clear(); q.data.materials.append(gh.m)
    return o
def hop(name): return any(name.startswith(w) for w in WANT)
for k, (w, h, ox, oy) in dict(p=(21, 41, 0, -5.5), w=(46, 24, 11, 0), pl=(21, 41, 0, -5.5), wl=(46, 24, 11, 0)).items():
    if any(x in ('bg', 'bg-' + k) for x in WANT): clear(); board(k); shoot('bg-' + k, w, h, 52 if SPP > 40 else 26, ox, oy, False)
for i in range(len(CAMELS)):
    for y, a in YAW.items():
        if hop(f'c{i}{y}'): clear(); group(camel(i), (0, 0, 0), math.radians(a)); shoot(f'c{i}{y}', 4.4, 2.8, 72, 0, .7)
for y, a in YAW.items():
    if hop('sh' + y):
        clear(); catcher(); g = camel(0); group(g, (0, 0, 0), math.radians(a)); [setattr(o, 'visible_camera', False) for o in g]; shoot('sh' + y, 5, 3, 48, .3, .3)
if hop('pyr'):
    clear(); catcher(); o, z, w = pyramid(); group(o, rz=math.radians(33)); shoot('pyr', 8, 6, 60, .3, .9)
    clear(); group(cap(z, w), rz=math.radians(33)); shoot('pyrcap', 2, 2, 60, 0, z * CO + .4)
    json.dump(dict(z=z, w=w), open(OUT + '/pyr.json', 'w'))
for i in (0, 1, 2, 3, 4, 5, 6):
    for k in range(4):
        if hop(f'd{i}{k}'): clear(); group(die(i, k), rz=math.radians(24)); shoot(f'd{i}{k}', 1.6, 1.6, 80, 0, .38)
for i in 'wb':
    for k in range(4):
        if hop(f'g{i}{k}'): clear(); group(die(i, k), rz=math.radians(24)); shoot(f'g{i}{k}', 1.6, 1.6, 80, 0, .38)
for i in range(5):
    for k in range(3):
        if hop(f'e{i}{k}'): clear(); group(die(i, k, True), rz=math.radians(24)); shoot(f'e{i}{k}', 1.6, 1.6, 80, 0, .38)
def crowd(good):  # 第二版的观众牌：喝彩的举旗撒花，嘘声的扔番茄
    c = ('#f1c453', '#2f7f86') if good else ('#d9a08c', '#8c3b52'); o = [box(0, 0, 0, 2.25, 2.6, .1, flat('#d8c3a0', .9), .04), box(0, 0, .09, 2.2, 2.55, .03, flat(c[1], .6), .02), box(0, 0, .105, 1.98, 2.3, .03, flat(c[0], .85), .02)]
    for q, (p, x, y) in enumerate(zip((4, 1, 6) if good else (3, 5, 7), (-.1, .62, .3), (.55, .4, -.4))):
        o.append(group(pawn(p), (x, y, .13), math.radians((-12, 14, 4)[q]), .62)); A_ = flat(('#f0c49a', '#c98a5b', '#e8b184')[q], .5)
        for s in (-1, 1): o.append(tube([(x + s * .2, y - .05, .62), (x + s * .36, y - .1, .78), (x + s * .34, y - .1, 1.12 if good else .95)], .055, A_))
    if good:
        for x, y, k in ((.96, .3, '#c0392b'), (-.44, .45, '#1f7fd0')): o += [tube([(x, y, .9), (x, y, 1.75)], .025, flat('#6d4526', .7)), mesh('f', [(x, y, 1.72), (x + .42, y, 1.58), (x, y, 1.4), (x, y + .02, 1.72), (x + .42, y + .02, 1.58), (x, y + .02, 1.4)], [(0, 1, 2), (5, 4, 3)], flat(k, .8), 0, 3, False)]
        R_ = random.Random(3)
        for _ in range(26): b_ = box(R_.uniform(-.9, .95), R_.uniform(-1.1, 1), R_.choice((.14, .14, .9, 1.5)), .09, .06, .02, flat(R_.choice(['#c0392b', '#1f7fd0', '#2f9e4f', '#fffaf0']), .6), 0, R_.random() * 6); o.append(b_)
    else:
        for x, y, r_ in ((-.55, -.75, .17), (-.05, -.95, .12), (.8, -.8, .14)): o += [ball((x, y, .15), r_ * 1.7, flat('#a32018', .3, .6), (1.2, .9, .12)), ball((x + .04, y, .2), r_, flat('#d8341f', .25, .8)), ball((x + .04, y, .2 + r_ * .9), r_ * .35, flat('#3f8f3a', .6), (1.3, 1.3, .3))]
        o += [ball((.28, .55, 1.38), .13, flat('#d8341f', .25, .8)), ball((.96, .3, 1.12), .13, flat('#d8341f', .25, .8))]
    return o
def camera():  # 老式木头相机，三脚架
    wd = wood('#a4703c', '#6d4526'); bl_ = flat('#3a2a2c', .7); g = flat('#e0a92e', .3, 0, .9); o = [box(0, 0, 1.0, .95, .7, .75, wd, .05), box(0, -.42, 1.08, .6, .3, .58, bl_, .03), box(0, -.62, 1.03, .72, .1, .68, wd, .03)]
    for x, y in ((-.42, -.3), (.42, -.3), (0, .48)): o.append(tube([(x * .5, y * .4, 1.02), (x * 1.35, y * 1.35, 0)], .05, wd))
    for r_, y, m in ((.24, -.68, g), (.19, -.74, bl_)): q = lathe([(.001, 0), (r_, 0), (r_, .12), (.001, .12)], m); q.rotation_euler[0] = math.pi / 2; q.location = (0, y, 1.38); o.append(q)
    q = lathe([(.001, 0), (.14, 0), (.1, .05), (.001, .06)], flat('#7fd0d8', .05, 1)); q.rotation_euler[0] = math.pi / 2; q.location = (0, -.86, 1.38); o += [q, box(0, .1, 1.75, 1.02, .72, .1, flat('#8e1f1c', .8), .03)]; return o
def fox():  # 耳廓狐：大耳朵，趴着坏笑
    c, d, w_, k_ = flat('#d8472c', .4, .4), flat('#8f2418', .5), flat('#fff1d6', .6), flat('#1d1411', .2, 1); o = [ball((-.15, 0, .42), .42, c, (1.35, .85, .9)), ball((.55, 0, .78), .36, c, (1.05, 1, .92)), ball((.86, 0, .68), .17, w_, (1.3, .9, .8)), ball((1.06, 0, .74), .06, k_)]
    for s in (-1, 1):
        e = lathe([(.001, 0), (.16, .05), (.19, .25), (.1, .55), (.001, .72)], c, (.45, s * .22, .98), 20, .5, 1); e.rotation_euler = (s * -.32, -.1, 0); f_ = lathe([(.001, 0), (.1, .05), (.12, .22), (.06, .42), (.001, .52)], w_, (.52, s * .24, 1.03), 20, .4, 1); f_.rotation_euler = (s * -.32, -.1, 0)
        o += [e, f_, ball((.82, s * .17, .86), .065, w_, (.6, 1, 1.1)), ball((.865, s * .175, .86), .04, k_, (.6, 1, 1.1)), ball((.3, s * .26, .1), .13, d, (1.5, 1, .8)), ball((-.5, s * .3, .12), .14, d, (1.5, 1, .8))]
    o += [tube([(-.6, 0, .4), (-1.0, .12, .5), (-1.15, .1, .85)], .15, c), ball((-1.17, .1, 1.0), .19, w_, (1, 1, 1.35))]; return o
def slab(kind):  # 纸牌版的跑道：一格石板、沙暴后的一格、起点、终点
    st = stone('#f4e2bd', '#e6cb98', '#c9a56c'); o = [box(0, 0, 0, 2.9, 3.4, .08, flat('#b9864b', .95), .03)]
    if kind == 'storm':
        o.append(box(0, 0, .02, 2.7, 3.2, .1, flat('#e0a862', .95), .05))
        for j in range(5): o.append(tube([(-1.2 + q * .2, -1.25 + j * .6 + .13 * math.sin(q * .9 + j * 1.3), .13) for q in range(13)], .07, flat(('#f4d69a', '#c98a4b')[j % 2], .95))); [o.append(ball((e_, -1.25 + j * .6 + .13 * math.sin(q_ * .9 + j * 1.3), .13), .07, flat(('#f4d69a', '#c98a4b')[j % 2], .95))) for e_, q_ in ((-1.2, 0), (1.2, 12))]
        return o
    o.append(box(0, 0, .02, 2.7, 3.2, .16, st, .07))
    if kind == 'finish':
        for a_ in range(3):
            for b_ in range(8): o.append(box(-.4 + a_ * .4, -1.4 + b_ * .4, .15, .4, .4, .06, flat('#2b1d18' if (a_ + b_) % 2 else '#fff4de', .6), 0))
    if kind == 'start': o += [box(.9, 0, .15, .16, 3.0, .07, flat('#a5352a', .8), .02), box(.62, 0, .15, .08, 3.0, .07, flat('#a5352a', .8), .02)]
    return o
for n, f in (('cam', camera), ('fox', fox)):
    if hop(n): clear(); catcher(); group(f(), rz=math.radians(-28)); shoot(n, 3.6, 3.0, 72, .2, .65)
if hop('palm'): clear(); catcher(); group([palm(0, 0, 2.1, .8, 5)]); shoot('palm', 3.6, 3.6, 72, .3, 1.1)
for n in ('slab', 'storm', 'start', 'finish'):
    if hop(n): clear(); group(slab(n)); shoot(n, 3.0, 2.4, 72, 0, .06)
if hop('swirl'):  # 旋风：正上方拍，页面里压扁后慢慢转
    clear(); o = []
    for q, (c_, r_) in enumerate((('#c9803a', 0), ('#f7dfae', .5))):
        o += [mesh('sw', [((1.2 - t * .0095 + w_ * (.5 - abs(t / 120 - .5)) ) * math.cos(t * .14 + r_ * TAU), (1.2 - t * .0095 + w_ * (.5 - abs(t / 120 - .5))) * math.sin(t * .14 + r_ * TAU), .1) for t in range(121) for w_ in (-.17, .17)], [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(120)], flat(c_, 1))]
    cam.rotation_euler = (0, 0, 0); cam.location = (0, 0, 100); sc.render.resolution_x = sc.render.resolution_y = 256; cd.ortho_scale = 2.8; sc.render.film_transparent = True; sc.render.filepath = OUT + '/swirl.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK swirl', flush=True)
for n, q in (('cg', True), ('cb', False)):
    if hop(n): clear(); catcher(); group(crowd(q), rz=math.radians(6)); shoot(n, 5, 3.2, 72, .7, .45)
for p in range(10):
    if hop(f'p{p}'): clear(); group(pawn(p)); shoot(f'p{p}', 2.1, 2.9, 64, 0, 1.0)
for n, q in (('tg', True), ('tb', False)):
    if hop(n): clear(); catcher(); group(tile(q), rz=math.radians(6)); shoot(n, 5, 3.2, 72, .7, .45)
for i in range(9):
    if hop(f'k{i}'):  # 票面：同一只骆驼在沙丘上跑
        clear(); g = group(camel(i), (0, 0, .28), math.radians(-24)); g.rotation_euler[1] = -.16; sm = sandmat(); R = random.Random(i)
        for x, y, z, r in ((0, 0, -4.05, 4), (-4, 6, -4.6, 4.6), (4, 9, -6.4, 6)): ball((x, y, z), r, sm, (1.8, 1, 1))
        py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.3)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-1.35, 12, -1.35); py.rotation_euler[2] = .5; py.scale = (1.25,) * 3
        sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.5, '#ffe9bb'), (.72, '#a9d8d0'), (1, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); mesh('sky', [(-9, 0, -.4), (9, 0, -.4), (9, 0, 1.4), (-9, 0, 1.4)], [(0, 1, 2, 3)], sk.m).matrix_world = __import__('mathutils').Matrix.Translation((0, 16, -4.5)) @ __import__('mathutils').Matrix.Diagonal((1, 1, 4.6, 1))
        a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((.18, 0, 1.12)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 360; sc.render.resolution_y = 300; cd.ortho_scale = 3.7; sc.render.film_transparent = False; stylize(4); sc.render.filepath = OUT + f'/k{i}.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK k', i, flush=True)
if hop('sand'): clear(); bpy.ops.mesh.primitive_plane_add(size=160); bpy.context.object.data.materials.append(sandmat()); shoot('sand', 22, 22, 40, 60, 40, False)
for i in range(7):
    if hop(f'w{i}'):  # 终局：冠军脖子上挂花环，站在台上
        clear(); g = group(camel(i), (0, 0, .5), math.radians(-24)); sm = sandmat(); R = random.Random(i); lathe([(1.95, 0), (1.95, .42), (1.88, .5), (.001, .5)], stone('#f4e2bd', '#e6cb98', '#c9a56c'), n=80); lathe([(2.4, 0), (2.4, .2), (2.34, .26), (.001, .26)], stone('#c99a68', '#b07f50', '#8a5c36', 2.5), n=80)
        lv = [flat('#3f8f3a', .55), flat('#5aa83f', .5)]; fl = [flat('#e0452f', .5), flat('#f7ead0', .5), flat('#f1b52c', .5)]
        for k in range(26):
            an = TAU * k / 26; q = ball((1.02 + .17 * math.sin(an) + .1 * math.cos(an), .47 * math.cos(an), .82 + .36 * math.sin(an)), .1, fl[k // 2 % 3] if k % 2 else lv[k // 2 % 2], (1, 1, 1)); q.parent = g
        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -6, 0)); bpy.context.object.data.materials.append(sm)
        for x, y, r in ((-5, 13.5, 3), (4.5, 14, 4), (0, 15, 2.5)): ball((x, y, -r * .72), r, sm, (2.2, 1, 1))
        py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.35)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-1.9, 13, -.2); py.rotation_euler[2] = .5; py.scale = (1.5,) * 3
        for x, y, h in ((-3.5, 3, 3.4), (3.7, 4, 3.0)): palm(x, y * SI, h, 1.05, int(h * 9))
        sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.15, '#ffe9bb'), (.42, '#a9d8d0'), (.8, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); o = mesh('sky', [(-40, 0, 0), (40, 0, 0), (40, 0, 1.4), (-40, 0, 1.4)], [(0, 1, 2, 3)], sk.m); o.location = (0, 40, -5); o.scale = (1, 1, 5); o.visible_shadow = False; o.visible_diffuse = False
        for k in range(46): c = box(R.uniform(-4.5, 4.5), R.uniform(-1.5, 3), R.uniform(1.5, 5.2), .15, .09, .015, flat(R.choice(['#e0452f', '#ffcb1f', '#1f7fd0', '#2f9e4f', '#fbf3e2']), .5), 0, R.random() * 6); c.rotation_euler[0] = R.random() * 3
        a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((.1, 0, 2.0)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 960; sc.render.resolution_y = 720; cd.ortho_scale = 7.6; sc.render.film_transparent = False; stylize(4.5); sc.render.filepath = OUT + f'/w{i}.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK w', i, flush=True)
<<<<<<< claude/project-thread-lg66aj
=======
for nm, rw, rh, osc in (('hc', 1080, 810, 9.5), ('hw', 1400, 788, 10.6)):
    if hop(nm):  # 大厅封面：三只叠着冲过来，另外两只在后面追
        clear(); sm = sandmat(); R = random.Random(4)
        for c, x, y, z, yaw, tilt in ((4, .35, 0, 0, -22, .05), (1, .28, 0, S, -27, -.03), (3, .42, 0, S * 2, -18, -.1), (2, -2.75, 3.2, .1, -26, -.14), (0, 3.2, 4.6, .1, -20, .1)):
            g = group(camel(c), (x, y, z), math.radians(yaw)); g.rotation_euler[1] = tilt
        bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -6, 0)); bpy.context.object.data.materials.append(sm)
        for x, y, r in ((-5, 13.5, 3), (4.5, 14, 4), (0, 15, 2.5)): ball((x, y, -r * .72), r, sm, (2.2, 1, 1))
        py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.35)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-2.3, 13, -.2); py.rotation_euler[2] = .5; py.scale = (1.7,) * 3
        palm(4.2 if nm == 'hc' else 5.2, 6 * SI, 3.6, 1.05, 30)
        sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.15, '#ffe9bb'), (.42, '#a9d8d0'), (.8, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); o = mesh('sky', [(-40, 0, 0), (40, 0, 0), (40, 0, 1.4), (-40, 0, 1.4)], [(0, 1, 2, 3)], sk.m); o.location = (0, 40, -5); o.scale = (1, 1, 5.6); o.visible_shadow = False; o.visible_diffuse = False
        a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((.3, 0, 2.05)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = rw; sc.render.resolution_y = rh; cd.ortho_scale = osc; sc.render.film_transparent = False; stylize(4.5); sc.render.filepath = OUT + f'/{nm}.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK', nm, flush=True)
<<<<<<< claude/project-thread-lg66aj
>>>>>>> HEAD
=======
if hop('vista'):  # 纸牌版牌桌最上面的远景：沙丘、金字塔、几棵树
    clear(); sm = sandmat(); bpy.ops.mesh.primitive_plane_add(size=80, location=(0, -6, 0)); bpy.context.object.data.materials.append(sm)
    for x, y, r in ((-9, 15, 4), (8, 14, 5), (0, 17, 3), (17, 16, 4), (-17, 14, 3.5)): ball((x, y, -r * .72), r, sm, (2.4, 1, 1))
    for x, y, z_ in ((-5.5, 14, 2.1), (-9.3, 17, 1.4), (6.8, 18, 1.7)): py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.35)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (x, y, -.2); py.rotation_euler[2] = .5; py.scale = (z_,) * 3
    for x, y, h in ((-11.5, 5, 3.4), (-10.4, 6, 2.7), (11.4, 5, 3.6), (3.2, 9, 2.2)): palm(x, y * SI, h, .95, int(h * 9))
    sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.15, '#ffe9bb'), (.42, '#a9d8d0'), (.8, '#4fb0bf')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); o = mesh('sky', [(-40, 0, 0), (40, 0, 0), (40, 0, 1.4), (-40, 0, 1.4)], [(0, 1, 2, 3)], sk.m); o.location = (0, 40, -5); o.scale = (1, 1, 5.6); o.visible_shadow = False; o.visible_diffuse = False
    a = math.radians(9); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((0, 0, 2.2)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 1600; sc.render.resolution_y = 400; cd.ortho_scale = 26; sc.render.film_transparent = False; sc.render.filepath = OUT + '/vista.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK vista', flush=True)
<<<<<<< claude/project-thread-lg66aj
>>>>>>> HEAD
=======
# ---------- 淡季商队：货物、摊位、终局 ----------
RUG = [('#c8321f', '#f3c13a'), ('#f07a16', '#fff0cf'), ('#f5c21c', '#a8391c'), ('#2f9449', '#f7ead0'), ('#1f73c4', '#f3c13a'), ('#7f3fae', '#8fe0c8')]
def date_(x, y, z, rz, s=1):
    b = lacquer('#7a2f14', '#4a1908'); o = ball((x, y, z + .25 * s), .5 * s, b, (1, .5, .5)); o.rotation_euler = (0, .06, rz); e = ball((x - .47 * s * math.cos(rz), y - .47 * s * math.sin(rz), z + .28 * s), .11 * s, flat('#e2b868', .6), (.7, 1, 1)); e.rotation_euler = (0, 0, rz); return [o, e]
def rug(c, d, L_=1.7, r=.36):
    A_, B_ = flat(c, .8), flat(d, .8); out = []
    for x, w, m in ((0, L_, A_), (-L_ * .33, .12, B_), (L_ * .33, .12, B_), (-L_ * .22, .05, B_), (L_ * .22, .05, B_), (0, .22, B_), (0, .1, A_)):
        o = lathe([(.001, -w / 2), (r + (0 if m is A_ and w == L_ else .012 + (.008 if w < .11 and x == 0 else 0)), -w / 2), (r + (0 if m is A_ and w == L_ else .012 + (.008 if w < .11 and x == 0 else 0)), w / 2), (.001, w / 2)], m, n=48); o.rotation_euler = (0, math.pi / 2, 0); o.location = (x, 0, r); out.append(o)
    for k in (.26, .16, .06):
        for q in (-1, 1): bpy.ops.mesh.primitive_torus_add(major_radius=k, minor_radius=.026, location=(q * L_ / 2, 0, r), rotation=(0, math.pi / 2, 0)); o = bpy.context.object; o.data.materials.append(B_); out.append(o)
    out.append(box(0, -r - .2, 0, L_, .62, .05, A_, .02)); out.append(box(0, -r - .3, .02, L_, .07, .045, B_, .01))
    for i in range(13): out.append(box(-L_ / 2 + .07 + i * (L_ - .14) / 12, -r - .58, 0, .05, .18, .03, flat('#fbeed0', .8), .01))
    return out
def pot(k):
    if k == 0:  # 圆罐
        a, b = lacquer('#c4391f', '#8a1f0f'), flat('#f7e3b4', .5); return [lathe([(.001, 0), (.3, 0), (.34, .05), (.66, .4), (.7, .62), (.58, .9), (.32, 1.04), (.3, 1.12), (.42, 1.2), (.4, 1.24), (.26, 1.18), (.001, 1.1)], a, n=56), lathe([(.69, .5), (.712, .55), (.712, .68), (.69, .73)], b, n=56)] + [ball((.72 * math.cos(q), .72 * math.sin(q), .82 - .02), .055, b) for q in [TAU * i / 14 for i in range(14)] if False]
    if k == 1:  # 高罐，两只耳朵
        a, b = lacquer('#efb21d', '#b87d08'), flat('#7b2a14', .5); o = [lathe([(.001, 0), (.24, 0), (.26, .06), (.2, .14), (.46, .62), (.5, .95), (.4, 1.22), (.2, 1.4), (.18, 1.62), (.32, 1.74), (.3, 1.78), (.16, 1.72), (.001, 1.6)], a, n=56), lathe([(.485, .78), (.508, .82), (.512, .96), (.49, 1.02)], b, n=56)]
        for q in (-1, 1): o.append(tube([(q * .2, 0, 1.58), (q * .44, 0, 1.64), (q * .6, 0, 1.4), (q * .44, 0, 1.12)], .06, a))
        return o
    a, b = lacquer('#2f9a53', '#17602f'), flat('#fdf0cf', .5)  # 花瓶
    return [lathe([(.001, 0), (.34, 0), (.36, .06), (.26, .16), (.38, .46), (.42, .66), (.3, .94), (.2, 1.14), (.24, 1.34), (.5, 1.52), (.48, 1.56), (.2, 1.38), (.001, 1.3)], a, n=56), lathe([(.4, .5), (.428, .54), (.432, .66), (.405, .74)], b, n=56), lathe([(.215, 1.08), (.235, 1.1), (.235, 1.17), (.22, 1.2)], b, n=56)]
def bowl():
    w = wood('#c07a3c', '#8a4d20', (1, 5, 5)); return [lathe([(.001, 0), (.44, 0), (.46, .08), (.8, .34), (.92, .56), (.86, .57), (.72, .36), (.001, .2)], w, n=60)]
def fruit(k):
    o = bowl(); R = random.Random(k)
    if k == 0:
        for x, y, z in ((-.4, -.12, .55), (.36, -.2, .56), (0, .34, .58), (-.02, -.06, .92)): m = lacquer('#c02a2a', '#7d1020'); o += [ball((x, y, z), .37, m), lathe([(.07, 0), (.1, .1), (.13, .16), (.08, .1), (.001, .05)], flat('#d9822b', .6), (x, y, z + .33), n=6)]
    elif k == 1:
        for x, y, z in ((-.4, -.14, .55), (.38, -.18, .56), (0, .34, .58), (0, -.06, .94)): o += [ball((x, y, z), .37, flat('#ff8a14', .45, .3)), ball((x + .04, y - .06, z + .36), .05, flat('#3f7f2a', .6), (1, 1, .5))]
    elif k == 2:
        m = flat('#ffd21f', .45, .3); e = flat('#5a3514', .6)
        for i in range(4):
            y = -.34 + i * .2; z = .52 + i * .14; pts = [(-.78, y, z + .42), (-.42, y - .04, z + .06), (.05, y - .06, z - .02), (.5, y - .04, z + .12), (.8, y, z + .5)]; o.append(tube(pts, .15, m)); o += [ball(pts[0], .1, e), ball(pts[-1], .11, e, (.8, .8, 1.3))]
    else:
        m = lacquer('#e59a1c', '#a85f0a'); o.append(ball((0, 0, .98), .5, m, (1, 1, 1.25)))
        for r_ in range(6):
            for i in range(9): an = TAU * (i + r_ % 2 * .5) / 9; h = -.75 + r_ * .3; q = .5 * math.sqrt(max(0, 1 - h * h)); o.append(ball((q * math.cos(an), q * math.sin(an), .98 + .62 * h), .075, flat('#7a4a12', .6)))
        for ring_, (n_, tl, up_) in enumerate(((7, .62, .28), (6, .42, .5), (4, .2, .68))):
            for i in range(n_): an = TAU * i / n_ + ring_ * .4; o.append(tube([(0, 0, 1.52), (.5 * tl * math.cos(an), .5 * tl * math.sin(an), 1.6 + up_ * .7), (tl * math.cos(an), tl * math.sin(an), 1.6 + up_)], .055, flat('#3f8f3a' if i % 2 else '#5aa83f', .55)))
    return o
def stall(c, d):
    w = wood('#b9743a', '#84491f', (1, 5, 5)); A_, B_ = flat(c, .7), flat('#fff3d8', .7); o = []
    for x in (-1.7, 1.7):
        o += [box(x, -.62, 0, .16, .16, 1.75, w, .03), box(x, .7, 0, .16, .16, 2.35, w, .03)]
    o += [box(0, -.2, 0, 3.3, .95, .7, w, .05), box(0, -.2, .7, 3.6, 1.15, .1, flat('#e0a862', .6), .04), box(0, -.72, .16, 3.0, .03, .4, flat(d, .7), .02)]
    n = 8; W_ = 4.0 / n  # 斜棚，一条布一条白，前沿剪成圆边
    for i in range(n):
        x = -2 + (i + .5) * W_; m = B_ if i % 2 else A_; q = mesh('aw', [(x - W_ / 2, -1.0, 1.68), (x + W_ / 2, -1.0, 1.68), (x + W_ / 2, 1.0, 2.5), (x - W_ / 2, 1.0, 2.5), (x - W_ / 2, -1.0, 1.76), (x + W_ / 2, -1.0, 1.76), (x + W_ / 2, 1.0, 2.58), (x - W_ / 2, 1.0, 2.58)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m, .01, 2, False); o.append(q)
        f = lathe([(.001, 0), (W_ / 2, 0), (W_ / 2, .05), (.001, .05)], m, n=32); f.rotation_euler = (math.pi / 2, 0, 0); f.location = (x, -.99, 1.7); o.append(f)
    return o
for v in range(1, 5):
    if hop(f'o0{v}'):
        clear(); catcher(); q = []
        for x, y, z, r in {1: [(0, 0, 0, .35)], 2: [(-.12, .28, 0, .3), (.12, -.3, 0, .5)], 3: [(-.42, .28, 0, .7), (.45, .2, 0, -.5), (0, -.45, 0, .2)], 4: [(-.45, .3, 0, .6), (.48, .28, 0, -.5), (0, -.42, 0, .15), (.02, .02, .4, -.25)]}[v]: q += date_(x, y, z, r, 1.25 if v == 1 else 1.05 if v == 2 else .95)
        group(q); shoot(f'o0{v}', 2.4, 2.1, 84, .06, .12)
for v, (c, d) in enumerate(RUG):
    if hop(f'o1{v}'): clear(); catcher(); group(rug(c, d), rz=math.radians(14)); shoot(f'o1{v}', 2.4, 2.1, 84, .06, .14)
for v in range(3):
    if hop(f'o2{v}'): clear(); catcher(); group(pot(v), rz=math.radians(20), s=(1.15, .95, 1.05)[v]); shoot(f'o2{v}', 2.4, 2.1, 84, .06, (.5, .68, .6)[v])
for v in range(4):
    if hop(f'o3{v}'): clear(); catcher(); group(fruit(v), rz=math.radians(12), s=.95); shoot(f'o3{v}', 2.4, 2.1, 84, .06, (.42, .42, .42, .8)[v])
for n, c, d in (('sta', '#1f8fae', '#b23a5e'), ('stb', '#d4527e', '#1d5f8a')):
    if hop(n): clear(); catcher(); group(stall(c, d)); shoot(n, 4.8, 3.5, 88, .1, 1.05)
if hop('wm'):  # 淡季终局：驮满货的骆驼
    clear(); sm = sandmat(); R = random.Random(3); g = group(camel(3), (0, 0, 0), math.radians(-24))
    def on(objs, loc, rz=0, s=1): q = group(objs, loc, rz, s); q.parent = g; return q
    on(rug(*RUG[0], 1.5, .24), (.0, -.62, .62), 0); on(rug(*RUG[4], 1.5, .24), (.0, .75, .62), 0); on(rug(*RUG[5], 1.3, .22), (.0, -.05, 1.2), .1); on(pot(1), (-.42, -.05, 1.58), 0, .52); on(pot(0), (.28, -.05, 1.58), 0, .6)
    group(fruit(0), (-1.75, -1.5, .02), 0, .62); group(fruit(3), (-2.35, .1, .02), 0, .6); group(pot(2), (1.9, .5, .02), 0, .95); group(rug(*RUG[2]), (1.8, -1.35, .02), -.4, .8)
    cg_ = flat('#f0b429', .3, 0, .85)
    for i in range(26): a_ = R.random() * TAU; r_ = R.random() ** .6 * .75; h_ = max(0, .42 - r_ * .5) * R.random(); o = lathe([(.001, 0), (.15, 0), (.15, .045), (.001, .045)], cg_, (.1 + r_ * math.cos(a_), -2.05 + r_ * math.sin(a_) * .7, .02 + h_), n=24); o.rotation_euler = (R.uniform(-.4, .4), R.uniform(-.4, .4), 0)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -6, 0)); bpy.context.object.data.materials.append(sm)
    for x, y, r in ((-5, 13.5, 3), (4.5, 14, 4), (0, 15, 2.5)): ball((x, y, -r * .72), r, sm, (2.2, 1, 1))
    py = mesh('py', [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (0, 0, 1.35)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], bricks(), 0, 3, False); py.location = (-1.9, 13, -.2); py.rotation_euler[2] = .5; py.scale = (1.5,) * 3
    for x, y, h in ((-3.7, 3, 3.4), (3.8, 4, 3.0)): palm(x, y * SI, h, 1.05, int(h * 9))
    sk = N('sky'); e = sk.n('ShaderNodeEmission'); sp = sk.n('ShaderNodeSeparateXYZ'); sk.l(sk.co(), sp.inputs[0]); sk.l(sk.ramp(sp.outputs[2], [(.15, '#ffe0a8'), (.42, '#f3b98a'), (.8, '#c9789a')]), e.inputs[0]); sk.l(e.outputs[0], next(n for n in sk.t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); o = mesh('sky', [(-40, 0, 0), (40, 0, 0), (40, 0, 1.4), (-40, 0, 1.4)], [(0, 1, 2, 3)], sk.m); o.location = (0, 40, -5); o.scale = (1, 1, 5); o.visible_shadow = False; o.visible_diffuse = False
    a = math.radians(14); cam.rotation_euler = (math.pi / 2 - a, 0, 0); cam.location = Vector((0, 0, 1.2)) + Vector((0, -math.cos(a), math.sin(a))) * 40; sc.render.resolution_x = 960; sc.render.resolution_y = 720; cd.ortho_scale = 6.2; sc.render.film_transparent = False; sc.render.filepath = OUT + '/wm.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0); print('OK wm', flush=True)
>>>>>>> HEAD
if hop('coin'): clear(); g = flat('#f0b429', .3, 0, .85); group([lathe([(.001, 0), (.95, 0), (1, .05), (1, .13), (.94, .18), (.82, .18), (.78, .13), (.001, .13)], g, n=64)]); cam.rotation_euler = (.25, 0, 0); cam.location = (0, -100 * math.sin(.25), 100 * math.cos(.25)); sc.render.resolution_x = sc.render.resolution_y = 128; cd.ortho_scale = 2.1; sc.render.film_transparent = True; stylize(4); sc.render.filepath = OUT + '/coin.png'; bpy.ops.render.render(write_still=True); cam.rotation_euler = (math.pi / 2 - EL, 0, 0)
