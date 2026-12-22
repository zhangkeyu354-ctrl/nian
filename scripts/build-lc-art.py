"""买单：把 art-originals/lc 的原图裁掉透明边、缩小成网页用的图。python scripts/build-lc-art.py"""
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT, HALL = ROOT / "art-originals/lc", ROOT / "apps/web/public/assets/lc", ROOT / "apps/web/public/assets/hall"
OPAQUE = {"lc-card": (HALL, (720, 540)), "lc-wide": (HALL, (1120, 630)), "back": (OUT, (420, 588)), "end": (OUT, (1080, 1920))}


def fill_glass(im):
    """小费罐的玻璃是全透明的，只剩深色线条，在深色牌面上看不见：给罐子里面垫一层浅色"""
    pad = Image.new("L", (im.width + 2, im.height + 2), 0)
    pad.paste(im.getchannel("A").point(lambda a: 255 if a > 90 else 0), (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    inside = np.array(pad)[1:-1, 1:-1] != 128
    glass = Image.new("RGBA", im.size, (232, 244, 236, 0))
    glass.putalpha(Image.fromarray((inside * 225).astype("uint8")))
    return Image.alpha_composite(glass, im)


OUT.mkdir(parents=True, exist_ok=True)
for f in sorted(SRC.glob("*.webp")):
    if f.stem in OPAQUE:
        folder, size = OPAQUE[f.stem]
        Image.open(f).convert("RGB").resize(size, Image.LANCZOS).save(folder / f.name, quality=86, method=6)
        continue
    im = Image.open(f).convert("RGBA")
    if f.stem == "tip":
        im = fill_glass(im)
    im = im.crop(im.getchannel("A").point(lambda a: 255 if a > 12 else 0).getbbox())
    im.thumbnail((480, 400), Image.LANCZOS)
    im.save(OUT / f.name, quality=84, method=6)
print(sum(p.stat().st_size for p in OUT.glob("*.webp")) // 1024, "KB", len(os.listdir(OUT)), "张")
