"""把渲染好的图加上阴影、压成网页用的 webp。python pack.py 渲染目录
阴影、对比度直接做进图里，手机不用实时算。"""
import sys, pathlib
from PIL import Image, ImageEnhance, ImageFilter
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/hg"; out.mkdir(parents=True, exist_ok=True)
def rich(im, c, s):
    a = im.getchannel("A"); rgb = ImageEnhance.Color(ImageEnhance.Contrast(im.convert("RGB")).enhance(c)).enhance(s); rgb.putalpha(a); return rgb
def shade(im, near, far, col=(98, 57, 8)):
    """贴着的一圈暗边，加一片往右下散开的影子"""
    w = im.width; base = Image.new("RGBA", im.size); a = im.getchannel("A")
    for dx, dy, blur, k in ((w * .008, w * .014, w * .008, near), (w * .016, w * .03, w * .022, far)):
        m = Image.new("L", im.size); m.paste(a, (round(dx), round(dy))); m = m.filter(ImageFilter.GaussianBlur(blur)).point(lambda v: int(v * k)); layer = Image.new("RGBA", im.size, (*col, 0)); layer.putalpha(m); base = Image.alpha_composite(base, layer)
    return Image.alpha_composite(base, im)
def save(im, name, q=84, cap=40_000):
    while True:
        im.save(out / f"{name}.webp", quality=q, method=6); n = (out / f"{name}.webp").stat().st_size
        if n <= cap or q < 60: break
        q -= 4
    return n
total = {}
for f in sorted(src.glob("*.png")):
    n = f.stem; im = Image.open(f).convert("RGBA")
    if n.startswith("bell-"): im = rich(im, 1.18, 1.12).resize((480, 480), Image.LANCZOS)
    elif n in ("banana", "strawberry", "lime", "plum"): im = shade(rich(im, 1.12, 1.09), .34, .2).resize((300, 300), Image.LANCZOS)
    elif n.startswith(("table", "end", "cover")): continue
    else: im = shade(rich(im, 1.08, 1.05), .3, .18); im = im.resize((340, round(340 * im.height / im.width)), Image.LANCZOS)
    k = "clown" if n.startswith("clown") else "band" if "-" in n and n[0] != "b" or n.startswith("banana-") else "bell" if n.startswith("bell") else "animal"; total[k] = total.get(k, 0) + save(im, n)
print({k: f"{v // 1024}KB" for k, v in total.items()})
