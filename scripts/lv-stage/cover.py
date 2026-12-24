"""站长给的两张封面配上标题：python3 cover.py 标题字体.ttf。字按招牌的纸面明暗压进去，看着像印上去的。"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
for name, (cx, cy, w), size in (("card", (505, 284, 540), (720, 540)), ("wide", (740, 350, 790), (1120, 630))):
    im = Image.open(f"art-originals/las-vegas/cover-{name}.png").convert("RGB"); W, H = im.size; k = 3; big = Image.new("L", (W * k, H * k)); red = Image.new("L", big.size); d, r = ImageDraw.Draw(big), ImageDraw.Draw(red)
    f = ImageFont.truetype(sys.argv[1], 100); s = w * k / f.getlength("拉斯维加斯") * 100; f = ImageFont.truetype(sys.argv[1], round(s)); d.text((cx * k, cy * k), "拉斯维加斯", font=f, fill=255, anchor="mm")
    y = (cy + s / k * .66) * k; L = w * k * .2; t = max(3, w * k * .006)
    for q in (-1, 1): r.polygon([(cx * k + q * w * k * .07, y - t), (cx * k + q * (w * k * .07 + L), y - t * .3), (cx * k + q * (w * k * .07 + L), y + t * .3), (cx * k + q * w * k * .07, y + t)], fill=255)
    pts = [(cx * k + np.cos(-np.pi / 2 + i * np.pi / 5) * w * k * .032 * (1 if i % 2 == 0 else .42), y + np.sin(-np.pi / 2 + i * np.pi / 5) * w * k * .032 * (1 if i % 2 == 0 else .42)) for i in range(10)]; r.polygon(pts, fill=255)
    a = np.asarray(im).astype(float); paper = np.asarray(im.filter(ImageFilter.GaussianBlur(24))).astype(float); tex = np.clip((a.mean(2) + 1) / (paper.mean(2) + 1), .7, 1.3)[..., None]
    for m, c in ((big, (28, 82, 84)), (red, (172, 22, 38))): q = np.asarray(m.resize((W, H), Image.LANCZOS)).astype(float)[..., None] / 255; a = a * (1 - q) + np.clip(np.array(c) * (1 + (tex - 1) * 2.6), 0, 255) * q
    o = Image.fromarray(a.astype("uint8")); o.resize(size, Image.LANCZOS).save(f"apps/web/public/assets/hall/lv-{name}.webp", quality=90, method=6); o.save(f"/tmp/lvr/cover-{name}.png")
