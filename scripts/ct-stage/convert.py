"""把渲染出来的 png 压成网页用的 webp：python3 convert.py 渲染目录 牌面目录 宋体.ttf"""
import sys, os, glob, math, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/assets/ct"); os.makedirs(D, exist_ok=True); A, B = sys.argv[1:3]
def save(i, n, q=86, w=None):
    if w and i.width > w: i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS)
    i.save(f"{D}/{n}.webp", quality=q, method=5)
def shade(i):
    """影子层：四周那层雾一样的灰去掉，只留真正的影子，靠画面边上淡出去"""
    a = np.asarray(i.convert("RGBA")).astype(np.float32); al = a[..., 3] / 255; dark = a[..., :3].max(-1) < 26; h, w = al.shape; y, x = np.mgrid[0:h, 0:w]; edge = np.clip(np.minimum(np.minimum(x, w - 1 - x) / (w * .16), np.minimum(y, h - 1 - y) / (h * .12)), 0, 1); s = np.clip((al - .30) / .70, 0, 1) * .62 * edge
    a[..., 3] = np.where(dark & (al < .97), s, al) * 255; return Image.fromarray(a.astype(np.uint8))
def one(f):
    n = os.path.basename(f)[:-4]; k = n.split("-")[0]
    if k in ("forest", "pasture", "fields", "hills", "mountain", "desert", "river", "lake", "swamp", "oasis", "castle", "depot", "council", "shoal", "spice"): save(Image.open(f).convert("RGBA"), n, 88)
    elif k in ("settlement", "city", "robber", "token", "frame", "shell") or k.startswith("road"): save(shade(Image.open(f)), n, 90)
    elif k in ("wood", "brick", "wool", "wheat", "ore") : save(Image.open(f).convert("RGBA"), n, 90, 224)
    elif k in ("scaf", "sign") or k.startswith("coast"): save(Image.open(f).convert("RGBA"), n, 86)
    elif k in ("gold", "fog", "ship0", "ship1", "ship2", "war0", "war1", "war2", "pirate", "pirate2", "mark"): save(Image.open(f).convert("RGBA"), n, 88)
    elif k in ("village", "fort", "beach", "cloth", "lair", "wonder"): save(shade(Image.open(f)), n, 88, 440 if k == "wonder" else None)
    elif k in ("knight1a", "knight1b", "knight2a", "knight2b", "knight3a", "knight3b", "walla", "wallb", "metro0", "metro1", "metro2", "merchant", "raider", "barb0", "barb1", "barb2", "camel0", "camel1", "camel2", "camel3", "rider", "cart", "bridge0", "bridge1", "bridge2", "rubble", "harbor", "settler", "crew", "corsair", "peg", "den"): save(shade(Image.open(f)), n, 88)
    elif k in ("step0", "step1", "step2"): i = Image.open(f).convert("RGBA"); a = np.asarray(i).copy(); a[..., 3] = np.where((a[..., :3].max(-1) < 60) & (a[..., 3] < 247), 0, a[..., 3]); i = Image.fromarray(a); b = i.getchannel("A").point(lambda v: 255 if v > 200 else 0).getbbox(); m = round(max(b[2] - b[0], b[3] - b[1]) / 2 * 1.02); x, y = (b[0] + b[2]) // 2, (b[1] + b[3]) // 2; save(i.crop((x - m, y - m, x + m, y + m)), n, 88, 340)
    elif k in ("fishery", "fish1", "fish2", "fish3", "boot", "gcoin", "tmark", "load0", "load1", "load2", "load3", "haul", "sack", "lead", "skill"): save(Image.open(f).convert("RGBA"), n, 90)
    elif k.startswith("pier"): save(Image.open(f).convert("RGBA"), n, 86)
