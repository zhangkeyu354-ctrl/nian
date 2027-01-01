"""把 film.ts 录的帧剪成片子，混上音效：python3 cut.py 帧目录 输出.mp4 起-止 起-止…（秒）"""
import json, re, subprocess, sys, pathlib, numpy as np
d, out, cuts = pathlib.Path(sys.argv[1]), sys.argv[2], [tuple(map(float, c.split('-'))) for c in sys.argv[3:]]; root = pathlib.Path(__file__).parents[2]; SR = 44100
L = (d / 'frames.txt').read_text().split('\n'); t = 0; F = []
for i in range(0, len(L), 2): w = float(L[i + 1].split()[1]); F.append((t, w, L[i][5:])); t += w
ts = (root / 'apps/web/src/moa/sfx.ts').read_text(); clip = {k: (float(a), float(b)) for k, a, b in re.findall(r'(\w+): \[([\d.]+), ([\d.]+)\],', ts.split('as const')[0])}; vol = {k: float(v) for k, v in re.findall(r'(\w+): \[([\d.]+), \d+\]', ts.split('const mix')[1].split('};')[0])}
pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', root / 'apps/web/public/assets/moa/sound.mp3', '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout, '<i2') / 32768
C = json.loads((d / 'cues.json').read_text()); mix = np.zeros(int(SR * (t + 6)))
for at, o, n, rate in C['cues']:
    name = min(clip, key=lambda k: abs(clip[k][0] - o)); s = pcm[int(o * SR):int((o + clip[name][1]) * SR)]; x = np.interp(np.arange(0, len(s), rate), np.arange(len(s)), s) * vol.get(name, .6); p = int((at - C['t0']) / 1000 * SR)
    if p >= 0 and p + len(x) < len(mix): mix[p:p + len(x)] += x
list_, au = [], []
for a, b in cuts:
    for s, w, f in F:
        if s + w > a and s < b: list_.append(f"file '{(d / f).resolve()}'\nduration {min(s + w, b) - max(s, a):.4f}")
    au.append(mix[int(a * SR):int(b * SR)])
open('/tmp/cut.txt', 'w').write('\n'.join(list_ + [list_[-1].split('\n')[0]])); a = np.concatenate(au); open('/tmp/cut.pcm', 'wb').write((np.tanh(np.append(a, np.zeros(int(SR * 1.5)))) * 32000).astype('<i2').tobytes())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', '/tmp/cut.txt', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '/tmp/cut.pcm', '-vf', 'fps=30,tpad=stop_mode=clone:stop_duration=1.5,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-crf', '21', '-preset', 'fast', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out], check=True)
