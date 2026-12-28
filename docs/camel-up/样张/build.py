# python build.py 主题 [渲染目录]  →  牌桌_主题.html（主题：wood 木头、ink 漫画、paper 纸艺）。给了渲染目录就先把 PNG 转成 img/主题/*.webp（要 pip install pillow fonttools brotli；字体是仓库里的 Huninn，OFL）
import base64, glob, json, os, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__)); T = sys.argv[1]; NAME = dict(wood='甲_木头玩具', ink='乙_手绘漫画', paper='丙_纸艺立体书')[T]; os.makedirs(os.path.join(here, 'img', T), exist_ok=True); rd = lambda f: open(os.path.join(here, f), encoding='utf-8').read()
def soft(im):  # 漫画版的影子太黑，减淡；墨线是深棕色，不受影响
    import numpy as np; a = np.array(im.convert('RGBA')); m = a[..., :3].max(-1) < 14; a[m, 3] = a[m, 3] * .42; from PIL import Image; return Image.fromarray(a)
if len(sys.argv) > 2:
    from PIL import Image
    for f in glob.glob(sys.argv[2] + '/*.png'):
        n = os.path.basename(f)[:-4]; im = Image.open(f); im = im if n[0] in 'cpsdt' and n != 'sand' else im.convert('RGB'); im = soft(im) if T == 'ink' and im.mode == 'RGBA' else im; im.save(os.path.join(here, 'img', T, n + '.webp'), quality=80 if n[:2] in ('bg', 'sa') else 86, method=6)
    json.dump({k: json.load(open(f'{sys.argv[2]}/{n}.json')) for k, n in (('p', 'board-p'), ('w', 'board-w'), ('pyr', 'pyr'))}, open(os.path.join(here, f'board-{T}.json'), 'w'))
img = {os.path.basename(f)[:-5]: base64.b64encode(open(f, 'rb').read()).decode() for f in sorted(glob.glob(os.path.join(here, 'img', T, '*.webp')))}
out = rd('src.html').replace('/*THEME*/', T).replace('/*GAME*/', rd('game.js')).replace('/*BOARD*/0', rd(f'board-{T}.json'))
d = tempfile.mkdtemp(); open(d + '/c.txt', 'w', encoding='utf-8').write(''.join(sorted(set(out))))
subprocess.run([sys.executable, '-m', 'fontTools.subset', os.path.join(here, '../../../apps/web/public/fonts/Huninn-Regular.ttf'), f'--text-file={d}/c.txt', '--flavor=woff2', f'--output-file={d}/f.woff2'], check=True)
out = out.replace('/*FONT*/', 'data:font/woff2;base64,' + base64.b64encode(open(d + '/f.woff2', 'rb').read()).decode()).replace('/*IMG*/0', json.dumps(img))
open(os.path.join(here, f'{NAME}.html'), 'w', encoding='utf-8').write(out); print(len(out) // 1024, 'KB', len(img), '张图')
