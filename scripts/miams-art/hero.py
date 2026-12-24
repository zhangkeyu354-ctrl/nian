"""把封面那只仓鼠描成矢量，去掉底色，存成 apps/web/public/assets/mi/hero.svg，开桌页当主图。
用法：python scripts/miams-art/hero.py（要 pillow、numpy、scipy、potracer）"""
import pathlib
import numpy as np
from PIL import Image
from potrace import Bitmap
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[2]
X, UP = 630, 1  # 左边空着的地方不要
im = Image.open(ROOT / "art-originals/miams/cover.webp").convert("RGB").crop((X, 0, 1920, 1080)); a = np.asarray(im).astype(int)
PAL = {"bg": (244, 162, 26), "plum": (72, 30, 44), "milk": (253, 232, 188), "red": (214, 54, 34), "leaf": (45, 106, 52)}
names = list(PAL); near = np.stack([((a - np.array(PAL[n])) ** 2).sum(2) for n in names]).argmin(0); is_ = lambda n: near == names.index(n)
body = nd.binary_fill_holes(nd.binary_opening(~is_("bg"), iterations=1)); H = body.shape[0]
pad = np.pad(body, ((0, 40), (0, 0)), mode="edge")  # 下边多描一截，免得贴边漏缝

def trace(mask, tiny=90):
    out = []
    for c in Bitmap(~mask).trace(turdsize=tiny, alphamax=1.1, opttolerance=.6):
        p = lambda q: f"{q.x:.0f} {q.y:.0f}"
        out.append("M" + p(c.start_point) + "".join(f"L{p(s.c)}L{p(s.end_point)}" if s.is_corner else f"C{p(s.c1)} {p(s.c2)} {p(s.end_point)}" for s in c.segments) + "Z")
    return "".join(out)

lay = lambda m: np.pad(nd.binary_opening(m & body, iterations=2), ((0, 40), (0, 0)), mode="edge")
full = [("#451c28", pad), ("#fbefd5", lay(~is_("plum"))), ("#d93a2b", lay(is_("red"))), ("#1f6b45", lay(is_("leaf"))), ("#f2a922", lay(is_("bg")))]
out = ROOT / "apps/web/public/assets/mi/hero.svg"
out.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {body.shape[1]} {H}">' + "".join(f'<path fill="{c}" fill-rule="evenodd" d="{trace(m)}"/>' for c, m in full) + "</svg>")
print(out.stat().st_size)
