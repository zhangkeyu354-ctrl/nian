"""魔法运动员立体赛道竖着看时的场内：铺满的手绘地面，加上从原版棋盘剪下来的标题大字和小布景。
用法：python scripts/ma-stage/infield.py（需要 pillow numpy scipy）。输出到 apps/web/src/ma/props/。
横着看用的是原版棋盘图，不需要这些。"""
import math, os, random
from PIL import Image, ImageDraw
from props import CUT, art, cut, out

# 名字: (取自哪条招牌, 输出高度, 沿轮廓的多边形 —— 占招牌取景框的百分比)
WORDS = {
    "mild-t1": ("mild", 230, [(27.2,14),(35.5,14),(36,7),(41,7),(41.5,14),(49.5,16),(49.6,82),(26.2,82),(26.2,62),(27,60)]),
    "mild-t2": ("mild", 230, [(50.3,13),(59.3,14),(59.7,7),(63.8,7),(64.2,15),(72,15.500),(72,82),(49.6,83)]),
    "mild-d": ("mild", 170, [(72.6,44),(75,38),(79,46),(81,37),(84,40),(84,56),(81,60),(81,74),(74,73),(72.4,60)]),
    "wild-t1": ("wild", 230, [(26.4,21.5),(36.6,21.5),(37,14),(41,14),(41,21),(50.3,22),(50.4,80),(28.8,80)]),
    "wild-t2": ("wild", 230, [(50.7,21.500),(61,21.500),(61.3,14),(65,14),(66,21),(79.6,19),(80,45),(80,80),(51.7,80)]),
    "wild-d": ("wild", 130, [(79.9,62),(86.4,62),(86.4,79),(84.2,82),(84,90),(81.6,90),(81.4,81),(79.9,78)]),
    "twisty-t1": ("twisty", 230, [(15.6,29.500),(28,29),(28.4,23),(32.5,23),(33,29),(49,29),(48.8,45),(45.4,92),(17,92),(16.4,57),(15.6,55)]),
    "twisty-t2": ("twisty", 230, [(49.3,29.500),(61.8,29.500),(62.200,23),(65.600,23),(66,29),(74.8,29),(76.600,66),(76.600,92),(50.500,92),(51,56),(49.3,55)]),
    "twisty-d": ("twisty", 130, [(88.8,80),(93,74),(97.5,74),(100,70),(100,93),(88.8,92)]),
    "whirly-t1": ("whirly", 230, [(17,33),(32,33),(32,26.500),(35.7,26.500),(36,33),(51.4,34),(49.6,95),(18.500,95)]),
    "whirly-t2": ("whirly", 230, [(51.8,38),(53.4,40),(54.6,47),(56.4,45),(57,34),(81,35),(82.500,60),(82.3,97),(52.600,96)]),
    "whirly-d": ("whirly", 190, [(49.2,10),(51,0),(56,4),(56.500,46),(54,47),(49.2,30)]),
}
def words():
    for name, (sign, h, poly) in WORDS.items():
        f, l, t, r, b, _ = CUT[sign + "-sign"]
        W, H = Image.open(art + f).size
        w0, h0 = int(r*W) - int(l*W), int(b*H) - int(t*H); k = max(1, round(420 / h0))
        cut(name, (f, l, t, r, b, h), poly, (24, 24, 24 + w0*k, 24 + h0*k))  # 24 是 cut() 里加的边

# ---------- 地面：正着画（上 = 往远处跑），最后转 90° 贴回棋盘 ----------
INK = "#15121c"
S = 480                      # 每单位像素（最后缩一半）
X0 = {"mild": .098, "wild": .093, "twisty": .113, "whirly": .113}  # 和 board3.ts 的 SCENE.inner 一致
X1, Y0, Y1 = .904, .303, .699

