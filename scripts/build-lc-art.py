"""买单：把 art-originals/lc 的原图裁掉透明边、缩小成网页用的图。python scripts/build-lc-art.py"""
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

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


def streaks(h, w, seed):
    """斜向笔毛 + 亚麻纹，和 build-lc-card-face.py 的底纹同一个方向"""
    s, t = int(np.hypot(h, w)) + 20, np.radians(-52)
    n = gaussian_filter(np.random.default_rng(seed).standard_normal((s, s)), (1.1, 26), mode="wrap")
    y, x = np.mgrid[0:h, 0:w].astype(float)
    a, b = x - w / 2, y - h / 2
    return map_coordinates(n / n.std(), [-a * np.sin(t) + b * np.cos(t) + s / 2, a * np.cos(t) + b * np.sin(t) + s / 2], order=1), np.sin(x * np.pi / 1.5) + np.sin(y * np.pi / 1.5)


def paint(im, seed):
    """往实物的印刷质感靠：线条压成墨黑、颜色更饱、叠笔触和布纹，底下带一层柔影"""
    a = np.array(im).astype(float)
    c, al = a[..., :3], a[..., 3]
    lum = c @ [.299, .587, .114]
    c = lum[..., None] + (c - lum[..., None]) * 1.1
    c *= np.interp(lum, [0, 45, 95, 150, 255], [.25, .4, .92, 1, 1])[..., None]
    br, li = streaks(*lum.shape, seed)
    c *= (1 + br * .055 * np.interp(lum, [60, 130, 215, 250], [.3, 1.3, 1, .35]) + li * .012)[..., None]
    pad = 10
    base = np.zeros((al.shape[0] + 2 * pad, al.shape[1] + 2 * pad))
    base[pad:-pad, pad:-pad] = al
    sh = np.roll(gaussian_filter(base, 4), 5, 0) * .42
    out = np.zeros(base.shape + (4,))
    out[..., :3] = [24, 14, 8]
    k = base / 255
    out[pad:-pad, pad:-pad, :3] = np.where(al[..., None] > 0, np.clip(c, 0, 255), out[pad:-pad, pad:-pad, :3])
    out[..., 3] = base + sh * (1 - k)
    soft = (k > 0) & (k < 1)
    out[soft, :3] = out[soft, :3] * k[soft, None] + np.array([24, 14, 8]) * (1 - k[soft, None])
    return Image.fromarray(np.clip(out, 0, 255).astype("uint8"))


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
    im = paint(im, sum(map(ord, f.stem)))
    im.save(OUT / f.name, quality=82, method=6)
print(sum(p.stat().st_size for p in OUT.glob("*.webp")) // 1024, "KB", len(list(OUT.glob("*.webp"))), "张")
