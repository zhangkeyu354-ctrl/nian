"""无间风云的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
按「敲、擦、金属、嗓子」几种声源搭：短促、干、低声量，枪声压得住不吓人。改完把打印出来的时间表贴进 gc/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(7); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/gc/sound.mp3"
t = lambda s: np.arange(int(SR * s)) / SR
def noise(s): return R.standard_normal(int(SR * s))
def band(x, lo, hi, soft=.35):
    f = np.fft.rfftfreq(len(x), 1 / SR); X = np.fft.rfft(x); lf = np.log2(np.maximum(f, 1)); g = 1 / (1 + np.exp(-(lf - np.log2(lo)) / soft * 4)) * 1 / (1 + np.exp((lf - np.log2(hi)) / soft * 4)); return np.fft.irfft(X * g, len(x))
def env(n, a, d): x = np.arange(n) / SR; return np.minimum(1, x / max(a, 1e-4)) * np.exp(-np.maximum(0, x - a) / d)
def hit(s, lo, hi, d, a=.001): x = band(noise(s), lo, hi); return x / np.abs(x).max() * env(len(x), a, d)
def tone(s, f, d, a=.002, bend=0): x = t(s); return np.sin(2 * np.pi * (f * x + bend * (1 - np.exp(-x / .03)))) * env(len(x), a, d)
def modes(s, parts): return sum(k * tone(s, f, d) for f, d, k in parts)
def mix(s, *parts):
    y = np.zeros(int(SR * s))
    for at, x, k in parts: i = int(at * SR); n = min(len(x), len(y) - i); y[i:i + n] += x[:n] * k
    return y
def swish(s, lo, hi): x = band(noise(s), lo, hi); n = len(x); return x / np.abs(x).max() * np.sin(np.pi * np.linspace(0, 1, n)) ** 1.6
def room(x, k=.18, s=.5):
    ir = band(noise(s), 180, 3800) * np.exp(-t(s) / (s / 5)); ir /= np.sqrt((ir ** 2).sum()); n = len(x) + len(ir); return np.pad(x, (0, len(ir))) + k * np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)
def thud(f=95, d=.07, s=.3): return tone(s, f, d, .001, 1.2) + .5 * hit(s, 150, 900, .02)
def voice(s, f0, vow, d=None):
    x = t(s); f = f0 * (1 + .04 * np.sin(2 * np.pi * 5.1 * x) - .22 * x / s); ph = 2 * np.pi * np.cumsum(f) / SR; src = sum(np.sin(ph * k) / k for k in range(1, 26)) + .35 * noise(s); y = sum(band(src, c * .86, c * 1.16) * g for c, g in vow); return y / np.abs(y).max() * np.sin(np.pi * np.linspace(0, 1, len(x)) ** .7) ** .8
card = lambda lo=1500, hi=7000: mix(.2, (0, swish(.07, lo, hi), .5), (.055, hit(.1, 500, 4200, .012), .9))
metal = lambda b=2100: modes(.35, [(b, .05, .5), (b * 1.47, .035, .35), (b * 2.09, .025, .3), (b * .53, .03, .35)]) + .6 * hit(.35, 1800, 9000, .006)
S = dict(
    tap=hit(.08, 900, 4200, .007) * .6 + tone(.08, 420, .012) * .4, deal=card(), deal2=card(1900, 8200), flip=mix(.26, (0, swish(.11, 1100, 6500), .55), (.1, hit(.12, 380, 3600, .016), 1), (.1, tone(.1, 210, .02), .4)),
    slide=mix(.36, (0, swish(.3, 700, 4600), .8), (.27, hit(.08, 400, 3000, .012), .5)), shuffle=mix(.62, *[(i * .035 + .01 * R.random(), hit(.07, 1200, 7000, .008), .35 + .4 * R.random()) for i in range(14)], (.52, hit(.1, 300, 2600, .02), .8)),
    pick=mix(.13, (0, swish(.05, 1800, 7000), .35), (.03, hit(.09, 700, 4200, .009), .8)), drop=mix(.2, (0, hit(.2, 220, 1500, .022), 1), (0, tone(.2, 150, .03), .6)),
    rack=mix(.5, (0, metal(1900), .7), (0, hit(.1, 300, 1800, .02), .5), (.15, swish(.05, 1500, 6000), .4), (.2, metal(1500), .9), (.2, thud(140, .04, .2), .5)), cock=mix(.34, (0, metal(2500) * .7, .7), (.12, metal(1700), .9), (.12, thud(170, .03, .15), .4)),
    aim=mix(.2, (0, swish(.09, 500, 2600), .4), (.08, metal(2900)[:int(SR * .1)], .35)), shot=room(mix(.5, (0, hit(.5, 90, 2600, .055), 1), (0, tone(.5, 78, .09, .001, 3), 1), (0, hit(.1, 1500, 7000, .008), .35)), .3, .8),
    clang=room(modes(.7, [(620, .16, .6), (987, .13, .5), (1493, .09, .4), (2310, .06, .3), (3170, .03, .2)]) + .7 * hit(.7, 300, 4000, .012), .15), wound=mix(.4, (0, thud(80, .06, .3), 1), (.17, thud(68, .06, .22), .75)), fall=room(mix(.5, (0, hit(.3, 120, 900, .06), .8), (.05, thud(62, .1, .4), 1), (.22, hit(.2, 160, 1200, .03), .4)), .15, .4),
    groan=voice(.85, 92, [(460, 1), (820, .55), (2300, .12)]), bite=mix(.4, (0, voice(.22, 130, [(620, 1), (1100, .6)]), .5), (.17, hit(.12, 500, 5200, .012), 1), (.2, hit(.14, 700, 3600, .02), .8), (.17, thud(120, .04, .2), .7)),
    peek=mix(.32, (0, swish(.22, 900, 3600), .35), (.16, modes(.16, [(1560, .03, .4), (2340, .02, .25)]), .5)), stamp=mix(.28, (0, thud(105, .05, .28), 1), (0, hit(.2, 250, 2400, .02), .7)), smoke=mix(1.0, (0, metal(2600), .5), (.12, swish(.85, 1400, 7800), .6)),
    turn=modes(.22, [(523, .05, .7), (1046, .03, .25)]) + .25 * hit(.22, 800, 4000, .006), mine=mix(.6, (0, modes(.4, [(587, .1, .8), (1174, .06, .3), (1761, .03, .12)]), .8), (.13, modes(.45, [(880, .13, .8), (1760, .07, .3)]), .8)),
    sting=room(mix(.8, *[(0, modes(.8, [(f, .2, .6), (f * 2, .12, .28), (f * 3, .07, .14)]), .5) for f in (147, 175, 208)], (0, thud(70, .09, .4), .7)), .15), good=mix(.5, *[(i * .075, modes(.35, [(f, .09, .8), (f * 2, .05, .25)]), .6) for i, f in enumerate((587, 740, 880))]), coin=mix(.45, (0, metal(3300), .4), (.05, modes(.4, [(2637, .11, .5), (3951, .08, .35), (5274, .05, .2)]), .5)),
    bad=mix(.24, (0, modes(.12, [(196, .035, .9), (392, .02, .3)]), .8), (.1, modes(.14, [(165, .04, .9), (330, .02, .3)]), .8)), say=mix(.14, (0, tone(.07, 520, .018), .7), (.055, tone(.08, 700, .02), .7)),
    end=room(mix(1.5, *[(at, modes(1.2, [(f, .32, .6), (f * 2, .2, .3), (f * 3, .1, .16)]), .42) for at, f in ((0, 147), (0, 220), (.34, 196), (.34, 294), (.68, 220), (.68, 330), (.68, 440))], (0, thud(74, .1, .4), .6), (.34, thud(74, .1, .4), .5), (.68, thud(66, .14, .5), .8)), .2),
    win=room(mix(1.3, *[(i * .11, modes(1.0, [(f, .24, .7), (f * 2, .14, .3), (f * 3.01, .07, .12)]), .45) for i, f in enumerate((294, 370, 440, 587, 740))]), .18), lose=room(mix(1.2, *[(i * .2, modes(.9, [(f, .26, .7), (f * 2, .12, .28)]), .5) for i, f in enumerate((330, 294, 247, 196))]), .15))
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = max(1, int(SR * .05)); loud = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()); x = x / loud * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p) * 1.0) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y.append(x); y.append(np.zeros(int(SR * .06))); at += len(x) / SR + int(SR * .06) / SR
y = np.concatenate(y); raw = "/tmp/gc-sound.wav"
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(y, -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "3", str(out)], check=True); print("  " + ", ".join(table)); print(out.stat().st_size // 1024, "KB", round(at, 1), "秒")
