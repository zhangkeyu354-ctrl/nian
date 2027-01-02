"""把渲染好的图排成小图册，存进网站。 python3 pack.py 渲染目录"""
import sys,os,glob; from PIL import Image
S=sys.argv[1]+'/'; D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../apps/web/public/assets/fc/'); os.makedirs(D,exist_ok=True)
L=lambda n:Image.open(S+n+'.png').convert('RGBA')
def save(im,n,q=80): im.save(D+n+'.webp',quality=q,method=6,alpha_quality=80)
ROWS=['idle','talk','think','yes','love','no','eek','win']; W,H=275,330
for k in 'rbg':
    o=Image.new('RGBA',(W*8,H*8))
    for r,c in enumerate(ROWS):
        for i in range(8):
            if os.path.exists(f'{S}{k}_{c}{i}.png'): o.paste(L(f'{k}_{c}{i}').resize((W,H),Image.LANCZOS),(i*W,r*H))
    save(o,'al_'+k,78)
    a=L(f'{k}_idle0'); b=a.getbbox(); w=int((b[2]-b[0])*.80); x=(b[0]+b[2])//2; y=b[1]; save(a.crop((x-w//2,y-4,x+w//2,y-4+w)).resize((120,120),Image.LANCZOS),'face_'+k)
o=Image.new('RGBA',(200*3,230*4))
for i in range(4):
    for m in range(3): o.paste(L(f'h{i}{m}').resize((200,230),Image.LANCZOS),(m*200,i*230))
save(o,'people')
for f in glob.glob(S+'i[0-9]*.png'): save(Image.open(f).resize((240,240),Image.LANCZOS),os.path.basename(f)[:-4],82)
for n in ('t0','t1','t2','slab','slab2','lid'): save(L('lid_0' if n=='lid' else n).resize((240,240),Image.LANCZOS),n,80)
def seamless(im, k=.25):
    """四边接得上：把多出来的一条和对面那条慢慢融在一起"""
    import numpy as np
    a=np.asarray(im.convert('RGB')).astype(float)
    for ax in (0,1):
        a=np.moveaxis(a,ax,0); n=len(a); m=int(n*k); t=np.linspace(0,1,m)[:,None,None]; t=t*t*(3-2*t); b=a[:n-m].copy(); b[:m]=a[:m]*t+a[n-m:]*(1-t); a=np.moveaxis(b,0,ax)
    return Image.fromarray(a.clip(0,255).astype('uint8'))
for n in ('ground','paper'): seamless(L(n)).save(D+n+'.webp',quality=70,method=6)
for t in ('day','dusk','night'):
    L('back_'+t).convert('RGB').resize((1000,750),Image.LANCZOS).save(D+f'back_{t}.webp',quality=76,method=6)
    for l in('mid','front'): im=L(f'{l}_{t}').resize((1000,750),Image.LANCZOS); im=im.crop((0,350 if l=='mid' else 500,1000,750)); save(im,f'{l}_{t}',76)
# 台子：两头的圆角和底下的影子都裁掉，铺满舞台宽，下面接到底
b=L('bench'); x0,y0,x1,y1=b.getbbox(); w,h=x1-x0,y1-y0; save(b.crop((x0+int(w*.11),y0,x0+int(w*.87),y0+int(h*.655))).resize((1000,172),Image.LANCZOS),'bench',82)
for n in('sun','moon'): save(L(n+'_0').resize((240,240),Image.LANCZOS),n,82)
o=Image.new('RGBA',(560,288*2)); [o.paste(L(f'ufo_{i}').resize((560,288),Image.LANCZOS),(0,288*i)) for i in(0,1)]; save(o,'ufo')
print(sum(os.path.getsize(f) for f in glob.glob(D+'*'))//1024,'KB')
