"""把 cover.mts 截出的两倍图压成大厅封面。pip install pillow；python3 scripts/flip7v-art/cover.py <截图目录>"""
import os, sys
from PIL import Image

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for name, size in {'fv-card': (720, 540), 'fv-wide': (1120, 630)}.items():
    im = Image.open(f'{sys.argv[1]}/{name}.png').convert('RGB').resize(size, Image.LANCZOS)
    im.save(f'{root}/apps/web/public/assets/hall/{name}.webp', quality=90, method=6)
    print(name, im.size)
