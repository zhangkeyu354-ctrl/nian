# 生成自然和弦的桌面：细腻胡桃木，和树叶缝里漏下的光（全部程序绘制，无外来素材）。
# 用法：python3 scripts/gen-hm-table.py  → apps/web/public/assets/hm/table/*.webp
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
OUT=Path(__file__).resolve().parent.parent/'apps/web/public/assets/hm/table'
rng=np.random.default_rng(4)
def noise(h,w,cy,cx,oct=4,p=.5):
    out=np.zeros((h,w),np.float32);a=1;t=0
    for o in range(oct):
        n=rng.random((max(2,int(cy*2**o)+3),max(2,int(cx*2**o)+3))).astype(np.float32)
        out+=a*np.asarray(Image.fromarray(n).resize((w,h),Image.BICUBIC));t+=a;a*=p
    return out/t-.5
def wood(w,h):
    y,x=np.mgrid[0:h,0:w].astype(np.float32);x/=1000;y/=1000
    warp=noise(h,w,2.4,1.5,2)*.15+noise(h,w,8,1.2,2)*.02
    # 弦切面的山形纹：几条很扁的抛物线年轮
    yy=y+warp
    d=np.sqrt((yy-.42*h/1000)**2+(.055*(x-.35*w/1000))**2+.0004)
    r=d*34+noise(h,w,5,1.2,3)*1.1
    ring=(r%1);ring=np.where(ring<.78,ring/.78,(1-ring)/.22)**1.7   # 早材渐深，晚材陡回
    fib=noise(h,w,h/5,w/260,2,.6);pore=noise(h,w,h/2.4,w/46,1)
    pore=np.clip((pore-.2)*3.4,0,1)
    broad=noise(h,w,2.5,1.5,2)
    t=.44+broad*.42-ring*.2+fib*.2-pore*.16
    t=np.clip(t,0,1)[...,None]
    a,b,c=[np.array(v,np.float32) for v in([46,28,19],[92,59,39],[134,91,60])]
    img=np.where(t<.5,a+(b-a)*t*2,b+(c-b)*(t-.5)*2)
    return Image.fromarray(np.clip(img,0,255).astype(np.uint8))
def leaflight(s=700):
    # 树冠缝隙里漏下的光：先铺满叶影，剩下的空隙就是光斑
    m=Image.new('L',(s,s),255);d=ImageDraw.Draw(m)
    for k in range(105):
        cx,cy=rng.random(2)*s*1.1-s*.05;a=rng.random()*6.283;L=rng.uniform(58,120);W=L*rng.uniform(.3,.42)
        pts=[]
        for t in np.linspace(0,1,14):pts.append((t*L,-np.sin(t*np.pi)**.8*W/2))
        for t in np.linspace(1,0,14):pts.append((t*L,np.sin(t*np.pi)**.8*W/2))
        c,q=np.cos(a),np.sin(a);d.polygon([(cx+u*c-v*q,cy+u*q+v*c) for u,v in pts],fill=0)
    m=np.asarray(m.filter(ImageFilter.GaussianBlur(9)),np.float32)/255
    m2=np.asarray(Image.fromarray((m*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(26)),np.float32)/255
    y,x=np.mgrid[0:s,0:s]/s
    fade=np.clip(1.1-np.hypot((x-.5)*2.2,(y-.5)*2.2),0,1)**1.2
    al=np.clip(m*.75+m2*.5,0,1)*fade
    out=np.zeros((s,s,4),np.uint8);out[...,:3]=(255,222,160);out[...,3]=al*78
    return Image.fromarray(out)
wood(1500,1500).save(OUT/'walnut.webp',quality=82)
leaflight().save(OUT/'leaflight.webp',quality=80)
