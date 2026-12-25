"""渲染好的大图转成网页用的 webp。用法：python convert.py 渲染目录"""
import sys, pathlib; from PIL import Image, ImageEnhance
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/bb"; out.mkdir(parents=True, exist_ok=True)
def save(n, size, q=88, keep=True, light=1.0):
    m = Image.open(src / f"{n}.png").convert("RGBA" if keep else "RGB").resize(size, Image.LANCZOS)
    if light != 1: a = m.getchannel("A") if keep else None; m = ImageEnhance.Brightness(m.convert("RGB")).enhance(light); m = m.convert("RGBA") if keep else m; keep and m.putalpha(a)
    m.save(out / f"{n}.webp", quality=q, method=6)
for f in sorted(src.glob("*.png")):
    n = f.stem
    if n[:2] == "w-": save(n, (120, 288), 90)
    elif n[:2] == "s-": save(n, (120, 197), 90)
    elif n[0] in "gh" and n[1:2].isdigit() or n in ("gY", "double", "nano", "oxygen", "heart", "bang", "cutter"): save(n, (240, 240))
    elif n[:4] == "puff": save(n, (300, 300), 84)
for n, s, q, k, l in (("needle", (64, 320), 92, 1, 1), ("plier-l", (182, 420), 90, 1, 1), ("plier-r", (182, 420), 90, 1, 1), ("dial", (400, 400), 90, 1, 1), ("panel", (1100, 440), 88, 1, 1), ("tag", (420, 320), 88, 1, 1), ("bench-p", (860, 1500), 74, 0, 1), ("bench-l", (1500, 860), 74, 0, 1), ("rail", (1200, 108), 88, 1, 1.25), ("dossier", (900, 1100), 84, 1, 1.12), ("bomb", (1000, 860), 90, 1, 1)): save(n, s, q, bool(k), l)
for f in sorted(src.glob("u-*.png")):  # 界面零件：两倍图，九宫格用
    m = Image.open(f).convert("RGBA"); a = m.getchannel("A")
    if "key-y" in f.stem: m = ImageEnhance.Color(m.convert("RGB")).enhance(1.45); m.putalpha(a)  # 渲染会把黄色压灰，补回来
    m.save(out / f"{f.stem}.webp", quality=90 if "key" in f.stem else 86, method=6)
print(len(list(out.glob("*.webp"))), "张", sum(f.stat().st_size for f in out.glob("*.webp")) // 1024, "KB")
