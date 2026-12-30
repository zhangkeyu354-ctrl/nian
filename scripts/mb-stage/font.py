"""把「得意黑」（OFL）裁成夺心魔虫用到的字，数字用 Lilita One（OFL）。改了牌名或界面文案要重跑：python3 scripts/mb-stage/font.py SmileySans-Oblique.ttf LilitaOne-Regular.ttf"""
import re, subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parents[2]; out = R / "apps/web/public/assets/mb"
text = "".join(p.read_text() for d in ("packages/mindbug/src", "apps/web/src/mb", "apps/server/src") for p in sorted((R / d).glob("mb*.ts*" if d.startswith("apps/server") else "*.ts*")))
chars = "".join(sorted(set(re.findall(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]", text)))) + "换座暂离解散房间正在处理" + "0123456789 !?/·…−+ABCDEFGHJKLMNPQRSTUVWXYZ"
for f, t, n in ((sys.argv[1], chars, "title"), (sys.argv[2], "0123456789+−-/", "num")): subprocess.run(["pyftsubset", f, f"--text={t}", "--flavor=woff2", f"--output-file={out}/{n}.woff2"], check=True)
print(len(chars))
