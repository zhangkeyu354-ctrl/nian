"""亚克力骰子：python3 dice.py 输出目录 每颗像素 颜色,颜色 —— 一次把六个点数排一行渲完，convert.py 再切开"""
import sys; from lvkit import *
COL = {"red": "#b3161c", "blue": "#0f4fae", "green": "#0b7038", "yellow": "#e09a08", "purple": "#5f2392", "black": "#18171c", "orange": "#d9560d", "sky": "#2f9fce", "white": "#f1e9d8", "gray": "#7f7b80"}
FACE = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, -1), (1, 1), (-1, 1), (1, -1), (-1, 0), (1, 0)]}
FRONT = {1: 2, 2: 3, 3: 1, 4: 5, 5: 6, 6: 4}
def lamp():
    """骰子的灯：平行光，六颗的影子一个方向；只留一盏条形灯照出棱上的高光"""
    s = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (*lin("#b9c0cc"), 1); s.world.node_tree.nodes["Background"].inputs[1].default_value = .5; s.world.cycles_visibility.glossy = False
    d = bpy.data.lights.new("k", "SUN"); d.energy = 3.4; d.angle = .16; d.color = lin("#fff0d6"); d.specular_factor = .5; o = put(bpy.data.objects.new("k", d)); o.rotation_euler = Vector((.42, -.3, -1)).to_track_quat("-Z", "Y").to_euler()
    d = bpy.data.lights.new("r", "AREA"); d.shape = "RECTANGLE"; d.size = 30; d.size_y = .5; d.energy = 260; o = put(bpy.data.objects.new("r", d)); o.location = (0, 2.2, 5); o.rotation_euler = (Vector((0, 0, .8)) - o.location).to_track_quat("-Z", "Y").to_euler(); o.visible_diffuse = False
def die(x, y, top, col, s=1.0, big=False):
    clear = col not in ("white", "gray", "black"); m = bpy.data.materials.new("d" + col); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; c = lin(COL[col])
    p.inputs["Roughness"].default_value = .16; p.inputs["Coat Weight"].default_value = .7; p.inputs["Coat Roughness"].default_value = .04
    # 透光的亚克力：光从左上进来，在右下角聚起来，所以那一头更亮更艳
    g, d, r = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeVectorMath"), N.new("ShaderNodeValToRGB"); d.operation = "DOT_PRODUCT"; o = N.new("ShaderNodeVectorMath"); o.operation = "SUBTRACT"; o.inputs[1].default_value = (x, y, s / 2); d.inputs[1].default_value = (.55, -.5, -.62)
    L.new(g.outputs["Position"], o.inputs[0]); L.new(o.outputs[0], d.inputs[0]); q = N.new("ShaderNodeMath"); q.operation = "MULTIPLY_ADD"; q.inputs[1].default_value = .62; q.inputs[2].default_value = .5; L.new(d.outputs["Value"], q.inputs[0]); L.new(q.outputs[0], r.inputs[0])
    k = (.62, 1.5) if clear else (.86, 1.08); e = r.color_ramp.elements; e[0].color = (*[v * k[0] for v in c], 1); e[1].color = (*[min(1, v * k[1] + (.03 if clear else 0)) for v in c], 1); L.new(r.outputs[0], p.inputs["Base Color"])
    if clear: L.new(r.outputs[0], p.inputs["Emission Color"]); p.inputs["Emission Strength"].default_value = .16
    box(x, y, 0, s, s, s, m, .13 * s); pip = mat("pipw", "#fffaf0", .35) if col not in ("white", "yellow") else mat("pipk", "#1d1420", .3)
    if big:
        pip = gold() if col != "yellow" else mat("wine", "#6b1230", .3)
        for q in (-1, 1): box(x + q * .4 * s, y, s - .006, .028, .8 * s, .012, pip, .002); box(x, y + q * .4 * s, s - .006, .8 * s, .028, .012, pip, .002)
    f = .8 if big else 1
    for a, b in FACE[top]: cyl(x + a * .26 * f * s, y + b * .26 * f * s, s - .012, .1 * s if top > 1 else .135 * s, .015, pip, .004, n=28)
    for a, b in FACE[FRONT[top]]: cyl(x + a * .26 * s, y - s / 2 - .0015, s / 2 + b * .26 * s - .0075, .1 * s, .015, pip, .004, (math.pi / 2, 0, 0), n=28)
if __name__ == "__main__":
    out, px = sys.argv[1], int(sys.argv[2])
    for c in sys.argv[3].split(","):
        for big in (False, True):
            scene(px * 6, px, 8.1, 20, (.03, -.02, .4), 40); lamp()
            for i in range(6): die((i - 2.5) * 1.35, .02, i + 1, c, 1, big)
            catcher(20); shoot(f"{out}/dice-{c}{'-big' if big else ''}.png")
