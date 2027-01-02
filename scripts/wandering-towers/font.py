"""巫师飞塔用到的字，做成小字体。用法：python3 font.py 放着 ns.ttf（思源宋体 Noto Serif SC 可变）和 gg.ttf（Grenze Gotisch）的目录。生僻字由系统字体补。
不要换回 ZCOOL 小薇：它的“术”“回”字形是坏的。"""
import subprocess, sys, pathlib
root = pathlib.Path(__file__).parents[2]; t = ''.join(p.read_text() for d in ('apps/web/src/wft', 'packages/wandering-towers/src') for p in (root / d).glob('*.ts*')); srv = root / 'apps/server/src/wft-rooms.ts'; t += (srv.read_text() if srv.exists() else '') + (root / 'apps/web/src/TokenRoomLifecycle.tsx').read_text()
f = pathlib.Path('/tmp/wft-chars.txt'); f.write_text(''.join(sorted(set(t) | set(map(chr, range(32, 127)))))); out = root / 'apps/web/public/assets/wft'
subprocess.run(['pyftsubset', f'{sys.argv[1]}/ns.ttf', f'--text-file={f}', '--output-file=/tmp/ns-s.ttf'], check=True); subprocess.run(['fonttools', 'varLib.instancer', '/tmp/ns-s.ttf', 'wght=800', '-o', '/tmp/ns8.ttf', '-q'], check=True); subprocess.run(['pyftsubset', '/tmp/ns8.ttf', '--unicodes=*', '--flavor=woff2', f'--output-file={out}/ns.woff2'], check=True)
subprocess.run(['fonttools', 'varLib.instancer', f'{sys.argv[1]}/gg.ttf', 'wght=600', '-o', '/tmp/gg600.ttf', '-q'], check=True); subprocess.run(['pyftsubset', '/tmp/gg600.ttf', '--text=0123456789+-×/', '--flavor=woff2', f'--output-file={out}/gg.woff2'], check=True)
