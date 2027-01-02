"""巫师飞塔的全部音效，用公式合成：python3 scripts/wandering-towers/sound.py
写出 apps/web/public/assets/wft/sound.mp3，并把时间表写进 sfx.ts。曲调统一用 D 小调五声，叠在一起不打架。"""
import numpy as np, re, subprocess, os, sys
SR = 44100; here = os.path.dirname(os.path.abspath(__file__)); rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def env(t, a=.004, d=.2, p=1.): return np.minimum(t / a, 1) * np.exp(-t / d) ** p
def note(n): return 440 * 2 ** ((n - 69) / 12)
def bq(x, kind, f, q=.8):
    """二阶滤波，f 可以是一条会动的线"""
    f = np.broadcast_to(f, x.shape); y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.
    w = 2 * np.pi * np.clip(f, 20, 19000) / SR; c, s = np.cos(w), np.sin(w); al = s / (2 * q); a0 = 1 + al
    if kind == 'lp': b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0
    elif kind == 'hp': b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0
    else: b0 = al; b1 = 0 * c; b2 = -al
    b0, b1, b2, a1, a2 = b0 / a0, b1 / a0, b2 / a0, -2 * c / a0, (1 - al) / a0
    for i in range(len(x)):
        v = b0[i] * x[i] + b1[i] * x1 + b2[i] * x2 - a1[i] * y1 - a2[i] * y2; x2, x1 = x1, x[i]; y2, y1 = y1, v; y[i] = v
    return y
def noise(d): return rng.standard_normal(int(d * SR))
def sweep(f): return np.sin(2 * np.pi * np.cumsum(f) / SR)
def mix(d, *parts):
    o = np.zeros(int(d * SR))
    for at, x, g in parts: i = int(at * SR); x = x[:max(0, len(o) - i)]; o[i:i + len(x)] += x * g
    return o
def bell(n, d=.9, bright=1.):
    """钢片琴加一点玻璃：泛音各自衰减"""
    t = T(d); f = note(n); return sum(g * np.sin(2 * np.pi * f * r * t + i) * np.exp(-t / (d * k)) for i, (r, g, k) in enumerate([(1, 1, .32), (2.01, .35 * bright, .22), (3.0, .16, .13), (4.17, .2 * bright, .07), (6.8, .1 * bright, .035)])) * np.minimum(t / .002, 1)
def bubble(f0, f1, d=.12): t = T(d); k = t / d; return sweep(f0 + (f1 - f0) * k ** 1.6) * np.sin(np.pi * np.minimum(k * 1.05, 1)) ** .7 * np.exp(-k * 1.4)
def thump(f0, f1, d, n=.25, fc=900): t = T(d); return sweep(f1 + (f0 - f1) * np.exp(-t / .035)) * env(t, .002, d * .32) + bq(noise(d), 'lp', fc * np.exp(-t / (d * .4)) + 80) * env(t, .001, d * .14) * n * 3
def stone(f, d=.3, g=1.): t = T(d); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / (d * k)) for r, a, k in [(1, 1, .2), (1.52, .6, .14), (2.37, .5, .09), (3.9, .3, .05)]) * g + bq(noise(d), 'bp', f * 4, 1.2) * env(t, .001, .02) * 1.2
def whoosh(d, f0, f1, q=1.1): t = T(d); k = t / d; return bq(noise(d), 'bp', f0 * (f1 / f0) ** k, q) * np.sin(np.pi * k) ** 1.5
def squeak(f0, f1, d): t = T(d); k = t / d; f = f0 + (f1 - f0) * np.sin(k * np.pi / 2); x = sweep(f * (1 + .03 * np.sin(2 * np.pi * 28 * t))); return np.tanh(x * 1.6) * np.sin(np.pi * k) ** .6
def verb(x, wet=.25, d=.9, pre=.012):
    n = int(d * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (d * .22 * SR)); ir = bq(ir, 'lp', 5200.); ir /= np.sqrt((ir ** 2).sum()); m = len(x) + n + int(pre * SR); N = 1 << int(np.ceil(np.log2(m))); w = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N))[:m]; o = np.zeros(m); o[:len(x)] = x; o[int(pre * SR):] += w[:m - int(pre * SR)] * wet; return o
