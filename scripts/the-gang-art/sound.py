"""纸牌帮的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg）。
纸牌、陶瓷筹码、金库铁件三种声源；亮牌和得手是六十年代盗宝片味道的低音拨弦加颤音琴。
改完会把时间表直接写进 tg/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave
SR = 44100; R = np.random.default_rng(11); out = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/tg/sound.mp3"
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
gear = lambda b=1800: modes(.12, [(b, .012, .5), (b * 1.61, .009, .4), (b * 2.7, .006, .25)]) + .7 * hit(.12, 1200, 7000, .004)
def ticks(s, at, k=1): return mix(s, *[(a, gear(1700 + 260 * (i % 3)), k * (.6 + .4 * R.random())) for i, a in enumerate(at)])
clay = lambda b=3100: modes(.09, [(b, .009, .5), (b * 1.52, .007, .4), (b * 2.3, .004, .25), (b * .41, .012, .35)]) + .55 * hit(.09, 1600, 9000, .003)   # 陶瓷筹码
def clack(b=3100, two=.028, s=.18): return mix(s, (0, clay(b), 1), (two, clay(b * 1.09), .55), (two * 2.1, clay(b * .94), .25))
bass = lambda f, s=.7, d=.22: modes(s, [(f, d, .9), (f * 2, d * .6, .5), (f * 3, d * .35, .25), (f * 4.02, d * .18, .12)]) + .25 * hit(s, 300, 2200, .008)
def vibe(f, s=1.4, d=.5): x = t(s); return modes(s, [(f, d, .8), (f * 4, d * .25, .16), (f * 9.8, .03, .07)]) * (1 + .16 * np.sin(2 * np.pi * 5.6 * x)) + .05 * hit(s, 2500, 7000, .004)
def ring(s, on): x = t(s); g = (np.sin(2 * np.pi * 15 * x) > -.2).astype(float); g = np.convolve(g, np.ones(200) / 200, "same"); return sum(k * np.sin(2 * np.pi * f * x) for f, k in ((1320, .5), (1980, .35), (2790, .25), (3740, .15))) * g * np.where(x < on, 1, np.exp(-(x - on) / .16)) * np.minimum(1, x / .01)
def creak(s): x = t(s); f = 62 + 26 * np.sin(np.pi * x / s); y = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * .5 + band(noise(s), 90, 700) * .5; return band(y, 110, 1100) * np.sin(np.pi * x / s) ** .7
shuffle_ = lambda s=.62, n=26: mix(s, *[(.02 + .42 * (i / n) ** .85, hit(.05, 1400, 7600, .006), .35 + .4 * R.random()) for i in range(n)], (.44, swish(.16, 700, 4600), .5))
S = dict(
    tap=hit(.08, 900, 4200, .007) * .6 + tone(.08, 420, .012) * .4, chip=clack(), chip2=clack(2900, .034), put=mix(.22, (0, clack(2500), .8), (.02, thud(150, .03, .15), .5)), steal=mix(.3, (0, swish(.12, 900, 5600), .5), (.1, clack(3300), 1)), deal=card(), deal2=card(1900, 8200), flip=mix(.26, (0, swish(.11, 1100, 6500), .55), (.1, hit(.12, 380, 3600, .016), 1), (.1, tone(.1, 210, .02), .4)),
    shuffle=mix(1.15, (0, shuffle_(), .9), (.55, shuffle_(.55, 22), .8)), lock=room(mix(.6, (0, ticks(.3, [0, .05, .1, .15]), .7), (.2, thud(84, .08, .4), 1), (.2, metal(900), .6)), .16, .4), tick=gear(1500), news=mix(.5, (0, card(), .6), (.08, vibe(587.3, .4, .12), .4)), turn=mix(.8, (0, vibe(659.3, .6, .18), .6), (.12, vibe(880, .65, .22), .6)), say=mix(.14, (0, tone(.07, 520, .018), .7), (.055, tone(.08, 700, .02), .7)),
    bad=mix(.24, (0, modes(.12, [(196, .035, .9), (392, .02, .3)]), .8), (.1, modes(.14, [(165, .04, .9), (330, .02, .3)]), .8)), sheet=mix(.2, (0, swish(.14, 900, 4800), .6), (.1, hit(.09, 400, 2600, .01), .5)),
    right=room(mix(.7, (0, bass(110, .6, .2), .8), (0, vibe(440, .6, .18), .35)), .14, .4), top=room(mix(1.1, (0, bass(73.4, .9, .3), .8), (0, vibe(587.3, 1.0, .34), .35), (.09, vibe(880, .9, .3), .3)), .16, .5), wrong=room(mix(.8, (0, bass(77.8, .7, .2), .9), (.02, bass(82.4, .7, .2), .7), (0, thud(70, .08, .4), .6), (0, vibe(311, .7, .2), .25)), .18, .5),
    wheel=mix(1.0, (0, ticks(.95, np.cumsum(np.linspace(.035, .075, 16)) - .03), 1), (.05, swish(.85, 180, 900), .25)), open=room(mix(2.0, (0, thud(62, .13, .6), 1), (0, metal(700), .6), (.12, creak(1.3), .5), (1.35, thud(54, .14, .6), .9)), .22, .8),
    gold=room(mix(2.4, *[(i * .11, vibe(f, 1.8, .6), .34) for i, f in enumerate((293.7, 349.2, 440, 523.3, 659.3, 880))], (0, bass(73.4, 1.2, .45), .8), (.66, bass(146.8, 1.0, .4), .5), *[(.1 + .07 * i, clay(3600 + 400 * (i % 3)), .16) for i in range(9)]), .2, .8),
    alarm=mix(3.0, (0, ring(2.8, 2.3), .5), (0, thud(60, .12, .6), .9), (.25, room(thud(66, .12, .5), .3, .6), .8)), slam=room(mix(.8, (0, thud(66, .11, .6), 1), (.02, metal(700), .5), (.2, thud(74, .06, .3), .4)), .2, .5))
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); n = int(SR * .006); x[-n:] *= np.linspace(1, 0, n); w = max(1, int(SR * .05)); loud = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, "same").max()); x = x / loud * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p) * 1.0) * .9 if p > .9 else x
    table.append(f"{k}: [{at:.3f}, {len(x) / SR:.3f}]"); y.append(x); y.append(np.zeros(int(SR * .06))); at += len(x) / SR + int(SR * .06) / SR
y = np.concatenate(y); raw = "/tmp/tg-sound.wav"
with wave.open(raw, "wb") as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(y, -1, 1) * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "3", str(out)], check=True); ts = pathlib.Path(__file__).parents[2] / 'apps/web/src/tg/sfx.ts'; s = ts.read_text('utf8'); a = s.index('const clips = {') + 15; b = s.index('} as const;'); ts.write_text(s[:a] + '\n' + ''.join(f'  {x},\n' for x in table) + s[b:], 'utf8'); print(out.stat().st_size // 1024, 'KB', round(at, 1), '秒')
