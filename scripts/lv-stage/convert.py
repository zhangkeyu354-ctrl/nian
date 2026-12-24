"""把渲好的图裁好、拼好、转成网页用的：python3 convert.py 渲染目录"""
import sys, os; import numpy as np; from PIL import Image
src, out = sys.argv[1], "apps/web/public/assets/lv/stage"; os.makedirs(out, exist_ok=True)
ORDER = "red blue green yellow purple black orange sky white gray".split()
def load(n): return Image.open(f"{src}/{n}.png").convert("RGBA")
def soften(a, k):
    """影子放轻一点：透明度低的都是影子"""
    q = np.asarray(a).astype(float); m = q[..., 3] / 255; dark = q[..., :3].max(2) < 26; q[..., 3] = np.where(dark & (m < .985), m * k, m) * 255; return Image.fromarray(q.astype("uint8"))
C = 112; sheet = Image.new("RGBA", (C * 6, C * 20))
yy, xx = np.mgrid[0:C, 0:C]; edge = np.clip(np.minimum.reduce([xx + 1, yy + 1, C - xx, C - yy]) / 7, 0, 1)
for i, c in enumerate(ORDER):
    for j, b in enumerate(("", "-big")):
        im = soften(load(f"dice-{c}{b}"), .42); w = im.width // 6
        for f in range(6):
            q = np.asarray(im.crop((f * w, 0, f * w + w, w)).resize((C, C), Image.LANCZOS)).astype(float).copy(); q[..., 3] *= edge; sheet.paste(Image.fromarray(q.astype("uint8")), (f * C, (i * 2 + j) * C))
sheet.save(f"{out}/dice.webp", quality=88, method=6)
W, H = 192, 108; s = Image.new("RGBA", (W, H * 11))
for v in range(11): s.paste(soften(load(f"bill-{v}"), .6).resize((W, H), Image.LANCZOS), (0, v * H))
s.save(f"{out}/bills.webp", quality=90, method=6)
for i in range(1, 7): load(f"house-{i}").resize((640, 288), Image.LANCZOS).save(f"{out}/house-{i}.webp", quality=88, method=6)
for n, z in (("felt", (512, 512)), ("felt-red", (400, 400)), ("wood", (900, 600))): Image.open(f"{src}/{n}.png").convert("RGB").resize(z, Image.LANCZOS).save(f"{out}/{n}.webp", quality=96 if n != "wood" else 86, method=6)
for n in ("chip", "sign", "medal", "slot"): soften(load(n), .6).resize((256, 256), Image.LANCZOS).save(f"{out}/{n}.webp", quality=88, method=6)
