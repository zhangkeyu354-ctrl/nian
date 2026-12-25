"""九张肖像：19 世纪公有领域的木口版画动物，加上 hats.py 的帽子刻成同样的线，套成三色。
动物来自 BHL（Biodiversity Heritage Library）公开扫描：
  狗  Hugh Dalziel《British Dogs》1879，法国巴吉度犬 Model
  猫  Harrison Weir《Our Cats and All About Them》1889，波斯猫 Tim
  鸟  William Yarrell《A History of British Birds》第三卷 1843，海鹦
用法：python engrave.py 帽子目录 原图目录 输出目录"""
import io, pathlib, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from scipy.interpolate import splev, splprep

W, H = 720, 900   # 画心大小，出图再缩
INK = np.array([33, 38, 58]) / 255
HAT = {"red": ((205, 62, 48), (92, 16, 22)), "blue": ((38, 128, 158), (8, 38, 66)), "yellow": ((243, 183, 52), (112, 60, 10))}
BAND = {"red": (150, 34, 34), "blue": (20, 44, 74), "yellow": (44, 48, 70)}
SRC = {  # 书、页、转角、放大倍数、画心左上角在原图的位置
    "dog": ("britishdogstheir00dalzrich", 14, -90), "cat": ("ourcatsallaboutt00weir", 39, 0), "bird": ("historyofbritish03will", 372, 0)}
VIEW = {"dog": (.72, 486, 75), "cat": (.82, 198, 330), "bird": (1.35, 754, 319)}
OUT = {
    "dog": [(952,411),(905,420),(860,437),(825,460),(800,485),(770,497),(745,510),(732,535),(727,570),(718,600),(713,640),(712,690),(700,715),(685,745),(678,775),(686,810),(699,840),(702,880),(703,940),(722,985),(745,999),(770,975),(800,945),(822,918),(832,935),(850,960),(858,985),(853,1010),(848,1027),(828,1055),(808,1100),(794,1150),(791,1180),(800,1230),(820,1275),(850,1310),(900,1350),(930,1420),(1000,1560),(1700,1560),(1700,1030),(1640,985),(1540,945),(1485,905),(1400,855),(1330,815),(1282,793),(1280,790),(1292,765),(1303,735),(1306,695),(1298,655),(1280,622),(1256,603),(1240,583),(1205,555),(1190,545),(1180,515),(1165,480),(1140,457),(1110,452),(1070,445),(1040,428),(1000,418)],
    "cat": [(393,578),(430,590),(470,615),(505,640),(560,635),(620,630),(690,630),(730,600),(770,570),(800,562),(812,575),(817,620),(824,680),(845,703),(885,728),(940,755),(965,800),(985,850),(975,890),(962,948),(1045,952),(1095,980),(1130,980),(1160,1010),(1200,1040),(1330,1120),(1330,1700),(268,1700),(272,1400),(292,1300),(320,1230),(322,1190),(312,1160),(322,1130),(300,1100),(286,1080),(276,990),(286,950),(300,890),(306,840),(312,810),(345,775),(365,740),(395,722),(389,660),(385,610)],
    "bird": [(1030,501),(1060,508),(1110,522),(1150,545),(1185,580),(1206,602),(1150,630),(1085,655),(1065,665),(1058,690),(1057,730),(1070,760),(1085,810),(1092,870),(1085,930),(1070,970),(1050,1010),(1000,1100),(940,1190),(900,1230),(700,1400),(520,1400),(540,1300),(600,1200),(640,1100),(660,1020),(700,900),(735,830),(780,770),(830,725),(870,695),(890,670),(897,640),(893,600),(897,570),(915,540),(945,520),(990,508)]}
CORNER = {"dog": {(858,985),(1282,793),(1280,790),(822,918)}, "cat": {(393,578),(800,562),(812,575),(962,948)}, "bird": {(1206,602),(1085,655),(1030,501)}}
#            帽子：头宽对应的半径（像素）、帽口中心在画心里的位置、歪几度、要不要镜像
WEAR = {"dog": {"blue": (134, 344, 280, -8, 0), "yellow": (150, 344, 274, -8, 0), "red": (150, 344, 262, -9, 0)},
        "cat": {"blue": (118, 330, 262, 6, 0), "yellow": (124, 330, 262, 6, 0), "red": (136, 330, 262, 7, 0)},
        "bird": {"blue": (112, 250, 250, 17, 1), "yellow": (118, 250, 248, 17, 1), "red": (130, 256, 256, 13, 1)}}
