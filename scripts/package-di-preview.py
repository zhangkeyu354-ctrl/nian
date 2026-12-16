"""Make a small, standalone LAN preview of the same built drawing-game candidate."""
from hashlib import sha256
from os import environ
from pathlib import Path
from subprocess import check_output
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parents[1]
if len(argv) != 2:
    raise SystemExit("usage: python scripts/package-di-preview.py WRITE_ZIP_HERE")
dest = Path(argv[1]).resolve()
dist = Path(environ.get("DI_PREVIEW_BUILT_WEB",root/"dist/web")).resolve()
if not (dist/"index.html").exists():
    raise SystemExit("Run the candidate's npm run build first")

required = ["package.json","package-lock.json","tsconfig.json","scripts/play-di-lan.mjs","启动画里有鬼_局域网试玩.cmd","docs/drawing-impostor/DECISIONS.md",
            "dist/web/index.html","dist/web/manifest.webmanifest",
            "dist/web/assets/cc0/sfx/ui_click1.mp3","dist/web/assets/crime-scene/cards/clue-009-512.webp",
            "dist/web/assets/crime-scene/cards/means-001-512.webp"]
paths = {dist/p.removeprefix("dist/web/") if p.startswith("dist/web/") else root/p for p in required}
for d in (root/"apps/server/src",root/"packages",root/"data/crime-scene",dist/"fonts",dist/"assets/hall",dist/"assets/brand"):
    paths.update(p for p in d.rglob("*") if p.is_file() and "test" not in p.relative_to(d).parts)
paths.update(p for p in (dist/"assets").glob("*") if p.is_file())
commit = check_output(["git","rev-parse","HEAD"], cwd=root, text=True).strip()
deck_path = root/"apps/server/src/di-data/approved-200-rev3.json"
data = json.loads(deck_path.read_text())
info = {"commit":commit, "deck_sha256":sha256(deck_path.read_bytes()).hexdigest(), "cards":len(data["prompts"]), "build_index_sha256":sha256((dist/"index.html").read_bytes()).hexdigest()}
if info["cards"] != 200:
    raise SystemExit("Expected reviewed 200-card candidate")
readme = """画里有鬼 · 3–12 人局域网试玩
1. 在 Windows 解压整个文件夹（不要在 ZIP 预览里直接双击）。
2. 已安装 Node.js 24 的电脑，双击「启动画里有鬼_局域网试玩.cmd」。第一次联网安装依赖；已附编译完成的游戏，不需手动修改代码或获取 Git 仓库。
3. 电脑开画室后点「邀请朋友」，把链接发给同一 Wi-Fi 的朋友；也可以使用黑窗口显示的局域网入口加房号。两个地址时请选择朋友使用的网络。关掉启动窗口即停止。
如系统无法识别正确网卡，查看电脑的私网 IPv4 后可运行：node scripts/play-di-lan.mjs --lan --open --lan-ip=你的私网IPv4。
如果 Windows 防火墙询问，请只给私人网络允许。这个包不做公网转发、不部署，不会影响既有主站。只验收《画里有鬼》及其派对房；为缩小包体，其他游戏的独有素材未收录。
题库为本次复核后的 200 题，随本地服务器提供，普通玩家浏览器不会下载完整题库。游戏内文字分为本桌与观众。派对房仍可使用网站原有语音，普通房可自行约微信等通话；这些语音不会按生死自动隔开，出局后不要给活人提示。没有本游戏另开的麦克风。
"""
with ZipFile(dest,"w",ZIP_DEFLATED,compresslevel=6) as z:
    for p in sorted(paths):
        z.write(p, (Path("dist/web")/p.relative_to(dist) if p.is_relative_to(dist) else p.relative_to(root)).as_posix())
    z.writestr("先读我_试玩说明.txt",readme)
    z.writestr("candidate.json",json.dumps(info,ensure_ascii=False,indent=2))
print(dest.name, dest.stat().st_size, json.dumps(info,ensure_ascii=False))
