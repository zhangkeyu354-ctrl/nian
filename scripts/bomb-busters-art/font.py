"""站酷庆科黄油体（OFL）裁到炸弹克星用得到的字。改了标题文字要重跑。
数字另用 Barlow Condensed（OFL）：黄油体的 5 像 S、1 像 7，剪线靠认数字，不能看错。
用法：python scripts/bomb-busters-art/font.py ZCOOLQingKeHuangYou-Regular.ttf BarlowCondensed-Bold.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ+−×/，。、：？！·（）“”「」")
for f in [*(root / "apps/web/src/bb").glob("*.ts*"), *(root / "packages/bomb-busters/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
out = root / "apps/web/public/assets/bb/title.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(text)), "--flavor=woff2", f"--output-file={out}"], check=True); print(len(text), "字", out.stat().st_size)
num = root / "apps/web/public/assets/bb/num.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[2], "--text=0123456789", "--flavor=woff2", f"--output-file={num}"], check=True); print("数字", num.stat().st_size)
