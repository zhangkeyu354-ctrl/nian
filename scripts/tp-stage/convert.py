"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(n, im, q): im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for a in ("tall", "wide"):
    for m in ("lamp", "hush", "gold"): save(f"{a}-{m}", Image.open(f"{src}/{a}-{m}.png").convert("RGB"), 78)
# 铅笔要裁成一样大，换颜色时才不会跳
ims = [Image.open(f"{src}/pencil-{i}.png") for i in range(12)]; bb = [im.getbbox() for im in ims]; b = (min(x[0] for x in bb), min(x[1] for x in bb), max(x[2] for x in bb), max(x[3] for x in bb))
for i, im in enumerate(ims): im = im.crop(b); save(f"pencil-{i}", im.resize((64, round(im.height * 64 / im.width)), Image.LANCZOS), 84)
for n, w in (("eraser", 110), ("book", 480), ("plane", 260), ("mvp", 220), ("dud", 220)):
    im = Image.open(f"{src}/{n}.png"); im = im.crop(im.getbbox()); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 86)
# 线圈左右留空，横着铺开就是一排
im = Image.open(f"{src}/ring.png"); im = im.crop(im.getbbox()); im = im.resize((26, round(im.height * 26 / im.width)), Image.LANCZOS); pad = Image.new("RGBA", (78, im.height)); pad.paste(im, (26, 0)); save("ring", pad, 86)
