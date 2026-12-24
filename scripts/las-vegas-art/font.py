"""得意黑（OFL）裁到拉斯维加斯用得到的字。改了标题或赌场名要重跑。
用法：python scripts/las-vegas-art/font.py SmileySans-Oblique.ttf"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).parents[2]; text = set("0123456789 +−×/，。、：？！·（）“”")
for f in [*(root / "apps/web/src/lv").glob("*.ts*"), *(root / "packages/las-vegas/src").glob("*.ts")]: text |= {c for c in f.read_text("utf8") if "\u4e00" <= c <= "\u9fff"}
out = root / "apps/web/public/assets/lv/title.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(text)), "--flavor=woff2", f"--output-file={out}", "--layout-features=*"], check=True); print(len(text), "字", out.stat().st_size)
# 昵称常用字（国标一级字）另放一个文件，标题字库里没有时浏览器才去下
names = {bytes([a, b]).decode("gb2312") for a in range(0xB0, 0xD8) for b in range(0xA1, 0xFF) if not (a == 0xD7 and b > 0xF9)} | set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz")
out = root / "apps/web/public/assets/lv/names.woff2"
subprocess.run([sys.executable, "-m", "fontTools.subset", sys.argv[1], "--text=" + "".join(sorted(names - text)), "--flavor=woff2", f"--output-file={out}"], check=True); print(len(names - text), "字", out.stat().st_size)
