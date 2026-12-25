"""《森森不息》的音效，全部现算出来：木头、落叶、风、拨弦。用法：python3 scripts/woodland-art/sound.py
输出 apps/web/public/assets/wl/sound.mp3，并把起点和长度写进 apps/web/src/wl/sfx.ts。"""
import pathlib, re, subprocess, wave
import numpy as np
SR = 44100; root = pathlib.Path(__file__).parents[2]; R = np.random.default_rng(5)
T = lambda s: np.arange(int(SR * s)) / SR
def noise(s, lo, hi):
    n = int(SR * s); f = np.fft.rfft(R.standard_normal(n)); q = np.fft.rfftfreq(n, 1 / SR); f *= np.exp(-(np.log(np.maximum(q, 1) / np.sqrt(lo * hi)) / np.log(hi / lo) * 1.7) ** 2); x = np.fft.irfft(f, n); return x / np.abs(x).max()
def pluck(f, s=1.0, bright=.5):
    t = T(s); return sum(np.sin(2 * np.pi * f * k * t * (1 + .0004 * k * k)) * bright ** (k - 1) * np.exp(-t * (3.2 + k * 1.6)) for k in range(1, 7)) * np.minimum(1, t / .003)
def wood(f, s=.18): t = T(s); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 30)) * np.exp(-t * 34) + noise(s, 800, 5000) * np.exp(-t * 160) * .5
def mix(s, *parts):
    out = np.zeros(int(SR * s))
    for at, x, g in parts: i = int(at * SR); n = min(len(x), len(out) - i); out[i:i + n] += x[:n] * g
    return out
def swish(s, lo, hi, peak=.4): t = T(s) / s; return noise(s, lo, hi) * np.minimum(t / peak, (1 - t) / (1 - peak)).clip(0) ** 1.4
def leaves(s, n): return mix(s, *[(R.uniform(0, s * .8), noise(.035, 2500, 9000) * np.exp(-T(.035) * 90), R.uniform(.15, .5)) for _ in range(n)])
N = {k: 440 * 2 ** (v / 12) for k, v in dict(G3=-14, A3=-12, C4=-9, D4=-7, E4=-5, G4=-2, A4=0, C5=3, D5=5, E5=7, G5=10, A5=12, C6=15, E3=-17, C3=-21).items()}
arp = lambda ns, gap, s, g=.5, b=.45: mix(s, *[(i * gap, pluck(N[n], min(1.4, s - i * gap), b), g) for i, n in enumerate(ns)])
clips = {
    "tap": wood(620, .08) * .5, "deal": mix(.16, (0, swish(.14, 1800, 7000, .25), .5), (.08, wood(900, .06), .25)), "flip": mix(.24, (0, swish(.2, 1500, 6000), .55), (.13, wood(700, .09), .35)), "pick": wood(980, .09) * .5, "drop": wood(430, .12) * .6,
    "land": mix(.55, (0, wood(300, .18), .8), (.01, leaves(.5, 26), .7), (.02, pluck(N["E4"], .5, .3), .25)), "grow": mix(1.0, (0, swish(.7, 500, 3500, .6), .35), (.1, leaves(.85, 60), .6), (.32, arp(["C4", "E4", "G4"], .07, .65), .6)), "spark": arp(["E5", "A5"], .06, .5, .35, .3),
    "bear": mix(.75, (0, wood(150, .3), .9), (.12, wood(120, .3), .8), (.05, noise(.6, 90, 420) * np.exp(-T(.6) * 5), .5), (.1, leaves(.5, 24), .4)), "wind": mix(1.2, (0, swish(1.2, 300, 2400, .4), .8), (.1, leaves(1, 60), .5)), "bonus": arp(["G4", "C5", "E5"], .08, .8, .4), "again": arp(["C5", "G4", "C5"], .1, .7, .4),
    "mine": arp(["G4", "D5"], .12, .8, .45), "turn": wood(520, .1) * .35, "bad": mix(.24, (0, wood(210, .14), .7), (.09, wood(180, .14), .6)), "snow": mix(2.0, (0, swish(2, 500, 2600, .5), .35), (.1, arp(["A4", "E5", "A5", "C6"], .2, 1.8, .35, .25), .9)),
    "end": mix(2.6, (0, swish(2.4, 250, 1800, .4), .5), (0, arp(["C3", "G3", "E4", "A4"], .26, 2.5, .5), .9)), "count": pluck(N["C5"], .18, .3) * .4, "win": arp(["C4", "E4", "G4", "C5", "E5", "G5", "C6"], .1, 1.9, .42), "lose": arp(["A4", "G4", "E4", "D4"], .2, 1.6, .4),
}
buf, table, at = [], [], 0.0
for k, x in clips.items():
    fade = np.minimum(1, (len(x) - np.arange(len(x))) / (SR * .02)); x = x * fade; x = np.tanh(x / max(1, np.abs(x).max()) * 1.1) * .85; table.append(f"  {k}: [{at:.3f}, {len(x) / SR:.3f}],"); buf += [x, np.zeros(int(SR * .08))]; at += (len(x) + int(SR * .08)) / SR
wav = pathlib.Path("/tmp/wl-sound.wav")
with wave.open(str(wav), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.concatenate(buf) * 32767).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "96k", str(root / "apps/web/public/assets/wl/sound.mp3")], check=True)
p = root / "apps/web/src/wl/sfx.ts"; s = p.read_text("utf8"); p.write_text(re.sub(r"const clips = \{.*?\} as const;", "const clips = {\n" + "\n".join(table) + "\n} as const;", s, flags=re.S), "utf8"); print(round(at, 1), "秒")
