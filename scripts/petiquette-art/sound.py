"""动物礼仪师的声音：沙龙里的拨弦琴、纸牌、木框和小铃。全部合成，拼成一个文件，并写出 clips.ts。
用法：python sound.py（要有 ffmpeg）"""
import pathlib, subprocess, tempfile, wave
import numpy as np
SR = 44100; rng = np.random.default_rng(11); root = pathlib.Path(__file__).parents[2]
T = lambda s: np.arange(int(SR * s)) / SR
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def low(x, hz):  # 双向一阶低通
    f = np.fft.rfft(x); w = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(f / (1 + (w / hz) ** 4) ** .5, len(x))
def high(x, hz): return x - low(x, hz)
def mix(n, *parts):
    y = np.zeros(int(SR * n))
    for at, x in parts: i = int(SR * at); e = min(len(y), i + len(x)); y[i:e] += x[:e - i]
    return y
def pluck(hz, s=1.2, bright=.5, amp=1):
    """拨弦（Karplus–Strong）"""
    n = int(SR * s); p = SR / hz; N = int(p); buf = rng.uniform(-1, 1, N); buf = bright * buf + (1 - bright) * low(np.tile(buf, 3), hz * 5)[N:2 * N]; y = np.empty(n); damp = .4985 if hz < 500 else .4965
    for i in range(0, n, N): m = min(N, n - i); y[i:i + m] = buf[:m]; buf = damp * (buf + np.roll(buf, 1))
    k = np.arange(n) * (p and (N + .5) * hz / SR); y = np.interp(np.clip(k, 0, n - 1), np.arange(n), y); return amp * low(y, 7000) * np.minimum(1, np.arange(n)[::-1] / (SR * .05))
