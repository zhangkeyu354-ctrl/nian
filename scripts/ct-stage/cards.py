"""资源牌、发展牌的牌面和牌框，全是自己搭的场景：python3 cards.py 输出目录 [名字…]"""
import sys, math, random
from kit import *
import tiles, pieces, props
from tiles import blob, rock, oak, S
from pieces import pal, base
def group(fn, loc=(0, 0, 0), s=1, rz=0):
    """把一段画法整个挪过去、放大、转一下"""
    old = set(bpy.data.objects); fn(); new = [o for o in bpy.data.objects if o not in old and o.type in ("MESH", "FONT")]; e = bpy.data.objects.new("g", None); bpy.context.scene.collection.objects.link(e)
    for o in new: o.parent = e
    e.location = loc; e.scale = (s,) * 3; e.rotation_euler = (0, 0, rz); return e
def ground(c, c2, back, low=None, sun=(-34, 0, -52), warm=(1, .80, .55), power=5.2):
    """起伏的地面、从地平线往上变色的天、低低斜照的太阳"""
    n = 120; v = []; f = []; col = []
    for i in range(n + 1):
        for j in range(n + 1):
            x = (i / n - .5) * 14; y = (j / n - .5) * 14 + 4; z = .55 * fbm(x * .5, y * .5, 5) * sm(.7, 3.2, abs(y - .2) + abs(x) * .3) - .02 + .015 * fbm(x * 6, y * 6, 8); v.append((x, y, float(z)))
    for i in range(n):
        for j in range(n): q = i * (n + 1) + j; f.append((q, q + n + 1, q + n + 2, q + 1))
    for x, y, z in v: k = float(fbm(x * 2, y * 2, 9)); col.append(mix(S(c), S(c2), sm(.35, .65, k)))
    mesh("ground", v, f, mat("gr", None, .95, vcol=True, bump=.8, scale=40), True, col); global GH; GH = lambda x, y: .55 * float(fbm(x * .5, y * .5, 5)) * float(sm(.7, 3.2, abs(y - .2) + abs(x) * .3)) - .02
    m = bpy.data.materials.new("skyg"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new("ShaderNodeOutputMaterial"); e = nt.nodes.new("ShaderNodeEmission"); r = nt.nodes.new("ShaderNodeValToRGB"); g = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); L = nt.links; L.new(g.outputs["Generated"], sp.inputs[0]); L.new(sp.outputs[2], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); L.new(e.outputs[0], o.inputs[0]); e.inputs[1].default_value = 1.05
    r.color_ramp.elements[0].position = .44; r.color_ramp.elements[0].color = S(low or back); r.color_ramp.elements[1].position = .58; r.color_ramp.elements[1].color = S(back); prim("box", m, (0, 12, 2), (46, .1, 24))
    cl = mat("cloud", "#fffaf0", 1, emit=.35)
    for i, (x, z, w) in enumerate(((-2.6, 3.6, 1.5), (1.9, 4.5, 1.9), (3.9, 3.0, 1.2), (-4.6, 5.2, 1.6), (.2, 6.3, 1.5))):
        for k in range(4): prim("ball", cl, (x + (k - 1.5) * w * .36, 11, z + (.12 if k in (1, 2) else 0) * w), (w * .62, .3, w * (.30 if k in (1, 2) else .2)))
    for o in bpy.context.scene.objects:
        if o.type == "LIGHT" and o.data.energy > 2: o.data.energy = power; o.data.color = warm; o.rotation_euler = (math.radians(52), math.radians(-34), math.radians(-30))
def view(path, target, dist, elev, fov=30, az=0, focus=None):
    s = bpy.context.scene; s.render.film_transparent = False; c = bpy.data.cameras.new("c"); c.sensor_fit = "HORIZONTAL"; c.angle = math.radians(fov); o = bpy.data.objects.new("c", c); s.collection.objects.link(o); e, a = math.radians(elev), math.radians(az); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    c.dof.use_dof = True; c.dof.focus_distance = focus or dist; c.dof.aperture_fstop = .50
    o.location = Vector(target) + d * dist; o.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); s.camera = o; s.render.resolution_x = round(480 * Q); s.render.resolution_y = round(640 * Q); s.render.filepath = path; bpy.ops.render.render(write_still=True)
def tufts(seed, c, n=160, box=(2.4, 3.2), s=1, keep=lambda x, y: True):
    """前景的草"""
    rng = random.Random(seed); ms = [mat("cg%d" % i, h, .9, vary=.25) for i, h in enumerate(c)]; srcs = []
    for m in ms:
        v = []; f = []
        for i in range(12): a = i * 2.4; r = .02 + .025 * (i % 3); L = .10 + .05 * (i % 4); q = len(v); v += [(math.cos(a) * r - .006, math.sin(a) * r, 0), (math.cos(a) * r + .006, math.sin(a) * r, 0), (math.cos(a) * r * 2.8, math.sin(a) * r * 2.2, L)]; f.append((q, q + 1, q + 2))
        srcs.append(stash(mesh("cgr", v, f, m, False)))
    for _ in range(n):
        x, y = rng.uniform(-box[0], box[0]), rng.uniform(-1.6, box[1])
        if keep(x, y): put(rng.choice(srcs), x, y, GH(x, y), rng.uniform(.7, 1.4) * s, rng.random() * 6)
