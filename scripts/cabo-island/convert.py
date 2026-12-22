"""把渲染出的 PNG 收成网页用的 WebP：去掉透明图边缘残留的淡影、边缘羽化。python convert.py <渲染目录> <输出目录>"""
import sys, glob, os, numpy as np
from PIL import Image, ImageEnhance
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(src + "/*-[nd].png")):
    im = Image.open(f); name = os.path.basename(f)[:-4]
    if im.mode == "RGBA":
        a = np.asarray(im).astype(np.float32); al = a[..., 3]; h, w = al.shape
        if not name.startswith("wave"):
            al = np.clip((al - 30) / 225, 0, 1) * 255
            q = max(10, w // 40); x = np.minimum(np.arange(w), np.arange(w)[::-1]) / q; y = np.arange(h) / q
            fade = np.clip(y, 0, 1)[:, None] * np.ones((1, w))
            if name.startswith("pool"): fade = fade * np.clip(x, 0, 1)[None] * np.clip(y[::-1], 0, 1)[:, None]
            if name.startswith("leaf"): fade = fade * np.clip(np.arange(w)[::-1] / q, 0, 1)[None]
            al = np.where(al > 235, al, al * fade)
        a[..., 3] = al; im = Image.fromarray(a.astype(np.uint8), "RGBA")
    if name in ("beach-tall-n", "beach-wide-n", "pool-n"):  # 夜里的沙子提一点暖色，别发灰
        rgb = ImageEnhance.Brightness(ImageEnhance.Color(im.convert("RGB")).enhance(1.35)).enhance(1.07); rgb.putalpha(im.getchannel("A")); im = rgb
    im.save(f"{dst}/{name}.webp", quality=82, method=6); print(name, im.size, os.path.getsize(f"{dst}/{name}.webp"))
