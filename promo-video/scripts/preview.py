from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, cv2, glob, io, subprocess, math, random, resvg_py, imageio_ffmpeg
from functools import lru_cache
from fontTools.ttLib import TTFont
from pathlib import Path
from math import sin, cos, pi

Path(".tmp").mkdir(exist_ok=True)
ft = TTFont("public/brand/title.woff2")
ft.flavor = None
ft.save(".tmp/title.ttf")
logo = Image.open(
    io.BytesIO(resvg_py.svg_to_bytes(svg_path="public/brand/logo.svg", width=600))
).convert("RGBA")
gold = "#ffcb68"
ivory = "#fff2d6"
mint = "#72ead7"


def clamp(x):
    return max(0, min(1, x))


def ease(x):
    return 1 - (1 - clamp(x)) ** 4


def smooth(x):
    return 0.5 - 0.5 * cos(pi * clamp(x))


def pop(x):
    x = clamp(x) - 1
    return 1 + 2.4 * x**3 + 1.4 * x * x


@lru_cache(None)
def bg(k):
    y, x = np.mgrid[:1280, :720].astype("f")
    x -= 360
    y -= 610
    r = np.hypot(x, y)
    a = np.arctan2(y, x)
    base, light = [
        ((24, 10, 14), (118, 59, 24)),
        ((6, 17, 27), (13, 89, 87)),
        ((24, 6, 17), (138, 36, 35)),
        ((245, 213, 162), (255, 249, 223)),
        ((9, 15, 40), (30, 70, 145)),
        ((17, 8, 40), (108, 49, 164)),
        ((4, 10, 11), (45, 70, 51)),
        ((19, 11, 43), (53, 52, 159)),
        ((9, 28, 24), (11, 104, 74)),
    ][k]
    v = np.exp(-r * r / 225000) * (0.94 + 0.06 * np.cos(a * 32 + r * 0.004))
    noise = np.random.default_rng(3).normal(0, 2, r.shape) + 1.7 * np.sin(
        x * 0.25 + np.sin(0.014 * y) + np.sin(x * 0.035) * 4
    )
    return Image.fromarray(
        np.clip(
            np.array(base)
            + (np.subtract(light, base)) * v[:, :, None]
            + noise[:, :, None],
            0,
            255,
        ).astype("uint8")
    )


def stage(k, f):
    global im, d
    im = bg(k).copy()
    d = ImageDraw.Draw(im, "RGBA")
    for i in range(3):
        r = 315 + i * 115
        s = f * (0.32 if i % 2 else -0.4) + i * 63
        for j in range(3):
            d.arc(
                (360 - r, 610 - r, 360 + r, 610 + r),
                s + j * 120,
                s + j * 120 + 95,
                (255, 210, 124, 62),
                2,
            )
    rng = random.Random(71)
    for i in range(68):
        x = rng.randrange(720)
        y = (rng.randrange(1280) - f * rng.uniform(0.3, 1.4)) % 1280
        r = (1 + sin(i + f * 0.1)) * (5 if i % 6 == 0 else 1.3)
        d.polygon(
            [
                (
                    x + r * cos(t * pi / 4) * (1 if t % 2 == 0 else 0.22),
                    y + r * sin(t * pi / 4) * (1.45 if t % 2 == 0 else 0.22),
                )
                for t in range(8)
            ],
            (255, 213, 143, 175),
        )


def put(b, x, y, w, rot=0):
    if w < 2:
        return
    if rot or round(w) != b.width:
        h = w * b.height / b.width
        a = math.radians(rot)
        W, H = math.ceil(abs(w * cos(a)) + abs(h * sin(a))), math.ceil(
            abs(h * cos(a)) + abs(w * sin(a))
        )
        M = cv2.getRotationMatrix2D((b.width / 2, b.height / 2), rot, w / b.width)
        M[:, 2] += ((W - b.width) / 2, (H - b.height) / 2)
        b = Image.fromarray(
            cv2.warpAffine(np.asarray(b), M, (W, H), flags=cv2.INTER_CUBIC)
        )
    im.paste(b, (round(x - b.width / 2), round(y - b.height / 2)), b)


