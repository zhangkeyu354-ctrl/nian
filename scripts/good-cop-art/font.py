"""站酷庆科黄油体（OFL）裁到无间风云用得到的字。改了标题文字要重跑。
用法：python scripts/good-cop-art/font.py ZCOOLQingKeHuangYou-Regular.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ+−×/，。、：？！·（）“”「」")
for f in [*(root / "apps/web/src/gc").glob("*.ts*"), *(root / "packages/good-cop/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
out = root / "apps/web/public/assets/gc/title.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(text)), "--flavor=woff2", f"--output-file={out}"], check=True); print(len(text), "字", out.stat().st_size)
