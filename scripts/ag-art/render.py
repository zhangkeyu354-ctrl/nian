"""从 open-agricola-assets 的原图裁出本站用的小图。
用法：python3 scripts/ag-art/render.py <open-agricola-assets/assets 目录> [sprites|cards]
原图不进仓库；画作版权归原出版方和画师，见 docs/agricola/资料与裁定.md。"""
import concurrent.futures as cf, glob, os, sys
from PIL import Image
SRC, what = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "all"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/agricola")
os.makedirs(OUT + "/card", exist_ok=True)
at = lambda p: Image.open(os.path.join(SRC, p)).convert("RGBA")

def sprites():
    W, H, green = 240, 160, (140, 198, 63, 255)
    c, l4, rnd = at("revised/central.png"), at("revised/left_4p.png"), at("revised/actions_background.png")
    # 行动格：名字 → 原图里的一块（左 上 右 下）
    cuts = {
        "farm-expansion": (c, 14, 16, 226, 172), "meeting-place": (c, 14, 186, 226, 300), "grain-seeds": (c, 14, 296, 226, 416), "farmland": (c, 14, 422, 226, 552), "lessons": (c, 14, 548, 226, 712), "day-laborer": (c, 14, 722, 236, 850),
        "forest": (c, 232, 236, 444, 420), "clay-pit": (c, 234, 430, 444, 550), "reed-bank": (c, 234, 566, 444, 698), "fishing": (c, 234, 708, 444, 840),
        "copse": (l4, 0, 24, 214, 190), "grove": (l4, 0, 218, 214, 372), "resource-market": (l4, 0, 376, 214, 506), "hollow": (l4, 0, 508, 200, 652), "lessons-4": (l4, 40, 640, 250, 790), "traveling-players": (l4, 0, 840, 200, 992),
    }
    for i, name in enumerate(["fencing", "sheep-market", "grain-utilization", "major-improvement", "western-quarry", "pig-market", "vegetable-seeds", "eastern-quarry", "cattle-market", "wish-children", "urgent-wish-children", "cultivation", "house-redevelopment", "farm-redevelopment"]):
        x, y = i % 5 * 200, i // 5 * 200; cuts[name] = (rnd, x, y, x + 200, y + 200)
    names = list(cuts); sheet = Image.new("RGBA", (W * 6, H * -(-len(names) // 6)), green)
    for i, name in enumerate(names):
        im, *box = cuts[name]; p = im.crop(box); b = p.getbbox() if im is rnd else None; p = p.crop(b) if b else p
        k = max(W / p.width, H / p.height) if im is not rnd else min((W - 8) / p.width, (H - 6) / p.height)
        p = p.resize((round(p.width * k), round(p.height * k)), Image.LANCZOS); cell = Image.new("RGBA", (W, H), green)
        cell.alpha_composite(p.crop((max(0, (p.width - W) // 2), max(0, (p.height - H) // 2), max(0, (p.width - W) // 2) + min(W, p.width), max(0, (p.height - H) // 2) + min(H, p.height))), (max(0, (W - p.width) // 2), max(0, (H - p.height) // 2)))
        sheet.paste(cell, (i % 6 * W, i // 6 * H))
    sheet.convert("RGB").save(OUT + "/spaces.webp", quality=84, method=5); print(" ".join(names))
    # 农场：草地、田、三种房间、家具、林地、沼泽
    T = 160; keep = {}
    e = at("revised/empty_slots.png"); keep["grass"] = [e.crop((i * 244, 0, i * 244 + 244, 244)) for i in range(7)]
    keep["field"] = [at("revised/field.png")]; r = at("revised/rooms.png"); keep["room"] = [r.crop((i * 370, 0, i * 370 + 370, 374)) for i in range(3)]
    f = at("revised/room_layouts.png"); keep["stuff"] = [f.crop((i % 4 * 362, i // 4 * 370, i % 4 * 362 + 362, i // 4 * 370 + 370)) for i in range(16)]
    keep["terrain"] = [at("moor/terrain/forest.webp"), at("moor/terrain/moor.webp")]
    for name, list_ in keep.items():
        s = Image.new("RGBA", (T * len(list_), T))
        for i, im in enumerate(list_): s.paste(im.resize((T, T), Image.LANCZOS), (i * T, 0))
        s.save(OUT + f"/{name}.webp", quality=84, method=5)
    # 零件：货物、箭头、标记。裁成单张，方便动画里直接用
    m = at("revised/meeples.png"); parts = {
        "wood": (.6, .78, 58.4507, 21.7766, 3413.33), "clay": (.64, .74, 97.127, 8.61196, 3200), "reed": (.72, .82, 14.1194, 21.821, 2844.44), "stone": (.64, .8, 36.9456, 21.7988, 3200), "grain": (.75, .79, 54.5869, 21.7877, 2730.67),
        "vegetable": (.82, .8, 77.0791, 21.7325, 2694.74), "food": (.8, .8, 41.0061, 21.7988, 2560), "begging": (.8, .8, 50.1524, 21.7988, 2560), "sheep": (.98, .76, 80.7692, 8.62069, 2089.8), "boar": (1.118, .78, 63.8342, 21.7766, 1735.59), "cattle": (1.104, .82, 18.57, 21.821, 1969.23),
        "score": (.8, .8, 45.5793, 21.7988, 2560), "harvest": (1.25, 1, 8.62866, 21.8543, 2027.72), "bread": (1.1, .74, .526316, 21.8989, 1383.78), "first": (.4, .9, 93.9333, .523834, 2925.71), "field-icon": (1.1, .6, 43.5094, 15.0415, 890.435), "pasture": (1.1, 1.1, 93.3536, 8.61632, 2659.74),
        "room-wood": (1.5, .8, 74.5923, 8.62506, 1393.2), "room-clay": (1.5, .8, 88.5324, 8.62069, 1393.2), "room-stone": (1.5, .8, 71.6544, 21.7766, 1365.33),
    }
    os.makedirs(OUT + "/bit", exist_ok=True)
    for name, (w, h, px, py, size) in parts.items():
        full = w * size / 100; k = 2048 / full; bw, bh = w * k, h * k; x, y = (2048 - bw) * px / 100, (2048 - bh) * py / 100
        p = m.crop((round(x), round(y), round(x + bw), round(y + bh))); p.crop(p.getbbox()).save(OUT + f"/bit/{name}.webp", quality=90, method=5)
    for name in ("fuel", "horse"): p = at(f"moor/icons/{name}.png"); p = p.crop(p.getbbox()); p.thumbnail((96, 96), Image.LANCZOS); p.save(OUT + f"/bit/{name}.webp", quality=90)
    p = at("revised/grain_veg_stack.png"); p.save(OUT + "/bit/stack.webp", quality=90)
    # 人物、畜栏、围栏只取灰的那个，颜色由页面按玩家染
    for name, w in (("farmers", 125), ("stables", 99), ("fences", 142)): p = at(f"revised/{name}.png"); p = p.crop((w * 4, 0, w * 5, p.height)); p.crop(p.getbbox()).save(OUT + f"/bit/{name[:-1]}.webp", quality=90)
    j = Image.open(os.path.join(SRC, "revised/majors_icons.jpg")).convert("RGB")
    for i in range(10): j.crop((i % 5 * 200 + 1, i // 5 * 174 + 1, i % 5 * 200 + 199, i // 5 * 174 + 173)).save(OUT + f"/card/major-{i}.webp", quality=86)
    b = Image.open(os.path.join(SRC, "revised/background.jpg")).convert("RGB"); b.save(OUT + "/meadow.webp", quality=80)
    s = Image.open(os.path.join(SRC, "through-the-seasons/through-the-seasons-clean-background.jpg")).convert("RGB"); s.thumbnail((900, 900)); s.save(OUT + "/seasons.webp", quality=80)

def card(job):
    im = Image.open(job[0]).convert("RGBA"); im = im.crop(im.getbbox()); im.thumbnail((300, 300), Image.LANCZOS); im.save(f"{OUT}/card/{job[1]}.webp", quality=80, method=4)
def cards():
    g = lambda p: sorted(glob.glob(os.path.join(SRC, p))); base = lambda f: os.path.basename(f)[:-4]
    jobs = [(f, base(f)) for p in ["revised/deck[A-E]/*.png", "player56/[A-D]*.png", "moor/minor/M*.png", "parents/portrait/*.png", "classic/*/C*.png"] for f in g(p)] + [(f, "mj-" + base(f)) for f in g("moor/major/M*.png")]
    with cf.ProcessPoolExecutor(3) as pool: list(pool.map(card, jobs, chunksize=16))
    print(len(jobs), "张卡图")
if what in ("all", "sprites"): sprites()
if what in ("all", "cards"): cards()