@lru_cache(None)
def label(s, z, c, font):
    ft = ImageFont.truetype(
        [
            "C:/Windows/Fonts/msyhbd.ttc",
            ".tmp/title.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
        ][font],
        z,
    )
    b = Image.new("RGBA", (int(ft.getlength(s)) + 50, z * 2))
    q = ImageDraw.Draw(b)
    for dy, col in [
        (max(2, z // 19), "#532216" if c != "#ae3028" else "#ffdfae"),
        (0, c),
    ]:
        q.text(
            (20, z + dy),
            s,
            font=ft,
            anchor="lm",
            fill=col,
            stroke_width=z // 57,
            stroke_fill=col,
        )
    return b.crop(b.getbbox())


def line(s, y, z, t, c=ivory, font=0, x=360, rot=0):
    if t < 0:
        return
    b = label(s, z, c, font)
    p = pop(t / 12)
    put(b, x, y + 62 * (1 - ease(t / 11)), b.width * p, rot - 6 * (1 - ease(t / 10)))


hall = Image.open("recordings/00-hall-full.png").convert("RGB")


def panel(b, w, r=28):
    h = round(b.height * w / b.width)
    b = b.convert("RGB").resize((w, h), 1)
    m = Image.new("L", b.size)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
    out = Image.new("RGBA", (w + 56, h + 70))
    q = ImageDraw.Draw(out)
    q.rounded_rectangle((24, 34, w + 32, h + 42), r + 4, (0, 0, 0, 165))
    out = out.filter(ImageFilter.GaussianBlur(11))
    q = ImageDraw.Draw(out)
    q.rounded_rectangle((24, 24, w + 31, h + 31), r + 4, "#f8c674")
    out.paste(b, (28, 28), m)
    return out


cards = []
for y in [
    1164,
    1770,
    2985,
    3591,
    4197,
    5409,
    6015,
    6621,
    7230,
    8442,
    9048,
    9654,
    10866,
    11475,
    12081,
    12687,
]:
    for x in [48, 606]:
        cards.append(panel(hall.crop((x, y, x + 516, y + 390)), 340, 24))


def wall(offset):
    for j in range(2):
        for i in range(-2, 8):
            y = i * 262 + 100 - offset % 262 - j * 85
            b = cards[((i + int(offset // 262)) * 2 + j) % len(cards)]
            im.paste(b, (j * 350 - 13, int(y) - 150), b)


cv2.setNumThreads(3)


def clip(n, times):
    cap = cv2.VideoCapture(glob.glob(f"recordings/0{n}*.webm")[0])
    for time in times:
        while cap.get(0) < 1000 * time and cap.grab():
            pass
        ok, b = cap.retrieve()
        assert ok
        if np.all(b[-6, -6] == 128):
            b = b[:844, :390]
        yield Image.fromarray(cv2.cvtColor(b, cv2.COLOR_BGR2RGB))


def detail(b, box):
    return b.crop(tuple(round(x * b.width / 390) for x in box))


@lru_cache(30)
def frame(w, h):
    m = Image.new("L", (w, h))
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), 22, fill=255)
    out = Image.new("RGBA", (w + 56, h + 70))
    ImageDraw.Draw(out).rounded_rectangle((24, 34, w + 32, h + 42), 26, (0, 0, 0, 165))
    out = out.filter(ImageFilter.GaussianBlur(10))
    ImageDraw.Draw(out).rounded_rectangle((25, 25, w + 30, h + 30), 25, "#ffda92")
    return out, m


def show(b, box, w, y, t, rot=0, x=360):
    src = detail(b, box)
    h = round(w * src.height / src.width)
    base, mask = frame(w, h)
    tile = base.copy()
    tile.paste(src.resize((w, h), 1), (28, 28), mask)
    p = ease(t / 14)
    scale = 0.91 + 0.09 * p + 0.035 * smooth((t - 12) / 80)
    put(
        tile,
        x + (1 - p) * 720,
        y + 7 + 5 * sin(t * 0.056),
        tile.width * scale,
        rot + (1 - p) * 10 + 0.65 * sin(t * 0.041),
    )


def flash(t):
    if abs(t) < 5:
        d.rectangle(
            (0, 0, 720, 1280), (255, 241, 202, int(250 * smooth(1 - abs(t) / 5)))
        )


def burst(t, y):
    if not 0 < t < 18:
        return
    for i in range(24):
        a = i * pi / 12 + 0.16
        r = 100 + ease(t / 18) * 540
        d.line(
            [(360 + cos(a) * l, y + sin(a) * l) for l in [r, r + (18 - t) * 6]],
            (255, 214, 121, 210),
            5,
        )


def wave(f, y):
    for i in range(-19, 20):
        h = 4 + abs(sin(f * 0.27 + i * 0.48) * cos(i * 0.22 + f * 0.07)) * 50
        x = 360 + i * 14
        d.rounded_rectangle(
            (x - 4, y - h, x + 4, y + h), 4, mint if abs(i) < 10 else gold
        )


# Start frames at 30 fps. Each source clock is in seconds.
cuts = [0, 60, 150, 285, 450, 570, 675, 930, 1050, 1170, 1275, 1350]
shots = {
    2: (8, lambda t: 1.45 + 0.047 * t),
    3: (5, lambda t: 3.08 + 0.009 * t if t < 77 else 4.36 + 0.031 * (t - 77)),
    4: (1, lambda t: 4.37 + 0.039 * t),
    5: (6, lambda t: 2.58 + 0.033 * t),
    6: (3, lambda t: 73.53 + 0.061 * max(t - 154, 0)),
    7: (2, lambda t: 14.03 + 0.031 * t if t < 69 else 16.87 + 0.033 * (t - 69)),
    8: (7, lambda t: 7.14 + 0.026 * t if t < 65 else 12.05 + 0.034 * (t - 65)),
    9: (4, lambda t: 7.04 + 0.024 * min(t, 66)),
}


def source(j):
    n, clock = shots[j]
    return clip(n, map(clock, range(cuts[j + 1] - cuts[j])))


sources = {j: source(j) for j in shots}
room = next(clip(8, [6.8]))
faces = [panel(detail(room, (x, 280, x + 43, 329)), 94, 20) for x in [35, 85, 135, 185]]


tracks = [
    ("mild", "温和赛道", 333, 1542),
    ("wild", "狂野赛道", 270, 1477),
    ("twisty-twirl", "扭扭赛道", 281, 1335),
    ("whirly-world", "螺旋世界", 271, 1325),
]
boards = []
racers = []
for i, (slug, name, top, bottom) in enumerate(tracks):
    screen = Image.open(f"recordings/ma-extra/{slug}.png")
    boards.append(panel(detail(screen, (12, top, 378, bottom)), 260, 15))
    sheet = Image.open(f"recordings/ma-extra/{slug}-cards.png")
    x, y = [(28, 460), (200, 460), (28, 753), (200, 753)][i]
    racers.append(detail(sheet, (x, y, x + 162, y + 234)).convert("RGBA"))


def athlete(b, t):
    line("魔法运动员", 88, 53, t, gold)
    if t < 54:
        line("一代、二代，", 210, 73, t - 2)
        line("全员都能选！", 313, 71, t - 5, gold)
        for i, art in enumerate(racers):
            u = t - 4 * i
            if u < 0:
                continue
            x = 207 + i % 2 * 306
            y = 575 + i // 2 * 419
            put(
                art,
                x,
                y + 125 * (1 - ease(u / 12)),
                274 * pop(u / 15),
                (-1) ** i * (3 + 9 * (1 - ease(u / 18))),
            )
    elif t < 154:
        line("四张原版地图", 188, 63, t - 51)
        # Keep both boards fully legible between the staggered passes.
        for i, board in enumerate(boards):
            pair, side = divmod(i, 2)
            sign = 1 - 2 * side
            phase = t - 54 - 50 * pair - side * 2
            slide = smooth((t - 94 - side * 3) / 17)
            x = 193 + 334 * side + 760 * (pair - slide)
            if not -200 < x < 920:
                continue
            entrance = 1 - ease((phase + 5 * pair) / 16)
            beat = sin(pi * clamp(phase / 49))
            y = 693 + sign * (118 * entrance - 14 * sin(phase * 0.125))
            angle = sign * (6 * entrance + 2.6 * cos(phase * 0.095))
            zoom = 0.90 + 0.11 * beat + 0.09 * pair - 0.12 * entrance
            put(board, x, y, board.width * zoom, angle)
            line(tracks[i][1], 1180, 49, phase + pair * 8, gold, x=x)
    else:
        u = t - 154
        line("要跟我单挑？", 230, 78, u)
        if u < 57:
            show(b, (6, 197, 384, 568), 636, 691, u + 8, -1)
        else:
            show(b, (10, 48, 380, 421), 625, 675, u - 42, 1)
        line("那我先走两格！", 1135, 69, u - 58, gold, rot=3)
        burst(u - 73, 641)
        flash(u - 57)
    flash(t - 54)
    flash(t - 154)


@lru_cache(60)
def map_mask(h):
    # Feather the edges where the phone viewport cuts through adjacent rooms.
    y, x = np.ogrid[:h, :720]
    v = np.clip(np.minimum(y, h - 1 - y) / 54, 0, 1)
    u = np.clip((np.minimum(x, 719 - x) - 26) / 96, 0, 1)
    center = np.clip((np.abs(y - h * 0.365) - h * 0.123) / 36, 0, 1)
    fade = (1 - center + center * u) * v
    # Fade partial room names already clipped in the phone viewport.
    for level, edge, reach in [
        (0.071, x, 139),
        (0.095, 719 - x, 88),
        (0.44, x, 34),
        (0.72, x, 98),
    ]:
        vertical = np.clip((np.abs(y - h * level) - 32) / 42, 0, 1)
        horizontal = np.clip((edge - reach) / 42, 0, 1)
        fade = np.minimum(fade, np.maximum(vertical, horizontal))
    return Image.fromarray((255 * fade * fade * (3 - 2 * fade)).astype("uint8"))


def draw(f):
    j = max(i for i, v in enumerate(cuts) if f >= v)
    t = f - cuts[j]
    stage([0, 0, 1, 4, 2, 8, 5, 6, 7, 3, 0][j], f)
    if j in sources:
        b = next(sources[j])
    if j == 0:
        for i in range(6):
            a = i * pi / 3 + 0.16 + t * 0.002
            r = 680 - 215 * ease(t / 19) + 310 * smooth((t - 44) / 16)
            put(
                cards[i],
                360 + sin(a) * r * 1.03,
                610 + cos(a) * r,
                292,
                -i * 9 + t * 0.2,
            )
        put(
            logo,
            360,
            449,
            286 * pop((t + 4) / 18),
            -25 * (1 - ease(t / 18)) + 3 * sin(t * 0.1),
        )
        line("和朋友，", 657, 65, t - 3)
        line("再来一局", 790, 118, t - 10, gold, 1)
        burst(t - 9, 555)
    elif j == 1:
        wall(3190 * smooth(t / 62) + t * 0.68)
        d.rectangle((0, 0, 720, 1280), (15, 5, 8, int(158 * ease((t - 32) / 15))))
        if t >= 34:
            line("39", 514, 336, t - 34, gold, 2, rot=5)
            line("款桌游", 765, 123, t - 40, ivory, rot=5)
            burst(t - 40, 622)

    elif j == 2:
        line("开个语音房", 133, 80, t, gold)
        wave(t, 268)
        show(b, (10, 129, 380, 499), 621, 655, t)
        for i, start in enumerate([6, 20, 50, 94]):
            u = t - start
            if u >= 0:
                x = 126 + 156 * i
                y = 1045 + 5 * sin(0.16 * t + i)
                r = 52 + 36 * ease(u / 17)
                if u < 17:
                    d.ellipse(
                        (x - r, y - r, x + r, y + r),
                        outline=(113, 255, 210, round(230 * (1 - u / 17))),
                        width=4,
                    )
                put(faces[i], x, y, 144 * pop(u / 13), -13 * (1 - ease(u / 12)))
        line(
            "发链接，等朋友入座" if t < 78 else "换游戏，语音也不断",
            1180,
            54,
            t - 14 if t < 78 else t - 78,
        )
    elif j == 3:
        line("截码战", 110, 55, t, mint)
        line(
            "我猜 3、2、4！" if t < 77 else "真截到了！",
            236,
            75,
            t - 2 if t < 77 else t - 77,
        )
        if t < 77:
            show(b, (23, 119, 367, 520), 626, 691, t, -1)
            for i, digit in enumerate("324"):
                line(digit, 1140, 104, t - 15 - i * 14, mint, 2, 210 + 150 * i)
        else:
            show(b, (13, 304, 377, 646), 635, 616, t - 60, 1)
            show(b, (28, 182, 362, 283), 590, 1041, t - 88, -2)
            line("等等，他们也猜中了？", 1190, 49, t - 98, mint)
            burst(t - 78, 706)
        flash(t - 77)
    elif j == 4:
        line("骗子酒馆", 95, 48, t, gold)
        line("两张 A？", 201, 86, t - 2)
        if t < 30:
            show(b, (5, 81, 385, 601), 576, 671, t, -1)
        else:
            show(b, (10, 239, 380, 606), 628, 666, t - 16, -2)
        line("我不信！", 1117, 90, t - 27, gold, rot=5)
        burst(t - 60, 665)
        flash(t - 30)
    elif j == 5:
        line("UNO", 143, 80, t, gold, 2)
        line("你出 +4？", 277, 89, t - 1)
        show(b, (52, 246, 338, 503), 635, 656, t, 2)
        line("下家摸八张！", 1060, 84, t - 65, mint, rot=-4)
        burst(t - 66, 670)
    elif j == 6:
        athlete(b, t)
    elif j == 7:
        # The game itself draws both result messages on this continuous map.
        board = detail(b, (0, 146, 390, 626))
        w = 720 + round(28 * smooth(t / 119))
        h = round(w * board.height / board.width)
        board = board.resize((w, h), Image.Resampling.LANCZOS)
        left = (w - 720) // 2
        board = board.crop((left, 0, left + 720, h))
        im.paste(board, (0, 665 - h // 2), map_mask(h))
        line("黎明杀机", 77, 52, t, "#ecab78")
        line("等我来救你！", 172, 78, t - 2)
        line("晚了，挂上了。", 1156, 70, t - 72, "#ff8063")
        flash(t - 69)
    elif j == 8:
        line("卡波", 128, 58, t, "#d9baff")
        line("你敢喊卡波？", 271, 82, t - 3)
        if t < 65:
            show(b, (6, 52, 384, 180), 620, 519, t, -2)
            show(b, (7, 530, 383, 721), 646, 877, max(0, t - 7), 2)
        else:
            show(b, (9, 350, 381, 651), 646, 674, t - 50, -1)
            line("喊错了，罚十分！", 1084, 70, t - 68, gold, rot=3)
            burst(t - 66, 718)
        flash(t - 65)
    elif j == 9:
        line("文字麻将", 132, 55, t, "#ae3028")
        line("这也能胡？", 275, 94, t - 2, "#ae3028")
        if t < 39:
            show(b, (0, 420, 390, 844), 639, 769, t, -2)
        else:
            show(b, (0, 301, 390, 640), 652, 748, t - 24, 2)
        burst(t - 48, 749)
        flash(t - 39)
    else:
        put(logo, 360, 355, 282 * pop((t + 3) / 15), 4 * sin(t * 0.08))
        line("再来一局", 600, 133, t - 2, gold, 1)
        line("打开浏览器就能玩", 790, 61, t - 9)
        line("39 款桌游，全免费", 897, 49, t - 15, mint)
        wave(t, 1055)
    for cut in cuts[1:-1]:
        if cut in (285, 570, 930, 1170, 1275) and abs(f - cut) <= 8:
            r = 800 * smooth(1 - abs(f - cut) / 8)
            for scale, color in [
                (1, gold),
                (0.91, ivory),
                (0.84, mint if cut in (285, 570, 1170) else "#ad3228"),
            ]:
                v = r * scale
                d.ellipse((360 - v, 640 - v, 360 + v, 640 + v), color)
        elif abs(f - cut) <= 7:
            x = 360 + (f - cut) * 124 * (-1 if cut in (450, 1050) else 1)
            for off, col in [(0, "#ffcd73"), (145, "#fff1d5"), (192, "#259693")]:
                w = [1050, 76, 38][[0, 145, 192].index(off)]
                l = x + off - w / 2
                if off:
                    l = x + off + 345
                d.polygon(
                    [
                        (l + 130, 0),
                        (l + w + 130, 0),
                        (l + w - 130, 1280),
                        (l - 130, 1280),
                    ],
                    col,
                )
    return im


if __name__ == "__main__":
    enc = subprocess.Popen(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-loglevel",
            "error",
            "-y",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-s",
            "720x1280",
            "-r",
            "30",
            "-i",
            "-",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=48000:cl=stereo",
            "-t",
            str(cuts[-1] / 30),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "16",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-movflags",
            "+faststart",
            "out/preview-v2.mp4",
        ],
        stdin=subprocess.PIPE,
    )
    for f in range(cuts[-1]):
        a = draw(f)
        if f % 150 == 0:
            print(f, flush=True)
        enc.stdin.write(a.tobytes())
    enc.stdin.close()
    assert enc.wait() == 0