def crow(d, f): t = T(d); k = t / d; c = np.sign(np.sin(2 * np.pi * np.cumsum(f * (1 + .25 * np.sin(k * np.pi)) * (1 + .05 * noise(d))) / SR)); return bq(c, 'bp', 1350 + 500 * np.sin(k * np.pi), 2.2) * np.sin(np.pi * k) ** .5 * (1 + .5 * np.sin(2 * np.pi * 70 * t))
chord = lambda ns, step=.05, d=1.2, b=1.: mix(d + step * len(ns), *[(i * step, bell(n, d, b), .6) for i, n in enumerate(ns)])
def horn(n, d): t = T(d); f = note(n) * (1 + .004 * np.sin(2 * np.pi * 5.2 * t)); ph = 2 * np.pi * np.cumsum(f) / SR; x = sum(np.sin(ph * h) / h ** 1.25 for h in range(1, 9)); return bq(x, 'lp', 700 + 1900 * np.minimum(t / .09, 1) * np.exp(-t / (d * .8))) * np.minimum(t / .035, 1) * np.minimum((d - t) / .12, 1)
S = {}
S['tap'] = mix(.08, (0, stone(880, .07), .5), (0, bell(86, .08), .2))
S['card'] = mix(.3, (0, whoosh(.2, 1800, 5200, .8), 1.1), (.13, stone(300, .12), .5), (.13, noise(.02) * np.linspace(1, 0, int(.02 * SR)), .12))
S['hup'] = mix(.2, (0, squeak(430, 820, .13), .22), (0, whoosh(.18, 500, 1500), .6))
S['hop'] = mix(.2, (0, thump(190, 110, .12, .3), .7), (0, bell(74, .2, .6), .32))
S['boing'] = mix(.34, (0, sweep(260 + 150 * np.exp(-T(.3) / .06) + 40 * np.sin(2 * np.pi * 21 * T(.3))) * env(T(.3), .003, .09), .7), (0, squeak(700, 520, .11), .2), (0, bell(79, .25), .25))
S['lift'] = verb(mix(.62, (0, bq(noise(.5), 'lp', 260 + 200 * T(.5)) * np.sin(np.pi * T(.5) / .5) ** .8, 2.2), (.0, stone(95, .3), .5), (.13, stone(132, .25), .5), (.24, stone(118, .25), .45), (.28, squeak(210, 420, .2), .22), (.3, whoosh(.3, 250, 900), .9)), .15, .5)
S['step'] = mix(.2, (0, thump(150, 72, .16, .55, 1400), .95), (.005, stone(210, .1), .22))
S['gasp'] = mix(.36, (0, squeak(620, 1060, .12), .24), (.07, squeak(760, 1320, .13), .22), (.15, squeak(560, 940, .15), .2), (0, whoosh(.34, 900, 300), .5))
S['slam'] = verb(mix(.75, (0, thump(170, 38, .6, .9, 1900), 1.5), (.006, stone(88, .4), .7), (.05, stone(160, .18), .35), (.11, stone(230, .12), .25), (.19, stone(190, .1), .16), (.02, squeak(900, 300, .12), .2)), .2, .7)
S['set'] = mix(.4, (0, thump(150, 55, .32, .5, 1100), 1.), (.005, stone(120, .25), .45))
S['pop2'] = mix(.3, (0, bubble(380, 1150, .1), .8), (.05, bell(81, .25), .35))
S['pop'] = verb(mix(.5, (0, thump(260, 90, .2, .9, 5000), .55), *[(.03 + .32 * rng.random(), bq(noise(.02), 'hp', 3500.) * np.linspace(1, 0, int(.02 * SR)), .1 + .1 * rng.random()) for _ in range(20)]), .3, .6)
S['drop'] = verb(mix(.55, *[(i * .055, bell(n, .4), .3) for i, n in enumerate([74, 77, 81, 84, 86])], (0, bubble(300, 900, .14), .5)), .25, .6)
S['fill'] = verb(mix(.8, *[(i * .05, bubble(420 + i * 95, 720 + i * 150, .085), .55) for i in range(6)], (.3, bell(86, .5, 1.3), .55), (.36, bell(93, .45, 1.2), .3)), .25, .8)
S['glass'] = verb(mix(.5, (0, bell(91, .4, 1.8), .5), (.012, bell(97, .3, 1.8), .35), (.02, bq(noise(.12), 'hp', 5200.) * np.exp(-T(.12) / .03), .35), (.02, bubble(600, 300, .1), .4)), .2, .5)
pad = lambda ns, d: sum(np.sin(2 * np.pi * note(n) * T(d) + 3 * np.sin(2 * np.pi * .6 * T(d) + i)) + .4 * np.sin(4 * np.pi * note(n) * T(d)) for i, n in enumerate(ns)) * np.sin(np.pi * np.minimum(T(d) / d, 1)) ** 1.2
S['cast'] = verb(mix(1.05, (0, pad([50, 57, 62, 65], 1.), .16), (0, whoosh(.95, 220, 2600, 1.6), .9), *[(.06 * i, bell(n, .5), .2 + .02 * i) for i, n in enumerate([62, 65, 69, 72, 74, 77, 81, 84])]), .35, 1.)
S['zap'] = verb(mix(.5, (0, sweep(2400 * np.exp(-T(.3) / .1) + 300) * env(T(.3), .002, .1), .4), (0, whoosh(.3, 4200, 900, .9), 1.), (.2, bell(86, .3), .5), (.21, thump(200, 80, .2, .4), .6)), .3, .7)
S['gate'] = verb(mix(.7, (0, stone(150, .2), .35), (.05, bq(np.sign(np.sin(2 * np.pi * 46 * T(.4))) * .5 + noise(.4) * .2, 'bp', 420., 1.5) * np.sin(np.pi * T(.4) / .4), .5), (.1, pad([62, 69, 74], .58), .22), (.16, chord([74, 81, 86], .04, .5), .4)), .35, .9)
S['leap'] = mix(.45, (0, whoosh(.4, 500, 2600, 1.2), 1.), *[(i * .045, bell(74 + i * 2, .18), .22) for i in range(8)])
S['home'] = verb(mix(1.5, (0, thump(200, 60, .3, .5), .7), (0, horn(62, .3), .24), (0, horn(69, .3), .2), (.19, horn(66, .9), .2), (.19, horn(69, .9), .2), (.19, horn(74, .9), .26), (.2, chord([74, 78, 81, 86, 90, 93], .05, 1.), .42)), .3, 1.2)
S['caw'] = verb(mix(.62, (0, crow(.19, 330), .5), (.25, crow(.24, 300), .55), (.3, crow(.16, 390), .22)), .2, .6)
S['flap'] = mix(.75, *[(i * .1, whoosh(.11, 420, 900, .7) * (1 if i % 2 else .7), 1.1 - i * .09) for i in range(7)])
S['thud'] = verb(mix(.5, (0, thump(140, 42, .45, .7, 1300), 1.3), (.01, stone(104, .3), .6), (.07, stone(240, .1), .2)), .15, .5)
S['turn'] = verb(mix(.95, (0, bell(74, .6), .5), (.12, bell(81, .7), .5), (.24, bell(86, .7), .42)), .3, .9)
S['dice'] = mix(.85, *[(a, mix(.1, (0, stone(520 + 170 * (i % 3), .08), .6), (0, thump(260, 120, .07, .3), .5)), .95 - i * .09) for i, a in enumerate([0, .09, .17, .28, .36, .47, .55, .62])])
S['clack'] = verb(mix(.45, (0, stone(430, .14), .7), (0, thump(210, 90, .16, .4), .9), (.06, bell(81, .35), .35), (.1, bell(86, .35), .25)), .2, .5)
def croak(f0, f1, d): t = T(d); k = t / d; f = f0 + (f1 - f0) * k; x = np.tanh(2.4 * sweep(f * (1 + .05 * np.sin(2 * np.pi * 34 * t)))) * (.65 + .35 * np.sin(2 * np.pi * 41 * t)); return bq(x, 'bp', 1150 + 500 * np.sin(k * np.pi), 1.3) * np.sin(np.pi * k) ** .5
S['cackle'] = verb(mix(1.05, *[(i * .125, croak(620 - i * 26 + (i % 2) * 60, 430 - i * 18, .11), .9 - i * .07) for i in range(7)], (0, whoosh(.5, 300, 900), .4)), .28, .8)
S['hagstep'] = mix(.24, (0, croak(300, 360, .1), .28), (.02, thump(170, 80, .15, .5), .75), (.02, bubble(260, 480, .1), .4))
S['web'] = verb(mix(.55, *[(i * .03, sweep(f * (1 + .09 * np.exp(-T(.4) / .05))) * env(T(.4), .002, .1), .3) for i, f in enumerate([294, 349, 440, 523])], (0, whoosh(.2, 2500, 700), .5)), .25, .5)
S['feather'] = mix(.6, (0, whoosh(.5, 3200, 1400, .7), .8), *[(.06 + i * .09, bell(n, .3, .5), .2) for i, n in enumerate([93, 89, 86, 81])])
S['ward'] = verb(mix(.9, (0, chord([69, 74, 78, 81], .03, .8, 1.4), .6), (0, whoosh(.4, 700, 3600), .7)), .35, 1.)
S['sleep'] = mix(1., (0, croak(95, 75, .42), .5), (.5, squeak(520, 720, .36), .1), (.5, whoosh(.4, 900, 1700, 2.), .35))
S['crack'] = verb(mix(.7, (0, bq(noise(.2), 'hp', 3800.) * np.exp(-T(.2) / .04), .6), *[(.02 + i * .035, bell(96 - i * 2 + (i % 3) * 3, .25, 2.), .3 - i * .03) for i in range(7)], (0, thump(240, 90, .2, .5), .6)), .22, .6)
S['curse'] = verb(mix(1., (0, pad([50, 51, 56, 62], .95), .3), (0, sweep(520 * np.exp(-T(.8) / .35) + 90) * env(T(.8), .01, .3), .35), *[(.3 + i * .07, bubble(520 - i * 50, 260 - i * 24, .1), .35) for i in range(5)]), .35, .9)
S['swap'] = verb(mix(1., (0, whoosh(.9, 380, 1700, 1.3), 1.), (0, sweep(220 + 240 * np.sin(np.pi * T(.85) / .85)) * np.sin(np.pi * T(.85) / .85), .2), *[(.05 + i * .08, bell(n, .35), .2) for i, n in enumerate([69, 74, 72, 77, 76, 81, 79, 84])]), .3, .8)
S['peek'] = mix(.62, (0, bq(noise(.4), 'lp', 420.) * np.sin(np.pi * T(.4) / .4), 1.6), (.05, squeak(260, 520, .22), .25), (.3, squeak(620, 980, .16), .16))
S['fizz'] = mix(.6, (0, bq(noise(.5), 'hp', 2600.) * np.exp(-T(.5) / .13), .3), (0, sweep(420 * np.exp(-T(.45) / .2) + 110) * env(T(.45), .004, .16), .6))
S['lock'] = verb(mix(.55, (0, stone(310, .16), .7), (.02, thump(190, 70, .2, .5), .8), (.14, stone(520, .1), .6), (.15, bell(69, .4), .3)), .25, .6)
S['unlock'] = verb(mix(.7, (0, stone(520, .1), .6), (.1, stone(390, .12), .6), (.18, chord([69, 74, 81], .06, .5), .5)), .25, .6)
S['ask'] = verb(mix(.7, (0, bell(81, .5), .5), (.11, bell(77, .5), .5), (.22, bell(84, .5), .4)), .25, .6)
S['tick'] = mix(.1, (0, stone(1150, .06), .5), (0, bell(93, .08), .2))
S['bell'] = verb(mix(1.9, *[(i * .42, sum(g * np.sin(2 * np.pi * 220 * r * T(1.1)) * np.exp(-T(1.1) / k) for r, g, k in [(1, .8, .5), (2, .6, .34), (2.4, .5, .26), (3, .3, .2), (4.5, .2, .1), (.5, .5, .6)]), .6 - .1 * i) for i in range(3)]), .35, 1.4)
S['light'] = mix(.4, (0, whoosh(.16, 700, 2400), .6), (.03, bell(74, .4, 1.2), .6), (.03, bell(86, .3), .25))
S['beam'] = verb(mix(1.7, (0, sweep(60 + 420 * (T(1.1) / 1.1) ** 2) * np.sin(np.pi * np.minimum(T(1.1) / 1.1, 1)), .3), (0, whoosh(1.3, 200, 5200, .9), 1.2), (.1, pad([62, 69, 74, 78, 81], 1.5), .2), (0, thump(130, 36, .7, .6), 1.2)), .35, 1.2)
S['boom'] = verb(mix(1., (0, thump(150, 40, .5, 1., 1500), 1.2), *[(.1 + .55 * rng.random() ** 1.5, bq(noise(.025), 'hp', 3000.) * np.linspace(1, 0, int(.025 * SR)), .06 + .12 * rng.random()) for _ in range(34)]), .35, 1.)
def chordhorn(ns, d): return sum(horn(n, d) for n in ns) / len(ns) ** .7
fan = [(0, .16, [62, 66, 69]), (.18, .16, [62, 66, 69]), (.36, .16, [64, 67, 71]), (.54, .5, [66, 69, 74]), (1.08, .3, [67, 71, 76]), (1.4, .3, [69, 73, 76]), (1.74, 1.9, [62, 69, 74, 78, 81])]
S['win'] = verb(mix(4.1, *[(a, chordhorn(n, d + .12), .5) for a, d, n in fan], *[(a, chordhorn([n[0] - 12], d + .12), .3) for a, d, n in fan], *[(a, thump(120, 55, .35, .5), .6) for a in (0, .36, .54, 1.08, 1.4, 1.74)], *[(1.78 + i * .075, bell([86, 90, 93, 98, 93, 90][i % 6] , .7, 1.2), .2) for i in range(20)], (1.74, bq(noise(1.6), 'hp', 5000.) * np.exp(-T(1.6) / .5), .16)), .35, 1.4)
S['lose'] = verb(mix(1.8, (0, horn(69, .35), .4), (.36, horn(67, .35), .4), (.72, horn(65, .35), .4), (1.08, horn(62, .7), .45)), .35, 1.1)
if __name__ == '__main__':
    gap = np.zeros(int(.06 * SR)); at = 0; out = []; table = []
    for k, x in S.items():
        x = x / max(1e-9, np.abs(x).max()) * .8; f = int(.006 * SR); x[-f:] *= np.linspace(1, 0, f); out += [x, gap]; table.append(f'  {k}: [{at / SR:.3f}, {len(x) / SR:.3f}],'); at += len(x) + len(gap)
    web = os.path.join(here, '../../apps/web'); pcm = (np.concatenate(out) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', web + '/public/assets/wft/sound.mp3'], input=pcm, check=True)
    p = web + '/src/wft/sfx.ts'; s = open(p).read(); s = re.sub(r'const clips = \{.*?\} as const;', 'const clips = {\n' + '\n'.join(table) + '\n} as const;', s, flags=re.S); open(p, 'w').write(s); print(f'{at / SR:.1f}s', len(S))
