from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageOps
from resvg_py import svg_to_bytes

SOURCE = Path(__file__).resolve().parent
ASSETS = SOURCE.parents[1] / "apps/web/public/assets"
PAPER, INK, RED, GOLD, TEAL = "#efe6d2", "#1f2b44", "#c8452d", "#d9a441", "#2f6f6a"
SKY, FOAM, LILAC = "#315b91", "#8db9b1", "#827bab"
SAMPLES = ("back", "face-0", "face-7", "face-12")
CARDS = ("back", *(f"face-{n}" for n in range(14)))
COVERS = {"cb-card": (720, 540), "cb-wide": (1120, 630)}

def path(d, color, extra=""):
    return f'<path d="{d}" fill="{color}" {extra}/>'

def rect(x, y, w, h, color, radius=0, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{color}" {extra}/>'

def circle(x, y, r, color, extra=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {extra}/>'

def rotate(content):
    return f'<g transform="rotate(180 240 360)">{content}</g>'

def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">\n{body}\n</svg>\n'

def lettering(font, words, cx, cy, width, height, color, tracking=0):
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    drawings = []
    advance = 0
    for char in words:
        glyph = glyphs[cmap[ord(char)]]
        outline, bounds = SVGPathPen(glyphs), BoundsPen(glyphs)
        glyph.draw(outline)
        glyph.draw(bounds)
        if bounds.bounds:
            drawings.append((advance, outline.getCommands(), bounds.bounds))
        advance += glyph.width + tracking
    left = min(x + b[0] for x, _, b in drawings)
    right = max(x + b[2] for x, _, b in drawings)
    bottom = min(b[1] for _, _, b in drawings)
    top = max(b[3] for _, _, b in drawings)
    scale = min(width / (right - left), height / (top - bottom))
    shapes = "".join(path(d, color, f'transform="translate({x} 0)"') for x, d, _ in drawings)
    return (f'<g transform="translate({cx} {cy}) scale({scale:.7f} {-scale:.7f}) '
            f'translate({-(left + right)/2} {-(bottom + top)/2})">{shapes}</g>')

def lighthouse(x, y, size):
    # Local coordinates start at the lantern roof and end at the cliff edge.
    return f'<g transform="translate({x} {y}) scale({size})">' + "".join((
        path("M-14 112 -9 26H9L15 112Z", PAPER),
        path("M-10 48H10L12 66H-12Z M-13 83H13L14 99H-14Z", RED),
        rect(-12, 10, 24, 17, INK),
        rect(-5, 13, 10, 10, GOLD),
        path("M-17 11 0 0 17 11Z M-15 27H15V31H-15Z", RED),
    )) + "</g>"

def waves(color):
    return path("M0 56Q21 46 45 52T94 50 M125 71Q148 61 173 66 M243 42Q265 34 292 37 "
                "M307 86Q326 76 352 78 M73 98Q96 90 122 92", "none",
                f'stroke="{color}" stroke-width="2.5" stroke-linecap="round"')

def crab(x, y, size, color):
    legs = path("M-37 4-60 18-62 27-52 26-45 19-30 15 M-26 13-43 31-43 39-34 38-24 24 "
                "M37 4 60 18 62 27 52 26 45 19 30 15 M26 13 43 31 43 39 34 38 24 24 "
                "M-33 3-58-9-66-24-64-37-55-25-47-30-47-16-27-4 "
                "M33 3 52-9 58-20 55-33 45-22 37-27 41-11 27-4Z", color)
    shell = path("M-37 4Q-39-20 0-24Q39-24 39 4Q27 22 0 22Q-27 22-37 4Z", color)
    eyes = (rect(-16, -36, 5, 19, color) + rect(12, -36, 5, 19, color)
            + circle(-13, -35, 6, PAPER) + circle(15, -35, 6, PAPER)
            + circle(-11, -35, 2.5, INK) + circle(17, -35, 2.5, INK))
    return f'<g transform="translate({x} {y}) scale({size})">{legs}{shell}{eyes}</g>'

def puffin(x, y, size):
    body = path("M-24 35Q-47 7-29-27Q-13-53 13-40Q33-32 28-5Q38 21 18 41L-30 44Z", INK)
    head = path("M-12-10Q-10-37 13-35Q33-30 24-7Q8 11-12-10Z "
                "M-12 3Q6 4 18 27L14 39-6 39Q-19 24-12 3Z", PAPER)
    bill = path("M24-24Q47-20 51-7L23-6Z M-6 37 12 45-14 45Z M12 36 31 44 7 44Z", RED)
    return (f'<g transform="translate({x} {y}) scale({size})">{body}{head}{bill}'
            + circle(15, -24, 3, INK) + '</g>')

def sail(x, y, size):
    drawing = (path("M0-55V0H-33Z", PAPER) + path("M5-45 26-4H5Z", GOLD)
               + path("M-39 5H32L23 16H-27Z", INK))
    return f'<g transform="translate({x} {y}) scale({size})">{drawing}</g>'

def shoreline(n, accent):
    if n == 0:
        sky, orb, scenery = GOLD, circle(108, 44, 33, RED), lighthouse(296, 106, .7)
    elif n == 13:
        sky = INK
        orb = path("M109 8A40 40 0 1 0 145 70A39 39 0 0 1 109 8Z", GOLD)
        scenery = lighthouse(296, 104, .72) + sail(79, 261, .6)
    else:
        sky = (FOAM, LILAC, GOLD, SKY, FOAM, LILAC, TEAL, TEAL, SKY, SKY, RED, RED)[n-1]
        orb = circle(109, 63, 35, PAPER if n % 2 else GOLD)
        if n in (1, 7, 8):
            scenery = puffin(291, 170, 1.65) + sail(130, 181, .46)
        elif n in (2, 5, 11, 12):
            scenery = crab(290, 193, 1.15, RED if sky != RED else GOLD)
        elif n in (4, 9, 10):
            scenery = sail(229, 225, 1.66) + lighthouse(345, 135, .45)
        else:
            scenery = lighthouse(291, 116, .73) + sail(88, 239, .58)
    scene = (
        rect(0, 0, 392, 270, sky) + orb
        + path("M0 143Q77 106 167 144T392 139V270H0Z", FOAM if sky != FOAM else SKY)
        + path("M0 202Q73 167 173 193T392 181V270H0Z", TEAL)
        + path("M392 151 351 151 323 171 292 166 244 202 199 211 156 244 151 270H392Z", INK)
        + path("M392 151 351 151 323 171 292 166 244 202 199 211 156 244 231 228 "
               "267 227 308 205 335 208 392 181Z", accent)
        + '<g transform="translate(0 158)">' + waves(PAPER) + '</g>' + scenery
    )
    mirror = ' transform="translate(392 0) scale(-1 1)"' if n in (2, 3, 5, 8, 10, 12) else ""
    return (f'<defs><clipPath id="coast"><rect width="392" height="246" rx="10"/></clipPath></defs>'
            f'<g transform="translate(44 340)"><g clip-path="url(#coast)">'
            f'<g{mirror}>{scene}</g></g></g>')
def emblem(kind, color):
    background = circle(400, 82, 27, color)
    if kind == "peek":
        mark = path("M-18 0Q0-21 18 0Q0 21-18 0Z", PAPER) + circle(0, 0, 6, color)
    elif kind == "spy":
        mark = (circle(-4, -4, 9, "none", f'stroke="{PAPER}" stroke-width="4"')
                + path("M2 5 5 2 15 13 12 16Z", PAPER))
    else:
        mark = path("M-17-9H8V-15L18-7 8 1V-5H-17Z M17 9H-8V15L-18 7-8-1V5H17Z", PAPER)
    return background + f'<g transform="translate(400 82)">{mark}</g>'

def face(n, number_font):
    color = GOLD if n == 0 else INK
    kind = None
    if 7 <= n <= 12:
        kind, color = (("peek", TEAL), ("spy", INK), ("swap", RED))[(n - 7) // 2]
    if n == 13:
        color = RED
    frame = rect(22, 22, 436, 676, "none", 17, f'stroke="{color}" stroke-width="2"')
    special = n in (0, 13)
    if special or kind:
        frame += rect(29, 29, 422, 662, "none", 12, f'stroke="{color}" stroke-width="1"')
    corner = lettering(number_font, str(n), 87, 83, 78, 45, INK)
    if kind:
        corner += emblem(kind, color)
    elif special:
        corner += path("M399 59 404 76 422 82 404 88 399 105 393 88 376 82 393 76Z", color)
    tick = path("M171 125H220 M260 125H309", "none",
                f'stroke="{color}" stroke-width="2"')
    tick += path("M240 119 246 125 240 131 234 125Z", color)
    main = lettering(number_font, str(n), 240, 237, 350, 176, INK, 12)
    return svg(480, 720, rect(0, 0, 480, 720, PAPER) + frame + corner + rotate(corner)
               + tick + main + shoreline(n, color if color != INK else (RED if n % 2 else GOLD)))

def card_back():
    repeat = []
    for row, y in enumerate(range(30, 371, 44)):
        for x in range(-48 + 36 * (row % 2), 510, 72):
            repeat.append(path(f"M{x} {y}q36-44 72 0m-62 0q26-31 52 0m-42 0q16-18 32 0",
                               "none", f'stroke="{PAPER}" stroke-width="2" opacity=".65"'))
    half = '<g clip-path="url(#waves)">' + "".join(repeat) + "</g>"
    seal = (
        path("M240 233Q267 275 334 302Q322 360 334 418Q267 445 240 487"
             "Q213 445 146 418Q158 360 146 302Q213 275 240 233Z", PAPER)
        + path("M240 253Q267 288 317 313Q308 360 317 407Q267 432 240 467"
               "Q213 432 163 407Q172 360 163 313Q213 288 240 253Z", RED)
        + circle(240, 360, 47, PAPER) + circle(240, 360, 37, RED)
        + path("M240 294 249 349 286 360 249 370 240 426 231 370 194 360 231 349Z", PAPER)
        + circle(240, 360, 5, RED)
    )
    clip = '<defs><clipPath id="waves"><path d="M39 39H441V360H39Z"/></clipPath></defs>'
    return svg(480, 720, clip + rect(0, 0, 480, 720, PAPER) + rect(16, 16, 448, 688, INK, 20)
               + rect(27, 27, 426, 666, SKY, 13, f'stroke="{PAPER}" stroke-width="2"')
               + half + rotate(half)
               + rect(39, 39, 402, 642, "none", 6, f'stroke="{PAPER}" stroke-width="1.5"') + seal)

def cover(w, h, title_font, number_font):
    view_w = w * 540 / h
    wide = w / h > 1.5
    focus = view_w * (.71 if wide else .68)
    text_x = view_w * (.31 if wide else .33)
    plateau = view_w - focus
    art = (
        rect(0, 0, view_w, 540, SKY)
        + circle(focus + 36, 140, 79, GOLD)
        + path(f"M0 314Q{view_w*.22} 275 {view_w*.45} 311T{view_w} 299V540H0Z", TEAL)
        + path(f"M0 427Q{view_w*.23} 394 {view_w*.46} 432T{view_w} 412V540H0Z", INK)
        + f'<g transform="translate({focus} 299)">'
        + path(f"M-199 215-151 174-115 174-91 145-48 139-8 106 56 106 108 76H{plateau}V241H-231Z", INK)
        + path(f"M-199 215-151 174-115 174-91 145-48 139-8 106 56 106 108 76H{plateau}V126"
               "L128 123 76 151 22 151-31 177-97 187-143 204Z", RED)
        + path("M-91 191-70 182-27 179-50 191Z M27 168 65 157 100 158 64 170Z", GOLD)
        + puffin(41, 48, 1.37)
        + crab(-49, 145, .63, GOLD)
        + lighthouse(135, -9, .84)
        + "</g>"
        + sail(view_w*.23, 392, 1.22)
        + '<g transform="translate(24 318) scale(1.04 1.35)">' + waves(FOAM) + '</g>'
        + path("M34 479Q74 463 115 476 M159 504Q198 492 242 502 M266 462Q293 456 322 462",
               "none", f'stroke="{FOAM}" stroke-width="3" stroke-linecap="round"')
        + path(f"M{focus-27} 53l3 11 11 3-11 3-3 11-3-11-11-3 11-3Z", PAPER)
        + circle(focus + 134, 98, 3.5, PAPER) + circle(focus + 139, 175, 3, PAPER)
        + lettering(title_font, "卡波", text_x, 163, 290 if wide else 249, 138, PAPER, 110)
        + lettering(number_font, "CABO", text_x, 253, 146, 25, GOLD, 180)
        + rect(16, 16, view_w - 32, 508, "none", 5, f'stroke="{PAPER}" stroke-width="2"')
    )
    return svg(w, h, f'<g transform="scale({h/540})">{art}</g>')
def rasterize(name, artwork, expected):
    (SOURCE / "svg" / f"{name}.svg").write_text(artwork, encoding="utf-8")
    folder = ASSETS / ("hall" if name in COVERS else "cb")
    target = folder / f"{name}.webp"
    with Image.open(BytesIO(svg_to_bytes(svg_string=artwork))) as rendered:
        rendered.convert("RGB").save(target, quality=85, method=6)
    with Image.open(target) as encoded:
        encoded.load()
        assert encoded.format == "WEBP" and encoded.size == expected, target
    size = target.stat().st_size
    if name in CARDS:
        assert size <= 80_000, target
    print(f"{name:8} {expected[0]}x{expected[1]} {size:6} bytes")

def preview(names, filename):
    sample = len(names) == 4
    width =  788 if sample else 1000
    height = 390 if sample else 1068
    sheet = Image.new("RGB", (width, height), "#e1d5bc")
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(names):
        x = 27 + (i % (4 if sample else 5)) * (186 if sample else 194)
        y = 25 + (i // 5) * 204
        with Image.open(ASSETS / "cb" / f"{name}.webp") as card:
            thumb = card.resize((150, 225) if sample else (114, 171), Image.Resampling.LANCZOS)
            sheet.paste(thumb, (x, y))
        if sample:
            draw.text((x, 259), name, fill=INK)
        else:
            draw.text((x, y + 177), name, fill=INK)
    for i, name in enumerate(names):
        x = 27 + i * (186 if sample else 65)
        y = 300 if sample else 630
        with Image.open(ASSETS / "cb" / f"{name}.webp") as card:
            sheet.paste(card.resize((50, 75), Image.Resampling.LANCZOS), (x, y))
    if not sample:
        for name, x, size in (("cb-card", 27, (344, 258)), ("cb-wide", 397, (576, 324))):
            with Image.open(ASSETS / "hall" / f"{name}.webp") as image:
                sheet.paste(ImageOps.contain(image, size, Image.Resampling.LANCZOS), (x, 719))
            draw.text((x, 707), name, fill=INK)
    sheet.save(SOURCE / filename, optimize=True)

def main():
    parser = ArgumentParser()
    parser.add_argument("--samples", action="store_true", help="Export the four style proofs")
    parser.add_argument("--numbers", default="C:/Windows/Fonts/georgiab.ttf")
    parser.add_argument("--title", default="C:/Windows/Fonts/simhei.ttf")
    args = parser.parse_args()
    (SOURCE / "svg").mkdir(exist_ok=True)
    (ASSETS / "cb").mkdir(exist_ok=True)
    with TTFont(args.numbers) as numbers:
        names = SAMPLES if args.samples else CARDS
        for name in names:
            art = card_back() if name == "back" else face(int(name[5:]), numbers)
            rasterize(name, art, (480, 720))
        if args.samples:
            preview(names, "preview-1.png")
        else:
            with TTFont(args.title) as title:
                for name, (w, h) in COVERS.items():
                    rasterize(name, cover(w, h, title, numbers), (w, h))
            preview(names, "preview-all.png")

if __name__ == "__main__":
    main()
