"""把渲染好的 PNG 压成网页用的 webp：python convert.py <渲染目录> <输出目录>"""
import sys, os
from PIL import Image
src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
def save(n, im, q): im.save(os.path.join(dst, n + ".webp"), quality=q, method=6)
for n in ("room-tall-day", "room-tall-lamp", "room-wide-day", "room-wide-lamp"): save(n, Image.open(f"{src}/{n}.png").convert("RGB"), 80)
for n, w in (("board", 900), ("back", 640), ("pens", 1120), ("trophy", 460)):
    im = Image.open(f"{src}/{n}.png"); save(n, im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), 84)
im = Image.open(f"{src}/eraser.png"); save("eraser", im.crop(im.getbbox()), 86)
for n in ("die-stop", "die-blank"): im = Image.open(f"{src}/{n}.png"); save("roll-" + n[4:], im.resize((200 * 14, 200), Image.LANCZOS), 84)
