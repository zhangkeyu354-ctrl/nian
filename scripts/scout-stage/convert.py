from PIL import Image
import os, sys, numpy as np
SRC=sys.argv[1]; D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../apps/web/public/assets/scout/')
for n,o,sz,q in(('bp','stage-tall',(840,1032),84),('bw','stage-wide',(1900,639),82),('curtain','curtain',(720,960),82),('drape','drape',(300,1000),86),('swag','swag',(448,291),88),('apron','apron',(480,106),90)):
    i=Image.open(f'{SRC}/{n}.png')
    if n in('swag','apron'):
        # 横杆在拼接处要完全一致：把每行按左右镜像平均，并抹平整行都是金属杆的那几行
        a=np.array(i).astype(float); a=(a+a[:,::-1])/2 if n=='apron' else a
        c=a[...,:3].mean(-1)
        rows=range(0,a.shape[0]) if n=='apron' else range(0,int(a.shape[0]*.2))
        for y in rows:
            if (n=='swag' and (y<int(a.shape[0]*.02) or a.shape[0]*.148<y<a.shape[0]*.187)) or a[y,:,3].min()>250 and c[y].std()<34 and abs(np.diff(c[y])).max()<40: a[y]=np.median(a[y],0)
        i=Image.fromarray(a.round().clip(0,255).astype('uint8'))
    i=i.resize(sz,Image.LANCZOS); i.save(D+o+'.webp',quality=q,method=6); print(o,os.path.getsize(D+o+'.webp'))
