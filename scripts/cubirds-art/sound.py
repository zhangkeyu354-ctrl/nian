"""方鸟的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
小木头、羽毛、纸牌三种声源，八种鸟各有一声叫；成群和赢了是木琴。改完会把时间表直接写进 fn/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(23); root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/fn/sound.mp3"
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
CALL = [
    mix(.5, (0, honk(.17, 330, 500, 2200), .8), (.23, honk(.2, 300, 500, 2200), .9)),                                                            # 火烈鸟：两声闷鹅叫
    mix(.8, (0, voice(.2, [(0, 330), (.2, 350)], (1, .2, .05), .04, a=.04, r=.08), .8), (.32, voice(.42, [(0, 370), (.12, 360), (.42, 310)], (1, .2, .05), .04, a=.05, r=.2), 1)),   # 猫头鹰
    mix(.6, *[(i * .17, voice(.12, [(0, 520), (.12, 430)], saw, .35, 600, 2600, 62), .9) for i in range(3)]),                                    # 巨嘴鸟：沙哑的呱
    mix(.55, (0, honk(.15, 240, 900, 3000, .1), 1), (.21, honk(.12, 225, 900, 2800, .1), .8), (.38, honk(.1, 210, 900, 2600, .1), .6)),          # 鸭子
    mix(.55, (0, voice(.3, [(0, 900), (.08, 1500), (.3, 850)], saw, .4, 900, 5200, 48), 1), (.34, voice(.14, [(0, 1100), (.14, 1500)], (1, .5, .3), .15), .6)),   # 鹦鹉
    mix(.6, *[(i * .068, voice(.05, [(0, 1500), (.05, 1050)], saw, .45, 1200, 6000), .9 - .05 * i) for i in range(8)]),                          # 喜鹊：喳喳喳
    mix(.7, *[(i * .058, chirp(.048, 3300 + 90 * (i % 3), 4300, 3500), .45 + .05 * i) for i in range(8)], (.49, chirp(.16, 4400, 3000, 3900), .9)),  # 苇莺：一串快颤音
    mix(.75, (0, chirp(.12, 2700, 3500, 3100), .8), (.16, chirp(.1, 3900, 3000), .7), (.3, chirp(.2, 2500, 3300, 2700, 3600), .9), (.55, chirp(.14, 3800, 4300, 3300), .6)),   # 知更鸟
]
S = dict(
    tap=wood(880, .1, .012), land=mix(.42, (0, flap(.16, 2), .4), (.13, wood(330, .25, .03), .9), (.2, wood(390, .2, .024), .6), (.26, wood(350, .15, .02), .35)), scoop=mix(.62, (0, flap(.5, 6), .9), (.08, chirp(.07, 2300, 3300), .3), (.2, chirp(.07, 2700, 3700), .26)), deal=card(), deal2=card(1900, 8200),
    flock=room(mix(1.0, *[(i * .075, xylo(f), .55) for i, f in enumerate((523.3, 659.3, 784, 1046.5))], (0, flap(.55, 6), .5)), .16, .5), keep=mix(.5, (0, swish(.16, 900, 5200), .35), (.13, wood(520, .25, .05), .9), (.21, xylo(1318.5, .28, .1), .3)), empty=mix(1.0, (0, flap(.9, 11, 200, 3400), 1), (.1, chirp(.08, 2500, 3600), .2), (.3, chirp(.08, 3000, 2300), .2), (.48, chirp(.08, 2700, 3800), .18)),
    shuffle=mix(.9, *[(.03 + .6 * (i / 24) ** .9, hit(.05, 1400, 7600, .006), .35 + .4 * R.random()) for i in range(24)], (.62, swish(.2, 700, 4600), .5)), steal=mix(.6, (0, flap(.24, 3), .6), (.18, voice(.26, [(0, 700), (.26, 1900)], (1, .2), .05), .4), (.42, wood(440, .16, .03), .9)),
    win=room(mix(2.2, *[(at, xylo(f, 1.1, .3), .6) for at, f in ((0, 523.3), (.13, 659.3), (.26, 784), (.39, 1046.5), (.65, 784), (.78, 1046.5), (1.0, 1318.5), (1.0, 1046.5), (1.0, 784))], *[(1.2 + i * .11, chirp(.09, 2800 + 300 * (i % 3), 3900), .16) for i in range(7)]), .2, .7),
    turn=mix(.75, (0, xylo(784, .5, .16), .6), (.13, xylo(1174.7, .6, .22), .65)), say=mix(.18, (0, tone(.07, 620, .018), .7), (.06, tone(.1, 880, .022), .7)), sheet=mix(.2, (0, swish(.14, 900, 4800), .6), (.1, hit(.09, 400, 2600, .01), .5)), bad=mix(.28, (0, wood(233, .14, .04), .9), (.12, wood(196, .16, .045), .9)),
    **{f"call{i}": room(x, .12, .35) for i, x in enumerate(CALL)})
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = int(SR * .05); x = x / np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()) * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p)) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y += [x, np.zeros(int(SR * .06))]; at += len(x) / SR + int(SR * .06) / SR
raw = "/tmp/fn-sound.wav"; out.parent.mkdir(parents=True, exist_ok=True)
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(np.concatenate(y), -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "4", str(out)], check=True); ts = root / "apps/web/src/fn/sfx.ts"; s = ts.read_text("utf8"); a = s.index("const clips = {") + 15; b = s.index("} as const;"); ts.write_text(s[:a] + "\n" + "".join(f"  {x},\n" for x in table) + s[b:], "utf8"); print(out.stat().st_size // 1024, "KB", round(at, 1), "秒")
