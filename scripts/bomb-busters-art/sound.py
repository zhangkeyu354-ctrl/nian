"""炸弹克星的音效，全部现场合成，不用录音。用法：python sound.py（要 numpy 和 ffmpeg），会顺手把时间表写回 bb/sfx.ts。
做法：真东西被敲一下，会同时响出几十个很快消失的频率，材料不同，频率的疏密和消失的快慢就不同。这里按塑料、钢、木头、铁皮各配一套，再用不到一毫秒的噪声去「敲」。
常听到的几种（点、拿起、剪断）每种做三四条，轮着放。爆炸先闷后散，压住音量不吓人。"""
import numpy as np, subprocess, pathlib, wave, re
SR = 44100; R = np.random.default_rng(11); root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/bb/sound.mp3"
t = lambda s: np.arange(int(SR * s)) / SR
noise = lambda s: R.standard_normal(int(SR * s))
def band(x, lo, hi, soft=.35):
    f = np.fft.rfftfreq(len(x), 1 / SR); lf = np.log2(np.maximum(f, 1)); g = 1 / (1 + np.exp(np.clip(-(lf - np.log2(lo)) / soft * 4, -60, 60))) / (1 + np.exp(np.clip((lf - np.log2(hi)) / soft * 4, -60, 60))); return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def env(n, a, d): x = np.arange(n) / SR; return np.minimum(1, x / max(a, 1e-4)) * np.exp(-np.maximum(0, x - a) / d)
norm = lambda x: x / (np.abs(x).max() + 1e-9)
def hit(s, lo, hi, d, a=.0006): return norm(band(noise(s), lo, hi)) * env(int(SR * s), a, d)
def tone(s, f, d, a=.002, bend=0): x = t(s); return np.sin(2 * np.pi * (f * x + bend * (1 - np.exp(-x / .03)))) * env(len(x), a, d)
def mix(s, *parts):
    y = np.zeros(int(SR * s))
    for at, x, k in parts: i = max(0, int(at * SR)); n = min(len(x), len(y) - i); y[i:i + n] += x[:n] * k
    return y
# 材料：最低、最高频率，几个频率，低频和高频各要多久消失
STUFF = dict(plastic=(420, 5200, 26, .022, .005), chip=(1300, 7800, 20, .012, .004), steel=(1500, 11500, 30, .10, .025), blade=(2600, 13500, 26, .16, .035), iron=(260, 5200, 30, .12, .02), wood=(170, 2600, 18, .035, .008), tin=(520, 8200, 36, .07, .018), glass=(2200, 12000, 14, .22, .06))
def knock(m, s=.3, size=1.0, hard=1.0):
    """敲一下某种材料。size 大，声音就低；hard 小，敲得就闷"""
    lo, hi, n, d0, d1 = STUFF[m]; lo, hi = lo / size, hi / size; f = lo * (hi / lo) ** np.sort(R.random(n)); f[0] = lo; x = np.zeros(int(SR * s)); u = t(s)
    for q in f: k = np.log(q / lo) / np.log(hi / lo); d = (d0 * (d1 / d0) ** k) * size ** .5 * R.uniform(.7, 1.3); x += np.sin(2 * np.pi * q * u + R.random() * 6.28) * np.exp(-u / d) * (1 - k * (1.1 - .55 * hard)) * R.uniform(.35, 1)
    x *= np.minimum(1, u / .0004); return norm(norm(x) + .55 * hard * hit(s, lo * 2, min(15000, hi * 1.6), .0016))
def scrape(s, lo, hi, grain=220, up=True):
    """蹭：噪声被一道一道的小坎打断"""
    u = np.linspace(0, 1, int(SR * s)); x = band(noise(s), lo, hi) * (.45 + .55 * np.abs(np.sin(np.pi * np.cumsum(grain * (1 + (u if up else 1 - u)) / SR)))); return norm(x) * np.sin(np.pi * u ** (.6 if up else 1.4)) ** 1.3
