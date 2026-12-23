"""截码战标题字体子集：python3 scripts/dc-stage/font.py <ZCOOLQingKeHuangYou-Regular.ttf> <BebasNeue-Regular.ttf>
（站酷庆科黄油体、Bebas Neue，都是 OFL，出处 github.com/google/fonts）。只有 40 像素以上的大标题用它，加了新的大标题就改 text 再跑一次。
数字用 Bebas Neue，和封面屏幕上的数字一样；黄油体的 7 像 1，不用。玩家写的字和关键词不用这两款，走系统字体。"""
import sys, os
from fontTools import subset
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
text = '截码战第轮白黑队赢了平局'
def make(src, chars, name):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern']
    f = subset.load_font(src, o); have = set(f.getBestCmap()); s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    out = root + '/apps/web/src/dc/props/' + name; os.makedirs(os.path.dirname(out), exist_ok=True)
    subset.save_font(f, out, o); print(name, len(set(chars)), '字', os.path.getsize(out), '字节；没有：', ''.join(c for c in sorted(set(chars)) if ord(c) not in have))
make(sys.argv[1], ''.join(sorted(set(text))), 'title.woff2')
make(sys.argv[2], '0123456789-/+:', 'digits.woff2')
