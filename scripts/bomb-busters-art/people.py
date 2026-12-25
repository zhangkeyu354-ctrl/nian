"""站长给的插画（过关、爆炸、五个队员、七张章节图）裁好、去底，放进网页。
python3 scripts/bomb-busters-art/people.py 图包文件夹，需要 Pillow、numpy、scipy。图包文件名见下面；仓库里留的原图是 webp，改一下扩展名即可。"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

src = Path(sys.argv[1]); out = Path(__file__).parents[2] / "apps/web/public/assets/bb"
save = lambda im, name, q=86: im.save(out / f"{name}.webp", quality=q, method=6)

for name, f in (("win", "01-clear"), ("lose", "02-fail")):
    save(Image.open(src / f"{f}.png").convert("RGB").resize((1120, 630), Image.LANCZOS), name, 82)

# 头像：桌上只有二十几像素，只留安全帽和脸。数字是在原图里的左、上、边长（按宽度的比例）
FACES = {"03-captain-red": (.17, .02, .64), "04-glasses-blue": (.17, .0, .64), "05-veteran-yellow": (.16, .0, .70), "06-braid-green": (.17, .05, .66), "07-beard-purple": (.21, .01, .64)}
for i, (f, (x, y, w)) in enumerate(FACES.items()):
    im = Image.open(src / f"{f}.png").convert("RGB"); s = im.width
    save(im.crop((int(x * s), int(y * s), int((x + w) * s), int((y + w) * s))).resize((192, 192), Image.LANCZOS), f"h{i}")

# 章节图：从四边往里把米色底去掉，只留人物；画里自己的米色（帽子、纸）有墨线围着，不会被带走
# 被人物围住、照不到四边的底，记一个点
HOLES = {"10-wolf": [(907, 769)], "12-pirate-robot": [(1031, 691), (1126, 733), (795, 760)], "14-extra": [(816, 319)]}
for i, f in enumerate(["08-training", "09-scientist", "10-wolf", "11-clown", "12-pirate-robot", "13-doctor-no", "14-extra"]):
    a = np.asarray(Image.open(src / f"{f}.png").convert("RGB")).astype(int); bg = np.median(a[:40, :40].reshape(-1, 3), 0)
    d = np.abs(a - bg).max(2); lab, _ = ndimage.label(d < 26); edge = np.unique(np.r_[lab[0], lab[:, 0], lab[:, -1]]); back = np.isin(lab, [*edge[edge > 0], *(lab[y, x] for x, y in HOLES.get(f, []))])
    near = ndimage.binary_dilation(back, iterations=2); alpha = np.where(back, 0, np.where(near, np.clip(d * 255 / 120, 0, 255), 255)).astype(np.uint8)
    big, n = ndimage.label(alpha > 128); size = ndimage.sum(alpha > 128, big, range(1, n + 1)); alpha[np.isin(big, [k + 1 for k in range(n) if size[k] < 60])] = 0
    im = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), "RGBA"); im = im.crop(Image.fromarray((alpha > 40).astype(np.uint8) * 255).getbbox()); im.thumbnail((560, 560), Image.LANCZOS); save(im, f"c{i}", 84); print(f, im.size)
