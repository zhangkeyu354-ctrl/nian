"""站酷快乐体（标题、横幅）和 Baloo 2（牌面和计数的数字）裁到方鸟用得到的字，都是 OFL。改了界面文字要重跑。
用法：python scripts/cubirds-art/font.py ZCOOLKuaiLe-Regular.ttf Baloo2[wght].ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−/，。、：？！·（）“”")
for f in [*(root / "apps/web/src/fn").glob("*.ts*"), *(root / "packages/cubirds/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
def cut(src, out, chars):
    out = root / "apps/web/public/assets/fn" / out; subprocess.run([sys.executable, "-m", "fontTools.subset", src, "--text=" + "".join(sorted(chars)), "--flavor=woff2", f"--output-file={out}"], check=True); print(out.name, len(chars), "字", out.stat().st_size)
cut(sys.argv[1], "title.woff2", text); subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--unicodes=*", "--flavor=woff2", f"--output-file={root / 'apps/web/public/assets/fn/title-all.woff2'}"], check=True); cut(sys.argv[2], "num.woff2", set("0123456789-–−+·:/× "))
