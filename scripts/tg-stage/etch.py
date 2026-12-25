"""金库门盘、密码转盘、筹码面上的刻花：先画成一张灰度图，再当成镶嵌和凹凸贴到模型上。
R 通道是镶铜的地方，G 通道是只刻浅纹的地方。数字字体用环境变量 TG_NUM 指定（Oswald 700 的 ttf）。"""
import functools, math, os, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from vault import bpy, kit, lin
N = 2400; H = N / 2; tau = 2 * math.pi
PIPS = {"s": [(0, 1), (.85, -.05), (.75, -.6), (.2, -.45), (.35, -1), (-.35, -1), (-.2, -.45), (-.75, -.6), (-.85, -.05)], "d": [(0, 1.1), (.75, 0), (0, -1.1), (-.75, 0)]}
def heart(n=40): return [(16 * math.sin(t) ** 3 / 17, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17) for t in (tau * i / n for i in range(n))]
class Plate:
    def __init__(s): s.im = [Image.new("L", (N, N), 0) for _ in "RG"]; s.d = [ImageDraw.Draw(i) for i in s.im]
    def at(s, r, a): return (H + H * r * math.sin(a), H - H * r * math.cos(a))
    def ring(s, r, w, c=0, v=255): s.d[c].ellipse([H - H * (r + w / 2), H - H * (r + w / 2), H + H * (r + w / 2), H + H * (r + w / 2)], outline=v, width=max(1, int(w * H)))
    def curve(s, f, w, c=1, v=255, n=1440): s.d[c].line([s.at(f(tau * i / n), tau * i / n) for i in range(n + 1)], fill=v, width=max(1, int(w * H)), joint="curve")
    def ray(s, a, r0, r1, w, c=0, v=255): s.d[c].line([s.at(r0, a), s.at(r1, a)], fill=v, width=max(1, int(w * H)))
    def shape(s, P, r, a, k, c=0, v=255):
        x0, y0 = s.at(r, a); co, si = math.cos(a), math.sin(a); s.d[c].polygon([(x0 + H * k * (x * co + y * si), y0 + H * k * (x * si - y * co)) for x, y in P], fill=v)
    def club(s, r, a, k, c=0):
        for x, y in ((0, .5), (.5, -.25), (-.5, -.25)):
            rr = r + k * y; b = a + k * x / r; p = s.at(rr, b); q = k * .46 * H; s.d[c].ellipse([p[0] - q, p[1] - q, p[0] + q, p[1] + q], fill=255)
        s.shape([(-.12, 0), (.12, 0), (.32, -1), (-.32, -1)], r, a, k, c)
    def spade(s, r, a, k, c=0): s.shape([(x, -y * .82 + .22) for x, y in heart()], r, a, k, c); s.shape([(-.1, -.2), (.1, -.2), (.35, -1), (-.35, -1)], r, a, k, c)
    def suits(s, r, n, k):
        for i in range(n):
            a = tau * i / n; [lambda: s.spade(r, a, k), lambda: s.shape(heart(), r, a, k), lambda: s.club(r, a, k), lambda: s.shape(PIPS["d"], r, a, k)][i % 4]()
    def word(s, t, r, a, size):
        f = ImageFont.truetype(os.environ["TG_NUM"], int(size * H)); b = f.getbbox(t); q = Image.new("L", (int(size * H * 3),) * 2, 0); ImageDraw.Draw(q).text((q.width / 2, q.height / 2), t, 255, f, anchor="mm")
        q = q.rotate(-math.degrees(a), Image.BICUBIC); p = s.at(r, a); s.im[0].paste(255, (int(p[0] - q.width / 2), int(p[1] - q.height / 2)), q)
    def rosette(s, r0, r1, lobes, turns, w=.0016, v=255):
        """扭索纹：一圈圈错开相位的波纹线，钞票和怀表盘上那种"""
        m, q = (r0 + r1) / 2, (r1 - r0) / 2
        for i in range(turns): s.curve(lambda t, p=tau * i / turns: m + q * math.sin(lobes * t + p), w, 1, v)
    def save(s):
        f = tempfile.mktemp(".png"); Image.merge("RGB", (*s.im, Image.new("L", (N, N)))).save(f); return f
