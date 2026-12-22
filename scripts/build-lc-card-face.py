"""买单：牌面底纹、毛边价格角和牌面字体。python scripts/build-lc-card-face.py [--fonts]
底纹全部由程序生成（斜向干笔刷、深浅两段颜料、亚麻纹），字体取自系统自带的思源黑体 / 思源宋体（OFL），只留牌面用到的字。"""
import re
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps/web/public/assets/lc"
W, H = 360, 600
# 每类：上段亮色、下段深色、笔触高光
TONES = {
    "veg": ("#a9bd48", "#839a2f", "#cfdc7c"), "meat": ("#f8b944", "#e88a26", "#ffdc86"), "fish": ("#8089ec", "#6c75e0", "#aeb5fb"),
    "wine": ("#5fa9a0", "#3a8784", "#97cfc5"), "burnt": ("#5a4d49", "#383030", "#7d6d66"), "coffee": ("#f7eedb", "#e6d5b5", "#fffaf0"),
    "cake": ("#f498ae", "#e07590", "#ffc6d2"), "act": ("#ae90d0", "#9470bc", "#ccb3e4"), "pay": ("#78b792", "#50956f", "#aeddbf"),
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
smooth = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
norm = lambda n: (n - n.min()) / (n.max() - n.min())


def field(rng, h, w, sy, sx):
    n = gaussian_filter(rng.standard_normal((h, w)), (sy, sx), mode="wrap")
    return n / n.std()


def streaks(rng, h, w, angle, along, across):
    """沿一个角度拉长的噪声，就是干笔刷的笔毛"""
    s = int(np.hypot(h, w)) + 40
    n = field(rng, s, s, across, along)
    t, (y, x) = np.radians(angle), np.mgrid[0:h, 0:w].astype(float)
    x, y = x - w / 2, y - h / 2
    return map_coordinates(n, [-x * np.sin(t) + y * np.cos(t) + s / 2, x * np.cos(t) + y * np.sin(t) + s / 2], order=1, mode="wrap")


def linen(h, w):
    y, x = np.mgrid[0:h, 0:w]
    return np.sin(x * np.pi / 1.5) * .5 + np.sin(y * np.pi / 1.5) * .5


def face(name, seed):
    rng = np.random.default_rng(seed)
    hi, lo, glint = map(rgb, TONES[name])
    y, x = np.mgrid[0:H, 0:W] / np.array([H, W]).reshape(2, 1, 1)
    bristle, fine, blot = streaks(rng, H, W, -52, 42, 1.5), streaks(rng, H, W, -52, 20, .8), field(rng, H, W, 26, 26)
    # 下段叠一层深色颜料，交界是毛的
    edge = y - .66 + (x - .5) * -.22 + bristle * .035 + blot * .03 + field(rng, H, W, 1.2, 1.2) * .014
    img = hi + (lo - hi) * smooth(edge, -.05, .06)[..., None]
    # 两道斜着扫过去的亮笔触
    d = x * .78 + y * 1.0
    sweep = np.exp(-((d - .62) / .17) ** 2) + .7 * np.exp(-((d - 1.32) / .13) ** 2)
    img += (glint - img) * (smooth(bristle * .8 + fine * .6 + sweep * 2.2 + blot * .25, 1.2, 3.8) * .52)[..., None]
    # 颜料堆在边角的地方更深
    rim = np.maximum(np.abs(x - .5), np.abs(y - .5)) * 2
    img *= (1 - .13 * smooth(rim + bristle * .03, .82, 1.02) + blot * .018 + fine * .014 + linen(H, W) * .022)[..., None]
    Image.fromarray(np.clip(img, 0, 255).astype("uint8")).save(OUT / f"face-{name}.webp", quality=80, method=6)


def corner():
    rng = np.random.default_rng(5)
    w, h = 260, 200
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot(x / w, y / h)
    rough = streaks(rng, h, w, -52, 18, 1.1) * .022 + field(rng, h, w, 1.3, 1.3) * .02 + field(rng, h, w, 9, 9) * .018
    a = 1 - smooth(r + rough, .87, .9)
    img = np.zeros((h, w, 4))
    img[..., :3] = rgb("#fbf6ea") * (1 + linen(h, w) * .012 + field(rng, h, w, 20, 20) * .008)[..., None]
    img[..., 3] = a * 255
    Image.fromarray(np.clip(img, 0, 255).astype("uint8")).save(OUT / "corner.webp", quality=88, method=6)


def fonts():
    from fontTools.subset import Options, Subsetter
    from fontTools.ttLib import TTFont
    from fontTools.varLib.instancer import instantiateVariableFont
    src = (ROOT / "packages/la-cuenta/src/cards.ts").read_text("utf8")
    names = "".join(sorted(set(re.findall(r"[\u4e00-\u9fff]", " ".join(re.findall(r'"([^"]+)"', src)))))) + "停售已付清免单"
    for file, out, chars in (("NotoSansSC-VF.ttf", "name", names + "买单" + "".join(re.findall(r'name: "([^"]+)", wall', (OUT.parents[2] / "src/lc/Faces.tsx").read_text(encoding="utf8")))), ("NotoSerifSC-VF.ttf", "num", "0123456789−€×？")):
        f = instantiateVariableFont(TTFont("C:/Windows/Fonts/" + file), {"wght": 900})
        o = Options(); o.flavor = "woff2"; o.layout_features = ["kern"]
        s = Subsetter(o); s.populate(text=chars); s.subset(f)
        f.flavor = "woff2"; f.save(OUT / f"{out}.woff2")


if __name__ == "__main__":
    for i, k in enumerate(TONES): face(k, 40 + i)
    corner()
    if "--fonts" in sys.argv: fonts()  # 改了菜名才需要重做
    for p in sorted(OUT.glob("face-*")) + [OUT / "corner.webp"] + sorted(OUT.glob("*.woff2")): print(p.name, p.stat().st_size // 1024, "KB")
