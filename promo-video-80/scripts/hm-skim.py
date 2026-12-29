import cv2 as cv,numpy as np,json,sys,os
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])
cv.setNumThreads(2)
for k in sys.argv[1:]:
 f=Path('.tmp/takes')/(k+('-clean' if k=='hm' else '-story'))
 if not f.with_suffix('.json').exists():continue
 d=json.loads(f.with_suffix('.json').read_text(encoding='utf8'))
 c=cv.VideoCapture(str(f.with_suffix('.mp4')))
 a=[];diff=[];dark=[];i=0;prev=None
 while True:
  ok,b=c.read()
  if not ok:break
  x=cv.resize(b,(144,312),interpolation=cv.INTER_AREA)
  if x.mean()<34:dark.append(i)
  if i:diff.append((round(float(cv.absdiff(x,prev).mean()),2),i))
  prev=x
  if i in ([0,25,48,71,78,97,116,122,130,144,155,163,174,179,190,195,201,215,235,258,276,293,312,323,337,350,360,376,388,395] if k=='hm' else [0,6,18,31,45,49,51,68,94,108,118,124,130,135,144,156,166,179,193,205,212,221,237,250,269]):
   y=x.copy();cv.putText(y,str(i),(2,23),0,.64,(0,0,255),2);a.append(y)
  i+=1
 c.release()
 print(k,i,d['elapsedMs'],d['duplicates'][:10],dark[:30],sorted(diff,reverse=True)[:12],d['events'][-1]['state'][-90:])
 print('flights',[(i,v['flight']) for i,v in enumerate(d['track']) if v['flight']][::15])
 if a:cv.imwrite(str(f)+'.jpg',np.vstack([np.hstack(a[j:j+5]) for j in range(0,len(a)-4,5)]))