swish = lambda s, lo, hi: norm(band(noise(s), lo, hi)) * np.sin(np.pi * np.linspace(0, 1, int(SR * s))) ** 1.6
def thud(f=95, d=.07, s=.3): return tone(s, f, d, .001, 1.4) + .35 * hit(s, 120, 700, .018)
def room(x, k=.16, s=.5, lo=180, hi=4200):
    """放进一间小工作室，左右两边的回声不一样，声音就不贴在喇叭上"""
    x = np.asarray(x); L, Rr = (x, x) if x.ndim == 1 else x; n = max(len(L), len(Rr)) + int(SR * s); o = []
    for c in (L, Rr):
        ir = band(noise(s), lo, hi) * np.exp(-t(s) / (s / 5.5)); ir[:int(SR * .004)] = 0
        for q in (.0071, .0113, .0191, .0277): ir[int(SR * q * R.uniform(.85, 1.2))] += R.choice([-1, 1]) * 9 * np.exp(-q * 40)
        ir /= np.sqrt((ir ** 2).sum()); o.append(np.pad(c, (0, n - len(c))) + k * np.fft.irfft(np.fft.rfft(c, n) * np.fft.rfft(ir, n), n))
    return np.array(o)
def pan(x, p): return np.array([x * np.cos((p + 1) * np.pi / 4), x * np.sin((p + 1) * np.pi / 4)]) * 1.2
def stereo(s, *parts):
    y = np.zeros((2, int(SR * s)))
    for at, x, k, p in parts: i = int(at * SR); n = min(len(x), y.shape[1] - i); y[:, i:i + n] += pan(x[:n], p) * k
    return y
# 木琴和小铁琴：有木槌碰到的那一下，不是干净的正弦
def mallet(f, s=.6, soft=1.0): return norm(sum(k * tone(s, f * r, d * soft * (440 / f) ** .4, .0015) for r, d, k in ((1, .16, 1), (3.93, .05, .28), (9.3, .018, .12))) + .14 * hit(s, 500, 3000, .006))
def chime(f, s=1.2): return norm(sum(k * tone(s, f * r * R.uniform(.999, 1.001), d, .001) for r, d, k in ((1, .42, 1), (2.76, .2, .35), (5.4, .09, .16), (8.9, .04, .07))) + .06 * hit(s, 3000, 11000, .003))
def pluck(f, s=.8, damp=.994):
    n = int(SR / f); b = band(noise(n / SR + .002), 80, 5000)[:n]; y = np.zeros(int(SR * s)); y[:n] = norm(b)
    for i in range(n, len(y)): y[i] = damp * .5 * (y[i - n] + y[i - n - 1 if i > n else 0])
    return y
def horn(f, s, fall=0):
    """哑了嘴的小号，结尾往下掉"""
    u = t(s); q = f * (1 - fall * np.clip(u / s - .35, 0, 1) ** 1.5) * (1 + .012 * np.sin(2 * np.pi * 5.6 * u) * np.clip(u * 5 - .6, 0, 1)); ph = 2 * np.pi * np.cumsum(q) / SR; wah = .35 + .65 * np.sin(np.pi * np.clip(u / s, 0, 1)) ** .7
    x = sum(np.sin(k * ph) / k ** (1.1 + 1.0 * (1 - wah)) for k in range(1, 12)); return norm(x) * np.minimum(1, u / .025) * np.clip((s - u) / .07, 0, 1)
# ── 剪线：刀口合拢蹭一下，胶皮被挤裂，铜丝崩断，两片刀撞上，断头弹一下 ──
def snip(i):
    b = R.uniform(.9, 1.12); crack = [(.052 + j * .006 + R.random() * .004, knock("plastic", .06, 1.1, .8), .3 + .08 * j) for j in range(4)]
    return mix(.42, (0, scrape(.06, 3200, 11000, 500), .22), *crack, (.082, knock("chip", .12, .8), .75), (.084, hit(.12, 2400, 12000, .005), .8), (.088, knock("blade", .3, b), .42), (.09, thud(165 * b, .03, .16), .75), (.128, tone(.2, 340 * b, .035, .001, 3), .16), (.15, knock("steel", .2, 1.3, .4), .14))
