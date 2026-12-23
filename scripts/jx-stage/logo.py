"""从 JinxO 封面里抠出标题牌，生成透明底的 logo.webp。封面换了要重新对一遍四角坐标。
用法（仓库根目录）：python3 scripts/jx-stage/logo.py"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
im=Image.open('apps/web/public/assets/jinxo/cover.webp').convert('RGB')
S=4;W,H=im.size
m=Image.new('L',(W*S,H*S),0);d=ImageDraw.Draw(m)
# 圆角底板：先画缩进的四边形再膨胀
q=[(137,440),(712,398),(676,606),(86,646)]
r=26
pts=[(x*S,y*S) for x,y in q]
d.polygon(pts,fill=255)
for i in range(4):d.line([pts[i],pts[(i+1)%4]],fill=255,width=2*r*S)
for x,y in pts:d.ellipse([x-r*S,y-r*S,x+r*S,y+r*S],fill=255)
m=m.resize((W,H),Image.LANCZOS)
a=np.array(im).astype(int);M=np.array(m)
white=(a.min(2)>225)
yy,xx=np.mgrid[:H,:W]
for cx,cy,rr in [(206,432,36),(404,410,24),(696,370,26),(102,468,22),(387,630,20),(677,606,18),(103,632,22)]:
    M=np.where(white&((xx-cx)**2+(yy-cy)**2<rr*rr),255,M)
bad=(a[...,1]>70)&~(a.min(2)>170)
out0=(M<128)
g=out0.copy()
for _ in range(60):
    n=g.copy();n[1:]|=g[:-1];n[:-1]|=g[1:];n[:,1:]|=g[:,:-1];n[:,:-1]|=g[:,1:]
    n=(n&bad)|out0|g
    if (n==g).all():break
    g=n
M=np.where(g&~out0,0,M)
M=np.array(Image.fromarray(M.astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.7)))
out=im.convert('RGBA');out.putalpha(Image.fromarray(M.astype('uint8')))
bb=out.getbbox();print(bb);out=out.crop(bb)
out.save('apps/web/public/assets/jinxo/logo.webp',quality=88);print(out.size)
