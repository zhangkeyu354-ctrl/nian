"""炸弹克星的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
按「剪断、棘轮、弹簧、小电机」几种声源搭。爆炸先闷后散，压住音量不吓人。改完把打印出来的时间表贴进 bb/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(7); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/bb/sound.mp3"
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
card = lambda lo=1500, hi=7000: mix(.2, (0, swish(.07, lo, hi), .5), (.055, hit(.1, 500, 4200, .012), .9))
metal = lambda b=2100: modes(.35, [(b, .05, .5), (b * 1.47, .035, .35), (b * 2.09, .025, .3), (b * .53, .03, .35)]) + .6 * hit(.35, 1800, 9000, .006)
def sweep(s, a, b, d, k=2): x = t(s); f = a * (b / a) ** (x / s); ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) + .3 * np.sin(k * ph)) * env(len(x), .004, d)
bell = lambda f, s=.5, d=.12: modes(s, [(f, d, .8), (f * 2, d * .55, .28), (f * 3.01, d * .3, .1)])
ratchet = lambda n, gap, b: mix(gap * n + .12, *[(i * gap, metal(b + i * 60)[:int(SR * .07)], .5 + .3 * (i == n - 1)) for i in range(n)])
def blast():
    """闷响打底，碎浪一样的尾巴，最后几块东西落地"""
    n = noise(2.2); low = band(n, 30, 240); mid = band(noise(2.2), 180, 2200); x = low / np.abs(low).max() * env(len(low), .004, .34) + .55 * mid / np.abs(mid).max() * env(len(mid), .003, .2) + tone(2.2, 46, .3, .002, 4) * .9; return room(mix(2.3, (0, x, 1), (0, hit(.1, 900, 6000, .012), .35)), .3, .9)
S = dict(
    tap=hit(.08, 900, 4200, .007) * .6 + tone(.08, 420, .012) * .4, pick=mix(.13, (0, hit(.1, 900, 5200, .008), .8), (0, tone(.1, 330, .02), .5)), drop=mix(.2, (0, hit(.2, 220, 1500, .022), 1), (0, tone(.2, 150, .03), .6)), press=mix(.2, (0, thud(150, .035, .18), .9), (.05, hit(.1, 700, 4200, .008), .6)),
    deal=mix(.7, *[(i * .045, hit(.09, 600, 5200, .009), .35 + .3 * R.random()) for i in range(13)]), flip=mix(.26, (0, swish(.11, 1100, 6500), .55), (.1, hit(.12, 380, 3600, .016), 1), (.1, tone(.1, 210, .02), .4)), slide=mix(.36, (0, swish(.3, 700, 4600), .8), (.27, hit(.08, 400, 3000, .012), .5)),
    snip=mix(.34, (0, swish(.05, 2500, 9000), .35), (.045, hit(.16, 1500, 9500, .009), 1), (.05, metal(2700), .75), (.05, thud(190, .025, .12), .8), (.13, tone(.14, 1180, .03), .12)), snip2=mix(.34, (0, swish(.05, 2500, 9000), .35), (.045, hit(.16, 1300, 9000, .01), 1), (.05, metal(2380), .75), (.05, thud(170, .025, .12), .8)),
    aim=mix(.2, (0, swish(.09, 500, 2600), .4), (.08, metal(2900)[:int(SR * .1)], .35)), clack=mix(.4, (0, thud(120, .05, .25), 1), (0, metal(900), .6), (.09, metal(760), .5)), spring=mix(.7, *[(i * .055, tone(.3, 260 + 40 * (i % 2), .05, .002, 2) + .3 * metal(1500)[:int(SR * .3)], .8 * .78 ** i) for i in range(8)]),
    stick=mix(.24, (0, hit(.09, 500, 5200, .01), .7), (.05, thud(150, .03, .14), .7)), tick=ratchet(3, .085, 1500), rewind=ratchet(5, .06, 2100), alarm=mix(.62, *[(i * .2, modes(.17, [(930, .06, .7), (1860, .03, .3), (2790, .02, .15)]), .7) for i in range(3)]), fuse=mix(.62, *[(i * .05, hit(.06, 2200, 9000, .008), .3 + .5 * i / 11) for i in range(12)], *[(i * .1, tone(.08, 700 + i * 60, .02), .4) for i in range(6)]),
    valid=mix(.55, (0, bell(784), .7), (.09, bell(1175), .7)), unlock=mix(.7, (0, metal(1700), .8), (.1, metal(2300), .7), (.17, bell(988, .5, .14), .5), (.25, bell(1318, .45, .14), .45)), sonar=room(mix(1.1, (0, sweep(.5, 1250, 1180, .16), .7), (.32, sweep(.5, 1250, 1180, .12), .35), (.64, sweep(.4, 1250, 1180, .1), .18)), .25, .6),
    hook=mix(.8, (0, swish(.28, 600, 3000), .6), (.27, metal(1400), .9), (.36, ratchet(5, .06, 1300), .5)), servo=mix(.5, (0, sweep(.18, 240, 420, .4, 3), .35), (.2, sweep(.2, 420, 300, .4, 3), .35), (.42, metal(1900)[:int(SR * .07)], .4)), sip=mix(.6, (0, swish(.34, 1200, 4200), .45), (.36, metal(2100)[:int(SR * .2)], .5), (.36, thud(200, .03, .15), .5)), hiss=swish(.5, 2600, 9500) * .8,
    turn=modes(.22, [(523, .05, .7), (1046, .03, .25)]) + .25 * hit(.22, 800, 4000, .006), mine=mix(.6, (0, bell(587, .4, .1), .8), (.13, bell(880, .45, .13), .8)), sting=room(mix(.9, (0, bell(196, .9, .2), .6), (0, bell(294, .9, .2), .5), (.16, bell(392, .7, .2), .6), (0, thud(70, .09, .4), .7)), .15),
    good=mix(.5, *[(i * .075, bell(f, .35, .09), .6) for i, f in enumerate((587, 740, 880))]), great=room(mix(.8, *[(i * .07, bell(f, .5, .14), .55) for i, f in enumerate((587, 740, 880, 1175))]), .15), bad=mix(.24, (0, modes(.12, [(196, .035, .9), (392, .02, .3)]), .8), (.1, modes(.14, [(165, .04, .9), (330, .02, .3)]), .8)), say=mix(.14, (0, tone(.07, 520, .018), .7), (.055, tone(.08, 700, .02), .7)),
    boom=blast(), debris=mix(1.5, *[(.12 + i * .1 + .06 * R.random(), hit(.16, 200, 2600, .02) + .5 * metal(700 + 900 * R.random())[:int(SR * .16)], .75 * .84 ** i) for i in range(12)]), win=room(mix(1.7, *[(at, bell(f, 1.1, .26), .42) for at, f in ((0, 392), (.12, 523), (.24, 659), (.36, 784), (.6, 659), (.72, 784), (.72, 523), (.72, 1047))], (.72, thud(74, .1, .4), .5)), .2), lose=room(mix(1.2, *[(i * .2, bell(f, .9, .24), .5) for i, f in enumerate((330, 294, 247, 196))]), .15))
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = max(1, int(SR * .05)); loud = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()); x = x / loud * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p) * 1.0) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y.append(x); y.append(np.zeros(int(SR * .06))); at += len(x) / SR + int(SR * .06) / SR
y = np.concatenate(y); raw = "/tmp/bb-sound.wav"
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(y, -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "3", str(out)], check=True); print("  " + ", ".join(table)); print(out.stat().st_size // 1024, "KB", round(at, 1), "秒")
