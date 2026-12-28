# python build.py [渲染目录]  →  牌桌样张.html。给了渲染目录就先把 PNG 转成 img/*.webp（要 pip install pillow fonttools brotli；字体是仓库里的 Huninn，OFL）
import base64, glob, json, os, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__)); rd = lambda f: open(os.path.join(here, f), encoding='utf-8').read()
if len(sys.argv) > 1:
    from PIL import Image
    for f in glob.glob(sys.argv[1] + '/*.png'):
        n = os.path.basename(f)[:-4]; im = Image.open(f); im = im if n[0] in 'cpsdt' and n != 'sand' else im.convert('RGB'); im.save(os.path.join(here, 'img', n + '.webp'), quality=80 if n[:2] in ('bg', 'sa') else 86, method=6)
    json.dump({k: json.load(open(f'{sys.argv[1]}/{n}.json')) for k, n in (('p', 'board-p'), ('w', 'board-w'), ('pyr', 'pyr'))}, open(os.path.join(here, 'board.json'), 'w'))
img = {os.path.basename(f)[:-5]: base64.b64encode(open(f, 'rb').read()).decode() for f in sorted(glob.glob(os.path.join(here, 'img/*.webp')))}
out = rd('src.html').replace('/*GAME*/', rd('game.js')).replace('/*BOARD*/0', rd('board.json'))
d = tempfile.mkdtemp(); open(d + '/c.txt', 'w', encoding='utf-8').write(''.join(sorted(set(out))))
subprocess.run([sys.executable, '-m', 'fontTools.subset', os.path.join(here, '../../../apps/web/public/fonts/Huninn-Regular.ttf'), f'--text-file={d}/c.txt', '--flavor=woff2', f'--output-file={d}/f.woff2'], check=True)
out = out.replace('/*FONT*/', 'data:font/woff2;base64,' + base64.b64encode(open(d + '/f.woff2', 'rb').read()).decode()).replace('/*IMG*/0', json.dumps(img))
open(os.path.join(here, '牌桌样张.html'), 'w', encoding='utf-8').write(out); print(len(out) // 1024, 'KB', len(img), '张图')