def ground(name):
    f = CUT[name + "-sign"][0]; bw, bh = Image.open(art + f).size
    long = bw / bh * 3
    w, h = round((Y1 - Y0) * 3 * S), round((X1 - X0[name]) * long * S)
    base = {"mild": "#8ea03c", "wild": "#7f4aa0", "twisty": "#f0197c", "whirly": "#d6187a"}[name]
    im = Image.new("RGB", (w, h), base); d = ImageDraw.Draw(im); rnd = random.Random(name)
    def blob(x, y, r, fill, line=0, ry=None):
        n, p = 40, rnd.random() * 6; ry = ry or r
        pts = [(x + math.cos(a) * r * k, y + math.sin(a) * ry * k) for i in range(n) for a in [i / n * math.tau] for k in [1 + .07 * math.sin(3*a + p) + .04 * math.sin(5*a - p)]]
        d.polygon(pts, fill=fill)
        if line: d.line(pts + pts[:2], fill=INK, width=line, joint="curve")
    def curve(pts, width, fill):
        d.line(pts, fill=fill, width=width, joint="curve")
        for x, y in (pts[0], pts[-1]): d.ellipse((x-width/2, y-width/2, x+width/2, y+width/2), fill=fill)
    def river(body, strand, width, amp=.17, wave=2.6):
        mid = lambda y: w * (.5 + amp * math.sin(y / S * math.tau / wave))
        for r, c in ((width * S / 2 + 11, INK), (width * S / 2, body)):  # 一串圆叠出来，边缘没有折线的小缺口
            for y in range(-80, h + 81, 3): x = mid(y); d.ellipse((x-r, y-r, x+r, y+r), fill=c)
        for k in range(5):
            off = (k - 2) / 5 * width * S * .86; y = -40 + k * 90
            while y < h:
                n = rnd.randint(160, 420)
                d.line([(mid(q) + off + 5 * math.sin(q / 40), q) for q in range(y, min(h + 40, y + n), 12)], fill=strand, width=7, joint="curve"); y += n + rnd.randint(70, 190)
        return mid
    def tuft(x, y, c=INK):
        for a in (-.5, -.1, .3): d.line([(x + a*20, y), (x + a*70, y - 38 + abs(a)*20)], fill=c, width=6)
    def flower(x, y, r, petal, heart):
        for grow, c in ((7, INK), (0, petal)):
            for i in range(6):
                a = i * math.tau / 6; px, py = x + math.cos(a)*r*.62, y + math.sin(a)*r*.62; q = r*.42 + grow
                d.ellipse((px-q, py-q, px+q, py+q), fill=c)
        d.ellipse((x-r*.32, y-r*.32, x+r*.32, y+r*.32), fill=heart, outline=INK, width=6)
    def spiral(x, y, r, a, b, turns=3):
        d.ellipse((x-r-9, y-r-9, x+r+9, y+r+9), fill=INK); d.ellipse((x-r, y-r, x+r, y+r), fill=a)
        pts = [(x + math.cos(t/14)*r*.86*t/(turns*88), y + math.sin(t/14)*r*.86*t/(turns*88)) for t in range(0, turns*88)]
        d.line(pts, fill=b, width=int(r*.17), joint="curve")
    def star(x, y, r, c): 
        p = [(x + math.sin(i*math.pi/5)*r*(1 if i % 2 == 0 else .42), y - math.cos(i*math.pi/5)*r*(1 if i % 2 == 0 else .42)) for i in range(10)]; d.polygon(p, fill=c); d.line(p + p[:2], fill=INK, width=6, joint="curve")
    def scatter(step, put, mid=None, clear=0.0):
        """沿两侧交替撒小东西，不压到中间的路"""
        y, side = step * .5, 1
        while y < h:
            x = w * (.5 + side * rnd.uniform(.3, .42))
            if mid and abs(x - mid(y)) < clear * S: x = w * (.5 - side * .38)
            put(x, y); y += step * rnd.uniform(.75, 1.2); side = -side
    if name == "mild":
        for _ in range(16): blob(rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(60, 130), "#9bae46")
        mid = river("#f58a2c", "#a94f12", .27)
        for _ in range(46): 
            x, y = rnd.uniform(20, w-20), rnd.uniform(40, h)
            if abs(x - mid(y)) > .22 * S: tuft(x, y)
        pal = [("#fff8e8", "#ffbd2e"), ("#ef5fa7", "#ffbd2e"), ("#f04e23", "#ffd94a"), ("#a98ac6", "#fff8e8")]
        scatter(210, lambda x, y: flower(x, y, rnd.uniform(34, 50), *rnd.choice(pal)), mid, .26)
    elif name == "wild":
        for _ in range(16): blob(rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(60, 130), "#8d58ae")
        mid = river("#3f86cf", "#a9d8f5", .24, .19, 3.1)
        for _ in range(46):
            x, y = rnd.uniform(20, w-20), rnd.uniform(40, h)
            if abs(x - mid(y)) > .21 * S: tuft(x, y)
        def thing(x, y):
            k = rnd.randrange(3)
            if k == 0: blob(x, y, 46, "#b9b9bd", 8, 34); d.line([(x-16, y-6), (x+4, y+6)], fill=INK, width=5)
            elif k == 1:
                d.ellipse((x-42, y-42, x+42, y+42), fill="#f04e23", outline=INK, width=8)
                for a, b, q in ((-14, -10, 11), (14, 6, 9), (-6, 18, 7), (12, -20, 6)): d.ellipse((x+a-q, y+b-q, x+a+q, y+b+q), fill="#fff8e8")
            else: blob(x, y, 48, "#1d9a4a", 8, 42); tuft(x, y + 14)
        scatter(230, thing, mid, .25)
    elif name == "twisty":
        for _ in range(16): blob(rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(60, 130), "#ff3f97")
        mid = river("#36b6ee", "#ffffff", .24, .18, 2.9)
        cs = ["#fff8e8", "#ffbd2e", "#5fc24a", "#8a4fd6"]
        for _ in range(60):
            x, y, a = rnd.uniform(20, w-20), rnd.uniform(20, h-20), rnd.uniform(0, 3.1)
            if abs(x - mid(y)) > .2 * S: curve([(x-14*math.cos(a), y-14*math.sin(a)), (x+14*math.cos(a), y+14*math.sin(a))], 20, INK); curve([(x-14*math.cos(a), y-14*math.sin(a)), (x+14*math.cos(a), y+14*math.sin(a))], 10, rnd.choice(cs))
        sw = [("#fff8e8", "#f04e23"), ("#f7931e", "#a94f12"), ("#fff8e8", "#2f9e44"), ("#ffbd2e", "#f04e23")]
        scatter(250, lambda x, y: spiral(x, y, rnd.uniform(44, 58), *rnd.choice(sw)), mid, .27)
    else:
        for i in range(-2, h // 260 + 2):  # 一圈圈往外荡的波纹
            for r, c in ((300, "#e23a90"), (210, "#d6187a"), (120, "#e23a90")): d.ellipse((w/2-r, i*330+(0)-r*.6, w/2+r, i*330+r*.6), fill=c)
        for _ in range(44): star(rnd.uniform(20, w-20), rnd.uniform(20, h-20), rnd.uniform(13, 22), rnd.choice(["#ffd94a", "#fff8e8", "#7fc4f2"]))
        sw = [("#2f9e44", "#f04e23"), ("#3b6fd0", "#ffd94a"), ("#8a4fd6", "#fff8e8"), ("#ffbd2e", "#f04e23")]
        y, n = 170, 0
        while y < h: spiral(w * rnd.uniform(.3, .7), y, rnd.uniform(70, 100), *sw[n % 4], 4); n += 1; y += rnd.randint(330, 430)
    im = im.resize((w // 2, h // 2), Image.LANCZOS).transpose(Image.ROTATE_270)
    if name == "whirly": pipes(im, art + f)
    im.save(out + name + "-ground.webp", quality=82, method=6)

def pipes(im, src):
    """螺旋世界的管道有三段伸进场内：从原图剪回来（上面那段右半边被企鹅挡住，用左半边对称补上）"""
    b = Image.open(src).convert("RGB"); W, H = b.size; k = im.width / ((X1 - X0["whirly"]) * W)
    ox, oy = X0["whirly"] * W, Y0 * H
    def stick(img, poly, x, y):
        m = Image.new("L", (img.width*4, img.height*4)); ImageDraw.Draw(m).polygon([(px*4, py*4) for px, py in poly], fill=255); size = (round(img.width*k), round(img.height*k))
        im.paste(img.resize(size, Image.LANCZOS), (round((x-ox)*k), round((y-oy)*k)), m.resize(size, Image.LANCZOS))
    c, top = 1177, 246
    half = b.crop((1040, top, c, 304)); full = Image.new("RGB", (274, 58)); full.paste(half, (0, 0)); full.paste(half.transpose(Image.FLIP_LEFT_RIGHT), (137, 0))
    arc = lambda R, cy: [(137 + math.sin(a/40)*R, cy - top + math.cos(a/40)*R) for a in range(-50, 51)]
    stick(full, [p for p in arc(160, 140.5)] + [p for p in arc(113, 140.5)][::-1], 1040, top)
    low = [(205,306),(222,292),(260,266),(300,243),(350,226),(420,217),(480,219),(540,232),(600,252),(650,240),(720,230),(800,222),(880,218),(960,219),(1040,225),(1120,235),(1200,250),(1260,267),(1310,289),(1335,306)]
    x0, y0 = 1090, 535
    stick(b.crop((x0, y0, 1940, 605)), [(px/1.3636 + 950 - x0, (py-190)/1.3667 + 520 - y0 + (3 if py < 300 else 0)) for px, py in low], x0, y0)

if __name__ == "__main__":
    words()
    for n in X0: ground(n)
