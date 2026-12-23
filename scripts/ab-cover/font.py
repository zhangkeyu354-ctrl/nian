"""两款出包魔法师标题、法术名用的字：得意黑（Smiley Sans，OFL）的子集，名字用字按需下载。

改了 ab、aw 的文案后重跑，并把下面的 VERSION 加一（手机会缓存旧字体）：
  pip install fonttools brotli
  python3 scripts/ab-cover/font.py <SmileySans-Oblique.ttf>
原字体：https://github.com/atelier-anchor/smiley-sans
"""
import glob, os, re, sys
from fontTools import subset

VERSION = 'v1'
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
files = [f for d in ('apps/web/src/ab', 'apps/web/src/aw', 'packages/abraca/src') for f in glob.glob(f'{root}/{d}/*.ts*')]
code = '\n'.join(re.sub(r'(^|\s)//.*|/\*.*?\*/', '', open(f, encoding='utf8').read()) for f in files)
chars = ''.join(sorted(set(re.findall(r'[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]', code)) | set(map(chr, range(32, 127))) | set('−～·—“”‘’＋‹')))
# 名字里可能出现任何字：剩下的常用字（GB 2312 一级，3755 个）切成小块，用到哪块才下载哪块
common = [bytes([h, l]).decode('gb2312') for h in range(0xB0, 0xD8) for l in range(0xA1, 0xFF) if (h, l) < (0xD7, 0xFA)]
rest = [c for c in common if c not in chars]; size = 260
css = ['/* scripts/ab-cover/font.py 生成，不要手改。得意黑（OFL）的子集：第一块是界面用字，后面是名字里可能出现的常用字，用到才下载 */']; old = glob.glob(root + '/apps/web/public/fonts/ab-title-v*.woff2')
for f in old: os.remove(f)
for k, part in enumerate([chars, *(''.join(rest[i:i + size]) for i in range(0, len(rest), size))]):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt', 'liga']
    f = subset.load_font(sys.argv[1], o); have = set(f.getBestCmap()); s = subset.Subsetter(o); s.populate(text=part); s.subset(f)
    # 得意黑保留了自己的名字，改过的版本要换名
    for r in f['name'].names:
        if r.nameID in (1, 3, 4, 6, 16): r.string = 'AbTitle'
    name = f'ab-title-{VERSION}-{k}.woff2'; subset.save_font(f, f'{root}/apps/web/public/fonts/{name}', o)
    css.append(f'@font-face {{ font-family: "AbTitle"; src: url("/fonts/{name}") format("woff2"); font-display: swap; unicode-range: {", ".join("U+%X" % ord(c) for c in part)}; }}')
    if k == 0: print(len(part), '字；原字体没有：', [c for c in part if ord(c) not in have])
open(root + '/apps/web/src/ab/title-font.css', 'w', encoding='utf8').write('\n'.join(css) + '\n')
