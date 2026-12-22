"""用 Blender（pip 装的 bpy，Cycles）把花砖渲染成带厚度、倒角、釉面反光的透明底图。
用法：python render.py <faces 目录> <输出目录> <id,id…> [采样数]   id 可带 @角度，如 pav0@60"""
import bpy, bmesh, math, os, sys, time
from mathutils import noise, Vector
src, out, ids = sys.argv[1], sys.argv[2], sys.argv[3].split(",")
spp = int(sys.argv[4]) if len(sys.argv) > 4 else 64
os.makedirs(out, exist_ok=True)
TILT = math.radians(25)
FRAME, PX = 1.5, 360          # 图幅 1.5 砖宽
S = bpy.context.scene

def reset(bright=False, dx=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = spp
    s.cycles.use_denoising = True; s.cycles.max_bounces = 8; s.cycles.transmission_bounces = 8; s.cycles.caustics_refractive = True
    s.render.threads_mode = "FIXED"; s.render.threads = int(os.environ.get("TH", "1"))
    s.render.film_transparent = True; s.render.resolution_x = PX
    s.render.resolution_y = round(PX * math.cos(TILT)); s.view_settings.view_transform = "Standard"
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); s.collection.objects.link(cam)
    cam.data.type = "ORTHO"; cam.data.ortho_scale = FRAME
    d = 10; cam.location = (0, -d * math.sin(TILT), d * math.cos(TILT)); cam.rotation_euler = (TILT, 0, 0); s.camera = cam
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.62, .74, .92, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .55 if bright else .22
    def area(loc, size, power, col, sy=None):
        l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.size = size; l.color = col
        if sy: l.shape = "RECTANGLE"; l.size_y = sy
        o = bpy.data.objects.new("a", l); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(o); return o
    # 左上一扇大窗的斜光给体积，宽而柔的高光；右侧冷补光很弱，暗面才压得住分量
    area((-3.0 + dx, 3.2, 3.6), 1.9, 290, (1, .93, .82)); area((-1.2 + dx, 5.4, 3.2), 1.6, 60, (1, .96, .9))
    sheen = area((-1.42 + dx, 3.15, 5.4), 2.3, 84, (1, .97, .92)); sheen.visible_diffuse = False   # 只映在釉面上的一片柔光：釉有起伏，光才断断续续
    area((4.5, .5, 3.2), 2.4, 30, (.66, .80, 1)); area((-1, -5.5, 2.4), 3.4, 120, (1, .90, .78), .9)
    me = bpy.data.meshes.new("g"); me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new("g", me); s.collection.objects.link(g)
    g.visible_camera = False; gm = bpy.data.materials.new("g"); gm.use_nodes = True; gb = gm.node_tree.nodes["Principled BSDF"]
    gb.inputs["Base Color"].default_value = (.86, .85, .82, 1) if bright else (.10, .13, .19, 1); gb.inputs["Roughness"].default_value = .8
    if bright: gb.inputs["Emission Color"].default_value = (1, .99, .96, 1); gb.inputs["Emission Strength"].default_value = .42
    me.materials.append(gm)
    return s

def outline(kind, n=10):
    """返回圆角多边形的 (圆心, 起止角)，或圆"""
    if kind in ("disc", "plate"): return None, .5
    if kind == "sq": P, r = [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)], .066
    if kind == "glass": P, r = [(-.48, -.48), (.48, -.48), (.48, .48), (-.48, .48)], .07
    if kind == "rh": P, r = [(-.866, 0), (0, -.5), (.866, 0), (0, .5)], .055
    if kind in ("hex", "cell"): P, r = [(math.cos(math.radians(a)) * .5774, math.sin(math.radians(a)) * .5774) for a in range(-90, 270, 60)], .055
    return P, r

def ring(P, r, d, seg=10):
    """离外轮廓向内 d 的一圈点"""
    if P is None: return [((r - d) * math.cos(a), (r - d) * math.sin(a)) for a in [2 * math.pi * i / 96 for i in range(96)]]
    m, pts = len(P), []
    k = max(.0005, r - d); extra = max(0, d - r)
    for i in range(m):
        a, b, c = [Vector(P[(i + j - 1) % m]) for j in range(3)]
        e1, e2 = (b - a).normalized(), (c - b).normalized(); n1, n2 = Vector((e1.y, -e1.x)), Vector((e2.y, -e2.x))
        bis = -(n1 + n2).normalized(); half = math.acos(max(-1, min(1, n1.dot(n2)))) / 2
        cen = b + bis * ((r + extra) / math.cos(half)); a1 = math.atan2(n1.y, n1.x); tot = 2 * half
        for q in range(seg + 1): t = a1 + tot * q / seg; pts.append((cen.x + k * math.cos(t), cen.y + k * math.sin(t)))
        nx = Vector(P[(i + 2) % m]); e3 = (nx - c).normalized(); n3 = Vector((e3.y, -e3.x)); bis2 = -(n2 + n3).normalized(); h2 = math.acos(max(-1, min(1, n2.dot(n3)))) / 2
        c2 = c + bis2 * ((r + extra) / math.cos(h2)); p0 = Vector(pts[-1]); p1 = c2 + n2 * k
        for q in range(1, 12): v = p0.lerp(p1, q / 12); pts.append((v.x, v.y))
    return pts

