"""神秘导语的全部声音：木琴、拇指琴、铃和水声都是算出来的，掺一点仓库里的 CC0 拟音（Kenney）。要改音色就改这里再重跑。
用法：pip install numpy scipy；python3 scripts/landmarks-art/sound.py，写到 apps/web/public/assets/ld/sfx/
有音高的声音全在 D 大调五声音阶里，叠在一起也不打架。每个文件响度统一，谁大谁小在 apps/web/src/ld/sfx.ts 里调。"""
import pathlib, subprocess, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/ld/sfx"; out.mkdir(parents=True, exist_ok=True)
rnd = np.random.default_rng(5)
D, E, FS, A, B = 293.66, 329.63, 369.99, 440.0, 493.88
t_ = lambda s: np.arange(int(s * SR)) / SR
noise = lambda s: rnd.standard_normal(int(s * SR))
def band(x, lo=None, hi=None, order=2):
    if lo: x = sosfilt(butter(order, lo, "high", fs=SR, output="sos"), x)
    if hi: x = sosfilt(butter(order, hi, "low", fs=SR, output="sos"), x)
    return x
def env(s, a=.005, d=.2): t = t_(s); return np.minimum(t / a, 1) * np.exp(-np.maximum(t - a, 0) / d)
def modes(f, s, parts, hit=0.0, hard=4000):
    """敲一下：几个衰减的泛音，加一点槌头的闷响"""
    t = t_(s); x = sum(a * np.sin(2 * np.pi * f * k * t + rnd.uniform(0, .4)) * np.exp(-t / d) for k, a, d in parts if f * k < 16000)
    n = int(.012 * SR); x[:n] *= np.linspace(0, 1, n) ** .35
    return x + hit * band(noise(s), 300, hard) * np.exp(-t / .008)
marimba = lambda f, s=1.1, v=1: v * modes(f, s, [(1, 1, .34), (3.98, .26, .09), (9.6, .1, .03)], .22, 3000)
kalimba = lambda f, s=1.6, v=1: v * modes(f, s, [(1, 1, .5), (2.0, .16, .28), (5.42, .16, .1), (8.9, .05, .04)], .16, 6000)
bell = lambda f, s=2.6, v=1: v * modes(f, s, [(1, .8, 1.1), (2.01, .5, .8), (2.76, .35, .5), (5.4, .2, .25), (8.2, .08, .12)], .05, 8000)
def tok(f, s=.16, d=.028, v=1): return v * modes(f, s, [(1, 1, d), (2.65, .5, d * .6), (4.9, .22, d * .35)], .7, 5200)
def thud(f=90, s=.4, v=1): t = t_(s); return v * (np.sin(2 * np.pi * (f * t + f * .5 * .03 * (1 - np.exp(-t / .03)))) * np.exp(-t / .09) + .5 * band(noise(s), 60, 420) * np.exp(-t / .05))
def drops(s, n, lo=500, hi=1500, v=1, start=0):
    """水泡：频率往上翘的短音"""
    x = np.zeros(int(s * SR))
    for i in range(n): d = rnd.uniform(.03, .08); f = rnd.uniform(lo, hi); t = t_(d * 3); y = np.sin(2 * np.pi * (f * t + f * .13 * t ** 2 / d)) * np.exp(-t / d) * np.minimum(t / .003, 1); put(x, y, start + (s - start - .25) * (i + rnd.random()) / n, rnd.uniform(.4, 1) * v)
    return x
def leaves(s, n, v=1, lo=1800, hi=9000):
    """叶子：许多很短的沙沙声"""
    x = np.zeros(int(s * SR))
    for _ in range(n): d = rnd.uniform(.012, .06); y = band(noise(d * 3), rnd.uniform(lo, lo * 2.2), rnd.uniform(hi * .55, hi)) * env(d * 3, .004, d); at = rnd.beta(1.8, 2.6) * (s - .2); put(x, y, at, rnd.uniform(.2, 1) * v)
    return x + .12 * v * band(noise(s), lo, hi) * np.sin(np.pi * np.linspace(0, 1, int(s * SR))) ** 2
