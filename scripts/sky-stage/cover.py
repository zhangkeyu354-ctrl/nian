"""给封面压标题，存成大厅要的两张和入口大图。用法：python3 scripts/sky-stage/cover.py 渲染目录 SmileySans-Oblique.ttf B612-Bold.ttf"""
import sys
from PIL import Image, ImageDraw, ImageFont
src, zh, en = sys.argv[1:4]; pub = "apps/web/public/assets/"
def title(im, x, y, size, sub):
    s = 2; big = im.resize((im.width * s, im.height * s), Image.LANCZOS); d = ImageDraw.Draw(big); f = ImageFont.truetype(zh, size * s); g = ImageFont.truetype(en, sub * s)
    for t, font, px, py, w in (("天合小队", f, x, y, 7), ("SKY TEAM", g, x + 8, y + round(size * 1.12), 4)):
        d.text((px * s, (py + w * .8) * s), t, font=font, fill="#14263f", stroke_width=round(w * s), stroke_fill="#14263f"); d.text((px * s, py * s), t, font=font, fill="#ffc83d" if font is g else "#ffffff", stroke_width=round(w * .5 * s), stroke_fill="#14263f")
    return big.resize(im.size, Image.LANCZOS)
for n, w, h, x, y, size, sub, out in (("card", 720, 540, 40, 326, 142, 28, "hall/sky-card"), ("wide", 1120, 630, 56, 384, 164, 32, "hall/sky-wide")):
    im = Image.open(f"{src}/{n}.png").convert("RGB").resize((w, h), Image.LANCZOS); title(im, x, y, size, sub).save(pub + out + ".webp", quality=90, method=6)
Image.open(f"{src}/poster.png").convert("RGB").save(pub + "sky/poster.webp", quality=84, method=6)
