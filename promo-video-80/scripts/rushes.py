from pathlib import Path
import json,subprocess,os,sys,hashlib
os.chdir(Path(__file__).resolve().parents[1])
ff=r'E:\CodexSkillHub\tools\win32\ffmpeg.exe'
def run(*args):
 return subprocess.check_output([ff,'-v','error','-nostdin',*map(str,args)])
for k in 'hg dy vault3 gm lv az lt pkm'.split():
 src=Path('.tmp/motion-'+k)
 dest=Path('raw/'+('tg' if k=='vault3' else k))
 video=dest.with_suffix('.mkv')
 stamp=dest.with_suffix('.json')
 if 'restore' in sys.argv:
  src.mkdir(exist_ok=True)
  if any(src.glob('*.jpg')):raise ValueError('already exists '+k)
  run('-n','-i',video,'-c:v','copy','-start_number',0,src/'%d.jpg')
 else:
  times=json.loads(src.with_suffix('.json').read_text())
  n=len(times)
  if not video.exists():run('-n','-framerate',1000*(n-1)/(times[-1]-times[0]),'-i',src/'%d.jpg','-frames:v',n,'-c:v','copy',video)
  stamp.write_text(json.dumps(times))
 hashes=[s.split(',')[-1].strip() for s in run('-i',video,'-map','0:v','-c','copy','-f','framemd5','-').decode().splitlines() if not s.startswith('#')]
 assert len(hashes)==len(json.loads(stamp.read_text()))
 assert all(hashlib.md5((src/f'{i}.jpg').read_bytes()).hexdigest()==h for i,h in enumerate(hashes))
 print(k,len(hashes),flush=True)
