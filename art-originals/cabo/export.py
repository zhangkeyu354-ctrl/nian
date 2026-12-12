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
PAPER, INK = "#fff4dc", "#1f2b44"
SAMPLES = ("back", "face-0", "face-7", "face-12")
CARDS = ("back", *(f"face-{number}" for number in range(14)))
COVERS = {"cb-card": (720, 540), "cb-wide": (1120, 630)}

def path(d, color, extra=""):
    return f'<path d="{d}" fill="{color}" {extra}/>'

def circle(x, y, r, color, extra=""):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {extra}/>'


def lettering(font, words, cx, cy, width, height, color, tracking=0, outline=None):
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    drawings = []
    advance = 0
    for char in words:
        glyph = glyphs[cmap[ord(char)]]
        glyph_path, bounds = SVGPathPen(glyphs), BoundsPen(glyphs)
        glyph.draw(glyph_path)
        glyph.draw(bounds)
        if bounds.bounds:
            drawings.append((advance, glyph_path.getCommands(), bounds.bounds))
        advance += glyph.width + tracking
    left = min(x + b[0] for x, _, b in drawings)
    right = max(x + b[2] for x, _, b in drawings)
    bottom = min(b[1] for _, _, b in drawings)
    top = max(b[3] for _, _, b in drawings)
    scale = min(width / (right - left), height / (top - bottom))
    outline_paths = ""
    if outline:
        outline_paths = "".join(
            path(d, "none", f'transform="translate({x} 0)" stroke="{outline}" stroke-width="134" stroke-linejoin="round"')
            for x, d, _ in drawings
        )
    shapes = outline_paths + "".join(path(d, color, f'transform="translate({x} 0)"') for x, d, _ in drawings)
    return (f'<g transform="translate({cx} {cy}) scale({scale:.7f} {-scale:.7f}) '
            f'translate({-(left + right)/2} {-(bottom + top)/2})">{shapes}</g>')

def badge(index):
    group = (index - 7) // 2
    color = ("#157365", "#55418b", "#af4f55")[group]
    if group == 0:
        mark = path("M-12 0Q0-14 12 0Q0 14-12 0Z", PAPER) + circle(0, 0, 3.7, color)
    elif group == 1:
        mark = (circle(-2.5, -2.5, 6, "none", f'stroke="{PAPER}" stroke-width="2.8"')
                + path("M1.5 4 4 1.5 10.5 8 8 10.5Z", PAPER))
    else:
        mark = path("M-11-6H5V-10L12-4 5 2V-3H-11Z M11 6H-5V10L-12 4-5-2V3H11Z", PAPER)
    return circle(423, 55, 25, color) + f'<g transform="translate(423 55) scale(1.27)">{mark}</g>'

def overlay(index, font):
    # Composite fixed-size type and symbols independently of the painted art.
    corner = lettering(font, str(index), 60, 55, 69, 42, PAPER, outline=INK)
    if 7 <= index <= 12:
        corner += badge(index)
    main = lettering(font, str(index), 240, 205, 345, 202, PAPER, tracking=40)
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="720" '
            'viewBox="0 0 480 720">\n'
            f'{corner}\n<g transform="rotate(180 240 360)">{corner}</g>\n{main}\n</svg>\n')

def export_image(name, size, font, regenerate_type):
    data = SOURCE / "raster" / f"{name}.png"
    with Image.open(data) as original:
        rgb = original.convert("RGB")
        expected_ratio = size[0] / size[1]
        if abs(rgb.width / rgb.height - expected_ratio) > .07:
            raise ValueError(f"{name}: source ratio {rgb.width}x{rgb.height} needs an art review")
        card = ImageOps.fit(rgb, size, Image.Resampling.LANCZOS)
    if name.startswith("face-"):
        index = int(name[5:])
        vectors = SOURCE / "svg" / f"{name}.svg"
        if regenerate_type:
            vectors.write_text(overlay(index, font), encoding="utf-8")
        marks = svg_to_bytes(svg_string=vectors.read_text(encoding="utf-8"))
        with Image.open(BytesIO(marks)) as rendering:
            card = Image.alpha_composite(card.convert("RGBA"), rendering.convert("RGBA")).convert("RGB")
    destination = ASSETS / ("hall" if name in COVERS else "cb") / f"{name}.webp"
    card.save(destination, quality=85, method=6)
    with Image.open(destination) as decoded:
        decoded.load()
        if decoded.format != "WEBP" or decoded.size != size:
            raise ValueError(f"{destination}: wrong format or dimensions")
    byte_count = destination.stat().st_size
    if name in CARDS and byte_count > 80_000:
        raise ValueError(f"{destination}: {byte_count} bytes exceeds 80 KB")
    print(f"{name:8} {size[0]}x{size[1]} {byte_count:6} bytes")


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
    parser.add_argument("--redraw-type", action="store_true", help="Regenerate the SVG typography")
    parser.add_argument("--numbers", default="C:/Windows/Fonts/arialbd.ttf")
    args = parser.parse_args()
    numbers = TTFont(args.numbers) if args.redraw_type else None
    try:
        for name in CARDS:
            export_image(name, (480, 720), numbers, args.redraw_type)
        for name, dimensions in COVERS.items():
            export_image(name, dimensions, numbers, args.redraw_type)
        preview(SAMPLES, "preview-1.png")
        preview(CARDS, "preview-all.png")
    finally:
        if numbers is not None:
            numbers.close()

if __name__ == "__main__":
    main()
