"""大厅的两张封面：站长给的画（art-originals/miams/cover.webp）裁好，配上标题。
用法：python scripts/miams-art/cover.py <站酷庆科黄油体.ttf>
小图左上角有大厅的「新」标签，标题要让开。"""
import pathlib, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT / "apps/web/public/assets/hall"
ART = Image.open(ROOT / "art-originals/miams/cover.webp").convert("RGB"); INK = (74, 30, 43)
font = lambda n: ImageFont.truetype(sys.argv[1], n * 2)

def word(im, text, x, top, size):
    """按字形的实际边界摆，x 是左边，top 是上边。返回下边。"""
    d = ImageDraw.Draw(im); f = font(size); l, t, r, b = d.textbbox((0, 0), text, font=f)
    d.text((x * 2 - l, top * 2 - t), text, INK, f); return (top * 2 + b - t) / 2

wide = ART.resize((2240, 1260), Image.LANCZOS)
y = word(wide, "美味", 52, 74, 176); word(wide, "水果串", 52, y + 18, 118)
wide.resize((1120, 630), Image.LANCZOS).save(OUT / "mi-wide.webp", quality=90, method=6)

w = 900; h = round(w * 9 / 16); art = ART.resize((w * 2, h * 2), Image.LANCZOS)
card = Image.new("RGB", (1440, 1080)); up = 1080 - h * 2
card.paste(art.crop((w * 2 - 1440 - 6, 0, w * 2 - 6, 30)).resize((1440, up + 2)), (0, 0)); card.paste(art, (1440 - w * 2 + 6, up))
y = 74
for c in "美味水果串": y = word(card, c, 26, y, 92) + 9
card.resize((720, 540), Image.LANCZOS).save(OUT / "mi-card.webp", quality=90, method=6)