def petals(seed, cs, n=40, keep=lambda x, y: True):
    rng = random.Random(seed)
    for c in cs:
        m = mat("pt" + c, c, .7); src = stash(join([prim("ball", m, (math.cos(a) * .022, math.sin(a) * .022, .11), (.03, .03, .012), seg=8) for a in (0, 1.257, 2.513, 3.77, 5.03)] + [prim("ball", mat("ptc", "#f3c33c", .7), (0, 0, .115), (.022, .022, .016), seg=8), prim("cyl", mat("stm", "#5f8f3a", .9), (0, 0, .055), (.006, .006, .11), seg=5)], "petal"))
        for _ in range(n // len(cs)):
            x, y = rng.uniform(-1.8, 1.8), rng.uniform(-1.5, 2.2)
            if keep(x, y): put(src, x, y, GH(x, y), rng.uniform(.8, 1.4), rng.random() * 6)
def firs(pts):
    src = [tiles.fir(i, *c) for i, c in enumerate((("#17513a", "#2a7548"), ("#1f6038", "#3c8a45"), ("#1b5542", "#2f7f5b")))]
    for i, (x, y, s) in enumerate(pts): put(src[i % 3], x, y, GH(x, y) - .02, s, i * 1.7)
def peaks(pts):
    """远处的雪山"""
    for i, (x, y, r, h) in enumerate(pts):
        K = 90; v = []; f = []; col = []
        for a in range(K + 1):
            for b in range(K + 1): u, w = (a / K - .5) * 2, (b / K - .5) * 2; d = math.hypot(u, w); g = float(ridge(u * 1.6 + i * 3, w * 1.6, 30 + i)); z = max(0, 1 - d) ** 1.1 * (.62 + .6 * g); v.append((x + u * r, y + w * r, z * h - .05)); q = sm(.42, .52, z + (g - .5) * .2); col.append(mix(mix(S("#5f6a80"), S("#8d97a8"), g), S("#fbfdff"), q))
        for a in range(K):
            for b in range(K): q = a * (K + 1) + b; f.append((q, q + K + 1, q + K + 2, q + 1))
        mesh("peak", v, f, mat("pk", None, .9, vcol=True, bump=.5, scale=8), True, col)
def sheep(x, y, s, rz, seed=0):
    wool = mat("wool", "#f7f1e4", 1, bump=1, scale=40); face = mat("face", "#3c332e", .7); p = []; rng = random.Random(seed)
    for q in range(46):
        a = q * 2.399; h = 1 - 2 * (q + .5) / 46; r = math.sqrt(1 - h * h); b = blob(wool, q + seed, .2, 2); k = rng.uniform(.10, .13); b.scale = (k, k, k); b.location = (math.cos(a) * r * .20, math.sin(a) * r * .145, .27 + h * .135); p.append(b)
    p.append(prim("ball", wool, (0, 0, .27), (.40, .29, .27))); p.append(prim("ball", face, (.245, 0, .33), (.17, .125, .15), (0, .55, 0), seg=24)); p += [prim("ball", wool, (.20 + dx, dy, .415 + dz), (.09, .09, .08), seg=12) for dx, dy, dz in ((0, 0, .01), (.03, .035, 0), (.03, -.035, 0), (-.04, 0, .01))]
    for t in (-1, 1): p += [prim("ball", face, (.205, t * .095, .36), (.045, .11, .035), (t * -.4, 0, 0), seg=12), prim("ball", mat("ew", "#ffffff", .3), (.296, t * .048, .355), (.034, .036, .04), seg=12), prim("ball", mat("eb", "#120d0a", .15), (.309, t * .050, .354), (.020, .022, .026), seg=12)]
    for X in (-.11, .12):
        for Y in (-.075, .075): p.append(prim("cyl", face, (X, Y, .08), (.045, .045, .17), seg=10))
    o = join(p, "sheep"); o.location = (x, y, GH(x, y)); o.scale = (s,) * 3; o.rotation_euler = (0, 0, rz); return o
# ---------- 资源牌 ----------
def rwood(p):
    ground("#5d8a3a", "#47702f", "#6fb3c9", "#ffe6b0"); firs([(-1.35, 1.5, 3.0), (1.5, 1.7, 3.3), (-.75, 2.8, 3.5), (.6, 3.2, 3.8), (-2.1, 2.8, 3.6), (2.3, 3.0, 3.6), (0, 4.6, 4.2), (-1.3, 4.4, 4.2), (1.5, 4.6, 4.2), (-2.8, 4.8, 4.4), (2.9, 5, 4.4)])
    group(props.wood, (-.02, .22, 0), 1.18, .12); st = [prim("cyl", mat("bark", "#5a3b24", .9, bump=1), (0, 0, .13), (.42, .42, .28), seg=22), prim("cyl", mat("cut", "#e2b878", .8), (0, 0, .272), (.37, .37, .01), seg=22)] + [prim("torus", mat("ring", "#b98147", .8), (0, 0, .277), (r, r, .02), r2=.03) for r in (.12, .22, .31)]; o = join(st, "st"); o.location = (.50, -.62, 0)
    h = mat("steelh", "#a9b6c4", .28, metal=.85); w = mat("shaft", "#a86d38", .6, bump=.3, coat=.3); ax = [prim("cyl", w, (0, 0, .30), (.045, .055, .62), seg=14), prim("box", h, (-.02, 0, .03), (.10, .06, .13), bevel=.012), prim("cone", h, (-.10, 0, .02), (.24, .05, .13), (0, -math.pi / 2, 0), r2=.35, seg=4)]; o = join(ax, "axe"); o.location = (.52, -.63, .33); o.rotation_euler = (0, .62, .35)
    tufts(1, ("#6f9f3c", "#8ab84a", "#4f8433"), 260); petals(2, ("#ffffff", "#f6d24b"), 30, lambda x, y: abs(x) > .55 or y < -.75); view(p, (.06, .2, .56), 4.0, 14, 25)
def rbrick(p):
    ground("#b9764e", "#a05a3a", "#8fc9d6", "#ffe0b0"); k = mat("kiln", "#c08a68", .9, bump=1.1, scale=16); group(lambda: [prim("ball", k, (0, 0, .30), (1.25, 1.2, 1.55)), prim("cyl", k, (0, 0, 1.14), (.34, .34, .55), seg=24, bevel=.02), prim("cyl", mat("arch", "#7c4a34", .9, bump=.6), (0, -.53, .30), (.56, .56, .2), (math.pi / 2, 0, 0), seg=30, bevel=.02), prim("cyl", mat("hot", "#ff8a22", 1, emit=4), (0, -.625, .28), (.36, .36, .03), (math.pi / 2, 0, 0), seg=30)], (.62, 1.75, 0), 1.15, -.12)
    group(props.brick, (-.10, .05, 0), 1.35, -.18); w = mat("wood", "#8a5a30", .8, bump=.5); group(lambda: [prim("box", w, (0, 0, .05), (.62, .42, .03)), prim("box", w, (0, -.2, .10), (.62, .03, .12)), prim("box", w, (0, .2, .10), (.62, .03, .12)), prim("box", mat("clay", "#a5583c", .95, bump=1), (0, 0, .09), (.56, .36, .07), bevel=.02)], (.60, -.62, 0), .8, .3)
    for i, (x, y, h) in enumerate(((-1.9, 3.2, 1.5), (-.9, 4.4, 2.0), (2.2, 4.2, 1.8))):
        for q in range(4): o = blob(mat("clayh%d" % (q % 2), ("#a85a3e", "#c57a56")[q % 2], .95, bump=.8), i * 5 + q, .3); o.scale = ((1.9 - q * .4) * h * .7, (1.6 - q * .35) * h * .7, .5 * h); o.location = (x, y, q * .27 * h)
    tufts(4, ("#9cb04a", "#b9bf5a"), 90, keep=lambda x, y: abs(x) > .8 or y > 1); view(p, (.08, .2, .56), 4.2, 15, 25)
def rwool(p):
    ground("#86bb35", "#6ba530", "#79c0dd", "#f5f2d0"); sheep(.02, .05, 2.05, -1.18, 1); sheep(-1.35, 2.3, 1.7, -.4, 5); sheep(1.5, 3.0, 1.7, 3.6, 9); sheep(.15, 4.1, 1.6, .3, 12); group(props.wool, (-.60, -.80, 0), .52, .4)
    w = mat("fence", "#c79a63", .8, bump=.4)
    for i in range(-5, 6): x = i * .55; y = 1.7 + .07 * i * i * .3; prim("box", w, (x, y, GH(x, y) + .24), (.08, .08, .56), bevel=.015); [prim("box", w, (x + .27, y + .02, GH(x, y) + h), (.56, .035, .06), (0, 0, .03 * i), bevel=.008) for h in (.2, .38)]
    treeline(7, ((-2.0, 3.8, 1.3), (2.3, 4.6, 1.5))); tufts(3, ("#8cc23c", "#a5cf4c", "#6ba530"), 340); petals(3, ("#ffffff", "#f6d24b", "#ea8fb2"), 90, lambda x, y: abs(x) > .5 or y < -.7); view(p, (.02, .15, .56), 3.9, 12, 25)
def rwheat(p):
    ground("#d6a23a", "#c48b2c", "#82bfd6", "#ffe3a6"); group(props.wheat, (0, .05, 0), 1.45, .2); tiles.SAILS = .55; group(lambda: tiles.mill(0, 0, 0, 1), (1.35, 4.0, .15), 5.0, 0); tiles.SAILS = None
    ear = []; rng = random.Random(6); st = mat("straw", "#dca33a", .8, vary=.15); gr = mat("grain", "#f5c23a", .7, vary=.15)
    for q in range(3): o = [prim("cyl", st, (0, 0, .28), (.012, .012, .56), seg=5)] + [prim("ball", gr, (math.cos(k * 2.1) * .02, math.sin(k * 2.1) * .02, .52 + k * .022), (.034, .034, .056), seg=8) for k in range(10)] + [prim("box", st, (.03, 0, .3), (.10, .012, .004), (0, -.9, 0))]; ear.append(stash(join(o, "ear")))
    for _ in range(1500):
        x, y = rng.uniform(-2.6, 2.6), rng.uniform(.75, 4.4)
        if abs(x) < .4 and y < .9: continue
        put(rng.choice(ear), x, y, GH(x, y), rng.uniform(.95, 1.35), rng.random() * 6, (rng.uniform(-.12, .12), rng.uniform(-.05, .2)))
    for x, y, s in ((-.72, -.55, 1), (.80, -.5, .8)): prim("cyl", mat("bale", "#e6bb52", .95, bump=1, scale=40), (x, y, .19 * s), (.42 * s, .42 * s, .36 * s), (math.pi / 2, 0, .4), bevel=.03, seg=30)
    tufts(5, ("#d9b04a", "#e8c765"), 160, (2.2, .8)); petals(5, ("#d8402a", "#4f7fc8"), 30, lambda x, y: abs(x) > .45 and y < .7); view(p, (0, .15, .64), 4.6, 12, 25)
def rore(p):
    ground("#8a8f96", "#6f747e", "#7fb0d2", "#fbe9cf"); peaks(((-1.6, 5.6, 2.8, 4.4), (1.8, 6.4, 3.2, 5.4), (.1, 8.2, 3.2, 5.0))); group(props.ore, (-.05, .05, 0), 1.5, .1); w = mat("beam", "#8a5f38", .85, bump=.6)
    group(lambda: [prim("box", w, (s * .42, 0, .5), (.14, .16, 1.0), bevel=.02) for s in (-1, 1)] + [prim("box", w, (0, 0, 1.04), (1.15, .2, .16), bevel=.02), prim("box", mat("dark", "#120f16", 1), (0, .1, .5), (.72, .06, .98))], (.85, 1.75, 0), 1, -.15)
    for i, (x, y, s) in enumerate(((.15, 2.0, .8), (1.55, 1.95, .9), (.85, 2.3, 1.7), (-1.2, 1.7, .7), (-1.7, 1.2, .5), (1.6, .9, .5), (-1.1, -.55, .26), (1.05, -.5, .3), (.7, -.9, .16), (-.6, -.95, .18))): o = blob(mat("bld%d" % (i % 3), ("#7d838d", "#9a9fa8", "#666c78")[i % 3], .9, bump=1, scale=12), i + 3, .45, 3, .8); o.scale = (s, s * .9, s); o.location = (x, y, s * .2)
    lamp = mat("lampg", "#ffbf52", .4, emit=6); prim("ball", lamp, (.98, 1.52, .98), (.10, .10, .13)); firs([(-1.9, 3.0, 1.9), (2.2, 3.2, 2.0), (-1.3, 3.5, 1.7)]); tufts(6, ("#7f9a52", "#97ab62"), 60, keep=lambda x, y: abs(x) > .7); view(p, (0, .2, .54), 3.9, 14, 25)
def trees(pts, s=1.6):
    for i, (x, y) in enumerate(pts): o = (tiles.fir(i, .30) if False else oak(i)); put(o, (x, y, 0), s=s) if False else None
def knightman():
    st = mat("steel", "#9fb0c2", .28, metal=.8, spec=.6, bump=.05); dk = mat("steel2", "#5d6d80", .35, metal=.8); red = mat("kred", "#a01812", .7, bump=.3); gold = mat("gold", "#d8a338", .3, metal=.7); lea = mat("lea", "#6a4224", .8, bump=.5); skin = mat("skin", "#e0ac80", .6)
    for x in (-.12, .12): prim("cyl", dk, (x, 0, .16), (.16, .18, .32), bevel=.03); prim("box", st, (x, -.04, .035), (.17, .28, .08), bevel=.03)
    prim("cone", red, (0, 0, .44), (.52, .42, .34), r2=.72, seg=28); prim("ball", st, (0, 0, .70), (.50, .40, .50)); prim("torus", lea, (0, 0, .54), (.45, .36, .3), r2=.12); prim("box", gold, (0, -.20, .54), (.09, .05, .08), bevel=.01)
    for s in (-1, 1): prim("ball", dk, (s * .27, 0, .82), (.24, .24, .20)); prim("cyl", st, (s * .33, -.09, .66), (.13, .13, .30), (.45, -s * .15, 0), bevel=.03)
    prim("ball", skin, (0, -.02, 1.02), (.30, .30, .30)); prim("cyl", st, (0, .01, 1.10), (.36, .36, .24), bevel=.03, seg=32); prim("ball", st, (0, .01, 1.21), (.36, .36, .28)); prim("box", mat("slit", "#14161c", .6), (0, -.165, 1.05), (.25, .06, .055), bevel=.01); prim("box", gold, (0, -.185, 1.07), (.035, .04, .24), bevel=.008)
    for i in range(7): prim("ball", red, (0, -.02 + i * .05, 1.36 + math.sin(i / 6 * math.pi) * .08 - i * .02), (.08, .12, .16), (.5 - i * .2, 0, 0))
    # 盾和剑
    v = []; pts = [(-.2, .24), (0, .28), (.2, .24), (.2, -.02), (.12, -.2), (0, -.32), (-.12, -.2), (-.2, -.02)]; sh = prism_shield(pts, red); sh.location = (-.40, -.26, .62); sh.rotation_euler = (math.pi / 2, 0, -.18); g = prism_shield([(x * .28, y) for x, y in pts], gold); g.location = (-.41, -.292, .62); g.rotation_euler = (math.pi / 2, 0, -.18); g2 = prism_shield([(x, y * .22 + .06) for x, y in pts], gold); g2.location = (-.41, -.292, .62); g2.rotation_euler = (math.pi / 2, 0, -.18)
    prim("box", st, (.42, -.30, 1.10), (.07, .02, .72), (-.12, .1, 0), bevel=.008); prim("cone", st, (.457, -.344, 1.49), (.075, .025, .10), (-.12, .1, 0), seg=4); prim("box", gold, (.385, -.255, .74), (.24, .05, .045), (-.12, .1, 0), bevel=.012); prim("cyl", lea, (.375, -.245, .66), (.045, .045, .14), (-.12, .1, 0)); prim("ball", gold, (.37, -.235, .57), (.07, .07, .07))
def prism_shield(pts, m):
    n = len(pts); v = [(x, y, 0) for x, y in pts] + [(x, y, .035) for x, y in pts]; f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]; o = mesh("shield", v, f, m, False); return o