tile = lambda k=1.0: mix(.16, (0, knock("plastic", .12, .9 * k), .9), (0, thud(210 / k, .014, .1), .4))
def ratchet(n, gap, k=1.0, last=1.0): return mix(gap * n + .28, *[(i * gap, mix(.2, (0, knock("iron", .2, .9 * k), .7), (.004, knock("steel", .16, 1.1), .35), (0, thud(140, .018, .1), .5)), .62 + .1 * R.random() + (.35 * last if i == n - 1 else 0)) for i in range(n)])
def button(k=1.0): return mix(.26, (0, knock("plastic", .16, 1.5 * k, .8), .9), (.002, thud(125 / k, .03, .16), .9), (.012, knock("iron", .16, .8, .5), .22), (.1, knock("plastic", .1, 1.0, .6), .34), (.102, knock("chip", .08, 1.1), .12))
def clockwork(n, gap, slow=0): return mix(n * gap + .3, *[(i * gap * (1 - slow * i / n), mix(.12, (0, knock("steel", .1, [1.3, 1.6][i % 2], .7), .7), (0, knock("wood", .1, .7), .5)), .55 + .4 * i / n) for i in range(n)])
def blast():
    s = 3.4; n = int(SR * s); L = []
    for c in (0, 1):
        low = norm(band(noise(s), 28, 150)) * env(n, .003, .52); mid = np.tanh(2.6 * norm(band(noise(s), 90, 1400)) * env(n, .002, .24)); air = norm(band(noise(s), 900, 7000)) * env(n, .001, .1); roll = norm(band(noise(s), 40, 420)) * env(n, .25, .75) * (.7 + .3 * np.sin(2 * np.pi * (3.1 + c) * t(s)) ** 2)
        L.append(low * 1.0 + mid * .55 + air * .2 + roll * .42)
    x = np.array(L); u = t(s); sub = np.sin(2 * np.pi * np.cumsum(34 + 62 * np.exp(-u / .07)) / SR) * env(n, .002, .4); x += sub * .95; x[:, :int(SR * .1)] += .5 * knock("tin", .1, 2.2)
    return room(np.tanh(x * 1.05), .28, 1.2, 60, 2600)
def debris(): return room(stereo(1.9, *[(.02 + i * .085 + .07 * R.random(), knock(R.choice(["tin", "steel", "plastic", "wood", "iron"]), .3, R.uniform(.7, 1.9), .7), .85 * .87 ** i, R.uniform(-.8, .8)) for i in range(17)], (.7, clockwork(3, .16), .2, .5), (1.18, mix(.6, *[(i * .05, tone(.3, 300 + 60 * (i % 2), .05, .002, 2), .7 * .75 ** i) for i in range(8)]), .3, -.4)), .2, .6)
def win():
    m = [(0, 392), (.13, 523), (.26, 659), (.39, 784), (.62, 659), (.75, 784), (.88, 1047)]; p = [(at, mallet(f, .9, 1.5), .5, -.25 + i * .08) for i, (at, f) in enumerate(m)] + [(at, chime(f * 2), .13, .35) for at, f in m[3:]]
    p += [(at, pluck(f, .9), .5, 0) for at, f in ((0, 131), (.39, 98), (.88, 131))] + [(.88, mallet(f, 1.3, 1.8), .34, q) for f, q in ((523, -.4), (659, .4), (784, 0))] + [(at, hit(.12, 3500, 12000, .02), .1, .2) for at in (.13, .39, .62, .75)] + [(.88, thud(78, .12, .5), .55, 0), (.88, norm(band(noise(1.2), 4000, 13000)) * env(int(SR * 1.2), .002, .3), .13, .1)]
    return room(stereo(2.2, *p), .26, .8)
