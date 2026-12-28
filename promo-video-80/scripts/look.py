import os,sys,cv2 as c,numpy as np
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1]);c.setNumThreads(1)
ids=sys.argv[1:];im=np.zeros((400*((len(ids)+4)//5),920,3),np.uint8)
for i,k in enumerate(ids):
 name,_,num=k.partition(':')
 p=Path('.tmp/motion-'+name)/(str(num or 1)+'.jpg')
 if not p.exists():continue
 a=c.imread(str(p),c.IMREAD_REDUCED_COLOR_4);h,w=a.shape[:2]
 x,y=i%5*184,i//5*400;a=c.resize(a,(182,int(h*182/w)));im[y:y+len(a),x:x+182]=a;c.putText(im,k,(x+6,y+397),0,.4,(50,230,255))
c.imwrite('.tmp/look.jpg',im)