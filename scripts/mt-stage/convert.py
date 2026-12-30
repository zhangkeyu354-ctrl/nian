"""把渲染出来的 png 压成网页用的 webp。python convert.py 渲染目录 [cards|frame|room]…；公用素材放 apps/web/public/assets/mt"""
import sys, os, glob; from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/mt"); src = sys.argv[1]
os.makedirs(D + "/c", exist_ok=True)
def save(i, name, q=86): i.save(f"{D}/{name}.webp", quality=q, method=6)
for f in glob.glob(src + "/*.png"):
    n = os.path.basename(f)[:-4]; i = Image.open(f)
    if n.split("-")[0] in ("BASE", "KS", "PIE", "RAINBOW"): save(i.convert("RGB"), "c/" + n, 84)
    elif n in ("pan-p", "pan-l"):
        w, h = i.size; a, b, c, d = (0, .292, 1, .520) if n == "pan-p" else (.255, .438, .755, .725); i = i.convert("RGBA").crop((int(a * w), int(b * h), int(c * w), int(d * h))); i.putalpha(i.getchannel("A").point(lambda v: max(0, int((v - 26) * 255 / 229)))); save(i, n)
    elif n.startswith(("band", "pin")): save(i.convert("RGBA"), n, 88)
    else: save(i.convert("RGB"), n)