def treeline(seed, pts):
    for i, (x, y, s) in enumerate(pts):
        m = mat("lf", "#4c8f34", .9, bump=1, scale=30, vary=.2); prim("cyl", mat("bark", "#5a3b24", .9), (x, y, .2 * s), (.1 * s, .1 * s, .5 * s))
        for k in range(5): o = blob(m, seed + i * 7 + k, .3); o.scale = (.5 * s,) * 3; a = k * 1.35; o.location = (x + math.cos(a) * .18 * s, y + math.sin(a) * .18 * s, .62 * s + (.2 * s if k == 0 else 0))
def pennant(x, y, h, c, s=1):
    prim("cyl", mat("pole", "#7a5230", .8), (x, y, h / 2), (.05, .05, h)); prim("ball", mat("gold", "#d8a338", .3, metal=.7), (x, y, h + .04), (.11, .11, .11)); v = []; f = []; K = 16
    for i in range(K + 1):
        t = i / K
        for j in range(2): v.append((x + .03 + t * .95 * s, y - .10 * math.sin(t * 5), h - .06 - j * .52 * s * (1 - t * (.35 if j else -.05)) - .08 * t))
    for i in range(K): f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    o = mesh("pen", v, f, mat("pencl", c, .75, bump=.1)); o.modifiers.new("t", "SOLIDIFY").thickness = .012
