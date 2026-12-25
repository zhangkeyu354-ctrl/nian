"""画廊里的金相框和奖章花结，自己捏的模型，Blender（pip install bpy）渲染。
用法：python props.py 输出目录"""
import math, pathlib, sys
import bpy, numpy as np
from mathutils import Vector
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

def metal(name, color, rough, metallic=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metallic; return m
def mesh(name, v, f, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.polygons.foreach_set("use_smooth", [smooth] * len(f)); me.materials.append(m); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def ball(p, r, m, squash=1, seg=20):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.scale.z = squash; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def stage(size, scale, exposure=0):
    sc = bpy.context.scene; cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); cam.data.type = "ORTHO"; cam.data.ortho_scale = scale; cam.location = (0, 0, 10); sc.collection.objects.link(cam); sc.camera = cam
    for loc, s, e in (((-5, 6, 7), 3, 700), ((5, -3, 6), 6, 160), ((0, 8, 3), 5, 200)):
        L = bpy.data.lights.new("l", "AREA"); L.size = s; L.energy = e; o = bpy.data.objects.new("l", L); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.42, .36, .30, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .55
    sc.render.engine = "CYCLES"; sc.cycles.samples = 72; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = size; sc.render.film_transparent = True; sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = exposure; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
def save(name): bpy.context.scene.render.filepath = str(out / name); bpy.ops.render.render(write_still=True)
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)

def frame():
    """方框：外半宽 5，框条宽 1。剖面从外到内：外檐、凹槽、鼓起的主线、内檐"""
    gold, deep = metal("gold", (.83, .56, .20), .30), metal("deep", (.40, .22, .07), .45)
    t = np.linspace(0, 1, 60); keys = [(0, .10), (.05, .42), (.13, .46), (.18, .30), (.34, .20), (.42, .34), (.54, .60), (.66, .56), (.74, .30), (.78, .22), (.93, .20), (.95, .30), (1, .06)]
    z = np.interp(t, *zip(*keys)); z = np.convolve(np.pad(z, 2, "edge"), [.1, .2, .4, .2, .1], "valid"); v, f = [], []
    for k in range(4):
        a = k * math.pi / 2; c, s = math.cos(a), math.sin(a); base = len(v)
        for x, h in zip(t, z):
            r = 5 - x
            for side in (-1, 1): p = (side * r, r); v.append((p[0] * c - p[1] * s, p[0] * s + p[1] * c, h))
        for i in range(len(t) - 1): b = base + i * 2; f.append((b, b + 1, b + 3, b + 2))
    mesh("rail", v, f, gold)
    n = 34; r = 4.145  # 内圈一串小珠
    for k in range(4):
        a = k * math.pi / 2; c, s = math.cos(a), math.sin(a)
        for i in range(n): x = -r + 2 * r * i / n; ball((x * c - r * s, x * s + r * c, .24), .088, gold, seg=12)
    for sx in (-1, 1):  # 四角的卷叶
        for sy in (-1, 1):
            q = Vector((sx * 4.47, sy * 4.47, .52)); ball(q, .25, gold, .6)
            for d in (Vector((-sx, 0, 0)), Vector((0, -sy, 0))):
                for i in range(5): w = .23 - i * .032; o = ball(q + d * (.34 + i * .27) + Vector((0, 0, -.02 * i)), w, gold, .55); o.scale = (1.25 if d.x else .72, 1.25 if d.y else .72, .55)
    stage(900, 10, .15); save("frame.png")
def rosette():
    """宠物选美的奖章花结：两圈褶皱缎带、金色圆心、两条飘带"""
    satin, dark, gold, cream = metal("satin", (.50, .055, .10), .34, .12), metal("dark", (.27, .02, .05), .38, .1), metal("gold", (.86, .58, .20), .26), metal("cream", (.86, .80, .66), .5, 0)
    def ring(r0, r1, z, pleats, m, h):
        k = pleats * 16; v, f = [], []
        for j in range(9):
            u = j / 8; r = r0 + (r1 - r0) * u
            for i in range(k): a = i / k * 2 * math.pi; w = math.sin(a * pleats); v.append((r * math.cos(a + .03 * w * u), r * math.sin(a + .03 * w * u), z + h * u * w - .16 * u * u))
        for j in range(8):
            for i in range(k): f.append((j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i))
        mesh("ring", v, f, m)
    for sgn in (-1, 1):
        v, f = [], []
        for i in range(30):
            y = -.9 - i * .105; x = sgn * (.28 + i * .022); zz = -.55 + .07 * math.sin(i * .42 + sgn); tip = .34 if i == 29 else 0; v += [(x - .42, y - tip * (sgn > 0) * 0, zz), (x, y + (tip if i == 29 else 0), zz + .04), (x + .42, y, zz)]
        for i in range(29): b = i * 3; f += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
        mesh("tail", v, f, dark if sgn < 0 else satin)
    ring(.9, 2.15, 0, 26, satin, .15); ring(.8, 1.62, .24, 22, cream, .10); ring(.6, 1.25, .42, 20, satin, .07)
    v, f = [], []; prof = [(0, .60), (.62, .60), (.70, .66), (.78, .72), (.88, .70), (.94, .58), (.95, .3)]; k = 96
    for r, zz in prof: v += [(max(r, .001) * math.cos(i / k * 6.28318), max(r, .001) * math.sin(i / k * 6.28318), zz) for i in range(k)]
    for j in range(len(prof) - 1): f += [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for i in range(k)]
    mesh("disc", v, f, gold)
    for o in bpy.context.scene.objects: o.location.y += .95
    stage(520, 6.1, -.15); save("rosette.png")
for job in (frame, rosette): fresh(); job(); print(job.__name__, flush=True)
