"""桌面后面那片天：远处的星、会转的星图、天亮时的日光。手写 SVG。用法：
python scripts/take-time-art/sky.py 输出目录 → npx tsx scripts/tt-stage/shot.mts 输出目录 → 再跑一次并加 pack 压成 webp"""
import math, pathlib, random, sys
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); A = pathlib.Path(__file__).parents[2] / "apps/web/public/assets/tt"
if "pack" in sys.argv:
    from PIL import Image
    for n, w, q in (("sky-far", 1600, 80), ("sky-chart", 2200, 82), ("sky-dawn", 1600, 84)):
        Image.open(out / f"{n}.png").convert("RGBA").resize((w, w), Image.LANCZOS).save(A / f"{n}.webp", quality=q, method=6); print(n, (A / f"{n}.webp").stat().st_size // 1024, "KB")
    sys.exit()
LINE, DIM, CREAM, OCHRE, BAND, NIGHT = "#5b76b5", "#3b5190", "#f5e7c3", "#e3a338", "#1c2c5c", "#111b3d"
R = random.Random(12)
at = lambda a, r: (r * math.sin(math.radians(a)), -r * math.cos(math.radians(a)))
pt = lambda a, r: "{:.1f} {:.1f}".format(*at(a, r))
L = lambda c, w, d, x="": f'<path fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" d="{d}" {x}/>'
ring = lambda c, w, r, x="": f'<circle r="{r}" fill="none" stroke="{c}" stroke-width="{w}" {x}/>'
C = lambda c, r, x=0, y=0: f'<circle fill="{c}" cx="{x:.1f}" cy="{y:.1f}" r="{r}"/>'
def star(x, y, r, c, q=.24): return f'<path fill="{c}" d="M' + "L".join(f"{x + (r if i % 2 == 0 else r * q) * math.sin(math.pi * i / 4):.1f} {y - (r if i % 2 == 0 else r * q) * math.cos(math.pi * i / 4):.1f}" for i in range(8)) + 'Z"/>'
def svg(name, body, half, cut=3):
    (out / f"{name}.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-half} {-half} {half * 2} {half * 2}" width="{half * 2}" height="{half * 2}"><defs><filter id="cut" filterUnits="userSpaceOnUse" x="{-half}" y="{-half}" width="{half * 2}" height="{half * 2}"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="{cut}" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#cut)">{body}</g></svg>')

# 远处的星：大小不一，不均匀，成一条斜斜的银河
s = ""
for _ in range(620):
    a, r = R.uniform(0, 360), 1080 * math.sqrt(R.random()); x, y = at(a, r)
    if R.random() > .28 + .72 * math.exp(-(((x * .8 + y * .6) / 240) ** 2)): continue
    k = R.random(); s += star(x, y, R.uniform(9, 17), R.choice((CREAM, CREAM, OCHRE, LINE))) if k > .8 else C(R.choice((CREAM, LINE, LINE, DIM)), round(R.uniform(1.6, 3.6), 1), x, y)
svg("sky-far", s, 1100, 2)

# 星图：一圈圈刻度、十二个月相、日和月对着、九个自己画的星座
def phase(a, r, k, R0=25):
    x, y = at(a, r); t = k / 12 * 2 * math.pi; q = math.cos(t); m = 1 if k < 6 else 0
    d = f"M0 {-R0}A{R0} {R0} 0 0 {m} 0 {R0}A{abs(q) * R0:.1f} {R0} 0 0 {(1 - m) if q > 0 else m} 0 {-R0}Z"
    return f'<g transform="translate({x:.1f} {y:.1f}) rotate({a})">{C(BAND, R0)}{"" if k == 0 else f"""<path fill="{CREAM}" opacity=".8" d="{d}"/>"""}<circle r="{R0}" fill="none" stroke="{LINE}" stroke-width="3"/></g>'
s = ring(BAND, 74, 560) + ring(LINE, 3.5, 522) + ring(LINE, 3.5, 598) + "".join(phase(k * 30 + 15, 560, k) for k in range(12)) + "".join(L(LINE, 3, f"M{pt(k * 30, 528)}L{pt(k * 30, 592)}") for k in range(12))
s += ring(DIM, 3, 330) + ring(LINE, 4, 392, 'stroke-dasharray="3 14"') + ring(DIM, 3, 455) + "".join(L(DIM if i % 6 else LINE, 3, f"M{pt(i * 5, 455)}L{pt(i * 5, 470 if i % 6 else 484)}") for i in range(72))
s += ring(DIM, 3, 690, 'stroke-dasharray="3 15"') + ring(LINE, 3.5, 905) + ring(DIM, 3, 940) + "".join(L(DIM if i % 5 else LINE, 3, f"M{pt(i * 2, 905)}L{pt(i * 2, 922 if i % 5 else 940)}") for i in range(180)) + ring(DIM, 3, 1040, 'stroke-dasharray="3 15"')
s += '<g transform="translate(150 -90)">' + ring(DIM, 3, 640) + "</g>"   # 黄道：圆心偏开，和别的圈交错
SIGNS = [[(-70, 30), (-30, -10), (15, 5), (50, -35), (85, -20), (60, 40), (15, 5)], [(-80, -20), (-40, 10), (0, -15), (40, 15), (85, -10)], [(-60, 50), (-50, -20), (0, -60), (50, -20), (60, 50), (-60, 50)], [(-85, 35), (-45, 25), (-15, 0), (20, -10), (45, -45), (85, -35), (75, 5), (45, -45)], [(0, -65), (10, -10), (65, 5), (10, 15), (0, 65), (-10, 15), (-65, 5), (-10, -10), (0, -65)], [(-70, -40), (-20, -30), (10, 10), (-25, 50), (10, 10), (70, 25)]]
for i, a in enumerate((8, 52, 128, 172, 232, 292)):
    x, y = at(a, 790); g = SIGNS[i]; r = R.uniform(-30, 30)
    s += f'<g transform="translate({x:.1f} {y:.1f}) rotate({a + r:.0f}) scale(1.05)">' + L(LINE, 3, "M" + "L".join(f"{p} {q}" for p, q in g)) + "".join(star(p, q, 13 if k % 3 else 19, OCHRE if k % 4 == 1 else CREAM, .3) for k, (p, q) in enumerate(dict.fromkeys(g))) + "</g>"
x, y = at(90, 795); s += f'<g transform="translate({x:.1f} {y:.1f})">' + "".join(f'<path fill="{OCHRE}" d="M{pt(k * 22.5 - 6, 56)}L{pt(k * 22.5, 92 if k % 2 else 78)}L{pt(k * 22.5 + 6, 56)}Z"/>' for k in range(16)) + C(OCHRE, 46) + ring(NIGHT, 3, 36) + "</g>"
x, y = at(270, 795); s += f'<g transform="translate({x:.1f} {y:.1f})"><path fill="{CREAM}" d="M22 -56A60 60 0 1 0 50 34A48 48 0 1 1 22 -56Z"/>{star(26, -8, 17, OCHRE)}</g>'
s += "".join(star(*at(R.uniform(0, 360), R.choice((420, 640, 730, 860, 990))), R.uniform(8, 13), R.choice((CREAM, OCHRE))) for _ in range(34))
svg("sky-chart", s, 1100, 2.5)

# 天亮：从钟心铺开的日光
s = C(OCHRE, 1090)
for i in range(28):
    a = i * 360 / 28; w = 3.3
    s += f'<path fill="#eebb5c" d="M0 0L{pt(a - w, 1092)}L{pt(a + w, 1092)}Z"/>'
s += ring("#f5e7c3", 10, 1084) + ring("#c8862a", 4, 640, 'stroke-dasharray="4 18"') + ring("#c8862a", 4, 860, 'stroke-dasharray="4 18"')
svg("sky-dawn", s, 1100, 5)
