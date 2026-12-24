"""把 art-originals/soda-smugglers/ 里的插画原稿切成网页用的图。需要 Pillow。原稿由 cast/render.ts 画出来。
角色原稿是 3 列 3 行：装镇定、心虚、得意 / 被抓、警长、警长得意 / 搭在箱子上的两只手、警长的两只手。"""
import os
import sys
from multiprocessing import Pool
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(os.environ.get("SS_SRC") or ROOT / "art-originals/soda-smugglers")
OUT = ROOT / "apps/web/public/assets/soda-smugglers"
CAST = ["lynx", "fox", "frog", "raccoon", "rabbit", "bear", "pig", "duck"]
CELLS = ["calm", "sweat", "smug", "caught", "guard", "guard-smug", "hands", "guard-hands"]
W, H = 480, 510


def cast(name):
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    w, h = im.width // 3, im.height // 3
    (OUT / "cast").mkdir(exist_ok=True)
    for k, cell in enumerate(CELLS):
        x, y = k % 3 * w, k // 3 * h
        im.crop((x, y, x + w, y + h)).resize((W, H), Image.LANCZOS).save(OUT / f"cast/{name}-{cell}.webp", quality=88, method=4)


def flat(name, size, q=80):
    im = Image.open(SRC / f"{name}.png").convert("RGB").resize(size, Image.LANCZOS)
    im.save(OUT / f"{name}.webp", quality=q, method=6)


if __name__ == "__main__":
    pick = sys.argv[1:] or [p.stem for p in SRC.glob("*.png")]
    with Pool() as pool:
        pool.map(cast, [x for x in pick if x in CAST])
    for n in [x for x in pick if x not in CAST]:
        if n.startswith("hall-"):
            flat(n, (900, 1350) if n.endswith("tall") else (1500, 1000))
        elif n == "desk":
            flat(n, (1100, 550))
        elif n in ("belt", "props"):
            im = Image.open(SRC / f"{n}.png").convert("RGBA")
            w = 1000 if n == "belt" else 730
            im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(OUT / f"{n}.webp", quality=86, method=6)
