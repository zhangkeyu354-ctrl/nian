"""把仓鼠表情表描成矢量，写进 apps/web/src/mi/faces.ts。
用法：python scripts/miams-art/faces.py（要 pillow、numpy、scipy、potracer）
每个表情分五层：fur 整个剪影（换毛色只改这层），milk 奶白的脸和耳朵，paws 爪子和 ink 鼻子嘴巴（都要压在腮帮子上），eyes 眼睛（单独一层好眨眼）。
坐标：一格 440×460，底边平齐，(220, 460) 是底边正中。"""
import json, pathlib
import numpy as np
from PIL import Image
from potrace import Bitmap
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[2]
SHEET = Image.open(ROOT / "art-originals/miams/faces.webp").convert("RGB")
# 名字: (底边中点 x, 底边 y)
CELLS = {"idle": (282, 471), "chew": (767, 471), "cheer": (1253, 471), "sad": (282, 972), "wow": (767, 972), "look": (1253, 972)}
UP = 3

def trace(mask, tiny=60):
    out = []
    n = lambda v: f"{v / UP:.1f}".rstrip("0").rstrip(".")
    for c in Bitmap(~mask).trace(turdsize=tiny, alphamax=1.1, opttolerance=.5):
        p = lambda q: f"{n(q.x)} {n(q.y)}"
        out.append("M" + p(c.start_point) + "".join(f"L{p(s.c)}L{p(s.end_point)}" if s.is_corner else f"C{p(s.c1)} {p(s.c2)} {p(s.end_point)}" for s in c.segments) + "Z")
    return "".join(out)

faces = {}
for name, (cx, by) in CELLS.items():
    im = SHEET.crop((cx - 220, by - 460, cx + 220, by)).resize((440 * UP, 460 * UP), Image.LANCZOS)
    a = np.asarray(im).astype(int); dark = a.sum(2) < 430
    # 剪影：深色连同它围住的地方；旁边格子伸进来的不要
    lab, k = nd.label(dark); keep = lab == 1 + np.argmax(nd.sum(dark, lab, range(1, k + 1)))
    whole = nd.binary_fill_holes(keep)
    pale = whole & ~dark; lab, k = nd.label(pale); eyes, milk, paws = (np.zeros_like(pale) for _ in range(3))
    for i in range(1, k + 1):
        part = lab == i; size = part.sum()
        if size < 60 * UP: continue
        y, x = nd.center_of_mass(part); x /= UP; y /= UP
        eye = 100 < y < 250 and 500 < size / UP ** 2 < 9000 and 90 < x < 350
        ear = y < (150 if name == "sad" else 90 if name != "look" else 170) and (x < 150 or x > 290) and size > 1000 * UP * UP
        paw = 1200 < size / UP ** 2 < 3000 and y > 340
        (eyes if eye and not ear else paws if paw else milk)[part] = True
    # 鼻子、嘴、口水：奶白脸上围住的深色，腮帮子鼓起来时要压在上面
    lab, k = nd.label(milk); face = lab == 1 + np.argmax(nd.sum(milk, lab, range(1, k + 1))); lab, k = nd.label(nd.binary_fill_holes(face) & ~milk & ~eyes & ~paws & dark); ink = np.zeros_like(pale)
    for i in range(1, k + 1):
        y, x = nd.center_of_mass(lab == i)
        if 150 * UP < x < 310 * UP and y < 335 * UP: ink |= lab == i
    faces[name] = {"fur": trace(whole), "milk": trace(milk), "eyes": trace(eyes), "paws": trace(paws), "ink": trace(ink, 20)}
out = ROOT / "apps/web/src/mi/faces.ts"
out.write_text("/** 由 scripts/miams-art/faces.py 从表情表描出来，不要手改。 */\nexport const FACES = " + json.dumps(faces, ensure_ascii=False, indent=1) + " as const;\nexport type FaceName = keyof typeof FACES;\n")
print(out.stat().st_size)
