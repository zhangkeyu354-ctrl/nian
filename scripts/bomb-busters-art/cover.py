"""大厅封面：用户给的插画（cover.webp）加上中文标题，裁成方图和宽图。
python3 scripts/bomb-busters-art/cover.py，需要 Pillow、fonttools、brotli。标题四个字从 title.woff2 里取。"""
from io import BytesIO
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

here = Path(__file__).parent; root = here.parents[1] / "apps/web/public/assets"
f = TTFont(root / "bb/title.woff2"); f.flavor = None; ttf = BytesIO(); f.save(ttf)
CREAM, RED, INK = "#f8e6c4", "#f0503f", "#11182b"
art = Image.open(here / "cover.webp").convert("RGB")


def word(im, text, cx, cy, size, tilt):
    """两层套色：红底错开一点，米白字压在上面，边上一圈墨线，和画里的线条一样粗"""
    ttf.seek(0); font = ImageFont.truetype(ttf, size); m = size // 2; w, h = int(font.getlength(text)) + m * 2, size * 2
    t = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(t); at = (w / 2, h / 2)
    d.text((at[0] + size * .035, at[1] + size * .05), text, RED, font, "mm", stroke_width=size // 26, stroke_fill=RED)
    d.text(at, text, CREAM, font, "mm", stroke_width=size // 40, stroke_fill=INK)
    t = t.rotate(tilt, Image.BICUBIC, expand=True); im.paste(t, (int(cx - t.width / 2), int(cy - t.height / 2)), t)


def cover(name, out, top, height, cy, size):
    im = art.copy(); word(im, "炸弹", 352, cy, size, 5); word(im, "克星", 1682, cy, size, -5)
    im.crop((0, top, 2048, top + height)).resize(out, Image.LANCZOS).save(root / f"hall/bb-{name}.webp", quality=88, method=6)


cover("card", (720, 540), 0, 1536, 345, 390)
cover("wide", (1120, 630), 190, 1152, 425, 360)
