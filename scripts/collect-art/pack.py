"""把渲染好的 PNG 做成牌、压成网站用的 webp。用法：python pack.py 牌的目录 场景的目录
牌：米白纸边、圆角画面、压一层布纹，边上有一点纸的厚度；画面边缘微微内凹。"""
import pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
root = pathlib.Path(__file__).parents[2] / "apps/web/public/assets"; dy = root / "dy"; dy.mkdir(exist_ok=True)
W, H = 420, 644; EDGE = 20; PAPER = np.array([255, 249, 236], np.float32)
def linen():
    """布纹纸：横竖两组细线交错，压得有深有浅"""
    r = np.random.default_rng(3); y, x = np.mgrid[0:H, 0:W].astype(np.float32); P = 5.0
    a, b = np.sin(2 * np.pi * x / P), np.sin(2 * np.pi * y / P); weave = np.where(np.sin(np.pi * x / P) * np.sin(np.pi * y / P) > 0, a, b)
    n = np.asarray(Image.fromarray((r.random((H // 6 + 1, W // 6 + 1)) * 255).astype("uint8")).resize((W, H), 3), np.float32) / 255
    return weave * (.6 + .8 * n)
LINEN = linen()
def hole(e, r, blur=0):
    k = 4; m = Image.new("L", (W * k, H * k), 0); ImageDraw.Draw(m).rounded_rectangle((e * k, e * k, (W - e) * k - 1, (H - e) * k - 1), r * k, fill=255); m = m.resize((W, H), Image.LANCZOS); return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)) if blur else m, np.float32)[..., None] / 255
IN, SOFT = hole(EDGE, 26), hole(EDGE, 26, 9)
def card(im):
    a = np.asarray(im.convert("RGB"), np.float32); a = a * (.86 + .14 * SOFT)                      # 画面四周暗一点，像压进纸里
    out = PAPER * (1 - IN) + a * IN; lum = 1 + LINEN * .022; out = out * lum[..., None]
    g = np.linspace(1.015, .97, H)[:, None, None]; return Image.fromarray(np.clip(out * g, 0, 255).astype("uint8"))
def save(im, out, size=None, q=82): (im.resize(size, Image.LANCZOS) if size else im).save(out, "WEBP", quality=q, method=6)
if __name__ == "__main__":
    for p in pathlib.Path(sys.argv[1]).glob("[0-9]*.png"): save(card(Image.open(p)), dy / f"c{int(p.stem)}.webp", (315, 483), 82)
    for p in pathlib.Path(sys.argv[2]).glob("*.png"):
        im = Image.open(p)
        if p.stem in ("card", "wide"): save(im, root / "hall" / f"dy-{p.stem}.webp", (720, 540) if p.stem == "card" else (1120, 630), 84)
        elif p.stem == "back": save(card(im), dy / "back.webp", (315, 483), 82)
        else: save(im, dy / f"{p.stem}.webp", None, 80)
    print(sum(f.stat().st_size for f in dy.glob("*")) // 1024, "KB")
