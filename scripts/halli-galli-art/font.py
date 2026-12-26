"""庆科黄油体（标题、横幅）和 Baloo 2（数字）裁到德国心脏病用得到的字，都是 OFL。改了界面文字要重跑。
用法：python scripts/halli-galli-art/font.py ZCOOLQingKeHuangYou-Regular.ttf。数字沿用方鸟裁好的那份。"""
import pathlib, shutil, subprocess, sys
root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/hg"; text = set("，。、：？！·（）“”— ")
for f in [*(root / "apps/web/src/hg").glob("*.ts*"), *(root / "packages/halli-galli/src").glob("*.ts"), root / "apps/server/src/hg-rooms.ts"]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(text)), "--flavor=woff2", "--no-hinting", "--desubroutinize", f"--output-file={out / 'title.woff2'}"], check=True)
shutil.copy(root / "apps/web/public/assets/fn/num.woff2", out / "num.woff2"); print(len(text), "字", (out / "title.woff2").stat().st_size)
