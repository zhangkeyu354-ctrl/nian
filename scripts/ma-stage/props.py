"""魔法运动员立体赛道的立牌：从原版棋盘中间的插画抠出来，加一圈裁纸白边。
用法：python scripts/ma-stage/props.py（需要 pillow numpy scipy）。
后面加 tokens 会同时把选手纸板人转成 webp（tokens/*.webp），比原 PNG 省约八成流量。"""
import glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
art = root + "/apps/web/public/assets/magical-athlete/"
out = root + "/apps/web/src/ma/props/"
M, W, T, H = "boards/mild-mile.webp", "boards/wild-wilds.webp", "boards/second-wind/twisty-twirl.webp", "boards/second-wind/whirly-world.webp"
# 整条招牌: (棋盘图, 左, 上, 右, 下 —— 占整图的比例, 输出高度)
CUT = {
    "mild-sign": (M, .100, .335, .905, .690, 170), "wild-sign": (W, .100, .300, .890, .700, 170),
    "twisty-sign": (T, .120, .310, .899, .690, 170), "whirly-sign": (H, .126, .30, .895, .668, 170),
}
# 场内小立牌: 沿着图案轮廓从招牌上剪（多边形，占招牌宽高的百分比）, 输出高度
PIECE = {
    "mild-a": (210, [(0,0),(16.5,0),(16.5,45),(13.8,51),(13.7,66),(15.8,74),(15.5,84),(13.5,93),(11,98),(0,100)]),
    "mild-b": (210, [(84.3,15),(90,10),(100,0),(100,100),(87,99),(84,94),(83.4,86),(84.4,76),(85.4,68),(85,61),(84.3,54)]),
    "mild-c": (120, [(13.8,52),(16,50),(18.6,54),(21,58),(22.5,52),(25.7,55),(26,68),(25,75),(25.2,86),(24,91),(17.2,89),(16.8,76),(14,68)]),
    "wild-a": (220, [(0,0),(15.5,0),(17.8,14),(18.2,22),(19.5,24),(20.8,45),(22,68),(20.2,75),(20.8,88),(18.5,97),(0,100)]),
    "wild-b": (220, [(80.5,60),(80.3,30),(82,15),(100,0),(100,100),(82,99),(80,93),(79.8,80)]),
    "wild-c": (110, [(20.2,85),(21,68),(23,61),(26.4,60),(27.8,74),(29,85),(28,91),(21,91)]),
    "twisty-a": (230, [(0,0),(15,0),(15.4,38),(15.4,58),(16.2,75),(17,86),(16.2,97),(0,100)]),
    "twisty-b": (230, [(79,15),(100,0),(100,100),(81,99),(78.9,93),(79,50)]),
    "whirly-a": (220, [(0,20),(17.2,20),(17.2,88),(18.2,92),(17.6,98),(0,100)]),
    "whirly-b": (230, [(81.6,76),(84.2,62),(84.4,35),(100,0),(100,100),(82,99),(80,95),(79.9,90)]),
}
def cut(name, spec, poly=None, frame=None):
    f, l, t, r, b, h = spec
    im = Image.open(art + f).convert("RGB"); W, H = im.size
    im = im.crop((int(l*W), int(t*H), int(r*W), int(b*H)))
    k = max(1, round(420 / im.height)); im = im.resize((im.width*k, im.height*k), Image.LANCZOS)
    pad = Image.new('RGB', (im.width+48, im.height+48), (0, 0, 0)); pad.paste(im, (24, 24)); im = pad
    a = np.asarray(im).astype(int); dark = a.max(2) < 62
    lab, _ = nd.label(np.pad(dark, 1, constant_values=True)); bg = (lab == lab[0, 0])[1:-1, 1:-1]
    solid = ~bg
    if poly:
        x0, y0, x1, y1 = frame
        m = Image.new("L", im.size); ImageDraw.Draw(m).polygon([(x0 + (x1-x0)*x/100, y0 + (y1-y0)*y/100) for x, y in poly], fill=255)
        solid &= np.asarray(m.filter(ImageFilter.GaussianBlur(im.height/60))) > 127  # 剪刀剪出来的圆角
    lab, n = nd.label(nd.binary_dilation(solid, iterations=3)); 
    size = nd.sum(solid, lab, range(1, n+1)); keep = np.isin(lab, 1 + np.where(size > size.max()*.03)[0]) & solid
    line = nd.binary_dilation(keep, iterations=max(3, im.height//110))
    holes, n = nd.label(~line); size = nd.sum(~line, holes, range(1, n+1))
    line |= np.isin(holes, 1 + np.where(size < line.size*.012)[0])
    edge = nd.binary_dilation(line, iterations=max(6, im.height//46))
    rgb = np.where(keep[..., None], a, np.where(line[..., None], (16, 14, 22), (255, 250, 236)))
    rgba = np.dstack([rgb, edge*255]).astype("uint8")
    o = Image.fromarray(rgba); box = o.getbbox(); o = o.crop(box); o = o.resize((o.width*h//o.height, h), Image.LANCZOS)
    o.save(out + name + ".webp", quality=84, method=6); return box
os.makedirs(out, exist_ok=True)
if __name__ == "__main__":
    frame = {k.split("-")[0]: cut(k, v) for k, v in CUT.items()}
    for k, (h, poly) in PIECE.items(): cut(k, (*CUT[k.split("-")[0] + "-sign"][:5], h), poly, frame[k.split("-")[0]])
    import sys
    n = 0
    for f in sorted(glob.glob(art + "tokens/*.png")) if "tokens" in sys.argv else []:
        w = f[:-3] + "webp"; Image.open(f).convert("RGBA").save(w, quality=88, method=6); n += os.path.getsize(w)
    print("tokens", n)
