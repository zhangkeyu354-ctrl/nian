"""标题用站酷小薇体（昵称会用到别的字，常用字另分 12 份，用到才下载），数字用 Abril Fatface（都是 OFL），裁到动物礼仪师用得到的字。改了标题文字要重跑。
用法：python scripts/petiquette-art/font.py ZCOOLXiaoWei-Regular.ttf AbrilFatface-Regular.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−×/，。、：？！·（）“”「」ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz")
for f in [*(root / "apps/web/src/pq").glob("*.ts*"), *(root / "packages/petiquette/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
for font, chars, name in ((sys.argv[1], "".join(sorted(text)), "title"), (sys.argv[2], "0123456789?+ABCDEFGHIJKLMNOPQRSTUVWXYZ", "num")):
    out = root / f"apps/web/public/assets/pq/{name}.woff2"
    subprocess.run([sys.executable, "-m", "fontTools.subset", font, "--text=" + chars, "--flavor=woff2", f"--output-file={out}"], check=True); print(name, len(chars), "字", out.stat().st_size)
# 昵称里的字：国标一级常用字，按 unicode-range 分份
from fontTools.ttLib import TTFont
have = set(TTFont(sys.argv[1]).getBestCmap()); rest = [c for hi in range(0xB0, 0xD8) for lo in range(0xA1, 0xFF) if (c := bytes([hi, lo]).decode("gb2312", "ignore")) and c not in text and ord(c) in have]
css = ["/* scripts/petiquette-art/font.py 生成 */"]; size = -(-len(rest) // 12); face = lambda name, more: css.append(f'@font-face {{ font-family: "PQ Title"; src: url("/assets/pq/{name}.woff2") format("woff2"); font-display: swap;{more} }}'); every = lambda cs: " unicode-range: " + ", ".join(f"U+{ord(c):X}" for c in cs) + ";"
face("title", every(sorted(c for c in text if ord(c) in have)))
for k in range(0, len(rest), size):
    part = rest[k:k + size]; name = f"title-{k // size}"; subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(part), "--flavor=woff2", f"--output-file={root / 'apps/web/public/assets/pq' / (name + '.woff2')}"], check=True, stderr=subprocess.DEVNULL); face(name, every(part))
(root / "apps/web/src/pq/title-font.css").write_text("\n".join(css) + "\n", "utf8"); print("常用字", len(rest))
