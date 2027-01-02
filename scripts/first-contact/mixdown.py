"""把 film.mjs 记下的音效配进片子：python3 mixdown.py 片子.mp4 成品.mp4"""
import sys, json, base64, subprocess, numpy as np
src, out = sys.argv[1:3]; SR = 32000; j = json.load(open(src + '.cues.json')); d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout); mix = np.zeros(int((d + 4) * SR)); pcm = {k: np.frombuffer(base64.b64decode(v), '<i2') / 32000. for k, v in j['pcm'].items()}
for t, k, g in j['cues']: i = int(t * SR); x = pcm[k][:max(0, len(mix) - i)] * g; mix[i:i + len(x)] += x
mix = np.tanh(mix); print('最响', round(float(abs(mix).max()), 2), '平均', round(float((mix ** 2).mean() ** .5), 3)); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out], input=(mix[:int(d * SR)] * 32000).astype('<i2').tobytes(), check=True)
