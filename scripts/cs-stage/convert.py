"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(n, im, q): im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for a in ("tall", "wide"):
    for m in ("lamp", "moon", "red", "dawn"): save(f"{a}-{m}", Image.open(f"{src}/{a}-{m}.png").convert("RGB"), 80)
for n, w in (("badge", 420), ("marker", 90)):
    im = Image.open(f"{src}/{n}.png"); im = im.crop(im.getbbox()); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 88)