def knight(p):
    ground("#7fae3a", "#5d8a2e", "#5a9cc4", "#ffd9a0"); group(lambda: pieces.city("blue"), (1.05, 3.6, .25), 3.6, -.2); treeline(3, ((-1.9, 2.8, 1.4), (-1.3, 4.2, 1.6), (2.6, 2.4, 1.1))); group(knightman, (-.02, 0, 0), 1.06, .14); pennant(-.95, .75, 2.05, "#b3201a", 1.0)
    tufts(9, ("#8cc23c", "#a5cf4c", "#5f9a2c"), 320); petals(9, ("#ffffff", "#f6d24b"), 60, lambda x, y: abs(x) > .5 or y < -.6); view(p, (-.05, 0, .86), 4.9, 9, 25)
def roads(p):
    ground("#8fb644", "#749f38", "#5fb0d0", "#ffe2ad"); st = [mat("cob%d" % i, c, .85, bump=.6, vary=.1) for i, c in enumerate(("#cbbfa6", "#b3a68c", "#ddd3bd"))]; rng = random.Random(7); C = lambda t: (.10 + .95 * math.sin(t * 1.15 + .2) * t * .55, -1.25 + t * 1.5)
    for i in range(62):
        t = i / 17; x, y = C(t); X, Y = C(t + .02); a = math.atan2(Y - y, X - x)
        for j in range(7):
            w = (j - 3) * .135 + rng.uniform(-.015, .015)
            if i > 60 - abs(j - 3): continue
            px, py = x - math.sin(a) * w, y + math.cos(a) * w; prim("box", rng.choice(st), (px, py, GH(px, py) + .045), (.085, .125, .06), (rng.uniform(-.06, .06), rng.uniform(-.06, .06), a + rng.uniform(-.1, .1)), bevel=.02)
    group(lambda: pieces.settlement("orange"), (1.15, 4.4, .15), 3.6, -.1); group(lambda: pieces.settlement("orange"), (-1.0, 5.2, .25), 3.4, .1); treeline(5, ((-1.9, 2.6, 1.2), (2.5, 3.2, 1.3), (-.35, 6.4, 1.5)))
    w = mat("shaft", "#a86d38", .6, bump=.3, coat=.3); h = mat("steelh", "#8f9cab", .3, metal=.85); m = [prim("cyl", w, (0, 0, .36), (.06, .06, .78), seg=16), prim("box", h, (0, 0, .74), (.42, .19, .19), bevel=.025)]; o = join(m, "mal"); o.location = (-.42, -.42, .02); o.rotation_euler = (.12, -.42, .3); y = mat("wheelb", "#8a5a30", .8, bump=.5)
    group(lambda: [prim("box", y, (0, 0, .26), (.62, .44, .05), bevel=.01), prim("box", y, (0, -.21, .36), (.62, .04, .20), bevel=.01), prim("box", y, (0, .21, .36), (.62, .04, .20), bevel=.01), prim("box", y, (-.30, 0, .36), (.04, .44, .20), bevel=.01), prim("torus", mat("whl", "#5a3a20", .8), (-.34, 0, .16), (.32, .32, .3), (math.pi / 2, 0, 0), r2=.09)] + [prim("box", y, (.52, k * .16, .30), (.62, .04, .04), (0, -.1, 0), bevel=.01) for k in (-1, 1)] + [prim("box", rng.choice(st), (rng.uniform(-.2, .2), rng.uniform(-.13, .13), .40 + k * .025), (.15, .13, .10), (0, 0, k), bevel=.025) for k in range(9)], (.62, -.35, 0), .85, -.5)
    tufts(11, ("#8cb03c", "#a5bf4c", "#c9c45a"), 240, keep=lambda x, y: abs(x - .1) > .75); petals(11, ("#ffffff", "#e8683a"), 50, lambda x, y: abs(x) > .8); view(p, (0, .35, .55), 5.4, 20, 25)
