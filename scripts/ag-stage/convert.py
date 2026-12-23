"""渲染图转成网页用的 webp：python convert.py <渲染目录> <成品目录>"""
import sys, glob, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); name = lambda f: os.path.basename(f)[:-4]
for f in glob.glob(src + "/g/*.png"): Image.open(f).convert("RGB").save(f"{dst}/{name(f)}.webp", quality=82, method=6)
for f in glob.glob(src + "/t/*.png"): Image.open(f).save(f"{dst}/{name(f)}.webp", quality=86, alpha_quality=90, method=6)
fs = sorted(glob.glob(src + "/s/*.png")); S = 264; n = 7; W = Image.new("RGB", (n * S, -(-len(fs) // n) * S))
for i, f in enumerate(fs): W.paste(Image.open(f).convert("RGB").resize((S, S), Image.LANCZOS), (i % n * S, i // n * S))
W.save(f"{dst}/spaces.webp", quality=84, method=6)
# 行动格在大图里的次序，网页按它取
print("SPACES =", " ".join(name(f) for f in fs), "共", sum(os.path.getsize(f) for f in glob.glob(dst + "/*.webp")) // 1024, "KB")
