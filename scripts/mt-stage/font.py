"""把「站酷快乐体」裁成吸爆松饼用到的字。改了牌名或界面文案要重跑：python3 scripts/mt-stage/font.py 站酷快乐体.ttf"""
import re, subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parents[2]
text = "".join(p.read_text() for d in ("packages/muffin-time/src", "apps/web/src/mt") for p in sorted((R / d).glob("*.ts*")))
chars = "".join(sorted(set(re.findall(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]", text)))) + "0123456789 !?/·…ABCDEFGHJKLMNPQRSTUVWXYZ"
subprocess.run(["pyftsubset", sys.argv[1], f"--text={chars}", "--flavor=woff2", f"--output-file={R}/apps/web/public/assets/mt/title.woff2"], check=True)
print(len(chars))
