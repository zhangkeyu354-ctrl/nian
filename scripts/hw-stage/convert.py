"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(n, im, q): im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for a in ("tall", "wide"):
    for m in ("night", "hush", "gold"): save(f"{a}-{m}", Image.open(f"{src}/{a}-{m}.png").convert("RGB"), 82)
for n, w in (("moon", 420), ("star", 120), ("cloud", 420), ("whale", 420), ("balloon", 200)):
    im = Image.open(f"{src}/{n}.png"); im = im.crop(im.getbbox()); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 86)
im = Image.open(f"{src}/back.png").convert("RGB"); W, H = im.size; k = W / 6; x, y = W / 2 - 3.0 * k, H / 2 - 4.5 * k
save("back", im.resize((300, 450), Image.LANCZOS), 84)
