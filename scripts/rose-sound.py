"""白蔷薇的配乐和音效。用法：python scripts/rose-sound.py <ffmpeg 路径>
配乐是这里自己写谱、自己合成的 d 小调圆舞曲（羽管键琴、八音盒、弦乐、低音拨弦）；
音效由站内已有的 CC0 采样（assets/cc0/sfx，Kenney）加上合成的钟、弦、低鼓混成。"""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

FF, SR = sys.argv[1], 44100
OUT, LIB = "apps/web/public/assets/rose/", "apps/web/public/assets/cc0/sfx/"
rng = np.random.default_rng(1227)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR


def filt(x, f, kind="low", order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x, axis=0)


def fade(x, a=0.004, r=0.02):
    n, k = int(a * SR), int(r * SR)
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)
    x[-k:] *= np.linspace(1, 0, k)
    return x


def pluck(m, d, bright=0.55):
    """拨弦（Karplus-Strong）"""
    p = SR / hz(m)
    n = int(p - 0.5)
    exc = filt(rng.uniform(-1, 1, n), 1200 + 9000 * bright, order=1)
    exc -= exc.mean()
    x = np.zeros(int(d * SR))
    x[:n] = exc
    # 分数延时用一阶全通补准音高
    g = 0.5 ** (1 / (hz(m) * (0.95 * 2 ** ((62 - m) / 24))))
    frac = p - 0.5 - n
    a = np.zeros(n + 2)
    a[0] = 1
    a[n] -= g * 0.5 * (1 - frac)
    a[n + 1] -= g * 0.5
    y = lfilter([1], np.append(a, [0]) if frac == 0 else _den(n, g, frac), x)
    return fade(y / (np.abs(y).max() + 1e-9), 0.001, 0.08)


def _den(n, g, f):
    """y[t] = x[t] + g*(两点平均 * 线性插值)(y)"""
    k = np.convolve([0.5, 0.5], [1 - f, f]) * g
    a = np.zeros(n + 3)
    a[0] = 1
    a[n : n + 3] -= k
    return a


def box(m, d=2.2):
    """八音盒"""
    t, f = T(d), hz(m)
    y = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((1, 1, 2.2), (2.0, 0.16, 4), (3.93, 0.28, 8), (9.2, 0.06, 26)) if f * r < 16000)
    return fade(y, 0.002, 0.15)


def strings(m, d):
    t, f, y = T(d + 0.5), hz(m), 0
    for det in (-0.07, 0.0, 0.08):
        ph = 2 * np.pi * np.cumsum(f * 2 ** (det / 12) * (1 + 0.0035 * np.sin(2 * np.pi * 5.1 * t + det * 40))) / SR
        y = y + sum(np.sin(k * ph + det * 9) / k**1.35 for k in range(1, 9))
    env = np.minimum(1, t / 0.35) * np.minimum(1, np.maximum(0, (d + 0.5 - t) / 0.5))
    return filt(y, 1500, order=1) * env / 4


def bell(m, d=4, k=1.0):
    t, f = T(d), hz(m)
    y = sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * q * k) for r, a, q in ((0.5, 0.5, 0.8), (1, 1, 1.1), (1.19, 0.6, 1.6), (1.5, 0.4, 1.9), (2, 0.55, 2.2), (2.74, 0.3, 3.4), (4.07, 0.2, 5)))
    return fade(y, 0.002, 0.3) / 2.6


def boom(f0=95, f1=38, d=1.4):
    t = T(d)
    return fade(np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 16)) / SR) * np.exp(-t * 3.4), 0.002, 0.2)


