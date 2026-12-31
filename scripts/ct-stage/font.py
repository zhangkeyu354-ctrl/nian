"""把「思源宋体」最粗的一档（OFL）裁成卡坦岛用到的字。改了界面文案要重跑：python3 scripts/ct-stage/font.py NotoSerifSC[wght].ttf"""
import re, subprocess, sys, tempfile
from pathlib import Path
R = Path(__file__).resolve().parents[2]; out = R / "apps/web/public/assets/ct/title.woff2"
text = "".join(p.read_text() for d in ("packages/catan/src", "apps/web/src/ct") for p in sorted((R / d).glob("*.ts*")))
text += (R / "apps/server/src/ct-rooms.ts").read_text()   # 电脑玩家的名字也要用同一种字
chars = "".join(sorted(set(re.findall(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]", text)))) + "换座暂离解散房间正在处理" + "0123456789 :+−-×!?/·…ABCDEFGHJKLMNPQRSTUVWXYZ"; t = tempfile.mktemp(suffix=".ttf")
subprocess.run(["pyftsubset", sys.argv[1], f"--text={chars}", f"--output-file={t}"], check=True); subprocess.run(["fonttools", "varLib.instancer", t, "wght=900", "-o", t + "2"], check=True); subprocess.run(["pyftsubset", t + "2", f"--text={chars}", "--flavor=woff2", f"--output-file={out}"], check=True); print(len(chars), out.stat().st_size)
