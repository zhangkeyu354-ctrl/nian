"""把官方手提箱牌里的空箱子和三种汽水瓶抠成透明图：python3 scripts/ss-art/cutout.py（需要 Pillow、numpy、scipy）"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
A = "apps/web/public/assets/soda-smugglers/"
SRC = "art-originals/soda-smugglers/"  # 官方原图
OUT = 440
for n in (0,):
    im = Image.open(f"{SRC}suitcase-{n}.webp").convert("RGB")
    w, h = im.size
    a = np.asarray(im.filter(ImageFilter.MedianFilter(5))).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # 底色：淡紫到白，蓝不低于红、绿不高
    bg = (b > 150) & (r > 125) & (g > 105) & (b >= r - 6) & (r >= g - 8) & (b - g < 100)
    wall = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(wall)
    # 箱盖和箱底之间有缝，补一条线，别让底色漏进内衬
    sx, sy = w / 957, h / 623
    d.line([(128 * sx, 150 * sy), (150 * sx, 408 * sy)], fill=255, width=6)
    d.line([(815 * sx, 170 * sy), (790 * sx, 408 * sy)], fill=255, width=6)
    bg &= np.asarray(wall) == 0
    lab, _ = nd.label(bg)
    edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])) - {0}
    # 牌边有一圈框，淡紫框里外都算底
    for x, y in [(60, 200), (60, 60), (900, 250), (60, 580), (480, 600), (480, 48), (900, 500), (300, 590), (700, 590)]:
        v = lab[int(y * sy), int(x * sx)]
        if v: edge.add(v)
    keep = ~np.isin(lab, list(edge))
    keep = nd.binary_opening(keep, iterations=2)
    lab, k = nd.label(keep)
    size = nd.sum(keep, lab, range(1, k + 1))
    keep = nd.binary_fill_holes(lab == 1 + int(np.argmax(size)))
    keep = nd.binary_erosion(keep, iterations=1)
    al = Image.fromarray((keep * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.2))
    im.putalpha(al)
    box = (int(60 * sx), int(30 * sy), int(880 * sx), int(612 * sy))
    im = im.crop(box)
    im = im.resize((OUT, round(OUT * im.height / im.width)), Image.LANCZOS)
    im.save(f"{A}case-open.webp", quality=84, method=6)
    print(n, im.size)

# 三只露全身的瓶子，照轮廓描的多边形
BOTTLES = {
    "pow": (1, [(590,100),(594,95),(668,95),(676,99),(676,115),(668,121),(672,180),(675,245),(690,265),(705,290),(709,312),(712,400),(712,525),(705,538),(690,545),(620,547),(590,543),(575,535),(570,500),(568,400),(569,312),(574,290),(590,265),(597,245),(598,120),(590,115)]),
    "granny": (2, [(501,83),(566,83),(567,112),(569,165),(566,200),(570,250),(580,270),(595,292),(602,312),(603,400),(602,520),(596,550),(585,560),(560,567),(530,568),(490,563),(470,550),(462,520),(462,330),(465,300),(480,278),(497,255),(499,200),(501,150),(502,110)]),
    "gorilla": (3, [(580,40),(640,37),(656,40),(657,62),(668,67),(680,65),(684,60),(706,62),(712,75),(712,115),(706,130),(690,138),(668,140),(662,148),(672,165),(700,190),(722,215),(729,250),(735,400),(741,480),(744,560),(735,572),(700,585),(640,593),(570,590),(515,578),(498,565),(498,480),(506,380),(510,250),(515,225),(535,200),(565,175),(577,150),(580,110)]),
}
for name, (n, pts) in BOTTLES.items():
    im = Image.open(f"{SRC}suitcase-{n}.webp").convert("RGB")
    m = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(m)
    d.polygon(pts, fill=255)
    if name == "gorilla": d.ellipse((654, 84, 691, 117), fill=0)
    im.putalpha(m.filter(ImageFilter.GaussianBlur(1.4)))
    xs, ys = zip(*pts)
    im = im.crop((min(xs) - 3, min(ys) - 3, max(xs) + 4, max(ys) + 4))
    im = im.resize((round(im.width * .5), round(im.height * .5)), Image.LANCZOS)
    im.save(f"{A}bottle-{name}.webp", quality=86, method=6)
    print(name, im.size)
# 手牌用的官方牌面，原图 250 KB 一张，缩到够清楚就行
for n in range(4):
    im = Image.open(f"{SRC}suitcase-{n}.webp").convert("RGB")
    w, h = im.size
    im = im.crop((round(w * .015), round(h * .022), round(w * .982), round(h * .972))).resize((560, 356), Image.LANCZOS)
    im.save(f"{A}card-{n}.webp", quality=78, method=6)
