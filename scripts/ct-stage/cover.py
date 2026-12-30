"""大厅封面：一座红顶的城市立在小岛正中，四家的房子围着它。先 python3 cover.py --part 输出目录 名字… 把每个零件单独捏好（可以并行，不带名字会列出有哪些），再 python3 cover.py 输出目录 [card|wide]，最后 python3 cover.py --title 输出目录 宋体.ttf"""
import sys, os
SIZE = {"card": (1440, 1080), "wide": (2240, 1260)}
if sys.argv[1] == "--title":
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    out, ttf = sys.argv[2:4]; pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/hall"); T = "卡坦岛"
    for k, (w, h) in SIZE.items():
        im = Image.open(f"{out}/{k}.png").convert("RGB").resize((w, h), Image.LANCZOS); size = int(w * (.225 if k == "card" else .150)); f = ImageFont.truetype(ttf, size)
        try: f.set_variation_by_axes([900])
        except Exception: pass
        lay = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(lay); tw = d.textlength(T, f); x, y = (w - tw) / 2, h * (-.030 if k == "card" else -.035); s = max(2, int(size * .022))
        for part in ("shade", "side", "face"):
            g = Image.new("RGBA", (w, h)); e = ImageDraw.Draw(g)
            if part == "face":
                m = Image.new("L", (w, h)); ImageDraw.Draw(m).text((x, y), T, 255, f); top, bot = (255, 250, 232), (250, 214, 140); y0, y1 = m.getbbox()[1], m.getbbox()[3]
                for q in range(y0, y1): t = (q - y0) / (y1 - y0); e.line((0, q, w, q), tuple(int(a + (b - a) * t) for a, b in zip(top, bot)) + (255,))
                g.putalpha(m)
            else: [e.text((x, y + n), T, "#8e2414" if part == "side" else (40, 20, 10, 120), f, stroke_width=s, stroke_fill="#8e2414" if part == "side" else (40, 20, 10, 120)) for n in range(0, int(size * (.045 if part == "side" else .085)), 2)]
            lay.alpha_composite(g.filter(ImageFilter.GaussianBlur(size * .03)) if part == "shade" else g)
        top = im.copy(); m = Image.open(f"{out}/{k}-fg.png").getchannel("A").resize((w, h), Image.LANCZOS); im.paste(lay, (0, 0), lay); im.paste(top, (0, 0), m); im.resize((w // 2, h // 2), Image.LANCZOS).save(f"{pub}/ct-{k}.webp", quality=88, method=6)
    sys.exit()
import math, random; from kit import *; import tiles, pieces; from cards import peaks
H = R3 / 2
MAP = [(-H, 0, "fields", 0), (H, 0, "pasture", 1), (-3 * H, 0, "hills", 0), (3 * H, 0, "forest", 1), (0, 1.5, "forest", 0), (-R3, 1.5, "pasture", 0), (R3, 1.5, "hills", 1), (-H, 3, "mountain", 0), (H, 3, "fields", 1), (-3 * H, 3, "forest", 2), (3 * H, 3, "mountain", 1)]
def sea():
    m = bpy.data.materials.new("sea"); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n["Principled BSDF"]; p.inputs["Base Color"].default_value = srgb("#0a6f8a"); p.inputs["Roughness"].default_value = .16; p.inputs["Specular IOR Level"].default_value = .6
    co = n.new("ShaderNodeTexCoord"); t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = 5; t.inputs["Detail"].default_value = 5; b = n.new("ShaderNodeBump"); b.inputs["Strength"].default_value = .35; b.inputs["Distance"].default_value = .08; l.new(co.outputs["Object"], t.inputs["Vector"]); l.new(t.outputs[0], b.inputs["Height"]); l.new(b.outputs[0], p.inputs["Normal"])
    v = [(x, y, -.03) for x in (-60, 60) for y in (-12, 60)]; mesh("sea", v, [(0, 2, 3, 1)], m, False)
def sky():
    m = bpy.data.materials.new("sky"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes, nt.links; o = N.new("ShaderNodeOutputMaterial"); e = N.new("ShaderNodeEmission"); r = N.new("ShaderNodeValToRGB"); g = N.new("ShaderNodeTexCoord"); s = N.new("ShaderNodeSeparateXYZ"); L.new(g.outputs["Object"], s.inputs[0]); mr = N.new("ShaderNodeMapRange"); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 16; L.new(s.outputs[2], mr.inputs[0]); L.new(mr.outputs[0], r.inputs[0]); L.new(r.outputs[0], e.inputs[0]); L.new(e.outputs[0], o.inputs[0])
    c = r.color_ramp; c.elements[0].position = .05; c.elements[0].color = srgb("#ffe6b0"); c.elements[1].position = .85; c.elements[1].color = srgb("#2f86b8"); q = c.elements.new(.32); q.color = srgb("#8ccbd6"); mesh("sky", [(-70, 40, -1), (70, 40, -1), (70, 40, 40), (-70, 40, 40)], [(0, 1, 2, 3)], m, False)
    cl = mat("cloud", "#fffaf0", 1, emit=.35)
    for x, z, w in ((-15, 7.0, 4.2), (14, 8.0, 5), (24, 5.4, 4), (-26, 9.5, 5)):
        for k in range(4): prim("ball", cl, (x + (k - 1.5) * w * .36, 34, z + (.12 if k in (1, 2) else 0) * w), (w * .62, .8, w * (.30 if k in (1, 2) else .2)))
def parts():
    """每个零件：(名字, 画法, 位置, 放大, 转, 只有宽图要)"""
    out = []; at = {(round(x, 2), y) for x, y, *_ in MAP}
    for x, y, t, v in MAP:
        out.append((f"{t}-{v}", lambda t=t, v=v: getattr(tiles, t)(v), (x, y, 0), 1, 0, False))
        for i in (0, 3, 4, 5):
            a = math.radians(60 * i)
            if (round(x + math.cos(a) * R3, 2), round(y + math.sin(a) * R3, 1)) not in at: v2 = (i + int(y)) % 2; out.append((f"coast-{i}-{v2}", lambda i=i, v2=v2: tiles.coast(i, v2), (x, y, 0), 1, 0, False))
    G = TOP - .005; P = lambda n, f, x, y, q=1: out.append((n, f, (x, y, G), q, 0, False))
    P("city", lambda: pieces.city("red"), 0, .5, 1.75)
    for c, x, y, q in (("blue", -R3, .5, 1.5), ("orange", R3, .5, 1.5), ("white", H, 2, 1.45), ("blue", -H, 2, 1.45)): P("set-" + c, lambda c=c: pieces.settlement(c), x, y, q)
    for c, a, x, y in (("red", math.pi / 2, 0, -.06), ("blue", math.pi / 6, -R3 + H / 2 + .05, .75), ("orange", -math.pi / 6, R3 - H / 2 - .05, .75)): P("road-" + c, lambda c=c, a=a: pieces.road(c, a), x, y, 1.1)
    for n, x in ((5, -3 * H),): P(f"token-{n}", lambda n=n: pieces.token(n), x, -.12)
    P("robber", pieces.robber, R3, 1.45, 1.5)
    for c, a, x, y, q, w in (("red", .5, -1.25, -1.15, 1.5, False), ("blue", -.35, 1.35, -1.25, 1.4, False), ("white", .2, -4.6, 1.5, 1.6, True), ("orange", -.4, 4.9, 2.3, 1.6, True)): out.append(("ship-" + c, lambda c=c, a=a: pieces.ship(c, a), (x, y, -.05), q, 0, w))
    return out
def make(k):
    s = reset(); w, h = SIZE[k]; s.render.resolution_x, s.render.resolution_y = int(w * Q), int(h * Q); s.render.film_transparent = False; sky(); sea(); peaks([(-9, 26, 6, 4.2), (8, 28, 7, 4.8), (20, 29, 7, 3.6), (-22, 28, 7, 3.4)]); back = [o.name for o in bpy.data.objects if o.type == "MESH"]
    for n, _, loc, q, rz, far in parts():
        if far and k == "card": continue
        with bpy.data.libraries.load(f"{sys.argv[1]}/parts/{n}.blend") as (a, b): b.objects = a.objects
        e = bpy.data.objects.new("g", None); s.collection.objects.link(e); e.location = loc; e.scale = (q,) * 3; e.rotation_euler = (0, 0, rz)
        for o in b.objects: s.collection.objects.link(o); o.parent = o.parent or e
    c = bpy.data.cameras.new("c"); c.sensor_fit = "HORIZONTAL"; c.angle = 2 * math.atan(.35 * w / h); o = bpy.data.objects.new("c", c); s.collection.objects.link(o); o.location = (0, -6, 2.45); o.rotation_euler = (math.pi / 2 - math.radians(10.5), 0, 0); s.camera = o; c.dof.use_dof = True; c.dof.focus_distance = 6.3; c.dof.aperture_fstop = .7; c.clip_end = 200
    for q in s.objects:
        if q.type == "LIGHT" and q.data.energy > 2: q.data.energy = 5.2; q.data.color = (1, .84, .62); q.rotation_euler = (math.radians(50), math.radians(-36), math.radians(-25))
    return back
if __name__ == "__main__" and sys.argv[1] == "--part":
    out = sys.argv[2]; os.makedirs(out + "/parts", exist_ok=True); ps = {p[0]: p[1] for p in parts()}
    if len(sys.argv) < 4: print("\n".join(ps)); sys.exit()
    for n in sys.argv[3:]:
        reset(); ps[n]()
        for o in list(bpy.data.objects):
            if o.type not in ("MESH", "FONT") or o.location.z < -400: bpy.data.objects.remove(o)
        bpy.data.libraries.write(f"{out}/parts/{n}.blend", set(bpy.data.objects)); print("ok", n, flush=True)
    sys.exit()
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for k in sys.argv[2:] or SIZE:
        back = make(k); s = bpy.context.scene; s.render.filepath = os.path.join(out, k + ".png"); bpy.ops.render.render(write_still=True)
        for n in back: bpy.data.objects[n].hide_render = True  # 再来一遍只留小岛，标题夹在天空和塔尖之间
        s.cycles.samples = 8; s.render.film_transparent = True; s.render.filepath = os.path.join(out, k + "-fg.png"); bpy.ops.render.render(write_still=True); print("ok", k, flush=True)
