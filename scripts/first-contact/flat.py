"""平涂预览，只用来检查形状。 python3 flat.py 出图.png"""
import sys; from PIL import Image, ImageDraw; from items import ITEMS
PAL=dict(G='#e9b53a',R='#c8432f',B='#2b4fa2',T='#35a79c',W='#f3e6c8',N='#4f8f45',K='#2b2730',O='#a8703c',D='#6a4127',S='#9a958c',A='#dd8a3c',P='#e7a3a0',L='#a9c9d6',V='#6b3f86')
def polys(g): return [] if g.is_empty else [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon']
def draw(ls,n,pal=PAL,bg=(216,196,160)):
    k=4; im=Image.new('RGB',(n*k,n*k),bg); s=n*k/100
    for c,g in ls:
        m=Image.new('L',im.size,0); d=ImageDraw.Draw(m)
        for p in polys(g):
            d.polygon([(x*s,y*s) for x,y in p.exterior.coords],fill=255)
            for h in p.interiors: d.polygon([(x*s,y*s) for x,y in h.coords],fill=0)
        im.paste(pal[c],mask=m)
    return im.resize((n,n),Image.LANCZOS)
if __name__=='__main__':
    N=230; W=6; rows=-(-len(ITEMS)//W); o=Image.new('RGB',(W*(N+10),rows*(N+10)),(216,196,160))
    for i,(n,f) in enumerate(ITEMS): o.paste(draw(f(),N),((i%W)*(N+10)+5,(i//W)*(N+10)+5))
    o.save(sys.argv[1])