def fresh(f): o = f"{D}/{os.path.basename(f)[:-4]}.webp"; return os.path.exists(o) and os.path.getmtime(o) > os.path.getmtime(f)   # 没变过的不重压
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(4) as ex: list(ex.map(one, [f for f in sorted(glob.glob(A + "/*.png")) if not fresh(f)]))
# 海上的小帆船：蓝帆、红帆各一艘，影子不要
for i, n in enumerate(("ship1-red", "ship2-blue")):
    if not os.path.exists(f"{A}/{n}.png"): continue
    a = np.asarray(Image.open(f"{A}/{n}.png").convert("RGBA")).astype(np.float32); d = (a[..., :3].max(-1) < 26) & (a[..., 3] < 247); a[..., 3] = np.where(d, 0, a[..., 3]); save(Image.fromarray(a.astype(np.uint8)), f"boat{i}", 88, 200)
old = lambda n, f: os.path.exists(f"{D}/{n}.webp") and os.path.getmtime(f"{D}/{n}.webp") > os.path.getmtime(f)
for kind in "ab":
    if not os.path.exists(f"{A}/die{kind}1-00.png") or old("die" + kind, f"{A}/die{kind}1-00.png"): continue
    fs = [[f"{A}/die{kind}{n}-{i:02d}.png" for i in range(18)] for n in range(1, 7)]
    if not all(os.path.exists(f) for r in fs for f in r): print("骰子还没画全", kind); continue
    w, h = Image.open(fs[0][0]).size; s = Image.new("RGBA", (w * 18, h * 6))
    for y, r in enumerate(fs):
        for x, f in enumerate(r): s.paste(Image.open(f).convert("RGBA"), (x * w, y * h))
    save(s, "die" + kind, 88)
sails = [f"{A}/sail-{i:02d}.png" for i in range(12)]
if all(map(os.path.exists, sails)) and not old("sails", sails[0]):
    w, h = Image.open(sails[0]).size; s = Image.new("RGBA", (w * 12, h)); [s.paste(Image.open(f).convert("RGBA"), (i * w, 0)) for i, f in enumerate(sails)]; save(s, "sails", 86, 12 * 200)
fs = [[f"{A}/diee{n}-{i:02d}.png" for i in range(18)] for n in range(1, 5)]   # 城市与骑士的事件骰：船、绿、黄、蓝
if all(os.path.exists(f) for r in fs for f in r) and not old("diee", fs[3][17]):
    w, h = Image.open(fs[0][0]).size; s = Image.new("RGBA", (w * 18, h * 4)); [s.paste(Image.open(f).convert("RGBA"), (x * w, y * h)) for y, r in enumerate(fs) for x, f in enumerate(r)]; save(s, "diee", 88)
