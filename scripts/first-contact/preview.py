"""画稿快看：不渲染，平涂拼成一张。 python3 preview.py 模块 列表名 输出.png"""
import sys,importlib; from PIL import Image,ImageDraw,ImageFont; from relief import PALS,polys
m=importlib.import_module(sys.argv[1]); L=getattr(m,sys.argv[2]); P=PALS['clay']; W=8; k=2.2; s=240; o=Image.new('RGB',(W*s,-(-len(L)//W)*s),'#eed3a6'); d=ImageDraw.Draw(o)
for i,(n,f) in enumerate(L):
    ox,oy=i%W*s+10,i//W*s+10
    for c,g in f():
        for p in polys(g):
            d.polygon([(ox+x*k,oy+y*k) for x,y in p.exterior.coords],fill=P.get(c,c))
            for q in p.interiors: d.polygon([(ox+x*k,oy+y*k) for x,y in q.coords],fill='#eed3a6')
o.save(sys.argv[3])
