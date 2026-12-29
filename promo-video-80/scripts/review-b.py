from pathlib import Path
import cv2 as cv, numpy as np, sys, os, json
os.chdir(Path(__file__).resolve().parents[1])
cv.setNumThreads(2)
folder=Path('.tmp/takes')
rows=[]
for k in sys.argv[1:]:
 f=folder/(k+'.mp4')
 cells=[]
 if f.exists() and (folder/(k+'.json')).exists():
  m=json.loads((folder/(k+'.json')).read_text(encoding='utf8'))
  cap=cv.VideoCapture(str(f))
  n=int(cap.get(cv.CAP_PROP_FRAME_COUNT))
  print(k,n,len(m['duplicates']),len(m['events']),m['events'][-1]['state'][-50:])
  for i in [0,int(n*.22),int(n*.43),int(n*.65),int(n*.84),n-1]:
   cap.set(cv.CAP_PROP_POS_FRAMES,i)
   ok,a=cap.read()
   if ok:cells.append(a)
  cap.release()
 elif (folder/(k+'-error.jpg')).exists():
  cells=[cv.imread(str(folder/(k+'-error.jpg')))]
 if not cells:continue
 w,h=(220,122) if cells[0].shape[0]<cells[0].shape[1] else (144,312)
 row=np.zeros((h+20,1320 if w==220 else 864,3),np.uint8)
 for i,a in enumerate(cells):row[20:,i*w:(i+1)*w]=cv.resize(a,(w,h),interpolation=cv.INTER_AREA)
 cv.putText(row,k,(5,15),0,.6,(255,255,255),1)
 rows.append(row)
if rows:
 w=max(r.shape[1] for r in rows)
 cv.imwrite(str(folder/('review-'+sys.argv[1]+'.jpg')),np.vstack([cv.copyMakeBorder(a,0,0,0,w-a.shape[1],cv.BORDER_CONSTANT) for a in rows]))