def sample(name, gain=1.0, rate=1.0):
    raw = subprocess.run([FF, "-v", "error", "-i", LIB + name + ".mp3", "-ac", "1", "-ar", str(int(SR / rate)), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(float)
    on = np.where(np.abs(x) > np.abs(x).max() * 0.02)[0]
    x = x[max(0, on[0] - 60) :]
    return fade(x / np.abs(x).max() * gain, 0.001, 0.02)


def put(buf, x, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    n = min(len(x), len(buf) - i)
    if n > 0:
        buf[i : i + n, 0] += x[:n] * gain * np.cos((pan + 1) * np.pi / 4)
        buf[i : i + n, 1] += x[:n] * gain * np.sin((pan + 1) * np.pi / 4)


def hall(d=2.4, tone=3800):
    t = T(d)
    ir = np.stack([rng.normal(size=len(t)) * np.exp(-t * 6.9 / d) for _ in range(2)], 1)
    ir = filt(filt(ir, tone), 180, "high")
    ir[: int(0.012 * SR)] = 0
    return ir / np.sqrt((ir**2).sum(0))


IR = hall()


def wet(x, amount):
    r = np.stack([fftconvolve(x[:, c], IR[:, c]) for c in (0, 1)], 1)[: len(x)]
    return x + r * amount


def encode(x, name, kbps):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "a.f32")
        x.astype("<f4").tofile(p)
        subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", p, "-b:a", f"{kbps}k", OUT + name], check=True)
    print(name, round(len(x) / SR, 2), "s", os.path.getsize(OUT + name) // 1024, "KB")


# ── 配乐：32 小节，三拍子，循环处无缝 ──
BPM, BARS = 112, 32
beat = 60 / BPM
bar = beat * 3
loop = bar * BARS
# 每小节：低音、伴奏两音以上
D, G, A, B, F, C, E7 = (38, (57, 62, 65)), (43, (58, 62, 67)), (45, (57, 61, 64)), (46, (58, 62, 65)), (41, (57, 60, 65)), (48, (55, 60, 64)), (40, (55, 58, 62))
prog = [D, D, G, D, B, G, A, A, D, D, G, C, F, B, A, D, F, C, G, D, B, F, E7, A, D, D, G, D, B, G, A, D]
# 旋律（八音盒/羽管键琴轮流）：每小节 [(拍, 音, 长)]
tune = {
    0: [(0, 74, 2), (2, 77, 1)], 1: [(0, 81, 2), (2, 77, 1)], 2: [(0, 79, 1), (1, 77, 1), (2, 74, 1)], 3: [(0, 77, 3)],
    4: [(0, 82, 2), (2, 81, 1)], 5: [(0, 79, 1), (1, 82, 1), (2, 79, 1)], 6: [(0, 76, 2), (2, 73, 1)], 7: [(0, 76, 3)],
    8: [(0, 74, 2), (2, 77, 1)], 9: [(0, 81, 2), (2, 86, 1)], 10: [(0, 82, 1), (1, 81, 1), (2, 79, 1)], 11: [(0, 79, 2), (2, 76, 1)],
    12: [(0, 77, 2), (2, 81, 1)], 13: [(0, 79, 1), (1, 77, 1), (2, 74, 1)], 14: [(0, 76, 1), (1, 73, 1), (2, 76, 1)], 15: [(0, 74, 3)],
    16: [(0, 81, 1.5), (1.5, 82, 0.5), (2, 81, 1)], 17: [(0, 79, 3)], 18: [(0, 82, 1.5), (1.5, 81, 0.5), (2, 79, 1)], 19: [(0, 77, 3)],
    20: [(0, 74, 1), (1, 77, 1), (2, 82, 1)], 21: [(0, 81, 2), (2, 77, 1)], 22: [(0, 79, 1), (1, 76, 1), (2, 74, 1)], 23: [(0, 73, 3)],
    24: [(0, 86, 2), (2, 81, 1)], 25: [(0, 77, 2), (2, 81, 1)], 26: [(0, 82, 1), (1, 79, 1), (2, 74, 1)], 27: [(0, 77, 3)],
    28: [(0, 74, 1), (1, 77, 1), (2, 79, 1)], 29: [(0, 82, 2), (2, 79, 1)], 30: [(0, 76, 1), (1, 73, 1), (2, 69, 1)], 31: [(0, 74, 3)],
}
tail = 4.0
m = np.zeros((int((loop + tail) * SR), 2))
for i, (low, chord) in enumerate(prog):
    at = i * bar
    put(m, pluck(low, 2.0, 0.12), at, 0.42, -0.1)
    for b in (1, 2):
        for j, note in enumerate(chord):
            put(m, pluck(note, 0.9, 0.5), at + b * beat + j * 0.014 + rng.uniform(0, 0.006), 0.13, -0.35 + 0.25 * j)
    if i % 2 == 0 or prog[i] is not prog[i - 1]:
        d = bar * (2 if i + 1 < BARS and prog[i + 1] is prog[i] else 1)
        put(m, strings(low + 12, d), at, 0.11, 0.3)
        put(m, strings(chord[1], d), at, 0.06, -0.4)
    harp = 16 <= i < 24
    for b, note, d in tune[i]:
        s = at + b * beat + rng.uniform(0, 0.008)
        if harp:
            put(m, pluck(note, 1.6, 0.75), s, 0.27, 0.2)
            put(m, strings(note - 12, d * beat), s, 0.06, 0.1)
        else:
            put(m, box(note), s, 0.17, 0.25)
        if i >= 24:
            put(m, pluck(note - 12, 1.4, 0.5), s, 0.13, -0.2)
m = wet(m, 0.34)
n = int(loop * SR)
m[: len(m) - n] += m[n:]  # 尾音接回开头
m = filt(m[:n], 45, "high")
m *= 10 ** (-20 / 20) / np.sqrt((m**2).mean())
m = np.tanh(m * 1.15) / 1.15
PAD = int(0.25 * SR)
encode(np.concatenate([m[-PAD:], m, m[:PAD]]), "waltz.mp3", 80)

# ── 音效 ──
def fx(d, *parts, room=0.25):
    b = np.zeros((int(d * SR), 2))
    for x, at, g, *p in parts:
        put(b, x, at, g, p[0] if p else 0)
    b = wet(b, room)
    k = int(0.12 * SR)
    b[-k:] *= np.linspace(1, 0, k)[:, None]
    return b


arp = lambda notes, step, g=0.4: [(box(x), i * step, g, -0.3 + 0.6 * i / max(1, len(notes) - 1)) for i, x in enumerate(notes)]
chord = lambda notes, d, g=0.3, at=0: [(strings(x, d), at, g, -0.4 + 0.8 * i / max(1, len(notes) - 1)) for i, x in enumerate(notes)]
effects = {
    # 名字: (声音, 响度峰值)
    "tap": (fx(0.3, (sample("casino_cardPlace1", rate=1.25), 0, 1), room=0.05), 0.3),
    "coin": (fx(1.1, (sample("handleCoins"), 0, 0.7), (box(88, 1), 0.04, 0.25), (box(93, 1), 0.1, 0.2)), 0.5),
    "card": (fx(0.7, (sample("casino_cardSlide1"), 0, 0.7), (sample("casino_cardPlace1", rate=0.9), 0.16, 1), room=0.12), 0.55),
    "pass": (fx(0.7, (sample("cloth3"), 0, 1), room=0.15), 0.35),
    "seal": (fx(1.2, (sample("metalLatch"), 0, 0.7), (box(62, 1), 0.05, 0.4), (box(69, 1), 0.16, 0.3)), 0.45),
    "turn": (fx(1.3, *arp([81, 86], 0.13)), 0.4),
    "deal": (fx(1.6, (sample("casino_cardShuffle")[: int(1.4 * SR)], 0, 1), room=0.12), 0.55),
    "flip": (fx(0.45, (sample("bookFlip2"), 0, 0.8), (sample("casino_cardPlace1"), 0.07, 0.8), room=0.12), 0.5),
    "flipBlade": (fx(0.9, (sample("drawKnife3"), 0, 1), (sample("casino_cardPlace1"), 0.02, 0.5), (boom(80, 45, 0.6), 0.03, 0.5), room=0.3), 0.6),
    "flipRose": (fx(1.4, (sample("casino_cardPlace1"), 0, 0.5), *arp([86, 90, 93], 0.06, 0.35)), 0.5),
    "night": (fx(4.5, (sample("creak2", rate=0.8), 0, 0.35, -0.5), (bell(50, 4), 0.35, 0.8), (bell(50, 3), 1.9, 0.45), *chord([38, 45, 53], 3, 0.18), room=0.5), 0.65),
    "slash": (fx(2.6, (sample("knifeSlice2", rate=0.9), 0.1, 0.9, -0.3), (sample("knifeSlice"), 0.16, 0.5, 0.4), (boom(130, 36, 1.8), 0.24, 1.0), (bell(37, 2.2), 0.26, 0.35), *chord([50, 51, 56], 1.4, 0.16, 0.26), room=0.45), 0.85),
    "bloom": (fx(2.6, *arp([74, 78, 81, 86, 90], 0.085, 0.3), *chord([62, 66, 69], 1.5, 0.2)), 0.6),
    "offer": (fx(2.6, (bell(62, 2.4), 0, 0.5), (bell(69, 2.2), 0.18, 0.35), *chord([50, 57, 62, 66], 1.6, 0.18), room=0.45), 0.65),
    "white": (fx(5.5, *arp([74, 78, 81, 86, 90, 93], 0.12, 0.26), (bell(62, 4), 0, 0.4), (bell(69, 4), 0.75, 0.35), (bell(74, 4), 1.5, 0.4), *chord([50, 57, 62, 66], 1.5, 0.15), *chord([50, 62, 66, 69, 74], 2.6, 0.16, 1.5), room=0.5), 0.75),
    "blood": (fx(5.5, (sample("drawKnife3", rate=0.8), 0, 0.7), (boom(120, 34, 2), 0.32, 0.9), (bell(38, 4.5), 0.32, 0.7), (bell(45, 3.6), 1.4, 0.4), (boom(90, 34, 1.6), 1.4, 0.5), *chord([38, 45, 50, 53], 3.8, 0.2, 0.32), room=0.5), 0.8),
}
GAP = 0.3
at, parts, marks = 0.3, [np.zeros((int(0.3 * SR), 2))], {}
for k, (x, peak) in effects.items():
    x = x / np.abs(x).max() * peak
    marks[k] = [round(at, 3), round(len(x) / SR, 3)]
    parts += [x, np.zeros((int(GAP * SR), 2))]
    at = sum(map(len, parts)) / SR
encode(np.concatenate(parts), "sound.mp3", 96)
with open("apps/web/src/rose/marks.ts", "w", encoding="utf-8", newline="\n") as f:
    data = {"loop": [PAD / SR, round(PAD / SR + n / SR, 5)], "fx": marks}
    f.write("// 由 scripts/rose-sound.py 生成：循环起止、每个音效的 [开始, 时长]（秒）\nexport default " + json.dumps(data, indent=2) + ";\n")
