"""渲染图收成网页用的 WebP：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image, ImageEnhance
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
for n in [f"{s}-{m}" for s in ("tall", "wide") for m in ("dawn", "day", "dusk", "night")] + ["tray"]:
    f = f"{src}/{n}.png"
    if not os.path.exists(f): print("缺", n); continue
    im = Image.open(f).convert("RGB")
    if n != "tray": im = ImageEnhance.Color(im).enhance(.86)  # 压一点饱和度，让玩家的地块更跳
    im.save(f"{dst}/{n}.webp", quality=70, method=6); print(n, im.size, os.path.getsize(f"{dst}/{n}.webp"))