def plenty(p):
    ground("#a8c04a", "#d0ad45", "#7dbcd6", "#ffe0a0"); w = mat("crate", "#b07a42", .8, bump=.6, scale=20); g = mat("rim", "#8a5a30", .8, bump=.4)
    group(lambda: [prim("box", w, (0, 0, .30), (1.9, 1.0, .10), bevel=.015)] + [prim("box", w, (0, s * .5, .46 + k * .15), (1.9, .05, .13), bevel=.012) for s in (-1,) for k in (0, 1)] + [prim("box", g, (x, -.53, .52), (.09, .05, .42), bevel=.01) for x in (-.9, 0, .9)] + [prim("torus", g, (x, -.60, .26), (.56, .56, .5), (math.pi / 2, 0, 0), r2=.075) for x in (-.62, .62)] + [prim("box", g, (x, -.60, .26), (.5, .04, .04), (0, a, 0)) for x in (-.62, .62) for a in (0, 1.047, 2.094)], (0, .1, 0), 1)
    group(props.wheat, (-.48, .22, .35), 1.15, .2); group(props.wood, (.52, .22, .35), .78, -.2); group(props.wool, (.02, -.12, .38), .62, 0); group(props.brick, (-.62, -.98, 0), .50, .3); group(props.ore, (.62, -.95, 0), .60, .1)
    for i, (x, y, c) in enumerate(((-.22, -.98, "#d8402a"), (-.08, -1.08, "#e0582e"), (.10, -1.0, "#d8402a"), (-.05, -.88, "#f0a52c"))): prim("ball", mat("apple" + c, c, .4, coat=.5), (x, y, .075), (.15, .15, .14))
    group(lambda: pieces.settlement("green"), (1.4, 4.6, .2), 3.4, -.1); treeline(8, ((-1.7, 3.6, 1.4), (2.6, 3.4, 1.3), (-.2, 5.6, 1.6))); tufts(13, ("#9cc23c", "#b9c84c", "#d9b84a"), 260, keep=lambda x, y: abs(x) > .95 or y > .9); petals(13, ("#ffffff", "#e8683a", "#f6d24b"), 60, lambda x, y: abs(x) > .95 or y < -1.1); view(p, (0, .05, .62), 5.3, 15, 25)
