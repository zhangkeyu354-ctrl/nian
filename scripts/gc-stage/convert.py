"""渲染好的大图转成网页用的 webp。用法：python convert.py 人物目录 物件目录 桌面目录"""
import sys, pathlib; from PIL import Image
people, gear, stage = map(pathlib.Path, sys.argv[1:4]); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/gc"; out.mkdir(parents=True, exist_ok=True)
def save(src, name, size, q=88, keep=True):
    m = Image.open(src).convert("RGBA" if keep else "RGB").resize(size, Image.LANCZOS); m.save(out / f"{name}.webp", quality=q, method=6)
for f in sorted(people.glob("*.png")):
    m = Image.open(f)
    if m.size == (440, 520): save(f, "p-" + f.stem, (330, 390))
for f in sorted({p.stem: p for d in (gear, people) for p in d.glob("*.png") if Image.open(p).size == (420, 420)}.values()): save(f, "i-" + f.stem, (300, 300))
for n in ("gun", "arm"): save(gear / f"{n}.png", n, (252, 156), 90)
for n in ("lens", "target"): save(stage / f"{n}.png", "i-" + n, (300, 300))
save(stage / "table-p.png", "table-p", (860, 963), 82); save(stage / "table-l.png", "table-l", (1300, 806), 82); save(stage / "floor.png", "floor", (720, 960), 74, False); save(stage / "badge.png", "badge", (180, 204)); save(stage / "bandage.png", "bandage", (150, 80))
print(len(list(out.glob("*.webp"))), "张", sum(f.stat().st_size for f in out.glob("*.webp")) // 1024, "KB")
