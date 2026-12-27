from pathlib import Path
import sys, subprocess, tempfile, json
root=Path('apps/web/public/mz')
chars=''.join((root/f).read_text(encoding='utf8') for f in ['online.html','control.js','table.js','index.html'])
chars+=''.join(json.loads(line.rstrip(','))['name'] for line in Path('packages/not-a-hat/src/data.ts').read_text(encoding='utf8').splitlines() if line.startswith('{'))
with tempfile.TemporaryDirectory() as folder:
    src=Path(folder)/'chars.txt'
    src.write_text(''.join(sorted(set(chars))),encoding='utf8')
    subprocess.run([sys.executable,'-m','fontTools.subset',sys.argv[1],f'--text-file={src}','--flavor=woff2',f'--output-file={root}/hand.woff2'],check=True)
    assert (root/'hand.woff2').stat().st_size<=120*1024
