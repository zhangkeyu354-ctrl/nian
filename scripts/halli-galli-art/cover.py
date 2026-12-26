"""封面写字、压缩，顺便压结算背景。python cover.py 渲染目录 ZCOOLQingKeHuangYou-Regular.ttf"""
import sys, pathlib
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
src = pathlib.Path(sys.argv[1]); web = pathlib.Path(__file__).parents[2] / "apps/web/public/assets"
def title(im, lines, size, step):
    f = ImageFont.truetype(sys.argv[2], size)
    def layer(off, col, stroke=0):
        l = Image.new("RGBA", im.size); d = ImageDraw.Draw(l)
        for x, y, t in lines: d.text((x + off[0], y + off[1]), t, font=f, fill=col, stroke_width=stroke, stroke_fill=col)
        return l
    im = im.convert("RGBA"); im = Image.alpha_composite(im, layer((step, step * 2.2), (4, 30, 30, 190), 4).filter(ImageFilter.GaussianBlur(step)))
    for k in range(step, 0, -1): im = Image.alpha_composite(im, layer((0, k), (138, 36, 21, 255), 5))
    im = Image.alpha_composite(im, layer((0, 0), (216, 67, 44, 255), 5)); return Image.alpha_composite(im, layer((0, 0), (255, 246, 226, 255))).convert("RGB")
def save(im, p, cap):
    q = 86
    while True:
        im.save(p, quality=q, method=6)
        if p.stat().st_size <= cap or q < 62: break
        q -= 4
    print(p.name, im.size, p.stat().st_size // 1024, "KB")
rich = lambda im: ImageEnhance.Contrast(im.convert("RGB")).enhance(1.05)
save(title(rich(Image.open(src / "cover-card.png")).resize((720, 540), Image.LANCZOS), [(30, 22, "德国"), (30, 138, "心脏病")], 113, 8), web / "hall/hg-card.webp", 70_000)
save(title(rich(Image.open(src / "cover-wide.png")).resize((1120, 630), Image.LANCZOS), [(38, 190, "德国心脏病")], 128, 9), web / "hall/hg-wide.webp", 100_000)
for k, size, cap in (("p", (780, 1690), 60_000), ("w", (1920, 1080), 110_000)):
    if (src / f"end-{k}.png").exists(): save(Image.open(src / f"end-{k}.png").convert("RGB").resize(size, Image.LANCZOS), web / f"hg/end-{k}.webp", cap)
