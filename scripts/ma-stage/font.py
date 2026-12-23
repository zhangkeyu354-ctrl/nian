"""魔法运动员标题字体子集：python scripts/ma-stage/font.py <SmileySans-Oblique.ttf>（得意黑，OFL）。
界面文案、选手名或技能名加了新汉字就重跑一次。"""
import sys, os, glob, re
from fontTools import subset
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
files = glob.glob(root + '/apps/web/src/ma/*.ts*') + [root + '/packages/magical-athlete/src/' + f for f in ('racers.ts', 'second-wind-preview.ts', 'tracks.ts', 'second-wind-maps.ts')]
# 只收会用大标题字的内容：字符串里的中文，注释不算
def strings(t):
    t = re.sub(r'/\*.*?\*/', '', t, flags=re.S); t = re.sub(r'(?m)(^|\s)//.*$', '', t)
    return re.sub(r'[^\u2e80-\uffef]', '', t)
chars = set(''.join(strings(open(f, encoding='utf8').read()) for f in files)) | set(map(chr, range(32, 127))) | set('·→×✓—“”…')
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern']
f = subset.load_font(sys.argv[1], o); s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f)
out = root + '/apps/web/src/ma/props/title.woff2'
subset.save_font(f, out, o); print(len(chars), '字', os.path.getsize(out))