# 牌：场景垫底，牌框压上去，名牌上写字
NAME = {"dev-knight": "骑士", "dev-roads": "修路队", "dev-plenty": "丰收年", "dev-mono": "垄断", "dev-vp": "名胜", "res-wood": "木材", "res-brick": "砖块", "res-wool": "羊毛", "res-wheat": "小麦", "res-ore": "矿石"}
PROG = {"sci": {"alchemy": "炼金术", "crane": "起重机", "engineer": "工程学", "invent": "发明", "irrigate": "灌溉", "medicine": "医药", "mining": "采矿", "roads": "筑路", "smith": "锻造", "print": "印刷术"}, "tra": {"harbor": "商业港口", "guild": "行会会费", "merchant": "商人", "fleet": "商船队", "resmono": "资源垄断", "trademono": "贸易垄断"}, "pol": {"charter": "宪法", "diplomat": "外交", "warlord": "鼓舞士气", "spy": "间谍", "intrigue": "阴谋", "sabotage": "破坏", "tax": "税收", "treason": "背叛", "wedding": "婚礼"}}
FR = {}; [(NAME.__setitem__(f"prog-{k}", t), FR.__setitem__(f"prog-{k}", d)) for d, q in PROG.items() for k, t in q.items()]; NAME |= {"res-paper": "纸", "res-cloth": "布", "res-coin": "钱币"}
EV = {"day": "晴朗的一天", "calm": "风平浪静", "conflict": "冲突", "quake": "地震", "plague": "瘟疫", "good": "好邻居", "help": "邻里互助", "year": "丰收之年", "robber": "强盗来袭", "flee": "强盗逃跑", "joust": "骑士比武", "trade": "贸易优势"}; WC = {"levy": "册封骑士", "swift": "快马骑士", "seize": "擒获", "turn": "叛变"}
NAME |= {f"ev-{k}": t for k, t in EV.items()} | {f"wc-{k}": t for k, t in WC.items()} | {"dev-swift": "快速旅程"}; FR |= {f"ev-{k}": "event" for k in EV} | {f"wc-{k}": "war" for k in WC}
def fit(i, w, h): k = max(w / i.width, h / i.height); i = i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS); x, y = (i.width - w) // 2, (i.height - h) // 2; return i.crop((x, y, x + w, y + h))
for n, t in NAME.items():
    f = f"{B}/{n}.png"; fr = f"{B}/frame-{FR.get(n) or ('dev' if n[0] == 'd' else n[4:])}.png"; good = "good-" if n in ("res-paper", "res-cloth", "res-coin") else ""
    if not os.path.exists(f) or old(n if n[0] in "dpew" else "card-" + good + n[4:], f): continue
    if not (os.path.exists(f) and os.path.exists(fr)): print("缺", n); continue
    fr = Image.open(fr).convert("RGBA"); W, H = fr.size; u = H / 4.04; art = Image.open(f).convert("RGBA"); m = Image.new("L", (W, H), 0); w, h = 2.56 * u, 3.56 * u; ImageDraw.Draw(m).rounded_rectangle((W / 2 - w / 2, H / 2 - h / 2, W / 2 + w / 2, H / 2 + h / 2), .08 * u, 255)
    c = Image.new("RGBA", (W, H)); c.paste(fit(art, W, H), (0, 0), m); sh = Image.new("RGBA", (W, H)); sh.putalpha(fr.getchannel("A").filter(ImageFilter.GaussianBlur(W * .014)).point(lambda v: int(v * .55))); sh.putalpha(Image.composite(sh.getchannel("A"), Image.new("L", (W, H), 0), m)); c = Image.alpha_composite(Image.alpha_composite(c, sh), fr)
    d = ImageDraw.Draw(c); y = H / 2 + 1.5 * u; ft = ImageFont.truetype(sys.argv[3], round(.30 * u)); ft.set_variation_by_axes([900]); sp = .10 * u; tw = sum(d.textlength(x, ft) for x in t) + sp * (len(t) - 1); x = W / 2 - tw / 2
    for q in t: d.text((x, y), q, "#3a2212", ft, anchor="lm"); x += d.textlength(q, ft) + sp
    if n[0] in "dpew": save(c, n, 88, 480)
    else: save(c, "card-" + good + n[4:], 88, 240); a = art; k = a.width; save(a.crop((round(k * .06), round(a.height * .20), round(k * .94), round(a.height * .20 + k * .98))), "art-" + good + n[4:], 86, 260)
f = f"{B}/frame-back.png"; os.path.exists(f) and save(Image.open(f).convert("RGBA"), "dev-back", 88, 300)

for k in ("sci", "tra", "pol", "event", "war"): f = f"{B}/back-{k}.png"; os.path.exists(f) and save(Image.open(f).convert("RGBA"), "back-" + k, 88, 300)
for k in ("paper", "cloth", "coin"):   # 透明的小图标：裁到物体边上再居中放大
    f = f"{B}/good-{k}.png"
    if os.path.exists(f):
        i = Image.open(f).convert("RGBA"); b = i.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox(); i = i.crop(b); m = round(max(i.size) * 1.06); o = Image.new("RGBA", (m, m)); o.paste(i, ((m - i.width) // 2, (m - i.height) // 2)); save(o, "good-" + k, 90, 224)
