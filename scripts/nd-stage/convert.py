"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
save = lambda n, im, q: im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for a in ("tall", "wide"):
    for m in ("day", "hush", "glow"): save(f"{a}-{m}", Image.open(f"{src}/{a}-{m}.png").convert("RGB"), 80)
# 两个灯泡裁成同样大小，叠在一起换才不会跳；试管也一样
def group(names, w):
    ims = [Image.open(f"{src}/{n}.png") for n in names]; bb = [im.getbbox() for im in ims]; b = (min(x[0] for x in bb), min(x[1] for x in bb), max(x[2] for x in bb), max(x[3] for x in bb))
    for n, im in zip(names, ims): im = im.crop(b); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 84)
group(["bulb-on", "bulb-off"], 150); group([f"vial-{n}" for n in range(11)], 130)
