"""把渲染好的砖拼成每款一张 webp 图集。每格的砖面正中对齐，影子单独一格（从轮廓模糊得来）。用法：python pack.py <渲染目录> <faces 目录> <输出目录>"""
import sys, os
from PIL import Image, ImageEnhance, ImageFilter, ImageDraw, ImageChops
R, F, O = sys.argv[1:4]; os.makedirs(O, exist_ok=True)
def tone(im, sat, con, gamma=1.0):
    a = im.getchannel("A"); rgb = ImageEnhance.Contrast(ImageEnhance.Color(im.convert("RGB")).enhance(sat)).enhance(con)
    if gamma != 1: rgb = rgb.point(lambda v: round(255 * (v / 255) ** gamma))
    rgb.putalpha(a); return rgb
def load(id, n):
    im = Image.open(f"{R}/{id}.png").convert("RGBA").resize((n, n), Image.LANCZOS)
    return tone(im, 1.45, 1.06, 1.18) if id.startswith("sin") else tone(im, 1.17, 1.05)
def shade(im, n):
    a = im.getchannel("A"); z = Image.new("L", (n, n)); near, far = z.copy(), z.copy()
    near.paste(a, (0, round(n * .022))); far.paste(a, (round(n * .018), round(n * .07)))
    m = ImageChops.lighter(near.filter(ImageFilter.GaussianBlur(n * .012)).point(lambda v: v * .62), far.filter(ImageFilter.GaussianBlur(n * .042)).point(lambda v: v * .5))
    fade = Image.linear_gradient('L').resize((n, n)).point(lambda v: 255 if v < 224 else max(0, 255 - (v - 224) * 9)); m = ImageChops.multiply(m, fade)   # 影子到图边淡出，不留硬边
    out = Image.new("RGBA", (n, n), (4, 12, 26, 0)); out.putalpha(m); return out
def sheet(name, ids, cols, n, shadows=()):
    rows = -(-len(ids) // cols); W = Image.new("RGBA", (cols * n, rows * n))
    for i, id in enumerate(ids):
        if id: W.paste(shade(load(id[1:], n), n) if id[0] == "~" else load(id, n), (i % cols * n, i // cols * n))
    W.save(f"{O}/{name}.webp", quality=86, alpha_quality=88, method=6)
sheet("base", [f"base{c}@0@{v}" for c in range(7) for v in range(3)] + ["~base0@0@0"], 6, 240)
sheet("pav", [f"pav{c}@{a}" for c in range(6) for a in (90, 30, 150)] + [f"~pav0@{a}" for a in (90, 30, 150)], 6, 264)
sheet("duel", ["duel0", "duel1", "duel2", "duel3", "duel4", "~duel0", "duel6", "duel7"], 4, 232)
sheet("sin", [f"sin{c}" for c in range(6)] + ["~sin0", "base6@0@1"], 4, 240)
sheet("gar", [f"gar{c}" for c in range(37)] + ["~gar0", "gar37"], 8, 216)
sheet("gce", [f"gce{c}" for c in range(5)], 5, 216)
for i in range(6): load(f"plt{i}", 384).save(f"{O}/plate{i}.webp", quality=84, alpha_quality=88, method=6)
# 板上印的淡色图案：直接用平面图，不带厚度
def printed(name, ids, n, disc=False):
    W = Image.new("RGBA", (len(ids) * n, n))
    for i, id in enumerate(ids):
        im = Image.open(f"{F}/{id}.png").convert("RGB").crop((384, 384, 1152, 1152)).resize((n, n), Image.LANCZOS); m = Image.new("L", (n * 4, n * 4)); d = ImageDraw.Draw(m)
        d.ellipse((4, 4, n * 4 - 4, n * 4 - 4), fill=255) if disc else d.rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * .44, fill=255); im.putalpha(m.resize((n, n), Image.LANCZOS)); W.paste(im, (i * n, 0))
    W.save(f"{O}/{name}.webp", quality=80, method=6)
printed("base-print", [f"base{c}" for c in range(6)], 132); printed("duel-print", [f"duel{c}" for c in (0, 1, 2, 3, 4)], 120, True)
if os.path.exists(f"{R}/table.png"): ImageEnhance.Color(Image.open(f"{R}/table.png").convert("RGB")).enhance(1.4).save(f"{O}/table.webp", quality=80, method=6)
