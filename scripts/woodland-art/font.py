"""jf open 粉圆（OFL，art-originals/fonts）裁到《万木成林》用得到的字。改了标题文字要重跑：python3 scripts/woodland-art/font.py"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ+−×/，。、：？！·（）")
for f in [*(root / "apps/web/src/wl").glob("*.ts*"), *(root / "packages/woodland/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
out = root / "apps/web/public/assets/wl/title.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", str(root / "art-originals/fonts/Huninn-Regular.ttf"), "--text=" + "".join(sorted(text)), "--flavor=woff2", f"--output-file={out}"], check=True); print(len(text), "字", out.stat().st_size)
