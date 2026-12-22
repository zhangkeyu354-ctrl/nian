"""桌面瓷砖底纹与大厅封面。用法：python scene.py <faces 目录> <输出目录> table|card|wide [采样数]"""
import sys, os, math, random
src, out, mode = sys.argv[1:4]; spp = sys.argv[4] if len(sys.argv) > 4 else "64"
sys.argv = ["render.py", src, out, "", spp]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "render.py")).read())
random.seed(5)
def put(id, x, y, z=0, rot=0, scale=1, tilt=(0, 0), seed=0):
    kind = {"bas": "sq", "pav": "rh", "due": "disc", "sin": "glass", "gar": "hex", "plt": "plate", "tab": "sq"}[id[:3]]
    H = {"rh": .36, "disc": .30, "hex": .28, "sq": .36, "glass": .40, "plate": .075}[kind]
    o = tile(kind, H, {"glass": .035, "plate": .03}.get(kind, .05 if id[:3] != "tab" else .035), {"plate": -.03}.get(kind, .05 if id[:3] != "tab" else .02), kind == "glass", seed)
    o.data.materials.append(material(id, kind == "glass", seed)); o.location = (x, y, z); o.scale = (scale,) * 3; o.rotation_euler = (*[math.radians(t) for t in tilt], math.radians(rot)); return o

def table(n, m, x0=0, y0=0, size=1.0):
    """铺一片深蓝釉面砖，砖面高度为 0"""
    for i in range(n):
        for j in range(m):
            r = random.Random(i % 2 * 10 + j % 2 if mode == "table" else i * 100 + j)
            put("tab0", x0 + i * size, y0 + j * size, -.36 * size * .985, 0, size * .985, (r.uniform(-.35, .35), r.uniform(-.35, .35)), r.randint(1, 9))
    me = bpy.data.meshes.new("q"); a, b = x0 - size, y0 - size; c, d = x0 + n * size, y0 + m * size; me.from_pydata([(a, b, -.03 * size), (c, b, -.03 * size), (c, d, -.03 * size), (a, d, -.03 * size)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new("q", me); S().collection.objects.link(o); g = bpy.data.materials.new("q"); g.use_nodes = True; p = g.node_tree.nodes["Principled BSDF"]; p.inputs["Base Color"].default_value = (.012, .035, .075, 1); p.inputs["Roughness"].default_value = .9; me.materials.append(g)

def S(): return bpy.context.scene
if mode == "table":
    TILT = 0; s = reset()
    for o in list(s.collection.objects):
        if o.type == "LIGHT" or o.name.startswith("g"): bpy.data.objects.remove(o)
    l = bpy.data.lights.new("s", "SUN"); l.energy = 2.6; l.angle = .5; l.color = (1, .95, .88); o = bpy.data.objects.new("s", l); o.rotation_euler = (math.radians(-38), math.radians(-34), 0); s.collection.objects.link(o)
    table(6, 6, -2.5, -2.5); s.camera.location = (0, 0, 10); s.camera.rotation_euler = (0, 0, 0); s.camera.data.ortho_scale = 2; s.render.resolution_x = s.render.resolution_y = 512
else:
    wide = mode == "wide"; s = reset(); g = [o for o in s.collection.objects if o.name.startswith("g")][0]; bpy.data.objects.remove(g)
    for o in list(s.collection.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    def area(loc, to, size, power, col):
        l = bpy.data.lights.new("a", "AREA"); l.energy = power; l.size = size; l.color = col; o = bpy.data.objects.new("a", l); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(o); return o
    for i in (-1, 1):
        for j in (-1, 1): area((-3.4 + i * .8, 6.6, 6.2 + j * .8), (0, .5, 0), 1.4, 420, (1, .86, .66)).visible_glossy = False; area((-3.4 + i * .8, 6.6, 6.2 + j * .8), (0, .5, 0), 1.3, 26, (1, .93, .82)).visible_diffuse = False
    area((6, -2, 5), (0, 0, 0), 4, 230, (.6, .78, 1)); area((-5, -4, 4), (0, 0, 0), 4, 150, (1, .9, .8))
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (.30, .45, .72, 1); s.world.node_tree.nodes["Background"].inputs[1].default_value = .5
    table(16, 14, -11, -5, 1.5)
    def platter(x, y, tiles, size=3.0, p="plt0"):
        put(p, x, y, 0, random.uniform(0, 30), size); h = .066 * size - .03
        for k, t in enumerate(tiles): a = math.pi / 4 + k * math.pi / 2 + .1; put(t, x + math.cos(a) * .80, y + math.sin(a) * .80, h, random.uniform(-9, 9), 1, seed=k + 1)
    dx = .55 if wide else 0
    platter(-1.75 + dx, 1.5, ["base1", "base0", "base4", "base2"], 3.3); platter(2.1 + dx, 2.7, ["base3", "base4", "base1", "base3"], 3.3)
    if wide: platter(-5.4 + dx, 3.4, ["base2", "base1", "base0", "base4"], 3.3)
    # 前景：五款各自的砖
    put("base1", -.55 + dx, -1.35, 0, 14, 1.08); put("base4", .62 + dx, -.95, 0, -8, 1.08); put("base3", .1 + dx, -.95 + .02, .40, 24, 1.02) if False else None
    for k in range(6): a = math.radians(60 * k + 30); put(f"pav{k}", (3.0 if wide else 2.75) + dx + math.cos(a) * .80, -.72 + math.sin(a) * .80, 0, 60 * k + 30, .9, seed=k)
    put("sin1", -2.05 + dx, -1.25, 0, -18, .95); put("sin2", -3.05 + dx, -.55, 0, 9, .95); put("sin3", -2.15 + dx, -.15 - .02, 0, 30, .95) if False else None
    put("gar8", (1.75 if wide else 1.5) + dx, -2.2, 0, 8, 1.1); put("duel0", -1.35 + dx, -2.35, 0, 12, .95); put("duel1", -.32 + dx, -2.55, 0, 40, .95); put("base2", .75 + dx, -2.1 + .02, 0, 20, 1) if False else None
    cam = s.camera; cam.data.type = "PERSP"; cam.data.lens = 50 if not wide else 40; cam.location = (0, -9.2, 7.6); cam.rotation_euler = (Vector((0 if wide else .1, 1.35 if wide else .55, .1)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.dof.use_dof = True; cam.data.dof.focus_distance = (Vector((0, -1.0, .3)) - cam.location).length; cam.data.dof.aperture_fstop = .9
    s.render.film_transparent = False; s.render.resolution_x, s.render.resolution_y = (1120, 630) if wide else (720, 540)
if mode != "table":
    for m in bpy.data.materials:   # 封面里的玻璃砖放在深色桌上，透光调淡才看得出颜色
        for n in m.node_tree.nodes:
            if n.type == "VOLUME_ABSORPTION": n.inputs[1].default_value = 2.6
s.cycles.samples = int(spp); s.render.filepath = f"{out}/{mode}.png"; bpy.ops.render.render(write_still=True)
