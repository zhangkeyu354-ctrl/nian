"""第一类接触用到的字，做成小字体：python3 font.py 放着 @fontsource 的目录。正文 Noto Sans SC 700，标题 ZCOOL 快乐体。生僻字由系统字体补。"""
import sys, re, glob, pathlib, io; from fontTools.ttLib import TTFont; from fontTools import subset, merge
root = pathlib.Path(__file__).parents[2]; src = [p for d in ('apps/web/src/fc', 'packages/first-contact/src') for p in (root / d).glob('*.ts*')] + [root / 'apps/server/src/fc-rooms.ts', root / 'apps/web/src/TokenRoomLifecycle.tsx']
need = {ord(c) for p in src for c in p.read_text()} | set(range(32, 127)); out = root / 'apps/web/public/assets/fc'
def build(folder, wt, name):
    parts = []
    for i, f in enumerate(sorted(glob.glob(f'{sys.argv[1]}/{folder}/files/*-{wt}-normal.woff2'))):
        t = TTFont(f); have = need & set(t.getBestCmap()) - {c for p in parts for c in p[1]}
        if not have: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(t)
        for k in ('GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE', 'STAT', 'fvar', 'avar', 'HVAR', 'MVAR', 'gvar', 'DSIG', 'meta'):
            if k in t: del t[k]
        t.flavor = None; n = f'/tmp/fcfont{i}.ttf'; t.save(n); parts.append((n, have))
    m = merge.Merger().merge([p[0] for p in parts]); m.flavor = 'woff2'; m.save(out / name); print(name, len(m.getBestCmap()), (out / name).stat().st_size // 1024, 'KB')
build('noto-sans-sc', 700, 'sans.woff2'); build('zcool-kuaile', 400, 'title.woff2')
