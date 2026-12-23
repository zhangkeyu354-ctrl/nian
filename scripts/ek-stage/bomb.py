"""炸弹猫道具：python bomb.py <alert|sleep> <输出.png> [边长] [采样]。背景透明，打印引线头的百分比位置。"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from bpy_extras.object_utils import world_to_camera_view
mood, out = sys.argv[1], sys.argv[2]; size = int(sys.argv[3]) if len(sys.argv) > 3 else 640; n = int(sys.argv[4]) if len(sys.argv) > 4 else 64
s, bg = start(size, size, n, .35, True); bg.inputs[0].default_value = (.25, .4, .42, 1); bg.inputs[1].default_value = .55
tip = bombcat((0, 0, 0), 1, mood, .05)
light('AREA', (-3.4, -3.6, 4.6), (0, 0, 1), 420, (1, .82, .55), 2.2); light('AREA', (3.6, 1.5, 3), (0, 0, 1), 330, (.35, .85, .85), 2); light('AREA', (2.4, -4, .8), (0, 0, 1), 60, (1, .5, .4), 2)
c = camera((0, -8.6, 2.3), (.0, 0, 1.42), 62); bpy.context.view_layer.update()
p = world_to_camera_view(s, c, tip); print('FUSE %.1f %.1f' % (p.x * 100, 100 - p.y * 100))
s.render.filepath = out; bpy.ops.render.render(write_still=True)
