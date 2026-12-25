"""站酷小薇（标题）和 DM Serif Display（数字）裁到时序谜局用得到的字，都是 OFL。改了标题文字要重跑。
用法：python scripts/take-time-art/font.py ZCOOLXiaoWei-Regular.ttf DMSerifDisplay-Regular.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−/，。、：？！·（）")
for f in [*(root / "apps/web/src/tt").glob("*.ts*"), *(root / "packages/take-time/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
def cut(src, out, chars):
    out = root / "apps/web/public/assets/tt" / out; subprocess.run([sys.executable, "-m", "fontTools.subset", src, "--text=" + "".join(sorted(chars)), "--flavor=woff2", f"--output-file={out}"], check=True); print(out.name, len(chars), "字", out.stat().st_size)
cut(sys.argv[1], "title.woff2", text); cut(sys.argv[2], "num.woff2", set("0123456789-–−+·:— ABCDEFGHJKLMNPQRSTUVWXYZ"))
