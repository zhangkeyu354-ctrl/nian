# python build.py  →  牌桌样张.html（要 pip install fonttools brotli；字体是仓库里的 jf open 粉圆 Huninn，OFL）
import base64, os, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(os.path.join(here, f), encoding='utf-8').read()
out = rd('src.html').replace('/*ART*/', rd('art.js')).replace('/*GAME*/', rd('game.js'))
d = tempfile.mkdtemp(); open(d + '/c.txt', 'w', encoding='utf-8').write(''.join(sorted(set(out))))
subprocess.run([sys.executable, '-m', 'fontTools.subset', os.path.join(here, '../../../apps/web/public/fonts/Huninn-Regular.ttf'), f'--text-file={d}/c.txt', '--flavor=woff2', f'--output-file={d}/f.woff2'], check=True)
out = out.replace('/*FONT*/', 'data:font/woff2;base64,' + base64.b64encode(open(d + '/f.woff2', 'rb').read()).decode())
open(os.path.join(here, '牌桌样张.html'), 'w', encoding='utf-8').write(out); print(len(out) // 1024, 'KB')
