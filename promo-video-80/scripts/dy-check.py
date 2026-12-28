from pathlib import Path
import os, json, cv2 as cv, numpy as np
os.chdir(Path(__file__).resolve().parents[1])
cv.setNumThreads(2)
tmp=Path('.tmp')
info=json.loads((tmp/'dy-new.json').read_text())
def grab(file,k):
 cap=cv.VideoCapture(str(file))
 cap.set(cv.CAP_PROP_POS_FRAMES,k)
 ok,a=cap.read()
 cap.release()
 assert ok
 return a
old=Path('raw_旧_低清')
src=old if (old/'dy.mkv').exists() else Path('raw')
video=tmp/'dy-new.mp4'
cap=cv.VideoCapture(str(video))
assert cap.get(cv.CAP_PROP_FPS)==60
prev=None
dups=[]
samples=[]
motion=[]
i=0
while True:
 ok,a=cap.read()
 if not ok:break
 assert a.shape==(2532,1170,3)
 if prev is not None:
  delta=cv.absdiff(prev,a)
  if not delta.any():dups.append(i)
  motion.append(int(np.count_nonzero(delta>24)//3))
 if i%10==0:
  b=cv.resize(a,(167,362),interpolation=cv.INTER_AREA)
  cv.putText(b,str(i),(4,29),0,.7,(0,0,255),2)
  samples.append(b)
 prev=a
 i+=1
cap.release()
assert i==180
print('source repeats',info['duplicates'],'decoded',dups,'motion / 100px', [x//100 for x in motion])
cv.imwrite('.tmp/check-dy.jpg',np.vstack([np.hstack(samples[n:n+6]) for n in range(0,18,6)]))
def crop(a):
 h,w=a.shape[:2]
 x,y,z=.615,.188,2.49
 M=cv.getRotationMatrix2D((x*w,y*h),0,z*720/w)
 M[:,2]+=[360-x*w,640-y*h]
 return cv.warpAffine(a,M,(720,1280),borderMode=cv.BORDER_REPLICATE)
comparison=np.hstack([crop(grab(src/'dy.mkv',16)),crop(grab(video,70))])
cv.imencode('.png',comparison)[1].tofile('out/清晰度_dy.png')
cv.imwrite('.tmp/compare-dy.jpg',cv.resize(comparison,(576,512),interpolation=cv.INTER_AREA))
info.update(decodedDuplicates=dups,changedPixelsAbove24=motion)
(tmp/'dy-check.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),encoding='utf8')