def mono(p):
    ground("#7a4f4a", "#6a4244", "#3a2f55", "#d98a5a", warm=(1, .70, .42), power=4.4); w = mat("chest", "#7a4822", .7, bump=.8, scale=18); g = mat("gold", "#e0aa38", .28, metal=.8); L = 1.25
    prim("cyl", mat("rug", "#8c1f2a", .95, bump=.8, scale=60), (0, .1, .0), (3.0, 2.3, .03), seg=60); prim("torus", mat("rugr", "#e2b45a", .9), (0, .1, .015), (2.7, 2.06, .1), r2=.02)
    prim("box", w, (0, .1, .30), (L, .75, .55), bevel=.03)
    for x in (-.5, 0, .5): prim("box", g, (x, .1, .30), (.10, .78, .58), bevel=.012)
    lid = [prim("cyl", w, (0, 0, 0), (.78, .78, L), (0, math.pi / 2, 0), seg=40, bevel=.02)] + [prim("cyl", g, (x, 0, 0), (.81, .81, .10), (0, math.pi / 2, 0), seg=40, bevel=.01) for x in (-.5, 0, .5)]; o = join(lid, "lid"); o.location = (0, .60, .80); o.scale = (1, .55, 1); o.rotation_euler = (-1.0, 0, 0); rng = random.Random(4); coin = stash(prim("cyl", g, size=(.17, .17, .03), bevel=.008, seg=28))
    for i in range(150): a = rng.uniform(-.55, .55); b = rng.uniform(-.30, .30); put(coin, a, .1 + b, .56 + .22 * (1 - abs(a) / .6) * (1 - abs(b) / .36) + rng.random() * .03, 1, rng.random() * 6, (rng.uniform(-.7, .7), rng.uniform(-.7, .7)))
    for i in range(46): a = rng.uniform(0, 6.28); r = rng.uniform(.72, 1.05); x, y = math.cos(a) * r, -.25 + math.sin(a) * r * .7; y < -.36 and put(coin, x, y, .03 + rng.random() * .03, 1, rng.random() * 6, (rng.uniform(-.25, .25), rng.uniform(-.25, .25)))
    for i, (c, x, z) in enumerate((("#c4202c", -.28, .80), ("#2f7fd0", .16, .84), ("#2f9a5a", .40, .72), ("#8a4fc0", -.02, .74))): m = mat("gem" + c, c, .08, spec=.9, coat=1, emit=.25); prim("cone", m, (x, -.05, z), (.17, .17, .07), r2=.6, seg=8, smooth=False); prim("cone", m, (x, -.05, z - .08), (.17, .17, .10), (math.pi, 0, 0), seg=8, smooth=False)
    prim("box", g, (0, -.295, .46), (.2, .05, .24), bevel=.02); prim("cyl", mat("key", "#1b1418", .6), (0, -.325, .48), (.05, .05, .02), (math.pi / 2, 0, 0))
    bk = [mat("bar%d" % i, c, .85, bump=.6, scale=16) for i, c in enumerate(("#8a5a30", "#74481f"))]
    for i, (x, y, z) in enumerate(((-1.35, 1.0, 0), (1.35, 1.1, 0), (1.05, 1.75, 0), (-1.0, 1.8, 0), (-1.2, 1.4, .62))): prim("cyl", bk[i % 2], (x, y, z + .31), (.56, .56, .60), bevel=.05, seg=28); [prim("torus", mat("hoop", "#4a4650", .4, metal=.7), (x, y, z + h), (.565, .565, .2), r2=.035) for h in (.12, .50)]
    lamp = mat("lampg", "#ffbf52", .4, emit=9)
    for x in (-1.02, 1.02): prim("cyl", g, (x, .15, .45), (.05, .05, .9)); prim("cyl", g, (x, .15, .02), (.3, .3, .05), bevel=.01); prim("ball", lamp, (x, .15, 1.02), (.12, .12, .22)); l = bpy.data.lights.new("p", "POINT"); l.energy = 22; l.color = (1, .62, .28); l.shadow_soft_size = .1; o = bpy.data.objects.new("p", l); o.location = (x * .9, .0, 1.15); bpy.context.scene.collection.objects.link(o)
    group(lambda: pieces.city("purple"), (.2, 6.4, .3), 4.6, 0); view(p, (0, .08, .60), 4.9, 16, 25, az=-10)
