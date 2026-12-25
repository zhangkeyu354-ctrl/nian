"""墙纸（约依印花：把几幅公有领域的动物版画整幅印成同色的图案）、牌背、牌纸。
用法：python paper.py 原图目录 输出目录"""
import io, math, pathlib, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
cache, out = map(pathlib.Path, sys.argv[1:3]); out.mkdir(parents=True, exist_ok=True)
D, C, B = "britishdogstheir00dalzrich", "ourcatsallaboutt00weir", "historyofbritish03will"
S = 1000  # 一个花回
# 书、页、转角、取景框（原图坐标）、印多高
PLATES = [((B, 372, 0), (330, 460, 1330, 1740), 330), ((C, 62, 0), (370, 570, 1810, 2520), 350), ((D, 14, -90), (300, 280, 2860, 1960), 235), ((B, 379, 0), (90, 380, 1540, 1960), 350), ((C, 39, 0), (150, 500, 1760, 2480), 345), ((D, 502, -90), (720, 90, 2900, 1560), 235)]
PLACE = [(250, 170), (750, 190), (250, 500), (750, 530), (250, 830), (750, 860)]
def fetch(key):
    bar, page, turn = key; f = cache / f"p-{bar[0]}{page}.png"
    if not f.exists(): cache.mkdir(parents=True, exist_ok=True); Image.open(io.BytesIO(urllib.request.urlopen(f"https://bhl-open-data.s3.amazonaws.com/images/{bar}/{bar}_{page:04d}.jp2").read())).convert("L").rotate(turn, expand=True).save(f)
    return Image.open(f)
def plate(key, box, tall):
    im = fetch(key).crop(box); im = im.resize((round(im.width * tall * 2 / im.height), tall * 2), Image.LANCZOS); g = np.asarray(im, float); ink = 1 - np.clip((g / np.percentile(g, 90) - .42) / .46, 0, 1); h, w = ink.shape
    y, x = np.mgrid[0:h, 0:w]; d = ((np.abs(x / w - .5) * 2) ** 3 + (np.abs(y / h - .5) * 2) ** 3) ** (1 / 3); return ink * np.clip((1.0 - d) / .12, 0, 1)
def wallpaper():
    k = 2; ink = np.zeros((S * k, S * k)); spots = [(500, 335), (0, 350), (500, 670), (0, 680), (500, 10), (0, 20)]
    for (key, box, tall), (x, y) in zip(PLATES, PLACE):
        p = plate(key, box, tall); h, w = p.shape; ys, xs = (np.arange(h) + y * k - h // 2) % (S * k), (np.arange(w) + x * k - w // 2) % (S * k); ink[np.ix_(ys, xs)] = np.maximum(ink[np.ix_(ys, xs)], p)
    orn = Image.new("L", (300, 300)); d = ImageDraw.Draw(orn)  # 空处的小花
    for i in range(8): a = i * math.pi / 4; r = 78 if i % 2 == 0 else 46; x, y = 150 + r * math.cos(a), 150 + r * math.sin(a); e = Image.new("L", (300, 300)); ImageDraw.Draw(e).ellipse((150 + r * .25, 150 - 11, 150 + r * 1.2, 150 + 11), fill=255); orn.paste(255, mask=e.rotate(-i * 45))
    d.ellipse((136, 136, 164, 164), fill=0); d.ellipse((141, 141, 159, 159), fill=255); o = np.asarray(orn.resize((130, 130), Image.LANCZOS), float) / 255
    for x, y in spots: ys, xs = (np.arange(130) + y * k - 65) % (S * k), (np.arange(130) + x * k - 65) % (S * k); ink[np.ix_(ys, xs)] = np.maximum(ink[np.ix_(ys, xs)], o)
    ink = np.asarray(Image.fromarray((ink * 255).astype("u1")).resize((S, S), Image.LANCZOS), float) / 255; a, b = np.array([70, 104, 90]), np.array([44, 74, 63]); rng = np.random.default_rng(1); weave = 1 + .012 * np.sin(np.arange(S) * math.pi)[None, :] + .012 * np.sin(np.arange(S) * math.pi)[:, None]
    Image.fromarray((((a + (b - a) * ink[..., None]) * weave[..., None]).clip(0, 255)).astype("u1")).save(out / "wall.png")
def back():
    """牌背：钞票那样的扭索纹，中间留一个椭圆，字由网页写"""
    k = 3; W, H = 336, 522; im = Image.new("RGB", (W * k, H * k), (33, 38, 58)); d = ImageDraw.Draw(im); cx, cy = W * k / 2, H * k / 2; t = np.linspace(0, 2 * math.pi, 2400); pale = (214, 200, 168)
    d.rounded_rectangle((12 * k, 12 * k, (W - 12) * k, (H - 12) * k), 14 * k, outline=pale, width=2 * k); d.rounded_rectangle((19 * k, 19 * k, (W - 19) * k, (H - 19) * k), 9 * k, outline=pale, width=k); field = Image.new("L", im.size); f = ImageDraw.Draw(field)
    for i in range(30):
        r = .30 + i * .042
        for s in (-1, 1): q = r * (1 + .075 * np.sin(18 * t + s * i * .42)); f.line([(cx + a, cy + b) for a, b in zip(W * k * .5 * q * np.cos(t), H * k * .5 * q * np.sin(t))], fill=255, width=round(.75 * k))
    clip = Image.new("L", im.size); ImageDraw.Draw(clip).rounded_rectangle((25 * k, 25 * k, (W - 25) * k, (H - 25) * k), 5 * k, fill=170); im.paste(pale, mask=Image.fromarray((np.asarray(field, float) * np.asarray(clip, float) / 255).astype("u1")))
    ow, oh = W * k * .25, H * k * .215; d.ellipse((cx - ow, cy - oh, cx + ow, cy + oh), fill=(33, 38, 58), outline=pale, width=2 * k); d.ellipse((cx - ow + 5 * k, cy - oh + 5 * k, cx + ow - 5 * k, cy + oh - 5 * k), outline=pale, width=k)
    im.resize((W, H), Image.LANCZOS).save(out / "back.png")
wallpaper(); back()
