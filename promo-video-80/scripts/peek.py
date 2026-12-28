import os,json,sys,cv2 as cv,numpy as np
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1]);cv.setNumThreads(1)
for id in sys.argv[1:]:
 t=json.load(open('.tmp/motion-'+id+'.json'))
 a=np.zeros((4*304,5*140,3),np.uint8)
 for i,j in enumerate(np.linspace(0,len(t)-1,20).astype(int)):
  x=i%5*140;y=i//5*304
  im=cv.imread('.tmp/motion-'+id+'/'+str(j)+'.jpg',cv.IMREAD_REDUCED_COLOR_4)
  a[y:y+302,x:x+140]=cv.resize(im,(140,302))
  cv.rectangle(a,(x,y),(x+38,y+14),(0,0,0),-1);cv.putText(a,str(j),(x+2,y+12),0,.42,(255,255,255))
 cv.imwrite('.tmp/peek-'+id+'.jpg',a)