def tile(kind, H, bevel, pillow, dimple=False, seed=0):
    P, r = outline(kind); inr = {"rh": .433}.get(kind, .48 if kind == "glass" else .5)
    prof = [(bevel * .5, 0), (bevel * .15, bevel * .15), (0, bevel * .5), (0, H * .5), (0, H - bevel)]
    prof += [(bevel * (1 - math.cos(a)), H - bevel + bevel * math.sin(a)) for a in [math.pi / 2 * i / 7 for i in range(1, 8)]]
    rings = [[(x, y, z) for x, y in ring(P, r, d)] for d, z in prof]; last = rings[-1]; N = len(last); top = prof[-1][0]
    K = 34 if dimple else 16
    E = [] if P is None else [(Vector(P[i]), (Vector(P[(i + 1) % len(P)]) - Vector(P[i])).normalized()) for i in range(len(P))]
    def dome(x, y):   # 每条边都平滑抬起的枕面，没有对角折线
        if P is None: return 1 - (x * x + y * y) / .25
        g = 1
        for a, e in E: g *= max(0, (Vector((x, y)) - a).dot(Vector((-e.y, e.x)))) / inr
        return g
    c0 = 0 if pillow < 0 else max(dome(x, y) for x, y, _ in last)
    for i in range(1, K + 1):
        f = 1 - i / K
        row = []
        for x, y, z in last:
            if dimple:
                a = math.atan2(y, x); R = .385; g = i / K; e = .16   # 先从方边过渡到圆，再凹成花
                if g < e: u = g / e; X, Y = x + (R * math.cos(a) - x) * u, y + (R * math.sin(a) - y) * u; zz = H
                else:
                    q = 1 - (g - e) / (1 - e); X, Y = R * q * math.cos(a), R * q * math.sin(a)
                    zz = H - .15 * (1 - q * q) ** .8 + .030 * math.cos(12 * a) * math.sin(math.pi * min(1, q * 1.05)) * (q > .22) - .03 * (q < .2) * math.cos(q / .2 * math.pi / 2)
                row.append((X, Y, zz))
            else:
                X, Y = x * f, y * f; edge = (1 - f * f)
                row.append((X, Y, H + pillow * (max(0, dome(X, Y) - c0) if pillow > 0 else min(1, dome(X, Y) * 2.6)) + .0035 * noise.noise(Vector((X * 3.1 + seed * 7, Y * 3.1, seed))) * edge))
        rings.append(row)
    v = [p for r_ in rings for p in r_]; F = []
    for i in range(len(rings) - 1):
        for j in range(N): F.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    F.append(tuple(reversed(range(N))))
    me = bpy.data.meshes.new("t"); me.from_pydata(v, [], F)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free(); me.validate(); uv = me.uv_layers.new()
    for l in me.loops: c = me.vertices[l.vertex_index].co; uv.data[l.index].uv = (c.x / 2 + .5, c.y / 2 + .5)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new("t", me); bpy.context.scene.collection.objects.link(o); return o

