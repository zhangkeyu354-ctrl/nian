"""Flip 7 复仇版的两种字：数字用 Lilita One，中文标题用得意黑（Smiley Sans），都是 OFL，只留用得到的字。

改了牌名、牌桌大字或标题后重跑，并把 VERSION 加一（手机会缓存旧字体）：
  pip install fonttools brotli
  python3 scripts/flip7v-art/font.py <LilitaOne-Regular.ttf> <SmileySans-Oblique.ttf>
原字体：https://github.com/google/fonts/tree/main/ofl/lilitaone 和 https://github.com/atelier-anchor/smiley-sans
"""
import glob, os, re, sys
from fontTools import subset

VERSION = "v1"
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
code = ''
for f in glob.glob(f'{root}/apps/web/src/fv/*.ts*') + glob.glob(f'{root}/packages/flip7-vengeance/src/*.ts'):
    code += re.sub(r'(^|\s)//.*|/\*.*?\*/', '', open(f, encoding='utf8').read())
han = ''.join(sorted(set(re.findall(r'[\u4e00-\u9fff]', code)))) + '！？，。、：·【】'
jobs = [(sys.argv[1], 'FvNum', 'num', ''.join(map(chr, range(32, 127))) + '−÷×'), (sys.argv[2], 'FvTitle', 'title', han)]
css = ['/* scripts/flip7v-art/font.py 生成，不要手改 */']
for f in glob.glob(root + '/apps/web/public/assets/fv/*.woff2'): os.remove(f)
os.makedirs(root + '/apps/web/public/assets/fv', exist_ok=True)
for path, family, short, chars in jobs:
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern']
    f = subset.load_font(path, o); have = set(f.getBestCmap())
    s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 6, 16): r.string = family
    name = f'{short}-{VERSION}.woff2'; subset.save_font(f, f'{root}/apps/web/public/assets/fv/{name}', o)
    css.append(f'@font-face {{ font-family: "{family}"; src: url("/assets/fv/{name}") format("woff2"); font-display: swap; }}')
    print(family, len(chars), '字；原字体没有：', [c for c in chars if ord(c) not in have])
open(root + '/apps/web/src/fv/title-font.css', 'w', encoding='utf8').write('\n'.join(css) + '\n')
