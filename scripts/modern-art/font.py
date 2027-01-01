"""现代艺术用到的字，做成小字体。用法：python3 font.py 放着 NotoSansSC.ttf 和 SofiaSansCondensed.ttf 的目录。昵称里的生僻字由系统字体补。"""
import subprocess, sys, pathlib
root = pathlib.Path(__file__).parents[2]; t = ''.join(p.read_text() for d in ('apps/web/src/moa', 'packages/modern-art/src') for p in (root / d).glob('*.ts*')) + (root / 'apps/server/src/moa-rooms.ts').read_text()
t += '换座解散房间暂离已离开回到派对主持人继续等待重新连接网络断线确认取消移出投票结束本局'; f = pathlib.Path('/tmp/moa-chars.txt'); f.write_text(''.join(sorted(set(t) | set(map(chr, range(32, 127))))))
for s, d in (('NotoSansSC', 'sa'), ('SofiaSansCondensed', 'sf')): subprocess.run(['pyftsubset', f'{sys.argv[1]}/{s}.ttf', f'--text-file={f}', '--flavor=woff2', '--layout-features=*', f'--output-file={root}/apps/web/public/assets/moa/{d}.woff2'], check=True)
