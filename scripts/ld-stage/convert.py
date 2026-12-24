"""把渲好的图拼成网页用的：python3 convert.py 渲染目录（在仓库根目录跑）"""
import sys, os; import numpy as np; from PIL import Image
src, out = sys.argv[1], "apps/web/public/assets/ld"; os.makedirs(out, exist_ok=True)
load = lambda n: Image.open(f"{src}/{n}.png").convert("RGBA")
def soft(im, k=.55):
    """影子放轻，图边渐隐"""
    q = np.asarray(im).astype("float32").copy(); a = q[..., 3] / 255; q[..., 3] = np.where((q[..., :3].max(2) < 30) & (a < .985), a * k, a) * 255; h, w = a.shape; y, x = np.mgrid[0:h, 0:w]; q[..., 3] *= np.clip(np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / 12, 0, 1); return Image.fromarray(q.astype("uint8"))
def sheet(names, cols, size, path):
    s = Image.new("RGBA", (cols * size, -(-len(names) // cols) * size))
    for i, n in enumerate(names): s.paste(soft(load(n)).resize((size, size), Image.LANCZOS), (i % cols * size, i // cols * size))
    s.save(f"{out}/{path}", quality=86, method=6)
sheet([f"clump{i}" for i in range(8)] + ["glade", "bad", "tile", "tile-start", "tile-0", "tile-1"], 7, 264, "land.webp")
sheet(["gold", "green", "blue", "water", "trap", "curse", "amulet", "exit", "flask-full", "flask-empty", "flask-gone"], 6, 200, "items.webp")
# 顶栏和木牌上的小图标：去掉影子，裁到只剩东西本身
s = Image.new("RGBA", (6 * 144, 2 * 144))
for i, n in enumerate(["gold", "green", "blue", "water", "trap", "curse", "amulet", "exit", "flask-full", "flask-empty", "flask-gone"]):
    q = np.asarray(load(n)).copy(); m = (q[..., 3] > 235) | ((q[..., 3] > 60) & (q[..., :3].max(2) > 60)); ys, xs = np.where(m); q[..., 3] = np.where(m, q[..., 3], 0); c = Image.fromarray(q).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); k = 140 / max(c.size); c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
    s.paste(c, (i % 6 * 144 + (144 - c.width) // 2, i // 6 * 144 + (144 - c.height) // 2))
s.save(f"{out}/icons.webp", quality=88, method=6)
# 关着的宝箱：照开着的那张裁，两张叠起来箱身对得上；结算时开走的船单独一张
def solid(n): q = np.asarray(load(n)).copy(); m = (q[..., 3] > 235) | ((q[..., 3] > 60) & (q[..., :3].max(2) > 60)); q[..., 3] = np.where(m, q[..., 3], 0); return Image.fromarray(q), np.where(m)
s = Image.new("RGBA", (3 * 144, 144))
for i, n in enumerate(["gold", "green", "blue"]):
    ys, xs = solid(n)[1]; c = solid(n + "-shut")[0].crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); k = 140 / max(c.size); c = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS); s.paste(c, (i * 144 + (144 - c.width) // 2, (144 - c.height) // 2))
s.save(f"{out}/extra.webp", quality=88, method=6)
c, (ys, xs) = solid("ship"); c.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)).save(f"{out}/ship.webp", quality=88, method=6)
im = Image.open(f"{src}/island.png").convert("RGB"); w, h = im.size; y, x = np.mgrid[0:h, 0:w]; X, Y = np.abs(x / w * 2 - 1), np.abs(y / h * 2 - 1)
d = 1 - np.maximum(X, X / 2 + Y * .82) ; e = np.clip(np.minimum(np.minimum(1 - X, 1 - Y) / .1, 1), 0, 1); a = np.clip(d / .13, 0, 1) * e; a = a * a * (3 - 2 * a)
Image.fromarray(np.dstack([np.asarray(im), (a * 255).astype("uint8")])).save(f"{out}/island.webp", quality=84, method=6)
Image.open(f"{src}/sea.png").convert("RGB").save(f"{out}/sea.webp", quality=74, method=6)
for f in sorted(os.listdir(out)): print(f, os.path.getsize(f"{out}/{f}") // 1024, "KB")