# 玻璃：最深处和透光最亮处的颜色
GLASS = {k: (tuple(((int(a[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,), tuple(((int(z[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)) + (1,)) for k, (a, z) in {
    "sin0": ("#c23a06", "#ffa034"), "sin1": ("#9c0a50", "#ff5fa8"), "sin2": ("#0a4f8f", "#38b8ec"), "sin3": ("#c78a06", "#ffe558"), "sin4": ("#9fb6bd", "#fbffff"), "sin5": ("#b9b9b9", "#ffffff")}.items()}
def lin(h): return tuple((lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))
def body(id): t = open(f"{src}/{id}.svg").read(); i = t.index('height="200" fill="') + 19; return t[i:i + 7]

def material(id, glass=False, seed=0, H=.36):
    """手工瓷砖：下半截露出陶胎，釉面有起伏和浓淡，凹处积釉更深，棱角釉薄透出胎色"""
    m = bpy.data.materials.new("m"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; L = nt.links.new
    def N(kind, **inp):
        n = nt.nodes.new("ShaderNode" + kind)
        for k, v in inp.items(): n.inputs[k.replace("_", " ")].default_value = v
        return n
    def M(op, x, y=0.0, clamp=False):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((x, y)):
            if hasattr(v, "links"): L(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    def ramp(v, a, z): n = nt.nodes.new("ShaderNodeMapRange"); n.interpolation_type = "SMOOTHSTEP"; L(v, n.inputs[0]); n.inputs[1].default_value = a; n.inputs[2].default_value = z; return n.outputs[0]
    def mix(f, x, y, mode="MIX"):
        n = nt.nodes.new("ShaderNodeMix"); n.data_type = "RGBA"; n.blend_type = mode
        for i, v in ((0, f), (6, x), (7, y)):
            if hasattr(v, "links"): L(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[2]
    tc = nt.nodes.new("ShaderNodeTexCoord"); sh = nt.nodes.new("ShaderNodeVectorMath"); sh.inputs[1].default_value = (seed * 3.7 + 1, seed * 1.9, 0); L(tc.outputs["Object"], sh.inputs[0]); P = sh.outputs[0]
    def noise_(scale, detail=2.0, rough=.5): n = N("TexNoise", Scale=scale, Detail=detail, Roughness=rough); L(P, n.inputs["Vector"]); return n.outputs[0]
    big, fine = noise_(2.6), noise_(9, 3)
    if glass:   # 手工厚玻璃嵌在铅框里：颜色有流纹，光像从背后透过来，面上有锤打的起伏
        dk, br = GLASS[id]; sp = nt.nodes.new("ShaderNodeSeparateXYZ"); L(tc.outputs["Object"], sp.inputs[0]); X, Y, Z = sp.outputs
        d = M("MAXIMUM", M("ABSOLUTE", X), M("ABSOLUTE", Y)); lead = ramp(d, .408, .418)
        wp = nt.nodes.new("ShaderNodeVectorMath"); wp.operation = "MULTIPLY"; wp.inputs[1].default_value = (1.0, 2.6, 1); L(P, wp.inputs[0])
        st = N("TexNoise", Scale=2.1, Detail=3, Distortion=1.6); L(wp.outputs[0], st.inputs["Vector"]); streak = ramp(st.outputs[0], .22, .78)
        lit = M("ADD", M("MULTIPLY", streak, .42), M("ADD", .44, M("MULTIPLY", M("SUBTRACT", X, Y), .42)), True)
        inner = ramp(d, .31, .41)   # 靠铅框的一圈更暗，玻璃才显厚
        c = mix(lit, dk, br); c = mix(M("MULTIPLY", inner, .55), c, mix(1.0, c, (.35, .33, .38, 1), "MULTIPLY"))
        metal = mix(ramp(noise_(11, 3), .3, .7), (.20, .205, .22, 1), (.38, .38, .39, 1))
        L(mix(lead, mix(1.0, c, (.5, .5, .5, 1), "MULTIPLY"), metal), b.inputs["Base Color"]); L(M("MULTIPLY", lead, .75), b.inputs["Metallic"])
        L(c, b.inputs["Emission Color"]); L(M("MULTIPLY", M("SUBTRACT", 1.0, lead), .78), b.inputs["Emission Strength"])
        L(M("ADD", .15, M("MULTIPLY", lead, .27)), b.inputs["Roughness"])
        b.inputs["Specular IOR Level"].default_value = .36
        vo = N("TexVoronoi", Scale=7.5); vo.feature = "SMOOTH_F1"; L(P, vo.inputs["Vector"])
        came = M("MULTIPLY", M("SINE", M("MULTIPLY", ramp(d, .405, .485), math.pi)), 1.0)   # 铅条鼓起来的圆边
        bp = N("Bump", Strength=.5, Distance=.03); L(M("ADD", M("ADD", M("MULTIPLY", vo.outputs["Distance"], .45), M("MULTIPLY", big, .8)), M("ADD", M("MULTIPLY", came, 1.6), M("MULTIPLY", fine, .1))), bp.inputs["Height"]); L(bp.outputs[0], b.inputs["Normal"])
        return m
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{src}/{id}.png")
    h = nt.nodes.new("ShaderNodeTexImage"); h.image = bpy.data.images.load(f"{src}/{id}.b.png"); h.image.colorspace_settings.name = "Non-Color"
    plain = 'viewBox="-100 -100 200 200"><rect x="-100" y="-100" width="200" height="200" fill="' + body(id) + '"/></svg>' in open(f"{src}/{id}.svg").read()
    z = nt.nodes.new("ShaderNodeSeparateXYZ"); L(tc.outputs["Object"], z.inputs[0]); z = z.outputs[2]
    relief = h.outputs[0]; low = M("SUBTRACT", 1.0, relief)
    # 釉色：大块浓淡 + 凹处积釉 + 往下流的釉更浓
    col = mix(1.0, t.outputs[0], mix(ramp(big, .3, .72), (.84, .82, .84, 1), (1.10, 1.09, 1.06, 1)), "MULTIPLY")
    col = mix(M("MULTIPLY", low, .55 if plain else .30, True), col, mix(1.0, col, (.34, .32, .36, 1), "MULTIPLY"))
    # 烧出来的小铁点和针孔：很少、很小
    vo = N("TexVoronoi", Scale=15.0); L(P, vo.inputs["Vector"]); rare = ramp(noise_(5.3), .56, .66); speck = M("MULTIPLY", M("SUBTRACT", 1.0, ramp(vo.outputs["Distance"], .05, .13)), rare)
    grit = noise_(38, 4, .65)
    col = mix(M("MULTIPLY", speck, .5), col, (.10, .06, .04, 1))
    # 棱角：釉薄，透出暖色的胎
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    nz = nt.nodes.new("ShaderNodeSeparateXYZ"); L(geo.outputs["True Normal"], nz.inputs[0]); rim = M("MULTIPLY", ramp(nz.outputs[2], .25, .62), M("SUBTRACT", 1.0, ramp(nz.outputs[2], .80, .985)))
    col = mix(M("MULTIPLY", M("MULTIPLY", rim, .22 if id[:3] == "tab" else 1.0), M("ADD", .34, M("MULTIPLY", ramp(fine, .40, .66), .46)), True), col, (.90, .62, .38, 1))
    # 釉线：下半截是没上釉的陶胎，边线微微不齐
    edge = M("ADD", z, M("MULTIPLY", M("SUBTRACT", noise_(3.4), .5), H * .30)); cut = H * (.44 if H > .2 else .28); glz = ramp(edge, cut - H * .015, cut + H * .015)
    clay = mix(ramp(grit, .35, .65), (.74, .48, .29, 1), (.96, .70, .47, 1)); lip = M("MULTIPLY", M("SUBTRACT", 1.0, ramp(edge, cut, cut + H * .16)), glz)
    col = mix(M("MULTIPLY", lip, .5), col, mix(1.0, col, (.4, .38, .42, 1), "MULTIPLY"))
    L(mix(glz, clay, col), b.inputs["Base Color"])
    ht = M("ADD", M("ADD", M("MULTIPLY", relief, 1.25), M("MULTIPLY", big, 1.5)), M("ADD", M("ADD", M("MULTIPLY", fine, .30), M("MULTIPLY", grit, .15)), M("SUBTRACT", M("MULTIPLY", glz, .6), M("MULTIPLY", speck, .5))))
    bp = N("Bump", Strength=.75 if plain else .6, Distance=.032); L(ht, bp.inputs["Height"]); L(bp.outputs[0], b.inputs["Normal"])
    L(M("SUBTRACT", .92, M("MULTIPLY", glz, M("ADD", .40, M("MULTIPLY", big, .16)))), b.inputs["Roughness"])
    L(M("MULTIPLY", glz, .85), b.inputs["Coat Weight"]); b.inputs["Coat Roughness"].default_value = .14; b.inputs["Coat IOR"].default_value = 1.5
    return m

for full in filter(None, ids):
    t0 = time.time(); id, *a = full.split("@"); ang = float(a[0]) if a else 0; sd = int(a[1]) if len(a) > 1 else 0
    if out and os.path.exists(f"{out}/{full}.png") and "FORCE" not in os.environ: continue
    set_ = id[:3]; s = reset(False, (sd - 1) * .3 if a[1:] else 0); kind = {"bas": "sq", "pav": "rh", "due": "disc", "sin": "glass", "gar": "hex", "plt": "plate", "gce": "cell"}[set_]
    s.cycles.seed = sd
    FR = {"rh": 2.0, "disc": 1.25, "hex": 1.4, "sq": 1.25, "glass": 1.25, "plate": 1.1, "cell": 1.3}[kind]
    s.camera.data.ortho_scale = FR
    H = {"rh": .36, "disc": .30, "hex": .28, "sq": .36, "glass": .25, "plate": .075, "cell": .10}[kind]
    o = tile(kind, H, {"plate": .03, "cell": .02}.get(kind, .034), {"plate": -.03, "glass": .001, "cell": .008}.get(kind, .026), False, sd)
    o.data.materials.append(material(id, kind == "glass", sd + int("".join(filter(str.isdigit, id))) * 5, H)); o.rotation_euler = (math.radians((sd * 37) % 3 - 1) * .5, math.radians((sd * 53) % 3 - 1) * .5, math.radians(ang))
    s.camera.location = Vector(s.camera.location) + Vector((0, -H * math.tan(TILT) / 2, H))   # 上表面加侧壁一起居中
    if kind == "plate": s.render.resolution_x = 440; s.render.resolution_y = round(440 * math.cos(TILT))
    s.render.filepath = f"{out}/{full}.png"; bpy.ops.render.render(write_still=True); print("done", full, round(time.time() - t0, 1), flush=True)
