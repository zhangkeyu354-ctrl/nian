"""时序谜局的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
纸牌、黄铜齿轮、八音盒的簧片三种声源；六片时段打开时是 D 大调五声往上走的六个音，最后落在一个和弦上。
改完会把时间表直接写进 tt/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(7); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/tt/sound.mp3"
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
comb = lambda f, s=1.6, d=.42: modes(s, [(f, d, .8), (f * 2.0, d * .5, .22), (f * 3.93, d * .22, .16), (f * 6.8, .03, .10)]) + .12 * hit(s, 2500, 8000, .004)   # 八音盒的簧片
gear = lambda b=1800: modes(.12, [(b, .012, .5), (b * 1.61, .009, .4), (b * 2.7, .006, .25)]) + .7 * hit(.12, 1200, 7000, .004)
def ticks(s, at, k=1): return mix(s, *[(a, gear(1700 + 260 * (i % 3)), k * (.6 + .4 * R.random())) for i, a in enumerate(at)])
D = [587.33, 659.26, 739.99, 880, 987.77, 1174.66]
S = dict(
    tap=hit(.08, 900, 4200, .007) * .6 + tone(.08, 420, .012) * .4, pick=mix(.13, (0, swish(.05, 1800, 7000), .35), (.03, hit(.09, 700, 4200, .009), .8)), deal=card(), deal2=card(1900, 8200), flip=mix(.26, (0, swish(.11, 1100, 6500), .55), (.1, hit(.12, 380, 3600, .016), 1), (.1, tone(.1, 210, .02), .4)),
    drop=mix(.24, (0, swish(.05, 900, 5000), .3), (.04, hit(.2, 220, 1700, .02), 1), (.04, tone(.2, 140, .03), .7)), tick=gear(1500), count=mix(.4, (0, gear(1900), .5), (0, comb(440, .4, .1), .5)), ok=mix(.5, (0, comb(880, .5, .16), .7)), no=mix(.4, (0, modes(.3, [(196, .06, .9), (277, .05, .5)]), .8), (0, hit(.2, 200, 1500, .02), .6)),
    spin=mix(.95, (0, ticks(.9, [i * .075 for i in range(11)]), .8), (.82, thud(130, .04, .13), .7)), bird=mix(.32, (0, swish(.1, 1500, 5000), .25), (.02, tone(.14, 1900, .04, .01, 4), .3), (.15, tone(.16, 2300, .05, .01, 5), .35)), look=mix(.5, (0, swish(.2, 900, 5200), .5), (.16, card(), .7), (.24, card(1900, 8200), .6), (.32, card(), .5)),
    mine=mix(.8, (0, comb(740, .5, .14), .6), (.12, comb(1109, .6, .2), .6)), say=mix(.14, (0, tone(.07, 520, .018), .7), (.055, tone(.08, 700, .02), .7)), bad=mix(.24, (0, modes(.12, [(196, .035, .9), (392, .02, .3)]), .8), (.1, modes(.14, [(165, .04, .9), (330, .02, .3)]), .8)),
    wind=mix(1.25, (0, ticks(1.2, 1.12 * np.sqrt(np.linspace(0, 1, 26))), .9), (0, swish(1.15, 160, 900), .25)), lock=room(mix(.5, (0, thud(88, .08, .4), 1), (0, gear(900), .8), (.07, gear(1300), .6)), .16, .4), rise=room(mix(1.5, (0, swish(1.4, 220, 1500), .3), *[(i * .06, comb(D[i % 6] / 2, .5, .12), .16) for i in range(18)]), .2, .5),
    **{f"note{i}": room(comb(f, 1.1, .3), .14, .5) for i, f in enumerate(D)},
    open=room(mix(3.2, *[(i * .035, comb(f, 3.0, .85), k) for i, (f, k) in enumerate(((146.8, .7), (220, .5), (293.7, .5), (370, .42), (440, .42), (587.3, .4), (740, .3), (880, .28), (1174.7, .22)))], *[(.5 + i * .17, comb(f, 1.2, .3), .2) for i, f in enumerate((1174.7, 987.8, 880, 1480, 1174.7, 1760))]), .3, 1.1),
    grind=mix(1.1, (0, ticks(1.1, np.cumsum(np.linspace(.09, .045, 15))), .9), (.2, swish(.8, 300, 1300), .4)), jam=mix(.45, (0, metal(1300), .9), (0, thud(120, .05, .3), .8), (.12, metal(1100), .6), (.22, metal(1200), .5)), slam=room(mix(.6, (0, thud(80, .09, .5), 1), (0, hit(.3, 150, 1600, .03), .8), (.03, metal(900), .5)), .15, .4),
    lose=room(mix(1.4, *[(i * .24, comb(f, 1.0, .28), .5) for i, f in enumerate((440, 392, 329.6, 277.2))]), .2))
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = max(1, int(SR * .05)); loud = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()); x = x / loud * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p) * 1.0) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y.append(x); y.append(np.zeros(int(SR * .06))); at += len(x) / SR + int(SR * .06) / SR
y = np.concatenate(y); raw = "/tmp/tt-sound.wav"
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(y, -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "3", str(out)], check=True); ts = pathlib.Path(__file__).parents[2] / 'apps/web/src/tt/sfx.ts'; s = ts.read_text('utf8'); a = s.index('const clips = {') + 15; b = s.index('} as const;'); ts.write_text(s[:a] + '\n' + ''.join(f'  {x},\n' for x in table) + s[b:], 'utf8'); print(out.stat().st_size // 1024, 'KB', round(at, 1), '秒')
