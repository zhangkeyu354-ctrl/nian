"""四张牌面底图（日、月，各一正一反），手写 SVG，点数由网页写上去。用法：python cards.py 输出目录，再用 shot.mts 出图。"""
import sys, math, random, pathlib
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); W, H = 300, 420
def rays(cx, cy, r0, r1, n, a0=0, a1=360, w=.42, wavy=True):
    s = ""
    for i in range(n):
        a = math.radians(a0 + (a1 - a0) * (i + .5) / n); d = math.radians((a1 - a0) / n * w / 2 * (1 if i % 2 == 0 else .62)); R = r1 if i % 2 == 0 else r0 + (r1 - r0) * .62; p = lambda r, t: f"{cx + r * math.cos(t):.1f} {cy + r * math.sin(t):.1f}"
        s += f"M{p(r0, a - d)}Q{p((r0 + R) / 2, a - d * 1.5)} {p(R, a)}Q{p((r0 + R) / 2, a + d * .7)} {p(r0, a + d)}Z" if wavy and i % 2 else f"M{p(r0, a - d)}L{p(R, a)}L{p(r0, a + d)}Z"
    return s
def star(x, y, r, k=4, q=.3): return "M" + "L".join(f"{x + (r if i % 2 == 0 else r * q) * math.sin(math.pi * i / k):.1f} {y - (r if i % 2 == 0 else r * q) * math.cos(math.pi * i / k):.1f}" for i in range(2 * k)) + "Z"
def cut(x, y, r, n, c, w=2.2, a=-28):
    """木刻刀痕：圆里一排由粗到细的弧线"""
    return f'<g transform="rotate({a} {x} {y})" stroke="{c}" stroke-width="{w}" stroke-linecap="round" fill="none">' + "".join(f'<path d="M{x + math.sqrt(max(0, r * r - (y - (t := y - r + 2 * r * (i + 1) / (n + 1))) ** 2)) * .2:.1f} {t:.1f}Q{x + r * .55:.1f} {t + 3:.1f} {x + math.sqrt(max(0, r * r - (y - t) ** 2)) * .88:.1f} {t:.1f}"/>' for i in range(n)) + "</g>"
def grain(c, n, seed, o=.5):
    q = random.Random(seed); return f'<g fill="{c}" opacity="{o}">' + "".join(f'<ellipse cx="{q.uniform(6, W - 6):.0f}" cy="{q.uniform(6, H - 6):.0f}" rx="{q.uniform(.5, 1.7):.1f}" ry="{q.uniform(.4, 1):.1f}" transform="rotate({q.randrange(180)} 0 0)"/>' for _ in range(n)) + "</g>"
def card(bg, edge, body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><defs><clipPath id="k"><rect width="{W}" height="{H}" rx="24"/></clipPath></defs><g clip-path="url(#k)"><rect width="{W}" height="{H}" fill="{bg}"/>{body}<rect x="2" y="2" width="{W - 4}" height="{H - 4}" rx="22" fill="none" stroke="{edge}" stroke-width="4"/></g></svg>'
frame = lambda c, w=3, i=16, r=12: f'<rect x="{i}" y="{i}" width="{W - 2 * i}" height="{H - 2 * i}" rx="{r}" fill="none" stroke="{c}" stroke-width="{w}"/>'
paper, ochre, red, navy, ink, pale = "#f3e6c6", "#dc9c36", "#bf4a2b", "#1d2f5c", "#14203f", "#efe0b9"
moon = lambda x, y, r, c, q=.78, d=.42: f'<path d="M{x + r * .28:.1f} {y - r * .96:.1f}A{r} {r} 0 1 0 {x + r * .96:.1f} {y + r * .28:.1f}A{r * q:.1f} {r * q:.1f} 0 1 1 {x + r * .28:.1f} {y - r * .96:.1f}Z" fill="{c}"/>'
F = {
  "sun": card(paper, "#cdb27a", grain("#d8c08d", 90, 1) + f'<clipPath id="i"><rect x="16" y="16" width="{W - 32}" height="{H - 32}" rx="12"/></clipPath><g clip-path="url(#i)"><path d="{rays(150, 440, 118, 214, 24, 180, 360)}" fill="{ochre}"/><circle cx="150" cy="440" r="104" fill="{red}"/>{cut(150, 440, 92, 12, "#d9683f", 3, -20)}</g>' + frame("#c98d3a", 2.5)),
  "moon": card(navy, "#0f1a38", grain("#31477f", 110, 2, .8) + f'<clipPath id="i"><rect x="16" y="16" width="{W - 32}" height="{H - 32}" rx="12"/></clipPath><g clip-path="url(#i)"><path d="M0 366Q80 330 150 352T300 340V420H0Z" fill="#2c4481"/><path d="M0 392Q90 356 170 378T300 372V420H0Z" fill="{ink}"/>{moon(228, 330, 46, pale)}<path d="{star(52, 318, 11)}{star(96, 292, 6)}{star(140, 326, 7)}{star(176, 296, 5)}" fill="{pale}"/></g>' + frame("#8c97bd", 2.5)),
  "sun-back": card(ochre, "#a96b1d", grain("#c4822a", 90, 3) + frame(paper, 5, 17) + frame(red, 2.5, 27, 7) + f'<path d="{rays(150, 210, 66, 122, 28)}" fill="{paper}"/><circle cx="150" cy="210" r="58" fill="{red}"/><circle cx="150" cy="210" r="48" fill="{paper}"/><circle cx="150" cy="210" r="42" fill="{red}"/>{cut(150, 210, 38, 8, ochre, 3)}' + "".join(f'<path d="{rays(x, y, 7, 22, 12)}" fill="{red}"/><circle cx="{x}" cy="{y}" r="6" fill="{red}"/>' for x in (56, 244) for y in (62, 358))),
  "moon-back": card(navy, "#0c1530", grain("#31477f", 90, 4, .8) + frame(pale, 5, 17) + frame("#7e8cbd", 2.5, 27, 7) + f'<circle cx="150" cy="210" r="112" fill="none" stroke="#7e8cbd" stroke-width="2.5" stroke-dasharray="3 9"/><circle cx="150" cy="210" r="96" fill="{ink}"/>{moon(146, 214, 72, pale)}<path d="{star(182, 186, 20)}{star(206, 236, 9)}{star(160, 232, 7)}" fill="{ochre}"/>' + f'<path d="{"".join(star(x, y, 17) for x in (56, 244) for y in (62, 358))}{"".join(star(x, y, 7) for x in (92, 208) for y in (70, 350))}" fill="{pale}"/>'),
}
for k, v in F.items(): (out / f"card-{k}.svg").write_text(v, "utf8")