def vp(p):
    ground("#8cbf40", "#6a9f34", "#5fa8d0", "#ffe2b4"); st = mat("marble", "#f2e8d3", .6, bump=.3); rf = mat("copper", "#2f8f80", .5, bump=.5, coat=.3); g = mat("gold", "#e0aa38", .28, metal=.8); win = mat("glass", "#ffc25a", .4, emit=1.6); pv = mat("pave", "#d8c8a6", .9, bump=.6)
    for k in range(4): prim("box", st, (0, .9, .05 + k * .07), (2.5 - k * .20, 1.9 - k * .20, .08), bevel=.01)
    prim("box", st, (0, 1.05, .95), (1.45, 1.10, 1.35), bevel=.02); prim("cyl", st, (0, 1.05, 1.82), (1.02, 1.02, .42), seg=40, bevel=.02); prim("ball", rf, (0, 1.05, 2.02), (1.06, 1.06, 1.15))
    for i in range(12): a = i / 12 * 6.283; prim("torus", g, (0, 1.05, 2.02), (1.075, 1.165, .12), (math.pi / 2, 0, a), r2=.010) if i < 6 else None
    prim("cyl", st, (0, 1.05, 2.66), (.24, .24, .22), seg=20); prim("ball", rf, (0, 1.05, 2.78), (.26, .26, .26)); prim("cyl", g, (0, 1.05, 2.98), (.03, .03, .22)); prim("ball", g, (0, 1.05, 3.08), (.09, .09, .09))
    for x in (-.57, -.34, -.12, .12, .34, .57): prim("cyl", st, (x, .30, .74), (.115, .115, .88), bevel=.01, seg=20); prim("box", st, (x, .30, .32), (.16, .16, .07), bevel=.008); prim("box", g, (x, .30, 1.19), (.16, .16, .05), bevel=.008)
    prim("box", st, (0, .30, 1.27), (1.5, .28, .12), bevel=.01); pieces.gwall(0, .30, 1.33, 1.5, .26, .32, st, 1); prim("cyl", g, (0, .165, 1.46), (.17, .17, .03), (math.pi / 2, 0, 0)); prim("box", mat("door", "#4b2f1c", .8), (0, .49, .62), (.24, .05, .7))
    for sx in (-1, 1):
        prim("cyl", st, (sx * .98, .85, .95), (.34, .34, 1.4), seg=24, bevel=.01); prim("cone", rf, (sx * .98, .85, 1.88), (.44, .44, .5), seg=24); prim("ball", g, (sx * .98, .85, 2.15), (.08, .08, .08)); [prim("box", win, (sx * .98, .675, z), (.09, .03, .18), bevel=.01) for z in (.8, 1.25)]; pennant(sx * 1.25, -.05, 1.15, "#c8301f", .45 * 1)
        for k in range(4): prim("cone", mat("cyp", "#2f6b3a", .9, bump=.8), (sx * (.62 + .02 * k), -.35 - k * .42, .26), (.2, .2, .55), seg=14)
    for i in range(12): a = i * math.pi / 6 + .26; prim("box", win, (math.cos(a) * .505, 1.05 + math.sin(a) * .505, 1.82), (.08, .08, .24), (0, 0, a), bevel=.01)
    prim("box", pv, (0, -1.0, .012), (.62, 2.4, .03)); prim("cyl", st, (0, -.72, .08), (.66, .66, .14), seg=36, bevel=.02); prim("cyl", mat("fw", "#49b3d0", .08, spec=.9, coat=1, emit=.2), (0, -.72, .15), (.54, .54, .02), seg=36); prim("cyl", st, (0, -.72, .26), (.08, .08, .28)); prim("cyl", st, (0, -.72, .40), (.28, .28, .05), bevel=.01); prim("ball", mat("fw2", "#d6f5ff", .1, emit=.8), (0, -.72, .47), (.12, .12, .16))
    treeline(12, ((-2.3, 2.4, 1.5), (2.4, 2.5, 1.6), (-2.0, .8, .9), (2.1, .9, .95))); tufts(15, ("#8cc23c", "#a5cf4c"), 200, keep=lambda x, y: abs(x) > .85); petals(15, ("#ffffff", "#e8683a", "#f6d24b", "#ea8fb2"), 110, lambda x, y: .38 < abs(x) < 1.6 and y < .1); view(p, (0, .4, 1.28), 9.2, 12, 23)
