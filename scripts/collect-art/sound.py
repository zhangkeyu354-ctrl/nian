"""小动物大眼萌的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
橡皮、纸牌、玻璃珠三种声源，十种动物各有一声；凑成和赢了是木琴加铃。改完会把时间表直接写进 dy/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(41); root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/dy/sound.mp3"
t = lambda s: np.arange(int(SR * s)) / SR
noise = lambda s: R.standard_normal(int(SR * s))
def band(x, lo, hi, soft=.35):
    f = np.fft.rfftfreq(len(x), 1 / SR); lf = np.log2(np.maximum(f, 1)); g = 1 / (1 + np.exp(-(lf - np.log2(lo)) / soft * 4)) / (1 + np.exp((lf - np.log2(hi)) / soft * 4)); return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def env(n, a, d): x = np.arange(n) / SR; return np.minimum(1, x / max(a, 1e-4)) * np.exp(-np.maximum(0, x - a) / d)
def hit(s, lo, hi, d, a=.001): x = band(noise(s), lo, hi); return x / np.abs(x).max() * env(len(x), a, d)
def tone(s, f, d, a=.002, bend=0): x = t(s); return np.sin(2 * np.pi * (f * x + bend * (1 - np.exp(-x / .03)))) * env(len(x), a, d)
modes = lambda s, parts: sum(k * tone(s, f, d) for f, d, k in parts)
def mix(s, *parts):
    y = np.zeros(int(SR * s))
    for at, x, k in parts: i = int(at * SR); n = min(len(x), len(y) - i); y[i:i + n] += x[:n] * k
    return y
def swish(s, lo, hi, p=1.6): x = band(noise(s), lo, hi); return x / np.abs(x).max() * np.sin(np.pi * np.linspace(0, 1, len(x))) ** p
def room(x, k=.18, s=.5):
    ir = band(noise(s), 200, 4500) * np.exp(-t(s) / (s / 5)); ir /= np.sqrt((ir ** 2).sum()); n = len(x) + len(ir); return np.pad(x, (0, len(ir))) + k * np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
wood = lambda f, s=.22, d=.035: modes(s, [(f, d, .9), (f * 2.7, d * .5, .35), (f * 5.2, d * .25, .15)]) + .25 * hit(s, 900, 5000, .004)
xylo = lambda f, s=.9, d=.22: modes(s, [(f, d, .9), (f * 3.0, d * .3, .22), (f * 6.1, d * .12, .1)]) + .12 * hit(s, 2500, 8000, .003)
card = lambda lo=1500, hi=7000: mix(.2, (0, swish(.07, lo, hi), .45), (.055, hit(.1, 500, 4200, .012), .9))
def flap(s, n, lo=250, hi=2600): return mix(s, *[(i * s / (n + 1), swish(s / n * .95, lo * (1 + .1 * i), hi, 1.2), .9 - .5 * i / n) for i in range(n)])   # 扑翅膀
def voice(s, F, harm=(1,), breath=0, lo=0, hi=0, trem=0, a=.012, r=.03):
    """F 是音高曲线 [(时刻, 频率)]；harm 是各次泛音"""
    x = t(s); f = np.interp(x, *zip(*F)); ph = 2 * np.pi * np.cumsum(f) / SR; y = sum(k * np.sin(ph * (i + 1)) for i, k in enumerate(harm)); y = y / np.abs(y).max()
    if breath: b = band(noise(s), 900, 6000); y = y * (1 - breath) + b / np.abs(b).max() * breath
    if lo: y = band(y, lo, hi, .5); y /= np.abs(y).max()
    if trem: y *= .55 + .45 * np.sin(2 * np.pi * trem * x)
    return y * np.minimum(1, x / a) * np.minimum(1, (s - x) / r)
saw = [1 / (i + 1) for i in range(16)]; honk = lambda s, f, lo, hi, br=.12: voice(s, [(0, f * .85), (s * .25, f), (s, f * .8)], saw, br, lo, hi)
chirp = lambda s, *f: voice(s, [(s * i / (len(f) - 1), x) for i, x in enumerate(f)], (1, .12, .04), 0, 0, 0, 0, .006, .02)
blip = lambda s, a, b, d=.05: (lambda x: np.sin(2 * np.pi * np.cumsum(a * (b / a) ** np.minimum(1, x / s)) / SR) * env(len(x), .003, d))(t(s))   # 冒泡、弹出
squeak = lambda s, *f: voice(s, [(s * i / (len(f) - 1), x) for i, x in enumerate(f)], (1, .35, .12), .03, a=.01, r=.05)
CALL = [
    mix(.55, (0, voice(.26, [(0, 150), (.1, 210), (.26, 130)], saw, .12, 160, 1500, 26), 1), (.3, hit(.05, 500, 3800, .008), .9), (.38, hit(.06, 400, 3000, .01), .8)),            # 鳄鱼：低吼，再咔咔合嘴
    mix(.5, (0, voice(.17, [(0, 900), (.06, 1400), (.17, 950)], saw, .35, 900, 5200, 50), .9), (.22, voice(.2, [(0, 1000), (.09, 1550), (.2, 800)], saw, .35, 900, 5200, 50), 1)),      # 鹦鹉
    mix(.42, *[(i * .085, wood(1500 + 260 * (i % 2), .08, .01), .8) for i in range(4)], (.33, squeak(.08, 1500, 1900), .3)),                                                       # 螃蟹：钳子哒哒
    mix(.75, (0, voice(.6, [(0, 170), (.18, 270), (.6, 140)], saw, .3, 220, 1900, 34, .05, .2), 1), (.05, squeak(.4, 480, 620, 380), .2)),                                         # 小狮子：奶声奶气的吼
    mix(.72, (0, squeak(.1, 420, 560), .8), (.15, squeak(.1, 440, 600), .85), (.31, squeak(.12, 760, 1050, 800), .9), (.48, squeak(.14, 800, 1150, 760), 1)),                         # 猴子：呜呜啊啊
    mix(.45, (0, wood(620, .12, .02), .8), (.1, wood(520, .12, .02), .6), (.22, blip(.16, 420, 1250), 1)),                                                                          # 寄居蟹：敲敲壳，啵地探头
    mix(.62, *[(i * .1, blip(.14, 260 + 70 * i, 620 + 150 * i, .045), .9) for i in range(5)]),                                                                                      # 章鱼：咕噜咕噜
    mix(.6, (0, voice(.5, [(0, 520), (.12, 900), (.25, 600), (.38, 1050), (.5, 760)], (1, .2, .06), .02, a=.03, r=.15), .9)),                                                         # 变色龙：滑来滑去
    mix(.7, (0, voice(.24, [(0, 640), (.1, 1080), (.24, 900)], saw, .1, 700, 3800), .8), (.27, voice(.34, [(0, 860), (.1, 1180), (.34, 620)], saw, .1, 700, 3800, 0, .02, .12), 1)),   # 孔雀：啊——呜
    mix(.5, *[(i * .045, chirp(.034, 4200, 5000, 4300), .5 + .4 * (i % 4 == 3)) for i in range(9)]),                                                                                # 螳螂：唧唧
]
bell = lambda f, s=1.0, d=.32: modes(s, [(f, d, .7), (f * 2.01, d * .6, .3), (f * 3.9, d * .25, .16)])
S = dict(
    tap=blip(.09, 700, 980, .02), land=mix(.3, (0, wood(300, .2, .028), .8), (0, hit(.1, 300, 2600, .012), .5), (.03, blip(.12, 300, 460, .03), .5)), flip=mix(.34, (0, swish(.14, 900, 6000), .55), (.13, hit(.1, 700, 5200, .012), .9)), slide=mix(.34, (0, swish(.24, 700, 4200), .7), (.2, wood(420, .12, .02), .5)),
    bite=mix(.62, (0, hit(.06, 500, 4200, .009), 1), (.09, hit(.06, 400, 3600, .01), .9), (.2, swish(.26, 500, 3600), .5), (.44, wood(260, .16, .03), .6)), swap=mix(.6, (0, swish(.24, 600, 5000), .6), (.14, squeak(.14, 700, 1300), .4), (.3, swish(.2, 800, 5600), .5), (.46, wood(400, .13, .024), .7)),
    good=mix(.7, (0, xylo(784, .4, .14), .6), (.1, xylo(987.8, .4, .14), .6), (.2, xylo(1318.5, .5, .2), .7)), bad=mix(.44, (0, voice(.18, [(0, 420), (.18, 330)], (1, .4, .2), .02), .7), (.2, voice(.24, [(0, 330), (.24, 220)], (1, .4, .2), .02), .8)),
    shuffle=mix(.9, *[(.03 + .6 * (i / 24) ** .9, hit(.05, 1400, 7600, .006), .35 + .4 * R.random()) for i in range(24)], (.62, swish(.2, 700, 4600), .5)),
    crown=room(mix(1.5, *[(i * .09, xylo(f), .5) for i, f in enumerate((523.3, 659.3, 784, 987.8, 1174.7))], (.5, bell(1568, 1.0), .55), (.5, bell(1046.5, 1.0), .4)), .18, .6), keep=mix(.75, (0, swish(.3, 900, 6000), .4), (.3, bell(1318.5, .45, .16), .7), (.38, bell(1975.5, .37, .14), .5)),
    win=room(mix(2.4, *[(at, xylo(f, 1.1, .3), .6) for at, f in ((0, 523.3), (.13, 523.3), (.26, 784), (.45, 659.3), (.6, 880), (.78, 1046.5), (1.05, 784), (1.05, 1046.5), (1.05, 1318.5))], (1.05, bell(2093, 1.2, .4), .35), *[(1.3 + i * .1, blip(.1, 500 + 90 * i, 900 + 160 * i, .03), .3) for i in range(6)]), .2, .7),
    turn=mix(.6, (0, bell(784, .4, .13), .6), (.12, bell(1174.7, .48, .18), .65)), say=mix(.18, (0, tone(.07, 620, .018), .7), (.06, tone(.1, 880, .022), .7)), sheet=mix(.2, (0, swish(.14, 900, 4800), .6), (.1, hit(.09, 400, 2600, .01), .5)),
    **{f"call{i}": room(x, .1, .3) for i, x in enumerate(CALL)})
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = int(SR * .05); x = x / np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()) * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p)) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y += [x, np.zeros(int(SR * .06))]; at += len(x) / SR + int(SR * .06) / SR
raw = "/tmp/dy-sound.wav"; out.parent.mkdir(parents=True, exist_ok=True)
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(np.concatenate(y), -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "4", str(out)], check=True); ts = root / "apps/web/src/dy/sfx.ts"; s = ts.read_text("utf8"); a = s.index("const clips = {") + 15; b = s.index("} as const;"); ts.write_text(s[:a] + "\n" + "".join(f"  {x},\n" for x in table) + s[b:], "utf8"); print(out.stat().st_size // 1024, "KB", round(at, 1), "秒")