#            猫耳朵露在帽子前面
FRONT = {"cat": [[(393,578),(430,590),(472,617),(488,640),(470,668),(440,720),(405,738),(389,660),(385,610)], [(800,562),(812,575),(817,620),(824,680),(840,720),(800,730),(752,690),(722,640),(733,600),(770,570)]]}
smooth = lambda a, lo, hi: (lambda t: t * t * (3 - 2 * t))(np.clip((a - lo) / (hi - lo), 0, 1))

def curve(p, corner):
    """两个尖角之间走样条，尖角保留"""
    n = len(p); at = [i for i, q in enumerate(p) if q in corner] or [0]; out = []
    for a, b in zip(at, at[1:] + [at[0] + n]):
        q = np.array([p[i % n] for i in range(a, b + 1)], float)
        if len(q) < 4: out += q.tolist(); continue
        t, _ = splprep(q.T, s=len(q) * 2.5, k=3); out += np.array(splev(np.linspace(0, 1, len(q) * 10), t)).T.tolist()
    return [tuple(x) for x in out]
def fetch(name, cache):
    bar, page, turn = SRC[name]; f = cache / f"{name}.png"
    if not f.exists(): cache.mkdir(parents=True, exist_ok=True); Image.open(io.BytesIO(urllib.request.urlopen(f"https://bhl-open-data.s3.amazonaws.com/images/{bar}/{bar}_{page:04d}.jp2").read())).convert("L").rotate(turn, expand=True).save(f)
    return Image.open(f)
def place(im, name, k=1, res=Image.LANCZOS):
    z, x, y = VIEW[name]; return im.transform((W * k, H * k), Image.AFFINE, (1 / z / k, 0, x, 0, 1 / z / k, y), Image.BICUBIC, fillcolor=255 if im.mode == "L" else 0)
