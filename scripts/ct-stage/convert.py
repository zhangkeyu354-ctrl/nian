"""把渲染出来的 png 压成网页用的 webp：python3 convert.py 渲染目录 牌面目录"""
import sys, os, glob, math, numpy as np
from PIL import Image, ImageDraw
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/ct"); os.makedirs(D, exist_ok=True); A, B = sys.argv[1:3]
def save(i, n, q=86, w=None):
    if w and i.width > w: i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
    i.save(f"{D}/{n}.webp", quality=q, method=6)
def shade(i):
    """影子层：四周那层雾一样的灰去掉，只留真正的影子，靠画面边上淡出去"""
    a = np.asarray(i.convert("RGBA")).astype(np.float32); al = a[..., 3] / 255; dark = a[..., :3].max(-1) < 26; h, w = al.shape; y, x = np.mgrid[0:h, 0:w]; edge = np.clip(np.minimum(np.minimum(x, w - 1 - x) / (w * .16), np.minimum(y, h - 1 - y) / (h * .12)), 0, 1); s = np.clip((al - .30) / .70, 0, 1) * .62 * edge
    a[..., 3] = np.where(dark & (al < .97), s, al) * 255; return Image.fromarray(a.astype(np.uint8))
for f in sorted(glob.glob(A + "/*.png")):
    n = os.path.basename(f)[:-4]; k = n.split("-")[0]
    if k in ("forest", "pasture", "fields", "hills", "mountain", "desert"): save(Image.open(f).convert("RGBA"), n, 88)
    elif k in ("settlement", "city", "robber", "token") or k.startswith("road"): save(shade(Image.open(f)), n, 90)
    elif k in ("wood", "brick", "wool", "wheat", "ore") : save(Image.open(f).convert("RGBA"), n, 90, 224)
    elif k.startswith("pier"): save(Image.open(f).convert("RGBA"), n, 86)
# 海上的小帆船：蓝帆、红帆各一艘，影子不要
for i, n in enumerate(("ship1-red", "ship2-blue")):
    a = np.asarray(Image.open(f"{A}/{n}.png").convert("RGBA")).astype(np.float32); d = (a[..., :3].max(-1) < 26) & (a[..., 3] < 247); a[..., 3] = np.where(d, 0, a[..., 3]); save(Image.fromarray(a.astype(np.uint8)), f"boat{i}", 88, 200)
for kind in "ab":
    fs = [[f"{A}/die{kind}{n}-{i:02d}.png" for i in range(18)] for n in range(1, 7)]
    if not all(os.path.exists(f) for r in fs for f in r): print("骰子还没画全", kind); continue
    w, h = Image.open(fs[0][0]).size; s = Image.new("RGBA", (w * 18, h * 6))
    for y, r in enumerate(fs):
        for x, f in enumerate(r): s.paste(Image.open(f).convert("RGBA"), (x * w, y * h))
    save(s, "die" + kind, 88)
sails = [f"{A}/sail-{i:02d}.png" for i in range(12)]
if all(map(os.path.exists, sails)):
    w, h = Image.open(sails[0]).size; s = Image.new("RGBA", (w * 12, h)); [s.paste(Image.open(f).convert("RGBA"), (i * w, 0)) for i, f in enumerate(sails)]; save(s, "sails", 86, 12 * 200)
for f in glob.glob(B + "/dev-*.png"): save(Image.open(f).convert("RGB"), os.path.basename(f)[:-4], 86, 480)
# 发展牌背面：罗盘和六边形
S = 4; W, H = 240 * S, 320 * S; c = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(c); d.rounded_rectangle((0, 0, W - 1, H - 1), 20 * S, "#fbf0d2"); d.rounded_rectangle((11 * S, 11 * S, W - 11 * S, H - 11 * S), 13 * S, "#155a6e"); hexa = lambda x, y, r, a=30: [(x + r * math.cos(math.radians(a + i * 60)), y + r * math.sin(math.radians(a + i * 60))) for i in range(6)]
for i in range(-1, 9):
    for j in range(-1, 12): x = (i * 40 + (20 if j % 2 else 0)) * S; y = j * 34.6 * S; d.polygon(hexa(x, y, 19 * S), outline="#1d6b80", width=2 * S)
d.rounded_rectangle((5 * S, 5 * S, W - 5 * S, H - 5 * S), 16 * S, outline="#fbf0d2", width=7 * S); d.rounded_rectangle((16 * S, 16 * S, W - 16 * S, H - 16 * S), 10 * S, outline="#e2b04a", width=2 * S)
x, y = W / 2, H / 2; d.polygon(hexa(x, y, 74 * S), fill="#fbf0d2"); d.polygon(hexa(x, y, 65 * S), fill="#c8431f"); d.polygon(hexa(x, y, 60 * S), outline="#f3cf7c", width=2 * S)
for k in range(8):
    a = math.radians(k * 45); r = (48 if k % 2 == 0 else 27) * S; q = 11 * S
    for s, col in ((-1, "#fbf0d2"), (1, "#e2b04a")): d.polygon([(x, y), (x + math.cos(a) * r, y + math.sin(a) * r), (x + math.cos(a + s * .785) * q, y + math.sin(a + s * .785) * q)], fill=col)
d.ellipse((x - 5 * S, y - 5 * S, x + 5 * S, y + 5 * S), fill="#155a6e"); m = Image.new("L", (W, H), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, W - 1, H - 1), 20 * S, 255); c.putalpha(m); save(c.resize((240, 320), Image.LANCZOS), "dev-back", 92)
