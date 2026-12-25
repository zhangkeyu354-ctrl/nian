"""渲染好的大图转成网页用的 webp。用法：python convert.py 渲染目录"""
import sys, pathlib; from PIL import Image
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/tg"; out.mkdir(parents=True, exist_ok=True)
def save(n, size, q=86, keep=True, name=None): Image.open(src / f"{n}.png").convert("RGBA" if keep else "RGB").resize(size, Image.LANCZOS).save(out / f"{name or n}.webp", quality=q, method=6)
for f in sorted(src.glob("*.png")):
    k = f.stem
    if k[0] in "ps" and k[1:].isdigit(): save(k, (264, 290))
    elif k[0] in "ht" and (k[1:].isdigit() or k[1] == "-"): save(k, (240, 240))
    elif k.startswith("c-"): save(k, (260, 260), 88)
save("bar", (200, 150)); save("bell", (320, 320)); save("door", (1280, 1280), 82); save("dial", (1280, 1280), 82); save("wheel", (520, 520), 86); save("wall-p", (1080, 1920), 82, False); save("wall-l", (1920, 1200), 82, False)
F = sorted(src.glob("open*.png")); W, H, C = 640, 800, 5; assert len(F) == 40
for k in (0, 1):  # 分两张，单张太大时有的手机解不开
    sheet = Image.new("RGB", (W * C, H * 4))
    for i, f in enumerate(F[k * 20:k * 20 + 20]): sheet.paste(Image.open(f).convert("RGB"), (i % C * W, i // C * H))
    sheet.save(out / f"vault{k + 1}.webp", quality=66, method=6)
save("shut", (640, 800), 78, False)
print(sum(f.stat().st_size for f in out.iterdir()) // 1024, "KB，开门", [(out / f"vault{k}.webp").stat().st_size // 1024 for k in (1, 2)], "KB")
