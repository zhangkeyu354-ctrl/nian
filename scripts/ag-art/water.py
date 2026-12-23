"""灌溉扩展的小图。
用法：python3 scripts/ag-art/water.py <扩展规则书.pdf> <指南.pdf> <open-agricola-assets/assets 目录>
磨坊牌的画、苹果、酒瓶和水渠裁自官方规则书；格子和农场上的画用原版行动格拼出来。版权归原出版方和画师，见 docs/agricola/资料与裁定.md。"""
import math, os, subprocess, sys, tempfile
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFilter
EXP, GUIDE, SRC = sys.argv[1:4]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/agricola"); tmp = tempfile.mkdtemp()
def page(pdf, n):
    root = f"{tmp}/{os.path.basename(pdf)}-{n}"; subprocess.run(["pdfimages", "-j", "-f", str(n), "-l", str(n), pdf, root], check=True); return Image.open(root + "-000.jpg").convert("RGB")
def cut(im, box, seed=(1, 1), tol=26, up=3):
    """抠掉四周的底色，只留中间那个东西。"""
    p = im.crop(box); p = p.resize((p.width * up, p.height * up), Image.LANCZOS); a = cv2.cvtColor(np.array(p), cv2.COLOR_RGB2BGR); mask = np.zeros((a.shape[0] + 2, a.shape[1] + 2), np.uint8)
    h, w = a.shape[:2]
    for x, y in [(1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2), (w // 2, 1), (1, h // 2), (w - 2, h // 2)]: cv2.floodFill(a.copy(), mask, (x, y), 0, (tol,) * 3, (tol,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | cv2.FLOODFILL_FIXED_RANGE | (255 << 8))
    n, lab, stat, _ = cv2.connectedComponentsWithStats(255 - mask[1:-1, 1:-1]); alpha = Image.fromarray(((lab == 1 + stat[1:, 4].argmax()) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4)); p.putalpha(alpha); return p.crop(p.getbbox())
def bit(p, name, size=96): p.thumbnail((size, size), Image.LANCZOS); p.save(f"{OUT}/bit/{name}.webp", quality=92)

# 苹果和酒瓶
bit(cut(page(EXP, 21), (986, 157, 1040, 210)), "fruit"); bit(cut(page(EXP, 24), (396, 115, 442, 177)), "cider")
# 一段水渠：横的，两头是尖的，尖角交给页面裁
c = page(EXP, 21).crop((574, 668, 690, 702)); c.resize((232, 68), Image.LANCZOS).save(f"{OUT}/canal.webp", quality=88)

# 磨坊牌的画：盖住左上角的号码和右上角的费用
M = 1654 / 1000
CARDS = {"Brine": (41, 731, 915), "Grain": (42, 750, 77), "Common": (42, 750, 404), "Pug": (42, 750, 738), "Wood": (42, 750, 1071), "Fiber": (43, 731, 166), "Furrow": (43, 731, 853), "Orchard": (44, 750, 424), "Cider": (44, 750, 798), "Drainage": (44, 750, 1096)}
for name, (n, x, y) in CARDS.items():
    p = page(GUIDE, n).crop(tuple(round(v * M) for v in (x + 2, y + 2, x + 141, y + 85))); a = cv2.cvtColor(np.array(p), cv2.COLOR_RGB2BGR); h, w = a.shape[:2]; mask = np.zeros((h, w), np.uint8)
    cv2.fillPoly(mask, [np.array([(int(w * .69), 0), (w, 0), (w, int(h * .47)), (int(w * .76), int(h * .47))])], 255); mask[int(h * .93):, int(w * .7):] = 255
    a = cv2.inpaint(a, mask, 7, cv2.INPAINT_TELEA); p = Image.fromarray(cv2.cvtColor(a, cv2.COLOR_BGR2RGB)); tag = Image.new("L", p.size, 0); ImageDraw.Draw(tag).polygon([(-20, -20), (int(w * .4), -20), (int(w * .33), int(h * .33)), (-20, int(h * .33))], fill=255); p.paste((44, 47, 26), (0, 0), tag.filter(ImageFilter.GaussianBlur(5))); cw = int(h * 1.15 * 1.1)
    p.crop((int(w * .06), 0, min(w, int(w * .06) + cw), h)).resize((300, 261), Image.LANCZOS).save(f"{OUT}/card/water-Mill_{name}.webp", quality=88)

# 行动格：接着原来那张大图的格子尺寸，横排 5 格：副业、灌溉、水果种子、果园、挖渠
W, H = 240, 160; old = Image.open(OUT + "/spaces.webp").convert("RGB"); cell = lambda i: old.crop((i % 6 * W, i // 6 * H, i % 6 * W + W, i // 6 * H + H)).copy()
BLUE, EDGE, DARK, FOAM = (28, 158, 232), (120, 211, 247), (62, 110, 40), (225, 245, 255)
def stream(im, pts, width):
    k = 3; big = im.resize((im.width * k, im.height * k), Image.LANCZOS); d = ImageDraw.Draw(big); path = [(x * k, y * k) for x, y in pts]
    for color, w in ((DARK, width + 7), (EDGE, width + 3), (BLUE, width)):
        d.line(path, fill=color, width=round(w * k), joint="curve")
        for x, y in path[1:-1]: r = w * k / 2; d.ellipse((x - r, y - r, x + r, y + r), fill=color)
    for (x0, y0), (x1, y1) in zip(path, path[1:]):
        n = max(1, int(math.hypot(x1 - x0, y1 - y0) / (30 * k)))
        for i in range(n):
            t = (i + .5) / n; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t; r = width * k * .22; d.arc((x - r * 2, y - r, x + r * 2, y + r), 200, 340, fill=FOAM, width=k)
    return big.resize(im.size, Image.LANCZOS)
def recolor(im, sheet_hue):
    a = cv2.cvtColor(np.array(im), cv2.COLOR_RGB2HSV); m = (a[..., 0] > 8) & (a[..., 0] < 21) & (a[..., 1] > 135) & (a[..., 2] > 165); a[m, 0] = sheet_hue; a[m, 1] = 215; a[m, 2] = np.clip(a[m, 2].astype(int) - 25, 0, 255); return Image.fromarray(cv2.cvtColor(a, cv2.COLOR_HSV2RGB))
def apples(im, box, n, seed, r=3.2):
    """只点在树冠上。"""
    k = 3; rng = np.random.default_rng(seed); a = np.array(im.convert("RGB")).astype(int); al = np.array(im.split()[3]) if im.mode == "RGBA" else None; big = im.resize((im.width * k, im.height * k), Image.LANCZOS); d = ImageDraw.Draw(big); put = []
    for _ in range(6000):
        if len(put) >= n: break
        x, y = int(rng.integers(box[0], box[2])), int(rng.integers(box[1], box[3])); R, G, B = a[y, x]
        if al is not None and al[y, x] < 250 or not (90 < G < 175 and G > R * 1.35 and B < 80) or any(math.hypot(x - u, y - v) < r * 3.6 for u, v in put): continue
        put.append((x, y)); X, Y, q = x * k, y * k, r * k; d.ellipse((X - q, Y - q, X + q, Y + q), fill=(214, 45, 32), outline=(110, 18, 14), width=k - 1); d.ellipse((X - q * .5, Y - q * .6, X, Y - q * .1), fill=(255, 170, 150))
    return big.resize(im.size, Image.LANCZOS)
field, grass, fence, oven = cell(3), cell(2), cell(16), cell(18)
side = Image.new("RGB", (W, H), (140, 198, 63)); side.paste(oven.crop((140, 0, 240, 160)), (128, 0)); logs = cut(fence, (70, 62, 112, 102), tol=34); logs.thumbnail((76, 76), Image.LANCZOS); side.paste(logs, (34, 56), logs)
irrigation = stream(field, [(W, 78), (150, 78), (96, 78), (96, -4)], 17); irrigation = stream(irrigation, [(96, 78), (0, 78)], 17); irrigation = stream(irrigation, [(176, 80), (176, 164)], 17); irrigation = stream(irrigation, [(W, 78), (90, 78)], 17)
trench = stream(cell(5).transpose(Image.FLIP_LEFT_RIGHT), [(246, 28), (190, 34), (140, 62), (66, 72), (-6, 64)], 24)
cells = [side, irrigation, recolor(cell(22), 1), apples(cell(10), (0, 0, W, H), 26, 4), trench]
s = Image.new("RGB", (W * 5, H))
for i, im in enumerate(cells): s.paste(im, (i * W, 0))
s.save(OUT + "/water-spaces.webp", quality=86, method=5)

# 农场上的果树和磨坊
wood = Image.open(os.path.join(SRC, "revised/left_4p.png")).convert("RGB")
tree = wood.crop((33, 23, 78, 64)).resize((135, 123), Image.LANCZOS).convert("RGBA"); m = Image.new("L", tree.size, 0); ImageDraw.Draw(m).ellipse((4, 3, 131, 119), fill=255); tree.putalpha(m.filter(ImageFilter.GaussianBlur(1)))
fruit = apples(tree, (18, 16, 118, 104), 8, 7, 6); fruit.putalpha(tree.split()[3]); tree.save(OUT + "/bit/tree.webp", quality=90); fruit.save(OUT + "/bit/tree-fruit.webp", quality=90)
house = cut(cell(18), (142, 26, 240, 136), tol=40, up=2); house.thumbnail((174, 230), Image.LANCZOS)
k = 3; mill = Image.new("RGBA", (220 * k, 246 * k)); mill.alpha_composite(house.resize((house.width * k, house.height * k), Image.LANCZOS), (46 * k, 0)); d = ImageDraw.Draw(mill); X, Y, R = 52 * k, (house.height - 44) * k, 44 * k
for w, color in ((15, (58, 34, 16)), (8, (150, 98, 48))):
    d.ellipse((X - R, Y - R, X + R, Y + R), outline=color, width=w * k); [d.line((X - R * math.cos(i * math.pi / 4), Y - R * math.sin(i * math.pi / 4), X + R * math.cos(i * math.pi / 4), Y + R * math.sin(i * math.pi / 4)), fill=color, width=(w - 2) * k) for i in range(4)]
d.ellipse((X - 9 * k, Y - 9 * k, X + 9 * k, Y + 9 * k), fill=(58, 34, 16)); mill = mill.resize((220, 246), Image.LANCZOS); mill = mill.crop(mill.getbbox()); mill.thumbnail((140, 140), Image.LANCZOS); mill.save(OUT + "/bit/mill.webp", quality=90)
