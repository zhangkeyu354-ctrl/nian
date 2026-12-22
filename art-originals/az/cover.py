"""给封面渲染图加标题并存成 PNG（再用 PIL 转 webp，质量 84）。用法：python cover.py <渲染目录> <标题字体 woff2>"""
import base64, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
src, font = map(Path, sys.argv[1:3])
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome")
    # 小图左上角要留给大厅的「新」角标，标题右移
    for name, w, h, size, top, left in (("card", 720, 540, 98, 6, 130), ("wide", 1120, 630, 124, 10, 0)):
        pg = b.new_page(viewport={"width": w, "height": h})
        pg.set_content(f"""<style>@font-face{{font-family:t;src:url(data:font/woff2;base64,{b64(font)})}}body{{margin:0;width:{w}px;height:{h}px;position:relative;overflow:hidden}}img{{width:100%;height:100%;filter:brightness(1.12) saturate(1.06)}}
        .v{{position:absolute;inset:0;background:linear-gradient(#0b2442cc,#0b244200 36%)}}h1{{position:absolute;left:{left}px;right:0;top:{top}px;margin:0;text-align:center;font:900 {size}px/1.15 t;letter-spacing:.05em;text-indent:.05em}}
        .a{{color:#9a5424;-webkit-text-stroke:9px #9a5424;filter:drop-shadow(0 5px 7px #04101fb0)}}.b{{background:linear-gradient(#fffdf4 30%,#f6dfae 82%);-webkit-background-clip:text;color:transparent}}</style>
        <img src="data:image/png;base64,{b64(src / (name + '.png'))}"><div class=v></div><h1 class=a>花砖物语</h1><h1 class=b>花砖物语</h1>""")
        pg.evaluate("document.fonts.load('900 40px t','花砖物语').then(()=>document.fonts.ready)"); pg.wait_for_timeout(300)
        pg.screenshot(path=str(src / f"{name}-t.png"))
    b.close()
