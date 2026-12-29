from hmfilm import *
c=cv.VideoCapture('out/样段_音乐A.mp4')
c.set(1,248)
tiles=[]
for i in range(248,324):
 ok,b=c.read();assert ok
 x,y,w,h=tracks()[i]['animal'];cx,t,z=camera('hm',i)
 u,v=round(540+(x+w/2-cx)*z),round((y+h/2-t)*z)
 patch=cv.getRectSubPix(b,(610,700),(u,v))
 a=cv.resize(patch,(122,140),interpolation=cv.INTER_AREA)
 cv.putText(a,str(i),(3,16),0,.5,(255,255,255),1,cv.LINE_AA)
 tiles.append(a)
grid=np.vstack([np.hstack(tiles[i:i+8]+[np.zeros_like(a)]*(8-len(tiles[i:i+8]))) for i in range(0,76,8)])
cv.imwrite('.tmp/landing.jpg',grid,[cv.IMWRITE_JPEG_QUALITY,96])
Path('out/企鹅落地_逐帧.jpg').write_bytes(Path('.tmp/landing.jpg').read_bytes())
