"""把思源宋体最粗一档（OFL）裁成掼蛋用到的字。改了界面文案要重跑：python3 scripts/gd-stage/font.py NotoSerifSC_900Black.ttf"""
import re, subprocess, sys
from pathlib import Path
R = Path(__file__).resolve().parents[2]; out = R / "apps/web/public/assets/gd"; out.mkdir(parents=True, exist_ok=True)
text = "".join(p.read_text() for d in ("packages/guandan/src", "apps/web/src/gd", "apps/server/src") for p in sorted((R / d).glob("gd*.ts*" if d.startswith("apps/server") else "*.ts*")))
chars = "".join(sorted(set(re.findall(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]", text)))) + "换座暂离解散房间正在处理" + "0123456789 !?/·…−+ABCDEFGHJKLMNPQRSTUVWXYZ"
subprocess.run(["pyftsubset", sys.argv[1], f"--text={chars}", "--flavor=woff2", "--layout-features=", f"--output-file={out}/title.woff2"], check=True); print(len(chars))
