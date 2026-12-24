"""六座赌场模型：python3 houses.py 输出目录 [只渲第几座] [宽]"""
import sys; from lvkit import *
out, only, W = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else -1, int(sys.argv[3]) if len(sys.argv) > 3 else 900
for i, f in enumerate(HOUSES):
    if only >= 0 and i != only: continue
    scene(W, round(W * .45), 3.72, 64, (0, .0, .52), 48); f(); o = catcher(8); o.location.z = -.09; shoot(f"{out}/house-{i + 1}.png")
