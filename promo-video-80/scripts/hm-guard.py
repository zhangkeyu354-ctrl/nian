import sys,struct,numpy as np,cv2 as cv
cv.setNumThreads(1)
s=sys.stdin.buffer
base=None
while True:
 header=s.read(8)
 if not header:break
 i,n=struct.unpack('<II',header)
 im=cv.imdecode(np.frombuffer(s.read(n),np.uint8),cv.IMREAD_REDUCED_COLOR_8)
 # fixed 10x region includes a strip of ochre paper below the game pieces
 if i>=239:
  b,g,r=cv.split(im)
  p=np.mean((r[298:315]>175)&(g[298:315]>130))
  if p<.92:
   print('retry',flush=True);continue
  if base is None:base=im
  diff=cv.absdiff(im,base)
  diff[90:268,60:137]=0
  diff[:250,:70]=0
  if i>=248 and np.mean(diff[25:325]>80)>.025:
   print('retry',flush=True);continue
 print('ok',flush=True)
