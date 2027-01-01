"""把 Codex 出的原图（640×960 牌面、512 头像、品红底道具）收进 assets/gd。用法：python3 -I import.py 原图目录 输出目录"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
src, out = Path(sys.argv[1]), Path(sys.argv[2])
save = lambda im, n: im.save(out / f"{n}.webp", quality=84, method=6)
for i in range(1, 9): save(Image.open(src / f"b{i}.webp").convert("RGB").resize((256, 256), Image.LANCZOS), f"b{i}")
# 牌面：米色底灌成平涂的颜色，裁出头和上身
BG = {"H": (238, 178, 60), "D": (240, 196, 92), "S": (150, 184, 196), "C": (178, 204, 168)}
TOP = {"joker-b": (30, 0, 610), "joker-s": (20, 0, 580)}
for n in [k + s for k in "jqk" for s in "SHCD"] + ["joker-b", "joker-s"]:
    im = Image.open(src / f"{n}.webp").convert("RGB"); w, h = im.size; bg = BG.get(n[-1]) if "joker" not in n else ((242, 190, 74) if n == "joker-b" else (196, 200, 196))
    flat = im.copy(); a = np.asarray(im).astype(int); key = (1, 254, 3)
    ImageDraw.Draw(flat).rectangle((0, 0, w - 1, 3), fill=tuple(int(v) for v in a[12, 12]))
    for x in range(4, w, 8): 
        if sum(abs(p - q) for p, q in zip(flat.getpixel((x, 1)), (249, 234, 209))) < 60: ImageDraw.floodfill(flat, (x, 1), key, thresh=46)
    for y in range(8, int(h * .68), 6):
        for x in (3, w - 4):
            if min(flat.getpixel((x, y))) > 185: ImageDraw.floodfill(flat, (x, y), key, thresh=46)
    m = (np.asarray(flat) == key).all(2); o = a.copy(); o[m] = np.clip(np.array(bg) + (a[m] - np.median(a[m], axis=0)) * .6, 0, 255)
    x, y, s = TOP.get(n, (6, 0, 628)); save(Image.fromarray(o.astype("uint8")).crop((x, y, x + s, y + round(s * 368 / 352))).resize((352, 368), Image.LANCZOS), n)
# 品红底抠掉，按主体大小摆正
T = [("egg", 320, .92), ("duck", 320, .92), ("gold", 480, .94), ("splat", 560, .98), ("splat2", 560, .98)] + [(f"t-{k}", 192, .98) for k in "poop tomato coffee flower slipper like".split()] + [(f"s-{k}", 288, .98) for k in ("poop", "tomato")] + [(f"e-{k}", 176, .98) for k in "laugh cry angry smug shock sleep beg cool".split()] + [(k, 440, .99) for k in "first wind gift resist win lose last".split()]
for n, size, fill in T:
    if not (src / f"{n}.webp").exists(): print("缺", n); continue
    a = np.asarray(Image.open(src / f"{n}.webp").convert("RGB")).astype(float); k = np.median(a[:20, :20].reshape(-1, 3), axis=0)
    sp = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]; al = 1 - np.clip((sp - 40) / (min(k[0], k[2]) - k[1] - 70), 0, 1)
    c = np.where(al[..., None] > .02, (a - k * (1 - al[..., None])) / np.maximum(al[..., None], .02), 0); c = np.clip(c, 0, 255)
    im = Image.fromarray(np.dstack([c, al * 255]).astype("uint8"), "RGBA"); box = im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox(); im = im.crop(box)
    r = size * fill / max(im.size); im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS); o = Image.new("RGBA", (size, size)); o.paste(im, ((size - im.width) // 2, (size - im.height) // 2)); save(o, n)
# 牌背；桌面切成九宫格用，只留木框和一小块布
save(Image.open(src / "back.webp").convert("RGB").resize((256, 364), Image.LANCZOS), "back")
for n in "lp": save(Image.open(src / f"table2-{n}.webp").convert("RGB").resize((1600, 900) if n == "l" else (900, 1600), Image.LANCZOS), f"table-{n}")
# 进门背景：横屏整张，竖屏只要上半截的景
if (src / "hall.webp").exists():
    save(Image.open(src / "hall.webp").convert("RGB").resize((1600, 900), Image.LANCZOS), "hall")
    save(Image.open(src / "hall-p.webp").convert("RGB").crop((0, 0, 1080, 950)).resize((900, 792), Image.LANCZOS), "hall-p")
