"""把渲染出来的 png 压成网页用的 webp：python3 convert.py 牌面目录 台面目录"""
import sys, os, glob; from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/mb"); os.makedirs(D + "/c", exist_ok=True)
def save(i, name, q, w=None): i = i if not w or i.width <= w else i.resize((w, round(i.height * w / i.width)), Image.LANCZOS); i.save(f"{D}/{name}.webp", quality=q, method=6)
WIDE = {"gem": 240, "bug": 420, "bug-off": 200, "heart": 220, "back": 420}
for f in sorted(glob.glob(sys.argv[1] + "/[0-9]*-?g.png")): n = os.path.basename(f)[:-4]; i = Image.open(f); save(i.convert("RGBA" if n.endswith("fg") else "RGB"), "c/" + n, 84, 720)
for f in sorted(glob.glob(sys.argv[2] + "/*.png")) if len(sys.argv) > 2 else []:
    n = os.path.basename(f)[:-4]; i = Image.open(f)
    if n.startswith("arena"): save(i.convert("RGB"), n, 82)
    elif n.startswith("pin"): save(i.convert("RGBA"), n, 90, 112)
    elif n == "back": save(i.convert("RGB"), n, 86, 420)
    else:
        i = i.convert("RGBA")
        if n in ("gem", "bug", "bug-off", "heart"): i = i.crop(i.getbbox())
        save(i, n, 90, WIDE.get(n, 560))
