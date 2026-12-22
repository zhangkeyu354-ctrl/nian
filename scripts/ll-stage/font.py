"""情书标题字体子集：python font.py <noto-serif-sc-chinese-simplified-900-normal.woff2>。标题里加了新汉字就重跑一次。"""
import sys, os, glob, re
from fontTools import subset
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
files = glob.glob(root + '/apps/web/src/ll/*.ts*') + glob.glob(root + '/packages/love-letter/src/*.ts') + [root + '/apps/web/src/TokenRoomLifecycle.tsx']
chars = set(re.sub(r'[^\u2e80-\uffef]', '', ''.join(open(f, encoding='utf8').read() for f in files))) | set(map(chr, range(32, 127))) | set('·→×✓✕—“”')
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []
f = subset.load_font(sys.argv[1], o); s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f)
subset.save_font(f, root + '/apps/web/src/ll/props/title.woff2', o); print(len(chars), '字')