# ---------- 牌框 ----------
FRAMES = {"wood": ("#2f6a3c", "#8fbf6a"), "brick": ("#9a3d24", "#e59a72"), "wool": ("#6f9d2f", "#d6eb9c"), "wheat": ("#b57a12", "#f6d469"), "ore": ("#4a5f7c", "#b9cbe0"), "dev": ("#174f63", "#7fc4c9"), "back": ("#174f63", "#c8431f")}
def frame(k):
    """牌框：硬卡纸的米白边、一圈上色的内框、黄铜压线，四角各嵌一枚六边形。正俯视，3:4。"""
    a, b = FRAMES[k]; W, H = 3.0, 4.0; paper = mat("cpaper", "#f8eed6", .75, bump=.12, scale=30); en = mat("en" + k, a, .4, coat=.6, bump=.05, scale=10); br = mat("brass3", "#e3ad3e", .26, metal=.8)
    def rr(w, h, r, n=10): return [(sx * (w / 2 - r) + math.cos(t0 + i / n * math.pi / 2) * r, sy * (h / 2 - r) + math.sin(t0 + i / n * math.pi / 2) * r) for sx, sy, t0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5)) for i in range(n + 1)]
    def band(o, i, z0, z1, m, bev):
        n = len(o); v = [(x, y, z1) for x, y in o] + [(x, y, z1) for x, y in i] + [(x, y, z0) for x, y in o] + [(x, y, z0) for x, y in i]; f = []
        for q in range(n): r = (q + 1) % n; f += [(q, r, n + r, n + q), (2 * n + q, 2 * n + r, r, q), (n + q, n + r, 3 * n + r, 3 * n + q)]
        x = mesh("band", v, f, m, False); B = x.modifiers.new("b", "BEVEL"); B.width = bev; B.segments = 3
    hole = k == "back"
    band(rr(W, H, .24), rr(W - .22, H - .22, .16), 0, .07, paper, .012); band(rr(W - .22, H - .22, .16), rr(W - .44, H - .44, .09), 0, .055, en, .012); band(rr(W - .23, H - .23, .155), rr(W - .262, H - .262, .14), 0, .075, br, .004); band(rr(W - .425, H - .425, .10), rr(W - .47, H - .47, .08), 0, .078, br, .005)
    for sx in (-1, 1):
        for sy in (-1, 1): x, y = sx * (W / 2 - .20), sy * (H / 2 - .20); prim("cyl", br, (x, y, .06), (.30, .30, .08), (0, 0, math.pi / 6), seg=6, bevel=.01, smooth=False); prim("cyl", mat("jw" + k, b, .2, coat=1), (x, y, .085), (.20, .20, .07), (0, 0, math.pi / 6), seg=6, bevel=.02, smooth=False)
    if not hole:   # 下方一条名牌
        y = -H / 2 + .50; pts = [(-1.18, 0), (-1.06, .20), (1.06, .20), (1.18, 0), (1.06, -.20), (-1.06, -.20)]; o = prism([(x, yy + y) for x, yy in pts], 0, .10, br, .012); prism([(x * .965, yy * .86 + y) for x, yy in pts], .05, .118, paper, .01)
    else:
        prism(rr(W - .46, H - .46, .08), -.02, .02, en); rng = random.Random(1); pl = [mat("bk%d" % i, c, .55, bump=.2, coat=.2) for i, c in enumerate(("#1d6076", "#1a586d", "#236a80"))]
        for j in range(-9, 10):
            for i in range(-5, 6):
                x = (i + (.5 if j % 2 else 0)) * .33; y = j * .286
                if abs(x) < W / 2 - .34 and abs(y) < H / 2 - .34 and math.hypot(x, y) > .82: prim("cyl", pl[rng.randrange(3)], (x, y, .03 + rng.uniform(0, .012)), (.355, .355, .05), (0, 0, 0), seg=6, bevel=.014, smooth=False).rotation_euler = (0, 0, math.pi / 6)
        prim("cyl", br, (0, 0, .05), (1.86, 1.86, .10), (0, 0, math.pi / 6), seg=6, bevel=.02, smooth=False); prim("cyl", mat("bkr", "#b8341c", .4, coat=.6), (0, 0, .07), (1.70, 1.70, .10), (0, 0, math.pi / 6), seg=6, bevel=.02, smooth=False); prim("torus", br, (0, 0, .12), (1.24, 1.24, .3), r2=.016); cream = mat("bkc", "#fbeecb", .5, coat=.3)
        for q in range(8):
            t = q * math.pi / 4 + math.pi / 2; L = .60 if q % 2 == 0 else .36; w = .13 if q % 2 == 0 else .10; tip = (math.cos(t) * L, math.sin(t) * L, .125)
            for s in (-1, 1): mesh("ray", [(0, 0, .20), tip, (math.cos(t + s * math.pi / 8) * w * 1.5, math.sin(t + s * math.pi / 8) * w * 1.5, .125)], [(0, 1, 2)], cream if s > 0 else br, False)
        prim("ball", br, (0, 0, .19), (.15, .15, .08))
def flat(path):
    s = bpy.context.scene; c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = 4.04; o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (0, 0, 10); s.camera = o; s.render.resolution_x = round(486 * Q); s.render.resolution_y = round(646 * Q); s.render.film_transparent = True; s.render.filepath = path; bpy.ops.render.render(write_still=True)
SCENES = {"knight": knight, "roads": roads, "plenty": plenty, "mono": mono, "vp": vp}
RES = {"wood": rwood, "brick": rbrick, "wool": rwool, "wheat": rwheat, "ore": rore}
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); want = sys.argv[2:]
    for nm, f in SCENES.items():
        if want and nm not in want: continue
        reset(); f(os.path.join(out, "dev-" + nm + ".png")); print("ok", nm, flush=True)
    for nm, f in RES.items():
        if want and "res-" + nm not in want: continue
        reset(); f(os.path.join(out, "res-" + nm + ".png")); print("ok res", nm, flush=True)
    for nm in FRAMES:
        if want and "frame-" + nm not in want: continue
        reset(); frame(nm); flat(os.path.join(out, "frame-" + nm + ".png")); print("ok frame", nm, flush=True)
