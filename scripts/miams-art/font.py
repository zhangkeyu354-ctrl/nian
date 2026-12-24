"""站酷庆科黄油体（OFL）裁到美味水果串用得到的字。改了标题或牌名要重跑。
用法：python scripts/miams-art/font.py ZCOOLQingKeHuangYou-Regular.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−×/，。、：？！·（）“”")
for f in [*(root / "apps/web/src/mi").glob("*.ts*"), *(root / "packages/miams/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
out = root / "apps/web/public/assets/mi/title.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(text)), "--flavor=woff2", f"--output-file={out}", "--layout-features=*"], check=True); print(len(text), "字", out.stat().st_size)
