"""把 film.mjs 记下的音效时间点配进样片：python3 mixdown.py 片子.mp4 成品.mp4"""
import sys, json, re, subprocess, pathlib, numpy as np
src, out = sys.argv[1:3]; root = pathlib.Path(__file__).parents[2]; SR = 44100; s = (root / 'apps/web/src/wft/sfx.ts').read_text()
clips = {k: (float(a), float(b)) for k, a, b in re.findall(r'(\w+): \[([\d.]+), ([\d.]+)\],\n', s)}; lv = {k: float(a) for k, a in re.findall(r'(\w+): \[(1|\.\d+), \d+\]', s)}
pcm = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', root / 'apps/web/public/assets/wft/sound.mp3', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True).stdout, '<i2') / 32768.
d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout); mix = np.zeros(int((d + 3) * SR))
for t, o, n, r, _ in json.load(open(src + '.cues.json')):
    k = min(clips, key=lambda c: abs(clips[c][0] - o)); x = pcm[int(o * SR):int((o + n) * SR)]; x = np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x) * lv[k]; i = int(t * SR); x = x[:max(0, len(mix) - i)]; mix[i:i + len(x)] += x
mix = np.tanh(mix * .9); p = (mix[:int(d * SR)] * 32000).astype('<i2').tobytes()
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out], input=p, check=True)
