"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(n, im, q): im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for n in ("tall-day", "tall-lamp", "wide-day", "wide-lamp"): save(n, Image.open(f"{src}/{n}.png").convert("RGB"), 66)
save("band", Image.open(f"{src}/band.png").convert("RGB").resize((640, 296), Image.LANCZOS), 78)
for n, w in [(f"ball{i}", 132) for i in range(5)] + [("apple", 200), ("basket", 260), ("mittens", 460)]:
    im = Image.open(f"{src}/{n}.png"); im = im.crop(im.getbbox()); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 86)
