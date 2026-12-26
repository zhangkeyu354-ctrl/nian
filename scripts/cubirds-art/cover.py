"""大厅封面：Dot 画的两张原图在 art-originals/fn，裁好压成网站用的大小。
两张里巨嘴鸟背上都多了一片绿叶（参考图里小莺叼的树枝伸过去了），用下面一块绒毛盖掉。
用法：python scripts/cubirds-art/cover.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
root = Path(__file__).resolve().parents[2]
def patch(im, box, dx, dy):
    x0, y0, x1, y1 = box; src = im.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)); m = Image.new("L", src.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((6, 6, src.width - 7, src.height - 7), 12, fill=255); im.paste(src, (x0, y0), m.filter(ImageFilter.GaussianBlur(3)))
for name, box, dx, dy, size, out in (("4比3", (1380, 690, 1438, 754), 2, 66, (720, 540), "card"), ("16比9", (1388, 188, 1450, 246), 2, 60, (1120, 630), "wide")):
    im = Image.open(root / "art-originals/fn" / f"方鸟_封面_{name}.png").convert("RGB"); patch(im, box, dx, dy)
    im.resize(size, Image.LANCZOS).save(root / "apps/web/public/assets/hall" / f"fn-{out}.webp", quality=88, method=6)