def bell(hz, s=1.4, amp=1): t = T(s); return amp * sum(a * np.sin(2 * np.pi * hz * r * t) * np.exp(-t / d) for r, a, d in ((1, 1, .5), (2.0, .5, .3), (2.99, .35, .18), (4.2, .2, .1), (5.4, .12, .06)))
def paper(s=.16, hz=2600, amp=1): n = int(SR * s); return amp * high(low(rng.normal(0, 1, n), 7500), hz) * env(n, .008, s / 4)
def knock(hz=190, s=.18, amp=1): t = T(s); n = len(t); return amp * (np.sin(2 * np.pi * hz * t * (1 + .25 * np.exp(-t / .01))) * np.exp(-t / .035) + .5 * np.sin(2 * np.pi * hz * 2.7 * t) * np.exp(-t / .014) + .25 * low(rng.normal(0, 1, n), 2400) * np.exp(-t / .006))
N = {k: 440 * 2 ** (v / 12) for k, v in dict(G2=-26, C3=-21, D3=-19, E3=-17, F3=-16, G3=-14, A3=-12, B3=-10, C4=-9, D4=-7, E4=-5, F4=-4, G4=-2, A4=0, B4=2, C5=3, D5=5, E5=7, F5=8, G5=10, A5=12, B5=14, C6=15, D6=17, E6=19).items()}
def tune(s, notes, bright=.55): return mix(s, *[(at, pluck(N[k], min(1.6, s - at), bright, a)) for at, k, a in notes])
clips = {
    "tap": mix(.09, (0, knock(420, .08, .7))),
    "pick": mix(.16, (0, paper(.09, 2800, .7)), (.03, knock(300, .1, .6))),
    "dial": mix(.10, (0, knock(900, .05, .5)), (.028, knock(760, .06, .6))),
    "deal": mix(.24, (0, paper(.17, 2200, .9)), (.10, knock(170, .12, .6))),
    "deal2": mix(.24, (0, paper(.19, 1900, .9)), (.11, knock(150, .12, .6))),
    "flip": mix(.26, (0, paper(.10, 3000, .7)), (.09, paper(.15, 2100, .9))),
    "hang": mix(.42, (0, paper(.12, 2000, .6)), (.12, knock(210, .2, 1)), (.21, knock(180, .18, .45)), (.13, bell(1900, .25, .06))),
    "seat": mix(.36, (0, pluck(N["E5"], .36, .4, .7))),
    "undo": mix(.26, (0, paper(.22, 1700, .8))),
    "mine": tune(.9, [(0, "G4", .6), (.10, "C5", .7), (.20, "E5", .7)]),
    "hush": mix(.62, (0, 1.1 * high(low(rng.normal(0, 1, int(SR * .5)), 6000), 1600) * np.sin(np.pi * T(.5) / .5) ** 1.5 * .5)),
    "roll": mix(1.0, *[(i * .062, knock(150 + (i % 2) * 14, .12, .20 + .045 * i)) for i in range(15)]),
    "open": mix(1.1, (0, paper(.2, 1900, .9)), (.02, knock(140, .2, 1)), (.04, pluck(N["C4"], 1, .5, .6)), (.04, pluck(N["G4"], 1, .5, .6)), (.04, pluck(N["C5"], 1, .5, .5))),
    "match": tune(1.3, [(0, "C5", .7), (.08, "E5", .7), (.16, "G5", .7), (.24, "C6", .8), (.36, "E6", .45)], .6),
    "match2": tune(1.3, [(0, "D5", .7), (.08, "F5", .7), (.16, "A5", .7), (.24, "D6", .8)], .6),
    "miss": tune(.9, [(0, "E4", .7), (.15, "C4", .7), (.15, "G3", .5)], .3),
    "ribbon": mix(.62, (0, bell(N["E6"], .6, .32)), (.05, bell(N["B5"] * 1.5, .55, .18)), (0, paper(.12, 2600, .35))),
    "bad": mix(.24, (0, knock(130, .1, .9)), (.09, knock(115, .12, .9))),
    "say": mix(.16, (0, pluck(N["A4"], .16, .3, .7))),
    "next": mix(.46, (0, bell(1560, .45, .28))),
    "end": tune(2.3, [(0, "C4", .6), (0, "E4", .5), (0, "G4", .5), (.30, "F4", .5), (.30, "A4", .5), (.60, "G4", .5), (.60, "B4", .5), (.60, "D5", .5), (.95, "C4", .7), (.95, "G4", .6), (.95, "C5", .7), (.95, "E5", .6)]),
    "win": tune(2.9, [(0, "G4", .6), (.13, "C5", .65), (.26, "E5", .65), (.39, "G5", .7), (.58, "E5", .55), (.71, "G5", .7), (.92, "C6", .8), (.92, "E5", .5), (.92, "C4", .6), (1.30, "B5", .5), (1.43, "C6", .55), (1.56, "D6", .6), (1.74, "C6", .8), (1.74, "G5", .55), (1.74, "E5", .5), (1.74, "C3", .7)]),
    "lose": tune(2.2, [(0, "E5", .6), (.22, "D5", .55), (.44, "C5", .55), (.66, "A4", .55), (.98, "G4", .6), (.98, "C4", .5), (.98, "E4", .5)], .35),
}
y, table, at = [], [], 0.0
for k, x in clips.items():
    x = high(x, 60); n = min(len(x), int(.012 * SR)); x[-n:] *= np.linspace(1, 0, n); peak = np.abs(x).max(); x = np.tanh(x / peak * 1.1) * .72; y += [x, np.zeros(int(.06 * SR))]; table.append(f"  {k}: [{at:.3f}, {len(x) / SR:.3f}],"); at += len(x) / SR + int(.06 * SR) / SR
y = np.concatenate(y); wet = np.zeros_like(y)
for d, g in ((.023, .10), (.037, .07), (.051, .05)): k = int(d * SR); wet[k:] += y[:-k] * g  # 小房间的一点回声
y = low(y + wet, 9500); tmp = pathlib.Path(tempfile.mkdtemp()) / "s.wav"
with wave.open(str(tmp), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y.clip(-1, 1) * 32000).astype("<i2").tobytes())
out = root / "apps/web/public/assets/pq/sound.mp3"; out.parent.mkdir(parents=True, exist_ok=True); subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-b:a", "80k", str(out)], check=True)
(root / "apps/web/src/pq").mkdir(exist_ok=True); (root / "apps/web/src/pq/clips.ts").write_text("/** scripts/petiquette-art/sound.py 生成：每条声音的起点和长度，单位秒。 */\nexport const clips = {\n" + "\n".join(table) + "\n} as const;\n", "utf8"); print(round(at, 1), "秒", out.stat().st_size // 1024, "KB")
