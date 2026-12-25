"""大厅封面：工作台上一颗缠满电线的炸弹，钳子已经夹住蓝线。标题是立起来的厚字。
用法：python cover.py card|wide 输出.png ZCOOLQingKeHuangYou-Regular.ttf [清晰度]"""
import sys; from bomb import *
kind, out, font = sys.argv[1:4]; Q = float(sys.argv[4]) if len(sys.argv) > 4 else 1; wide = kind == "wide"
px, py, w = (1120, 630, 10.4) if wide else (720, 540, 8.1)
scene(int(px * 2 * Q), int(py * 2 * Q), w, (0, 0, 0), tilt=84, turn=0, samples=int(64 * Q), alpha=False, key=1, exposure=.12)
for o in list(bpy.data.objects):
    if o.type == "LIGHT": o.location = o.location * 2.2; o.data.size *= 2.4; o.data.energy *= 5.6
hang(lambda: bench(17, 12), (0, 1.5, 0), (pi / 2, 0, 0))
F = bpy.data.fonts.load(font)
def word(s, x, z, size, face, side, lean=0):
    """厚字：正面浅色，侧边深色，底下再垫一圈更粗的墨色"""
    def go():
        for off, dep, y, m in ((.075 * size / 1.7, .2, .28, mat("wink", "#1d2529", .5)), (.0, .16, -.02, mat("wside", side, .45, 0, .3)), (-.012, .03, -.2, mat("wface", face, .38, 0, .4))):
            c = bpy.data.curves.new("t", "FONT"); c.font = F; c.body = s; c.size = size; c.extrude = dep; c.offset = off; c.bevel_depth = .018 if off <= 0 else .03; c.bevel_resolution = 3; c.align_x = c.align_y = "CENTER"; c.space_character = 1.03
            o = put(bpy.data.objects.new("t", c)); o.location = (0, y, 0); o.rotation_euler = (pi / 2, 0, 0); c.materials.append(m)
    pack(go, (x, -.4, z), (0, lean, 0), 1)
def pliers(at, a, k, gap):
    pack(lambda: [hang(lambda: plier(s), (0, 0, 0), (0, s * gap, 0)) for s in (-1, 1)], at, (0, a, 0), k)
if wide:
    word("炸弹", -2.65, 1.2, 2.6, "#f4c60c", "#c77a14", -.03); word("克星", -2.5, -1.25, 2.6, "#fff3d8", "#b9a67c", -.03)
    pack(bomb, (2.62, -.2, -.35), (.04, 0, .1), 1.08); pliers((.05, -1.7, -1.75), .62, 1.05, .2)
else:
    word("炸弹克星", 0, 1.86, 2.42, "#f4c60c", "#c77a14", -.02)
    pack(bomb, (.62, -.2, -1.12), (.04, 0, .1), 1.02); pliers((-2.2, -1.7, -2.02), .5, 1.05, .2)
shoot(out)