@functools.cache
def door_face():
    p = Plate(); p.rosette(.02, .30, 9, 12, .002, 190); p.rosette(.32, .58, 18, 12, .002, 190); p.rosette(.38, .52, 36, 4, .002, 150); p.ring(.31, .006); p.ring(.59, .006); p.ring(.605, .0025)
    for i in range(72): p.ray(tau * i / 72, .625, .735 if i % 2 else .70, .0035 if i % 2 else .002, 0, 255 if i % 2 else 170)
    for i in range(36): p.shape(PIPS["d"], .755, tau * i / 36, .011)
    p.ring(.785, .010); p.ring(.805, .003); return p.save()
@functools.cache
def dial_face():
    p = Plate(); p.ring(.993, .008); p.ring(.862, .008)
    for i in range(100): p.ray(tau * i / 100, .985 - (.05 if i % 10 == 0 else .036 if i % 5 == 0 else .024), .985, .0085 if i % 10 == 0 else .005)
    for i in range(10): p.word(str(i * 10), .898, tau * i / 10, .062)
    return p.save()
@functools.cache
def chip_face():
    p = Plate(); p.rosette(.03, .56, 8, 10, .007, 190); p.ring(.60, .022); p.ring(.755, .016); p.suits(.678, 16, .046); p.ring(.965, .008)
    for i in range(8): a = tau * i / 8 + math.pi / 8; [p.shape(PIPS["d"], .865, a + k * .085, .03 if k else .045) for k in (-1, 0, 1)]
    return p.save()
def inlaid(name, base, img, light=None, foil="#e0ad52", rough=.3, coat=.6, flip=1, cut=.35, edge=None):
    """底色上镶铜、刻浅纹。edge(node树, 位置) 可以换底色"""
    key = ("inlay", name, base, foil)
    if key in kit.mats: return kit.mats[key]
    m = bpy.data.materials.new(name); m.use_nodes = True; T = m.node_tree; A, L = T.nodes, T.links; p = A["Principled BSDF"]
    tc, mp, tx, sp = A.new("ShaderNodeTexCoord"), A.new("ShaderNodeMapping"), A.new("ShaderNodeTexImage"), A.new("ShaderNodeSeparateColor")
    mp.inputs["Scale"].default_value = (.5, .5 * flip, 0); mp.inputs["Location"].default_value = (.5, .5, 0); tx.image = bpy.data.images.load(img); tx.image.colorspace_settings.name = "Non-Color"; tx.interpolation = "Cubic"
    L.new(tc.outputs["Object"], mp.inputs[0]); L.new(mp.outputs[0], tx.inputs[0]); L.new(tx.outputs[0], sp.inputs[0])
    a, b = A.new("ShaderNodeMix"), A.new("ShaderNodeMix"); a.data_type = b.data_type = "RGBA"; a.inputs[6].default_value = (*lin(base), 1); a.inputs[7].default_value = (*lin(light or base), 1); b.inputs[7].default_value = (*lin(foil), 1)
    L.new(sp.outputs[1], a.inputs[0]); L.new(a.outputs[2], b.inputs[6]); L.new(sp.outputs[0], b.inputs[0]); L.new(b.outputs[2], p.inputs["Base Color"]); L.new(sp.outputs[0], p.inputs["Metallic"])
    p.inputs["Roughness"].default_value = rough; p.inputs["Coat Weight"].default_value = coat; p.inputs["Coat Roughness"].default_value = .12
    h, u = A.new("ShaderNodeMath"), A.new("ShaderNodeBump"); h.operation = "SUBTRACT"; L.new(sp.outputs[0], h.inputs[0]); L.new(sp.outputs[1], h.inputs[1]); u.inputs["Strength"].default_value = cut; u.inputs["Distance"].default_value = .006; L.new(h.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], p.inputs["Normal"])
    kit.mats[key] = m; return m
