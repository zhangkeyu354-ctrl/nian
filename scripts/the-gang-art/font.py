"""得意黑（标题、按钮上的大字）和 Oswald（牌面、筹码上的数字）裁到纸牌帮用得到的字，都是 OFL。改了标题文字要重跑。
用法：python scripts/the-gang-art/font.py SmileySans-Oblique.ttf oswald-latin-700-normal.woff2"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−/，。、：？！·（）JQKA")
for f in [*(root / "apps/web/src/tg").glob("*.ts*"), *(root / "packages/the-gang/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
def cut(src, out, chars):
    out = root / "apps/web/public/assets/tg" / out; subprocess.run([sys.executable, "-m", "fontTools.subset", src, "--text=" + "".join(sorted(chars)), "--flavor=woff2", f"--output-file={out}"], check=True); print(out.name, len(chars), "字", out.stat().st_size)
cut(sys.argv[1], "title.woff2", text); cut(sys.argv[2], "num.woff2", set("0123456789-–−+·:/ ABCDEFGHJKLMNPQRSTUVWXYZ"))
