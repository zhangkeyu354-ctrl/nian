"""把渲染好的 PNG 压成网站用的 webp。用法：python pack.py 牌的目录 场景的目录"""
import pathlib, sys
from PIL import Image
root = pathlib.Path(__file__).parents[2] / "apps/web/public/assets"; fn = root / "fn"; fn.mkdir(exist_ok=True)
def save(p, out, size=None, q=82):
    im = Image.open(p); im = im.resize(size, Image.LANCZOS) if size else im; im.save(out, "WEBP", quality=q, method=6)
for p in pathlib.Path(sys.argv[1]).glob("[0-9]*.png"): save(p, fn / f"b{int(p.stem)}.webp", (315, 440), 80)
for p in pathlib.Path(sys.argv[2]).glob("*.png"):
    if p.stem in ("card", "wide"): save(p, root / "hall" / f"fn-{p.stem}.webp", (720, 540) if p.stem == "card" else (1120, 630), 86)
    else: save(p, fn / f"{p.stem}.webp", (315, 440) if p.stem == "back" else None, 80)
print(sum(f.stat().st_size for f in fn.glob("*")) // 1024, "KB")
