"""把版画原图裁成网页用的 webp。用法：python scripts/rose-prints.py <原图目录>"""
import sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np

src, out = sys.argv[1], "apps/web/public/assets/rose/"


def load(name):
    for g in ("", "a", "b", "c"):
        p = os.path.join(src, g, name + ".png")
        if os.path.exists(p):
            return Image.open(p).convert("RGB")
    raise SystemExit("缺少 " + name)


def save(im, name, q=80):
    im.save(out + name + ".webp", quality=q, method=6)
    print(name, im.size, os.path.getsize(out + name + ".webp") // 1024, "KB")


def cutout(im, size):
    """去掉四周的纯墨色底，边缘留抗锯齿"""
    a = np.asarray(im).astype(int)
    bg = np.median(np.concatenate([a[:12].reshape(-1, 3), a[-12:].reshape(-1, 3)]), axis=0)
    far = (np.abs(a - bg).sum(2) > 60).astype("uint8") * 255
    pad = Image.new("L", (im.width + 2, im.height + 2), 0)
    pad.paste(Image.fromarray(far).filter(ImageFilter.MaxFilter(5)), (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    m = pad.point(lambda v: 0 if v == 128 else 255).crop((1, 1, im.width + 1, im.height + 1))
    m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    im = im.convert("RGBA")
    im.putalpha(m)
    im = im.crop(m.point(lambda v: 255 if v > 90 else 0).getbbox())
    s = max(im.size)
    sq = Image.new("RGBA", (s, s))
    sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    return sq.resize((size, size), Image.LANCZOS)


for n in ["rose", "bishop", "believer", "great", "twin", "dark", "ghost", "back"]:
    save(load(n).resize((600, 900), Image.LANCZOS), n, 66)
save(load("key").resize((1440, 960), Image.LANCZOS), "key", 68)
save(load("table").resize((1440, 960), Image.LANCZOS), "table", 62)
save(load("tall").resize((800, 1200), Image.LANCZOS), "tall", 62)
save(cutout(load("coin"), 320), "coin", 84)
save(cutout(load("crystal"), 360), "crystal", 84)

# 标题字：按离底色的远近取透明度
t = load("title")
a = np.asarray(t).astype(float)
bg = np.median(a[:20].reshape(-1, 3), axis=0)
alpha = np.clip((np.abs(a - bg).sum(2) - 40) / 90, 0, 1)
t = t.convert("RGBA")
t.putalpha(Image.fromarray((alpha * 255).astype("uint8")))
t = t.crop(Image.fromarray(((alpha > 0.5) * 255).astype("uint8")).getbbox())
save(t.resize((1200, round(1200 * t.height / t.width)), Image.LANCZOS), "title", 84)

# 十枚宾客面具：按行列找出每个圆的外接框
sheet = load("masks")
a = np.asarray(sheet).astype(int)
bg = np.median(a[:8].reshape(-1, 3), axis=0)
on = np.abs(a - bg).sum(2) > 70


def span(v):
    i = np.where(v)[0]
    return i[0], i[-1] + 1


# 相邻的圆可能碰到，所以每行只量首尾，再五等分圆心
k = 0
half = sheet.height // 2
for top in (0, half):
    y0, y1 = span(on[top : top + half].mean(1) > 0.02)
    x0, x1 = span(on[top : top + half].mean(0) > 0.02)
    r, cy = (y1 - y0) / 2, top + (y0 + y1) / 2
    for j in range(5):
        cx = x0 + r + (x1 - x0 - 2 * r) * j / 4
        im = sheet.crop(tuple(int(round(v)) for v in (cx - r, cy - r, cx + r, cy + r)))
        save(im.resize((220, 220), Image.LANCZOS), "mask" + str(k), 80)
        k += 1
assert k == 10, k

# 牌背中心的蔷薇，用作“花已安全”的徽记
b = load("back")
r = b.width * 0.2
im = b.crop(tuple(int(v) for v in (b.width / 2 - r, b.height / 2 - r, b.width / 2 + r, b.height / 2 + r))).resize((120, 120), Image.LANCZOS)
m = Image.new("L", (480, 480), 0)
ImageDraw.Draw(m).ellipse((4, 4, 475, 475), fill=255)
im.putalpha(m.resize((120, 120), Image.LANCZOS))
save(im, "bloom", 84)

rng = np.random.default_rng(27)
g = np.clip(rng.normal(128, 26, (256, 256)), 0, 255).astype("uint8")
save(Image.fromarray(g), "grain", 40)
