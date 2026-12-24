"""把雕版图案贴到一张微微拱起的纸上：python3 bills.py 图案目录 输出目录"""
import sys; from lvkit import *; from dice import lamp
import bmesh
src, out = sys.argv[1], sys.argv[2]
for v in range(11):
    scene(480, 270, 2.24, 20, (0, 0, .03), 32); lamp()
    nx, ny = 40, 14; V = []; F = []; r = v * 1.7
    for j in range(ny + 1):
        for i in range(nx + 1):
            a, b = i / nx - .5, j / ny - .5; V.append((a * 1.96, b * 1.013, .035 + .05 * math.cos(a * 5.2 + r * .2) + .018 * math.sin(a * 11 + b * 3 + r) + .02 * b * math.sin(a * 6 + r)))
    for j in range(ny):
        for i in range(nx): k = j * (nx + 1) + i; F.append((k, k + 1, k + nx + 2, k + nx + 1))
    m = bpy.data.materials.new("n"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; p.inputs["Roughness"].default_value = .68; p.inputs["Specular IOR Level"].default_value = .25
    t = N.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.abspath(f"{src}/note-{v}.png")); L.new(t.outputs[0], p.inputs["Base Color"]); bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .25; bp.inputs["Distance"].default_value = .004; L.new(t.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], p.inputs["Normal"])
    o = mesh(V, F, m, True); u = o.data.uv_layers.new()
    for l in o.data.loops: i, j = l.vertex_index % (nx + 1), l.vertex_index // (nx + 1); u.data[l.index].uv = (i / nx, j / ny)
    s = o.modifiers.new("s", "SOLIDIFY"); s.thickness = .008
    lo = min(q[2] for q in V); o.location.z = -lo + .012; catcher(8); shoot(f"{out}/bill-{v}.png")
