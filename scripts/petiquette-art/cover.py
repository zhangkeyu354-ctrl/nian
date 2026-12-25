"""大厅封面和开局前的海报：三张半身像并排，底色平涂，大字标题。
用法：python scripts/petiquette-art/cover.py 肖像目录 ZCOOLXiaoWei-Regular.ttf AbrilFatface-Regular.ttf"""
import pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
src, title, num = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
root = pathlib.Path(__file__).parents[2]; hall = root / "apps/web/public/assets/hall"; keep = root / "art-originals/petiquette"; keep.mkdir(parents=True, exist_ok=True)
CREAM, NAVY, GOLD = (250, 243, 226), (33, 38, 58), (226, 178, 84)
def bust(name, h, flip=False):
    im = Image.open(src / f"{name}.png").convert("RGBA"); im = im.crop(im.getbbox()); im = im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
def put(base, im, cx, bottom, edge=0):
    x, y = round(cx - im.width / 2), round(bottom - im.height)
    if edge:  # 剪纸一样的米色边，三个半身像叠着也分得开
        pad = edge * 2; a = Image.new("L", (im.width + pad * 2, im.height + pad * 2)); a.paste(im.getchannel("A"), (pad, pad)); a = a.filter(ImageFilter.GaussianBlur(edge * .7)).point(lambda v: min(255, max(0, (v - 26) * 14)))
        base.paste(CREAM, (x - pad, y - pad), a)
    base.alpha_composite(im, (max(0, x), max(0, y))) if x >= 0 else base.alpha_composite(im.crop((-x, 0, im.width, im.height)), (0, y))
def line(d, cx, y, text, font, fill, gap=0):
    w = sum(d.textlength(c, font=font) for c in text) + gap * (len(text) - 1); x = cx - w / 2
    for c in text: d.text((x, y), c, font=font, fill=fill, stroke_width=round(font.size * .012), stroke_fill=fill); x += d.textlength(c, font=font) + gap
def cover(W, H, wide):
    S = 2; w, h = W * S, H * S; im = Image.new("RGBA", (w, h), (35, 74, 61, 255)); d = ImageDraw.Draw(im); k = h / 1080
    # 每张肖像右边是裁齐的，靠后一张压住前一张，最后一张贴着画面边
    if wide: cx, r, ey = w * .68, h * .80, h * .22
    else: cx, r, ey = w * .5, h * .86, h * .30
    d.ellipse([cx - r, ey, cx + r, ey + r * 2], fill=(232, 176, 92, 255)); m = round(26 * k); d.rectangle([m, m, w - m, h - m], outline=GOLD, width=max(2, round(3 * k))); e = round(9 * k)
    hh = (790 if wide else 700) * k; cat, dog, bird = bust("cat-red", round(hh * .96)), bust("dog-blue", round(hh * 1.04)), bust("bird-yellow", round(hh * .94), True)
    right = w + round(6 * k); bx = right - bird.width / 2; dx = bx - (400 if wide else 372) * k; kx = dx - (405 if wide else 418) * k
    put(im, cat, kx, h, e); put(im, dog, dx, h, e); put(im, bird, bx, h, e)
    if wide:
        ft = ImageFont.truetype(title, round(240 * k)); line(d, 300 * k, 300 * k, "动物", ft, CREAM, round(14 * k)); line(d, 300 * k, 555 * k, "礼仪师", ImageFont.truetype(title, round(160 * k)), CREAM, round(6 * k))
    else: line(d, w / 2, 62 * k, "动物礼仪师", ImageFont.truetype(title, round(226 * k)), CREAM, round(18 * k))
    return im.convert("RGB")
for name, W, H, wide in (("card", 720, 540, False), ("wide", 1120, 630, True)):
    im = cover(W, H, wide); im.save(keep / f"pq-{name}.png"); im.resize((W, H), Image.LANCZOS).save(hall / f"pq-{name}.webp", quality=88, method=6)
# 海报：三个金框挂在墙上，框里的牌和游戏里一个样
frame = Image.open(root / "apps/web/public/assets/pq/frame.webp").convert("RGBA")
def framed(name, n, w):
    h = round(w * 1.553); r = round(w * .115); out = Image.new("RGBA", (w + 2 * r, h + 2 * r)); card = Image.new("RGBA", (w, h), (247, 239, 221, 255)); d = ImageDraw.Draw(card)
    d.rectangle([w * .045, w * .045, w * .955, h - w * .045], outline=(120, 118, 122), width=max(1, w // 110)); d.ellipse([w * .11, h * .13, w * .89, h * .73], fill=(223, 213, 186), outline=(184, 177, 160), width=max(1, w // 80))
    p = Image.open(src / f"{name}.png").convert("RGBA").resize((round(w * .92), round(w * 1.15)), Image.LANCZOS); a = np.array(p); q = a.shape[0]; a[..., 3] = (a[..., 3] * np.clip((q - np.arange(q)) / (q * .12), 0, 1)[:, None]).astype("u1"); card.alpha_composite(Image.fromarray(a), (round(w * .04), round(h * .04)))
    f = ImageFont.truetype(num, round(w * .37)); d.text((w / 2, h * .965), n, font=f, fill=NAVY, anchor="mb"); out.paste(card, (r, r)); e = 45
    for x0, x1, X0, X1 in ((0, e, 0, r), (e, 450 - e, r, w + r), (450 - e, 450, w + r, w + 2 * r)):
        for y0, y1, Y0, Y1 in ((0, e, 0, r), (e, 450 - e, r, h + r), (450 - e, 450, h + r, h + 2 * r)):
            if x0 == e and y0 == e: continue
            out.alpha_composite(frame.crop((x0, y0, x1, y1)).resize((X1 - X0, Y1 - Y0), Image.LANCZOS), (X0, Y0))
    return out
P = Image.new("RGBA", (1100, 760)); parts = [(framed("cat-red", "2", 250), 180, 112, 2.2), (framed("bird-yellow", "4", 250), 920, 128, -2), (framed("dog-blue", "3", 310), 550, 58, 0)]
for im, cx, y, rot in parts:
    im = im.rotate(rot, Image.BICUBIC, expand=True); sh = Image.new("RGBA", im.size, (8, 22, 17, 0)); sh.putalpha(im.getchannel("A").point(lambda v: v * 6 // 10)); big = Image.new("RGBA", P.size); big.alpha_composite(sh, (round(cx - im.width / 2) + 4, y + 16)); P.alpha_composite(big.filter(ImageFilter.GaussianBlur(11)))
    d = ImageDraw.Draw(P); half = im.width * .3; [d.line([(cx, 14), (cx + s * half, y + 12)], fill=(217, 180, 95, 255), width=3) for s in (-1, 1)]; d.ellipse([cx - 9, 6, cx + 9, 24], fill=(201, 150, 58, 255)); P.alpha_composite(im, (round(cx - im.width / 2), y))
P.save(root / "apps/web/public/assets/pq/poster.webp", quality=86, method=6)