def put(x, y, at, v=1.0):
    i = int(at * SR); y = y[: max(0, len(x) - i)]; x[i:i + len(y)] += y * v
def lay(s, *parts):
    x = np.zeros(int(s * SR))
    for y, at, v in parts: put(x, y, at, v)
    return x
def foley(name, rate=1.0):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(root / f"apps/web/public/assets/cc0/sfx/{name}.mp3"), "-ac", "1", "-ar", str(int(SR / rate)), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "f4").astype(float); return x / (np.abs(x).max() + 1e-9)
def room(x, wet=.16, s=.9, dark=4200):
    """一点户外的余韵，左右耳略有不同"""
    n = int(s * SR); x = np.concatenate([x, np.zeros(n // 2)]); L = []
    for k in range(2): ir = band(rnd.standard_normal(n), 250, dark) * np.exp(-t_(s)[:n] / (s * .22)); ir[: int((.011 + .006 * k) * SR)] = 0; ir /= np.sqrt((ir ** 2).sum()); L.append(x + wet * fftconvolve(x, ir)[: len(x)] * 1.4)
    return np.stack(L, 1)
def loud(x):
    """最响的 0.2 秒有多响（去掉低频，接近耳朵听到的）"""
    m = band(x.mean(1), 150, 9000); n = int(.2 * SR); e = np.convolve(m ** 2, np.ones(n) / n, "same"); return np.sqrt(e.max())
def save(name, x, wet=.16, s=.9, fade=.06, level=.12, kbps=80):
    x = room(x, wet, s) if x.ndim == 1 else x; x = x * level / loud(x); peak = np.abs(x).max()
    if peak > .89: x = np.tanh(x / .89 * 1.1) * .89 / np.tanh(1.1 * max(1, peak / .89)) if peak < 2 else x * .89 / peak
    if fade: n = int(fade * SR); x[-n:] *= np.linspace(1, 0, n)[:, None] ** 1.5
    end = np.nonzero(np.abs(x).max(1) > 4e-4)[0][-1] + 1 if fade else len(x)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", str(out / f"{name}.mp3")], input=x[:end].astype("f4").tobytes(), check=True)
    print(f"{name:9} {end / SR:5.2f} 秒  响度 {20 * np.log10(loud(x)):6.1f} dB  峰值 {20 * np.log10(np.abs(x).max()):5.1f} dB  {(out / (name + '.mp3')).stat().st_size // 1024} KB")

# ── 手上的 ──
save("tap", lay(.2, (tok(820), 0, 1)), .06)
save("pick", lay(.35, (tok(620, .2, .035), 0, 1), (marimba(A * 2, .3, .5), .012, 1)), .1)
save("turn", lay(1.1, (marimba(A, .8), 0, .8), (marimba(D * 2, .9), .13, 1)), .2)
save("bad", lay(.4, (tok(210, .2, .05), 0, 1), (tok(176, .2, .05), .12, 1)), .08)
save("word", lay(.75, (foley("bookFlip2"), 0, .7), (tok(480, .2, .04), .24, .9), (thud(150, .2), .24, .4)), .1)
# ── 翻开一格 ──
save("wood", lay(.6, (thud(88), 0, 1.1), (tok(330, .25, .05), .004, .9), (tok(545, .2, .03), .012, .45), (foley("bookPlace2", .8), 0, .5), (leaves(.4, 16), .05, .25)), .12)
save("rustle", lay(.95, (leaves(.8, 70), 0, 1), (foley("cloth3", 1.1), .05, .5), (tok(1500, .06, .008), .22, .16), (tok(1150, .06, .008), .41, .13)), .1)
save("grow", lay(2.4, *[(leaves(.7, 34), i * .17, .5 + .07 * i) for i in range(8)], *[(kalimba(f, 1), .15 + i * .2, .16) for i, f in enumerate((D, FS, A, B, D * 2))]), .2)
save("empty", lay(.9, (leaves(.5, 18), 0, .5), (marimba(E, .6), .06, .55), (marimba(D, .7), .2, .6)), .16)
rattle = lay(.45, *[(tok(f, .1, .018), t, v) for f, t, v in ((410, 0, .5), (360, .09, .6), (430, .17, .75), (380, .25, .9), (440, .32, 1))], *[(foley("metalClick"), t, .18) for t in (.05, .2, .31)])
save("chest", lay(2.3, (rattle, 0, .75), (foley("metalLatch", 1.2), .37, .6), (thud(120, .3), .42, .8), (foley("handleCoins"), .47, 1.1), (foley("handleCoins2", 1.1), .68, .5), *[(marimba(f, 1.1), .46 + i * .075, .62) for i, f in enumerate((D, FS, A, D * 2, FS * 2))], (bell(A * 4, 1.4), .84, .12)), .2)
save("water", lay(1.6, (drops(1.4, 26, 420, 1300), 0, .7), (band(noise(.8), 500, 5200) * env(.8, .05, .16), 0, .32), (kalimba(A), .1, .42), (kalimba(D * 2), .24, .42)), .2)
save("trap", lay(1.2, (foley("chop", .8), 0, 1), (tok(260, .25, .06), .01, 1), (thud(62, .6), .05, 1.5), (foley("creak2", 1.2), .1, .45), (leaves(.4, 20, lo=700, hi=3500), .1, .6), (marimba(FS / 2, .7), .16, .6), (marimba(E / 2 * .944, .9), .32, .7)), .16)
def curse():
    s = 2.4; t = t_(s); wob = 1 + .006 * np.sin(2 * np.pi * 4.2 * t); ph = 2 * np.pi * np.cumsum(wob) / SR; x = sum(np.sin(ph * f) * a for f, a in ((D / 2, 1), (D / 2 * 1.4142, .7), (D * 1.06, .4), (D * 1.5, .16))) * np.minimum(t / .05, 1) * np.exp(-t / .7)
    breath = band(noise(s), 500, 2400) * np.sin(np.pi * np.clip(t / 1.5, 0, 1)) ** 2 * (.6 + .4 * np.sin(2 * np.pi * 6 * t))
    return lay(s, (x, .06, .5), (breath, 0, .28), (thud(55, .7), 0, 1.4), (foley("metalPot1", .5), 0, .4))
save("curse", curse(), .3, 1.6)
save("amulet", lay(2.4, *[(bell(f, 2), i * .09, .5) for i, f in enumerate((A, D * 2, FS * 2, A * 2))], (foley("jingle_steel05"), .05, .12), (kalimba(D), 0, .5)), .3, 1.4)
save("lift", lay(2.3, (foley("metalPot3", 1.5), 0, .4), (tok(700, .1, .02), .02, .8), (band(noise(.7), 1500, 9000) * env(.7, .16, .16), .02, .3), *[(bell(f, 1.8), .16 + i * .08, .5) for i, f in enumerate((D * 2, A * 2, D * 4))]), .3, 1.4)
save("sail", lay(2.6, (foley("creak1", .75), 0, .5), (foley("cloth1", .65), .12, .9), (band(noise(1.8), 250, 2600) * np.sin(np.pi * np.linspace(0, 1, int(1.8 * SR))) ** 2, .1, .3), (bell(D * 2, 1.9), .3, .5), (bell(D * 2, 1.9), .72, .5)), .22, 1.2)
# ── 计数 ──
save("fill", lay(.75, (drops(.7, 9, 380, 760), 0, 1), (kalimba(D * 2, .6), .3, .25)), .1)
save("spill", lay(.7, (tok(900, .1, .012), 0, .7), (drops(.65, 6, 260, 520), .03, .9), (band(noise(.3), 600, 3000) * env(.3, .01, .06), .02, .3)), .1)
save("coin", lay(.6, (modes(2350, .5, [(1, .7, .08), (1.52, .6, .11), (2.31, .3, .05)], .1), 0, 1), (modes(2700, .4, [(1, .6, .07), (1.52, .5, .09)], .05), .06, .6)), .1)
save("low", lay(.8, (thud(66, .3), 0, 1), (thud(60, .3), .22, .8), (tok(200, .1, .03), 0, .2)), .1)
# ── 收尾 ──
def tune(notes, inst, beat): return [(inst(f), at * beat, v) for f, at, v in notes]
win = [(D, 0, .7), (FS, 1, .7), (A, 2, .75), (D * 2, 3, .85), (B, 4, .7), (D * 2, 5, .8), (E * 2, 6, .85), (FS * 2, 7, 1), (A, 7, .5), (D, 7, .6), (E * 2, 9, .7), (FS * 2, 10, .8), (A * 2, 11, 1), (D * 2, 11, .6), (FS, 11, .5), (D, 11, .7)]
save("win", lay(4.2, *tune(win, lambda f: marimba(f, 1.3), .145), *tune([(D / 2, 0, .8), (A / 2, 4, .8), (D / 2, 7, .9), (D / 2, 11, 1)], lambda f: marimba(f, 1.6), .145), *[(foley("cloth2", 1.6), i * .29, .1) for i in range(6)], (foley("handleCoins"), 1.62, .5), (bell(D * 4, 2), 1.6, .16)), .22, 1.2, level=.13)
save("lose", lay(3.6, *tune([(A, 0, .7), (FS, 2, .7), (E, 4, .7), (D * .944, 6, .5), (D * .75, 7.5, .9)], lambda f: marimba(f, 1.5), .19), *tune([(D / 2, 0, .8), (B / 4, 4, .8), (A / 4, 7.5, 1)], lambda f: marimba(f, 1.8), .19), (band(noise(2.6), 200, 1400) * np.sin(np.pi * np.linspace(0, 1, int(2.6 * SR))) ** 2, .8, .16)), .3, 1.6)
save("reveal", lay(2.2, *[(leaves(.6, 26), i * .15, .6) for i in range(8)], *[(tok(300 + 45 * i, .12, .03), .3 + i * .15, .28) for i in range(8)]), .16)
# ── 海边：20 秒一圈，接缝处前后多录半秒，网页从 0.5 秒循环到 20.5 秒 ──
def shore(P=20.0):
    n = int(P * SR); t = np.arange(n) / SR; ch = []
    def loop(lo, hi): f = np.fft.rfft(rnd.standard_normal(n)); q = np.fft.rfftfreq(n, 1 / SR); f *= (q > lo) * (q < hi) / np.maximum(q, 40) ** .55; y = np.fft.irfft(f, n); return y / y.std()
    birds = np.zeros((n, 2))
    for at, f0, pan, kind in ((3.1, 2900, .25, 0), (3.75, 2900, .25, 0), (8.6, 3700, .8, 1), (13.2, 2500, .6, 2), (16.9, 3300, .15, 1), (17.3, 3400, .15, 1)):
        s = .5; u = t_(s); g = {0: f0 + 500 * np.sin(2 * np.pi * 3 * u), 1: f0 + 900 * np.exp(-u / .06) * np.cos(2 * np.pi * 11 * u), 2: f0 - 900 * u}[kind]; y = np.sin(2 * np.pi * np.cumsum(g) / SR) * np.sin(np.pi * u / s) ** 2 * (.55 + .45 * np.sign(np.sin(2 * np.pi * (9 if kind else 5) * u))); y = band(y, 1200, 6000); i = int(at * SR); birds[i:i + len(y), 0] += y * (1 - pan); birds[i:i + len(y), 1] += y * pan
    for k in range(2):
        swell = .5 + .5 * np.sin(2 * np.pi * (t / P * 3 - .1 * k)); wash = .5 + .5 * np.sin(2 * np.pi * (t / P * 3 - .16 - .1 * k)); ch.append(loop(70, 700) * (.35 + .65 * swell ** 1.6) * .8 + loop(700, 6500) * (.1 + .9 * wash ** 3) * .85)
    x = np.stack(ch, 1) + birds * 1.7; h = SR // 2; return np.concatenate([x[-h:], x, x[:SR]])
save("shore", shore(), fade=0, level=.1, kbps=64)
