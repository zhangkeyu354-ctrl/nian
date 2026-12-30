"""大厅封面：一只撑爆的大松饼，旁边的都吓跑了。用法：Q=1 python cover.py 输出目录 [card|wide]，再 python cover.py --title 输出目录 站酷快乐体.ttf"""
import sys, os
W = {"card": (1440, 1080), "wide": (2240, 1260)}
if sys.argv[1] == "--title":
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    out, ttf = sys.argv[2:4]; pub = os.path.join(os.path.dirname(__file__), "../../apps/web/public/assets/hall")
    for k, (w, h) in W.items():
        im = Image.open(f"{out}/{k}.png").convert("RGB").resize((w, h), Image.LANCZOS); size = int(w * (.205 if k == "card" else .148)); f = ImageFont.truetype(ttf, size); lay = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(lay)
        wide = sum(d.textlength(c, f) for c in "吸爆松饼") * .97; x, y = (w - wide) / 2, h * (.030 if k == "card" else .035)
        for part in ("shade", "side", "face"):
            q = x
            for i, c in enumerate("吸爆松饼"):
                g = Image.new("RGBA", (size * 2, size * 2)); e = ImageDraw.Draw(g); s = int(size * .035)
                if part == "face": e.text((size // 2, size // 2), c, "#fff6df", f, stroke_width=1, stroke_fill="#fff6df")
                else: [e.text((size // 2, size // 2 + n), c, "#0a2f5c" if part == "side" else (0, 14, 40, 150), f, stroke_width=s, stroke_fill="#0a2f5c" if part == "side" else (0, 14, 40, 150)) for n in range(0, int(size * (.06 if part == "side" else .11)), 2)]
                if part == "shade": g = g.filter(ImageFilter.GaussianBlur(size * .04))
                g = g.rotate((5, -3, 4, -5)[i], center=(size, size), resample=Image.BICUBIC); lay.alpha_composite(g, (int(q - size // 2), int(y)), (0, int(size // 2 - size * (.05, 0, .05, .02)[i]))); q += d.textlength(c, f) * .97
        im.paste(lay, (0, 0), lay); im.resize((w // 2, h // 2), Image.LANCZOS).save(f"{pub}/mt-{k}.webp", quality=88, method=6)
    sys.exit()
from scenes import *
def make(k):
    w, h = W[k]; studio("a", w=5.2 if k == "card" else 7.4, z=1.62 if k == "card" else 1.62, rays=True, samples=40); s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = px(w), px(h)
    c = s.camera; W0 = 5.2 if k == "card" else 7.4; d = W0 * h / w / 2 / math.tan(.21); z = 1.62; p = Vector((0, -d, z + .13 * d)); c.location = p; c.rotation_euler = (Vector((0, 0, z)) - p).to_track_quat("-Z", "Y").to_euler()
    muff(0, (0, .2, .07), 1.34, 4, eyes="wide", mouth="o", feet="none", L=(-1.12, -.2, .72, "open", (-.7, -.2, .8), .85), R=(1.12, -.2, .72, "open", (.7, -.2, .8), .85))
    muff(2, (-1.72, -.55, 0), .66, 2, turn=.45, lean=.12, eyes="wide", mouth="teeth", feet="run", L=(-.72, -.1, 1.25, "open", UP(-.4)), R=(.72, -.1, 1.25, "open", UP(.3)))
    muff(7, (1.72, -.55, 0), .66, 2, turn=-.45, lean=-.12, eyes="wide", mouth="wavy", feet="run", L=(-.72, -.1, 1.25, "open", UP(-.3)), R=(.72, -.1, 1.25, "open", UP(.4)))
    if k == "wide": muff(3, (-2.85, .1, 0), .62, 2, turn=.5, eyes="happy", mouth="open", L=(-.7, -.1, 1.2, "open", UP(-.3)), R=(.7, -.1, 1.2, "open", UP(.3))); muff(6, (2.85, .1, 0), .62, 2, turn=-.5, eyes="happy", mouth="open", L=(-.7, -.1, 1.2, "open", UP(-.3)), R=(.7, -.1, 1.2, "open", UP(.3)))
    confetti(34, 2.4 if k == "card" else 3.4, .9, 2.6)
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
for k in sys.argv[2:] or W: make(k); shoot(os.path.join(out, k + ".png"))
