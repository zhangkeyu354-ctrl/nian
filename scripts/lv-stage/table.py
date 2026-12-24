"""赌桌的绒面、胡桃木边、皮面：python3 table.py 输出目录。绒面和皮面是无缝小图，木头渲出来"""
import sys; import numpy as np; from PIL import Image, ImageDraw, ImageFilter; from lvkit import *
out = sys.argv[1]; r = np.random.default_rng(4)
def wrap(n, s): 
    f = np.fft.fft2(r.standard_normal((n, n))); q = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2; a = np.real(np.fft.ifft2(f * np.exp(-q * s * s * 20))); return a / a.std()
def felt(n=640):
    im = Image.new("L", (n * 2, n * 2), 128); d = ImageDraw.Draw(im)
    for _ in range(52000):
        x, y, a, L = r.uniform(0, n * 2), r.uniform(0, n * 2), r.uniform(0, 6.28), r.uniform(5, 16); c = int(128 + r.normal(0, 34)); X, Y = x + math.cos(a) * L, y + math.sin(a) * L
        for ox in (-n * 2, 0, n * 2):
            for oy in (-n * 2, 0, n * 2):
                if -20 < x + ox < n * 2 + 20 and -20 < y + oy < n * 2 + 20: d.line((x + ox, y + oy, X + ox, Y + oy), fill=c, width=1)
    t = (np.asarray(im.resize((n, n), Image.LANCZOS)).astype(float) - 128) / 128; h = np.roll(t, 1, 0) - np.roll(t, -1, 0) + np.roll(t, 1, 1) - np.roll(t, -1, 1)
    return 1 + t * .34 + h * .2 + wrap(n, 26) * .022
base = np.array([24, 78, 74.]); f = felt(); Image.fromarray(np.clip(base * f[..., None], 0, 255).astype("uint8")).save(f"{out}/felt.png")
Image.fromarray(np.clip(np.array([112, 26, 44.]) * f[..., None], 0, 255).astype("uint8")).save(f"{out}/felt-red.png")
def wood(name, px, py, w, col, dark):
    scene(px, py, w, 0, (0, 0, 0), 48); s = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.type == "LIGHT": bpy.data.objects.remove(o)
    d = bpy.data.lights.new("k", "SUN"); d.energy = 3.2; d.angle = .3; d.color = lin("#fff0d6"); o = put(bpy.data.objects.new("k", d)); o.rotation_euler = Vector((.5, -.6, -1)).to_track_quat("-Z", "Y").to_euler()
    m = bpy.data.materials.new("w"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; p = N["Principled BSDF"]; g, q, n1, n2 = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeVectorMath"), N.new("ShaderNodeTexNoise"), N.new("ShaderNodeTexWave"); q.operation = "MULTIPLY"; q.inputs[1].default_value = (.5, 9, 1); L.new(g.outputs["Position"], q.inputs[0]); L.new(q.outputs[0], n1.inputs["Vector"]); n1.inputs["Scale"].default_value = 3.2; n1.inputs["Detail"].default_value = 9; n1.inputs["Roughness"].default_value = .62
    q2 = N.new("ShaderNodeVectorMath"); q2.operation = "MULTIPLY"; q2.inputs[1].default_value = (.12, 1, 1); L.new(g.outputs["Position"], q2.inputs[0]); L.new(q2.outputs[0], n2.inputs["Vector"]); n2.bands_direction = "Y"; n2.inputs["Scale"].default_value = 2.1; n2.inputs["Distortion"].default_value = 7; n2.inputs["Detail"].default_value = 4
    x = N.new("ShaderNodeMix"); x.data_type = "FLOAT"; x.inputs[0].default_value = .16; L.new(n1.outputs[0], x.inputs[2]); L.new(n2.outputs[1], x.inputs[3]); R = N.new("ShaderNodeValToRGB"); e = R.color_ramp.elements; e[0].position = .2; e[0].color = (*lin(dark), 1); e[1].position = .8; e[1].color = (*lin(col), 1); L.new(x.outputs[0], R.inputs[0]); L.new(R.outputs[0], p.inputs["Base Color"]); p.inputs["Roughness"].default_value = .38; p.inputs["Coat Weight"].default_value = .35
    b = N.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .22; b.inputs["Distance"].default_value = .02; L.new(n1.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], p.inputs["Normal"]); box(0, 0, -.2, 30, 30, .2, m, 0); shoot(f"{out}/{name}.png")
wood("wood", 1200, 800, 5.2, "#643422", "#3a1b12")
