"""渲染图收成网页用的 WebP。python convert.py <渲染目录> <输出目录>"""
import sys, glob, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(src + "/*-*.png")):
    name = os.path.basename(f)[:-4]; tall = name.startswith("tall"); im = Image.open(f).convert("RGB")
    w = (900 if tall else 1920) if name.endswith("base") else (720 if tall else 1440)   # 灯光层小一号，看不出差别
    im = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS)
    if not name.endswith("base"): im = im.point(lambda v: max(0, round((v - 3) * 255 / 252)))  # 纯黑底，叠加时不发灰
    im.save(f"{dst}/{name}.webp", quality=80 if name.endswith("base") else 74, method=6); print(name, im.size, os.path.getsize(f"{dst}/{name}.webp"))
