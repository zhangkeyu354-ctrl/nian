"""Typeset original tavern illustration. Requires Pillow; run from any directory."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
FONT = Path('C:/Windows/Fonts/NotoSerifSC-VF.ttf')
TITLE = '吹牛酒馆'


def make_cover(kind: str, width: int, height: int, scene_top: int, size: int, title_y: int) -> None:
    scale = 2
    master = Image.open(HERE / 'tavern-master.png').convert('RGB')
    scene_h = round(master.height * width / master.width)
    # Sample the original quiet wall rather than adding a synthetic gradient.
    wall = master.crop((200, 0, master.width - 200, 165))
    canvas = wall.resize((width * scale, height * scale), Image.Resampling.LANCZOS)
    scene = master.resize((width * scale, scene_h * scale), Image.Resampling.LANCZOS)
    canvas.paste(scene, (0, scene_top * scale))
    font = ImageFont.truetype(str(FONT), size * scale)
    font.set_variation_by_axes([850])
    draw = ImageDraw.Draw(canvas)
    spacing = 7 * scale
    widths = [draw.textlength(c, font=font) for c in TITLE]
    total = sum(widths) + spacing * 3
    x = (width * scale - total) / 2
    bounds = []
    for char, advance in zip(TITLE, widths):
        y = title_y * scale
        draw.text((x + 1 * scale, y + 4 * scale), char, font=font, anchor='lt', fill='#9c3929', stroke_width=2 * scale, stroke_fill='#2a211c')
        draw.text((x, y), char, font=font, anchor='lt', fill='#f3e6c9', stroke_width=1, stroke_fill='#f3e6c9')
        bounds.append(draw.textbbox((x, y), char, font=font, anchor='lt'))
        x += advance + spacing
    if kind == 'card':
        assert all(b[0] >= 120 * scale or b[1] >= 90 * scale for b in bounds)
    canvas.save(HERE / f'lt-{kind}.png')
    final = canvas.resize((width, height), Image.Resampling.LANCZOS)
    target = ROOT / 'apps/web/public/assets/hall' / f'lt-{kind}.webp'
    for quality in [90, 87, 84, 81, 78, 74, 70, 66]:
        final.save(target, 'WEBP', quality=quality, method=6)
        if target.stat().st_size <= 150_000:
            break
    assert target.stat().st_size <= 150_000
    assert Image.open(target).size == (width, height)
    print(f'{target.name}: {width}x{height}, {target.stat().st_size} bytes, quality={quality}')


make_cover('card', 720, 540, 135, 88, 44)
make_cover('wide', 1120, 630, 0, 112, 19)

