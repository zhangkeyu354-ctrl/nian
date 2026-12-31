"""把渲染好的 PNG 转成网页用的 webp。
python convert.py 立绘目录 牌面目录 小件目录 台面目录 [输出目录]"""
import glob, os, sys
import numpy as np
from PIL import Image, ImageFilter
E, K, T, S, *o = sys.argv[1:]; O = o[0] if o else os.path.join(os.path.dirname(__file__), "../../apps/web/public/assets/ed")
name = lambda f: os.path.basename(f)[:-4]
def save(im, p, q=84): p = os.path.join(O, p + ".webp"); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, quality=q, method=6, alpha_quality=88)
def fit(im, w, h): return im.resize((w, h), Image.LANCZOS)
def cut(f, w, h, pad=.03):
    """按不透明的范围裁紧，再放进固定画幅，免得有的族显得特别小"""
    im = Image.open(f).convert("RGBA"); b = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox(); im = im.crop(b); k = min(w * (1 - 2 * pad) / im.width, h * (1 - 2 * pad) / im.height); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); out = Image.new("RGBA", (w, h)); out.paste(im, ((w - im.width) // 2, h - im.height - round(h * pad))); return out
ab = Image.open(os.path.join(K, "able.png")).convert("RGBA")
for f in sorted(glob.glob(E + "/*.png")):
    n = name(f); save(cut(f, 480, 560, .01), "e/" + n, 86); save(cut(f, 144, 168, .01), "e/" + n + "-s", 86)
    if n[0] in "ABC" and n != "B4" and len(n) == 2:  # 能力牌：把立绘放进拱窗
        c = ab.copy(); a = cut(f, 156, 176, 0); m = Image.new("L", (240, 360)); from PIL import ImageDraw; d = ImageDraw.Draw(m); d.ellipse((42, 42, 198, 198), fill=255); d.rectangle((42, 120, 198, 246), fill=255); L = Image.new("RGBA", (240, 360)); L.paste(a, (42, 68), a); al = np.minimum(np.array(L.getchannel("A")), np.array(m.resize((240, 360)))); L.putalpha(Image.fromarray(al)); sh = Image.new("RGBA", (240, 360), (0, 0, 0, 0)); sh.putalpha(Image.fromarray((np.minimum(np.array(L.getchannel("A").filter(ImageFilter.GaussianBlur(4)).transform((240, 360), Image.AFFINE, (1, 0, -3, 0, 1, -5))), np.array(m)) * .55).astype("uint8"))); c = Image.alpha_composite(Image.alpha_composite(c, sh), L); save(c, "k/a-" + n)
for f in glob.glob(K + "/*.png"):
    n = name(f)
    if n != "able": save(Image.open(f), "k/" + ("a-" + n if n[0] == "K" else n))
for f in glob.glob(T + "/*.png"): save(fit(Image.open(f), 144, 144), "t/" + name(f), 86)
for n in ("bg-p", "bg-l"): save(Image.open(os.path.join(S, n + ".png")).convert("RGB"), n, 80)
save(Image.open(os.path.join(S, "title.png")), "title", 90); save(Image.open(os.path.join(S, "river.png")), "river", 82)
r = np.random.default_rng(3); a = r.normal(0, 1, (160, 160)); F = np.fft.fft2(a); u = np.fft.fftfreq(160); k = np.hypot(*np.meshgrid(u, u)); g = np.real(np.fft.ifft2(F * (np.exp(-(k / .16) ** 2) + .5 * np.exp(-(k / .03) ** 2)))); g = (g - g.min()) / (g.max() - g.min()); im = Image.fromarray(np.stack([np.full_like(g, 255)] * 3 + [g * 42], -1).astype("uint8"), "RGBA"); save(im, "paper", 60)
n = [os.path.getsize(f) for f in glob.glob(O + "/**/*.webp", recursive=True)]; print(len(n), "张", sum(n) // 1024, "KB")
