"""霞鹜漫黑（OFL）裁到神秘导语用得到的字。改了界面文字要重跑。
用法：python scripts/landmarks-art/font.py LXGWMarkerGothic-Regular.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; more = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"; text = set("0123456789 +−×/，。、：？！·（）“”《》…" + more)
for f in [*(root / "apps/web/src/ld").glob("*.ts*"), *(root / "packages/landmarks/src").glob("*.ts")]:
    if f.name != "words.ts": text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
# 出发词、玩家写的词和昵称用国标一级字，单独放一个文件，浏览器用到才去下
names = {bytes([a, b]).decode("gb2312") for a in range(0xB0, 0xD8) for b in range(0xA1, 0xFF) if not (a == 0xD7 and b > 0xF9)}
names |= {c for c in (root / "packages/landmarks/src/words.ts").read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
def cut(chars, name):
    out = root / "apps/web/public/assets/ld" / name
    subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(chars)), "--flavor=woff2", f"--output-file={out}", "--layout-features=*"], check=True); print(len(chars), "字", out.stat().st_size)
cut(text, "marker.woff2"); cut(names - text, "marker-more.woff2")