spring = lambda: mix(.8, *[(i * .052, tone(.3, 250 + 45 * (i % 2), .06, .002, 2.4) + .3 * knock("steel", .3, 1.5, .4), .8 * .79 ** i) for i in range(9)])
beep = lambda f, s: np.tanh(2 * np.sin(2 * np.pi * f * t(s))) * np.minimum(1, np.minimum(t(s), s - t(s) + 1e-4) / .004)
def sweep(s, a, b, d): x = t(s); ph = 2 * np.pi * np.cumsum(a * (b / a) ** (x / s)) / SR; return (np.sin(ph) + .25 * np.sin(2 * ph)) * env(len(x), .004, d)
small = lambda x, k=.1: room(x, k, .3)
S = dict(
    tap=mix(.08, (0, knock("chip", .08, 1.0, .7), .7)), tap2=mix(.08, (0, knock("chip", .08, 1.1, .7), .7)), tap3=mix(.08, (0, knock("chip", .08, .9, .7), .7)), pick=small(tile(1)), pick2=small(tile(1.08)), pick3=small(tile(.93)),
    lift=small(mix(.24, (0, scrape(.075, 900, 5200, 260), .4), (.07, tile(.9), .9), (.074, knock("steel", .14, 1.2, .4), .12))), lift2=small(mix(.24, (0, scrape(.07, 1000, 5600, 300), .4), (.066, tile(1.0), .9), (.07, knock("steel", .14, 1.0, .4), .12))), drop=small(mix(.24, (0, scrape(.04, 700, 3800, 260, False), .25), (.035, tile(1.25), 1), (.04, knock("iron", .16, .9, .4), .16))),
    aim=small(mix(.3, (0, scrape(.09, 3000, 10500, 420), .3), (.085, knock("blade", .2, 1.15, .6), .5), (.088, knock("iron", .16, .8, .5), .3))), press=small(button(), .12), warn=small(mix(.4, (0, beep(233, .12), .32), (0, beep(311, .12), .22), (.17, beep(196, .16), .36), (.17, beep(262, .16), .24), (0, button(1.2), .5))),
    deal=small(mix(.95, *[(i * .048 + .008 * R.random(), tile(R.uniform(.85, 1.2)), .34 + .3 * R.random()) for i in range(14)])), flip=small(mix(.32, (0, swish(.12, 1400, 8000), .5), (.05, hit(.06, 2500, 9000, .012), .25), (.115, knock("wood", .16, .8, .6), .8), (.115, hit(.1, 600, 3800, .012), .5))), slide=small(mix(.42, (0, scrape(.28, 700, 4200, 130), .55), (.27, tile(1.2), .6))),
    snip=small(snip(0), .14), snip2=small(snip(1), .14), snip3=small(snip(2), .14), snip4=small(snip(3), .14), clock=small(clockwork(6, .17, .25), .16),
    clack=room(mix(.5, (0, knock("iron", .4, 1.6), .9), (0, thud(92, .06, .3), 1), (.07, knock("tin", .3, 1.4), .45), (.13, knock("steel", .2, 1.6, .4), .2)), .2), spring=room(spring(), .14), stick=small(mix(.26, (0, swish(.05, 2500, 9000), .3), (.045, hit(.1, 500, 4200, .01), .7), (.05, thud(155, .028, .14), .8), (.05, knock("plastic", .1, 1.3, .4), .3))), tick=room(ratchet(3, .1), .2), rewind=small(ratchet(6, .058, .8, .3), .14),
    alarm=small(mix(.7, *[(i * .2, band(np.pad(beep(2093, .11), (0, 900)), 1200, 6500), .5) for i in range(3)], *[(i * .2, knock("chip", .05), .15) for i in range(3)])), fuse=small(mix(.66, *[(i * .046 + .01 * R.random(), hit(.07, 1800, 11000, .007), .25 + .55 * i / 13) for i in range(14)], (0, norm(band(noise(.62), 2600, 9000)) * np.linspace(.1, 1, int(SR * .62)) ** 1.5, .3), (.05, clockwork(9, .062, .1), .4))),
    valid=small(mix(.8, (0, knock("steel", .2, 1.1), .3), (0, chime(1047, .7), .5), (.1, chime(1568, .7), .5)), .18), unlock=room(mix(.95, (0, knock("steel", .3, 1.4), .6), (.03, scrape(.1, 1500, 7000, 200), .25), (.13, knock("iron", .3, 1.0), .85), (.135, thud(150, .03, .2), .5), (.22, chime(1319, .7), .3), (.31, chime(1760, .6), .3)), .15), sonar=room(mix(1.3, (0, sweep(.6, 1250, 1170, .2), .7), (.38, sweep(.5, 1250, 1170, .14), .32), (.76, sweep(.4, 1250, 1170, .11), .15)), .4, 1.0),
    hook=small(mix(.95, (0, swish(.28, 600, 3000), .5), (.26, knock("steel", .4, 1.8), .9), (.27, knock("iron", .3, 1.0), .5), (.38, ratchet(6, .058, .7, .4), .42)), .15), servo=small(mix(.55, *[(a, band(np.sign(np.sin(2 * np.pi * np.cumsum(np.linspace(f, g, int(SR * .18))) / SR)) * np.sin(np.pi * np.linspace(0, 1, int(SR * .18))) ** .4, 200, 3200), .3) for a, f, g in ((0, 190, 330), (.2, 330, 230))], (.41, tile(1.1), .6))), sip=small(mix(.75, (0, swish(.36, 900, 3600) * (.6 + .4 * np.sin(2 * np.pi * 23 * t(.36))), .4), (.42, knock("glass", .3, 2.2, .5), .25), (.42, knock("wood", .2, .9), .7))), hiss=swish(.55, 2600, 9500) * .8,
    turn=small(mix(.3, (0, mallet(523, .3, .6), .7), (0, knock("wood", .1, .8, .5), .2)), .14), mine=room(mix(.8, (0, mallet(587, .5), .8), (.13, mallet(880, .6), .85), (.13, chime(1760, .6), .16)), .18), sting=room(stereo(1.2, (0, pluck(98, 1.1), .8, 0), (0, pluck(147, 1.1), .5, -.4), (.17, mallet(392, .9, 1.4), .55, .3), (.17, mallet(294, .9, 1.4), .5, -.3), (0, thud(66, .11, .4), .8, 0), (.17, knock("tin", .3, 1.5, .5), .16, .2)), .2, .7),
    good=small(mix(.6, *[(i * .07, mallet(f, .45), .6) for i, f in enumerate((587, 740, 880))]), .16), great=room(mix(.95, *[(i * .065, mallet(f, .6, 1.2), .55) for i, f in enumerate((587, 740, 880, 1175))], (.2, chime(2349, .7), .16)), .18), bad=small(mix(.3, (0, knock("wood", .14, 1.5, .5), .8), (0, mallet(185, .14, .4), .6), (.11, knock("wood", .16, 1.8, .5), .9), (.11, mallet(156, .16, .4), .6))), say=mix(.16, (0, mallet(660, .08, .4), .7), (.06, mallet(880, .1, .4), .7)),
    boom=blast(), debris=debris(), win=win(), lose=room(stereo(2.1, *[(at, horn(f, d, q), .5, 0) for at, f, d, q in ((0, 233, .3, 0), (.36, 220, .3, 0), (.72, 208, .3, 0), (1.08, 196, .85, .1))], *[(at, pluck(f, .5), .4, 0) for at, f in ((0, 116), (.36, 110), (.72, 104), (1.08, 98))]), .2, .6))