def animal(name, cache):
    """返回墨线浓度和剪影"""
    src = fetch(name, cache); k = 2; z, x0, y0 = VIEW[name]
    g = np.asarray(place(src, name, k), float)
    paper = nd.gaussian_filter(nd.maximum_filter(nd.zoom(g, .125, order=1), 9), 6); paper = nd.zoom(paper, (g.shape[0] / paper.shape[0], g.shape[1] / paper.shape[1]), order=1)
    if name != "cat": paper = np.percentile(paper, 60)
    ink = 1 - smooth(g / paper, *{"dog": (.34, .74), "cat": (.42, .82), "bird": (.36, .80)}[name])
    shape = lambda pts: np.asarray(poly(pts, name, k), float) / 255
    m = shape(curve(OUT[name], CORNER[name]))
    if name == "cat":  # 毛边：靠近轮廓的墨线也算身体
        core = m > .5; near = nd.binary_dilation(core, iterations=26); hair = nd.gaussian_filter(nd.binary_closing((ink > .4) & near, iterations=4).astype(float), 1.6) > .42; lab, n = nd.label(hair | core); m = nd.gaussian_filter(nd.binary_fill_holes(lab == lab[core][len(lab[core]) // 2]).astype(float), .9)
        cut = shape([(1000,700),(958,745),(1330,640),(1330,1120),(1200,1036),(1130,982),(1045,950),(966,947),(988,860),(968,795)]); m = np.minimum(m, 1 - cut * (1 - core))
    else:  # 描一圈边，把浅色的胸口和背景分开
        e = nd.gaussian_filter((m > .5).astype(float), 1.2); rim = np.clip(1 - np.abs(nd.distance_transform_edt(m > .5) - 1.6) / 2.1, 0, 1); ink = np.maximum(ink, rim * .92); m = e
    small = lambda a: np.asarray(Image.fromarray((a * 255).astype("u1")).resize((W, H), Image.LANCZOS), float) / 255
    front = np.zeros((H, W)) if name not in FRONT else small(np.max([shape(p) for p in FRONT[name]], 0) * m)
    return small(ink * m), small(m), front
def poly(pts, name, k):
    z, x, y = VIEW[name]; s = 2; im = Image.new("L", (W * k * s, H * k * s)); ImageDraw.Draw(im).polygon([((a - x) * z * k * s, (b - y) * z * k * s) for a, b in pts], fill=255); return im.resize((W * k, H * k), Image.BOX)
def hat(name, d, radius):
    """把渲染的明暗刻成线：线沿着帽子绕圈，越暗越粗，最暗处再压一层竖线"""
    k = 3; unit = d["s"].shape[0] / 4.2; size = int(round(4.2 * radius * k)); z = size / d["s"].shape[0]
    up = lambda a, o=1: nd.zoom(a, z, order=o); alpha, part = up(d["alpha"]).clip(0, 1), up(d["part"], 0); fill = nd.distance_transform_edt(d["part"] < .5, return_distances=False, return_indices=True); s, th = up(d["s"][tuple(fill)]), up(d["th"][tuple(fill)], 0)
    a = np.clip(up(d["shade"]) / np.maximum(alpha, .05), 0, 1) ** .5; lo, hi = np.percentile(a[alpha > .9], [2, 97]); tone = 1 - np.clip((a - lo) / (hi - lo), 0, 1)
    gx, gy = np.gradient(nd.gaussian_filter(s, 1.0)); dens = np.hypot(gx, gy)
    step = 7.6 * k / (radius * k)  # 正对着时每 7.6 像素一条线
    wave = lambda v: np.abs(((v / step) % 1) - .5) * 2
    lines = wave(s + (.004 * np.sin(th * 31) if name == "red" else 0)); crowd = smooth(dens * radius * k, .0, 1.0)
    want = np.where(part == 2, .30 + .6 * tone, .05 + .86 * tone)
    line = smooth(lines, 1 - want - .16, 1 - want + .16); per = 7 / radius; across = np.abs(((th / per) % 1) - .5) * 2; line = np.maximum(line, smooth(across, .72 - .5 * tone, 1.0 - .5 * tone) * smooth(tone, .62, .86) * (part != 3))
    if name == "yellow": weave = np.abs(((th / (9 / radius) + np.floor(s / step) * .5) % 1) - .5) * 2; line = np.maximum(line, smooth(weave, .80, .93) * smooth(lines, .15, .5) * .8 * (part == 1))
    if name == "red": rib = np.abs(((th / (7 / radius)) % 1) - .5) * 2; line = np.where(part == 2, smooth(rib, .35, .75), line)
    line = np.where(crowd < .08, .35 + .5 * tone, line)
    edge = np.zeros_like(line); solid = nd.binary_fill_holes(alpha > .5)
    for q in (1, 2, 3): r = nd.binary_closing(part == q, iterations=2); edge = np.maximum(edge, np.clip(1 - np.abs(nd.distance_transform_edt(r) - 1.2) / 3.0, 0, 1) * r)
    line = np.maximum(line, edge); al = nd.gaussian_filter(solid.astype(float), 1); base, dark = (np.array(c) / 255 for c in HAT[name]); rgb = np.where((part == 2)[..., None], np.array(BAND[name]) / 255, base); rgb = rgb * (1 - .10 * tone[..., None]) + .07 * smooth(1 - tone, .7, .9)[..., None] * (part != 2)[..., None]
    if name != "red": line = np.where(part == 2, line * .55, line)
    rgb = rgb * (1 - line[..., None]) + dark * line[..., None]
    return Image.fromarray((np.dstack([rgb.clip(0, 1), al]) * 255).astype("u1"), "RGBA"), k, size
def dress(name, colour, art, d):
    ink, body, front = art; r, cx, cy, tilt, flip = WEAR[name][colour]; im, k, size = hat(colour, d, r)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    big = Image.new("RGBA", (W * k, H * k)); mid = size / 2; top = mid + .7 * r * k * .97  # 帽口在图里的高度
    im = im.rotate(tilt, Image.BICUBIC, center=(mid, top)); big.paste(im, (int(cx * k - mid), int(cy * k - top))); q = np.asarray(big.resize((W, H), Image.LANCZOS), float) / 255
    ha = q[..., 3] * (1 - front); under = np.zeros((H, W, 3)) + np.array([252, 248, 238]) / 255
    drop = nd.shift(nd.gaussian_filter(ha, 5), (13, 3)) * body * (1 - ha); shade = np.clip(ink + drop * .5 * (np.abs(((np.add.outer(np.arange(H), np.arange(W)) / 5.0) % 1) - .5) * 2 > .45), 0, 1)
    rgb = under * (1 - shade[..., None]) + INK * shade[..., None]; al = np.maximum(body, ha); rgb = rgb * (1 - ha[..., None]) + q[..., :3] * ha[..., None]
    return Image.fromarray((np.dstack([rgb, al]).clip(0, 1) * 255).astype("u1"), "RGBA")
if __name__ == "__main__":
    hats, cache, out = map(pathlib.Path, sys.argv[1:4]); out.mkdir(parents=True, exist_ok=True); H3 = {c: dict(np.load(hats / f"{c}.npz")) for c in HAT}; sheet = Image.new("RGB", (W * 3, H * 3), (226, 217, 198))
    for i, a in enumerate(SRC):
        art = animal(a, cache)
        for j, c in enumerate(HAT): im = dress(a, c, art, H3[c]); im.save(out / f"{a}-{c}.png"); sheet.paste(im, (j * W, i * H), im)
    sheet.save(out / "sheet.png")
