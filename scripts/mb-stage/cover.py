"""大厅封面：夺心魔虫趴在狮猩猩头上，把它抢了过来，旁边的都看傻了。python3 cover.py 输出目录 [card|wide]，再 python3 cover.py --title 输出目录 SmileySans-Oblique.ttf"""
import sys, os
SIZE = {"card": (1440, 1080), "wide": (2240, 1260)}
if sys.argv[1] == "--title":
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    out, ttf = sys.argv[2:4]; pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/hall"); T = "夺心魔虫"
    for k, (w, h) in SIZE.items():
        im = Image.open(f"{out}/{k}.png").convert("RGB").resize((w, h), Image.LANCZOS); size = int(w * (.205 if k == "card" else .135)); f = ImageFont.truetype(ttf, size); lay = Image.new("RGBA", (w, h)); d = ImageDraw.Draw(lay); tw = d.textlength(T, f); x, y = (w - tw) / 2 - size * .03, h * (.008 if k == "card" else .010); s = int(size * .035)
        for part in ("shade", "side", "face"):
            g = Image.new("RGBA", (w, h)); e = ImageDraw.Draw(g)
            if part == "face": e.text((x, y), T, "#fff3d9", f)
            else: [e.text((x, y + n), T, "#4a1f5e" if part == "side" else (40, 8, 50, 130), f, stroke_width=s, stroke_fill="#4a1f5e" if part == "side" else (40, 8, 50, 130)) for n in range(0, int(size * (.055 if part == "side" else .10)), 2)]
            lay.alpha_composite(g.filter(ImageFilter.GaussianBlur(size * .035)) if part == "shade" else g)
        top = im.copy(); m = Image.open(f"{out}/{k}-fg.png").getchannel("A").resize((w, h), Image.LANCZOS); im.paste(lay, (0, 0), lay); im.paste(top, (0, 0), m); im.resize((w // 2, h // 2), Image.LANCZOS).save(f"{pub}/mb-{k}.webp", quality=88, method=6)
    sys.exit()
import cast, flesh; from flesh import *; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from table import bug
nop = lambda *a, **k: None
def guest(i, at, k, turn=0):
    """请一只生物来，只要它自己，不要它的布景"""
    old = {n: getattr(cast, n) for n in ("world", "sky", "ground", "clouds", "sea", "grass", "leaves", "rock", "leaf", "lamp") + (("flame", "rod") if i == 17 else ())}; b = have(); H = set(flesh.HERO)
    for n in old: setattr(cast, n, nop)
    flesh.HERO.clear(); cast.B[i](); keep = set(flesh.HERO); [setattr(cast, n, v) for n, v in old.items()]
    for o in list(bpy.data.objects):
        if o not in b and o.name not in keep and o.parent is None and o.type != "EMPTY": bpy.data.objects.remove(o)
    return group(b, at, (0, 0, turn), k)
def make(k):
    w, h = SIZE[k]; world(key="#fff0d2", fill="#a9d6d0", rim="#fff1b8", rimk=1.2, samples=40); s = bpy.context.scene; q = float(os.environ.get("Q", 1)); s.render.resolution_x, s.render.resolution_y = int(w * q), int(h * q); s.render.threads = int(os.environ.get("TH", 4))
    c = s.camera; wide = 7.7 if k == "card" else 10.3; c.data.sensor_fit = "HORIZONTAL"; f = c.data.angle = .46; d = wide / 2 / math.tan(f / 2); z = 2.90; p = Vector((0, -d * math.cos(.09), z + d * math.sin(.09))); c.location = p; c.rotation_euler = (Vector((0, 0, z)) - p).to_track_quat("-Z", "Y").to_euler(); c.data.dof.focus_distance = d - .4; c.data.dof.aperture_fstop = .45
    sky([(.22, "#ffe9a8"), (.45, "#fbc85a"), (.95, "#f08f3a")]); ground("#4f8a3c", hills=.9, seed=5); grass(16000, "#3f8a3a", (-6, 6, -2.4, 4), .22, "#b9d95a", 3); clouds([(-3.0, 2.0, 1.2), (3.2, 2.6, 1.1)] + ([(-5.0, 3.2, 1.1), (5.2, 1.4, 1.2)] if k == "wide" else []), "#fff6df", y=7)
    back = [o.name for o in bpy.data.objects if o.type not in ("LIGHT", "CAMERA", "EMPTY")]; guest(12, (0, .35, 0), 1.02); bug(1.0, "wild", BUG, 0)
    guest(22, (-2.35, -.75, 0), .80, .55); guest(1, (2.40, -.75, 0), .80, -.35)
    if k == "card": return back
    guest(25, (4.05, .3, 0), .84, -.25); guest(17, (-4.05, .3, 0), .84, .3)
    return back
BUG = (0, -.10, 3.36)
if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for k in sys.argv[2:] or SIZE:
        back = make(k); s = bpy.context.scene; s.render.film_transparent = False; s.render.filepath = os.path.join(out, k + ".png"); bpy.ops.render.render(write_still=True)
        for n in back: bpy.data.objects[n].hide_render = True  # 再来一遍只留生物，标题要夹在天空和它们之间
        s.cycles.samples = 8; s.render.film_transparent = True; s.render.image_settings.color_mode = "RGBA"; s.render.filepath = os.path.join(out, k + "-fg.png"); bpy.ops.render.render(write_still=True); print("ok", k, flush=True)
