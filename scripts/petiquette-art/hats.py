"""三顶帽子：蓝色高礼帽、黄色平顶草帽、红色绒球帽。自己捏的模型，用 Blender（pip install bpy）渲染出明暗和纹路走向，engrave.py 再刻成线。
用法：python hats.py 输出目录"""
import math, sys, pathlib
import bpy, numpy as np
from scipy.interpolate import CubicSpline
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); SIZE = 1200
TH = np.linspace(0, 2 * math.pi, 361)[:-1]

def smooth(p, n, round_=False):
    """折线插成顺滑的一圈剖面，返回点和走过的长度"""
    p = np.array(p, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = np.linspace(0, d[-1], n)
    if round_: return CubicSpline(d, p)(t).clip([0, -9], None), t
    q = np.c_[np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])]; k = max(3, n // 60) | 1; pad = np.pad(q, ((k, k), (0, 0)), "edge"); w = np.hanning(k + 2)[1:-1]; w /= w.sum()
    return np.c_[np.convolve(pad[:, 0], w, "same"), np.convolve(pad[:, 1], w, "same")][k:-k], t
def lathe(name, profile, part, n=160, bend=None, round_=False):
    """剖面绕一圈。颜色属性存：走过的长度、角度、部件编号"""
    q, s = smooth(profile, n, round_); R, T = np.meshgrid(q[:, 0], TH, indexing="ij"); Z = np.repeat(q[:, 1][:, None], len(TH), 1); X, Y = R * np.cos(T), R * np.sin(T)
    if bend: X, Y, Z = bend(X, Y, Z, R, T)
    m = len(TH); v = np.stack([X, Y, Z], -1).reshape(-1, 3); a, b = np.meshgrid(np.arange(n - 1), np.arange(m), indexing="ij"); c = (b + 1) % m
    f = np.stack([a * m + b, a * m + c, (a + 1) * m + c, (a + 1) * m + b], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f.tolist()); me.polygons.foreach_set("use_smooth", [True] * len(f))
    col = np.ones((len(v), 4)); col[:, 0] = np.repeat(s, m); col[:, 1] = np.tile(TH, n); col[:, 2] = part
    at = me.color_attributes.new("lines", "FLOAT_COLOR", "POINT"); at.data.foreach_set("color", col.ravel()); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def curl(k, dip=0):
    """帽檐两侧翘起、前后压低"""
    def f(X, Y, Z, R, T):
        t = np.clip((R - 1.02) / .7, 0, 1) * (Z < .16); return X, Y, Z + k * t ** 1.6 * np.cos(2 * T) - dip * t * np.sin(-T).clip(0)
    return f
def top():
    lathe("crown", [*[(1.0 - .05 * math.sin(z / 1.72 * 2.6) + .10 * (z / 1.72) ** 3, z) for z in np.linspace(.02, 1.72, 24)], (1.055, 1.765), (1.03, 1.80), (.97, 1.80), (.004, 1.76)], 1, 260, None, False)
    lathe("brim", [(.98, .03), (1.1, .02), (1.4, .02), (1.60, .05), (1.655, .09), (1.665, .05), (1.63, .0), (1.4, -.04), (.98, -.03)], 1, 150, curl(.2, .05)); lathe("band", [(.985, .05), (1.03, .07), (.99, .42), (.955, .44)], 2, 60)
def straw():
    lathe("crown", [(1.0, .02), (.99, .3), (.975, .70), (.955, .76), (.9, .785), (.004, .80)], 1, 200)
    lathe("brim", [(.98, .055), (1.3, .05), (1.70, .045), (1.735, .02), (1.71, -.015), (1.3, -.02), (.98, -.02)], 1, 180, curl(.03)); lathe("band", [(.995, .07), (1.035, .085), (1.02, .44), (.98, .455)], 2, 60)
def tam():
    rng = np.random.default_rng(4); ph = rng.uniform(0, 6.28, 6)
    def slouch(X, Y, Z, R, T):
        h = np.clip(Z / .95, 0, 1); fold = sum(np.sin((5 + 3 * i) * T + ph[i] + h * 1.4) / (1 + i) for i in range(4)); out_ = np.clip((R - .95) / .7, 0, 1); r = 1 + .035 * fold * out_
        return X * r + .30 * np.clip(Z - .16, 0, 1), Y * r, Z + .045 * fold * out_ * (Z > .3) - .16 * np.clip(X, 0, 2) * np.clip(Z - .2, 0, 1)
    lathe("puff", [(1.02, .17), (1.2, .2), (1.48, .30), (1.64, .46), (1.62, .64), (1.42, .82), (1.05, .95), (.55, 1.02), (.004, 1.03)], 1, 240, slouch, True); lathe("band", [(.97, -.05), (1.03, -.03), (1.05, .07), (1.04, .2), (1.0, .22)], 2, 60)
    def fuzz(X, Y, Z, R, T): n = 1 + .07 * np.sin(9 * T + 14 * Z) * np.sin(23 * Z + 3 * T); return X * n + .27, Y * n, Z
    a = np.linspace(-1.5, 1.57, 26); lathe("pom", [(.30 * math.cos(t), 1.18 + .30 * math.sin(t)) for t in a], 3, 90, fuzz, True)

def mat(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); o = n.new("ShaderNodeOutputMaterial")
    if kind == "shade":
        d = n.new("ShaderNodeBsdfPrincipled"); d.inputs["Base Color"].default_value = (.8, .8, .8, 1); d.inputs["Roughness"].default_value = .42; l.new(d.outputs[0], o.inputs[0])
    else:
        a = n.new("ShaderNodeVertexColor"); a.layer_name = "lines"; e = n.new("ShaderNodeEmission"); l.new(a.outputs[0], e.inputs[0]); l.new(e.outputs[0], o.inputs[0])
    return m
def shoot(path, elev):
    sc = bpy.context.scene; cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.ortho_scale = 4.2
    e = math.radians(elev); cam.location = (0, -10 * math.cos(e), .7 + 10 * math.sin(e)); cam.rotation_euler = (math.pi / 2 - e, 0, 0)
    for loc, size, power in (((-7, -3.5, 6), 2.5, 1250), ((6, -4, 1), 5, 60)):
        L = bpy.data.lights.new("l", "AREA"); L.size = size; L.energy = power; o = bpy.data.objects.new("l", L); o.location = loc; sc.collection.objects.link(o); d = np.array([0, 0, .7]) - loc; o.rotation_euler = __import__("mathutils").Vector(d).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.1, .1, .1, 1)
    sc.render.engine = "CYCLES"; sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.film_transparent = True; sc.view_settings.view_transform = "Raw"; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_depth = "32"
    for kind, spp in (("shade", 48), ("lines", 1)):
        m = mat(kind)
        for o in sc.objects:
            if o.type == "MESH": o.data.materials.clear(); o.data.materials.append(m)
        sc.cycles.samples = spp; sc.cycles.use_denoising = kind == "shade"; sc.cycles.pixel_filter_type = "BOX" if kind == "lines" else "BLACKMAN_HARRIS"; sc.cycles.filter_width = .01 if kind == "lines" else 1.5
        sc.render.filepath = str(out / "_t.exr"); bpy.ops.render.render(write_still=True); im = bpy.data.images.load(str(out / "_t.exr"), check_existing=False); im.colorspace_settings.name = "Non-Color"; a = np.empty(SIZE * SIZE * 4, "f4"); im.pixels.foreach_get(a); bpy.data.images.remove(im); (out / "_t.exr").unlink()
        yield a.reshape(SIZE, SIZE, 4)[::-1]
for name, build, elev in (("blue", top, 13), ("yellow", straw, 15), ("red", tam, 10)):
    bpy.ops.wm.read_factory_settings(use_empty=True); build(); s, l = shoot(name, elev); np.savez_compressed(out / f"{name}.npz", shade=s[..., 0], alpha=s[..., 3], s=l[..., 0], th=l[..., 1], part=l[..., 2] * (l[..., 3] > .5)); print(name, l[..., 0].max(), flush=True)
