from pathlib import Path
import os,zipfile,subprocess,numpy as np
os.chdir(Path(__file__).resolve().parents[1])
z=zipfile.ZipFile('.tmp/track.zip')
print(z.namelist(),flush=True)
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
for i,n in enumerate(sorted(x for x in z.namelist() if x.lower().endswith('.mp3') and not x.startswith('__'))):
 data=z.read(n)
 fn=f'.tmp/song{i}.mp3'
 Path(fn).write_bytes(data)
 y=np.frombuffer(subprocess.check_output([ff,'-loglevel','error','-i',fn,'-ac','1','-ar','12000','-f','f32le','-']),np.float32)
 mag=abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(y,600)[::60]*np.hanning(600)))
 for m in [mag[:,:7],mag]:
  flux=np.maximum(0,np.diff(m,axis=0)).sum(axis=1)
  score=[(np.dot(flux[:-k],flux[k:]),k) for k in range(89,112)]
  k=max(score)[1]
  print(i,n,k,12000/k,[(round(j*.005,2),round(flux[j:j+3200].reshape(-1,k).mean(0).max(),1)) for j in []])
  for s in [0,16,32,48,64,80]:
   v=flux[s*200:(s+16)*200];a=v.reshape(-1,100).mean(0)
   print(s,round(v.mean(),2),round(a.max(),2),round(a.argmax()*.005+.025,3),end=' / ')
  print(flush=True)