y, at, table = [], 0, []
for k, x in S.items():
    x = np.asarray(x, float); x = np.array([x, x]) if x.ndim == 1 else x; lv = np.sqrt((x ** 2).mean(0)); keep = np.nonzero(lv > lv.max() * .0018)[0][-1] + 1; x = x[:, :max(keep, int(SR * .05))]; n = int(SR * .008); x[:, -n:] *= np.linspace(1, 0, n)
    w = max(1, int(SR * .05)); loud = np.sqrt(np.convolve((x ** 2).mean(0), np.ones(w) / w, "same").max()); x = x / loud * .2; p = np.abs(x).max(); x = np.tanh(x / max(.9, p)) * .9 / np.tanh(1) if p > .9 else x
    table.append(f"  {k}: [{at:.3f}, {x.shape[1] / SR:.3f}],"); y += [x, np.zeros((2, int(SR * .06)))]; at += (x.shape[1] + int(SR * .06)) / SR
y = np.concatenate(y, 1); raw = "/tmp/bb-sound.wav"
with wave.open(raw, "wb") as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(y, -1, 1).T * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-c:a", "libmp3lame", "-q:a", "5", str(out)], check=True)
ts = root / "apps/web/src/bb/sfx.ts"; s = ts.read_text(); ts.write_text(re.sub(r"const clips = \{\n.*?\n\} as const;", "const clips = {\n" + "\n".join(table) + "\n} as const;", s, count=1, flags=re.S)); print(out.stat().st_size // 1024, "KB", round(at, 1), "秒")
